-- Run this in your Supabase SQL Editor if the banners table already exists.
-- It updates the position constraint to allow the hero_feature slot used by the app.

ALTER TABLE banners
DROP CONSTRAINT IF EXISTS banners_position_check;

ALTER TABLE banners
ADD CONSTRAINT banners_position_check
CHECK (position IN ('home_top', 'hero_feature', 'feed_inline', 'sidebar', 'mobile_bottom'));
