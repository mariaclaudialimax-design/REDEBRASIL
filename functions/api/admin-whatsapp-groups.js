
import { getWhatsappAdminContext, json } from './_whatsapp-admin.js';
import { getJsonCache, putJsonCache } from './cache-utils.js';

function decodeCursor(raw) {
  const value = String(raw || '').trim();
  return value || null;
}

function minutesSince(dateLike) {
  const parsed = new Date(dateLike);
  if (Number.isNaN(parsed.getTime())) return null;
  return Math.max(0, Math.round((Date.now() - parsed.getTime()) / 60000));
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;

  try {
    const { user } = await getWhatsappAdminContext(request, env);
    if (!db) return json({ error: 'DB connection missing' }, 500);

    const url = new URL(request.url);
    const search = url.searchParams.get('search')?.trim().toLowerCase() || '';
    const selectedGroupJid = url.searchParams.get('group_jid') || '';
    const groupsLimit = Math.min(200, Math.max(20, Number(url.searchParams.get('groups_limit') || 80) || 80));
    const participantsLimit = Math.min(300, Math.max(20, Number(url.searchParams.get('participants_limit') || 80) || 80));
    const actionsLimit = Math.min(200, Math.max(10, Number(url.searchParams.get('actions_limit') || 20) || 20));
    const groupCursor = decodeCursor(url.searchParams.get('group_cursor'));
    const participantsCursor = decodeCursor(url.searchParams.get('participants_cursor'));
    const actionsCursor = decodeCursor(url.searchParams.get('actions_cursor'));

    let sql = "SELECT * FROM whatsapp_groups WHERE group_jid NOT LIKE 'preset-%'";
    const params = [];
    if (search) {
        sql += " AND (subject LIKE ? OR description LIKE ? OR group_jid LIKE ?)";
        params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (groupCursor) {
      sql += " AND group_jid > ?";
      params.push(groupCursor);
    }
    sql += " ORDER BY group_jid ASC LIMIT ?";
    params.push(groupsLimit + 1);

    const { results: groupsRaw } = await db.prepare(sql).bind(...params).all();
    const groupsList = Array.isArray(groupsRaw) ? groupsRaw : [];
    const groupsHasMore = groupsList.length > groupsLimit;
    const groups = groupsHasMore ? groupsList.slice(0, groupsLimit) : groupsList;
    const groupsNextCursor = groupsHasMore ? String(groups[groups.length - 1]?.group_jid || '') : null;

    let participants = [];
    let actions = [];
    let participantsHasMore = false;
    let actionsHasMore = false;
    let participantsNextCursor = null;
    let actionsNextCursor = null;

    if (selectedGroupJid) {
        const participantsSql = participantsCursor
          ? 'SELECT * FROM whatsapp_group_participants WHERE group_jid = ? AND id > ? ORDER BY id ASC LIMIT ?'
          : 'SELECT * FROM whatsapp_group_participants WHERE group_jid = ? ORDER BY id ASC LIMIT ?';
        const participantsParams = participantsCursor
          ? [selectedGroupJid, participantsCursor, participantsLimit + 1]
          : [selectedGroupJid, participantsLimit + 1];
        const actionsSql = actionsCursor
          ? 'SELECT * FROM whatsapp_group_actions WHERE group_jid = ? AND id < ? ORDER BY id DESC LIMIT ?'
          : 'SELECT * FROM whatsapp_group_actions WHERE group_jid = ? ORDER BY id DESC LIMIT ?';
        const actionsParams = actionsCursor
          ? [selectedGroupJid, actionsCursor, actionsLimit + 1]
          : [selectedGroupJid, actionsLimit + 1];
        const [pRes, aRes] = await Promise.all([
            db.prepare(participantsSql).bind(...participantsParams).all(),
            db.prepare(actionsSql).bind(...actionsParams).all()
        ]);
        const pRows = Array.isArray(pRes.results) ? pRes.results : [];
        const aRows = Array.isArray(aRes.results) ? aRes.results : [];
        participantsHasMore = pRows.length > participantsLimit;
        actionsHasMore = aRows.length > actionsLimit;
        participants = participantsHasMore ? pRows.slice(0, participantsLimit) : pRows;
        actions = actionsHasMore ? aRows.slice(0, actionsLimit) : aRows;
        participantsNextCursor = participantsHasMore ? String(participants[participants.length - 1]?.id || '') : null;
        actionsNextCursor = actionsHasMore ? String(actions[actions.length - 1]?.id || '') : null;
    }

    let health = null;
    const canUseHealthCache = !search;
    const healthCacheKey = 'admin:whatsapp-groups:health:v1';
    if (canUseHealthCache) {
      health = await getJsonCache(env, healthCacheKey);
    }
    if (!health || typeof health !== 'object') {
      let groupsForHealth = groups || [];
      if (canUseHealthCache) {
        const { results: allGroups } = await db.prepare(`
          SELECT group_jid, subject, is_active, is_archived, group_type
          FROM whatsapp_groups
          WHERE group_jid NOT LIKE 'preset-%'
        `).all();
        groupsForHealth = allGroups || groupsForHealth;
      }
      health = await buildQueueHealth(db, groupsForHealth || []);
      if (canUseHealthCache) {
        await putJsonCache(env, healthCacheKey, health, 30);
      }
    }

    return json({
      groups: groups || [],
      groups_has_more: groupsHasMore,
      groups_next_cursor: groupsNextCursor,
      participants,
      participants_has_more: participantsHasMore,
      participants_next_cursor: participantsNextCursor,
      actions,
      actions_has_more: actionsHasMore,
      actions_next_cursor: actionsNextCursor,
      health,
    });
  } catch (error) {
    console.error('admin-whatsapp-groups GET error:', error);
    return json({ error: error.message || 'Falha ao carregar grupos do WhatsApp no D1.' }, 500);
  }
}

async function buildQueueHealth(db, groups) {
  const activeGroups = (groups || []).filter((group) => group.is_active && !group.is_archived);
  const activeGroupIds = activeGroups.map((group) => group.group_jid);

  if (!activeGroupIds.length) return { queue: {}, pending_groups: [], starving_groups: [], throughput: {}, alerts: [] };

  const [qRes, lRes] = await Promise.all([
    db.prepare("SELECT id, group_jid, status, available_after, created_at, attempt_count, error_message, channel FROM whatsapp_dispatch_queue WHERE channel = 'whatsapp' AND status IN ('pending', 'processing', 'failed') ORDER BY created_at ASC LIMIT 1200").all(),
    db.prepare("SELECT group_jid, status, sent_at, created_at, channel FROM whatsapp_dispatch_logs WHERE channel = 'whatsapp' ORDER BY created_at DESC LIMIT 1200").all()
  ]);

  const queueRows = qRes.results || [];
  const recentLogs = lRes.results || [];

  const now = Date.now();
  const statusCounts = { pending: 0, processing: 0, failed: 0 };
  const pendingByGroup = new Map();
  let oldestPendingAt = null;
  let blockedPending = 0;
  let failedRecent = 0;

  for (const row of queueRows) {
    if (statusCounts[row.status] !== undefined) statusCounts[row.status] += 1; else statusCounts[row.status] = 1;

    if (row.status === 'pending' && row.group_jid) {
      pendingByGroup.set(row.group_jid, (pendingByGroup.get(row.group_jid) || 0) + 1);
      const createdAt = new Date(row.created_at).getTime();
      if (!Number.isNaN(createdAt)) oldestPendingAt = oldestPendingAt ? Math.min(oldestPendingAt, createdAt) : createdAt;
      const availableAt = new Date(row.available_after).getTime();
      if (!Number.isNaN(availableAt) && availableAt > now) blockedPending += 1;
    }
    if (row.status === 'failed') {
      const createdAt = new Date(row.created_at).getTime();
      if (!Number.isNaN(createdAt) && now - createdAt <= 6 * 60 * 60 * 1000) failedRecent += 1;
    }
  }

  const latestSentByGroup = new Map();
  const sentInLastHourByGroup = new Map();
  const oneHourAgo = now - (60 * 60 * 1000);
  for (const row of recentLogs) {
    if (row.status !== 'sent') continue;
    const groupJid = row.group_jid;
    if (groupJid && !latestSentByGroup.has(groupJid)) latestSentByGroup.set(groupJid, row.sent_at || row.created_at);
    const sentAt = new Date(row.sent_at || row.created_at).getTime();
    if (groupJid && !Number.isNaN(sentAt) && sentAt >= oneHourAgo) {
      sentInLastHourByGroup.set(groupJid, (sentInLastHourByGroup.get(groupJid) || 0) + 1);
    }
  }

  const starvingGroups = activeGroups
    .filter((g) => g.group_type !== 'general')
    .filter((g) => {
      const lastSent = latestSentByGroup.get(g.group_jid);
      if (!lastSent) return true;
      const minutes = minutesSince(lastSent);
      return minutes != null && minutes >= 180;
    })
    .slice(0, 8)
    .map((g) => ({ group_jid: g.group_jid, subject: g.subject, pending: pendingByGroup.get(g.group_jid) || 0, last_sent_at: latestSentByGroup.get(g.group_jid) || null }));

  const pendingGroups = activeGroupIds.map(jid => ({
      group_jid: jid,
      subject: activeGroups.find(g => g.group_jid === jid)?.subject || jid,
      pending: pendingByGroup.get(jid) || 0
  })).filter(e => e.pending > 0).sort((a, b) => b.pending - a.pending).slice(0, 6);

  const throughputByGroup = activeGroups.map(g => ({
      group_jid: g.group_jid,
      subject: g.subject,
      sent_last_hour: sentInLastHourByGroup.get(g.group_jid) || 0,
      pending: pendingByGroup.get(g.group_jid) || 0
  })).sort((a, b) => b.sent_last_hour - a.sent_last_hour).slice(0, 8);

  const alerts = [];
  if (statusCounts.pending > 80) alerts.push({ type: 'warning', text: `Fila pendente alta: ${statusCounts.pending} itens.` });
  if (failedRecent > 10) alerts.push({ type: 'danger', text: `Falhas recentes elevadas: ${failedRecent} em 6h.` });
  if (blockedPending > 0) alerts.push({ type: 'info', text: `${blockedPending} pendentes aguardando delay.` });
  if (starvingGroups.length) alerts.push({ type: 'warning', text: `${starvingGroups.length} grupos sem envio recente.` });

  return {
    queue: { pending: statusCounts.pending || 0, processing: statusCounts.processing || 0, failed: statusCounts.failed || 0, pending_oldest_minutes: oldestPendingAt ? Math.max(0, Math.round((now - oldestPendingAt) / 60000)) : 0, blocked_pending: blockedPending },
    pending_groups: pendingGroups,
    starving_groups: starvingGroups,
    throughput: { sent_last_hour_total: throughputByGroup.reduce((s, i) => s + i.sent_last_hour, 0), by_group: throughputByGroup },
    alerts
  };
}
