
import { json, requireAdmin } from './_email-audience.js';

function encodeCursor(row) {
  if (!row?.updated_at || !row?.id) return null;
  return `${String(row.updated_at)}|${String(row.id)}`;
}

function decodeCursor(raw) {
  const value = String(raw || '').trim();
  if (!value || !value.includes('|')) return null;
  const [updatedAt, id] = value.split('|');
  if (!updatedAt || !id) return null;
  return { updatedAt, id };
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;

  try {
    await requireAdmin(request, env);
    if (!db) return json({ error: 'DB connection missing' }, 500);

    const url = new URL(request.url);
    const search = String(url.searchParams.get('search') || '').trim().toLowerCase();
    const newsletterStatus = String(url.searchParams.get('newsletter_status') || '').trim();
    const limit = Math.min(200, Math.max(20, Number(url.searchParams.get('limit') || 80) || 80));
    const cursor = decodeCursor(url.searchParams.get('cursor'));

    let sql = 'SELECT * FROM email_audience';
    const conditions = [];
    const params = [];

    if (newsletterStatus) {
      conditions.push('newsletter_status = ?');
      params.push(newsletterStatus);
    }

    if (search) {
      conditions.push('(email LIKE ? OR full_name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    const baseConditions = [...conditions];
    const baseParams = [...params];
    if (cursor) {
      conditions.push('(updated_at < ? OR (updated_at = ? AND id < ?))');
      params.push(cursor.updatedAt, cursor.updatedAt, cursor.id);
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }

    sql += ' ORDER BY updated_at DESC, id DESC LIMIT ?';
    params.push(limit + 1);

    const { results } = await db.prepare(sql).bind(...params).all();
    const rows = Array.isArray(results) ? results : [];
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? encodeCursor(pageRows[pageRows.length - 1]) : null;

    const countSql = `SELECT COUNT(*) AS total FROM email_audience${baseConditions.length ? ` WHERE ${baseConditions.join(' AND ')}` : ''}`;
    const totalRow = await db.prepare(countSql).bind(...baseParams).first();

    return json({
      ok: true,
      records: pageRows,
      has_more: hasMore,
      next_cursor: nextCursor,
      total: Number(totalRow?.total || 0),
    });
  } catch (err) {
    const status = ['Não autenticado.', 'Sessão inválida.', 'Acesso negado.'].includes(err.message) ? 401 : 500;
    return json({ error: err.message || 'Erro ao carregar audiência no D1.' }, status);
  }
}
