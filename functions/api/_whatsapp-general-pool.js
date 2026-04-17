import {
  createEvolutionGroup,
  fetchEvolutionInviteCode,
  fetchEvolutionParticipants,
  logWhatsappAction,
  sanitizeWhatsappInviteLink,
  updateEvolutionGroupPicture,
  updateWhatsappGroupRecord,
  upsertWhatsappGroups,
} from './_whatsapp-admin.js';

const DEFAULT_CAPACITY_LIMIT = 1024;
const DEFAULT_ROTATION_THRESHOLD = 900;
const DEFAULT_BOOTSTRAP_NUMBER = '5582996932611';

function parseSequenceFromText(value) {
  const match = String(value || '').match(/#\s*(\d+)/i);
  if (!match) return null;
  const numeric = Number(match[1]);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function extractSequence(group = {}) {
  return (
    parseSequenceFromText(group.subject) ||
    parseSequenceFromText(group.public_title) ||
    Number(group.pool_sequence || 0) ||
    0
  );
}

function buildGroupSubject(sequence) {
  return `Ofertas RedeBrasil #${sequence}`;
}

function verifyInternalToken(request, env) {
  const internalToken = String(env.INTERNAL_CRON_TOKEN || '').trim();
  const cronSecret = String(env.CRON_SECRET || '').trim();
  const providedInternal = String(request.headers.get('x-internal-token') || '').trim();
  const providedCron = String(request.headers.get('x-cron-secret') || '').trim();
  if (!internalToken && !cronSecret) return true;
  return (
    (internalToken && providedInternal === internalToken) ||
    (cronSecret && (providedInternal === cronSecret || providedCron === cronSecret))
  );
}

async function listGeneralGroups(db) {
  const { results } = await db.prepare(`
    SELECT *
    FROM whatsapp_groups
    WHERE is_archived = 0
      AND is_active = 1
      AND group_type = 'general'
      AND group_jid NOT LIKE 'preset-%'
    ORDER BY is_default DESC, updated_at DESC, created_at DESC
  `).all();
  return results || [];
}

function resolveCurrentPublicGroup(groups = []) {
  return (
    groups.find((group) => Number(group.is_public) === 1 && Number(group.is_default) === 1) ||
    groups.find((group) => Number(group.is_public) === 1) ||
    groups[0] ||
    null
  );
}

function getMaxSequence(groups = []) {
  return groups.reduce((max, group) => Math.max(max, extractSequence(group)), 0);
}

async function refreshGroupMemberCount(env, groupJid) {
  try {
    const participants = await fetchEvolutionParticipants(env, groupJid);
    return Array.isArray(participants) ? participants.length : 0;
  } catch {
    return null;
  }
}

async function createNextGeneralGroup(env, db, currentGroup, sequence, options = {}) {
  const bootstrapNumber = String(env.WHATSAPP_GROUP_BOOTSTRAP_NUMBER || DEFAULT_BOOTSTRAP_NUMBER).trim();
  const subject = buildGroupSubject(sequence);
  const description =
    String(currentGroup?.description || currentGroup?.public_description || '').trim() ||
    'Grupo oficial da RedeBrasil para ofertas verificadas.';

  const remoteGroup = await createEvolutionGroup(env, {
    subject,
    description,
    participants: bootstrapNumber ? [bootstrapNumber] : [],
  });

  await upsertWhatsappGroups(env, [remoteGroup]);

  let inviteCode = null;
  try {
    inviteCode = await fetchEvolutionInviteCode(env, remoteGroup.group_jid);
  } catch {
    inviteCode = null;
  }

  const inviteLink = inviteCode ? `https://chat.whatsapp.com/${inviteCode}` : null;
  const templateImage =
    String(options.logoUrl || currentGroup?.logo_url || currentGroup?.picture_url || '').trim() || null;

  if (templateImage) {
    await updateEvolutionGroupPicture(env, remoteGroup.group_jid, templateImage).catch(() => null);
  }

  await updateWhatsappGroupRecord(env, remoteGroup.group_jid, {
    subject,
    public_title: subject,
    public_description: currentGroup?.public_description || description,
    description,
    group_type: 'general',
    category_slug: 'geral',
    is_default: 1,
    is_public: 1,
    is_active: 1,
    send_offers: 1,
    send_manual: 1,
    allow_auto_post: 1,
    display_order: 1,
    capacity_limit: Number(options.capacityLimit || DEFAULT_CAPACITY_LIMIT),
    capacity_current: 0,
    invite_code: inviteCode || null,
    invite_link: sanitizeWhatsappInviteLink(inviteLink),
    logo_url: templateImage || currentGroup?.logo_url || null,
    notes: `Pool geral automático #${sequence}`,
  });

  if (currentGroup?.group_jid) {
    await updateWhatsappGroupRecord(env, currentGroup.group_jid, {
      is_default: 0,
      is_public: 0,
      display_order: 999,
      notes: `Grupo lotado em ${new Date().toISOString()}. Rotacionado para #${sequence}.`,
    });
  }

  return {
    created: true,
    new_group_jid: remoteGroup.group_jid,
    new_subject: subject,
    invite_link: sanitizeWhatsappInviteLink(inviteLink),
    previous_group_jid: currentGroup?.group_jid || null,
  };
}

export async function runWhatsappGeneralPoolMaintenance(env, options = {}) {
  const db = env?.DB;
  if (!db) throw new Error('DB missing');

  const threshold = Math.max(
    100,
    Math.min(1200, Number(options.threshold || env.WHATSAPP_GROUP_ROTATION_THRESHOLD || DEFAULT_ROTATION_THRESHOLD)),
  );
  const capacityLimit = Math.max(
    200,
    Math.min(1200, Number(options.capacityLimit || env.WHATSAPP_GROUP_CAPACITY_LIMIT || DEFAULT_CAPACITY_LIMIT)),
  );

  const groups = await listGeneralGroups(db);
  const current = resolveCurrentPublicGroup(groups);
  if (!current) {
    return { ok: true, skipped: true, reason: 'no_general_group_configured' };
  }

  const memberCount = await refreshGroupMemberCount(env, current.group_jid);
  if (memberCount != null) {
    await updateWhatsappGroupRecord(env, current.group_jid, {
      member_count: memberCount,
      capacity_current: memberCount,
      capacity_limit: Number(current.capacity_limit || capacityLimit),
    });
  }
  const effectiveCount = memberCount != null ? memberCount : Number(current.member_count || current.capacity_current || 0);

  const summary = {
    ok: true,
    checked_at: new Date().toISOString(),
    current_group_jid: current.group_jid,
    current_subject: current.subject,
    member_count: effectiveCount,
    threshold,
    capacity_limit: capacityLimit,
    rotated: false,
  };

  if (effectiveCount < threshold) {
    return summary;
  }

  const nextSequence = Math.max(1, getMaxSequence(groups) + 1);
  const rotated = await createNextGeneralGroup(env, db, current, nextSequence, {
    capacityLimit,
    logoUrl: current.logo_url || current.picture_url || null,
  });

  await logWhatsappAction(env, {
    group_jid: current.group_jid,
    action_type: 'rotate_general_pool',
    initiated_by: options.initiatedBy || 'system',
    summary: `Rotação automática para ${rotated.new_subject}`,
    payload: { ...summary, ...rotated },
  });

  return {
    ...summary,
    rotated: true,
    ...rotated,
  };
}

export function verifyWhatsappPoolInternalToken(request, env) {
  return verifyInternalToken(request, env);
}
