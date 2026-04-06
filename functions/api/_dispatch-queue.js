import { getSupabaseAdmin } from './_email-audience.js';
import { resolveCategory } from './category-utils.js';
import { normalizeAbsoluteUrl } from './_image-url.js';
import { DISPATCH_QUALITY_PROFILE, scoreDispatchProduct } from './automation-profiles.js';
import { getProductsSnapshot } from './cache-utils.js';
import { getGlobalSettingsCached } from './_settings-cache.js';
import {
  getActiveWhatsappTargets,
  logDispatchAttempt,
  normalizeCategorySlug,
} from './_whatsapp-admin.js';

const DEFAULT_RETRY_MINUTES = 2;
const MAX_RETRY_MINUTES = 30;
const MAX_QUEUE_BATCH = 200;
const MAX_QUEUE_SCAN = 1200;
const AUTO_BACKFILL_PRODUCTS_PER_GROUP = 1;
const AUTO_BACKFILL_LOOKBACK = 1000;
const STALE_PENDING_HOURS = 12;
const UPDATE_BATCH_SIZE = 100;

function toIsoNow() {
  return new Date().toISOString();
}

function addMinutes(dateLike, minutes) {
  const source = dateLike instanceof Date ? dateLike : new Date(dateLike);
  return new Date(source.getTime() + minutes * 60 * 1000);
}

function buildTrackedLink(baseUrl, product, prefix) {
  const shortId = String(product.id || '').slice(0, 10);
  return `${baseUrl}/r/${prefix}${shortId}`;
}

function formatMoney(value) {
  return Number(value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function buildWhatsappMessage(product, productLink, aiCaption) {
  return `${aiCaption ? `${aiCaption}\n\n` : ''}` +
    `🔥 *${String(product.name || '').toUpperCase()}*\n\n` +
    `💰 *VALOR:* *R$ ${formatMoney(product.price)}*\n` +
    (Number(product.old_price) > Number(product.price) ? `❌ De: ~R$ ${formatMoney(product.old_price)}~\n` : '') +
    (product.coupon_code ? `🎟️ *Cupom:* ${product.coupon_code}\n` : '') +
    `\n🛒 *Compre aqui:*\n${productLink}`;
}

function buildTelegramMessage(product, productLink) {
  return `🔥 *${String(product.name || '').toUpperCase()}*\n\n` +
    `💰 *Por apenas: R$ ${formatMoney(product.price)}*\n` +
    (Number(product.old_price) > Number(product.price) ? `❌ De: R$ ${formatMoney(product.old_price)}\n` : '') +
    (product.coupon_code ? `🎟️ *Cupom:* ${product.coupon_code}\n` : '') +
    `✅ *Compre aqui:* ${productLink}`;
}

function buildSnapshot(product) {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    price: product.price,
    old_price: product.old_price,
    coupon_code: product.coupon_code || null,
    image_url: product.image_url || null,
    category: product.category || null,
    platform: product.platform || null,
  };
}

function buildTargetRef(channel, value) {
  return `${channel}:${value}`;
}

function retryAvailableAfter(attemptCount = 1) {
  const safeAttempt = Math.max(1, Number(attemptCount) || 1);
  const retryMinutes = Math.min(MAX_RETRY_MINUTES, DEFAULT_RETRY_MINUTES * Math.pow(2, safeAttempt - 1));
  return addMinutes(new Date(), retryMinutes).toISOString();
}

function resolveBackfillCategorySlug(product) {
  return normalizeCategorySlug(resolveCategory(product) || product?.category);
}

function resolveDispatchDelayMinutes(value) {
  return Math.max(DISPATCH_QUALITY_PROFILE.minimumDelayMinutes, Number(value || 0) || 0);
}

function buildDelayKey(channel, groupJid = null) {
  return `${channel}:${groupJid || '__default__'}`;
}

function normalizePlatform(value) {
  return String(value || '').trim().toLowerCase();
}

function buildPlatformPriorityMap(platformCounts = new Map(), lastPlatform = null, candidates = []) {
  const candidatePlatforms = [...new Set((candidates || []).map((product) => normalizePlatform(product.platform)).filter(Boolean))];
  const ordered = candidatePlatforms.sort((left, right) => {
    const leftCount = platformCounts.get(left) || 0;
    const rightCount = platformCounts.get(right) || 0;
    if (leftCount !== rightCount) return leftCount - rightCount;
    if (left === lastPlatform && right !== lastPlatform) return 1;
    if (right === lastPlatform && left !== lastPlatform) return -1;
    return left.localeCompare(right);
  });

  return new Map(ordered.map((platform, index) => [platform, index]));
}

function selectBackfillCandidates(candidates = [], options = {}) {
  const count = Math.max(1, Number(options.count) || AUTO_BACKFILL_PRODUCTS_PER_GROUP);
  const lastPlatform = normalizePlatform(options.lastPlatform);
  const platformCounts = options.platformCounts instanceof Map ? options.platformCounts : new Map();
  const platformPriority = buildPlatformPriorityMap(platformCounts, lastPlatform, candidates);

  return [...candidates]
    .sort((left, right) => {
      const leftPlatform = normalizePlatform(left.platform);
      const rightPlatform = normalizePlatform(right.platform);
      const leftPriority = platformPriority.get(leftPlatform) ?? Number.MAX_SAFE_INTEGER;
      const rightPriority = platformPriority.get(rightPlatform) ?? Number.MAX_SAFE_INTEGER;
      if (leftPriority !== rightPriority) return leftPriority - rightPriority;
      return compareQueueRows({ payload: { product: left } }, { payload: { product: right } });
    })
    .slice(0, count);
}

function shouldRunQueueMaintenance(options = {}) {
  if (options.forceMaintenance) return true;
  if (!options.lightMode) return true;
  return new Date().getUTCMinutes() % 10 === 0;
}

function getQueueRowQuality(row) {
  return row?.payload?.quality || scoreDispatchProduct(row?.payload?.product || {});
}

function compareQueueRows(a, b) {
  const qualityA = getQueueRowQuality(a);
  const qualityB = getQueueRowQuality(b);
  if (qualityB.score !== qualityA.score) return qualityB.score - qualityA.score;

  const tierRank = { premium: 3, ok: 2, fallback: 1 };
  const tierDiff = (tierRank[qualityB.tier] || 0) - (tierRank[qualityA.tier] || 0);
  if (tierDiff !== 0) return tierDiff;

  const createdA = new Date(a?.created_at || 0).getTime();
  const createdB = new Date(b?.created_at || 0).getTime();
  return createdB - createdA;
}

export function buildDispatchQueueItems({
  product,
  baseUrl,
  categorySlug,
  aiCaption,
  whatsappTargets,
  telegramTargets,
  fallbackWhatsappGroupId,
  fallbackTelegramChatId,
}) {
  const items = [];
  const snapshot = buildSnapshot(product);
  const normalizedCategory = normalizeCategorySlug(categorySlug);
  const quality = scoreDispatchProduct({ ...product, category: categorySlug || product.category });

  for (const target of whatsappTargets || []) {
    items.push({
      channel: 'whatsapp',
      target_ref: buildTargetRef('whatsapp', target.group_jid),
      group_jid: target.group_jid,
      product_id: String(product.id),
      product_slug: product.slug || null,
      category_slug: normalizedCategory || null,
      payload: {
        base_url: baseUrl,
        ai_caption: aiCaption || null,
        subject: target.subject || null,
        group_jid: target.group_jid,
        delay_minutes: resolveDispatchDelayMinutes(target.whatsapp_delay_minutes || 60),
        quality,
        product: snapshot,
      },
    });
  }

  if (!items.some((item) => item.channel === 'whatsapp') && fallbackWhatsappGroupId) {
    items.push({
      channel: 'whatsapp',
      target_ref: buildTargetRef('whatsapp', `fallback:${fallbackWhatsappGroupId}`),
      group_jid: null,
      product_id: String(product.id),
      product_slug: product.slug || null,
      category_slug: normalizedCategory || null,
      payload: {
        base_url: baseUrl,
        ai_caption: aiCaption || null,
        subject: 'Grupo padrao',
        group_jid: fallbackWhatsappGroupId,
        delay_minutes: resolveDispatchDelayMinutes(60),
        quality,
        product: snapshot,
      },
    });
  }

  for (const target of telegramTargets || []) {
    items.push({
      channel: 'telegram',
      target_ref: buildTargetRef('telegram', target.telegram_chat_id),
      group_jid: target.group_jid || null,
      product_id: String(product.id),
      product_slug: product.slug || null,
      category_slug: normalizedCategory || null,
      payload: {
        base_url: baseUrl,
        chat_id: target.telegram_chat_id,
        delay_minutes: resolveDispatchDelayMinutes(target.telegram_delay_minutes || 60),
        quality,
        product: snapshot,
      },
    });
  }

  if (!items.some((item) => item.channel === 'telegram') && fallbackTelegramChatId) {
    items.push({
      channel: 'telegram',
      target_ref: buildTargetRef('telegram', `fallback:${fallbackTelegramChatId}`),
      group_jid: null,
      product_id: String(product.id),
      product_slug: product.slug || null,
      category_slug: normalizedCategory || null,
      payload: {
        base_url: baseUrl,
        chat_id: fallbackTelegramChatId,
        delay_minutes: resolveDispatchDelayMinutes(60),
        quality,
        product: snapshot,
      },
    });
  }

  return items;
}

export async function enqueueDispatchQueueItems(env, items) {
  if (!items.length) return [];

  const supabase = getSupabaseAdmin(env);
  const rows = items.map((item) => ({
    channel: item.channel,
    target_ref: item.target_ref,
    group_jid: item.group_jid ?? null,
    product_id: String(item.product_id),
    product_slug: item.product_slug ?? null,
    category_slug: normalizeCategorySlug(item.category_slug) || null,
    payload: item.payload ?? {},
    status: 'pending',
    available_after: item.available_after ?? toIsoNow(),
  }));

  const { data, error } = await supabase
    .from('whatsapp_dispatch_queue')
    .upsert(rows, { onConflict: 'channel,target_ref,product_id', ignoreDuplicates: true })
    .select('*');

  if (error) throw error;
  return data || [];
}

async function loadPendingQueueRows(env, limit = 100) {
  const supabase = getSupabaseAdmin(env);
  const scanLimit = Math.min(
    MAX_QUEUE_SCAN,
    Math.max(Math.max(1, Number(limit) || 50) * 20, 120),
  );
  const { data, error } = await supabase
    .from('whatsapp_dispatch_queue')
    .select('*')
    .eq('status', 'pending')
    .lte('available_after', toIsoNow())
    .order('available_after', { ascending: true })
    .order('created_at', { ascending: false })
    .limit(scanLimit);

  if (error) throw error;
  return data || [];
}

async function claimQueueRow(env, row) {
  const supabase = getSupabaseAdmin(env);
  const { data, error } = await supabase
    .from('whatsapp_dispatch_queue')
    .update({
      status: 'processing',
      attempt_count: Number(row.attempt_count || 0) + 1,
      last_attempt_at: toIsoNow(),
      error_message: null,
    })
    .eq('id', row.id)
    .eq('status', 'pending')
    .select('*')
    .single();

  if (error) return null;
  return data;
}

async function updateQueueRow(env, rowId, changes) {
  const supabase = getSupabaseAdmin(env);
  const { error } = await supabase
    .from('whatsapp_dispatch_queue')
    .update(changes)
    .eq('id', rowId);

  if (error) throw error;
}

function chunkList(items, size = UPDATE_BATCH_SIZE) {
  const output = [];
  for (let index = 0; index < items.length; index += size) {
    output.push(items.slice(index, index + size));
  }
  return output;
}

async function updateQueueRowsInBatches(env, ids, changes) {
  const supabase = getSupabaseAdmin(env);
  let updated = 0;

  for (const batch of chunkList((ids || []).filter(Boolean))) {
    if (!batch.length) continue;
    const { error } = await supabase
      .from('whatsapp_dispatch_queue')
      .update(changes)
      .in('id', batch);

    if (error) throw error;
    updated += batch.length;
  }

  return updated;
}

async function cancelInactiveWhatsappQueueRows(env, activeTargets) {
  const supabase = getSupabaseAdmin(env);
  const activeGroupIds = new Set((activeTargets || []).map((target) => target.group_jid).filter(Boolean));

  const { data, error } = await supabase
    .from('whatsapp_dispatch_queue')
    .select('id, group_jid, payload')
    .eq('channel', 'whatsapp')
    .in('status', ['pending', 'processing'])
    .order('created_at', { ascending: true })
    .limit(MAX_QUEUE_BATCH * 5);

  if (error) throw error;

  const staleIds = (data || [])
    .filter((row) => {
      const resolvedGroupJid = row.group_jid || row.payload?.group_jid || null;
      return !resolvedGroupJid || !activeGroupIds.has(resolvedGroupJid);
    })
    .map((row) => row.id);

  if (!staleIds.length) {
    return 0;
  }

  return updateQueueRowsInBatches(env, staleIds, {
    status: 'cancelled',
    error_message: 'Destino inativo ou legado removido do roteamento.',
  });
}

async function cancelExpiredPendingQueueRows(env) {
  const supabase = getSupabaseAdmin(env);
  const cutoff = new Date(Date.now() - STALE_PENDING_HOURS * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from('whatsapp_dispatch_queue')
    .select('id')
    .eq('status', 'pending')
    .lt('created_at', cutoff)
    .order('created_at', { ascending: true })
    .limit(MAX_QUEUE_SCAN);

  if (error) throw error;

  const expiredIds = (data || []).map((row) => row.id).filter(Boolean);
  if (!expiredIds.length) return 0;

  return updateQueueRowsInBatches(env, expiredIds, {
    status: 'cancelled',
    error_message: 'Oferta expirada na fila antes do envio.',
  });
}

async function cancelDuplicatePendingQueueRows(env) {
  const supabase = getSupabaseAdmin(env);
  const { data, error } = await supabase
    .from('whatsapp_dispatch_queue')
    .select('id, channel, target_ref, created_at')
    .in('status', ['pending', 'processing'])
    .order('created_at', { ascending: false })
    .limit(MAX_QUEUE_SCAN);

  if (error) throw error;

  const keepers = new Set();
  const duplicateIds = [];

  for (const row of data || []) {
    const key = `${row.channel}:${row.target_ref}`;
    if (keepers.has(key)) {
      duplicateIds.push(row.id);
      continue;
    }
    keepers.add(key);
  }

  if (!duplicateIds.length) return 0;

  return updateQueueRowsInBatches(env, duplicateIds, {
    status: 'cancelled',
    error_message: 'Fila compactada para manter somente a proxima oferta por destino.',
  });
}

async function ensureAutomaticBackfill(env, targets) {
  const supabase = getSupabaseAdmin(env);
  const baseUrl = String(env.APP_URL || env.PUBLIC_SITE_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
  const eligibleTargets = (targets || []).filter((target) => target.group_jid);

  if (!eligibleTargets.length) return [];

  const targetIds = eligibleTargets.map((target) => target.group_jid);

  const { data: queueRows, error: queueError } = await supabase
    .from('whatsapp_dispatch_queue')
    .select('group_jid, product_id, status, channel')
    .in('group_jid', targetIds)
    .in('status', ['pending', 'processing'])
    .order('created_at', { ascending: false })
    .limit(800);

  if (queueError) throw queueError;

  const queuedByGroup = new Map();
  for (const row of queueRows || []) {
    const key = row.group_jid;
    if (!queuedByGroup.has(key)) {
      queuedByGroup.set(key, new Set());
    }
    queuedByGroup.get(key).add(String(row.product_id));
  }

  const groupsNeedingBackfill = eligibleTargets.filter((target) => !queuedByGroup.get(target.group_jid)?.size);
  if (!groupsNeedingBackfill.length) return [];

  const snapshotProducts = await getProductsSnapshot(env);
  let recentProducts = Array.isArray(snapshotProducts) && snapshotProducts.length
    ? snapshotProducts.slice(0, AUTO_BACKFILL_LOOKBACK)
    : null;

  if (!recentProducts?.length) {
    const { data: dbProducts, error: productsError } = await supabase
      .from('products')
      .select('id,slug,name,description,platform,price,old_price,coupon_code,image_url,category,created_at')
      .order('created_at', { ascending: false })
      .limit(AUTO_BACKFILL_LOOKBACK);

    if (productsError) throw productsError;
    recentProducts = dbProducts || [];
  }

  const { data: recentLogs, error: logsError } = await supabase
    .from('whatsapp_dispatch_logs')
    .select('group_jid, product_id, channel')
    .in('group_jid', groupsNeedingBackfill.map((target) => target.group_jid))
    .order('sent_at', { ascending: false })
    .limit(800);

  if (logsError) throw logsError;

  const recentLogProductIds = [...new Set((recentLogs || []).map((row) => row.product_id).filter(Boolean))];
  let logProductsById = new Map();
  if (recentLogProductIds.length) {
    const { data: logProducts, error: logProductsError } = await supabase
      .from('products')
      .select('id, platform')
      .in('id', recentLogProductIds);

    if (logProductsError) throw logProductsError;
    logProductsById = new Map((logProducts || []).map((product) => [String(product.id), product]));
  }

  const sentByGroup = new Map();
  const lastPlatformByGroup = new Map();
  const platformCountsByGroup = new Map();
  for (const row of recentLogs || []) {
    const key = row.group_jid;
    if (!sentByGroup.has(key)) {
      sentByGroup.set(key, new Set());
    }
    sentByGroup.get(key).add(String(row.product_id));

    const product = logProductsById.get(String(row.product_id));
    const productPlatform = normalizePlatform(product?.platform);
    if (!platformCountsByGroup.has(key)) {
      platformCountsByGroup.set(key, new Map());
    }
    if (productPlatform) {
      const platformCounts = platformCountsByGroup.get(key);
      platformCounts.set(productPlatform, (platformCounts.get(productPlatform) || 0) + 1);
    }

    if (!lastPlatformByGroup.has(key)) {
      if (productPlatform) {
        lastPlatformByGroup.set(key, productPlatform);
      }
    }
  }

  const queueItems = [];

  for (const target of groupsNeedingBackfill) {
    const queuedIds = queuedByGroup.get(target.group_jid) || new Set();
    const sentIds = sentByGroup.get(target.group_jid) || new Set();
    const targetCategory = normalizeCategorySlug(target.category_slug);
    const targetIsGeneral =
      target.group_type === 'general' ||
      !targetCategory ||
      targetCategory === 'geral' ||
      targetCategory === 'general';
    const lastPlatform = lastPlatformByGroup.get(target.group_jid) || null;

    const candidates = (recentProducts || [])
      .filter((product) => {
        if (targetIsGeneral) return true;
        return resolveBackfillCategorySlug(product) === targetCategory;
      })
      .filter((product) => !queuedIds.has(String(product.id)))
      .filter((product) => !sentIds.has(String(product.id)))
      .sort((a, b) => compareQueueRows({ payload: { product: a } }, { payload: { product: b } }));

    const selectedCandidates = selectBackfillCandidates(candidates, {
      count: AUTO_BACKFILL_PRODUCTS_PER_GROUP,
      lastPlatform,
      platformCounts: platformCountsByGroup.get(target.group_jid) || new Map(),
    });

    for (const product of selectedCandidates) {
      queueItems.push(
        ...buildDispatchQueueItems({
          product,
          baseUrl,
          categorySlug: resolveBackfillCategorySlug(product),
          aiCaption: null,
          whatsappTargets: [target],
          telegramTargets: target.allow_telegram_post && target.telegram_chat_id ? [target] : [],
          fallbackWhatsappGroupId: null,
          fallbackTelegramChatId: null,
        }),
      );
    }
  }

  if (!queueItems.length) return [];
  return enqueueDispatchQueueItems(env, queueItems);
}

function pickUniqueTargets(rows) {
  const seen = new Set();
  const selected = [];

  for (const row of [...rows].sort(compareQueueRows)) {
    const key = `${row.channel}:${row.target_ref}`;
    if (seen.has(key)) continue;
    seen.add(key);
    selected.push(row);
  }

  return selected;
}

async function loadLatestSentMap(env) {
  const supabase = getSupabaseAdmin(env);
  const { data, error } = await supabase
    .from('whatsapp_dispatch_logs')
    .select('group_jid, channel, sent_at, created_at, status')
    .eq('status', 'sent')
    .order('sent_at', { ascending: false })
    .limit(1200);

  if (error) throw error;

  const latestMap = new Map();
  for (const row of data || []) {
    const key = buildDelayKey(row.channel, row.group_jid || null);
    if (latestMap.has(key)) continue;
    latestMap.set(key, row.sent_at || row.created_at || null);
  }

  return latestMap;
}

function getDelayStateFromMap(latestSentMap, { groupJid = null, channel, delayMinutes }) {
  const latest = latestSentMap.get(buildDelayKey(channel, groupJid));
  if (!latest) {
    return { allowed: true, nextAllowedAt: null, latest: null };
  }

  const sentAt = new Date(latest);
  if (Number.isNaN(sentAt.getTime())) {
    return { allowed: true, nextAllowedAt: null, latest };
  }

  const nextAllowedAt = addMinutes(sentAt, Number(delayMinutes || 0));
  return {
    allowed: nextAllowedAt.getTime() <= Date.now(),
    nextAllowedAt: nextAllowedAt.toISOString(),
    latest,
  };
}

function markSentInMap(latestSentMap, { groupJid = null, channel }, sentAtIso) {
  latestSentMap.set(buildDelayKey(channel, groupJid), sentAtIso || toIsoNow());
}

async function sendWhatsappDispatch(env, row) {
  const evolutionUrl = String(env.EVOLUTION_API_URL || '').replace(/\/$/, '');
  const instanceName = encodeURIComponent(env.EVOLUTION_INSTANCE_NAME || '');
  const payload = row.payload || {};
  const product = payload.product || {};
  const groupJid = payload.group_jid || row.group_jid;
  const imageUrl = normalizeAbsoluteUrl(product.image_url);

  if (!evolutionUrl || !env.EVOLUTION_API_KEY || !instanceName || !groupJid) {
    throw new Error('Destino do WhatsApp nao configurado.');
  }
  if (!imageUrl) {
    throw new Error('Imagem do produto invalida para envio no WhatsApp.');
  }

  const message = buildWhatsappMessage(
    product,
    buildTrackedLink(payload.base_url, product, 'w'),
    payload.ai_caption || null,
  );

  const response = await fetch(`${evolutionUrl}/message/sendMedia/${instanceName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.EVOLUTION_API_KEY,
    },
    body: JSON.stringify({
      number: groupJid,
      mediatype: 'image',
      mimetype: 'image/jpeg',
      caption: message,
      media: imageUrl,
      fileName: `${product.slug || product.id || 'produto'}.jpg`,
      linkPreview: true,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.response?.message || data?.message || `WhatsApp ${response.status}`);
  }

  return data;
}

async function sendTelegramDispatch(env, settings, row) {
  const payload = row.payload || {};
  const product = payload.product || {};
  const chatId = payload.chat_id;
  const imageUrl = normalizeAbsoluteUrl(product.image_url);

  if (!settings?.telegram_bot_token || !chatId) {
    throw new Error('Destino do Telegram nao configurado.');
  }
  if (!imageUrl) {
    throw new Error('Imagem do produto invalida para envio no Telegram.');
  }

  const response = await fetch(`https://api.telegram.org/bot${settings.telegram_bot_token}/sendPhoto`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      photo: imageUrl,
      caption: buildTelegramMessage(product, buildTrackedLink(payload.base_url, product, 't')),
      parse_mode: 'Markdown',
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.ok === false) {
    throw new Error(data?.description || `Telegram ${response.status}`);
  }

  return data;
}

export async function runDispatchQueue(env, options = {}) {
  const limit = Math.min(MAX_QUEUE_BATCH, Math.max(1, Number(options.limit) || 40));
  const runMaintenance = shouldRunQueueMaintenance(options);
  const supabase = getSupabaseAdmin(env);
  const settings = await getGlobalSettingsCached(env).catch(() => ({}));
  const targets = await getActiveWhatsappTargets(env);
  const cancelledInactive = runMaintenance ? await cancelInactiveWhatsappQueueRows(env, targets) : 0;
  const cancelledExpired = runMaintenance ? await cancelExpiredPendingQueueRows(env) : 0;
  const cancelledDuplicate = runMaintenance ? await cancelDuplicatePendingQueueRows(env) : 0;
  await ensureAutomaticBackfill(env, targets);
  const targetMap = new Map(targets.map((target) => [target.group_jid, target]));
  const pendingRows = pickUniqueTargets(await loadPendingQueueRows(env, limit)).slice(0, limit);
  const latestSentMap = await loadLatestSentMap(env);

  const summary = {
    scanned: pendingRows.length,
    sent: 0,
    delayed: 0,
    failed: 0,
    cancelled: 0,
    cancelled_stale: cancelledInactive,
    cancelled_expired: cancelledExpired,
    cancelled_duplicate: cancelledDuplicate,
    processed: [],
  };

  for (const row of pendingRows) {
    const currentTarget = row.group_jid ? targetMap.get(row.group_jid) : null;
    const payload = row.payload || {};
    const delayMinutes = row.channel === 'telegram'
      ? resolveDispatchDelayMinutes(currentTarget?.telegram_delay_minutes ?? payload.delay_minutes ?? 60)
      : resolveDispatchDelayMinutes(currentTarget?.whatsapp_delay_minutes ?? payload.delay_minutes ?? 60);

    if (row.group_jid && !currentTarget && payload.group_jid !== row.group_jid) {
      await updateQueueRow(env, row.id, {
        status: 'cancelled',
        error_message: 'Grupo nao esta mais ativo para roteamento.',
      });
      summary.cancelled += 1;
      summary.processed.push({ id: row.id, status: 'cancelled' });
      continue;
    }

    const delayState = getDelayStateFromMap(latestSentMap, {
      groupJid: row.group_jid,
      channel: row.channel,
      delayMinutes,
    });

    if (!delayState.allowed) {
      await updateQueueRow(env, row.id, {
        available_after: delayState.nextAllowedAt,
      });
      summary.delayed += 1;
      summary.processed.push({ id: row.id, status: 'delayed', next_allowed_at: delayState.nextAllowedAt });
      continue;
    }

    const claimed = await claimQueueRow(env, row);
    if (!claimed) continue;

    try {
      const responsePayload = row.channel === 'telegram'
        ? await sendTelegramDispatch(env, settings, claimed)
        : await sendWhatsappDispatch(env, claimed);

      await updateQueueRow(env, claimed.id, {
        status: 'sent',
        sent_at: toIsoNow(),
        error_message: null,
      });

      await logDispatchAttempt(env, {
        group_jid: claimed.group_jid ?? null,
        channel: claimed.channel,
        product_id: claimed.product_id,
        product_slug: claimed.product_slug,
        category_slug: claimed.category_slug,
        status: 'sent',
        payload: {
          queue_id: claimed.id,
          target_ref: claimed.target_ref,
          response: responsePayload,
        },
      });

      markSentInMap(latestSentMap, {
        groupJid: claimed.group_jid ?? null,
        channel: claimed.channel,
      }, toIsoNow());

      summary.sent += 1;
      summary.processed.push({ id: claimed.id, status: 'sent' });
    } catch (error) {
      const attempts = Number(claimed.attempt_count || 1);
      const willFail = attempts >= 3;
      const nextRetry = retryAvailableAfter(attempts);

      await updateQueueRow(env, claimed.id, {
        status: willFail ? 'failed' : 'pending',
        available_after: willFail ? claimed.available_after : nextRetry,
        error_message: error.message,
      });

      await logDispatchAttempt(env, {
        group_jid: claimed.group_jid ?? null,
        channel: claimed.channel,
        product_id: claimed.product_id,
        product_slug: claimed.product_slug,
        category_slug: claimed.category_slug,
        status: 'failed',
        available_after: willFail ? null : nextRetry,
        payload: {
          queue_id: claimed.id,
          target_ref: claimed.target_ref,
          attempt_count: attempts,
          error: error.message,
          terminal: willFail,
        },
      });

      summary.failed += 1;
      summary.processed.push({ id: claimed.id, status: willFail ? 'failed' : 'retrying', error: error.message });
    }
  }

  if (runMaintenance) {
    const { count } = await supabase
      .from('whatsapp_dispatch_queue')
      .select('*', { count: 'planned', head: true })
      .eq('status', 'pending');

    summary.pending_total = count || 0;
  } else {
    summary.pending_total = null;
  }
  return summary;
}
