-- Fix missing WhatsApp tables for SQLite/D1
CREATE TABLE IF NOT EXISTS whatsapp_dispatch_logs (
    id TEXT PRIMARY KEY,
    group_jid TEXT,
    channel TEXT NOT NULL,
    target_ref TEXT,
    product_id TEXT NOT NULL,
    product_slug TEXT,
    category_slug TEXT,
    product_signature TEXT,
    status TEXT NOT NULL DEFAULT 'sent',
    sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    available_after DATETIME,
    payload TEXT, -- JSON string
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS whatsapp_dispatch_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    channel TEXT NOT NULL,
    target_ref TEXT NOT NULL,
    group_jid TEXT, 
    product_id TEXT NOT NULL,
    product_slug TEXT,
    category_slug TEXT,
    product_signature TEXT,
    payload TEXT, -- JSON string
    status TEXT DEFAULT 'pending', -- pending, processing, sent, failed, cancelled
    available_after DATETIME DEFAULT CURRENT_TIMESTAMP,
    sent_at DATETIME,
    attempt_count INTEGER DEFAULT 0,
    last_attempt_at DATETIME,
    error_message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME,
    UNIQUE(channel, target_ref, product_id)
);

CREATE TABLE IF NOT EXISTS whatsapp_group_actions (
    id TEXT PRIMARY KEY,
    group_jid TEXT,
    action_type TEXT NOT NULL,
    initiated_by TEXT,
    status TEXT NOT NULL DEFAULT 'success',
    summary TEXT,
    payload TEXT, -- JSON string
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Ensure indexes for performance
CREATE INDEX IF NOT EXISTS idx_dispatch_logs_sent ON whatsapp_dispatch_logs(sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_dispatch_queue_status ON whatsapp_dispatch_queue(status, available_after);
CREATE INDEX IF NOT EXISTS idx_dispatch_logs_signature ON whatsapp_dispatch_logs(channel, group_jid, product_signature, sent_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_dispatch_queue_target_signature ON whatsapp_dispatch_queue(channel, target_ref, product_signature) WHERE product_signature IS NOT NULL AND product_signature <> '';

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
