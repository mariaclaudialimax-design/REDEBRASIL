-- Add stable signature columns to prevent reposting equivalent products.
-- Note: run once; SQLite in D1 may error on re-run because ADD COLUMN has no IF NOT EXISTS.
ALTER TABLE whatsapp_dispatch_queue ADD COLUMN product_signature TEXT;
ALTER TABLE whatsapp_dispatch_logs ADD COLUMN product_signature TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_dispatch_queue_target_signature_key
  ON whatsapp_dispatch_queue (channel, target_ref, product_signature)
  WHERE product_signature IS NOT NULL AND product_signature <> '';

CREATE INDEX IF NOT EXISTS idx_dispatch_queue_signature_status
  ON whatsapp_dispatch_queue (product_signature, status, created_at);

CREATE INDEX IF NOT EXISTS idx_dispatch_logs_signature_group
  ON whatsapp_dispatch_logs (channel, group_jid, product_signature, sent_at DESC);
