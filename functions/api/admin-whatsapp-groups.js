import { getWhatsappAdminContext, json } from './_whatsapp-admin.js';

function minutesSince(dateLike) {
  const parsed = new Date(dateLike);
  if (Number.isNaN(parsed.getTime())) return null;
  return Math.max(0, Math.round((Date.now() - parsed.getTime()) / 60000));
}

export async function onRequestGet(context) {
  const { request, env } = context;

  try {
    const { supabase } = await getWhatsappAdminContext(request, env);
    const url = new URL(request.url);
    const search = url.searchParams.get('search')?.trim().toLowerCase() || '';
    const selectedGroupJid = url.searchParams.get('group_jid') || '';

    let groupQuery = supabase
      .from('whatsapp_groups')
      .select('*')
      .not('group_jid', 'ilike', 'preset-%')
      .order('is_archived', { ascending: true })
      .order('display_order', { ascending: true })
      .order('is_default', { ascending: false })
      .order('subject', { ascending: true });

    if (search) {
      groupQuery = groupQuery.or(`subject.ilike.%${search}%,description.ilike.%${search}%,group_jid.ilike.%${search}%`);
    }

    const { data: groups, error: groupsError } = await groupQuery;
    if (groupsError) throw groupsError;

    let participants = [];
    let actions = [];

    if (selectedGroupJid) {
      const [{ data: participantsData, error: participantsError }, { data: actionsData, error: actionsError }] = await Promise.all([
        supabase
          .from('whatsapp_group_participants')
          .select('*')
          .eq('group_jid', selectedGroupJid)
          .order('display_name', { ascending: true, nullsFirst: false })
          .order('phone_number', { ascending: true }),
        supabase
          .from('whatsapp_group_actions')
          .select('*')
          .eq('group_jid', selectedGroupJid)
          .order('created_at', { ascending: false })
          .limit(12),
      ]);

      if (participantsError) throw participantsError;
      if (actionsError) throw actionsError;

      participants = participantsData || [];
      actions = actionsData || [];
    }

    const health = await buildQueueHealth(supabase, groups || []);

    return json({
      groups: groups || [],
      participants,
      actions,
      health,
    });
  } catch (error) {
    console.error('admin-whatsapp-groups GET error:', error);
    return json({ error: error.message || 'Falha ao carregar grupos do WhatsApp.' }, 500);
  }
}

async function buildQueueHealth(supabase, groups) {
  const activeGroups = (groups || []).filter((group) => group.is_active && !group.is_archived);
  const activeGroupIds = activeGroups.map((group) => group.group_jid);

  const [{ data: queueRows, error: queueError }, { data: recentLogs, error: logsError }] = await Promise.all([
    supabase
      .from('whatsapp_dispatch_queue')
      .select('id,group_jid,status,available_after,created_at,attempt_count,error_message,channel')
      .eq('channel', 'whatsapp')
      .in('status', ['pending', 'processing', 'failed'])
      .order('created_at', { ascending: true })
      .limit(1200),
    supabase
      .from('whatsapp_dispatch_logs')
      .select('group_jid,status,sent_at,created_at,channel')
      .eq('channel', 'whatsapp')
      .order('created_at', { ascending: false })
      .limit(1200),
  ]);

  if (queueError) throw queueError;
  if (logsError) throw logsError;

  const now = Date.now();
  const statusCounts = { pending: 0, processing: 0, failed: 0 };
  const pendingByGroup = new Map();
  let oldestPendingAt = null;
  let blockedPending = 0;
  let failedRecent = 0;

  for (const row of queueRows || []) {
    if (row.status === 'pending') statusCounts.pending += 1;
    if (row.status === 'processing') statusCounts.processing += 1;
    if (row.status === 'failed') statusCounts.failed += 1;

    if (row.status === 'pending' && row.group_jid) {
      pendingByGroup.set(row.group_jid, (pendingByGroup.get(row.group_jid) || 0) + 1);
      const createdAt = new Date(row.created_at).getTime();
      if (!Number.isNaN(createdAt)) {
        oldestPendingAt = oldestPendingAt ? Math.min(oldestPendingAt, createdAt) : createdAt;
      }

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
  for (const row of recentLogs || []) {
    if (row.status !== 'sent') continue;

    const groupJid = row.group_jid || null;
    const sentAt = new Date(row.sent_at || row.created_at).getTime();

    if (groupJid && !latestSentByGroup.has(groupJid)) {
      latestSentByGroup.set(groupJid, row.sent_at || row.created_at);
    }

    if (!groupJid || Number.isNaN(sentAt)) continue;
    if (sentAt >= oneHourAgo) {
      sentInLastHourByGroup.set(groupJid, (sentInLastHourByGroup.get(groupJid) || 0) + 1);
    }
  }

  const starvingGroups = activeGroups
    .filter((group) => group.group_type !== 'general')
    .filter((group) => {
      const lastSent = latestSentByGroup.get(group.group_jid);
      if (!lastSent) return true;
      const minutes = minutesSince(lastSent);
      return minutes != null && minutes >= 180;
    })
    .slice(0, 8)
    .map((group) => ({
      group_jid: group.group_jid,
      subject: group.subject,
      pending: pendingByGroup.get(group.group_jid) || 0,
      last_sent_at: latestSentByGroup.get(group.group_jid) || null,
    }));

  const pendingGroups = activeGroupIds
    .map((groupJid) => {
      const group = activeGroups.find((entry) => entry.group_jid === groupJid);
      return {
        group_jid: groupJid,
        subject: group?.subject || groupJid,
        pending: pendingByGroup.get(groupJid) || 0,
      };
    })
    .filter((entry) => entry.pending > 0)
    .sort((a, b) => b.pending - a.pending)
    .slice(0, 6);

  const throughputByGroup = activeGroups
    .map((group) => ({
      group_jid: group.group_jid,
      subject: group.subject,
      sent_last_hour: sentInLastHourByGroup.get(group.group_jid) || 0,
      pending: pendingByGroup.get(group.group_jid) || 0,
    }))
    .sort((a, b) => b.sent_last_hour - a.sent_last_hour)
    .slice(0, 8);

  const throughputTotalLastHour = throughputByGroup.reduce((sum, item) => sum + item.sent_last_hour, 0);

  const alerts = [];
  if (statusCounts.pending > 80) alerts.push({ type: 'warning', text: `Fila pendente alta: ${statusCounts.pending} itens.` });
  if (failedRecent > 10) alerts.push({ type: 'danger', text: `Falhas recentes elevadas: ${failedRecent} em 6h.` });
  if (blockedPending > 0) alerts.push({ type: 'info', text: `${blockedPending} pendentes aguardando janela de delay.` });
  if (starvingGroups.length) alerts.push({ type: 'warning', text: `${starvingGroups.length} grupos de nicho sem envio recente.` });

  return {
    queue: {
      pending: statusCounts.pending,
      processing: statusCounts.processing,
      failed: statusCounts.failed,
      pending_oldest_minutes: oldestPendingAt ? Math.max(0, Math.round((now - oldestPendingAt) / 60000)) : 0,
      blocked_pending: blockedPending,
    },
    pending_groups: pendingGroups,
    starving_groups: starvingGroups,
    throughput: {
      sent_last_hour_total: throughputTotalLastHour,
      by_group: throughputByGroup,
    },
    alerts,
  };
}
