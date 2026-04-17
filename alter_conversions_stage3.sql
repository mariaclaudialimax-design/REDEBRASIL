-- Stage 3: conversion import hardening (Shopee + AWIN)
-- IMPORTANT: run once on environments that still do not have these columns.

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
  raw_payload TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE conversions ADD COLUMN platform_order_id TEXT;
ALTER TABLE shopee_conversions ADD COLUMN updated_at DATETIME;

UPDATE shopee_conversions
SET updated_at = COALESCE(updated_at, created_at, CURRENT_TIMESTAMP)
WHERE updated_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_conversions_platform_order_id ON conversions(platform_order_id);
CREATE INDEX IF NOT EXISTS idx_conversions_platform_created_at ON conversions(platform, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shopee_conversions_order_id ON shopee_conversions(order_id);
CREATE INDEX IF NOT EXISTS idx_shopee_conversions_sub_id1 ON shopee_conversions(sub_id1);
CREATE INDEX IF NOT EXISTS idx_shopee_conversions_sub_id2 ON shopee_conversions(sub_id2);
CREATE INDEX IF NOT EXISTS idx_shopee_conversions_checkout_time ON shopee_conversions(checkout_time);
CREATE INDEX IF NOT EXISTS idx_awin_transactions_click_ref ON awin_transactions(awin_click_ref);
CREATE INDEX IF NOT EXISTS idx_awin_transactions_updated_at ON awin_transactions(updated_at DESC);
