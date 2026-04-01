import { getWhatsappAdminContext } from './_whatsapp-admin.js';

function escapeCsv(value) {
  const text = String(value ?? '');
  if (!text.includes(',') && !text.includes('"') && !text.includes('\n')) {
    return text;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export async function onRequestGet(context) {
  const { request, env } = context;

  try {
    const { supabase } = await getWhatsappAdminContext(request, env);
    const url = new URL(request.url);
    const groupJid = url.searchParams.get('group_jid') || '';

    if (!groupJid) {
      return new Response('group_jid Ã© obrigatÃ³rio.', { status: 400 });
    }

    const [{ data: group, error: groupError }, { data: participants, error: participantsError }] = await Promise.all([
      supabase.from('whatsapp_groups').select('subject').eq('group_jid', groupJid).single(),
      supabase
        .from('whatsapp_group_participants')
        .select('phone_number, participant_jid, display_name, role, source, status, created_at')
        .eq('group_jid', groupJid)
        .order('display_name', { ascending: true, nullsFirst: false })
        .order('phone_number', { ascending: true }),
    ]);

    if (groupError) throw groupError;
    if (participantsError) throw participantsError;

    const lines = [
      ['phone_number', 'participant_jid', 'display_name', 'role', 'source', 'status', 'created_at'].join(','),
      ...(participants || []).map((participant) =>
        [
          participant.phone_number,
          participant.participant_jid,
          participant.display_name,
          participant.role,
          participant.source,
          participant.status,
          participant.created_at,
        ]
          .map(escapeCsv)
          .join(','),
      ),
    ];

    const safeName = String(group?.subject || 'grupo')
      .normalize('NFD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .toLowerCase();

    return new Response(lines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeName || 'grupo'}-participantes.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('admin-whatsapp-group-export GET error:', error);
    return new Response(error.message || 'Falha ao exportar participantes.', { status: 500 });
  }
}
