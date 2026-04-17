
function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

const TABLE_COLUMNS_CACHE = new Map();

function firstTruthy(...values) {
  for (const v of values) if (v !== undefined && v !== null && String(v).trim() !== '') return v;
  return null;
}

function asMoney(v) {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? Number(n.toFixed(2)) : null;
}

function normalizeStatus(raw) {
  const value = String(raw || '').trim().toLowerCase();
  if (!value) return 'pending';
  if (['approved', 'paid', 'confirmed'].includes(value)) return 'paid';
  if (['declined', 'cancelled', 'rejected', 'void'].includes(value)) return 'cancelled';
  return value;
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
  }

  return out.filter((item) => item.length >= 6);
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

async function findClickByRefs(db, refs = []) {
  for (const ref of refs) {
    const click = await db.prepare(`
      SELECT id, click_id, product_id, coupon_id
      FROM clicks_tracking
      WHERE awin_click_ref = ? OR external_click_ref = ? OR click_id = ? OR id = ? OR shopee_subid = ?
      ORDER BY created_at DESC
      LIMIT 1
    `).bind(ref, ref, ref, ref, ref).first();
    if (click) return { click, matchedRef: ref };
  }
  return { click: null, matchedRef: null };
}

async function handleNotification(context, payload) {
  const { env } = context;
  const db = env.DB;
  if (!db) return jsonResponse({ error: 'DB missing' }, 500);

  const tId = String(firstTruthy(payload?.id, payload?.transactionId, payload?.transactionID) || '').trim();
  const refs = extractClickRefCandidates(
    payload?.clickRef,
    payload?.clickref,
    payload?.orderRef,
    payload?.orderReference,
    payload?.customId,
  );
  const cRef = refs[0] || null;

  if (!tId) return jsonResponse({ success: true, reason: 'No tId' });

  const matched = await findClickByRefs(db, refs);
  const click = matched.click;
  const now = new Date().toISOString();
  const amount = asMoney(firstTruthy(payload?.saleAmount?.amount, payload?.saleAmount, payload?.amount));
  const commission = asMoney(firstTruthy(payload?.commissionAmount?.amount, payload?.commissionAmount, payload?.commission));
  const status = String(firstTruthy(payload?.status, payload?.commissionStatus, 'pending')).trim();
  const txDate = payload?.transactionDate || payload?.date || now;

  if (click) {
    await db.prepare(`
      UPDATE clicks_tracking
      SET converted = 1, converted_at = ?, awin_transaction_id = ?, awin_amount = ?, awin_commission = ?, awin_status = ?, updated_at = ?
      WHERE id = ? OR click_id = ?
    `).bind(txDate, tId, amount, commission, status, now, click.id, click.click_id || click.id).run();
  }

  await db.prepare(`
    INSERT INTO awin_transactions (awin_transaction_id, awin_order_reference, awin_click_ref, awin_advertiser_id, awin_advertiser_name, awin_publisher_id, awin_amount, awin_commission, awin_currency, awin_status, awin_transaction_date, awin_validation_date, awin_amendment_date, matched_click_id, matched_product_id, matched_coupon_id, raw_payload, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(awin_transaction_id) DO UPDATE SET awin_status=excluded.awin_status, awin_amount=excluded.awin_amount, awin_commission=excluded.awin_commission, updated_at=CURRENT_TIMESTAMP
  `).bind(
    tId,
    String(firstTruthy(payload?.orderRef, payload?.orderReference) || '').trim() || null,
    cRef || null,
    Number(firstTruthy(payload?.advertiser?.id, payload?.advertiserId) || 0) || null,
    String(firstTruthy(payload?.advertiser?.name, payload?.advertiserName) || '').trim() || null,
    Number(env.AWIN_PUBLISHER_ID || 0) || null,
    amount,
    commission,
    String(firstTruthy(payload?.saleAmount?.currency, payload?.currency, 'BRL')).trim(),
    status,
    payload?.transactionDate || payload?.date || null,
    payload?.validationDate || null,
    payload?.amendedDate || payload?.updatedAt || null,
    click?.click_id || click?.id || null,
    click?.product_id || null,
    click?.coupon_id || null,
    JSON.stringify(payload),
  ).run();

  await upsertConversionRow(db, {
    id: crypto.randomUUID(),
    order_id: tId,
    platform_order_id: `awin:${tId}`,
    click_id: click?.click_id || click?.id || null,
    product_id: click?.product_id || click?.coupon_id || null,
    platform: 'awin',
    amount,
    revenue: amount,
    commission,
    status: normalizeStatus(status),
    external_id: matched.matchedRef || cRef || null,
    created_at: now,
    updated_at: now,
  });

  return jsonResponse({ success: true });
}

export async function onRequestPost(context) {
    try { const p = await context.request.json().catch(() => ({})); return await handleNotification(context, p); }
    catch (e) { return jsonResponse({ error: e.message }, 500); }
}

export async function onRequestGet(context) {
    try { const url = new URL(context.request.url); const p = Object.fromEntries(url.searchParams.entries()); return await handleNotification(context, p); }
    catch (e) { return jsonResponse({ error: e.message }, 500); }
}
