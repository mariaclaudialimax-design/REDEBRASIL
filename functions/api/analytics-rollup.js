import { createClient } from '@supabase/supabase-js';

function dayKey(dateInput) {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function isConversionEligible(conversion) {
  const status = `${String(conversion.checkout_status || '').toLowerCase()} ${String(conversion.order_status || '').toLowerCase()}`;
  const positiveWords = ['completed', 'delivered', 'paid', 'finished', 'confirmed', 'success'];
  return positiveWords.some((word) => status.includes(word)) || !!conversion.purchase_sent;
}

async function fetchAllByRange({ supabase, table, columns, startIso, endIso, orderColumn = 'created_at', pageSize = 1000 }) {
  let from = 0;
  const rows = [];
  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .gte(orderColumn, startIso)
      .lte(orderColumn, endIso)
      .order(orderColumn, { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) throw error;
    const batch = data || [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
    if (from > 200000) break;
  }
  return rows;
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
  const requiredToken = env.INTERNAL_CRON_TOKEN || '';
  if (!requiredToken) return true;
  const provided = request.headers.get('x-internal-token') || '';
  return provided && provided === requiredToken;
}

async function runRollup(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  const { startIso, endIso, safeDays } = getWindow(url.searchParams.get('days'));
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  const dayMap = emptyDayMap(startIso, endIso);

  const [events, redirects, conversions] = await Promise.all([
    fetchAllByRange({
      supabase,
      table: 'events',
      columns: 'event_type,value,created_at',
      startIso,
      endIso,
    }).catch(() => []),
    fetchAllByRange({
      supabase,
      table: 'clicks_tracking',
      columns: 'created_at',
      startIso,
      endIso,
    }).catch(() => []),
    fetchAllByRange({
      supabase,
      table: 'shopee_conversions',
      columns: 'actual_amount,commission_amount,checkout_status,order_status,purchase_sent,created_at,checkout_time',
      startIso,
      endIso,
    }).catch(() => []),
  ]);

  for (const event of events) {
    const key = dayKey(event.created_at);
    if (!key || !dayMap.has(key)) continue;
    const row = dayMap.get(key);
    const type = String(event.event_type || '').toLowerCase().trim();
    if (type === 'page_view') row.page_views += 1;
    if (type === 'view') row.view_content += 1;
    if (type === 'click') row.cta_clicks += 1;
    if (type === 'lead') row.leads += 1;
  }

  for (const click of redirects) {
    const key = dayKey(click.created_at);
    if (!key || !dayMap.has(key)) continue;
    dayMap.get(key).redirect_clicks += 1;
  }

  for (const conversion of conversions) {
    if (!isConversionEligible(conversion)) continue;
    const key = dayKey(conversion.created_at || (conversion.checkout_time ? conversion.checkout_time * 1000 : null));
    if (!key || !dayMap.has(key)) continue;
    const row = dayMap.get(key);
    row.purchases += 1;
    row.revenue += Number(conversion.actual_amount || 0);
    row.commission += Number(conversion.commission_amount || 0);
  }

  const payload = Array.from(dayMap.values()).map((row) => ({
    ...row,
    revenue: Number(row.revenue.toFixed(2)),
    commission: Number(row.commission.toFixed(2)),
  }));

  const { error: upsertError } = await supabase.from('analytics_daily').upsert(payload, { onConflict: 'day' });
  if (upsertError) throw upsertError;

  await supabase
    .from('settings')
    .upsert({ id: 'global', analytics_rollup_last_run: new Date().toISOString() }, { onConflict: 'id' });

  return {
    ok: true,
    days: safeDays,
    rows: payload.length,
    events: events.length,
    redirects: redirects.length,
    conversions: conversions.length,
  };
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
