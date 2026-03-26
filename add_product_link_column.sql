-- 1. Corrigir FK de clicks_tracking para CASCADE on delete
ALTER TABLE clicks_tracking DROP CONSTRAINT IF EXISTS clicks_tracking_product_id_fkey;
ALTER TABLE clicks_tracking 
  ADD CONSTRAINT clicks_tracking_product_id_fkey 
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;

-- 2. Adicionar coluna product_link
ALTER TABLE products ADD COLUMN IF NOT EXISTS product_link TEXT;
