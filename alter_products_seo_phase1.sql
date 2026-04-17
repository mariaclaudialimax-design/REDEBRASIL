-- Product SEO programmatic layer + queue for large-catalog rollout

ALTER TABLE products ADD COLUMN seo_title TEXT;
ALTER TABLE products ADD COLUMN seo_description TEXT;
ALTER TABLE products ADD COLUMN seo_template_version TEXT;
ALTER TABLE products ADD COLUMN seo_updated_at DATETIME;
ALTER TABLE products ADD COLUMN seo_priority_score REAL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_products_seo_priority ON products(seo_priority_score DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_seo_missing ON products(seo_title, seo_description);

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
);

CREATE INDEX IF NOT EXISTS idx_product_seo_queue_status_priority
  ON product_seo_queue(status, priority_score DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_product_seo_queue_product
  ON product_seo_queue(product_id);

