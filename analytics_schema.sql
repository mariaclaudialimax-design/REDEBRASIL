
CREATE TABLE IF NOT EXISTS analytics_daily (
    day TEXT PRIMARY KEY,
    page_views INTEGER DEFAULT 0,
    view_content INTEGER DEFAULT 0,
    cta_clicks INTEGER DEFAULT 0,
    leads INTEGER DEFAULT 0,
    redirect_clicks INTEGER DEFAULT 0,
    purchases INTEGER DEFAULT 0,
    revenue REAL DEFAULT 0,
    commission REAL DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS clicks_tracking (
    id TEXT PRIMARY KEY,
    product_id TEXT,
    platform TEXT,
    shopee_subid TEXT,
    city TEXT,
    region TEXT,
    country TEXT,
    user_agent TEXT,
    ip_hash TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS analytics_alerts (
    id TEXT PRIMARY KEY,
    alert_day TEXT,
    severity TEXT, -- 'low', 'medium', 'high', 'critical'
    title TEXT,
    description TEXT,
    status TEXT DEFAULT 'open', -- 'open', 'resolved', 'ignored'
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME
);
