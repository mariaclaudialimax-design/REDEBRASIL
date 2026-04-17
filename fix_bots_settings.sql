-- Fix missing automation_settings and activate bots
CREATE TABLE IF NOT EXISTS automation_settings (
    id TEXT PRIMARY KEY,
    is_active BOOLEAN DEFAULT 0,
    interval_min INTEGER DEFAULT 1, -- Minutos entre runs (set to 1 for high frequency as requested)
    min_commission INTEGER DEFAULT 1,
    categories TEXT, -- JSON array
    post_whatsapp BOOLEAN DEFAULT 1,
    post_telegram BOOLEAN DEFAULT 1,
    last_run DATETIME,
    current_page INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Seed bots if not exist
INSERT INTO automation_settings (id, is_active, interval_min, post_whatsapp, post_telegram)
VALUES 
('shopee_bot', 1, 1, 1, 1),
('magalu_bot', 1, 1, 1, 1),
('amazon_bot', 1, 1, 1, 1),
('awin_bot', 1, 1, 1, 1)
ON CONFLICT(id) DO UPDATE SET is_active=1, interval_min=1;
