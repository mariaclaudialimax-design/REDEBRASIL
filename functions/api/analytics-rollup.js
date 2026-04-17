
function dayKey(dateInput) {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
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
  const updateKeys = keys.filter((key) => key !== uniqueKey);
  const updateSql = updateKeys.map((key) => `${key}=excluded.${key}`).join(', ');
  const sql = updateKeys.length
    ? `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders}) ON CONFLICT(${uniqueKey}) DO UPDATE SET ${updateSql}`
    : `INSERT OR IGNORE INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`;

  await db.prepare(sql).bind(...keys.map((key) => row[key] ?? null)).run();
}

function isConversionEligible(conversion) {
  const status = `${String(conversion.checkout_status || '').toLowerCase()} ${String(conversion.order_status || '').toLowerCase()}`;
  const positiveWords = ['completed', 'delivered', 'paid', 'finished', 'confirmed', 'success'];
  return positiveWords.some((word) => status.includes(word)) || !!conversion.purchase_sent;
}

function isPaidConversionStatus(status) {
  const value = String(status || '').toLowerCase();
  if (!value) return false;
  if (['cancelled', 'rejected', 'void', 'pending'].includes(value)) return false;
  return true;
}

function isShopeePlatform(platform) {
  return String(platform || '').trim().toLowerCase() === 'shopee';
}

async function fetchAllByRange({ db, table, columns, startIso, endIso, orderColumn = 'created_at' }) {
  const sql = `SELECT ${columns} FROM ${table} WHERE ${orderColumn} >= ? AND ${orderColumn} <= ? ORDER BY ${orderColumn} ASC LIMIT 30000`;
  try {
      const { results } = await db.prepare(sql).bind(startIso, endIso).all();
      return results || [];
  } catch (e) {
      console.error('Fetch error:', e);
      return [];
  }
}

function getWindow(days) {
  const safeDays = Math.min(Math.max(Number(days) || 3, 1), 120);
  const end = new Date();
  end.setUTCHours(23, 59, 59, 999);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (safeDays - 1));
  start.setUTCHours(0, 0, 0, 0);
  return { startIso: start.toISOString(), endIso: end.toISOString(), safeDays };
}

function emptyDayMap(startIso, endIso) {
  const map = new Map();
  const current = new Date(startIso);
  const end = new Date(endIso);
  while (current <= end) {
    const key = current.toISOString().slice(0, 10);
    map.set(key, {
      day: key,
      page_views: 0,
      view_content: 0,
      cta_clicks: 0,
      leads: 0,
      redirect_clicks: 0,
      purchases: 0,
      revenue: 0,
      commission: 0,
      updated_at: new Date().toISOString(),
    });
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return map;
}

function verifyInternalToken(request, env) {
  const requiredToken = env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '';
  if (!requiredToken) return true;
  const provided = request.headers.get('x-internal-token') || '';
  return provided && provided === requiredToken;
}

async function runRollup(context) {
  const { env, request } = context;
  const db = env.DB;
  const url = new URL(request.url);
  const { startIso, endIso, safeDays } = getWindow(url.searchParams.get('days'));

  const dayMap = emptyDayMap(startIso, endIso);

  const [events, redirects, conversions, shopeeConversions] = await Promise.all([
    fetchAllByRange({ db, table: 'events', columns: 'event_type,value,created_at', startIso, endIso }).catch(() => []),
    fetchAllByRange({ db, table: 'clicks_tracking', columns: 'created_at', startIso, endIso }).catch(() => []),
    fetchAllByRange({ db, table: 'conversions', columns: 'order_id,platform,status,amount,revenue,commission,created_at', startIso, endIso }).catch(() => []),
    fetchAllByRange({ db, table: 'shopee_conversions', columns: 'order_id,actual_amount,commission_amount,checkout_status,order_status,purchase_sent,created_at,checkout_time', startIso, endIso }).catch(() => []),
  ]);

  const importedShopeeOrderIds = new Set(
    (conversions || [])
      .filter((row) => isShopeePlatform(row.platform) && row.order_id)
      .map((row) => String(row.order_id)),
  );

  for (const event of events) {
    const key = dayKey(event.created_at);
    if (!key || !dayMap.has(key)) continue;
    const row = dayMap.get(key);
    const type = String(event.event_type || '').toLowerCase().trim();
    if (type === 'page_view') row.page_views += 1;
    if (type === 'view' || type === 'view_product') row.view_content += 1;
    if (type === 'click' || type === 'outbound_click') row.cta_clicks += 1;
    if (type === 'lead') row.leads += 1;
  }

  for (const click of redirects) {
    const key = dayKey(click.created_at);
    if (!key || !dayMap.has(key)) continue;
    dayMap.get(key).redirect_clicks += 1;
  }

  let paidConversionsCount = 0;
  let fallbackShopeeCount = 0;

  for (const conversion of conversions) {
    if (!isPaidConversionStatus(conversion.status)) continue;
    const key = dayKey(conversion.created_at);
    if (!key || !dayMap.has(key)) continue;
    const row = dayMap.get(key);
    row.purchases += 1;
    row.revenue += Number(conversion.amount || conversion.revenue || 0);
    row.commission += Number(conversion.commission || 0);
    paidConversionsCount += 1;
  }

  for (const conversion of shopeeConversions) {
    if (conversion.order_id && importedShopeeOrderIds.has(String(conversion.order_id))) continue;
    if (!isConversionEligible(conversion)) continue;
    const key = dayKey(conversion.created_at || (conversion.checkout_time ? conversion.checkout_time * 1000 : null));
    if (!key || !dayMap.has(key)) continue;
    const row = dayMap.get(key);
    row.purchases += 1;
    row.revenue += Number(conversion.actual_amount || 0);
    row.commission += Number(conversion.commission_amount || 0);
    fallbackShopeeCount += 1;
  }

  const payload = Array.from(dayMap.values()).map((row) => ({
    ...row,
    revenue: Number(row.revenue.toFixed(2)),
    commission: Number(row.commission.toFixed(2)),
  }));

  for (const row of payload) {
      const sql = `INSERT INTO analytics_daily (day, page_views, view_content, cta_clicks, leads, redirect_clicks, purchases, revenue, commission, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(day) DO UPDATE SET page_views=excluded.page_views, view_content=excluded.view_content, cta_clicks=excluded.cta_clicks, leads=excluded.leads, redirect_clicks=excluded.redirect_clicks, purchases=excluded.purchases, revenue=excluded.revenue, commission=excluded.commission, updated_at=excluded.updated_at`;
      await db.prepare(sql).bind(row.day, row.page_views, row.view_content, row.cta_clicks, row.leads, row.redirect_clicks, row.purchases, row.revenue, row.commission, row.updated_at).run();
  }

  await syncProductsStats(db);
  await refreshAttributionCaches(env, db);

  await db.prepare("UPDATE settings SET analytics_rollup_last_run = ? WHERE id = 'global'").bind(new Date().toISOString()).run();

  return {
    ok: true,
    days: safeDays,
    rows: payload.length,
    events: events.length,
    redirects: redirects.length,
    conversions: paidConversionsCount + fallbackShopeeCount,
  };
}

async function syncProductsStats(db) {
  const dayAgo = new Date(Date.now() - 24 * 3600000).toISOString();
  const twoHoursAgo = new Date(Date.now() - 2 * 3600000).toISOString();
  const oneHourAgo = new Date(Date.now() - 1 * 3600000).toISOString();

  // Aggregate stats from events
  const { results: rawStats } = await db.prepare(`
    SELECT 
      product_id,
      COUNT(CASE WHEN event_type IN ('view_product', 'view') THEN 1 END) as views,
      COUNT(CASE WHEN event_type IN ('outbound_click', 'click') THEN 1 END) as clicks,
      MAX(CASE WHEN event_type IN ('outbound_click', 'click') THEN created_at END) as last_click_at,
      MAX(CASE WHEN event_type IN ('view_product', 'view') THEN created_at END) as last_view_at
    FROM events
    WHERE product_id IS NOT NULL AND created_at > ?
    GROUP BY product_id
  `).bind(dayAgo).all();

  // Aggregate trend stats (clicks last 1h)
  const { results: trendStats } = await db.prepare(`
    SELECT product_id, COUNT(*) as clicks_1h
    FROM events
    WHERE event_type IN ('outbound_click', 'click') AND created_at > ?
    GROUP BY product_id
  `).bind(oneHourAgo).all();

  const trendMap = new Map((trendStats || []).map(t => [t.product_id, t.clicks_1h]));
  const { results: conversionStats } = await db.prepare(`
    SELECT
      product_id,
      COUNT(*) AS conversions,
      SUM(COALESCE(amount, revenue, 0)) AS revenue,
      SUM(COALESCE(commission, 0)) AS commission
    FROM conversions
    WHERE product_id IS NOT NULL
      AND created_at > ?
      AND LOWER(COALESCE(status, '')) NOT IN ('cancelled', 'rejected', 'void', 'pending')
    GROUP BY product_id
  `).bind(dayAgo).all().catch(() => ({ results: [] }));

  const conversionMap = new Map((conversionStats || []).map((row) => [row.product_id, row]));

  for (const row of (rawStats || [])) {
    const views = Number(row.views || 0);
    const clicks = Number(row.clicks || 0);
    const ctr = views > 0 ? clicks / views : 0;
    const conversions = Number(conversionMap.get(row.product_id)?.conversions || 0);
    const revenue = Number(conversionMap.get(row.product_id)?.revenue || 0);
    const commission = Number(conversionMap.get(row.product_id)?.commission || 0);
    
    // recency factor = 1 se clique nas ultimas 2h, senao 0
    const lastClick = row.last_click_at ? new Date(row.last_click_at) : new Date(0);
    const recencyFactor = lastClick.getTime() > new Date(twoHoursAgo).getTime() ? 1 : 0;
    const revenueWeight = Math.log10(1 + Math.max(0, revenue));

    // score = (clicks * 1) + (ctr * 5) + (conversions * 25) + (revenue_weight * 10) + (recency * 5)
    const score = (clicks * 1) + (ctr * 5) + (conversions * 25) + (revenueWeight * 10) + (recencyFactor * 5);

    // trend_score = (clicks_last_1h / media_clicks_24h)
    const clicks1h = trendMap.get(row.product_id) || 0;
    const avgClicks24h = clicks / 24;
    const trendScore = avgClicks24h > 0 ? clicks1h / avgClicks24h : (clicks1h > 0 ? 10 : 0);

    await upsertByKnownColumns(db, 'products_stats', {
      product_id: row.product_id,
      views,
      clicks,
      ctr,
      conversions,
      revenue,
      commission,
      score,
      trend_score: trendScore,
      last_click_at: row.last_click_at,
      last_view_at: row.last_view_at,
      updated_at: new Date().toISOString(),
    }, 'product_id');
  }
}

async function refreshAttributionCaches(env, db) {
  const kv = env.CACHE_KV || env.PRODUCT_CACHE || env.KV;
  if (!kv || typeof kv.put !== 'function') return;

  const since = new Date(Date.now() - 24 * 3600000).toISOString();
  const [topProductsRaw, topCampaignsRaw] = await Promise.all([
    db.prepare(`
      SELECT
        product_id,
        COUNT(*) AS conversions,
        SUM(COALESCE(amount, revenue, 0)) AS revenue,
        SUM(COALESCE(commission, 0)) AS commission
      FROM conversions
      WHERE created_at > ?
        AND product_id IS NOT NULL
        AND LOWER(COALESCE(status, '')) NOT IN ('cancelled', 'rejected', 'void', 'pending')
      GROUP BY product_id
      ORDER BY revenue DESC, conversions DESC
      LIMIT 20
    `).bind(since).all().catch(() => ({ results: [] })),
    db.prepare(`
      SELECT
        COALESCE(c.utm_campaign, 'sem_campanha') AS utm_campaign,
        COUNT(DISTINCT c.id) AS clicks,
        SUM(COALESCE(cv.amount, cv.revenue, 0)) AS revenue,
        SUM(COALESCE(cv.commission, 0)) AS commission
      FROM clicks_tracking c
      LEFT JOIN conversions cv
        ON (cv.click_id = c.id OR cv.click_id = c.click_id OR cv.external_id = c.id OR cv.external_id = c.external_click_ref)
      WHERE c.created_at > ?
        AND LOWER(COALESCE(cv.status, 'paid')) NOT IN ('cancelled', 'rejected', 'void', 'pending')
      GROUP BY utm_campaign
      ORDER BY revenue DESC, clicks DESC
      LIMIT 20
    `).bind(since).all().catch(() => ({ results: [] })),
  ]);

  await Promise.allSettled([
    kv.put('metrics:top_products:v1', JSON.stringify(topProductsRaw?.results || []), { expirationTtl: 90 }),
    kv.put('metrics:top_campaigns:v1', JSON.stringify(topCampaignsRaw?.results || []), { expirationTtl: 90 }),
  ]);
}

export async function onRequestGet(context) {

  try {
    if (!verifyInternalToken(context.request, context.env)) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    }
    const result = await runRollup(context);
    return new Response(JSON.stringify(result), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}

export async function onRequestPost(context) {
  return onRequestGet(context);
}
