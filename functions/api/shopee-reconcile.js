import { enqueueTrackForwardEvents, processTrackForwardQueue } from './_track-forward-queue.js';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function verifyCronSecret(request, env) {
  const required = String(env.CRON_SECRET || '').trim();
  if (!required) return true;
  const providedCron = String(request.headers.get('x-cron-secret') || '').trim();
  const providedInternal = String(request.headers.get('x-internal-token') || '').trim();
  return providedCron === required || providedInternal === required;
}

const TABLE_COLUMNS_CACHE = new Map();

function statusToText(value) {
  return String(value || '').trim().toLowerCase();
}

function isEligiblePurchase(conversion) {
  const orderStatus = statusToText(conversion.orderStatus);
  const checkoutStatus = statusToText(conversion.checkoutStatus);
  const positive = ['completed', 'delivered', 'paid', 'finished', 'confirmed', 'success'];
  return positive.some((word) => orderStatus.includes(word) || checkoutStatus.includes(word));
}

function normalizeConversionStatus(conversion) {
  const orderStatus = statusToText(conversion.orderStatus);
  if (['cancelled', 'rejected', 'void'].some((token) => orderStatus.includes(token))) return 'cancelled';
  if (isEligiblePurchase(conversion)) return 'paid';
  return 'pending';
}

function isOurConversion(conversion) {
  const sub1 = String(conversion.subId1 || '');
  const sub2 = String(conversion.subId2 || '');
  const looksLikeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sub1);
  return (
    sub1.startsWith('RB') ||
    sub1.startsWith('clk_') ||
    looksLikeUuid ||
    sub1 === 'redebrasil' ||
    sub2 === 'redebrasil' ||
    sub1.startsWith('site-') ||
    sub1.startsWith('whatsapp') ||
    sub1.startsWith('telegram')
  );
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function tryDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function extractClickRefCandidates(...values) {
  const out = [];
  const seen = new Set();

  const push = (raw) => {
    const value = String(raw || '').trim();
    if (!value) return;
    const normalized = value.slice(0, 160);
    if (seen.has(normalized)) return;
    seen.add(normalized);
    out.push(normalized);
  };

  for (const raw of values) {
    const value = String(raw || '').trim();
    if (!value) continue;
    push(value);

    const decoded = tryDecode(value);
    if (decoded !== value) push(decoded);

    const source = decoded || value;
    for (const token of source.split(/[|,;\s]+/)) {
      push(token);
      if (token.includes('-')) {
        token.split('-').forEach((part) => push(part));
      }
    }

    const queryPairs = source.match(/(?:subid|subid1|subid2|sub_id1|sub_id2|click_id|clickref|uls_trackid)=([^&\s]+)/gi) || [];
    for (const pair of queryPairs) {
      const [, found] = String(pair).split('=');
      push(found);
    }

    try {
      const parsed = new URL(source);
      push(parsed.searchParams.get('subid'));
      push(parsed.searchParams.get('subid1'));
      push(parsed.searchParams.get('subid2'));
      push(parsed.searchParams.get('uls_trackid'));
      push(parsed.searchParams.get('sub_id1'));
      push(parsed.searchParams.get('sub_id2'));
      push(parsed.searchParams.get('click_id'));
      push(parsed.searchParams.get('clickref'));
    } catch {
      // ignore non-url values
    }
  }

  return out.filter((item) => item.length >= 6);
}

async function shopeeSignature(appId, secret, body, timestamp) {
  const msgUint8 = new TextEncoder().encode(appId + timestamp + body + secret);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  return Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function getTableColumns(db, table) {
  if (TABLE_COLUMNS_CACHE.has(table)) return TABLE_COLUMNS_CACHE.get(table);
  const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
  const columns = new Set((results || []).map((row) => row.name));
  TABLE_COLUMNS_CACHE.set(table, columns);
  return columns;
}

async function upsertByKnownColumns(db, table, row, uniqueKey) {
  const columns = await getTableColumns(db, table);
  const keys = Object.keys(row).filter((key) => columns.has(key));
  if (!keys.length) return;

  const placeholders = keys.map(() => '?').join(', ');
  const updateKeys = keys.filter((key) => key !== uniqueKey && key !== 'id');
  const updateSql = updateKeys.map((key) => `${key}=excluded.${key}`).join(', ');
  const sql = updateKeys.length
    ? `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders}) ON CONFLICT(${uniqueKey}) DO UPDATE SET ${updateSql}`
    : `INSERT OR IGNORE INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`;

  await db.prepare(sql).bind(...keys.map((key) => row[key] ?? null)).run();
}

async function upsertConversionRow(db, row) {
  try {
    await upsertByKnownColumns(db, 'conversions', row, 'platform_order_id');
    return;
  } catch (error) {
    const message = String(error?.message || error || '');
    if (!message.toLowerCase().includes('conflict')) throw error;
  }

  await upsertByKnownColumns(db, 'conversions', row, 'order_id');
}

async function fetchConversionPages(appId, secret, options = {}) {
  const now = Math.floor(Date.now() / 1000);
  const lookbackHours = clampNumber(options.lookbackHours, 1, 720, 168);
  const maxPages = clampNumber(options.maxPages, 1, 50, 10);
  const limit = clampNumber(options.pageLimit, 10, 500, 100);
  const startTime = now - lookbackHours * 60 * 60;
  let cursor = null;
  let page = 0;
  const all = [];

  while (page < maxPages) {
    const query = `
      query($startTime: Int!, $endTime: Int!, $limit: Int, $cursor: String) {
        conversionReport(startTime: $startTime, endTime: $endTime, limit: $limit, cursor: $cursor) {
          nodes { orderId, checkoutStatus, orderStatus, actualAmount, commissionAmount, subId1, subId2, checkoutTime, items { productName, qty } }
          pageInfo { nextCursor }
        }
      }
    `;
    const variables = { startTime, endTime: now, limit, cursor };
    const body = JSON.stringify({ query, variables });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = await shopeeSignature(appId, secret, body, timestamp);

    const response = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`,
      },
      body,
    });

    const payload = await response.json().catch(() => ({}));
    const nodes = payload?.data?.conversionReport?.nodes || [];
    const nextCursor = payload?.data?.conversionReport?.pageInfo?.nextCursor || null;

    all.push(...nodes);
    page += 1;
    cursor = nextCursor;
    if (!cursor || nodes.length === 0) break;
  }
  return all;
}

async function findClickByCandidates(db, candidates = []) {
  for (const subId of candidates) {
    if (!subId) continue;
    const click = await db.prepare(`
      SELECT *
      FROM clicks_tracking
      WHERE shopee_subid = ? OR click_id = ? OR id = ? OR external_click_ref = ? OR awin_click_ref = ?
      ORDER BY created_at DESC
      LIMIT 1
    `).bind(subId, subId, subId, subId, subId).first();

    if (click) return { click, matchedSubid: subId };
  }
  return { click: null, matchedSubid: null };
}

async function sendMetaPurchase({ env, db, conversion, clickData }) {
  const settings = await db.prepare('SELECT meta_pixel_id, meta_access_token, meta_test_event_code FROM settings WHERE id = ?').bind('global').first();
  const metaPixelId = settings?.meta_pixel_id || env.META_PIXEL_ID;
  const metaAccessToken = settings?.meta_access_token || env.META_ACCESS_TOKEN;

  if (!metaPixelId || !metaAccessToken) return { ok: false, reason: 'missing_credentials' };

  const eventId = `shopee_${conversion.orderId}`;
  const value = Number(conversion.actualAmount || 0);

  const userData = {
    external_id: clickData?.visitor_id || undefined,
    fbp: clickData?.fbp || undefined,
    fbc: clickData?.fbc || undefined,
    client_ip_address: clickData?.ip_address || clickData?.ip || '0.0.0.0',
    client_user_agent: clickData?.user_agent || 'Shopee-Reconcile',
  };

  const metaBody = {
    data: [
      {
        event_name: 'Purchase',
        event_time: conversion.checkoutTime || Math.floor(Date.now() / 1000),
        event_id: eventId,
        action_source: 'website',
        user_data: userData,
        custom_data: {
          value,
          currency: 'BRL',
          content_type: 'product',
          content_ids: clickData?.product_id ? [clickData.product_id] : [],
          order_id: conversion.orderId,
          click_id: clickData?.click_id || clickData?.id || conversion.subId1 || undefined,
        },
      },
    ],
  };

  const testCode = settings?.meta_test_event_code || env.META_TEST_EVENT_CODE;
  if (testCode) metaBody.test_event_code = testCode;

  const response = await fetch(`https://graph.facebook.com/v20.0/${metaPixelId}/events?access_token=${metaAccessToken}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(metaBody),
  });

  const result = await response.json().catch(() => ({}));
  return { ok: response.ok && !result?.error, result };
}

async function resolveShopeeCredentials(env, db) {
  let appId = String(env.VITE_SHOPEE_APP_ID || '').trim();
  let secret = String(env.SHOPEE_SECRET || '').trim();

  if ((!appId || !secret) && db) {
    const settings = await db.prepare("SELECT shopee_app_id, shopee_secret FROM settings WHERE id = 'global'").first();
    if (settings) {
      if (!appId) appId = String(settings?.shopee_app_id || '').trim();
      if (!secret) secret = String(settings?.shopee_secret || '').trim();
    }
  }

  return { appId, secret };
}

export async function onRequestPost(context) {
  const { env, request } = context;
  const db = env.DB;
  const { appId, secret } = await resolveShopeeCredentials(env, db);

  if (!db || !appId || !secret) return jsonResponse({ error: 'Config missing' }, 400);
  if (!verifyCronSecret(request, env)) return jsonResponse({ error: 'Unauthorized' }, 401);

  try {
    const url = new URL(request.url);
    const lookbackHours = clampNumber(url.searchParams.get('lookback_hours') || env.SHOPEE_CONVERSION_LOOKBACK_HOURS, 1, 720, 168);
    const maxPages = clampNumber(url.searchParams.get('max_pages') || env.SHOPEE_CONVERSION_MAX_PAGES, 1, 50, 10);
    const pageLimit = clampNumber(url.searchParams.get('page_limit') || env.SHOPEE_CONVERSION_PAGE_LIMIT, 10, 500, 100);

    const conversions = await fetchConversionPages(appId, secret, { lookbackHours, maxPages, pageLimit });
    if (!conversions.length) return jsonResponse({ success: true, total: 0 });

    let processed = 0;
    let matched = 0;
    let sent = 0;
    let queuedPurchaseEvents = 0;

    for (const conversion of conversions) {
      const existing = await db.prepare('SELECT purchase_sent FROM shopee_conversions WHERE order_id = ?').bind(conversion.orderId).first();
      const alreadySent = !!existing?.purchase_sent;

      const matchCandidates = extractClickRefCandidates(conversion.subId1, conversion.subId2);
      const match = await findClickByCandidates(db, matchCandidates);
      const clickData = match.click;
      if (clickData) matched += 1;

      await db.prepare(`
        INSERT INTO shopee_conversions (id, order_id, checkout_status, order_status, actual_amount, commission_amount, sub_id1, sub_id2, checkout_time, product_name, purchase_sent, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(order_id) DO UPDATE SET
          checkout_status=excluded.checkout_status,
          order_status=excluded.order_status,
          actual_amount=excluded.actual_amount,
          commission_amount=excluded.commission_amount,
          sub_id1=excluded.sub_id1,
          sub_id2=excluded.sub_id2,
          checkout_time=excluded.checkout_time,
          product_name=excluded.product_name,
          updated_at=CURRENT_TIMESTAMP
      `).bind(
        `shopee_${conversion.orderId}`,
        conversion.orderId,
        conversion.checkoutStatus,
        conversion.orderStatus,
        Number(conversion.actualAmount || 0),
        Number(conversion.commissionAmount || 0),
        conversion.subId1,
        conversion.subId2,
        conversion.checkoutTime,
        conversion.items?.[0]?.productName || '',
        alreadySent ? 1 : 0,
      ).run();

      processed += 1;

      if (!isOurConversion(conversion) && !clickData) continue;

      const status = normalizeConversionStatus(conversion);
      const clickId = clickData?.click_id || clickData?.id || match.matchedSubid || conversion.subId1 || null;
      const now = new Date().toISOString();

      await upsertConversionRow(db, {
        id: crypto.randomUUID(),
        order_id: conversion.orderId,
        platform_order_id: `shopee:${conversion.orderId}`,
        click_id: clickId,
        product_id: clickData?.product_id || null,
        platform: 'shopee',
        amount: Number(conversion.actualAmount || 0),
        revenue: Number(conversion.actualAmount || 0),
        commission: Number(conversion.commissionAmount || 0),
        status,
        external_id: match.matchedSubid || conversion.subId1 || conversion.subId2 || null,
        created_at: now,
        updated_at: now,
      });

      if (alreadySent || !isEligiblePurchase(conversion)) continue;

      const purchaseEvent = {
        event_id: `shopee_purchase_${String(conversion.orderId)}`,
        event_name: 'purchase',
        event_type: 'purchase',
        timestamp: new Date((Number(conversion.checkoutTime || 0) || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
        visitor_id: clickData?.visitor_id || null,
        session_id: clickData?.session_id || null,
        click_id: clickId,
        product_id: clickData?.product_id || null,
        page_type: 'redirect',
        event_source_url: clickData?.event_source_url || clickData?.destination_url || null,
        referrer: null,
        user_agent: clickData?.user_agent || 'Shopee-Reconcile',
        utm_source: clickData?.utm_source || null,
        utm_medium: clickData?.utm_medium || null,
        utm_campaign: clickData?.utm_campaign || null,
        utm_content: clickData?.utm_content || null,
        utm_term: clickData?.utm_term || null,
        gclid: clickData?.gclid || null,
        ga_client_id: clickData?.ga_client_id || clickData?.visitor_id || null,
        fbp: clickData?.fbp || null,
        fbc: clickData?.fbc || null,
        value: Number(conversion.actualAmount || 0),
        currency: 'BRL',
        content_ids: clickData?.product_id ? [clickData.product_id] : [],
        content_type: 'product',
        data: {
          platform: 'shopee',
          order_id: conversion.orderId,
          checkout_status: conversion.checkoutStatus,
          order_status: conversion.orderStatus,
          commission_amount: Number(conversion.commissionAmount || 0),
          sub_id1: conversion.subId1 || null,
          sub_id2: conversion.subId2 || null,
          external_id: match.matchedSubid || conversion.subId1 || conversion.subId2 || null,
        },
      };

      const queueResult = await enqueueTrackForwardEvents(env, [purchaseEvent]);
      if (Number(queueResult?.queued || 0) > 0 || Number(queueResult?.skipped || 0) > 0) {
        await db.prepare('UPDATE shopee_conversions SET purchase_sent = 1 WHERE order_id = ?').bind(conversion.orderId).run();
        queuedPurchaseEvents += Number(queueResult?.queued || 0);
        sent += 1;
      }
    }

    const forwardFlush = await processTrackForwardQueue(env, { limit: 80 }).catch(() => null);

    return jsonResponse({
      success: true,
      fetched: conversions.length,
      processed,
      matched,
      purchases_sent: sent,
      purchases_queued: queuedPurchaseEvents,
      forward_flush: forwardFlush,
      lookback_hours: lookbackHours,
      max_pages: maxPages,
    });
  } catch (error) {
    console.error('[shopee-reconcile] failure:', error);
    return jsonResponse({ error: error.message || 'Shopee reconcile failed' }, 500);
  }
}
