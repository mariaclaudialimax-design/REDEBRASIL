ALTER TABLE products
  ADD COLUMN IF NOT EXISTS source_network TEXT,
  ADD COLUMN IF NOT EXISTS awin_advertiser_id BIGINT,
  ADD COLUMN IF NOT EXISTS awin_product_id TEXT,
  ADD COLUMN IF NOT EXISTS awin_merchant_product_id TEXT,
  ADD COLUMN IF NOT EXISTS awin_destination_url TEXT,
  ADD COLUMN IF NOT EXISTS awin_tracking_url TEXT,
  ADD COLUMN IF NOT EXISTS awin_currency TEXT,
  ADD COLUMN IF NOT EXISTS awin_last_imported_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE coupons
  ADD COLUMN IF NOT EXISTS source_network TEXT,
  ADD COLUMN IF NOT EXISTS store TEXT,
  ADD COLUMN IF NOT EXISTS awin_advertiser_id BIGINT,
  ADD COLUMN IF NOT EXISTS awin_promotion_id TEXT,
  ADD COLUMN IF NOT EXISTS awin_destination_url TEXT,
  ADD COLUMN IF NOT EXISTS awin_tracking_url TEXT,
  ADD COLUMN IF NOT EXISTS awin_type TEXT,
  ADD COLUMN IF NOT EXISTS awin_exclusive BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS awin_attributable BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS awin_updated_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE clicks_tracking
  ADD COLUMN IF NOT EXISTS coupon_id UUID REFERENCES coupons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS external_click_ref TEXT,
  ADD COLUMN IF NOT EXISTS awin_click_ref TEXT,
  ADD COLUMN IF NOT EXISTS awin_advertiser_id BIGINT,
  ADD COLUMN IF NOT EXISTS awin_redirect_url TEXT,
  ADD COLUMN IF NOT EXISTS awin_transaction_id TEXT,
  ADD COLUMN IF NOT EXISTS awin_amount NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS awin_commission NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS awin_status TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_clicks_tracking_external_click_ref
  ON clicks_tracking(external_click_ref)
  WHERE external_click_ref IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_clicks_tracking_awin_click_ref
  ON clicks_tracking(awin_click_ref)
  WHERE awin_click_ref IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_clicks_tracking_coupon_id ON clicks_tracking(coupon_id);

CREATE TABLE IF NOT EXISTS awin_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  awin_transaction_id TEXT UNIQUE NOT NULL,
  awin_order_reference TEXT,
  awin_click_ref TEXT,
  awin_advertiser_id BIGINT,
  awin_advertiser_name TEXT,
  awin_publisher_id BIGINT,
  awin_amount NUMERIC(12,2),
  awin_commission NUMERIC(12,2),
  awin_currency TEXT,
  awin_status TEXT,
  awin_transaction_date TIMESTAMP WITH TIME ZONE,
  awin_validation_date TIMESTAMP WITH TIME ZONE,
  awin_amendment_date TIMESTAMP WITH TIME ZONE,
  matched_click_id UUID REFERENCES clicks_tracking(id) ON DELETE SET NULL,
  matched_product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  matched_coupon_id UUID REFERENCES coupons(id) ON DELETE SET NULL,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_awin_transactions_click_ref ON awin_transactions(awin_click_ref);
CREATE INDEX IF NOT EXISTS idx_awin_transactions_transaction_date ON awin_transactions(awin_transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_awin_transactions_status ON awin_transactions(awin_status);
