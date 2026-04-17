-- Additional performance indexes for large catalog and sitemap workloads (D1)
-- Safe to run multiple times.

CREATE INDEX IF NOT EXISTS idx_products_visibility_updated_at
  ON products(is_public, is_archived, updated_at DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_visibility_platform_created
  ON products(is_public, is_archived, platform, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_visibility_category_created
  ON products(is_public, is_archived, category, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_visibility_slug_updated
  ON products(is_public, is_archived, slug, updated_at DESC);
