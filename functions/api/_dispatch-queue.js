
import { resolveCategory } from './category-utils.js';
import { normalizeAbsoluteUrl } from './_image-url.js';
import { DISPATCH_QUALITY_PROFILE, scoreDispatchProduct } from './automation-profiles.js';
import { getGlobalSettingsCached } from './_settings-cache.js';
import { getActiveWhatsappTargets, logDispatchAttempt, normalizeCategorySlug } from './_whatsapp-admin.js';

const DEFAULT_RETRY_MINUTES = 2;
const MAX_RETRY_MINUTES = 30;
const MAX_QUEUE_BATCH = 200;
const MAX_QUEUE_SCAN = 1200;
const AUTO_BACKFILL_LOOKBACK = 1000;
const STALE_PENDING_HOURS = 12;
const STALE_PROCESSING_MINUTES = 20;
const UPDATE_BATCH_SIZE = 40;
const DEFAULT_POSTED_LOOKBACK_HOURS = 24 * 14;
let dispatchSchemaEnsured = false;
const DEFAULT_POSTED_LOOKBACK_HOURS = 24 * 14;
let dispatchSchemaEnsured = false;

function toIsoNow() { return new Date().toISOString(); }
function addMinutes(dateLike, minutes) {
  const source = dateLike instanceof Date ? dateLike : new Date(dateLike);
  return new Date(source.getTime() + minutes * 60 * 1000);
}
function buildTrackedLink(baseUrl, product, prefix, extras = {}) {
  const shortId = String(product.id || '').slice(0, 10);
  const path = `${baseUrl}/r/${prefix}${shortId}`;
  const params = new URLSearchParams();
  
  // Use 's' instead of 'src' and 'd' instead of 'src_detail' to save space
  // Only include 's' if it's not redundant with the prefix
  if (extras.src && !prefix) {
    params.set('s', String(extras.src));
  }
  
  if (extras.src_detail) {
    // Shorten JIDs: whatsapp:123456@g.us -> w_456
    let detail = String(extras.src_detail)
      .replace('whatsapp:', 'w_')
      .replace('telegram:', 't_')
      .replace(/@g\.us/g, '');
    
    // If it's a long WhatsApp JID, take only the last 8 chars of the unique part
    if (detail.startsWith('w_') && detail.length > 12) {
       detail = 'w_' + detail.slice(-8);
    }
    
    params.set('d', detail);
  }
  
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
function formatMoney(v) { return Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function parsePayloadSafe(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try { return JSON.parse(value); } catch { return {}; }
}

function toDbSafe(value) {
  return value === undefined ? null : value;
}

async function writeDispatchMetric(env, metric, fields = {}) {
  const analytics = env?.OPS_ANALYTICS;
  if (!analytics || typeof analytics.writeDataPoint !== 'function') return;
  try {
    await analytics.writeDataPoint({
      blobs: [
        'dispatch_queue',
        String(metric || 'unknown'),
        String(fields.channel || ''),
        String(fields.status || ''),
        String(fields.target_ref || ''),
      ],
      doubles: [
        Number(fields.count || 1),
        Number(fields.latency_ms || 0),
        Number(fields.attempt_count || 0),
      ],
      indexes: [
        String(fields.product_id || ''),
        String(fields.queue_row_id || ''),
      ],
    });
  } catch {
    // ignore analytics failures
  }
}

function randomId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

async function tryAcquireDurableDispatchLock(env, owner, ttlSec = 120) {
  const base = String(env?.DISPATCH_LOCK_URL || '').trim().replace(/\/$/, '');
  if (!base) return null;
  const token = String(env?.INTERNAL_CRON_TOKEN || '').trim();
  const fallbackToken = String(env?.CRON_SECRET || '').trim();
  const url = `${base}/acquire?key=dispatch_queue&owner=${encodeURIComponent(owner)}&ttl=${encodeURIComponent(String(ttlSec))}`;
  try {
    let res = await fetch(url, {
      method: 'GET',
      headers: token ? { 'x-internal-token': token } : {},
    });
    let payload = await res.json().catch(() => ({}));
    if (!res.ok && (res.status === 401 || res.status === 403) && fallbackToken && fallbackToken !== token) {
      res = await fetch(url, {
        method: 'GET',
        headers: { 'x-internal-token': fallbackToken },
      });
      payload = await res.json().catch(() => ({}));
    }
    if (!res.ok || payload?.ok === false) return null;
    return payload?.acquired === true ? payload : { acquired: false };
  } catch {
    return null;
  }
}

async function releaseDurableDispatchLock(env, owner) {
  const base = String(env?.DISPATCH_LOCK_URL || '').trim().replace(/\/$/, '');
  if (!base) return;
  const token = String(env?.INTERNAL_CRON_TOKEN || '').trim();
  const fallbackToken = String(env?.CRON_SECRET || '').trim();
  const url = `${base}/release?key=dispatch_queue&owner=${encodeURIComponent(owner)}`;
  try {
    let res = await fetch(url, {
      method: 'GET',
      headers: token ? { 'x-internal-token': token } : {},
    });
    if (!res.ok && (res.status === 401 || res.status === 403) && fallbackToken && fallbackToken !== token) {
      res = await fetch(url, {
        method: 'GET',
        headers: { 'x-internal-token': fallbackToken },
      });
    }
  } catch {
    // ignore release errors
  }
}

function normalizeSignatureText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeLooseText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const WOMEN_ONLY_GROUP_HINTS = [' elas ', ' feminino ', ' femininas ', ' mulheres ', ' mulher '];
const WOMEN_ONLY_BLOCK_TERMS = [
  ' masculino ',
  ' masculino infantil ',
  ' menino ',
  ' meninos ',
  ' homem ',
  ' homens ',
  ' boy ',
  ' male ',
];

function targetRequiresWomenOnly(target = {}, payload = {}) {
  const joined = normalizeLooseText(
    [
      target?.group_jid,
      target?.subject,
      target?.category_slug,
      payload?.target_ref,
      payload?.subject,
    ].filter(Boolean).join(' ')
  );
  if (!joined) return false;
  const wrapped = ` ${joined} `;
  return WOMEN_ONLY_GROUP_HINTS.some((hint) => wrapped.includes(hint));
}

function productViolatesWomenOnly(product = {}) {
  const joined = normalizeLooseText(
    [product?.name, product?.category, product?.platform].filter(Boolean).join(' ')
  );
  if (!joined) return false;
  const wrapped = ` ${joined} `;
  return WOMEN_ONLY_BLOCK_TERMS.some((term) => wrapped.includes(term));
}

function canonicalizeSignatureLink(rawUrl) {
  const raw = String(rawUrl || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    parsed.hash = '';
    parsed.search = '';
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '').toLowerCase();
  } catch {
    return raw.replace(/[#?].*$/, '').replace(/\/+$/, '').toLowerCase();
  }
}

export function buildDispatchProductSignature(product = {}) {
  const platform = normalizeSignatureText(product.platform);
  const canonicalLink = canonicalizeSignatureLink(product.product_link || product.affiliate_url);
  if (platform && canonicalLink) return `${platform}|${canonicalLink}`;

  const normalizedName = normalizeSignatureText(product.name);
  const roundedPrice = Number(product.price || 0).toFixed(2);
  const fallback = [platform, normalizedName, roundedPrice].filter(Boolean).join('|');
  return fallback || '';
}

async function ensureDispatchSchema(env) {
  if (dispatchSchemaEnsured) return;
  const db = env?.DB;
  if (!db) return;

  const statements = [
    "ALTER TABLE whatsapp_dispatch_queue ADD COLUMN product_signature TEXT",
    "ALTER TABLE whatsapp_dispatch_queue ADD COLUMN sent_at DATETIME",
    "ALTER TABLE whatsapp_dispatch_queue ADD COLUMN updated_at DATETIME",
    "ALTER TABLE whatsapp_dispatch_logs ADD COLUMN product_signature TEXT",
    "ALTER TABLE whatsapp_dispatch_logs ADD COLUMN target_ref TEXT",
    "CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_dispatch_queue_target_signature_key ON whatsapp_dispatch_queue (channel, target_ref, product_signature) WHERE product_signature IS NOT NULL AND product_signature <> ''",
    "CREATE INDEX IF NOT EXISTS idx_dispatch_queue_signature_status ON whatsapp_dispatch_queue (product_signature, status, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_dispatch_logs_signature_group ON whatsapp_dispatch_logs (channel, group_jid, product_signature, sent_at DESC)",
    "CREATE TABLE IF NOT EXISTS whatsapp_posted_products (id INTEGER PRIMARY KEY AUTOINCREMENT, channel TEXT NOT NULL, target_ref TEXT NOT NULL, group_jid TEXT, product_id TEXT NOT NULL, product_signature TEXT, first_sent_at DATETIME DEFAULT CURRENT_TIMESTAMP, last_sent_at DATETIME DEFAULT CURRENT_TIMESTAMP, send_count INTEGER DEFAULT 1, UNIQUE(channel, target_ref, product_id))",
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_whatsapp_posted_target_signature ON whatsapp_posted_products (channel, target_ref, product_signature) WHERE product_signature IS NOT NULL AND product_signature <> ''",
    "CREATE INDEX IF NOT EXISTS idx_whatsapp_posted_last_sent ON whatsapp_posted_products (channel, target_ref, last_sent_at DESC)",
  ];

  for (const sql of statements) {
    try {
      await db.prepare(sql).run();
    } catch (error) {
      const message = String(error?.message || '').toLowerCase();
      if (
        message.includes('duplicate column') ||
        message.includes('already exists') ||
        message.includes('duplicate index')
      ) {
        continue;
      }
      console.warn('[DispatchQueue] Schema check warning:', error?.message || error);
    }
  }

  dispatchSchemaEnsured = true;
}

function buildWhatsappMessage(product, productLink, aiCaption) {
  return `${aiCaption ? `${aiCaption}\n\n` : ''}🔥 *${String(product.name || '').toUpperCase()}*\n\n💰 *VALOR:* *R$ ${formatMoney(product.price)}*\n${Number(product.old_price) > Number(product.price) ? `❌ De: ~R$ ${formatMoney(product.old_price)}~\n` : ''}${product.coupon_code ? `🎟️ *Cupom:* ${product.coupon_code}\n` : ''}\n🛒 *Compre aqui:*\n${productLink}`;
}

function escapeHTML(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildTelegramMessage(product, productLink) {
  return `🔥 <b>${escapeHTML(product.name).toUpperCase()}</b>\n\n💰 <b>Por apenas: R$ ${formatMoney(product.price)}</b>\n${Number(product.old_price) > Number(product.price) ? `❌ De: R$ ${formatMoney(product.old_price)}\n` : ''}${product.coupon_code ? `🎟️ <b>Cupom:</b> ${escapeHTML(product.coupon_code)}\n` : ''}✅ <b>Compre aqui:</b> ${productLink}`;
}

function buildSnapshot(product) {
  return { id: product.id, slug: product.slug, name: product.name, price: product.price, old_price: product.old_price, coupon_code: product.coupon_code || null, image_url: product.image_url || null, category: product.category || null, platform: product.platform || null };
}

function retryAvailableAfter(count = 1) {
  const m = Math.min(MAX_RETRY_MINUTES, DEFAULT_RETRY_MINUTES * Math.pow(2, Math.max(1, count) - 1));
  return addMinutes(new Date(), m).toISOString();
}

function resolveBackfillCategorySlug(p) { return normalizeCategorySlug(resolveCategory(p) || p?.category); }
function resolveDispatchDelayMinutes(v) { return Math.max(DISPATCH_QUALITY_PROFILE.minimumDelayMinutes, Number(v || 0) || 0); }
function buildDelayKey(chan, jid = null) { return `${chan}:${jid || '__default__'}`; }

function isGeneralTarget(target = {}) {
  const targetCat = normalizeCategorySlug(target.category_slug);
  return target.group_type === 'general' || targetCat === 'geral' || !targetCat;
}

function targetAcceptsCategory(target = {}, categorySlug) {
  if (isGeneralTarget(target)) return true;
  const targetCat = normalizeCategorySlug(target.category_slug);
  const productCat = normalizeCategorySlug(categorySlug);
  return !!productCat && productCat === targetCat;
}

function resolveTargetRefForItem(item = {}, payload = {}) {
  if (item.target_ref) return String(item.target_ref);
  if (payload.target_ref) return String(payload.target_ref);
  if (item.channel === 'whatsapp' && (item.group_jid || payload.group_jid)) {
    return `whatsapp:${item.group_jid || payload.group_jid}`;
  }
  return `${item.channel || 'whatsapp'}:fallback`;
}

function resolvePostedLookbackHours(env) {
  const raw = Number(env?.WHATSAPP_POSTED_LOOKBACK_HOURS || DEFAULT_POSTED_LOOKBACK_HOURS);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_POSTED_LOOKBACK_HOURS;
  return Math.max(1, Math.min(24 * 180, Math.round(raw)));
}

async function wasProductAlreadyPosted(env, { channel, targetRef, groupJid, productId, productSignature }) {
  const db = env?.DB;
  if (!db || channel !== 'whatsapp' || !targetRef || !productId) return false;

  const sinceIso = new Date(Date.now() - resolvePostedLookbackHours(env) * 3600000).toISOString();
  const signature = String(productSignature || '').trim();

  try {
    const existing = await db.prepare(
      "SELECT 1 AS ok FROM whatsapp_posted_products WHERE channel = ? AND target_ref = ? AND last_sent_at >= ? AND ((? <> '' AND product_signature = ?) OR product_id = ?) LIMIT 1"
    ).bind(channel, targetRef, sinceIso, signature, signature, String(productId)).first();
    if (existing?.ok) return true;
  } catch {
    // Table may not exist yet in legacy environments.
  }

  const existingLog = await db.prepare(
    "SELECT 1 AS ok FROM whatsapp_dispatch_logs WHERE channel = ? AND status = 'sent' AND COALESCE(group_jid, '') = COALESCE(?, '') AND sent_at >= ? AND ((? <> '' AND product_signature = ?) OR product_id = ?) LIMIT 1"
  ).bind(channel, groupJid || null, sinceIso, signature, signature, String(productId)).first().catch(() => null);
  return Boolean(existingLog?.ok);
}

async function markProductAsPosted(env, { channel, targetRef, groupJid, productId, productSignature, sentAt }) {
  const db = env?.DB;
  if (!db || !channel || !targetRef || !productId) return;
  const sent = sentAt || toIsoNow();
  const signature = String(productSignature || '').trim() || null;

  await db.prepare(
    "INSERT INTO whatsapp_posted_products (channel, target_ref, group_jid, product_id, product_signature, first_sent_at, last_sent_at, send_count) VALUES (?, ?, ?, ?, ?, ?, ?, 1) ON CONFLICT(channel, target_ref, product_id) DO UPDATE SET group_jid = excluded.group_jid, product_signature = COALESCE(excluded.product_signature, whatsapp_posted_products.product_signature), last_sent_at = excluded.last_sent_at, send_count = whatsapp_posted_products.send_count + 1"
  ).bind(
    toDbSafe(channel),
    toDbSafe(targetRef),
    toDbSafe(groupJid || null),
    toDbSafe(String(productId)),
    toDbSafe(signature),
    toDbSafe(sent),
    toDbSafe(sent),
  ).run().catch(() => null);
}

export function buildDispatchQueueItems({ product, baseUrl, categorySlug, aiCaption, whatsappTargets, telegramTargets, fallbackWhatsappGroupId, fallbackTelegramChatId }) {
  const items = [];
  const snap = buildSnapshot(product);
  const signature = buildDispatchProductSignature({ ...snap, product_link: product.product_link, affiliate_url: product.affiliate_url });
  const normCat = normalizeCategorySlug(categorySlug);
  const qual = scoreDispatchProduct({ ...product, category: categorySlug || product.category });

  (whatsappTargets || []).forEach(t => {
    // WhatsApp now posts only to general groups.
    if (!isGeneralTarget(t)) return;
    if (!targetAcceptsCategory(t, normCat)) return;
    if (targetRequiresWomenOnly(t, { subject: t?.subject }) && productViolatesWomenOnly(snap)) return;
    const targetRef = `whatsapp:${t.group_jid}`;
    items.push({ channel: 'whatsapp', target_ref: targetRef, group_jid: t.group_jid, product_id: String(product.id), product_slug: product.slug || null, category_slug: normCat || null, product_signature: signature || null, payload: { base_url: baseUrl, ai_caption: aiCaption || null, subject: t.subject || null, group_jid: t.group_jid, target_ref: targetRef, product_signature: signature || null, delay_minutes: resolveDispatchDelayMinutes(t.whatsapp_delay_minutes || 60), quality: qual, product: snap } });
  });

  if (!items.some(i => i.channel === 'whatsapp') && fallbackWhatsappGroupId) {
    const targetRef = `whatsapp:fallback:${fallbackWhatsappGroupId}`;
    items.push({ channel: 'whatsapp', target_ref: targetRef, group_jid: null, product_id: String(product.id), product_slug: product.slug || null, category_slug: normCat || null, product_signature: signature || null, payload: { base_url: baseUrl, ai_caption: aiCaption || null, subject: 'Padrão', group_jid: fallbackWhatsappGroupId, target_ref: targetRef, product_signature: signature || null, delay_minutes: resolveDispatchDelayMinutes(60), quality: qual, product: snap } });
  }

  (telegramTargets || []).forEach(t => {
    if (!targetAcceptsCategory(t, normCat)) return;
    if (targetRequiresWomenOnly(t, { subject: t?.subject }) && productViolatesWomenOnly(snap)) return;
    const targetRef = `telegram:${t.telegram_chat_id}`;
    items.push({ channel: 'telegram', target_ref: targetRef, group_jid: t.group_jid || null, product_id: String(product.id), product_slug: product.slug || null, category_slug: normCat || null, product_signature: signature || null, payload: { base_url: baseUrl, chat_id: t.telegram_chat_id, target_ref: targetRef, product_signature: signature || null, delay_minutes: resolveDispatchDelayMinutes(t.telegram_delay_minutes || 60), quality: qual, product: snap } });
  });

  if (!items.some(i => i.channel === 'telegram') && fallbackTelegramChatId) {
    const targetRef = `telegram:fallback:${fallbackTelegramChatId}`;
    items.push({ channel: 'telegram', target_ref: targetRef, group_jid: null, product_id: String(product.id), product_slug: product.slug || null, category_slug: normCat || null, product_signature: signature || null, payload: { base_url: baseUrl, chat_id: fallbackTelegramChatId, target_ref: targetRef, product_signature: signature || null, delay_minutes: resolveDispatchDelayMinutes(60), quality: qual, product: snap } });
  }
  return items;
}

export async function enqueueDispatchQueueItems(env, items) {
  if (!items.length) return [];
  await ensureDispatchSchema(env);
  const db = env.DB;
  const now = toIsoNow();
  const res = [];
  for (const it of items) {
    const payload = it.payload ?? {};
    const signature = String(
      it.product_signature ||
      payload.product_signature ||
      buildDispatchProductSignature(payload.product || {}),
    ).trim() || null;
    const targetRef = resolveTargetRefForItem(it, payload);
    const groupJid = it.group_jid ?? payload.group_jid ?? null;
    const alreadyPosted = await wasProductAlreadyPosted(env, {
      channel: it.channel,
      targetRef,
      groupJid,
      productId: String(it.product_id),
      productSignature: signature,
    });
    if (alreadyPosted) continue;

    let r = null;
    try {
      r = await db.prepare("INSERT OR IGNORE INTO whatsapp_dispatch_queue (channel, target_ref, group_jid, product_id, product_slug, category_slug, product_signature, payload, status, available_after) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *")
        .bind(it.channel, targetRef, groupJid, String(it.product_id), it.product_slug ?? null, it.category_slug ?? null, signature, JSON.stringify(payload), 'pending', it.available_after ?? now)
        .first();
    } catch (error) {
      if (!String(error?.message || '').toLowerCase().includes('product_signature')) throw error;
      r = await db.prepare("INSERT INTO whatsapp_dispatch_queue (channel, target_ref, group_jid, product_id, product_slug, category_slug, payload, status, available_after) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(channel, target_ref, product_id) DO NOTHING RETURNING *")
        .bind(it.channel, targetRef, groupJid, String(it.product_id), it.product_slug ?? null, it.category_slug ?? null, JSON.stringify(payload), 'pending', it.available_after ?? now)
        .first();
    }
    if (r) res.push({ ...r, payload: parsePayloadSafe(r.payload) });
  }
  const mirrorStatus = await mirrorDispatchRowsToQueue(env, res);
  await triggerDispatchProcessingKick(env, res.length, mirrorStatus);
  return res;
}

async function triggerDispatchProcessingKick(env, enqueuedCount = 0, mirrorStatus = null) {
  if (!enqueuedCount) return;
  const appUrl = String(env?.APP_URL || env?.PUBLIC_SITE_URL || '').trim().replace(/\/$/, '');
  if (!appUrl) return;
  const token = String(env?.INTERNAL_CRON_TOKEN || env?.CRON_SECRET || '').trim();
  try {
    await fetch(`${appUrl}/api/process-dispatch-queue?limit=12&light=1`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { 'x-internal-token': token } : {}),
      },
      body: JSON.stringify({
        source: 'enqueue-kick',
        enqueued_count: enqueuedCount,
        queue_mirrored: Number(mirrorStatus?.mirrored || 0),
      }),
    });
  } catch {
    // best effort kick only
  }
}

async function loadPendingQueueRows(env, limit = 100) {
  const db = env.DB;
  const scanLimit = Math.min(MAX_QUEUE_SCAN, Math.max(limit * 20, 120));
  const { results } = await db.prepare(`
    SELECT
      id,
      channel,
      target_ref,
      group_jid,
      product_id,
      product_slug,
      category_slug,
      product_signature,
      payload,
      status,
      available_after,
      created_at,
      last_attempt_at,
      attempt_count
    FROM whatsapp_dispatch_queue
    WHERE status = 'pending'
      AND available_after <= ?
    ORDER BY available_after ASC, created_at DESC
    LIMIT ?
  `).bind(toIsoNow(), scanLimit).all();
  return (results || []).map(r => ({ ...r, payload: parsePayloadSafe(r.payload) }));
}

async function claimQueueRow(env, row) {
  const db = env.DB;
  const r = await db.prepare("UPDATE whatsapp_dispatch_queue SET status = 'processing', attempt_count = attempt_count + 1, last_attempt_at = ?, error_message = NULL WHERE id = ? AND status = 'pending' RETURNING *").bind(toIsoNow(), row.id).first();
  if (r && r.payload) r.payload = parsePayloadSafe(r.payload);
  return r;
}

async function updateQueueRow(env, id, changes) {
  const db = env.DB;
  const cols = Object.keys(changes);
  const vals = cols.map((k) => {
    const value = changes[k];
    if (value === undefined) return null;
    return (typeof value === 'object' && value !== null) ? JSON.stringify(value) : value;
  });
  const set = cols.map(c => `${c} = ?`).join(', ');
  await db.prepare(`UPDATE whatsapp_dispatch_queue SET ${set} WHERE id = ?`).bind(...vals, id).run();
}

async function updateQueueRowsInBatches(env, ids, changes) {
  const db = env.DB;
  const cols = Object.keys(changes);
  const vals = cols.map((k) => {
    const value = changes[k];
    if (value === undefined) return null;
    return (typeof value === 'object' && value !== null) ? JSON.stringify(value) : value;
  });
  const set = cols.map(c => `${c} = ?`).join(', ');
  for (const batch of chunkList(ids.filter(Boolean))) {
    await db.prepare(`UPDATE whatsapp_dispatch_queue SET ${set} WHERE id IN (${batch.map(() => '?').join(',')})`).bind(...vals, ...batch).run();
  }
}

function chunkList(items, size = UPDATE_BATCH_SIZE) {
  const res = [];
  for (let i = 0; i < items.length; i += size) res.push(items.slice(i, i + size));
  return res;
}

async function loadQueueRowsByGroupJids(db, jids = []) {
  const out = [];
  for (const chunk of chunkList(jids.filter(Boolean), 80)) {
    if (!chunk.length) continue;
    const { results } = await db.prepare(
      `SELECT group_jid, product_id
       FROM whatsapp_dispatch_queue
       WHERE group_jid IN (${chunk.map(() => '?').join(',')})
         AND status IN ('pending', 'processing')`
    ).bind(...chunk).all();
    if (results?.length) out.push(...results);
  }
  return out;
}

async function loadSentLogsByGroupJids(db, jids = []) {
  const out = [];
  for (const chunk of chunkList(jids.filter(Boolean), 80)) {
    if (!chunk.length) continue;
    const { results } = await db.prepare(
      `SELECT group_jid, product_id
       FROM whatsapp_dispatch_logs
       WHERE group_jid IN (${chunk.map(() => '?').join(',')})
         AND status = 'sent'
       ORDER BY sent_at DESC
       LIMIT 800`
    ).bind(...chunk).all();
    if (results?.length) out.push(...results);
  }
  return out;
}

function buildQueueMirrorMessage(row) {
  const payload = parsePayloadSafe(row?.payload);
  return {
    type: 'dispatch_enqueued',
    queue_row_id: row?.id ?? null,
    channel: String(row?.channel || payload?.channel || 'whatsapp'),
    target_ref: row?.target_ref || payload?.target_ref || null,
    group_jid: row?.group_jid || payload?.group_jid || null,
    product_id: row?.product_id ? String(row.product_id) : null,
    product_slug: row?.product_slug || null,
    product_signature: row?.product_signature || payload?.product_signature || null,
    status: row?.status || 'pending',
    available_after: row?.available_after || null,
    created_at: row?.created_at || toIsoNow(),
  };
}

async function mirrorDispatchRowsToQueue(env, rows = []) {
  const queue = env?.DISPATCH_QUEUE;
  if (!queue || !rows.length) return { mirrored: 0, skipped: rows.length };

  const messages = rows.map((row) => buildQueueMirrorMessage(row));
  try {
    if (typeof queue.sendBatch === 'function') {
      for (const batch of chunkList(messages, 100)) {
        await queue.sendBatch(batch);
      }
      await writeDispatchMetric(env, 'queue_mirror_batch_ok', { count: messages.length, status: 'ok' });
      return { mirrored: messages.length, skipped: 0 };
    }

    if (typeof queue.send === 'function') {
      for (const message of messages) await queue.send(message);
      await writeDispatchMetric(env, 'queue_mirror_send_ok', { count: messages.length, status: 'ok' });
      return { mirrored: messages.length, skipped: 0 };
    }

    await writeDispatchMetric(env, 'queue_mirror_unavailable', { count: rows.length, status: 'skipped' });
    return { mirrored: 0, skipped: rows.length };
  } catch (error) {
    console.warn('[DispatchQueue] Queue mirror failed; keeping D1 flow only:', error?.message || error);
    await writeDispatchMetric(env, 'queue_mirror_failed', { count: rows.length, status: 'failed' });
    return { mirrored: 0, skipped: rows.length, error: String(error?.message || error) };
  }
}

async function cancelInactiveWhatsappQueueRows(env, targets) {
  const db = env.DB;
  const ids = new Set((targets || []).map(t => t.group_jid).filter(Boolean));
  const allowedGeneralIds = new Set(
    (targets || [])
      .filter((target) => isGeneralTarget(target))
      .map((target) => target.group_jid)
      .filter(Boolean),
  );
  const { results } = await db.prepare("SELECT id, group_jid, payload FROM whatsapp_dispatch_queue WHERE channel = 'whatsapp' AND status IN ('pending', 'processing') LIMIT ?").bind(MAX_QUEUE_BATCH * 5).all();
  const stale = (results || []).filter(r => {
    const p = parsePayloadSafe(r.payload);
    const jid = r.group_jid || p?.group_jid;
    if (!jid) return false;
    // Keep only active general groups in WhatsApp queue.
    if (!allowedGeneralIds.has(jid)) return true;
    return !ids.has(jid);
  }).map(r => r.id);
  if (stale.length) await updateQueueRowsInBatches(env, stale, { status: 'cancelled', error_message: 'Inativo' });
  return stale.length;
}

async function cancelExpiredPendingQueueRows(env) {
  const db = env.DB;
  const cut = new Date(Date.now() - STALE_PENDING_HOURS * 3600000).toISOString();
  const { results } = await db.prepare("SELECT id FROM whatsapp_dispatch_queue WHERE status = 'pending' AND created_at < ? LIMIT ?").bind(cut, MAX_QUEUE_SCAN).all();
  const ids = (results || []).map(r => r.id);
  if (ids.length) await updateQueueRowsInBatches(env, ids, { status: 'cancelled', error_message: 'Expirado' });
  return ids.length;
}

async function recoverStaleProcessingQueueRows(env) {
  const db = env.DB;
  const cut = new Date(Date.now() - STALE_PROCESSING_MINUTES * 60000).toISOString();
  const { results } = await db.prepare("SELECT id FROM whatsapp_dispatch_queue WHERE status = 'processing' AND COALESCE(last_attempt_at, created_at) < ? LIMIT ?").bind(cut, MAX_QUEUE_SCAN).all();
  const ids = (results || []).map((row) => row.id);
  if (ids.length) {
    await updateQueueRowsInBatches(env, ids, {
      status: 'pending',
      available_after: toIsoNow(),
      error_message: 'Reagendado apos processamento estagnado',
    });
  }
  return ids.length;
}

async function cancelDuplicatePendingQueueRows(env) {
  const db = env.DB;
  const { results } = await db.prepare("SELECT id, channel, target_ref, product_id, product_signature, payload FROM whatsapp_dispatch_queue WHERE status IN ('pending', 'processing') ORDER BY created_at ASC LIMIT ?").bind(MAX_QUEUE_SCAN).all();
  const seen = new Set(), dups = [];
  (results || []).forEach(r => {
    const payload = parsePayloadSafe(r.payload);
    const signature = String(
      r.product_signature ||
      payload.product_signature ||
      buildDispatchProductSignature(payload.product || {}),
    ).trim();
    const stableRef = signature || String(r.product_id || '').trim() || 'unknown';
    const k = `${r.channel}:${r.target_ref}:${stableRef}`;
    if (seen.has(k)) dups.push(r.id); else seen.add(k);
  });
  if (dups.length) await updateQueueRowsInBatches(env, dups, { status: 'cancelled', error_message: 'Duplicado' });
  return dups.length;
}

async function ensureAutomaticBackfill(env, targets) {
  const db = env.DB;
  const eligible = (targets || []).filter(t => t.group_jid);
  if (!eligible.length) return [];

  const jids = eligible.map(t => t.group_jid);
  const qRows = await loadQueueRowsByGroupJids(db, jids);
  const qMap = new Map(); (qRows || []).forEach(r => { if(!qMap.has(r.group_jid)) qMap.set(r.group_jid, new Set()); qMap.get(r.group_jid).add(String(r.product_id)); });
  
  const needing = eligible.filter(t => !qMap.get(t.group_jid)?.size);
  if (!needing.length) return [];

  const { results: prods } = await db.prepare(`
    SELECT p.*, COALESCE(ps.score, 0) AS perf_score
    FROM products p
    LEFT JOIN products_stats ps ON ps.product_id = p.id
    WHERE p.is_public = 1
      AND p.is_archived = 0
      AND p.quality_tier IN ('premium', 'ok')
    ORDER BY perf_score DESC, p.quality_score DESC, p.created_at DESC
    LIMIT ?
  `).bind(AUTO_BACKFILL_LOOKBACK).all();
  
  const njids = needing.map(t => t.group_jid);
  const logs = await loadSentLogsByGroupJids(db, njids);
  const sMap = new Map(); (logs || []).forEach(r => { if(!sMap.has(r.group_jid)) sMap.set(r.group_jid, new Set()); sMap.get(r.group_jid).add(String(r.product_id)); });

  // Global recently sent check (avoid sending the same thing to DIFFERENT groups in the last 12h if possible)
  const { results: globalLogs } = await db.prepare("SELECT product_id FROM whatsapp_dispatch_logs WHERE status = 'sent' AND sent_at > ? LIMIT 1000").bind(new Date(Date.now() - 12 * 3600000).toISOString()).all();
  const globalRecent = new Set((globalLogs || []).map(l => String(l.product_id)));

  const baseUrl = String(env.APP_URL || env.PUBLIC_SITE_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
  const items = [];
  const sessionSelected = new Set(); // Prevent duplicates in THIS run

  for (const t of needing) {
    const curQ = qMap.get(t.group_jid) || new Set();
    const curS = sMap.get(t.group_jid) || new Set();
    const normCat = normalizeCategorySlug(t.category_slug);
    const isGenGroup = t.group_type === 'general' || normCat === 'geral' || !normCat;

    const cands = (prods || []).filter(p => {
      const prodId = String(p.id);
      const prodCat = resolveBackfillCategorySlug(p);
      
      // 1. Never repeat what's in queue or already sent to THIS specific group
      if (curQ.has(prodId) || curS.has(prodId)) return false;

      // 2. Avoid what was picked for ANOTHER group in this current session
      if (sessionSelected.has(prodId)) return false;

      // 3. Category matching
      if (!isGenGroup) {
        // Niche groups ONLY get their category
        return prodCat === normCat;
      } else {
        // General groups get 'geral' or broad items, and we prioritize items NOT sent recently anywhere
        // but if we are desperate, we can fallback.
        const isRecentAnywhere = globalRecent.has(prodId);
        return !isRecentAnywhere || Math.random() > 0.8; // 80% chance to skip if recently sent elsewhere
      }
    });

    if (cands.length > 0) {
        // Pick one from the top available to add variety
        const selected = cands[0]; // Top quality one available
        sessionSelected.add(String(selected.id));
        
        items.push(...buildDispatchQueueItems({ 
            product: selected, 
            baseUrl, 
            categorySlug: resolveBackfillCategorySlug(selected), 
            whatsappTargets: [t] 
        }));
    }
  }
  return items.length ? await enqueueDispatchQueueItems(env, items) : [];
}

async function loadLatestSentMap(env) {
  const db = env.DB;
  const { results } = await db.prepare("SELECT group_jid, channel, sent_at, created_at FROM whatsapp_dispatch_logs WHERE status = 'sent' ORDER BY sent_at DESC LIMIT 1200").all();
  const map = new Map(); (results || []).forEach(r => { const k = buildDelayKey(r.channel, r.group_jid); if(!map.has(k)) map.set(k, r.sent_at || r.created_at); });
  return map;
}

export async function runDispatchQueue(env, opts = {}) {
  await ensureDispatchSchema(env);
  const kv = env.CACHE_KV;
  const lockKey = 'lock:dispatch_queue';
  const limit = Math.min(MAX_QUEUE_BATCH, Number(opts.limit) || 40);
  const lockOwner = randomId();
  let durableLockInUse = false;
  let kvLockAcquired = false;

  const durableLock = await tryAcquireDurableDispatchLock(env, lockOwner, 120);
  if (durableLock?.acquired) {
    durableLockInUse = true;
  } else if (kv) {
    const locked = await kv.get(lockKey);
    if (locked) {
      console.warn('[DispatchQueue] Processamento jÃ¡ em curso (Lock detectado).');
      return { skipped: true, reason: 'locked' };
    }
    await kv.put(lockKey, '1', { expirationTtl: 120 }); // Lock por 2 minutos
    kvLockAcquired = true;
  } else if (String(env?.DISPATCH_LOCK_URL || '').trim()) {
    return { skipped: true, reason: 'durable_locked' };
  }


  try {
     const db = env.DB, settings = await getGlobalSettingsCached(env).catch(()=>({})), targets = await getActiveWhatsappTargets(env);
     const maint = shouldRunQueueMaintenance(opts);
     const enableBackfill = opts.enableBackfill === true;
     const recovered = maint ? await recoverStaleProcessingQueueRows(env) : 0;
     const cInst = maint ? await cancelInactiveWhatsappQueueRows(env, targets) : 0;
     const cExp = maint ? await cancelExpiredPendingQueueRows(env) : 0;
     const cDup = maint ? await cancelDuplicatePendingQueueRows(env) : 0;
     if (enableBackfill) await ensureAutomaticBackfill(env, targets);
     const targetMap = new Map(targets.map(t => [t.group_jid, t])), pending = (await loadPendingQueueRows(env, limit)).slice(0, limit), latestSent = await loadLatestSentMap(env);
     const summary = { scanned: pending.length, sent: 0, delayed: 0, failed: 0, cancelled: 0, recovered_processing: recovered, cancelled_stale: cInst, cancelled_expired: cExp, cancelled_duplicate: cDup, processed: [] };

     for (const row of pending) {
       const rowStartedAt = Date.now();
       const target = row.group_jid ? targetMap.get(row.group_jid) : null, pay = row.payload || {};
       const productPayload = pay?.product || {};
       const delayMin = resolveDispatchDelayMinutes((row.channel === 'telegram' ? target?.telegram_delay_minutes : target?.whatsapp_delay_minutes) ?? pay.delay_minutes ?? 60);
       if (row.group_jid && !target) { await updateQueueRow(env, row.id, { status: 'cancelled', error_message: 'Inativo' }); summary.cancelled++; continue; }
       if (target && targetRequiresWomenOnly(target, pay) && productViolatesWomenOnly(productPayload)) {
          await updateQueueRow(env, row.id, {
            status: 'cancelled',
            error_message: 'Filtro Elas: item masculino bloqueado',
          });
          summary.cancelled++;
          await writeDispatchMetric(env, 'row_cancelled_filter_elas', {
            channel: row.channel,
            status: 'cancelled',
            target_ref: row.target_ref || pay.target_ref || null,
            product_id: row.product_id,
            queue_row_id: row.id,
            count: 1,
          });
          continue;
       }
       
       const lat = latestSent.get(buildDelayKey(row.channel, row.group_jid));
       if (lat) {
          const next = addMinutes(new Date(lat), delayMin);
          if (next.getTime() > Date.now()) {
             await updateQueueRow(env, row.id, { available_after: next.toISOString() });
             await writeDispatchMetric(env, 'row_delayed', {
               channel: row.channel,
               status: 'delayed',
               target_ref: row.target_ref || pay.target_ref || null,
               product_id: row.product_id,
               queue_row_id: row.id,
               count: 1,
             });
             summary.delayed++;
             continue;
          }
       }

       const claimed = await claimQueueRow(env, row); if (!claimed) continue;
       try {
         const resVal = row.channel === 'telegram' ? await sendTelegramDispatch(env, settings, claimed) : await sendWhatsappDispatch(env, claimed);
         const nowIso = toIsoNow();
         await updateQueueRow(env, claimed.id, { status: 'sent', sent_at: nowIso });
         const productSignature = String(claimed.product_signature || pay.product_signature || buildDispatchProductSignature(pay.product || {})).trim() || null;
         const targetRef = resolveTargetRefForItem(claimed, pay);
         await markProductAsPosted(env, {
           channel: claimed.channel,
           targetRef,
           groupJid: claimed.group_jid || pay.group_jid || null,
           productId: claimed.product_id,
           productSignature,
           sentAt: nowIso,
         });
         await logDispatchAttempt(env, {
           group_jid: claimed.group_jid,
           channel: claimed.channel,
           target_ref: claimed.target_ref || pay.target_ref || targetRef || null,
           product_id: claimed.product_id,
           product_slug: claimed.product_slug,
           category_slug: claimed.category_slug,
           product_signature: productSignature,
           status: 'sent',
           sent_at: nowIso,
           available_after: null,
           payload: {
             queue_id: claimed.id,
             target_ref: claimed.target_ref || pay.target_ref || targetRef || null,
             product_signature: productSignature,
             response: resVal,
           },
         });
         latestSent.set(buildDelayKey(claimed.channel, claimed.group_jid), nowIso);
         summary.sent++; summary.processed.push({ id: claimed.id, status: 'sent' });
         await writeDispatchMetric(env, 'row_sent', {
           channel: claimed.channel,
           status: 'sent',
           target_ref: claimed.target_ref || pay.target_ref || targetRef || null,
           product_id: claimed.product_id,
           queue_row_id: claimed.id,
           attempt_count: Number(claimed.attempt_count || 1),
           latency_ms: Date.now() - rowStartedAt,
         });
       } catch (e) {
         const message = e instanceof Error ? e.message : String(e || 'Falha desconhecida');
         const att = Number(claimed.attempt_count || 1), fail = att >= 3, next = retryAvailableAfter(att);
         const failAvailableAfter = claimed.available_after || toIsoNow();
         await updateQueueRow(env, claimed.id, {
           status: fail ? 'failed' : 'pending',
           available_after: fail ? failAvailableAfter : next,
           error_message: message,
         });
         const productSignature = String(claimed.product_signature || pay.product_signature || buildDispatchProductSignature(pay.product || {})).trim() || null;
         await logDispatchAttempt(env, {
           group_jid: claimed.group_jid,
           channel: claimed.channel,
           target_ref: claimed.target_ref || pay.target_ref || null,
           product_id: claimed.product_id,
           product_slug: claimed.product_slug,
           category_slug: claimed.category_slug,
           product_signature: productSignature,
           status: 'failed',
           sent_at: toIsoNow(),
           available_after: fail ? failAvailableAfter : next,
           payload: {
             target_ref: claimed.target_ref || pay.target_ref || null,
             product_signature: productSignature,
             error: message,
             terminal: fail,
           },
         });
         summary.failed++; summary.processed.push({ id: claimed.id, status: fail ? 'failed' : 'retry' });
         await writeDispatchMetric(env, fail ? 'row_failed_terminal' : 'row_failed_retry', {
           channel: claimed.channel,
           status: fail ? 'failed' : 'retry',
           target_ref: claimed.target_ref || pay.target_ref || null,
           product_id: claimed.product_id,
           queue_row_id: claimed.id,
           attempt_count: Number(claimed.attempt_count || 1),
           latency_ms: Date.now() - rowStartedAt,
         });
       }
     }
     if (maint) { const r = await db.prepare("SELECT COUNT(*) as head FROM whatsapp_dispatch_queue WHERE status = 'pending'").first(); summary.pending_total = r?.head || 0; }
     await writeDispatchMetric(env, 'run_summary', {
       status: 'ok',
       count: Number(summary.sent || 0) + Number(summary.failed || 0),
       latency_ms: 0,
       attempt_count: Number(summary.recovered_processing || 0),
     });
     return summary;
  } finally {
     if (durableLockInUse) {
       await releaseDurableDispatchLock(env, lockOwner);
     } else if (kv && kvLockAcquired) {
       await kv.delete(lockKey);
     }
  }
}


async function sendWhatsappDispatch(env, row) {
  const url = String(env.EVOLUTION_API_URL || '').replace(/\/$/, ''), inst = env.EVOLUTION_INSTANCE_NAME, pay = row.payload || {}, prod = pay.product || {}, img = normalizeAbsoluteUrl(prod.image_url);
  if (!url || !env.EVOLUTION_API_KEY || !inst || !pay.group_jid || !img) throw new Error('Config Incompleta');
  const srcDetail = String(pay.target_ref || `whatsapp:${pay.group_jid || 'unknown'}`);
  const msg = buildWhatsappMessage(prod, buildTrackedLink(pay.base_url, prod, 'w', { src: 'wa', src_detail: srcDetail }), pay.ai_caption);
  const res = await fetch(`${url}/message/sendMedia/${inst}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: env.EVOLUTION_API_KEY }, body: JSON.stringify({ number: pay.group_jid, mediatype: 'image', mimetype: 'image/jpeg', caption: msg, media: img, fileName: 'offer.jpg', linkPreview: true }) });
  if (!res.ok) throw new Error(`WhatsApp Error ${res.status}`);
  return await res.json();
}

async function sendTelegramDispatch(env, settings, row) {
  const pay = row.payload || {}, prod = pay.product || {}, img = normalizeAbsoluteUrl(prod.image_url);
  if (!settings?.telegram_bot_token || !pay.chat_id) throw new Error('Config Incompleta');
  const srcDetail = String(pay.target_ref || `telegram:${pay.chat_id || 'unknown'}`);
  const message = buildTelegramMessage(prod, buildTrackedLink(pay.base_url, prod, 't', { src: 'tg', src_detail: srcDetail }));

  // First try image delivery; if Telegram rejects URL media type, fallback to text-only message.
  if (img) {
    const res = await fetch(`https://api.telegram.org/bot${settings.telegram_bot_token}/sendPhoto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: pay.chat_id, photo: img, caption: message, parse_mode: 'HTML' }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) return data;

    const desc = String(data?.description || '');
    const mediaTypeError =
      desc.toLowerCase().includes('wrong type of the web page content') ||
      desc.toLowerCase().includes('failed to get http url content');
    if (!mediaTypeError) {
      throw new Error(desc || 'Telegram Error');
    }
  }

  const fallbackRes = await fetch(`https://api.telegram.org/bot${settings.telegram_bot_token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: pay.chat_id,
      text: message,
      parse_mode: 'HTML',
      disable_web_page_preview: false,
    }),
  });
  const fallbackData = await fallbackRes.json().catch(() => ({}));
  if (!fallbackRes.ok || !fallbackData?.ok) {
    throw new Error(fallbackData?.description || 'Telegram Error');
  }
  return { ...fallbackData, fallback_mode: 'text' };
}

function shouldRunQueueMaintenance(opts) { return opts.forceMaintenance || (new Date().getUTCMinutes() % 10 === 0); }
