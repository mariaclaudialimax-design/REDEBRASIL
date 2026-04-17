import { requireAdmin, json } from './_email-audience.js';
import { hasMissingSeo, calculateSeoPriority } from './_product-seo.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ success: false, error: 'DB connection missing' }, 500);

  try {
    await requireAdmin(request, env);

    const url = new URL(request.url);
    const limit = Math.min(200, Math.max(1, Number.parseInt(url.searchParams.get('limit') || '50', 10) || 50));
    const onlyMissing = url.searchParams.get('only_missing') !== 'false';

    const where = [
      'p.is_public = 1',
      'p.is_archived = 0',
      "TRIM(COALESCE(p.slug, '')) <> ''",
    ];

    if (onlyMissing) {
      where.push("(TRIM(COALESCE(p.seo_title, '')) = '' OR TRIM(COALESCE(p.seo_description, '')) = '')");
    }

    const sql = `
      SELECT
        p.id,
        p.slug,
        p.name,
        p.platform,
        p.category,
        p.price,
        p.old_price,
        p.seo_title,
        p.seo_description,
        p.seo_priority_score,
        p.seo_updated_at,
        COALESCE(s.views, 0) AS views,
        COALESCE(s.clicks, 0) AS clicks,
        COALESCE(s.ctr, 0) AS ctr,
        COALESCE(s.trend_score, 0) AS trend_score,
        q.status AS queue_status,
        q.updated_at AS queue_updated_at
      FROM products p
      LEFT JOIN products_stats s ON s.product_id = p.id
      LEFT JOIN product_seo_queue q ON q.product_id = p.id AND q.status IN ('pending', 'processing')
      WHERE ${where.join(' AND ')}
      ORDER BY COALESCE(p.seo_priority_score, 0) DESC, s.clicks DESC, s.views DESC
      LIMIT ?
    `;

    const { results } = await db.prepare(sql).bind(limit).all();
    const rows = Array.isArray(results) ? results : [];

    const data = rows
      .map((row) => ({
        ...row,
        seo_missing: hasMissingSeo(row),
        suggested_priority: calculateSeoPriority(row, row),
      }))
      .sort((a, b) => Number(b.suggested_priority || 0) - Number(a.suggested_priority || 0));

    const queueSummary = await db.prepare(`
      SELECT
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END) AS processing,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
        SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done
      FROM product_seo_queue
    `).first();

    return json({
      success: true,
      data,
      queue: {
        pending: Number(queueSummary?.pending || 0),
        processing: Number(queueSummary?.processing || 0),
        failed: Number(queueSummary?.failed || 0),
        done: Number(queueSummary?.done || 0),
      },
      total: data.length,
    });
  } catch (error) {
    return json({ success: false, error: String(error?.message || error) }, 500);
  }
}
