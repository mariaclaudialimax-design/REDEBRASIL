-- Async tracking forward queue (Meta CAPI / GA4 MP)
-- D1-safe and idempotent.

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

CREATE UNIQUE INDEX IF NOT EXISTS idx_track_forward_queue_event_id
  ON track_forward_queue(event_id);

CREATE INDEX IF NOT EXISTS idx_track_forward_queue_status_available
  ON track_forward_queue(status, available_after, created_at);
