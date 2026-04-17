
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
    const limit = Math.max(1, Math.min(5000, Number(url.searchParams.get('limit') || 1000)));

    if (!from || !to) {
      return json({ success: false, error: 'Parâmetros from e to são obrigatórios.' }, 400);
    }

    const sqliteFrom = from.replace('T', ' ').replace(/\.\d+Z$/, '').replace('Z', '');
    const sqliteTo = to.replace('T', ' ').replace(/\.\d+Z$/, '').replace('Z', '');

    const results = await queryAll(db, `
      SELECT product_id, platform, shopee_subid, city, region, country, created_at
      FROM clicks_tracking
      WHERE created_at >= ? AND created_at <= ?
      ORDER BY created_at DESC 
      LIMIT ?
    `, [sqliteFrom, sqliteTo, limit]);



    return json({ success: true, data: results || [] });

  } catch (error) {
    console.error('[Admin Clicks Error]', error);
    return json({ success: false, error: String(error?.message || error) }, 500);
  }
}
