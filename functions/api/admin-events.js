
import { requireAdmin, json } from './_email-audience.js';
import { queryAll } from './_db.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB connection missing' }, 500);

  try {
    await requireAdmin(request, env);
    const url = new URL(request.url);
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    const limit = Math.max(1, Math.min(5000, Number(url.searchParams.get('limit') || 20)));
    const eventType = url.searchParams.get('event_type');

    let sql = `
      SELECT id, event_type, product_id, event_source_url, visitor_id, city, country, user_agent, gclid, fbp, fbc, value, created_at
      FROM events
      WHERE 1=1
    `;
    let params = [];


    if (from) {
      sql += ' AND created_at >= ?';
      params.push(from.replace('T', ' ').replace('Z', ''));
    }
    if (to) {
      sql += ' AND created_at <= ?';
      params.push(to.replace('T', ' ').replace('Z', ''));
    }
    if (eventType) {
      sql += ' AND event_type = ?';
      params.push(eventType);
    }

    sql += ' ORDER BY created_at DESC LIMIT ?';
    params.push(limit);

    const { results } = await db.prepare(sql).bind(...params).all();

    return json({ success: true, data: results || [] });


  } catch (error) {
    console.error('[Admin Events Error]', error);
    return json({ success: false, error: String(error?.message || error) }, 500);
  }
}
