-- Align clicks_tracking with current redirect + reconcile logic
-- Safe to run once in D1 production.

ALTER TABLE clicks_tracking ADD COLUMN coupon_id TEXT;
ALTER TABLE clicks_tracking ADD COLUMN awin_click_ref TEXT;
ALTER TABLE clicks_tracking ADD COLUMN external_click_ref TEXT;
ALTER TABLE clicks_tracking ADD COLUMN converted BOOLEAN DEFAULT 0;
ALTER TABLE clicks_tracking ADD COLUMN converted_at DATETIME;
ALTER TABLE clicks_tracking ADD COLUMN awin_transaction_id TEXT;
ALTER TABLE clicks_tracking ADD COLUMN awin_amount REAL;
ALTER TABLE clicks_tracking ADD COLUMN awin_commission REAL;
ALTER TABLE clicks_tracking ADD COLUMN awin_status TEXT;

CREATE INDEX IF NOT EXISTS idx_clicks_awin_ref ON clicks_tracking(awin_click_ref);
CREATE INDEX IF NOT EXISTS idx_clicks_ext_ref ON clicks_tracking(external_click_ref);
