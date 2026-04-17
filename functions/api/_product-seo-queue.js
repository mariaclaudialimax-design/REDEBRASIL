import { buildProductSeoFields, calculateSeoPriority, hasMissingSeo } from './_product-seo.js';

export function verifyInternalToken(request, env) {
  const required = env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '';
  if (!required) return false;
  const provided = request.headers.get('x-internal-token') || request.headers.get('x-cron-secret') || '';
  return provided === required;
}

async function ensureSeoColumns(db) {
  const { results } = await db.prepare('PRAGMA table_info(products)').all();
  const columns = new Set((results || []).map((row) => String(row.name || '').toLowerCase()));

  const alters = [];
  if (!columns.has('seo_title')) alters.push('ALTER TABLE products ADD COLUMN seo_title TEXT');
  if (!columns.has('seo_description')) alters.push('ALTER TABLE products ADD COLUMN seo_description TEXT');
  if (!columns.has('seo_template_version')) alters.push('ALTER TABLE products ADD COLUMN seo_template_version TEXT');
  if (!columns.has('seo_updated_at')) alters.push('ALTER TABLE products ADD COLUMN seo_updated_at DATETIME');
  if (!columns.has('seo_priority_score')) alters.push('ALTER TABLE products ADD COLUMN seo_priority_score REAL DEFAULT 0');

  for (const sql of alters) {
    try {
      await db.prepare(sql).run();
    } catch (error) {
      const message = String(error?.message || error || '').toLowerCase();
      if (!message.includes('duplicate column name') && !message.includes('already exists')) {
        throw error;
      }
    }
  }

  await db.prepare(`
    CREATE TABLE IF NOT EXISTS product_seo_queue (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      priority_score REAL DEFAULT 0,
      status TEXT DEFAULT 'pending',
      source TEXT DEFAULT 'manual',
      attempts INTEGER DEFAULT 0,
      last_error TEXT,
      reserved_at DATETIME,
      processed_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `).run();

  await db.prepare('CREATE INDEX IF NOT EXISTS idx_products_seo_priority ON products(seo_priority_score DESC, updated_at DESC)').run();
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_products_seo_missing ON products(seo_title, seo_description)').run();
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_product_seo_queue_status_priority ON product_seo_queue(status, priority_score DESC, created_at ASC)').run();
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_product_seo_queue_product ON product_seo_queue(product_id)').run();
}

async function listCandidateRows(db, limit = 1000, onlyMissing = true) {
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
      p.name,
      p.category,
      p.platform,
      p.price,
      p.old_price,
      p.description,
      p.coupon_code,
      p.seo_title,
      p.seo_description,
      COALESCE(s.views, 0) AS views,
      COALESCE(s.clicks, 0) AS clicks,
      COALESCE(s.ctr, 0) AS ctr,
      COALESCE(s.trend_score, 0) AS trend_score
    FROM products p
    LEFT JOIN products_stats s ON s.product_id = p.id
    WHERE ${where.join(' AND ')}
    ORDER BY p.updated_at DESC
    LIMIT ?
  `;

  const { results } = await db.prepare(sql).bind(Math.max(1, Number(limit) || 1000)).all();
  return Array.isArray(results) ? results : [];
}

export async function enqueueProductSeoJobs(env, {
  limit = 5000,
  onlyMissing = true,
  source = 'manual',
} = {}) {
  const db = env.DB;
  if (!db) throw new Error('DB connection missing');

  await ensureSeoColumns(db);
  const candidates = await listCandidateRows(db, limit, onlyMissing);
  if (!candidates.length) {
    return { queued: 0, scanned: 0 };
  }

  const ranked = candidates
    .map((row) => ({
      row,
      priority: calculateSeoPriority(row, row),
    }))
    .sort((left, right) => right.priority - left.priority)
    .slice(0, Math.max(1, Number(limit) || 5000));

  let queued = 0;
  for (const item of ranked) {
    const alreadyPending = await db
      .prepare("SELECT id FROM product_seo_queue WHERE product_id = ? AND status IN ('pending', 'processing') LIMIT 1")
      .bind(item.row.id)
      .first();
    if (alreadyPending) continue;

    await db
      .prepare(`
        INSERT INTO product_seo_queue (id, product_id, priority_score, status, source, created_at, updated_at)
        VALUES (?, ?, ?, 'pending', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `)
      .bind(crypto.randomUUID(), item.row.id, item.priority, source)
      .run();

    await db
      .prepare('UPDATE products SET seo_priority_score = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .bind(item.priority, item.row.id)
      .run();

    queued += 1;
  }

  return { queued, scanned: candidates.length };
}

export async function processProductSeoQueue(env, {
  batchSize = 200,
  source = 'queue',
} = {}) {
  const db = env.DB;
  if (!db) throw new Error('DB connection missing');

  await ensureSeoColumns(db);

  const sql = `
    SELECT
      q.id AS queue_id,
      q.product_id,
      q.priority_score,
      q.attempts,
      p.id,
      p.name,
      p.category,
      p.platform,
      p.price,
      p.old_price,
      p.description,
      p.coupon_code,
      p.seo_title,
      p.seo_description,
      COALESCE(s.views, 0) AS views,
      COALESCE(s.clicks, 0) AS clicks,
      COALESCE(s.ctr, 0) AS ctr,
      COALESCE(s.trend_score, 0) AS trend_score
    FROM product_seo_queue q
    JOIN products p ON p.id = q.product_id
    LEFT JOIN products_stats s ON s.product_id = p.id
    WHERE q.status = 'pending'
    ORDER BY q.priority_score DESC, q.created_at ASC
    LIMIT ?
  `;

  const { results } = await db.prepare(sql).bind(Math.max(1, Number(batchSize) || 200)).all();
  const jobs = Array.isArray(results) ? results : [];
  if (!jobs.length) {
    return { processed: 0, updated: 0, failed: 0, source };
  }

  let updated = 0;
  let failed = 0;

  for (const job of jobs) {
    try {
      await db
        .prepare("UPDATE product_seo_queue SET status = 'processing', reserved_at = CURRENT_TIMESTAMP, attempts = attempts + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .bind(job.queue_id)
        .run();

      const seo = buildProductSeoFields(job);
      const priority = calculateSeoPriority({ ...job, ...seo }, job);

      await db
        .prepare(`
          UPDATE products
          SET seo_title = ?,
              seo_description = ?,
              seo_template_version = ?,
              seo_priority_score = ?,
              seo_updated_at = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `)
        .bind(seo.seo_title, seo.seo_description, seo.seo_template_version, priority, job.product_id)
        .run();

      await db
        .prepare("UPDATE product_seo_queue SET status = 'done', processed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP, last_error = NULL WHERE id = ?")
        .bind(job.queue_id)
        .run();

      updated += 1;
    } catch (error) {
      failed += 1;
      await db
        .prepare("UPDATE product_seo_queue SET status = 'failed', last_error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .bind(String(error?.message || error), job.queue_id)
        .run();
    }
  }

  return {
    processed: jobs.length,
    updated,
    failed,
    source,
  };
}

export async function refreshSeoForProduct(env, productId) {
  const db = env.DB;
  if (!db || !productId) return null;

  await ensureSeoColumns(db);
  const row = await db.prepare(`
    SELECT p.*, COALESCE(s.views, 0) AS views, COALESCE(s.clicks, 0) AS clicks, COALESCE(s.ctr, 0) AS ctr, COALESCE(s.trend_score, 0) AS trend_score
    FROM products p
    LEFT JOIN products_stats s ON s.product_id = p.id
    WHERE p.id = ?
    LIMIT 1
  `).bind(productId).first();

  if (!row) return null;

  const seo = buildProductSeoFields(row);
  const priority = calculateSeoPriority({ ...row, ...seo }, row);

  await db.prepare(`
    UPDATE products
    SET seo_title = ?,
        seo_description = ?,
        seo_template_version = ?,
        seo_priority_score = ?,
        seo_updated_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).bind(seo.seo_title, seo.seo_description, seo.seo_template_version, priority, productId).run();

  return { ...seo, seo_priority_score: priority, missing_before: hasMissingSeo(row) };
}
