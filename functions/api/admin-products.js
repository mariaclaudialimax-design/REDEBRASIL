
import { requireAdmin } from './_email-audience.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return new Response("DB connection missing", { status: 500 });

  try {
    await requireAdmin(request, env);

    const url = new URL(request.url);
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get('limit') || '30', 10) || 30));
    const rawCursor = String(url.searchParams.get('cursor') || '').trim();
    const cursorParts = rawCursor.split('|');
    const cursor = cursorParts.length === 2 && cursorParts[0] && cursorParts[1]
      ? { createdAt: cursorParts[0], id: cursorParts[1] }
      : null;
    const search = String(url.searchParams.get('search') || '').trim();
    const platform = url.searchParams.get('platform');
    const isTrending = url.searchParams.get('trending') === 'true';
    const minScore = Number(url.searchParams.get('min_score')) || 0;
    const minPrice = Number(url.searchParams.get('min_price')) || 0;
    const maxPrice = Number(url.searchParams.get('max_price')) || 0;
    let whereClauses = ['1=1'];
    let params = [];

    if (search) {
      if (/^[0-9a-f-]{36}$/i.test(search)) {
        whereClauses.push('p.id = ?');
        params.push(search);
      } else {
        whereClauses.push('p.name LIKE ?');
        params.push(`%${search}%`);
      }
    }

    if (platform) {
      whereClauses.push('p.platform = ?');
      params.push(platform);
    }

    if (isTrending) {
      whereClauses.push('s.trend_score >= 2');
    }

    if (minScore > 0) {
      whereClauses.push('s.score >= ?');
      params.push(minScore);
    }

    if (minPrice > 0) {
      whereClauses.push('p.price >= ?');
      params.push(minPrice);
    }

    if (maxPrice > 0) {
      whereClauses.push('p.price <= ?');
      params.push(maxPrice);
    }
    const baseWhereSql = whereClauses.join(' AND ');
    const baseParams = [...params];
    if (cursor) {
      whereClauses.push('(p.created_at < ? OR (p.created_at = ? AND p.id < ?))');
      params.push(cursor.createdAt, cursor.createdAt, cursor.id);
    }

    const whereSql = whereClauses.join(' AND ');

    // 1. Fetch page from D1 with stats + total via window function (single heavy query instead of two)
    let querySql = `
      SELECT 
        p.*,
        s.views, s.clicks, s.ctr, s.score, s.trend_score, s.last_click_at
      FROM products p
      LEFT JOIN products_stats s ON p.id = s.product_id
      WHERE ${whereSql}
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT ?
    `;
    
    const queryParams = [...params, limit + 1];
    const { results: data } = await db.prepare(querySql).bind(...queryParams).all();

    const hasMore = (data || []).length > limit;
    const pageRows = hasMore ? (data || []).slice(0, limit) : (data || []);
    const nextCursor = hasMore
      ? `${String(pageRows[pageRows.length - 1]?.created_at || '')}|${String(pageRows[pageRows.length - 1]?.id || '')}`
      : null;

    // 2. Get Summary for KPIs
    const { results: summaryRaw } = await db.prepare(`
      SELECT 
        COUNT(*) as total,
        COUNT(CASE WHEN s.clicks > 0 THEN 1 END) as with_clicks,
        AVG(s.ctr) as avg_ctr,
        COUNT(CASE WHEN s.trend_score >= 2 THEN 1 END) as trending
      FROM products p
      LEFT JOIN products_stats s ON p.id = s.product_id
      WHERE ${baseWhereSql}
    `).bind(...baseParams).all();
    const summary = summaryRaw?.[0] || { total: 0, with_clicks: 0, avg_ctr: 0, trending: 0 };
    const total = Number(summary?.total || 0);

    return new Response(JSON.stringify({
      data: pageRows || [],
      total: total,
      next_cursor: nextCursor,
      summary: {
        total: summary.total,
        with_clicks: summary.with_clicks,
        avg_ctr: summary.avg_ctr || 0,
        trending: summary.trending
      },
      has_more: hasMore,
      source: 'd1-smart-query-cursor'
    }), {

      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });

  } catch (error) {
    console.error('[Admin Products Error]', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
