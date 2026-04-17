-- WhatsApp queue hardening (D1-safe, idempotent-ish with tolerated duplicate errors)
-- NOTE: D1/SQLite does not support ADD COLUMN IF NOT EXISTS in all runtimes.

ALTER TABLE whatsapp_dispatch_queue ADD COLUMN sent_at DATETIME;
ALTER TABLE whatsapp_dispatch_queue ADD COLUMN updated_at DATETIME;
ALTER TABLE whatsapp_dispatch_logs ADD COLUMN target_ref TEXT;

CREATE TABLE IF NOT EXISTS whatsapp_posted_products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel TEXT NOT NULL,
  target_ref TEXT NOT NULL,
  group_jid TEXT,
  product_id TEXT NOT NULL,
  product_signature TEXT,
  first_sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  send_count INTEGER DEFAULT 1,
  UNIQUE(channel, target_ref, product_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_whatsapp_posted_target_signature
  ON whatsapp_posted_products(channel, target_ref, product_signature)
  WHERE product_signature IS NOT NULL AND product_signature <> '';

CREATE INDEX IF NOT EXISTS idx_whatsapp_posted_last_sent
  ON whatsapp_posted_products(channel, target_ref, last_sent_at DESC);

CREATE INDEX IF NOT EXISTS idx_dispatch_logs_target_ref
  ON whatsapp_dispatch_logs(channel, target_ref, sent_at DESC);
