import { getSupabaseAdmin, json, requireAdmin } from './_email-audience.js';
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

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function toIsoNow() {
  return new Date().toISOString();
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

function sanitizeWhatsappInviteLink(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;

  try {
    const url = new URL(raw);
    if (url.hostname.includes('chat.whatsapp.com')) {
      const inviteCode = url.pathname.split('/').filter(Boolean).pop();
      if (inviteCode) {
        return `https://chat.whatsapp.com/${inviteCode}`;
      }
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
  if (raw.endsWith('@s.whatsapp.net')) {
    return raw.replace('@s.whatsapp.net', '');
  }

  const digits = String(input || '').replace(/\D+/g, '');
  if (!digits) return '';

  if (digits.length >= 12) {
    return digits;
  }

  if (digits.length >= 10 && digits.length <= 11) {
    return `${defaultCountryCode}${digits}`;
  }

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

  const groupJid = pickString(
    entry.groupJid,
    entry.jid,
    entry.id,
    entry.remoteJid,
    entry.remote_jid,
    entry?.groupMetadata?.id,
  );

  if (!looksLikeGroupJid(groupJid)) {
    return null;
  }

  const subject = pickString(
    entry.subject,
    entry.name,
    entry.subjectOwner,
    entry?.groupMetadata?.subject,
    'Grupo sem nome',
  );

  const description = pickString(
    entry.description,
    entry.desc,
    entry?.desc?.body,
    entry?.groupMetadata?.desc,
  ) || null;

  const pictureUrl = pickString(entry.pictureUrl, entry.picture_url, entry.profilePictureUrl, entry.imageUrl) || null;
  const inviteCode = pickString(entry.inviteCode, entry.invite_code) || null;
  const ownerJid = pickString(entry.owner, entry.ownerJid, entry.owner_jid) || null;
  const memberCount = pickNumber(entry.participantsCount, entry.size, entry.memberCount, entry.membersCount, entry.count);

  return {
    group_jid: groupJid,
    subject,
    description,
    picture_url: pictureUrl,
    invite_code: inviteCode,
    owner_jid: ownerJid,
    member_count: memberCount,
    metadata: entry,
  };
}

function normalizeParticipantRecord(entry) {
  if (!entry) return null;

  if (typeof entry === 'string') {
    const participantJid = looksLikeParticipantJid(entry) ? entry : toParticipantJid(entry);
    if (!participantJid) return null;
    return {
      participant_jid: participantJid,
      phone_number: toPhoneDigits(participantJid),
      display_name: null,
      role: null,
      metadata: {},
    };
  }

  if (!isObject(entry)) return null;

  const participantJid = pickString(
    entry.id,
    entry.jid,
    entry.participantJid,
    entry.participant_jid,
    entry.number,
    entry.phone,
  );

  const normalizedJid = looksLikeParticipantJid(participantJid) ? participantJid : toParticipantJid(participantJid);
  if (!normalizedJid) return null;

  return {
    participant_jid: normalizedJid,
    phone_number: toPhoneDigits(normalizedJid),
    display_name: pickString(entry.name, entry.notify, entry.pushName, entry.displayName) || null,
    role: pickString(entry.admin, entry.role, entry.type, entry.level) || null,
    metadata: entry,
  };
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
  for (const item of list) {
    map.set(selector(item), item);
  }
  return Array.from(map.values());
}

const CATEGORY_SLUG_ALIASES = new Map([
  ['fitness', 'esportes-e-lazer'],
  ['esportes', 'esportes-e-lazer'],
  ['casa', 'casa-e-decoracao'],
  ['decoracao', 'casa-e-decoracao'],
  ['eletro', 'eletronicos'],
  ['eletronico', 'eletronicos'],
  ['eletronicos', 'eletronicos'],
  ['auto', 'automotivo'],
  ['baby', 'bebes'],
  ['elas', 'moda-e-acessorios'],
  ['beleza', 'beleza-e-saude'],
  ['geral', 'geral'],
  ['general', 'geral'],
]);

export function normalizeCategorySlug(value) {
  const normalized = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-');

  return CATEGORY_SLUG_ALIASES.get(normalized) || normalized;
}

async function parseJsonSafe(response) {
  const text = await response.text().catch(() => '');
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function evolutionAttempt(env, candidate) {
  const instanceName = encodeURIComponent(env.EVOLUTION_INSTANCE_NAME || '');
  const baseUrl = String(env.EVOLUTION_API_URL || '').replace(/\/$/, '');
  const path = candidate.path.replace('{instance}', instanceName);
  const response = await fetch(`${baseUrl}${path}`, {
    method: candidate.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.EVOLUTION_API_KEY,
      ...(candidate.headers || {}),
    },
    body: candidate.body ? JSON.stringify(candidate.body) : undefined,
  });

  const payload = await parseJsonSafe(response);
  return { ok: response.ok, status: response.status, payload, candidate };
}

export async function evolutionRequest(env, candidates, label) {
  if (!env.EVOLUTION_API_URL || !env.EVOLUTION_API_KEY || !env.EVOLUTION_INSTANCE_NAME) {
    throw new Error('Evolution API nÃ£o configurada completamente.');
  }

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
  } catch (error) {
    console.warn('Primary participant route failed, falling back to fetchAllGroups:', error?.message || error);
  }

  const groupsPayload = await evolutionRequest(env, [
    { method: 'GET', path: '/group/fetchAllGroups/{instance}?getParticipants=true' },
    { method: 'GET', path: '/group/fetchAllGroups/{instance}' },
  ], 'fallback de participantes');

  const groups = extractGroups(groupsPayload);
  const match = groups.find((group) => group.group_jid === groupJid);
  return extractParticipants(match?.metadata?.participants || []);
}

export async function createEvolutionGroup(env, { subject, description, participants }) {
  const cleanedParticipants = unique((participants || []).map((value) => toParticipantJid(value)));
  const payload = await evolutionRequest(env, [
    { method: 'POST', path: '/group/createGroup/{instance}', body: { subject, description, participants: cleanedParticipants } },
    { method: 'POST', path: '/group/create/{instance}', body: { subject, description, participants: cleanedParticipants } },
  ], 'criaÃ§Ã£o de grupo');

  const [group] = extractGroups(payload);
  if (group) return group;

  const groupJid = pickString(payload?.groupJid, payload?.id, payload?.jid);
  if (!groupJid) {
    throw new Error('Grupo criado, mas a Evolution nÃ£o retornou o JID.');
  }

  return {
    group_jid: groupJid,
    subject,
    description: description || null,
    picture_url: null,
    invite_code: null,
    owner_jid: null,
    member_count: cleanedParticipants.length,
    metadata: payload,
  };
}

export async function updateEvolutionGroup(env, groupJid, { subject, description }) {
  if (subject) {
    await evolutionRequest(env, [
      { method: 'PUT', path: '/group/updateGroupSubject/{instance}', body: { groupJid, subject } },
      { method: 'PUT', path: `/group/updateGroupSubject/{instance}?groupJid=${encodeURIComponent(groupJid)}`, body: { subject } },
    ], 'atualizaÃ§Ã£o de nome do grupo');
  }

  if (description !== undefined) {
    await evolutionRequest(env, [
      { method: 'PUT', path: '/group/updateGroupDescription/{instance}', body: { groupJid, description } },
      { method: 'PUT', path: `/group/updateGroupDescription/{instance}?groupJid=${encodeURIComponent(groupJid)}`, body: { description } },
    ], 'atualizaÃ§Ã£o de descriÃ§Ã£o do grupo');
  }
}

export async function updateEvolutionGroupPicture(env, groupJid, imageInput) {
  if (!imageInput) return null;

  let image = imageInput;
  if (/^https?:\/\//i.test(imageInput)) {
    const response = await fetch(imageInput);
    if (!response.ok) {
      throw new Error(`Falha ao baixar imagem para o grupo: ${response.status}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    image = arrayBufferToBase64(arrayBuffer);
  }

  return evolutionRequest(env, [
    { method: 'PUT', path: '/group/updateGroupPicture/{instance}', body: { groupJid, image } },
    { method: 'PUT', path: `/group/updateGroupPicture/{instance}?groupJid=${encodeURIComponent(groupJid)}`, body: { image } },
  ], 'atualizacao de foto do grupo');
}

export async function fetchEvolutionInviteCode(env, groupJid) {
  const payload = await evolutionRequest(env, [
    { method: 'GET', path: `/group/inviteCode/{instance}?groupJid=${encodeURIComponent(groupJid)}` },
    { method: 'GET', path: `/group/getInviteCode/{instance}?groupJid=${encodeURIComponent(groupJid)}` },
    { method: 'POST', path: '/group/inviteCode/{instance}', body: { groupJid } },
  ], 'geracao de link do grupo');

  return pickString(
    payload?.inviteCode,
    payload?.code,
    payload?.invite_code,
    payload?.response?.inviteCode,
    payload?.response?.code,
  );
}

export async function leaveEvolutionGroup(env, groupJid) {
  return evolutionRequest(env, [
    { method: 'DELETE', path: `/group/leaveGroup/{instance}?groupJid=${encodeURIComponent(groupJid)}` },
    { method: 'DELETE', path: '/group/leaveGroup/{instance}', body: { groupJid } },
    { method: 'POST', path: '/group/leaveGroup/{instance}', body: { groupJid } },
  ], 'saida do grupo');
}

export async function updateEvolutionParticipants(env, groupJid, participants, action) {
  const cleanedParticipants = unique((participants || []).map((value) => toParticipantJid(value)));
  if (!cleanedParticipants.length) {
    return { ok: true, participants: [] };
  }

  const payload = await evolutionRequest(env, [
    {
      method: 'PUT',
      path: `/group/updateParticipant/{instance}?groupJid=${encodeURIComponent(groupJid)}`,
      body: { action, participants: cleanedParticipants },
    },
    {
      method: 'PUT',
      path: '/group/updateParticipant/{instance}',
      body: { groupJid, action, participants: cleanedParticipants },
    },
  ], `atualizaÃ§Ã£o de participantes (${action})`);

  return { ok: true, participants: cleanedParticipants, payload };
}

export async function sendEvolutionText(env, groupJid, text) {
  return evolutionRequest(env, [
    {
      method: 'POST',
      path: '/message/sendText/{instance}',
      body: { number: groupJid, text, linkPreview: false },
    },
  ], 'envio de mensagem de teste');
}

export async function upsertWhatsappGroups(env, groups) {
  const supabase = getSupabaseAdmin(env);
  if (!groups.length) return [];

  const rows = groups.map((group) => ({
    group_jid: group.group_jid,
    subject: group.subject || 'Grupo sem nome',
    slug: slugify(group.subject || group.group_jid),
    public_title: group.subject || 'Grupo sem nome',
    public_description: group.description ?? null,
    description: group.description ?? null,
    picture_url: group.picture_url ?? null,
    logo_url: group.picture_url ?? null,
    invite_code: group.invite_code ?? null,
    owner_jid: group.owner_jid ?? null,
    member_count: Number(group.member_count || 0),
    capacity_current: Number(group.member_count || 0),
    metadata: group.metadata || {},
    last_sync_at: toIsoNow(),
  }));

  const { data, error } = await supabase
    .from('whatsapp_groups')
    .upsert(rows, { onConflict: 'group_jid' })
    .select('*');

  if (error) throw error;
  await deleteCacheKey(env, WHATSAPP_TARGETS_CACHE_KEY);
  return data || [];
}

export async function replaceWhatsappParticipants(env, groupJid, participants, source = 'sync') {
  const supabase = getSupabaseAdmin(env);
  const now = toIsoNow();

  const rows = participants.map((participant) => ({
    group_jid: groupJid,
    participant_jid: participant.participant_jid,
    phone_number: participant.phone_number ?? toPhoneDigits(participant.participant_jid),
    display_name: participant.display_name ?? null,
    role: participant.role ?? null,
    status: 'active',
    source,
    metadata: participant.metadata || {},
    last_sync_at: now,
  }));

  const { error: deleteError } = await supabase
    .from('whatsapp_group_participants')
    .delete()
    .eq('group_jid', groupJid);

  if (deleteError) throw deleteError;

  if (rows.length) {
    const { error: insertError } = await supabase
      .from('whatsapp_group_participants')
      .insert(rows);

    if (insertError) throw insertError;
  }

  const { error: groupUpdateError } = await supabase
    .from('whatsapp_groups')
    .update({ member_count: rows.length, last_sync_at: now })
    .eq('group_jid', groupJid);

  if (groupUpdateError) throw groupUpdateError;
}

export async function updateWhatsappGroupRecord(env, groupJid, changes) {
  const supabase = getSupabaseAdmin(env);
  const requestedSlug = changes.slug || slugify(changes.public_title || changes.subject);
  let resolvedSlug = requestedSlug || null;

  if (resolvedSlug) {
    const { data: conflictingGroups, error: slugError } = await supabase
      .from('whatsapp_groups')
      .select('group_jid')
      .eq('slug', resolvedSlug)
      .neq('group_jid', groupJid)
      .limit(1);

    if (slugError) throw slugError;

    if (conflictingGroups?.length) {
      const suffix = shortGroupSuffix(groupJid);
      resolvedSlug = slugify(`${resolvedSlug}-${suffix}`) || `${resolvedSlug}-${suffix}`;
    }
  }

  const payload = {
    subject: changes.subject,
    slug: resolvedSlug,
    public_title: changes.public_title ?? changes.subject,
    public_description: changes.public_description ?? changes.description ?? null,
    description: changes.description ?? null,
    invite_link: sanitizeWhatsappInviteLink(changes.invite_link),
    telegram_chat_id: changes.telegram_chat_id ?? null,
    logo_url: changes.logo_url ?? null,
    cover_url: changes.cover_url ?? null,
    category_slug: normalizeCategorySlug(changes.category_slug) || null,
    group_type: changes.group_type ?? 'general',
    display_order: Number.isFinite(Number(changes.display_order)) ? Number(changes.display_order) : 100,
    capacity_limit: changes.capacity_limit ? Number(changes.capacity_limit) : null,
    capacity_current: changes.capacity_current ? Number(changes.capacity_current) : null,
    is_public: Boolean(changes.is_public),
    is_archived: Boolean(changes.is_archived),
    is_active: Boolean(changes.is_active),
    is_default: Boolean(changes.is_default),
    send_offers: Boolean(changes.send_offers),
    send_coupons: Boolean(changes.send_coupons),
    send_manual: Boolean(changes.send_manual),
    allow_auto_post: changes.allow_auto_post !== false,
    allow_telegram_post: Boolean(changes.allow_telegram_post),
    whatsapp_delay_minutes: Number.isFinite(Number(changes.whatsapp_delay_minutes)) ? Number(changes.whatsapp_delay_minutes) : 10,
    telegram_delay_minutes: Number.isFinite(Number(changes.telegram_delay_minutes)) ? Number(changes.telegram_delay_minutes) : 10,
    tags: Array.isArray(changes.tags) ? changes.tags : [],
    notes: changes.notes ?? null,
  };

  const { data, error } = await supabase
    .from('whatsapp_groups')
    .update(payload)
    .eq('group_jid', groupJid)
    .select('*')
    .single();

  if (error) throw error;

  if (payload.is_default) {
    await supabase
      .from('whatsapp_groups')
      .update({ is_default: false })
      .neq('group_jid', groupJid);

    await supabase
      .from('whatsapp_groups')
      .update({ is_default: true })
      .eq('group_jid', groupJid);
  }

  await deleteCacheKey(env, WHATSAPP_TARGETS_CACHE_KEY);
  return data;
}

export async function logWhatsappAction(env, entry) {
  const supabase = getSupabaseAdmin(env);
  const { error } = await supabase.from('whatsapp_group_actions').insert({
    group_jid: entry.group_jid ?? null,
    action_type: entry.action_type,
    initiated_by: entry.initiated_by ?? null,
    status: entry.status ?? 'success',
    summary: entry.summary ?? null,
    payload: entry.payload ?? {},
  });

  if (error) {
    console.warn('Failed to log whatsapp action:', error);
  }
}

export async function getActiveWhatsappTargets(env) {
  const cached = await getJsonCache(env, WHATSAPP_TARGETS_CACHE_KEY);
  if (Array.isArray(cached) && cached.length) {
    return cached;
  }

  const supabase = getSupabaseAdmin(env);
  const { data, error } = await supabase
    .from('whatsapp_groups')
    .select('group_jid, subject, send_offers, is_active, allow_auto_post, category_slug, group_type, whatsapp_delay_minutes, telegram_chat_id, allow_telegram_post, telegram_delay_minutes, is_default')
    .not('group_jid', 'ilike', 'preset-%')
    .eq('is_active', true)
    .eq('is_archived', false)
    .eq('send_offers', true)
    .eq('allow_auto_post', true)
    .order('is_default', { ascending: false })
    .order('display_order', { ascending: true })
    .order('subject', { ascending: true });

  if (error) {
    console.warn('Failed to load WhatsApp groups, falling back to env group:', error);
  }

  if (data?.length) {
    const targets = data.map((group) => ({
      group_jid: group.group_jid,
      subject: group.subject,
      category_slug: normalizeCategorySlug(group.category_slug) || null,
      group_type: group.group_type || 'segment',
      whatsapp_delay_minutes: group.whatsapp_delay_minutes || 10,
      telegram_chat_id: group.telegram_chat_id || null,
      allow_telegram_post: Boolean(group.allow_telegram_post),
      telegram_delay_minutes: group.telegram_delay_minutes || 10,
      is_default: Boolean(group.is_default),
    }));
    await putJsonCache(env, WHATSAPP_TARGETS_CACHE_KEY, targets, WHATSAPP_TARGETS_CACHE_TTL);
    return targets;
  }

  if (env.EVOLUTION_WA_GROUP_ID) {
    return [{ group_jid: env.EVOLUTION_WA_GROUP_ID, subject: 'Grupo padrÃ£o' }];
  }

  return [];
}

export function resolveWhatsappTargetsForCategory(targets, categoryValue) {
  const normalizedCategory = normalizeCategorySlug(categoryValue);
  const generalTargets = targets.filter((group) =>
    group.group_type === 'general' ||
    !group.category_slug ||
    group.category_slug === 'geral' ||
    group.category_slug === 'general',
  );
  const categoryTargets = normalizedCategory
    ? targets.filter((group) => group.group_type !== 'general' && group.category_slug === normalizedCategory)
    : [];

  const merged = uniqueBy([...generalTargets, ...categoryTargets], (entry) => `${entry.group_jid}:${entry.telegram_chat_id || ''}`);
  return merged;
}

export async function getLatestDispatchLog(env, { groupJid, channel }) {
  const supabase = getSupabaseAdmin(env);
  const query = supabase
    .from('whatsapp_dispatch_logs')
    .select('*')
    .eq('channel', channel)
    .eq('status', 'sent')
    .order('sent_at', { ascending: false })
    .limit(1);

  const scopedQuery = groupJid ? query.eq('group_jid', groupJid) : query.is('group_jid', null);
  const { data, error } = await scopedQuery;

  if (error) {
    console.warn('Failed to load dispatch log:', error);
    return null;
  }

  return data?.[0] || null;
}

export async function canDispatchWithDelay(env, { groupJid = null, channel, delayMinutes }) {
  const latest = await getLatestDispatchLog(env, { groupJid, channel });
  if (!latest) {
    return { allowed: true, nextAllowedAt: null, latest: null };
  }

  const sentAt = latest.sent_at ? new Date(latest.sent_at) : null;
  if (!sentAt || Number.isNaN(sentAt.getTime())) {
    return { allowed: true, nextAllowedAt: null, latest };
  }

  const nextAllowedAt = addMinutes(sentAt, Number(delayMinutes || 0));
  return {
    allowed: nextAllowedAt.getTime() <= Date.now(),
    nextAllowedAt: nextAllowedAt.toISOString(),
    latest,
  };
}

export async function logDispatchAttempt(env, entry) {
  const supabase = getSupabaseAdmin(env);
  const { error } = await supabase.from('whatsapp_dispatch_logs').insert({
    group_jid: entry.group_jid ?? null,
    channel: entry.channel,
    product_id: String(entry.product_id),
    product_slug: entry.product_slug ?? null,
    category_slug: normalizeCategorySlug(entry.category_slug) || null,
    status: entry.status ?? 'sent',
    sent_at: entry.sent_at ?? toIsoNow(),
    available_after: entry.available_after ?? null,
    payload: entry.payload ?? {},
  });

  if (error) {
    console.warn('Failed to log dispatch attempt:', error);
  }
}

export async function getPublicWhatsappGroups(env) {
  const supabase = getSupabaseAdmin(env);
  const { data, error } = await supabase
    .from('whatsapp_groups')
    .select('group_jid, subject, public_title, public_description, invite_link, invite_code, logo_url, cover_url, category_slug, group_type, display_order, capacity_limit, capacity_current, member_count, is_default, tags')
    .not('group_jid', 'ilike', 'preset-%')
    .eq('is_active', true)
    .eq('is_archived', false)
    .eq('is_public', true)
    .order('display_order', { ascending: true })
    .order('is_default', { ascending: false })
    .order('subject', { ascending: true });

  if (error) throw error;

  const groups = Array.isArray(data) ? data : [];
  if (!groups.length) return [];

  const groupsNeedingInvite = groups.filter((group) => !sanitizeWhatsappInviteLink(group.invite_link) && !group.invite_code);

  if (!groupsNeedingInvite.length) {
    return groups.map((group) => ({
      ...group,
      invite_link: sanitizeWhatsappInviteLink(group.invite_link) || (group.invite_code ? `https://chat.whatsapp.com/${group.invite_code}` : null),
    }));
  }

  const refreshedByGroup = new Map();

  await Promise.all(
    groupsNeedingInvite.map(async (group) => {
      try {
        const inviteCode = await fetchEvolutionInviteCode(env, group.group_jid);
        if (!inviteCode) return;

        const inviteLink = `https://chat.whatsapp.com/${inviteCode}`;
        refreshedByGroup.set(group.group_jid, inviteLink);

        await supabase
          .from('whatsapp_groups')
          .update({
            invite_code: inviteCode,
            invite_link: inviteLink,
            last_sync_at: toIsoNow(),
          })
          .eq('group_jid', group.group_jid);
      } catch (refreshError) {
        console.warn('Failed to refresh public invite link:', group.group_jid, refreshError?.message || refreshError);
      }
    }),
  );

  return groups.map((group) => {
    const refreshedInvite = refreshedByGroup.get(group.group_jid);
    const storedInvite = sanitizeWhatsappInviteLink(group.invite_link);
    const codeInvite = group.invite_code ? `https://chat.whatsapp.com/${group.invite_code}` : null;

    return {
      ...group,
      invite_link: refreshedInvite || storedInvite || codeInvite || null,
    };
  });
}

export async function importParticipantsWithDelay(env, options) {
  const {
    groupJid,
    initiatedBy,
    numbers,
    delayMs = DEFAULT_IMPORT_DELAY_MS,
  } = options;

  const sanitized = unique(numbers.map((value) => toParticipantJid(value)));
  const batch = sanitized.slice(0, MAX_IMPORT_BATCH_SIZE);
  const waitMs = clampImportDelay(delayMs);
  const results = [];

  for (let index = 0; index < batch.length; index += 1) {
    const participant = batch[index];
    try {
      await updateEvolutionParticipants(env, groupJid, [participant], 'add');
      results.push({ participant_jid: participant, ok: true });
    } catch (error) {
      results.push({ participant_jid: participant, ok: false, error: error.message });
    }

    if (index < batch.length - 1) {
      await delay(waitMs);
    }
  }

  await logWhatsappAction(env, {
    group_jid: groupJid,
    initiated_by: initiatedBy,
    action_type: 'import_participants',
    status: results.every((item) => item.ok) ? 'success' : 'partial',
    summary: `${results.filter((item) => item.ok).length}/${batch.length} nÃºmeros processados`,
    payload: {
      attempted: batch.length,
      delay_ms: waitMs,
      truncated: sanitized.length > batch.length,
      results,
    },
  });

  return {
    attempted: batch.length,
    total_received: sanitized.length,
    truncated: sanitized.length > batch.length,
    delay_ms: waitMs,
    results,
  };
}

export async function getWhatsappAdminContext(request, env) {
  const user = await requireAdmin(request, env);
  const supabase = getSupabaseAdmin(env);
  return { user, supabase };
}

export {
  MAX_IMPORT_BATCH_SIZE,
  DEFAULT_IMPORT_DELAY_MS,
  json,
};
