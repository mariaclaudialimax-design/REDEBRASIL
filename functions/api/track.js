import { enqueueTrackForwardEvents } from './_track-forward-queue.js';

const TABLE_COLUMNS_CACHE = new Map();

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function randomId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function toIso(value) {
  if (!value) return new Date().toISOString();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return new Date().toISOString();
  return date.toISOString();
}

function toNumber(value, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return n;
}

function cleanString(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function normalizeContentIds(contentIds, productId) {
  if (Array.isArray(contentIds)) {
    return contentIds.map((item) => String(item || '').trim()).filter(Boolean);
  }
  if (productId) return [productId];
  return [];
}

function parsePayload(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload) return [];
  return [payload];
}

function normalizeEvent(item, request, context) {
  const data = item?.data && typeof item.data === 'object' ? item.data : {};
  const eventName = cleanString(item?.event_name || item?.event || item?.event_type);
  if (!eventName) return null;

  const eventSourceUrl = cleanString(item?.event_source_url || data?.event_source_url || data?.url || request.url);
  const productId = cleanString(item?.product_id || data?.product_id);
  const clickId = cleanString(item?.click_id || data?.click_id);
  const value = Math.max(0, Number(toNumber(item?.value ?? data?.value, 0).toFixed(2)));
  const contentIds = normalizeContentIds(item?.content_ids || data?.content_ids, productId);

  return {
    id: randomId(),
    event_id: cleanString(item?.event_id) || randomId(),
    event_name: eventName,
    timestamp: toIso(item?.timestamp || item?.created_at),
    visitor_id: cleanString(item?.visitor_id || data?.visitor_id),
    session_id: cleanString(item?.session_id || data?.session_id),
    click_id: clickId,
    product_id: productId,
    page_type: cleanString(item?.page_type || data?.page_type),
    event_source_url: eventSourceUrl,
    referrer: cleanString(item?.referrer || data?.referrer),
    user_agent: cleanString(item?.user_agent || context.userAgent) || 'unknown',
    utm_source: cleanString(item?.utm_source || data?.utm_source),
    utm_medium: cleanString(item?.utm_medium || data?.utm_medium),
    utm_campaign: cleanString(item?.utm_campaign || data?.utm_campaign),
    utm_content: cleanString(item?.utm_content || data?.utm_content),
    utm_term: cleanString(item?.utm_term || data?.utm_term),
    gclid: cleanString(item?.gclid || data?.gclid),
    ga_client_id: cleanString(item?.ga_client_id || data?.ga_client_id),
    fbp: cleanString(item?.fbp || data?.fbp),
    fbc: cleanString(item?.fbc || data?.fbc),
    value,
    currency: cleanString(item?.currency || data?.currency) || 'BRL',
    content_ids: contentIds,
    content_type: cleanString(item?.content_type || data?.content_type) || 'product',
    data,
    engagement_ms: toNumber(data?.engagement_ms, 0),
    ip: context.ip,
    city: context.city,
    region: context.region,
    country: context.country,
  };
}

function createAntiSpamState() {
  return {
    oneSecondAgoIso: new Date(Date.now() - 1000).toISOString(),
    oneMinuteAgoIso: new Date(Date.now() - 60_000).toISOString(),
    recentClickByActorDbCache: new Map(),
    ipBurstDbCache: new Map(),
    acceptedClicksByActorInBatch: new Map(),
    acceptedByIpInBatch: new Map(),
  };
}

function isSuspiciousUserAgent(ua) {
  const value = String(ua || '').toLowerCase();
  if (!value) return false;

  const signatures = [
    'bot',
    'crawler',
    'spider',
    'headless',
    'phantomjs',
    'python',
    'curl',
    'wget',
    'postman',
    'insomnia',
  ];

  return signatures.some((token) => value.includes(token));
}

async function getTableColumns(db, table) {
  if (TABLE_COLUMNS_CACHE.has(table)) return TABLE_COLUMNS_CACHE.get(table);
  const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
  const columns = new Set((results || []).map((row) => row.name));
  TABLE_COLUMNS_CACHE.set(table, columns);
  return columns;
}

async function insertByKnownColumns(db, table, row, { ignoreConflict = false } = {}) {
  const columns = await getTableColumns(db, table);
  const keys = Object.keys(row).filter((key) => columns.has(key));
  if (!keys.length) return false;

  const placeholders = keys.map(() => '?').join(', ');
  const insertPrefix = ignoreConflict ? 'INSERT OR IGNORE' : 'INSERT';
  const sql = `${insertPrefix} INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`;
  const values = keys.map((key) => (row[key] === undefined ? null : row[key]));
  await db.prepare(sql).bind(...values).run();
  return true;
}

async function shouldDropEvent(db, event, antiSpamState) {
  if (isSuspiciousUserAgent(event.user_agent)) {
    return 'suspicious_user_agent';
  }

  const sensitiveEvents = new Set(['view_product', 'outbound_click', 'begin_checkout']);
  if (!sensitiveEvents.has(event.event_name)) {
    return null;
  }

  if (event.engagement_ms > 0 && event.engagement_ms < 2000) {
    return 'short_time_on_page';
  }

  if (['outbound_click', 'begin_checkout'].includes(event.event_name)) {
    const actorKey = event.visitor_id || event.ip || null;
    if (actorKey) {
      const acceptedInBatch = antiSpamState.acceptedClicksByActorInBatch.get(actorKey) || 0;
      if (acceptedInBatch > 0) return 'multi_click_under_1s';
    }

    const cacheKey = actorKey || `ip:${event.ip || 'unknown'}`;
    let recentCount = antiSpamState.recentClickByActorDbCache.get(cacheKey);

    if (recentCount === undefined) {
      recentCount = 0;
      const boundVisitor = event.visitor_id || '__none__';
      const boundIp = event.ip || '__none__';
      try {
        const recent = await db.prepare(`
          SELECT COUNT(*) AS count
          FROM events
          WHERE event_type IN ('outbound_click','begin_checkout')
            AND created_at >= ?
            AND (
              (visitor_id IS NOT NULL AND visitor_id = ?)
              OR (ip IS NOT NULL AND ip = ?)
            )
        `).bind(antiSpamState.oneSecondAgoIso, boundVisitor, boundIp).first();
        recentCount = Number(recent?.count || 0);
      } catch {
        recentCount = 0;
      }
      antiSpamState.recentClickByActorDbCache.set(cacheKey, recentCount);
    }

    if (recentCount > 0) return 'multi_click_under_1s';
  }

  const ipKey = event.ip || '__none__';
  const acceptedFromIpInBatch = antiSpamState.acceptedByIpInBatch.get(ipKey) || 0;
  let ipBurstFromDb = antiSpamState.ipBurstDbCache.get(ipKey);

  if (ipBurstFromDb === undefined) {
    ipBurstFromDb = 0;
    try {
      const ipBurst = await db.prepare(`
        SELECT COUNT(*) AS count
        FROM events
        WHERE created_at >= ? AND ip = ?
      `).bind(antiSpamState.oneMinuteAgoIso, ipKey).first();
      ipBurstFromDb = Number(ipBurst?.count || 0);
    } catch {
      ipBurstFromDb = 0;
    }
    antiSpamState.ipBurstDbCache.set(ipKey, ipBurstFromDb);
  }

  if (ipBurstFromDb + acceptedFromIpInBatch >= 120) return 'abnormal_repetitive_ip';

  return null;
}

async function upsertClickFromEvent(db, event) {
  if (!event.click_id || !['outbound_click', 'begin_checkout'].includes(event.event_name)) return;

  await insertByKnownColumns(db, 'clicks_tracking', {
    id: event.click_id,
    click_id: event.click_id,
    product_id: event.product_id,
    visitor_id: event.visitor_id,
    session_id: event.session_id,
    utm_source: event.utm_source,
    utm_medium: event.utm_medium,
    utm_campaign: event.utm_campaign,
    utm_content: event.utm_content,
    utm_term: event.utm_term,
    gclid: event.gclid,
    fbp: event.fbp,
    fbc: event.fbc,
    user_agent: event.user_agent,
    ip: event.ip,
    city: event.city,
    region: event.region,
    country: event.country,
    event_source_url: event.event_source_url,
    created_at: event.timestamp,
    updated_at: event.timestamp,
  }, { ignoreConflict: true });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return jsonResponse({ error: 'DB connection missing' }, 500);

  try {
    const payload = await request.json();
    const batch = parsePayload(payload);
    const contextInfo = {
      userAgent: request.headers.get('user-agent') || 'unknown',
      ip: request.headers.get('cf-connecting-ip') || '0.0.0.0',
      country: request.cf?.country || 'unknown',
      city: request.cf?.city || 'unknown',
      region: request.cf?.region || 'unknown',
    };

    const accepted = [];
    const dropped = [];
    const antiSpamState = createAntiSpamState();

    for (const item of batch) {
      const event = normalizeEvent(item, request, contextInfo);
      if (!event) continue;

      const dropReason = await shouldDropEvent(db, event, antiSpamState);
      if (dropReason) {
        dropped.push({ event_id: event.event_id, event_name: event.event_name, reason: dropReason });
        continue;
      }

      const row = {
        id: event.id,
        event_id: event.event_id,
        event_name: event.event_name,
        event_type: event.event_name,
        visitor_id: event.visitor_id,
        session_id: event.session_id,
        click_id: event.click_id,
        product_id: event.product_id,
        page_type: event.page_type,
        event_source_url: event.event_source_url,
        referrer: event.referrer,
        utm_source: event.utm_source,
        utm_medium: event.utm_medium,
        utm_campaign: event.utm_campaign,
        utm_content: event.utm_content,
        utm_term: event.utm_term,
        gclid: event.gclid,
        ga_client_id: event.ga_client_id,
        fbp: event.fbp,
        fbc: event.fbc,
        user_agent: event.user_agent,
        ip: event.ip,
        city: event.city,
        region: event.region,
        country: event.country,
        value: event.value,
        currency: event.currency,
        content_ids: JSON.stringify(event.content_ids || []),
        content_type: event.content_type,
        data: JSON.stringify(event.data || {}),
        created_at: event.timestamp,
      };

      await insertByKnownColumns(db, 'events', row, { ignoreConflict: false });
      await upsertClickFromEvent(db, event);
      accepted.push(event);

      if (['outbound_click', 'begin_checkout'].includes(event.event_name)) {
        const actorKey = event.visitor_id || event.ip || null;
        if (actorKey) {
          antiSpamState.acceptedClicksByActorInBatch.set(actorKey, (antiSpamState.acceptedClicksByActorInBatch.get(actorKey) || 0) + 1);
        }
      }

      const ipKey = event.ip || '__none__';
      antiSpamState.acceptedByIpInBatch.set(ipKey, (antiSpamState.acceptedByIpInBatch.get(ipKey) || 0) + 1);
    }

    const queueStats = await enqueueTrackForwardEvents(env, accepted);

    return jsonResponse({
      success: true,
      accepted: accepted.length,
      dropped: dropped.length,
      dropped_details: dropped,
      forward_mode: 'async_queue',
      forward_queued: Number(queueStats?.queued || 0),
      forward_skipped: Number(queueStats?.skipped || 0),
      meta_sent: 0,
      ga4_sent: 0,
    });
  } catch (error) {
    console.error('[track] error:', error);
    return jsonResponse({ error: error.message || 'Unknown tracking failure' }, 500);
  }
}
