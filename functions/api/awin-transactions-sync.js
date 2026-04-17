
function verifyCronSecret(request, env) {
  const required = String(env.CRON_SECRET || '').trim();
  if (!required) return true;
  const providedCron = String(request.headers.get('x-cron-secret') || '').trim();
  const providedInternal = String(request.headers.get('x-internal-token') || '').trim();
  return providedCron === required || providedInternal === required;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function asMoney(value) {
  const n = Number(String(value ?? '').replace(',', '.'));
  return Number.isFinite(n) ? Number(n.toFixed(2)) : null;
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
    }

    const queryPairs = source.match(/(?:subid|sub_id1|click_id|clickref)=([^&\s]+)/gi) || [];
    for (const pair of queryPairs) {
      const [, found] = String(pair).split('=');
      push(found);
    }

    try {
      const parsed = new URL(source);
      push(parsed.searchParams.get('subid'));
      push(parsed.searchParams.get('click_id'));
      push(parsed.searchParams.get('clickref'));
    } catch {
      // ignore non-url values
    }
  }

  return out.filter((item) => item.length >= 6);
}

function firstTruthy(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && String(value).trim() !== '') return value;
  }
  return null;
}

function normalizeStatus(raw) {
  const value = String(raw || '').trim().toLowerCase();
  if (!value) return 'pending';
  if (['approved', 'paid', 'confirmed'].includes(value)) return 'paid';
  if (['declined', 'cancelled', 'rejected', 'void'].includes(value)) return 'cancelled';
  return value;
}

function toIso(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const TABLE_COLUMNS_CACHE = new Map();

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

async function fetchAwinTransactions({ env, startDate, endDate }) {
  const awinToken = String(env.AWIN_API_TOKEN || '').trim();
  const publisherId = String(env.AWIN_PUBLISHER_ID || '').trim();
  if (!awinToken || !publisherId) {
    throw new Error('Configure AWIN_API_TOKEN e AWIN_PUBLISHER_ID.');
  }

  const params = new URLSearchParams({
    startDate,
    endDate,
    timezone: 'UTC',
    dateType: 'transaction',
    showBasketProducts: 'true',
  });
  const advertiserId = String(env.AWIN_TRANSACTION_ADVERTISER_ID || env.AWIN_TRANSACTION_ADVERTISER_IDS || '').trim();
  if (advertiserId) params.set('advertiserId', advertiserId);

  const response = await fetch(`https://api.awin.com/publishers/${publisherId}/transactions/?${params.toString()}`, {
    headers: { Authorization: `Bearer ${awinToken}` },
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Falha AWIN (${response.status}): ${text.slice(0, 100)}`);
  }

  const payload = await response.json().catch(() => []);
  return Array.isArray(payload) ? payload : (payload.transactions || payload.data || []);
}

function mapTransaction(raw, publisherId) {
  const transactionId = String(firstTruthy(raw?.id, raw?.transactionId, raw?.transactionID) || '').trim();
  if (!transactionId) return null;

  const clickCandidates = extractClickRefCandidates(
    raw?.clickRef,
    raw?.clickref,
    raw?.orderRef,
    raw?.orderReference,
    raw?.customId,
    raw?.customParameters?.clickRef,
    raw?.customParameters?.clickref,
    raw?.customParameters?.subid,
    raw?.customParameters?.subId,
    raw?.customParameters?.subId1,
  );
  const clickRef = clickCandidates[0] || '';
  const advertiser = raw?.advertiser || {};

  return {
    awin_transaction_id: transactionId,
    awin_order_reference: String(firstTruthy(raw?.orderRef, raw?.orderReference, raw?.customId) || '').trim() || null,
    awin_click_ref: clickRef || null,
    awin_advertiser_id: Number(firstTruthy(advertiser?.id, raw?.advertiserId) || 0) || null,
    awin_advertiser_name: String(firstTruthy(advertiser?.name, raw?.advertiserName) || '').trim() || null,
    awin_publisher_id: Number(publisherId) || null,
    awin_amount: asMoney(firstTruthy(raw?.saleAmount?.amount, raw?.basketAmount)),
    awin_commission: asMoney(firstTruthy(raw?.commissionAmount?.amount, raw?.publisherCommission)),
    awin_currency: String(firstTruthy(raw?.saleAmount?.currency, 'BRL')).trim(),
    awin_status: String(firstTruthy(raw?.status, 'pending')).trim(),
    awin_transaction_date: toIso(firstTruthy(raw?.transactionDate, raw?.createdOn)),
    awin_validation_date: toIso(raw?.validationDate),
    awin_amendment_date: toIso(raw?.amendedDate),
    raw_payload: JSON.stringify(raw),
    click_ref_candidates: clickCandidates,
  };
}

async function findClickByRefs(db, refs = []) {
  for (const ref of refs) {
    if (!ref) continue;
    const click = await db.prepare(`
      SELECT id, click_id, product_id, coupon_id, external_click_ref, awin_click_ref
      FROM clicks_tracking
      WHERE awin_click_ref = ? OR external_click_ref = ? OR click_id = ? OR id = ? OR shopee_subid = ?
      ORDER BY created_at DESC
      LIMIT 1
    `).bind(ref, ref, ref, ref, ref).first();

    if (click) return { click, matchedRef: ref };
  }
  return { click: null, matchedRef: null };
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

async function reconcileTransaction(db, transaction) {
  const refs = extractClickRefCandidates(transaction.awin_click_ref, ...(transaction.click_ref_candidates || []));
  if (!refs.length) return { clickId: null, productId: null, couponId: null, matchedRef: null };

  const matched = await findClickByRefs(db, refs);
  const click = matched.click;
  if (!click) return { clickId: null, productId: null, couponId: null, matchedRef: null };

  const now = new Date().toISOString();
  await db.prepare(`
    UPDATE clicks_tracking 
    SET converted = 1, converted_at = ?, awin_transaction_id = ?, awin_amount = ?, awin_commission = ?, awin_status = ?, updated_at = ?
    WHERE id = ? OR click_id = ?
  `).bind(
    transaction.awin_transaction_date || now,
    transaction.awin_transaction_id,
    transaction.awin_amount,
    transaction.awin_commission,
    transaction.awin_status,
    now,
    click.id,
    click.click_id || click.id,
  ).run();

  await upsertConversionRow(db, {
    id: crypto.randomUUID(),
    order_id: transaction.awin_transaction_id,
    platform_order_id: `awin:${transaction.awin_transaction_id}`,
    click_id: click.click_id || click.id,
    product_id: click.product_id || click.coupon_id,
    platform: 'awin',
    amount: transaction.awin_amount,
    revenue: transaction.awin_amount,
    commission: transaction.awin_commission,
    status: normalizeStatus(transaction.awin_status),
    external_id: matched.matchedRef || transaction.awin_click_ref,
    created_at: now,
    updated_at: now,
  });

  return {
    clickId: click.click_id || click.id,
    productId: click.product_id,
    couponId: click.coupon_id,
    matchedRef: matched.matchedRef || null,
  };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return jsonResponse({ error: 'DB connection missing' }, 500);
  if (!verifyCronSecret(request, env)) return jsonResponse({ error: 'Unauthorized' }, 401);

  const publisherId = env.AWIN_PUBLISHER_ID;
  const lookbackHours = clampNumber(env.AWIN_TRANSACTION_LOOKBACK_HOURS, 1, 720, 168);
  const now = new Date();
  const endDate = now.toISOString();
  const startDate = new Date(now.getTime() - lookbackHours * 60 * 60 * 1000).toISOString();

  try {
    const transactions = await fetchAwinTransactions({ env, startDate, endDate });
    let matched = 0;
    let inserted = 0;

    for (const raw of transactions) {
      const mapped = mapTransaction(raw, publisherId);
      if (!mapped) continue;

      const match = await reconcileTransaction(db, mapped);
      if (match.clickId) matched += 1;

      await db.prepare(`
        INSERT INTO awin_transactions (awin_transaction_id, awin_order_reference, awin_click_ref, awin_advertiser_id, awin_advertiser_name, awin_publisher_id, awin_amount, awin_commission, awin_currency, awin_status, awin_transaction_date, awin_validation_date, awin_amendment_date, matched_click_id, matched_product_id, matched_coupon_id, raw_payload, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(awin_transaction_id) DO UPDATE SET awin_status = excluded.awin_status, awin_amount = excluded.awin_amount, awin_commission = excluded.awin_commission, awin_amendment_date = excluded.awin_amendment_date, matched_click_id = excluded.matched_click_id, updated_at = CURRENT_TIMESTAMP
      `).bind(mapped.awin_transaction_id, mapped.awin_order_reference, mapped.awin_click_ref, mapped.awin_advertiser_id, mapped.awin_advertiser_name, mapped.awin_publisher_id, mapped.awin_amount, mapped.awin_commission, mapped.awin_currency, mapped.awin_status, mapped.awin_transaction_date, mapped.awin_validation_date, mapped.awin_amendment_date, match.clickId, match.productId, match.couponId, mapped.raw_payload).run();
      
      inserted += 1;
    }

    return jsonResponse({ success: true, fetched: transactions.length, upserted: inserted, matched_clicks: matched });
  } catch (error) {
    console.error('AWIN sync fail:', error);
    return jsonResponse({ error: error.message }, 500);
  }
}
