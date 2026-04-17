-- Performance indexes for hot paths (D1)
-- Safe to run multiple times.

-- Events: dashboard + funnel + anti-bot + rollups
CREATE INDEX IF NOT EXISTS idx_events_type_created_at ON events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_type_product_created_at ON events(event_type, product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_visitor_created_at ON events(visitor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_ip_created_at ON events(ip, created_at DESC);

-- Click tracking: attribution and campaign/source reports
CREATE INDEX IF NOT EXISTS idx_clicks_created_at ON clicks_tracking(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clicks_source_created_at ON clicks_tracking(utm_source, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clicks_campaign_created_at ON clicks_tracking(utm_campaign, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clicks_visitor_created_at ON clicks_tracking(visitor_id, created_at DESC);

-- Conversions: joins and revenue windows
CREATE INDEX IF NOT EXISTS idx_conversions_created_at ON conversions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversions_product_created_at ON conversions(product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversions_click_created_at ON conversions(click_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversions_external_created_at ON conversions(external_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversions_status_created_at ON conversions(status, created_at DESC);

-- Products: homepage and feed lookups
CREATE INDEX IF NOT EXISTS idx_products_visibility_created_at ON products(is_public, is_archived, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_platform_created_at ON products(platform, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_product_link ON products(product_link);

-- Queue/dispatch logs: operational monitoring
CREATE INDEX IF NOT EXISTS idx_dispatch_queue_status_available_created ON whatsapp_dispatch_queue(status, available_after, created_at);
CREATE INDEX IF NOT EXISTS idx_dispatch_logs_channel_sent_at ON whatsapp_dispatch_logs(channel, sent_at DESC);
