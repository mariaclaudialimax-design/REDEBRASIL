
import { json, requireAdmin } from './_email-audience.js';
import { deleteCacheKey, getJsonCache, putJsonCache } from './cache-utils.js';

const DEFAULT_IMPORT_DELAY_MS = 2500;
const MAX_IMPORT_DELAY_MS = 15000;
const MIN_IMPORT_DELAY_MS = 1000;
const MAX_IMPORT_BATCH_SIZE = 80;
const WHATSAPP_TARGETS_CACHE_KEY = 'whatsapp_active_targets_v1';
const WHATSAPP_TARGETS_CACHE_TTL = 90;

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function toIsoNow() {
  return new Date().toISOString();
}

function toDbSafe(value) {
  return value === undefined ? null : value;
}

function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

function isObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shortGroupSuffix(groupJid) {
  return String(groupJid || '')
    .replace(/@g\.us$/i, '')
    .replace(/[^a-z0-9]+/gi, '')
    .slice(-6)
    .toLowerCase();
}

export function sanitizeWhatsappInviteLink(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.hostname.includes('chat.whatsapp.com')) {
      const inviteCode = url.pathname.split('/').filter(Boolean).pop();
      if (inviteCode) return `https://chat.whatsapp.com/${inviteCode}`;
    }
  } catch {
    return raw;
  }
  return raw;
}

function arrayBufferToBase64(arrayBuffer) {
  let binary = '';
  const bytes = new Uint8Array(arrayBuffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function clampImportDelay(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return DEFAULT_IMPORT_DELAY_MS;
  return Math.max(MIN_IMPORT_DELAY_MS, Math.min(MAX_IMPORT_DELAY_MS, Math.round(numeric)));
}

export function normalizePhoneNumber(input, defaultCountryCode = '55') {
  const raw = String(input || '').trim();
  if (raw.endsWith('@s.whatsapp.net')) return raw.replace('@s.whatsapp.net', '');
  const digits = String(input || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.length >= 12) return digits;
  if (digits.length >= 10 && digits.length <= 11) return `${defaultCountryCode}${digits}`;
  return digits;
}

export function toParticipantJid(input) {
  const digits = normalizePhoneNumber(input);
  if (!digits) return '';
  return digits.includes('@') ? digits : `${digits}@s.whatsapp.net`;
}

function toPhoneDigits(participantJid) {
  return String(participantJid || '').replace('@s.whatsapp.net', '').replace(/\D+/g, '');
}

function looksLikeGroupJid(value) {
  return typeof value === 'string' && value.endsWith('@g.us');
}

function looksLikeParticipantJid(value) {
  return typeof value === 'string' && value.endsWith('@s.whatsapp.net');
}

function deepCollectArrays(input, bucket = [], seen = new Set()) {
  if (!input || seen.has(input)) return bucket;
  seen.add(input);
  if (Array.isArray(input)) {
    bucket.push(input);
    input.forEach((entry) => deepCollectArrays(entry, bucket, seen));
    return bucket;
  }
  if (isObject(input)) {
    Object.values(input).forEach((entry) => deepCollectArrays(entry, bucket, seen));
  }
  return bucket;
}

function pickString(...values) {
  return values.find((value) => typeof value === 'string' && value.trim())?.trim() || '';
}

function pickNumber(...values) {
  for (const value of values) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return 0;
}

function normalizeGroupRecord(entry) {
  if (!isObject(entry)) return null;
  const groupJid = pickString(entry.groupJid, entry.jid, entry.id, entry.remoteJid, entry.remote_jid, entry?.groupMetadata?.id);
  if (!looksLikeGroupJid(groupJid)) return null;
  const subject = pickString(entry.subject, entry.name, entry.subjectOwner, entry?.groupMetadata?.subject, 'Grupo sem nome');
  const description = pickString(entry.description, entry.desc, entry?.desc?.body, entry?.groupMetadata?.desc) || null;
  const pictureUrl = pickString(entry.pictureUrl, entry.picture_url, entry.profilePictureUrl, entry.imageUrl) || null;
  const inviteCode = pickString(entry.inviteCode, entry.invite_code) || null;
  const ownerJid = pickString(entry.owner, entry.ownerJid, entry.owner_jid) || null;
  const memberCount = pickNumber(entry.participantsCount, entry.size, entry.memberCount, entry.membersCount, entry.count);
  return { group_jid: groupJid, subject, description, picture_url: pictureUrl, invite_code: inviteCode, owner_jid: ownerJid, member_count: memberCount, metadata: entry };
}

function normalizeParticipantRecord(entry) {
  if (!entry) return null;
  if (typeof entry === 'string') {
    const participantJid = looksLikeParticipantJid(entry) ? entry : toParticipantJid(entry);
    if (!participantJid) return null;
    return { participant_jid: participantJid, phone_number: toPhoneDigits(participantJid), display_name: null, role: null, metadata: {} };
  }
  if (!isObject(entry)) return null;
  const participantJid = pickString(entry.id, entry.jid, entry.participantJid, entry.participant_jid, entry.number, entry.phone);
  const normalizedJid = looksLikeParticipantJid(participantJid) ? participantJid : toParticipantJid(participantJid);
  if (!normalizedJid) return null;
  return { participant_jid: normalizedJid, phone_number: toPhoneDigits(normalizedJid), display_name: pickString(entry.name, entry.notify, entry.pushName, entry.displayName) || null, role: pickString(entry.admin, entry.role, entry.type, entry.level) || null, metadata: entry };
}

function extractGroups(payload) {
  const arrays = deepCollectArrays(payload);
  const groups = [];
  for (const list of arrays) {
    for (const entry of list) {
      const normalized = normalizeGroupRecord(entry);
      if (normalized) groups.push(normalized);
    }
  }
  return uniqueBy(groups, (entry) => entry.group_jid);
}

function extractParticipants(payload) {
  const arrays = deepCollectArrays(payload);
  const participants = [];
  for (const list of arrays) {
    for (const entry of list) {
      const normalized = normalizeParticipantRecord(entry);
      if (normalized) participants.push(normalized);
    }
  }
  return uniqueBy(participants, (entry) => entry.participant_jid);
}

function uniqueBy(list, selector) {
  const map = new Map();
  for (const item of list) { map.set(selector(item), item); }
  return Array.from(map.values());
}

export function normalizeCategorySlug(value) {
    const CATEGORY_SLUG_ALIASES = new Map([
        ['fitness', 'esportes-e-lazer'], ['esportes', 'esportes-e-lazer'], ['casa', 'casa-e-decoracao'], ['decoracao', 'casa-e-decoracao'],
        ['eletro', 'eletronicos'], ['eletronico', 'eletronicos'], ['eletronicos', 'eletronicos'], ['auto', 'automotivo'],
        ['baby', 'bebes'], ['elas', 'moda-e-acessorios'], ['beleza', 'beleza-e-saude'], ['geral', 'geral'], ['general', 'geral']
    ]);
    const normalized = String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' e ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/-+/g, '-');
    return CATEGORY_SLUG_ALIASES.get(normalized) || normalized;
}

async function parseJsonSafe(response) {
  const text = await response.text().catch(() => '');
  if (!text) return {};
  try { return JSON.parse(text); } catch { return { raw: text }; }
}

async function evolutionAttempt(env, candidate) {
  const instanceName = encodeURIComponent(env.EVOLUTION_INSTANCE_NAME || '');
  const baseUrl = String(env.EVOLUTION_API_URL || '').replace(/\/$/, '');
  const path = candidate.path.replace('{instance}', instanceName);
  const response = await fetch(`${baseUrl}${path}`, {
    method: candidate.method || 'GET',
    headers: { 'Content-Type': 'application/json', apikey: env.EVOLUTION_API_KEY, ...(candidate.headers || {}) },
    body: candidate.body ? JSON.stringify(candidate.body) : undefined,
  });
  const payload = await parseJsonSafe(response);
  return { ok: response.ok, status: response.status, payload, candidate };
}

export async function evolutionRequest(env, candidates, label) {
  if (!env.EVOLUTION_API_URL || !env.EVOLUTION_API_KEY || !env.EVOLUTION_INSTANCE_NAME) throw new Error('Evolution API não configurada completamente.');
  let lastFailure = null;
  for (const candidate of candidates) {
    const result = await evolutionAttempt(env, candidate);
    if (result.ok) return result.payload;
    lastFailure = result;
  }
  const details = lastFailure?.payload?.response?.message || lastFailure?.payload?.message || lastFailure?.status || 'sem detalhes';
  throw new Error(`Falha na Evolution ao executar ${label}: ${details}`);
}

export async function fetchEvolutionGroups(env) {
  const payload = await evolutionRequest(env, [
    { method: 'GET', path: '/group/fetchAllGroups/{instance}?getParticipants=true' },
    { method: 'GET', path: '/group/fetchAllGroups/{instance}' },
    { method: 'POST', path: '/group/fetchAllGroups/{instance}', body: {} },
  ], 'listagem de grupos');
  return extractGroups(payload);
}

export async function fetchEvolutionParticipants(env, groupJid) {
  const encoded = encodeURIComponent(groupJid);
  try {
    const payload = await evolutionRequest(env, [
      { method: 'GET', path: `/group/findParticipants/{instance}?groupJid=${encoded}` },
      { method: 'POST', path: '/group/findParticipants/{instance}', body: { groupJid } },
      { method: 'GET', path: `/group/findGroupInfos/{instance}?groupJid=${encoded}` },
    ], 'leitura de participantes');
    const participants = extractParticipants(payload);
    if (participants.length) return participants;
  } catch (error) {}
  const groupsPayload = await evolutionRequest(env, [{ method: 'GET', path: '/group/fetchAllGroups/{instance}?getParticipants=true' }], 'fallback de participantes');
  const groups = extractGroups(groupsPayload);
  const match = groups.find((group) => group.group_jid === groupJid);
  return extractParticipants(match?.metadata?.participants || []);
}

export async function createEvolutionGroup(env, { subject, description, participants }) {
  const cleanedParticipants = unique((participants || []).map((value) => toParticipantJid(value)));
  const payload = await evolutionRequest(env, [{ method: 'POST', path: '/group/createGroup/{instance}', body: { subject, description, participants: cleanedParticipants } }], 'criação de grupo');
  const [group] = extractGroups(payload);
  if (group) return group;
  const groupJid = pickString(payload?.groupJid, payload?.id, payload?.jid);
  if (!groupJid) throw new Error('Grupo criado, mas a Evolution não retornou o JID.');
  return { group_jid: groupJid, subject, description: description || null, picture_url: null, invite_code: null, owner_jid: null, member_count: cleanedParticipants.length, metadata: payload };
}

export async function updateEvolutionGroup(env, groupJid, { subject, description }) {
  if (subject) await evolutionRequest(env, [{ method: 'PUT', path: '/group/updateGroupSubject/{instance}', body: { groupJid, subject } }], 'atualização de nome');
  if (description !== undefined) await evolutionRequest(env, [{ method: 'PUT', path: '/group/updateGroupDescription/{instance}', body: { groupJid, description } }], 'atualização de descrição');
}

export async function updateEvolutionGroupPicture(env, groupJid, imageInput) {
  if (!imageInput) return null;
  let image = imageInput;
  if (/^https?:\/\//i.test(imageInput)) {
    const response = await fetch(imageInput);
    if (!response.ok) throw new Error(`Falha ao baixar imagem: ${response.status}`);
    image = arrayBufferToBase64(await response.arrayBuffer());
  }
  return evolutionRequest(env, [{ method: 'PUT', path: '/group/updateGroupPicture/{instance}', body: { groupJid, image } }], 'atualizacao de foto');
}

export async function fetchEvolutionInviteCode(env, groupJid) {
  const payload = await evolutionRequest(env, [{ method: 'GET', path: `/group/inviteCode/{instance}?groupJid=${encodeURIComponent(groupJid)}` }], 'geracao de link');
  return pickString(payload?.inviteCode, payload?.code, payload?.invite_code, payload?.response?.inviteCode);
}

export async function leaveEvolutionGroup(env, groupJid) {
  return evolutionRequest(env, [{ method: 'DELETE', path: `/group/leaveGroup/{instance}?groupJid=${encodeURIComponent(groupJid)}` }], 'saida do grupo');
}

export async function updateEvolutionParticipants(env, groupJid, participants, action) {
  const cleanedParticipants = unique((participants || []).map((value) => toParticipantJid(value)));
  if (!cleanedParticipants.length) return { ok: true, participants: [] };
  const payload = await evolutionRequest(env, [{ method: 'PUT', path: '/group/updateParticipant/{instance}', body: { groupJid, action, participants: cleanedParticipants } }], `atualização de participantes (${action})`);
  return { ok: true, participants: cleanedParticipants, payload };
}

export async function sendEvolutionText(env, groupJid, text) {
  return evolutionRequest(env, [{ method: 'POST', path: '/message/sendText/{instance}', body: { number: groupJid, text, linkPreview: false } }], 'envio de mensagem');
}

export async function upsertWhatsappGroups(env, groups) {
  const db = env.DB;
  if (!groups.length || !db) return [];
  const now = toIsoNow();
  for (const group of groups) {
    const slug = slugify(group.subject || group.group_jid);
    await db.prepare(`
      INSERT INTO whatsapp_groups (group_jid, subject, slug, public_title, public_description, description, picture_url, logo_url, invite_code, owner_jid, member_count, capacity_current, metadata, last_sync_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(group_jid) DO UPDATE SET subject=excluded.subject, slug=excluded.slug, public_title=excluded.public_title, public_description=excluded.public_description, description=excluded.description, picture_url=excluded.picture_url, logo_url=excluded.logo_url, invite_code=excluded.invite_code, owner_jid=excluded.owner_jid, member_count=excluded.member_count, capacity_current=excluded.capacity_current, metadata=excluded.metadata, last_sync_at=excluded.last_sync_at, updated_at=excluded.updated_at
    `).bind(group.group_jid, group.subject || 'Sem nome', slug, group.subject || 'Sem nome', group.description, group.description, group.picture_url, group.picture_url, group.invite_code, group.owner_jid, Number(group.member_count || 0), Number(group.member_count || 0), JSON.stringify(group.metadata || {}), now, now).run();
  }
  await deleteCacheKey(env, WHATSAPP_TARGETS_CACHE_KEY);
  return groups;
}

export async function replaceWhatsappParticipants(env, groupJid, participants, source = 'sync') {
  const db = env.DB;
  if (!db) return;
  const now = toIsoNow();
  await db.prepare('DELETE FROM whatsapp_group_participants WHERE group_jid = ?').bind(groupJid).run();
  for (const p of participants) {
    await db.prepare('INSERT INTO whatsapp_group_participants (id, group_jid, participant_jid, phone_number, display_name, role, status, source, metadata, last_sync_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), groupJid, p.participant_jid, p.phone_number || toPhoneDigits(p.participant_jid), p.display_name, p.role, 'active', source, JSON.stringify(p.metadata || {}), now).run();
  }
  await db.prepare('UPDATE whatsapp_groups SET member_count = ?, last_sync_at = ? WHERE group_jid = ?').bind(participants.length, now, groupJid).run();
}

export async function updateWhatsappGroupRecord(env, groupJid, changes) {
  const db = env.DB;
  if (!db) return;
  const now = toIsoNow();
  const keys = Object.keys(changes).filter(k => changes[k] !== undefined);
  if (keys.length === 0) return;
  const setClause = keys.map(k => `${k} = ?`).join(', ');
  const values = keys.map(k => (typeof changes[k] === 'object' && changes[k] !== null) ? JSON.stringify(changes[k]) : changes[k]);
  await db.prepare(`UPDATE whatsapp_groups SET ${setClause}, updated_at = ? WHERE group_jid = ?`).bind(...values, now, groupJid).run();
  await deleteCacheKey(env, WHATSAPP_TARGETS_CACHE_KEY);
}

export async function logWhatsappAction(env, entry) {
  const db = env.DB;
  if (!db) return;
  try {
    await db.prepare('INSERT INTO whatsapp_group_actions (id, group_jid, action_type, initiated_by, status, summary, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)')
      .bind(crypto.randomUUID(), entry.group_jid, entry.action_type, entry.initiated_by, entry.status || 'success', entry.summary, JSON.stringify(entry.payload || {})).run();
  } catch (e) { console.warn('Log Action Fail:', e); }
}

export async function getActiveWhatsappTargets(env) {
  const cached = await getJsonCache(env, WHATSAPP_TARGETS_CACHE_KEY);
  if (Array.isArray(cached) && cached.length) return cached;
  const db = env.DB;
  if (!db) return [];
  const { results } = await db.prepare("SELECT group_jid, subject, category_slug, group_type, whatsapp_delay_minutes, telegram_chat_id, allow_telegram_post, telegram_delay_minutes, is_default FROM whatsapp_groups WHERE is_active = 1 AND is_archived = 0 AND send_offers = 1 AND allow_auto_post = 1 AND group_jid NOT LIKE 'preset-%' ORDER BY is_default DESC, display_order ASC, subject ASC").all();
  const targets = (results || []).map(g => ({ group_jid: g.group_jid, subject: g.subject, category_slug: normalizeCategorySlug(g.category_slug), group_type: g.group_type || 'segment', whatsapp_delay_minutes: g.whatsapp_delay_minutes || 10, telegram_chat_id: g.telegram_chat_id, allow_telegram_post: !!g.allow_telegram_post, telegram_delay_minutes: g.telegram_delay_minutes || 10, is_default: !!g.is_default }));
  if (targets.length) await putJsonCache(env, WHATSAPP_TARGETS_CACHE_KEY, targets, WHATSAPP_TARGETS_CACHE_TTL);
  return targets;
}

export function resolveWhatsappTargetsForCategory(targets, categoryValue) {
  const norm = normalizeCategorySlug(categoryValue);
  const isProductGeneral = !norm || norm === 'geral';

  const isGroupGeneral = (group) =>
    group.group_type === 'general' ||
    group.category_slug === 'geral' ||
    !group.category_slug;

  if (isProductGeneral) {
    const generalGroups = targets.filter((group) => isGroupGeneral(group));
    return uniqueBy(generalGroups, (group) => `${group.group_jid}:${group.telegram_chat_id || ''}`);
  }

  const exactCategoryGroups = targets.filter((group) => normalizeCategorySlug(group.category_slug) === norm);
  if (exactCategoryGroups.length) {
    return uniqueBy(exactCategoryGroups, (group) => `${group.group_jid}:${group.telegram_chat_id || ''}`);
  }

  const fallbackGeneralGroups = targets.filter((group) => isGroupGeneral(group) && !!group.is_default);
  return uniqueBy(fallbackGeneralGroups, (group) => `${group.group_jid}:${group.telegram_chat_id || ''}`);
}

export async function getLatestDispatchLog(env, { groupJid, channel }) {
  const db = env.DB;
  if (!db) return null;
  const sql = groupJid ? "SELECT * FROM whatsapp_dispatch_logs WHERE channel = ? AND status = 'sent' AND group_jid = ? ORDER BY sent_at DESC LIMIT 1" : "SELECT * FROM whatsapp_dispatch_logs WHERE channel = ? AND status = 'sent' AND group_jid IS NULL ORDER BY sent_at DESC LIMIT 1";
  const params = groupJid ? [channel, groupJid] : [channel];
  return await db.prepare(sql).bind(...params).first();
}

export async function canDispatchWithDelay(env, { groupJid = null, channel, delayMinutes }) {
  const latest = await getLatestDispatchLog(env, { groupJid, channel });
  if (!latest || !latest.sent_at) return { allowed: true, nextAllowedAt: null, latest: null };
  const next = addMinutes(new Date(latest.sent_at), Number(delayMinutes || 0));
  return { allowed: next.getTime() <= Date.now(), nextAllowedAt: next.toISOString(), latest };
}

export async function logDispatchAttempt(env, entry) {
  const db = env.DB;
  if (!db) return;
  const payloadJson = JSON.stringify(entry.payload || {});
  const normalizedCategory = normalizeCategorySlug(entry.category_slug);
  const signature = entry.product_signature ? String(entry.product_signature) : null;
  const groupJid = entry.group_jid ?? null;
  const channel = entry.channel || 'whatsapp';
  const targetRef = entry?.target_ref
    ? String(entry.target_ref)
    : (entry?.payload?.target_ref ? String(entry.payload.target_ref) : null);
  const productSlug = entry.product_slug ?? null;
  const sentAt = entry.sent_at || toIsoNow();
  const availableAfter = entry.available_after ?? null;
  try {
    await db.prepare('INSERT INTO whatsapp_dispatch_logs (id, group_jid, channel, target_ref, product_id, product_slug, category_slug, product_signature, status, sent_at, available_after, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(
        toDbSafe(crypto.randomUUID()),
        toDbSafe(groupJid),
        toDbSafe(channel),
        toDbSafe(targetRef),
        toDbSafe(String(entry.product_id)),
        toDbSafe(productSlug),
        toDbSafe(normalizedCategory),
        toDbSafe(signature),
        toDbSafe(entry.status || 'sent'),
        toDbSafe(sentAt),
        toDbSafe(availableAfter),
        toDbSafe(payloadJson),
      )
      .run();
    return;
  } catch (error) {
    const msg = String(error?.message || '').toLowerCase();
    if (!msg.includes('product_signature') && !msg.includes('target_ref')) throw error;
  }

  await db.prepare('INSERT INTO whatsapp_dispatch_logs (id, group_jid, channel, product_id, product_slug, category_slug, status, sent_at, available_after, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(
      toDbSafe(crypto.randomUUID()),
      toDbSafe(groupJid),
      toDbSafe(channel),
      toDbSafe(String(entry.product_id)),
      toDbSafe(productSlug),
      toDbSafe(normalizedCategory),
      toDbSafe(entry.status || 'sent'),
      toDbSafe(sentAt),
      toDbSafe(availableAfter),
      toDbSafe(payloadJson),
    )
    .run();
}

export async function getPublicWhatsappGroups(env) {
  const db = env.DB;
  if (!db) return [];
  const { results } = await db.prepare("SELECT group_jid, subject, public_title, public_description, invite_link, invite_code, logo_url, cover_url, category_slug, group_type, display_order, capacity_limit, capacity_current, member_count, is_default, tags FROM whatsapp_groups WHERE is_active = 1 AND is_archived = 0 AND is_public = 1 AND group_jid NOT LIKE 'preset-%' ORDER BY display_order ASC, is_default DESC, subject ASC").all();
  const groups = (results || []).map(g => ({ ...g, invite_link: sanitizeWhatsappInviteLink(g.invite_link) || (g.invite_code ? `https://chat.whatsapp.com/${g.invite_code}` : null) }));

  const generalGroups = groups.filter((group) => {
    const normalizedType = String(group.group_type || '').toLowerCase().trim();
    const normalizedCategory = normalizeCategorySlug(group.category_slug);
    return normalizedType === 'general' || normalizedCategory === 'geral' || !normalizedCategory;
  });

  if (generalGroups.length) {
    const preferred =
      generalGroups.find((group) => Number(group.is_default) === 1) ||
      generalGroups.sort((a, b) => {
        const aSeq = Number(String(a.subject || '').match(/#\s*(\d+)/)?.[1] || 0);
        const bSeq = Number(String(b.subject || '').match(/#\s*(\d+)/)?.[1] || 0);
        if (aSeq !== bSeq) return bSeq - aSeq;
        return Number(b.member_count || 0) - Number(a.member_count || 0);
      })[0];
    return preferred ? [preferred] : [];
  }

  return groups;
}

export async function importParticipantsWithDelay(env, options) {
    const { groupJid, initiatedBy, numbers, delayMs = DEFAULT_IMPORT_DELAY_MS } = options;
    const sanitized = unique(numbers.map(v => toParticipantJid(v)));
    const batch = sanitized.slice(0, MAX_IMPORT_BATCH_SIZE);
    const results = [];
    for (let i = 0; i < batch.length; i++) {
        try { await updateEvolutionParticipants(env, groupJid, [batch[i]], 'add'); results.push({ participant_jid: batch[i], ok: true }); }
        catch (e) { results.push({ participant_jid: batch[i], ok: false, error: e.message }); }
        if (i < batch.length - 1) await delay(clampImportDelay(delayMs));
    }
    await logWhatsappAction(env, { group_jid: groupJid, initiated_by: initiatedBy, action_type: 'import_participants', status: results.every(r => r.ok) ? 'success' : 'partial', summary: `${results.filter(r => r.ok).length}/${batch.length} processados`, payload: { attempted: batch.length, results } });
    return { attempted: batch.length, results };
}

export async function getWhatsappAdminContext(request, env) {
  const user = await requireAdmin(request, env);
  return { user, db: env.DB };
}

export { MAX_IMPORT_BATCH_SIZE, DEFAULT_IMPORT_DELAY_MS, json };
