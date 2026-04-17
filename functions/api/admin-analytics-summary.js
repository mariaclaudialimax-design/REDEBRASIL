
import { requireAdmin, json } from './_email-audience.js';
import { queryAll, queryOne } from './_db.js';
import { getJsonCache, putJsonCache } from './cache-utils.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB connection missing' }, 500);

  try {
    await requireAdmin(request, env);
    const url = new URL(request.url);
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');

    if (!from || !to) {
      return json({ error: 'Parâmetros from e to são obrigatórios.' }, 400);
    }

    // Helper to normalize ISO date to SQLite format: YYYY-MM-DD HH:MM:SS
    const normalizeDate = (iso) => iso.replace('T', ' ').replace(/\.\d+Z$/, '').replace('Z', '');
    const sqliteFrom = normalizeDate(from);
    const sqliteTo = normalizeDate(to);
    const dayFrom = from.split('T')[0];
    const dayTo = to.split('T')[0];
    const cacheKey = `admin:analytics-summary:v2:${dayFrom}:${dayTo}`;
    const cached = await getJsonCache(env, cacheKey);
    if (cached && typeof cached === 'object') {
      return json({ ...cached, cached: true });
    }


    // 1. Daily Analytics Rows
    const dailyRows = await queryAll(db, `
      SELECT day, page_views, view_content, cta_clicks, leads, redirect_clicks, purchases, revenue, commission 
      FROM analytics_daily 
      WHERE day >= ? AND day <= ? 
      ORDER BY day ASC
    `, [dayFrom, dayTo]);

    // 2. Realtime Summary (for today or missing days)
    const realtimeSql = `
      SELECT 
        COUNT(CASE WHEN event_type = 'page_view' THEN 1 END) as page_views,
        COUNT(CASE WHEN event_type IN ('view', 'view_product') THEN 1 END) as view_content,
        COUNT(CASE WHEN event_type IN ('click', 'outbound_click') THEN 1 END) as cta_clicks,
        COUNT(CASE WHEN event_type = 'begin_checkout' THEN 1 END) as leads
      FROM events 
      WHERE created_at >= ? AND created_at <= ?
    `;
    const realtimeEvents = await queryOne(db, realtimeSql, [sqliteFrom, sqliteTo]);

    const redirectSummary = await queryOne(db, `
      SELECT COUNT(*) as count FROM clicks_tracking WHERE created_at >= ? AND created_at <= ?
    `, [sqliteFrom, sqliteTo]);

    const conversionSummary = await queryOne(db, `
      SELECT 
        COUNT(*) as purchases,
        SUM(COALESCE(amount, revenue, 0)) as revenue,
        SUM(COALESCE(commission, 0)) as commission
      FROM conversions
      WHERE created_at >= ? AND created_at <= ?
        AND LOWER(COALESCE(status, '')) NOT IN ('cancelled', 'rejected', 'void', 'pending')
    `, [sqliteFrom, sqliteTo]);


    const payload = {
      success: true,
      daily: dailyRows,
      realtime: {
        pageViews: Number(realtimeEvents?.page_views || 0),
        viewContent: Number(realtimeEvents?.view_content || 0),
        ctaClicks: Number(realtimeEvents?.cta_clicks || 0),
        leads: Number(realtimeEvents?.leads || 0),
        redirectClicks: Number(redirectSummary?.count || 0),
        purchases: Number(conversionSummary?.purchases || 0),
        revenue: Number(conversionSummary?.revenue || 0),
        commission: Number(conversionSummary?.commission || 0)
      }
    };
    await putJsonCache(env, cacheKey, payload, 60);
    return json(payload);


  } catch (error) {
    console.error('[Admin Analytics Summary Error]', error);
    return json({ success: false, error: String(error?.message || error) }, 500);
  }
}
