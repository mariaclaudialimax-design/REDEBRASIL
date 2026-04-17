-- Advanced attribution upgrade (D1 / SQLite)

ALTER TABLE events ADD COLUMN IF NOT EXISTS event_name TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS visitor_id TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS session_id TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS click_id TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS page_type TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS referrer TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS utm_source TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS utm_medium TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS utm_campaign TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS utm_content TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS utm_term TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS content_ids TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS content_type TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS data TEXT;

ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS click_id TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS visitor_id TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS session_id TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS utm_source TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS utm_medium TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS utm_campaign TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS utm_content TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS utm_term TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS gclid TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS fbp TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS fbc TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS event_source_url TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS destination_url TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS ip_address TEXT;
ALTER TABLE clicks_tracking ADD COLUMN IF NOT EXISTS updated_at DATETIME;

ALTER TABLE conversions ADD COLUMN IF NOT EXISTS click_id TEXT;
ALTER TABLE conversions ADD COLUMN IF NOT EXISTS revenue REAL;
ALTER TABLE conversions ADD COLUMN IF NOT EXISTS updated_at DATETIME;

CREATE TABLE IF NOT EXISTS products_stats (
  product_id TEXT PRIMARY KEY,
  views INTEGER DEFAULT 0,
  clicks INTEGER DEFAULT 0,
  ctr REAL DEFAULT 0,
  conversions INTEGER DEFAULT 0,
  revenue REAL DEFAULT 0,
  commission REAL DEFAULT 0,
  score REAL DEFAULT 0,
  trend_score REAL DEFAULT 0,
  last_click_at DATETIME,
  last_view_at DATETIME,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_events_event_id ON events(event_id);
CREATE INDEX IF NOT EXISTS idx_events_click_id ON events(click_id);
CREATE INDEX IF NOT EXISTS idx_events_utm_campaign ON events(utm_campaign);
CREATE INDEX IF NOT EXISTS idx_clicks_click_id ON clicks_tracking(click_id);
CREATE INDEX IF NOT EXISTS idx_clicks_utm_campaign ON clicks_tracking(utm_campaign);
CREATE INDEX IF NOT EXISTS idx_conversions_click_id ON conversions(click_id);
CREATE INDEX IF NOT EXISTS idx_conversions_status ON conversions(status);
CREATE INDEX IF NOT EXISTS idx_products_stats_score ON products_stats(score DESC);
