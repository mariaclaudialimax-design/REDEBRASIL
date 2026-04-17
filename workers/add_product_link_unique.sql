-- Remove duplicate products by product_link (keep the row with the lowest id)
DELETE FROM products a
WHERE a.ctid <> (
  SELECT min(b.ctid)
  FROM products b
  WHERE b.product_link = a.product_link
);

-- Ensure product_link has a unique constraint for AWIN upsert on conflict
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_product_link_key'
  ) THEN
    ALTER TABLE products ADD CONSTRAINT products_product_link_key UNIQUE (product_link);
  END IF;
END $$;
