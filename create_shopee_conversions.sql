-- Tabela para rastrear conversões já processadas (evitar Purchase duplicado no Meta)
CREATE TABLE IF NOT EXISTS shopee_conversions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id TEXT UNIQUE NOT NULL,
  checkout_status INT,
  order_status TEXT,
  actual_amount DECIMAL(10,2),
  commission_amount DECIMAL(10,2),
  sub_id1 TEXT,
  sub_id2 TEXT,
  checkout_time INT,
  product_name TEXT,
  purchase_sent BOOLEAN DEFAULT FALSE,  -- já enviou Purchase ao Meta?
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shopee_conv_order ON shopee_conversions(order_id);
CREATE INDEX IF NOT EXISTS idx_shopee_conv_subid ON shopee_conversions(sub_id1);

ALTER TABLE shopee_conversions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role full access" ON shopee_conversions FOR ALL USING (true) WITH CHECK (true);
