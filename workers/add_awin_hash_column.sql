-- Add awin_hash column for change detection in bulk AWIN imports
-- This allows skipping imports when name/price/image haven't changed
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS awin_hash VARCHAR(32);

CREATE INDEX IF NOT EXISTS idx_products_awin_advertiser_id ON products (awin_advertiser_id);
CREATE INDEX IF NOT EXISTS idx_products_awin_product_id ON products (awin_product_id);
