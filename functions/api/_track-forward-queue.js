const MAX_FORWARD_ATTEMPTS = 5;
const DEFAULT_RETRY_MINUTES = 1;
const MAX_RETRY_MINUTES = 30;
let trackForwardSchemaEnsured = false;

function cleanString(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function randomId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function mapMetaEventName(eventName) {
  if (eventName === 'page_view') return 'PageView';
  if (eventName === 'view_product') return 'ViewContent';
  if (eventName === 'begin_checkout') return 'InitiateCheckout';
  if (eventName === 'purchase') return 'Purchase';
  if (eventName === 'outbound_click') return 'outbound_click';
  return eventName;
}

function mapGaEventName(eventName) {
  if (eventName === 'page_view') return 'page_view';
  if (eventName === 'view_product') return 'view_item';
  if (eventName === 'outbound_click') return 'select_item';
  if (eventName === 'begin_checkout') return 'begin_checkout';
  if (eventName === 'purchase') return 'purchase';
  return String(eventName || '').replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
}

function toIsoNow() {
  return new Date().toISOString();
}

function addMinutes(dateLike, minutes) {
  const source = dateLike instanceof Date ? dateLike : new Date(dateLike);
  return new Date(source.getTime() + minutes * 60 * 1000);
}

function retryAvailableAfter(attemptCount = 1) {
  const safeAttempt = Math.max(1, Number(attemptCount) || 1);
  const retryMinutes = Math.min(
    MAX_RETRY_MINUTES,
    DEFAULT_RETRY_MINUTES * Math.pow(2, safeAttempt - 1),
  );
  return addMinutes(new Date(), retryMinutes).toISOString();
}

function parsePayloadSafe(value) {
  if (!value) return null;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function isMetaConfigured(settings) {
  return Boolean(cleanString(settings?.meta_pixel_id) && cleanString(settings?.meta_access_token));
}

function isGa4Configured(settings) {
  return Boolean(cleanString(settings?.ga_id) && cleanString(settings?.ga_api_secret));
}

function isGoogleAdsConfigured(settings) {
  return Boolean(cleanString(settings?.gads_id) && cleanString(settings?.gads_label));
}

async function ensureTrackForwardSchema(env) {
  if (trackForwardSchemaEnsured) return;
  const db = env?.DB;
  if (!db) return;

  const statements = [
    `CREATE TABLE IF NOT EXISTS track_forward_queue (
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
    )`,
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_track_forward_queue_event_id ON track_forward_queue(event_id)',
    'CREATE INDEX IF NOT EXISTS idx_track_forward_queue_status_available ON track_forward_queue(status, available_after, created_at)',
  ];

  for (const sql of statements) {
    try {
      await db.prepare(sql).run();
    } catch (error) {
      const message = String(error?.message || '').toLowerCase();
      if (message.includes('already exists') || message.includes('duplicate')) continue;
      console.warn('[track-forward] schema ensure warning:', error?.message || error);
    }
  }

  trackForwardSchemaEnsured = true;
}

async function readGlobalSettings(db) {
  return db.prepare(`
    SELECT meta_pixel_id, meta_access_token, meta_test_event_code, ga_id, ga_api_secret, gads_id, gads_label
    FROM settings
    WHERE id = 'global'
    LIMIT 1
  `).first();
}

async function forwardMetaEvent({ event, settings }) {
  const pixelId = cleanString(settings?.meta_pixel_id);
  const accessToken = cleanString(settings?.meta_access_token);
  if (!pixelId || !accessToken) return { ok: false, skipped: 'missing_meta_config' };

  const body = {
    data: [
      {
        event_name: mapMetaEventName(event.event_name),
        event_time: Math.floor(new Date(event.timestamp || Date.now()).getTime() / 1000),
        event_id: event.event_id,
        action_source: 'website',
        event_source_url: event.event_source_url || undefined,
        user_data: {
          external_id: event.visitor_id || undefined,
          fbp: event.fbp || undefined,
          fbc: event.fbc || undefined,
          client_ip_address: event.ip || undefined,
          client_user_agent: event.user_agent || undefined,
        },
        custom_data: {
          value: Number(event.value || 0),
          currency: event.currency || 'BRL',
          content_type: event.content_type || 'product',
          content_ids: Array.isArray(event.content_ids) ? event.content_ids : [],
          click_id: event.click_id || undefined,
          product_id: event.product_id || undefined,
          utm_source: event.utm_source || undefined,
          utm_campaign: event.utm_campaign || undefined,
        },
      },
    ],
  };

  const testCode = cleanString(settings?.meta_test_event_code);
  if (testCode) body.test_event_code = testCode;

  const response = await fetch(`https://graph.facebook.com/v20.0/${pixelId}/events?access_token=${accessToken}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    return { ok: false, error: `meta_http_${response.status}:${text.slice(0, 180)}` };
  }

  const result = await response.json().catch(() => ({}));
  if (result?.error) {
    return { ok: false, error: result.error.message || 'meta_error' };
  }

  return { ok: true };
}

async function forwardGa4Event({ event, settings }) {
  const measurementId = cleanString(settings?.ga_id);
  const apiSecret = cleanString(settings?.ga_api_secret);
  if (!measurementId || !apiSecret) return { ok: false, skipped: 'missing_ga4_config' };

  const items = event.product_id
    ? [{ item_id: event.product_id, price: Number(event.value || 0), quantity: 1 }]
    : [];

  const eventTs = Date.parse(event.timestamp || toIsoNow());
  const payload = {
    client_id: event.ga_client_id || event.visitor_id || randomId(),
    user_id: event.visitor_id || undefined,
    timestamp_micros: Number.isFinite(eventTs) ? eventTs * 1000 : Date.now() * 1000,
    events: [
      {
        name: mapGaEventName(event.event_name),
        params: {
          currency: event.currency || 'BRL',
          value: Number(event.value || 0),
          click_id: event.click_id || undefined,
          page_location: event.event_source_url || undefined,
          page_referrer: event.referrer || undefined,
          utm_source: event.utm_source || undefined,
          utm_medium: event.utm_medium || undefined,
          utm_campaign: event.utm_campaign || undefined,
          utm_content: event.utm_content || undefined,
          utm_term: event.utm_term || undefined,
          gclid: event.gclid || undefined,
          item_id: event.product_id || undefined,
          items,
          engagement_time_msec: Math.max(1, Math.floor(event.engagement_ms || 1)),
        },
      },
    ],
  };

  const endpoint = `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(measurementId)}&api_secret=${encodeURIComponent(apiSecret)}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    return { ok: false, error: `ga4_http_${response.status}:${text.slice(0, 120)}` };
  }

  return { ok: true };
}

async function forwardGoogleAdsEvent({ event, settings }) {
  const gadsIdRaw = cleanString(settings?.gads_id);
  const gadsLabel = cleanString(settings?.gads_label);
  if (!gadsIdRaw || !gadsLabel) return { ok: false, skipped: 'missing_gads_config' };
  if (!['purchase', 'begin_checkout'].includes(String(event.event_name || '').toLowerCase())) {
    return { ok: false, skipped: 'event_not_supported' };
  }

  const conversionId = String(gadsIdRaw).replace(/[^0-9]/g, '');
  if (!conversionId) return { ok: false, skipped: 'invalid_gads_id' };

  const query = new URLSearchParams({
    label: gadsLabel,
    guid: 'ON',
    script: '0',
    value: String(Number(event.value || 0)),
    currency_code: event.currency || 'BRL',
    transaction_id: cleanString(event?.data?.order_id) || event.click_id || event.event_id || randomId(),
  });

  if (cleanString(event.gclid)) {
    query.set('gclid', event.gclid);
  }

  const endpoint = `https://www.googleadservices.com/pagead/conversion/${conversionId}/?${query.toString()}`;
  const response = await fetch(endpoint, { method: 'GET', redirect: 'follow' });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    return { ok: false, error: `gads_http_${response.status}:${text.slice(0, 120)}` };
  }

  return { ok: true };
}

async function claimQueueRow(db, id) {
  return db.prepare(`
    UPDATE track_forward_queue
    SET status = 'processing',
        attempt_count = attempt_count + 1,
        last_attempt_at = ?,
        updated_at = ?,
        error_message = NULL
    WHERE id = ? AND status = 'pending'
    RETURNING *
  `).bind(toIsoNow(), toIsoNow(), id).first();
}

async function updateQueueRow(db, id, changes) {
  const keys = Object.keys(changes);
  if (!keys.length) return;
  const setSql = keys.map((key) => `${key} = ?`).join(', ');
  const values = keys.map((key) => changes[key]);
  await db.prepare(`UPDATE track_forward_queue SET ${setSql}, updated_at = ? WHERE id = ?`)
    .bind(...values, toIsoNow(), id)
    .run();
}

export async function enqueueTrackForwardEvents(env, events = []) {
  await ensureTrackForwardSchema(env);
  const db = env?.DB;
  if (!db) return { queued: 0, skipped: 0 };

  let queued = 0;
  let skipped = 0;
  const now = toIsoNow();

  for (const event of events) {
    const eventId = cleanString(event?.event_id) || randomId();
    const rowId = randomId();
    const payloadJson = JSON.stringify(event || {});

    const result = await db.prepare(`
      INSERT OR IGNORE INTO track_forward_queue
      (id, event_id, event_name, payload, status, attempt_count, available_after, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'pending', 0, ?, ?, ?)
      RETURNING id
    `).bind(
      rowId,
      eventId,
      cleanString(event?.event_name) || 'unknown',
      payloadJson,
      now,
      now,
      now,
    ).first().catch(() => null);

    if (result?.id) queued += 1;
    else skipped += 1;
  }

  return { queued, skipped };
}

export async function processTrackForwardQueue(env, options = {}) {
  await ensureTrackForwardSchema(env);
  const db = env?.DB;
  if (!db) return { success: false, error: 'db_missing' };

  const limit = Math.min(100, Math.max(1, Number(options.limit) || 60));
  const scanLimit = Math.min(300, Math.max(limit * 3, limit));
  const now = toIsoNow();
  const settings = await readGlobalSettings(db).catch(() => ({}));
  const metaConfigured = isMetaConfigured(settings);
  const gaConfigured = isGa4Configured(settings);
  const gadsConfigured = isGoogleAdsConfigured(settings);

  const { results: pendingRows } = await db.prepare(`
    SELECT id, payload, attempt_count
    FROM track_forward_queue
    WHERE status = 'pending'
      AND available_after <= ?
    ORDER BY available_after ASC, created_at ASC
    LIMIT ?
  `).bind(now, scanLimit).all();

  const rows = (pendingRows || []).slice(0, limit);

  const summary = {
    success: true,
    scanned: rows.length,
    sent: 0,
    retry: 0,
    failed: 0,
    skipped: 0,
    pending_total: 0,
    meta_configured: metaConfigured,
    ga4_configured: gaConfigured,
    gads_configured: gadsConfigured,
  };

  for (const row of rows) {
    const claimed = await claimQueueRow(db, row.id);
    if (!claimed) continue;

    const event = parsePayloadSafe(claimed.payload);
    if (!event || typeof event !== 'object') {
      await updateQueueRow(db, claimed.id, {
        status: 'failed',
        error_message: 'invalid_payload',
      });
      summary.failed += 1;
      continue;
    }

    if (!metaConfigured && !gaConfigured && !gadsConfigured) {
      await updateQueueRow(db, claimed.id, {
        status: 'sent',
        sent_at: toIsoNow(),
        error_message: 'no_destination_config',
      });
      summary.skipped += 1;
      continue;
    }

    const tasks = [];
    if (metaConfigured) tasks.push(forwardMetaEvent({ event, settings }));
    if (gaConfigured) tasks.push(forwardGa4Event({ event, settings }));
    if (gadsConfigured) tasks.push(forwardGoogleAdsEvent({ event, settings }));

    const results = await Promise.allSettled(tasks);
    const hasFailure = results.some((result) => {
      if (result.status !== 'fulfilled') return true;
      return !result.value?.ok;
    });

    if (!hasFailure) {
      await updateQueueRow(db, claimed.id, {
        status: 'sent',
        sent_at: toIsoNow(),
        error_message: null,
      });
      summary.sent += 1;
      continue;
    }

    const attemptCount = Number(claimed.attempt_count || 1);
    const terminal = attemptCount >= MAX_FORWARD_ATTEMPTS;
    const errorMessage = results
      .map((result) => {
        if (result.status !== 'fulfilled') return result.reason?.message || 'forward_rejected';
        if (!result.value?.ok) return result.value?.error || result.value?.skipped || 'forward_failed';
        return null;
      })
      .filter(Boolean)
      .slice(0, 2)
      .join(' | ');

    await updateQueueRow(db, claimed.id, {
      status: terminal ? 'failed' : 'pending',
      available_after: terminal ? claimed.available_after : retryAvailableAfter(attemptCount),
      error_message: errorMessage || 'forward_failed',
    });

    if (terminal) summary.failed += 1;
    else summary.retry += 1;
  }

  const pendingCount = await db.prepare("SELECT COUNT(*) AS count FROM track_forward_queue WHERE status = 'pending'").first().catch(() => ({ count: 0 }));
  summary.pending_total = Number(pendingCount?.count || 0);

  return summary;
}
