import { getWhatsappAdminContext, json } from './_whatsapp-admin.js';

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

    return json({
      groups: groups || [],
      participants,
      actions,
    });
  } catch (error) {
    console.error('admin-whatsapp-groups GET error:', error);
    return json({ error: error.message || 'Falha ao carregar grupos do WhatsApp.' }, 500);
  }
}
