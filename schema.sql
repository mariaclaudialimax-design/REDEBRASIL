
-- REDEBRASIL D1 Schema (SQLite compatible)

-- Products Table
CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    short_url TEXT,
    image_url TEXT,
    price REAL NOT NULL,
    old_price REAL DEFAULT 0,
    description TEXT,
    bullet_points TEXT, -- JSON array string
    affiliate_url TEXT,
    product_link TEXT,
    platform TEXT,
    category TEXT DEFAULT 'Geral',
    coupon_code TEXT,
    seo_title TEXT,
    seo_description TEXT,
    seo_template_version TEXT,
    seo_updated_at DATETIME,
    seo_priority_score REAL DEFAULT 0,
    source_network TEXT,
    awin_advertiser_id INTEGER,
    awin_product_id TEXT,
    awin_merchant_product_id TEXT,
    awin_destination_url TEXT,
    awin_tracking_url TEXT,
    awin_currency TEXT,
    awin_last_imported_at DATETIME,
    awin_hash TEXT,
    is_public BOOLEAN DEFAULT 1,
    is_archived BOOLEAN DEFAULT 0,
    whatsapp_notify BOOLEAN DEFAULT 0,
    telegram_notify BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_platform ON products(platform);
CREATE INDEX IF NOT EXISTS idx_products_created_at ON products(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_visibility_created_at ON products(is_public, is_archived, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_platform_created_at ON products(platform, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_product_link ON products(product_link);
CREATE INDEX IF NOT EXISTS idx_products_seo_priority ON products(seo_priority_score DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_seo_missing ON products(seo_title, seo_description);
CREATE INDEX IF NOT EXISTS idx_products_updated_at ON products(updated_at DESC);

-- Profiles Table
CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY,
    full_name TEXT,
    email TEXT UNIQUE,
    password TEXT,
    username TEXT,
    avatar_url TEXT,
    role TEXT DEFAULT 'user',
    is_confirmed BOOLEAN DEFAULT 0,
    confirmation_token TEXT,
    confirmed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Coupons Table
CREATE TABLE IF NOT EXISTS coupons (
    id TEXT PRIMARY KEY,
    slug TEXT,
    title TEXT NOT NULL,
    code TEXT NOT NULL,
    coupon_type TEXT DEFAULT 'coupon',
    description TEXT,
    discount_value TEXT,
    seo_title TEXT,
    seo_description TEXT,
    platform TEXT NOT NULL,
    affiliate_url TEXT NOT NULL,
    source_network TEXT,
    store TEXT,
    is_active BOOLEAN DEFAULT 1,
    awin_advertiser_id INTEGER,
    awin_promotion_id TEXT,
    awin_destination_url TEXT,
    awin_tracking_url TEXT,
    awin_type TEXT,
    awin_exclusive BOOLEAN DEFAULT 0,
    awin_attributable BOOLEAN DEFAULT 0,
    awin_updated_at DATETIME,
    expiry_date DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_coupons_slug ON coupons(slug);
CREATE INDEX IF NOT EXISTS idx_coupons_type_active_updated ON coupons(coupon_type, is_active, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_coupons_platform_updated ON coupons(platform, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_coupons_source_updated ON coupons(source_network, updated_at DESC);

-- Comments Table
CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    product_id TEXT REFERENCES products(id) ON DELETE CASCADE,
    user_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Tracking Events Table
CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    event_id TEXT,
    event_name TEXT,
    product_id TEXT,
    event_type TEXT,
    visitor_id TEXT,
    session_id TEXT,
    click_id TEXT,
    page_type TEXT,
    event_source_url TEXT,
    referrer TEXT,
    utm_source TEXT,
    utm_medium TEXT,
    utm_campaign TEXT,
    utm_content TEXT,
    utm_term TEXT,
    gclid TEXT,
    ga_client_id TEXT,
    fbp TEXT,
    fbc TEXT,
    user_agent TEXT,
    ip TEXT,
    city TEXT,
    region TEXT,
    country TEXT,
    user_id TEXT,
    email TEXT,
    value REAL,
    currency TEXT,
    content_ids TEXT,
    content_type TEXT,
    data TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_events_product_id ON events(product_id);
CREATE INDEX IF NOT EXISTS idx_events_created_at ON events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_event_id ON events(event_id);
CREATE INDEX IF NOT EXISTS idx_events_click_id ON events(click_id);
CREATE INDEX IF NOT EXISTS idx_events_utm_campaign ON events(utm_campaign);
CREATE INDEX IF NOT EXISTS idx_events_type_created_at ON events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_type_product_created_at ON events(event_type, product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_visitor_created_at ON events(visitor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_ip_created_at ON events(ip, created_at DESC);

-- Async Forward Queue (Meta CAPI / GA4 MP)
CREATE TABLE IF NOT EXISTS track_forward_queue (
    id TEXT PRIMARY KEY,
    event_id TEXT,
    event_name TEXT,
    payload TEXT,
    status TEXT DEFAULT 'pending',
    attempt_count INTEGER DEFAULT 0,
    available_after DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_attempt_at DATETIME,
    sent_at DATETIME,
    error_message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_track_forward_queue_event_id ON track_forward_queue(event_id);
CREATE INDEX IF NOT EXISTS idx_track_forward_queue_status_available ON track_forward_queue(status, available_after, created_at);

-- Conversions Table
CREATE TABLE IF NOT EXISTS conversions (
    id TEXT PRIMARY KEY,
    order_id TEXT UNIQUE,
    platform_order_id TEXT,
    click_id TEXT,
    product_id TEXT,
    platform TEXT,
    amount REAL,
    revenue REAL,
    commission REAL,
    status TEXT DEFAULT 'pending',
    external_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME
);

CREATE INDEX IF NOT EXISTS idx_conversions_click_id ON conversions(click_id);
CREATE INDEX IF NOT EXISTS idx_conversions_status ON conversions(status);
CREATE INDEX IF NOT EXISTS idx_conversions_created_at ON conversions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversions_product_created_at ON conversions(product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversions_click_created_at ON conversions(click_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversions_external_created_at ON conversions(external_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversions_status_created_at ON conversions(status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_conversions_platform_order_id ON conversions(platform_order_id);
CREATE INDEX IF NOT EXISTS idx_conversions_platform_created_at ON conversions(platform, created_at DESC);

-- Shopee Specific Conversions
CREATE TABLE IF NOT EXISTS shopee_conversions (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    order_id TEXT UNIQUE NOT NULL,
    checkout_status INTEGER,
    order_status TEXT,
    actual_amount REAL,
    commission_amount REAL,
    sub_id1 TEXT,
    sub_id2 TEXT,
    checkout_time INTEGER,
    product_name TEXT,
    purchase_sent BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_shopee_conversions_order_id ON shopee_conversions(order_id);
CREATE INDEX IF NOT EXISTS idx_shopee_conversions_sub_id1 ON shopee_conversions(sub_id1);
CREATE INDEX IF NOT EXISTS idx_shopee_conversions_sub_id2 ON shopee_conversions(sub_id2);
CREATE INDEX IF NOT EXISTS idx_shopee_conversions_checkout_time ON shopee_conversions(checkout_time);

-- Banners Table
CREATE TABLE IF NOT EXISTS banners (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    image_url TEXT NOT NULL,
    image_mobile_url TEXT,
    target_url TEXT,
    position TEXT DEFAULT 'home_top',
    active BOOLEAN DEFAULT 1,
    order_index INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Automation Settings Table
CREATE TABLE IF NOT EXISTS automation_settings (
    id TEXT PRIMARY KEY,
    is_active BOOLEAN DEFAULT 0,
    interval_min INTEGER DEFAULT 10,
    min_commission INTEGER DEFAULT 10,
    categories TEXT, -- JSON array string
    post_whatsapp BOOLEAN DEFAULT 0,
    post_telegram BOOLEAN DEFAULT 0,
    last_run DATETIME,
    current_page INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- AI Keys Table
CREATE TABLE IF NOT EXISTS ai_keys (
    id TEXT PRIMARY KEY,
    provider TEXT DEFAULT 'gemini',
    key_value TEXT UNIQUE NOT NULL,
    status TEXT DEFAULT 'active',
    usage_count INTEGER DEFAULT 0,
    quota_limit INTEGER DEFAULT 1500,
    last_used_at DATETIME,
    last_error_at DATETIME,
    last_error_msg TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- WhatsApp Groups Table
CREATE TABLE IF NOT EXISTS whatsapp_groups (
    group_jid TEXT PRIMARY KEY,
    subject TEXT NOT NULL,
    slug TEXT,
    public_title TEXT,
    public_description TEXT,
    description TEXT,
    picture_url TEXT,
    invite_code TEXT,
    invite_link TEXT,
    logo_url TEXT,
    cover_url TEXT,
    owner_jid TEXT,
    member_count INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT 1,
    is_default BOOLEAN DEFAULT 0,
    send_offers BOOLEAN DEFAULT 1,
    send_coupons BOOLEAN DEFAULT 0,
    send_manual BOOLEAN DEFAULT 1,
    whatsapp_delay_minutes INTEGER DEFAULT 5,
    telegram_delay_minutes INTEGER DEFAULT 5,
    allow_auto_post BOOLEAN DEFAULT 1,
    allow_telegram_post BOOLEAN DEFAULT 1,
    telegram_chat_id TEXT,
    category_slug TEXT,
    group_type TEXT DEFAULT 'offers',
    display_order INTEGER DEFAULT 0,
    capacity_limit INTEGER DEFAULT 1000,
    capacity_current INTEGER DEFAULT 0,
    is_public BOOLEAN DEFAULT 1,
    is_archived BOOLEAN DEFAULT 0,
    tags TEXT,
    notes TEXT,
    metadata TEXT,
    last_sync_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- WhatsApp Group Participants
CREATE TABLE IF NOT EXISTS whatsapp_group_participants (
    id TEXT PRIMARY KEY,
    group_jid TEXT NOT NULL REFERENCES whatsapp_groups(group_jid) ON DELETE CASCADE,
    participant_jid TEXT NOT NULL,
    phone_number TEXT,
    display_name TEXT,
    role TEXT,
    status TEXT DEFAULT 'active',
    source TEXT DEFAULT 'sync',
    metadata TEXT, -- JSON string
    last_sync_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(group_jid, participant_jid)
);

-- Email Audience Table
CREATE TABLE IF NOT EXISTS email_audience (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    user_id TEXT,
    full_name TEXT,
    source TEXT DEFAULT 'unknown',
    account_status TEXT DEFAULT 'lead',
    newsletter_status TEXT DEFAULT 'not_subscribed',
    newsletter_confirm_token TEXT,
    newsletter_confirm_sent_at DATETIME,
    newsletter_subscribed_at DATETIME,
    onboarding_email_sent_at DATETIME,
    newsletter_unsubscribe_token TEXT,
    newsletter_unsubscribe_at DATETIME,
    marketing_consent BOOLEAN DEFAULT 0,
    confirmed_account_at DATETIME,
    last_seen_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    metadata TEXT, -- JSON string
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Global Settings
CREATE TABLE IF NOT EXISTS settings (
    id TEXT PRIMARY KEY DEFAULT 'global',
    meta_pixel_id TEXT,
    meta_access_token TEXT,
    meta_test_event_code TEXT,
    ga_id TEXT,
    ga_api_secret TEXT,
    gads_id TEXT,
    gads_label TEXT,
    telegram_bot_token TEXT,
    telegram_chat_id TEXT,
    shopee_app_id TEXT,
    shopee_affiliate_id TEXT,
    shopee_secret TEXT,
    whatsapp_api_token TEXT,
    whatsapp_instance_name TEXT,
    whatsapp_instance_id TEXT,
    ai_correct_titles BOOLEAN DEFAULT 0,
    ai_auto_category BOOLEAN DEFAULT 0,
    ai_caption_jokes BOOLEAN DEFAULT 0,
    ai_eco_mode BOOLEAN DEFAULT 0,
    analytics_rollup_last_run DATETIME,
    analytics_alert_last_run DATETIME,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- AI Cache Table
CREATE TABLE IF NOT EXISTS ai_cache (
    id TEXT PRIMARY KEY,
    input_hash TEXT UNIQUE NOT NULL,
    original_title TEXT,
    clean_title TEXT,
    ai_category TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Click Tracking Table
CREATE TABLE IF NOT EXISTS clicks_tracking (
    id TEXT PRIMARY KEY,
    click_id TEXT,
    product_id TEXT,
    coupon_id TEXT,
    platform TEXT,
    shopee_subid TEXT,
    visitor_id TEXT,
    session_id TEXT,
    utm_source TEXT,
    utm_medium TEXT,
    utm_campaign TEXT,
    utm_content TEXT,
    utm_term TEXT,
    gclid TEXT,
    fbp TEXT,
    fbc TEXT,
    awin_click_ref TEXT,
    external_click_ref TEXT,
    event_source_url TEXT,
    destination_url TEXT,
    converted BOOLEAN DEFAULT 0,
    converted_at DATETIME,
    awin_transaction_id TEXT,
    awin_amount REAL,
    awin_commission REAL,
    awin_status TEXT,
    user_agent TEXT,
    ip TEXT,
    ip_hash TEXT,
    ip_address TEXT,
    city TEXT,
    region TEXT,
    country TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME
);

CREATE INDEX IF NOT EXISTS idx_clicks_awin_ref ON clicks_tracking(awin_click_ref);
CREATE INDEX IF NOT EXISTS idx_clicks_ext_ref ON clicks_tracking(external_click_ref);
CREATE INDEX IF NOT EXISTS idx_clicks_click_id ON clicks_tracking(click_id);
CREATE INDEX IF NOT EXISTS idx_clicks_utm_campaign ON clicks_tracking(utm_campaign);
CREATE INDEX IF NOT EXISTS idx_clicks_created_at ON clicks_tracking(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clicks_source_created_at ON clicks_tracking(utm_source, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clicks_campaign_created_at ON clicks_tracking(utm_campaign, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clicks_visitor_created_at ON clicks_tracking(visitor_id, created_at DESC);

-- Awin Transactions Table
CREATE TABLE IF NOT EXISTS awin_transactions (
    awin_transaction_id TEXT PRIMARY KEY,
    awin_order_reference TEXT,
    awin_click_ref TEXT,
    awin_advertiser_id INTEGER,
    awin_advertiser_name TEXT,
    awin_publisher_id INTEGER,
    awin_amount REAL,
    awin_commission REAL,
    awin_currency TEXT,
    awin_status TEXT,
    awin_transaction_date DATETIME,
    awin_validation_date DATETIME,
    awin_amendment_date DATETIME,
    matched_click_id TEXT,
    matched_product_id TEXT,
    matched_coupon_id TEXT,
    raw_payload TEXT, -- JSON string
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Analytics Alerts Table
CREATE TABLE IF NOT EXISTS analytics_alerts (
    id TEXT PRIMARY KEY,
    alert_day TEXT NOT NULL,
    alert_key TEXT NOT NULL,
    severity TEXT DEFAULT 'info',
    title TEXT,
    description TEXT,
    meta TEXT, -- JSON string
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(alert_day, alert_key)
);

-- Product performance score table (feedback loop for feed/automation)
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

CREATE INDEX IF NOT EXISTS idx_products_stats_score ON products_stats(score DESC);

-- Product SEO Queue (bulk SEO title/description rollout for large catalog)
CREATE TABLE IF NOT EXISTS product_seo_queue (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    priority_score REAL DEFAULT 0,
    status TEXT DEFAULT 'pending',
    source TEXT DEFAULT 'manual',
    attempts INTEGER DEFAULT 0,
    last_error TEXT,
    reserved_at DATETIME,
    processed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_product_seo_queue_status_priority ON product_seo_queue(status, priority_score DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_product_seo_queue_product ON product_seo_queue(product_id);

