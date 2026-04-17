import { getJsonCache, putJsonCache } from './cache-utils.js';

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

const BRAZIL_TZ = 'America/Sao_Paulo';
const BRAZIL_OFFSET = '-03:00';

function getSaoPauloYmd(now = new Date()) {
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: BRAZIL_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return String(ymd);
}

function getSaoPauloStartOfDay(now = new Date()) {
  const ymd = getSaoPauloYmd(now);
  return new Date(`${ymd}T00:00:00${BRAZIL_OFFSET}`);
}

function getWindow(range) {
  const normalized = String(range || 'today').toLowerCase();
  const nowDate = new Date();
  const now = nowDate.getTime();
  const startToday = getSaoPauloStartOfDay(nowDate);
  const oneDayMs = 24 * 60 * 60 * 1000;
  const byRange = {
    '1h': 1 * 60 * 60 * 1000,
    '6h': 6 * 60 * 60 * 1000,
    '12h': 12 * 60 * 60 * 1000,
    '3d': 3 * 24 * 60 * 60 * 1000,
    '7d': 7 * 24 * 60 * 60 * 1000,
    '30d': 30 * 24 * 60 * 60 * 1000,
  };

  if (normalized === 'today' || normalized === '24h') {
    return {
      range: normalized,
      since: startToday.toISOString(),
      until: nowDate.toISOString(),
      timezone: BRAZIL_TZ,
    };
  }

  if (normalized === 'yesterday') {
    const since = new Date(startToday.getTime() - oneDayMs);
    return {
      range: normalized,
      since: since.toISOString(),
      until: startToday.toISOString(),
      timezone: BRAZIL_TZ,
    };
  }

  if (normalized === '7d' || normalized === '30d') {
    const days = normalized === '7d' ? 6 : 29;
    const since = new Date(startToday.getTime() - days * oneDayMs);
    return {
      range: normalized,
      since: since.toISOString(),
      until: nowDate.toISOString(),
      timezone: BRAZIL_TZ,
    };
  }

  const delta = byRange[normalized] || 24 * 60 * 60 * 1000;
  return {
    range: normalized,
    since: new Date(now - delta).toISOString(),
    until: nowDate.toISOString(),
    timezone: BRAZIL_TZ,
  };
}

function toNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseJsonArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function getTableColumns(db, table) {
  if (TABLE_COLUMNS_CACHE.has(table)) return TABLE_COLUMNS_CACHE.get(table);
  const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
  const columns = new Set((results || []).map((row) => row.name));
  TABLE_COLUMNS_CACHE.set(table, columns);
  return columns;
}

function buildConversionJoin(clickColumns, conversionColumns) {
  const parts = [];

  if (conversionColumns.has('click_id') && clickColumns.has('click_id')) {
    parts.push('(cv.click_id IS NOT NULL AND cv.click_id = c.click_id)');
  }
  if (conversionColumns.has('click_id')) {
    parts.push('(cv.click_id IS NOT NULL AND cv.click_id = c.id)');
  }
  if (conversionColumns.has('external_id') && clickColumns.has('id')) {
    parts.push('(cv.external_id IS NOT NULL AND cv.external_id = c.id)');
  }
  if (conversionColumns.has('external_id') && clickColumns.has('external_click_ref')) {
    parts.push('(cv.external_id IS NOT NULL AND cv.external_id = c.external_click_ref)');
  }
  if (conversionColumns.has('external_id') && clickColumns.has('awin_click_ref')) {
    parts.push('(cv.external_id IS NOT NULL AND cv.external_id = c.awin_click_ref)');
  }

  if (!parts.length) return '1 = 0';
  return parts.join(' OR ');
}

function nonCancelledCondition(conversionColumns) {
  if (!conversionColumns.has('status')) return '1 = 1';
  return "LOWER(COALESCE(cv.status,'')) NOT IN ('cancelled','rejected','void','pending')";
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return jsonResponse({ error: 'DB connection missing' }, 500);

  try {
    const url = new URL(request.url);
    const requestedRange = url.searchParams.get('range') || 'today';
    const window = getWindow(requestedRange);
    const range = window.range;
    const since = window.since;
    const until = window.until;
    const fiveMinAgo = new Date(Date.now() - 5 * 60_000).toISOString();

    const cacheKey = `stats:v7:${range}`;
    const forceFresh = url.searchParams.get('fresh') === '1';
    const forceFreshAttribution = url.searchParams.get('fresh_attr') === '1';
    const attributionCacheKey = `stats:v7:attribution:${range}`;
    if (!forceFresh) {
      const cached = await getJsonCache(env, cacheKey);
      if (cached && typeof cached === 'object') {
        return jsonResponse({ ...cached, cached: true });
      }
    }

    const clickColumns = await getTableColumns(db, 'clicks_tracking').catch(() => new Set());
    const conversionColumns = await getTableColumns(db, 'conversions').catch(() => new Set());
    const joinCondition = buildConversionJoin(clickColumns, conversionColumns);
    const activeConversionCondition = nonCancelledCondition(conversionColumns);

    const attributionAggregatePromise = (async () => {
      if (!forceFreshAttribution) {
        const cachedAttribution = await getJsonCache(env, attributionCacheKey);
        if (cachedAttribution && typeof cachedAttribution === 'object') {
          return cachedAttribution;
        }
      }

      const computed = await db.prepare(`
        WITH joined AS (
          SELECT
            c.id AS click_row_id,
            c.product_id AS click_product_id,
            c.utm_campaign AS utm_campaign,
            c.utm_source AS utm_source,
            cv.order_id AS order_id,
            cv.product_id AS conversion_product_id,
            COALESCE(cv.amount, cv.revenue, 0) AS revenue,
            COALESCE(cv.commission, 0) AS commission
          FROM clicks_tracking c
          LEFT JOIN conversions cv ON (${joinCondition})
          WHERE c.created_at >= ? AND c.created_at < ? AND (${activeConversionCondition})
        ),
        campaign_rows AS (
          SELECT
            COALESCE(utm_campaign, 'sem_campanha') AS utm_campaign,
            COUNT(DISTINCT click_row_id) AS clicks,
            COUNT(DISTINCT order_id) AS conversions,
            SUM(revenue) AS revenue,
            SUM(commission) AS commission
          FROM joined
          GROUP BY COALESCE(utm_campaign, 'sem_campanha')
          ORDER BY revenue DESC, conversions DESC, clicks DESC
          LIMIT 12
        ),
        source_rows AS (
          SELECT
            COALESCE(utm_source, 'direto') AS utm_source,
            COUNT(DISTINCT click_row_id) AS clicks,
            COUNT(DISTINCT order_id) AS conversions,
            SUM(revenue) AS revenue,
            SUM(commission) AS commission
          FROM joined
          GROUP BY COALESCE(utm_source, 'direto')
          ORDER BY revenue DESC, conversions DESC, clicks DESC
          LIMIT 12
        ),
        product_rows AS (
          SELECT
            COALESCE(click_product_id, conversion_product_id) AS product_id,
            COUNT(DISTINCT click_row_id) AS clicks,
            COUNT(DISTINCT order_id) AS conversions,
            SUM(revenue) AS revenue,
            SUM(commission) AS commission
          FROM joined
          WHERE COALESCE(click_product_id, conversion_product_id) IS NOT NULL
          GROUP BY COALESCE(click_product_id, conversion_product_id)
          ORDER BY revenue DESC, conversions DESC, clicks DESC
          LIMIT 12
        )
        SELECT
          (SELECT COUNT(DISTINCT click_row_id) FROM joined) AS clicks,
          (SELECT COUNT(DISTINCT order_id) FROM joined) AS conversions,
          (SELECT SUM(revenue) FROM joined) AS revenue,
          (SELECT SUM(commission) FROM joined) AS commission,
          (SELECT json_group_array(json_object(
            'utm_campaign', utm_campaign,
            'clicks', clicks,
            'conversions', conversions,
            'revenue', revenue,
            'commission', commission
          )) FROM campaign_rows) AS top_campaigns_json,
          (SELECT json_group_array(json_object(
            'utm_source', utm_source,
            'clicks', clicks,
            'conversions', conversions,
            'revenue', revenue,
            'commission', commission
          )) FROM source_rows) AS top_sources_json,
          (SELECT json_group_array(json_object(
            'product_id', pr.product_id,
            'name', COALESCE(p.name, 'produto_sem_nome'),
            'clicks', pr.clicks,
            'conversions', pr.conversions,
            'revenue', pr.revenue,
            'commission', pr.commission
          ))
          FROM product_rows pr
          LEFT JOIN products p ON p.id = pr.product_id
          ) AS top_products_json
      `).bind(since, until).first().catch(() => ({
        clicks: 0,
        conversions: 0,
        revenue: 0,
        commission: 0,
        top_campaigns_json: '[]',
        top_sources_json: '[]',
        top_products_json: '[]',
      }));

      await putJsonCache(env, attributionCacheKey, computed, 300);
      return computed;
    })();

    const [online, dayStatsRaw, topProducts, topUtms, eventsMinute, attributionAggregateRaw] = await Promise.all([
      db.prepare('SELECT COUNT(DISTINCT session_id) AS count FROM events WHERE created_at > ?').bind(fiveMinAgo).first(),
      db.prepare(`
        SELECT
          COUNT(*) AS total,
          COUNT(DISTINCT visitor_id) AS uniques,
          SUM(CASE WHEN event_type = 'page_view' THEN 1 ELSE 0 END) AS funnel_page_view,
          SUM(CASE WHEN event_type = 'view_product' THEN 1 ELSE 0 END) AS funnel_view_product,
          SUM(CASE WHEN event_type = 'outbound_click' THEN 1 ELSE 0 END) AS funnel_outbound_click,
          SUM(CASE WHEN event_type = 'begin_checkout' THEN 1 ELSE 0 END) AS funnel_begin_checkout
        FROM events
        WHERE created_at >= ? AND created_at < ?
      `).bind(since, until).first(),
      db.prepare(`
        SELECT
          e.product_id,
          p.name,
          SUM(CASE WHEN e.event_type = 'view_product' THEN 1 ELSE 0 END) AS views,
          SUM(CASE WHEN e.event_type = 'outbound_click' THEN 1 ELSE 0 END) AS clicks,
          ROUND(
            CASE
              WHEN SUM(CASE WHEN e.event_type = 'view_product' THEN 1 ELSE 0 END) > 0
                THEN CAST(SUM(CASE WHEN e.event_type = 'outbound_click' THEN 1 ELSE 0 END) AS FLOAT) /
                     CAST(SUM(CASE WHEN e.event_type = 'view_product' THEN 1 ELSE 0 END) AS FLOAT)
              ELSE 0
            END, 4
          ) AS ctr
        FROM events e
        LEFT JOIN products p ON p.id = e.product_id
        WHERE e.created_at >= ? AND e.created_at < ? AND e.product_id IS NOT NULL AND e.event_type IN ('view_product', 'outbound_click')
        GROUP BY e.product_id
        HAVING views > 0 OR clicks > 0
        ORDER BY clicks DESC, views DESC
        LIMIT 10
      `).bind(since, until).all(),
      db.prepare(`
        SELECT COALESCE(utm_source, 'direto') AS utm_source, COUNT(*) AS count
        FROM clicks_tracking
        WHERE created_at >= ? AND created_at < ?
        GROUP BY utm_source
        ORDER BY count DESC
        LIMIT 10
      `).bind(since, until).all().catch(async () => {
        return db.prepare(`
          SELECT COALESCE(gclid, 'direto') AS utm_source, COUNT(*) AS count
          FROM events
          WHERE created_at >= ? AND created_at < ?
          GROUP BY utm_source
          ORDER BY count DESC
          LIMIT 10
        `).bind(since, until).all();
      }),
      db.prepare(`
        SELECT strftime('%Y-%m-%d %H:%M', created_at) || ':00' AS minute, COUNT(*) AS count
        FROM events
        WHERE created_at > ?
        GROUP BY minute
        ORDER BY minute ASC
      `).bind(new Date(Date.now() - 30 * 60_000).toISOString()).all(),
      attributionAggregatePromise,
    ]);

    const clicks = toNumber(attributionAggregateRaw?.clicks, 0);
    const conversions = toNumber(attributionAggregateRaw?.conversions, 0);
    const revenue = Number(toNumber(attributionAggregateRaw?.revenue, 0).toFixed(2));
    const commission = Number(toNumber(attributionAggregateRaw?.commission, 0).toFixed(2));

    const conversionRate = clicks > 0 ? conversions / clicks : 0;
    const epc = clicks > 0 ? commission / clicks : 0;
    const estimatedCpc = Number(toNumber(env.DEFAULT_CPC_BRL, 0.8).toFixed(2));
    const spend = Number((clicks * estimatedCpc).toFixed(2));
    const roi = spend > 0 ? (commission - spend) / spend : 0;

    const topCampaigns = parseJsonArray(attributionAggregateRaw?.top_campaigns_json).map((row) => {
      const campaignClicks = toNumber(row.clicks, 0);
      const campaignConversions = toNumber(row.conversions, 0);
      const campaignCommission = toNumber(row.commission, 0);
      const campaignSpend = Number((campaignClicks * estimatedCpc).toFixed(2));
      const campaignRoi = campaignSpend > 0 ? (campaignCommission - campaignSpend) / campaignSpend : 0;
      return {
        utm_campaign: row.utm_campaign,
        clicks: campaignClicks,
        conversions: campaignConversions,
        revenue: Number(toNumber(row.revenue, 0).toFixed(2)),
        commission: Number(campaignCommission.toFixed(2)),
        spend: campaignSpend,
        roi: Number(campaignRoi.toFixed(4)),
        epc: Number((campaignClicks > 0 ? campaignCommission / campaignClicks : 0).toFixed(4)),
        conversion_rate: Number((campaignClicks > 0 ? campaignConversions / campaignClicks : 0).toFixed(4)),
      };
    });

    const topSources = parseJsonArray(attributionAggregateRaw?.top_sources_json).map((row) => {
      const sourceClicks = toNumber(row.clicks, 0);
      const sourceConversions = toNumber(row.conversions, 0);
      const sourceCommission = toNumber(row.commission, 0);
      const sourceSpend = Number((sourceClicks * estimatedCpc).toFixed(2));
      const sourceRoi = sourceSpend > 0 ? (sourceCommission - sourceSpend) / sourceSpend : 0;
      return {
        utm_source: row.utm_source,
        clicks: sourceClicks,
        conversions: sourceConversions,
        revenue: Number(toNumber(row.revenue, 0).toFixed(2)),
        commission: Number(sourceCommission.toFixed(2)),
        spend: sourceSpend,
        roi: Number(sourceRoi.toFixed(4)),
        epc: Number((sourceClicks > 0 ? sourceCommission / sourceClicks : 0).toFixed(4)),
        conversion_rate: Number((sourceClicks > 0 ? sourceConversions / sourceClicks : 0).toFixed(4)),
      };
    });

    const topProductsAttribution = parseJsonArray(attributionAggregateRaw?.top_products_json).map((row) => {
      const productClicks = toNumber(row.clicks, 0);
      const productConversions = toNumber(row.conversions, 0);
      const productCommission = toNumber(row.commission, 0);
      const productSpend = Number((productClicks * estimatedCpc).toFixed(2));
      const productRoi = productSpend > 0 ? (productCommission - productSpend) / productSpend : 0;
      return {
        product_id: row.product_id,
        name: row.name,
        clicks: productClicks,
        conversions: productConversions,
        revenue: Number(toNumber(row.revenue, 0).toFixed(2)),
        commission: Number(productCommission.toFixed(2)),
        spend: productSpend,
        roi: Number(productRoi.toFixed(4)),
        epc: Number((productClicks > 0 ? productCommission / productClicks : 0).toFixed(4)),
        conversion_rate: Number((productClicks > 0 ? productConversions / productClicks : 0).toFixed(4)),
      };
    });

    const funnel = [
      { event_type: 'page_view', count: toNumber(dayStatsRaw?.funnel_page_view, 0) },
      { event_type: 'view_product', count: toNumber(dayStatsRaw?.funnel_view_product, 0) },
      { event_type: 'outbound_click', count: toNumber(dayStatsRaw?.funnel_outbound_click, 0) },
      { event_type: 'begin_checkout', count: toNumber(dayStatsRaw?.funnel_begin_checkout, 0) },
    ];

    const viewProductCount = toNumber(dayStatsRaw?.funnel_view_product, 0);
    const outboundClickCount = toNumber(dayStatsRaw?.funnel_outbound_click, 0);

    const stats = {
      range,
      since,
      until,
      timezone: BRAZIL_TZ,
      online: toNumber(online?.count, 0),
      uniques: toNumber(dayStatsRaw?.uniques, 0),
      total: toNumber(dayStatsRaw?.total, 0),
      ctr: viewProductCount > 0 ? Number((outboundClickCount / viewProductCount).toFixed(4)) : 0,
      funnel,
      top_products: topProducts?.results || [],
      top_utms: topUtms?.results || [],
      events_minute: eventsMinute?.results || [],
      advanced: {
        clicks,
        conversions,
        revenue,
        commission,
        spend,
        roi: Number(roi.toFixed(4)),
        conversion_rate: Number(conversionRate.toFixed(4)),
        epc: Number(epc.toFixed(4)),
      },
      attribution_summary: {
        estimated_cpc: estimatedCpc,
      },
      top_campaigns: topCampaigns,
      revenue_by_source: topSources,
      top_products_attribution: topProductsAttribution,
      generated_at: new Date().toISOString(),
    };

    await putJsonCache(env, cacheKey, stats, 90);
    return jsonResponse(stats);
  } catch (error) {
    console.error('[stats] error:', error);
    return jsonResponse({ error: error.message || 'Stats failure' }, 500);
  }
}
