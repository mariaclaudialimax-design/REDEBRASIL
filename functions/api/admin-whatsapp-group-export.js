
import { getWhatsappAdminContext } from './_whatsapp-admin.js';

function escapeCsv(value) {
  const text = String(value ?? '');
  if (!text.includes(',') && !text.includes('"') && !text.includes('\n')) return text;
  return `"${text.replace(/"/g, '""')}"`;
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return new Response('DB missing', { status: 500 });

  try {
    const { user } = await getWhatsappAdminContext(request, env);
    const url = new URL(request.url);
    const groupJid = url.searchParams.get('group_jid') || '';
    if (!groupJid) return new Response('group_jid obrigatório.', { status: 400 });

    const [group, { results: participants }] = await Promise.all([
      db.prepare("SELECT subject FROM whatsapp_groups WHERE group_jid = ?").bind(groupJid).first(),
      db.prepare("SELECT phone_number, participant_jid, display_name, role, source, status, created_at FROM whatsapp_group_participants WHERE group_jid = ? ORDER BY display_name ASC, phone_number ASC").bind(groupJid).all()
    ]);

    if (!group) return new Response('Grupo não encontrado.', { status: 404 });

    const header = ['phone_number', 'participant_jid', 'display_name', 'role', 'source', 'status', 'created_at'].join(',');
    const rows = (participants || []).map(p => [p.phone_number, p.participant_jid, p.display_name, p.role, p.source, p.status, p.created_at].map(escapeCsv).join(','));
    const csv = [header, ...rows].join('\n');

    const safeName = String(group.subject || 'grupo').normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase();

    return new Response(csv, { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${safeName}-participantes.csv"`, 'Cache-Control': 'no-store' } });
  } catch (error) {
    return new Response(error.message, { status: 500 });
  }
}
