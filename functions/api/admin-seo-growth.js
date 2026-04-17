import { requireAdmin, json } from './_email-audience.js';

async function tableExists(db, tableName) {
  const row = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1")
    .bind(tableName)
    .first();
  return Boolean(row?.name);
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ success: false, error: 'DB connection missing' }, 500);

  try {
    await requireAdmin(request, env);

    const url = new URL(request.url);
    const categoryLimit = Math.min(100, Math.max(1, Number(url.searchParams.get('category_limit') || 30)));
    const opportunityLimit = Math.min(80, Math.max(1, Number(url.searchParams.get('opportunity_limit') || 20)));

    const hasSeoQueue = await tableExists(db, 'product_seo_queue');

    const overall = await db.prepare(`
      SELECT
        COUNT(*) AS total_products,
        SUM(CASE WHEN TRIM(COALESCE(seo_title, '')) = '' OR TRIM(COALESCE(seo_description, '')) = '' THEN 1 ELSE 0 END) AS missing_seo,
        SUM(CASE WHEN TRIM(COALESCE(seo_title, '')) <> '' AND TRIM(COALESCE(seo_description, '')) <> '' THEN 1 ELSE 0 END) AS covered_seo,
        SUM(CASE WHEN COALESCE(seo_updated_at, '') <> '' AND datetime(seo_updated_at) >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS updated_last_7d,
        SUM(COALESCE(seo_priority_score, 0)) AS total_priority,
        AVG(COALESCE(seo_priority_score, 0)) AS avg_priority,
        SUM(COALESCE(s.views, 0)) AS total_views,
        SUM(COALESCE(s.clicks, 0)) AS total_clicks,
        AVG(COALESCE(s.ctr, 0)) AS avg_ctr
      FROM products p
      LEFT JOIN products_stats s ON s.product_id = p.id
      WHERE p.is_public = 1
        AND p.is_archived = 0
        AND TRIM(COALESCE(p.slug, '')) <> ''
    `).first();

    const { results: byCategoryRaw } = await db.prepare(`
      SELECT
        COALESCE(NULLIF(TRIM(p.category), ''), 'Geral') AS category,
        COUNT(*) AS total_products,
        SUM(CASE WHEN TRIM(COALESCE(p.seo_title, '')) = '' OR TRIM(COALESCE(p.seo_description, '')) = '' THEN 1 ELSE 0 END) AS missing_seo,
        SUM(CASE WHEN TRIM(COALESCE(p.seo_title, '')) <> '' AND TRIM(COALESCE(p.seo_description, '')) <> '' THEN 1 ELSE 0 END) AS covered_seo,
        SUM(CASE WHEN COALESCE(p.seo_updated_at, '') <> '' AND datetime(p.seo_updated_at) >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS updated_last_7d,
        SUM(COALESCE(s.views, 0)) AS views,
        SUM(COALESCE(s.clicks, 0)) AS clicks,
        AVG(COALESCE(s.ctr, 0)) AS avg_ctr,
        AVG(COALESCE(p.seo_priority_score, 0)) AS avg_priority,
        MAX(COALESCE(p.seo_priority_score, 0)) AS max_priority
      FROM products p
      LEFT JOIN products_stats s ON s.product_id = p.id
      WHERE p.is_public = 1
        AND p.is_archived = 0
        AND TRIM(COALESCE(p.slug, '')) <> ''
      GROUP BY COALESCE(NULLIF(TRIM(p.category), ''), 'Geral')
      ORDER BY missing_seo DESC, clicks DESC, views DESC
      LIMIT ?
    `).bind(categoryLimit).all();

    const byCategory = (Array.isArray(byCategoryRaw) ? byCategoryRaw : []).map((row) => {
      const total = Number(row.total_products || 0);
      const covered = Number(row.covered_seo || 0);
      const missing = Number(row.missing_seo || 0);
      return {
        ...row,
        coverage_ratio: total > 0 ? covered / total : 0,
        missing_ratio: total > 0 ? missing / total : 0,
      };
    });

    const { results: opportunitiesRaw } = await db.prepare(`
      SELECT
        p.id,
        p.slug,
        p.name,
        p.category,
        p.platform,
        p.price,
        p.old_price,
        p.seo_priority_score,
        p.seo_title,
        p.seo_description,
        COALESCE(s.views, 0) AS views,
        COALESCE(s.clicks, 0) AS clicks,
        COALESCE(s.ctr, 0) AS ctr,
        COALESCE(s.trend_score, 0) AS trend_score
      FROM products p
      LEFT JOIN products_stats s ON s.product_id = p.id
      WHERE p.is_public = 1
        AND p.is_archived = 0
        AND TRIM(COALESCE(p.slug, '')) <> ''
        AND (TRIM(COALESCE(p.seo_title, '')) = '' OR TRIM(COALESCE(p.seo_description, '')) = '')
      ORDER BY COALESCE(p.seo_priority_score, 0) DESC, COALESCE(s.clicks, 0) DESC, COALESCE(s.views, 0) DESC
      LIMIT ?
    `).bind(opportunityLimit).all();

    const opportunities = Array.isArray(opportunitiesRaw) ? opportunitiesRaw : [];

    let queue = { pending: 0, processing: 0, failed: 0, done: 0 };
    if (hasSeoQueue) {
      const summary = await db.prepare(`
        SELECT
          SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END) AS processing,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
          SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done
        FROM product_seo_queue
      `).first();
      queue = {
        pending: Number(summary?.pending || 0),
        processing: Number(summary?.processing || 0),
        failed: Number(summary?.failed || 0),
        done: Number(summary?.done || 0),
      };
    }

    const { results: templateMixRaw } = await db.prepare(`
      SELECT
        COALESCE(NULLIF(TRIM(seo_template_version), ''), 'none') AS template,
        COUNT(*) AS total
      FROM products
      WHERE is_public = 1
        AND is_archived = 0
        AND TRIM(COALESCE(slug, '')) <> ''
      GROUP BY COALESCE(NULLIF(TRIM(seo_template_version), ''), 'none')
      ORDER BY total DESC
      LIMIT 8
    `).all();

    const total = Number(overall?.total_products || 0);
    const covered = Number(overall?.covered_seo || 0);
    const missing = Number(overall?.missing_seo || 0);

    return json({
      success: true,
      overview: {
        total_products: total,
        covered_seo: covered,
        missing_seo: missing,
        coverage_ratio: total > 0 ? covered / total : 0,
        updated_last_7d: Number(overall?.updated_last_7d || 0),
        avg_priority: Number(overall?.avg_priority || 0),
        total_priority: Number(overall?.total_priority || 0),
        total_views: Number(overall?.total_views || 0),
        total_clicks: Number(overall?.total_clicks || 0),
        avg_ctr: Number(overall?.avg_ctr || 0),
      },
      queue,
      by_category: byCategory,
      opportunities,
      template_mix: Array.isArray(templateMixRaw) ? templateMixRaw : [],
      generated_at: new Date().toISOString(),
    });
  } catch (error) {
    return json({ success: false, error: String(error?.message || error) }, 500);
  }
}
