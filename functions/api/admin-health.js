import { createClient } from '@supabase/supabase-js';

async function checkTable(supabase, table, dateField = null, startIso = null) {
  try {
    let query = supabase.from(table).select('id', { count: 'exact', head: true });
    if (dateField && startIso) {
      query = query.gte(dateField, startIso);
    }
    const startedAt = Date.now();
    const { count, error } = await query.limit(1);
    if (error) {
      return { ok: false, table, error: error.message };
    }
    return { ok: true, table, count: count || 0, latency_ms: Date.now() - startedAt };
  } catch (error) {
    return { ok: false, table, error: error.message };
  }
}

export async function onRequestGet(context) {
  try {
    const { env } = context;
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const [products, events, redirects, conversions, alertsOpen, latestAlerts, settings, latestRollup] = await Promise.all([
      checkTable(supabase, 'products'),
      checkTable(supabase, 'events', 'created_at', dayAgo),
      checkTable(supabase, 'clicks_tracking', 'created_at', dayAgo),
      checkTable(supabase, 'shopee_conversions', 'created_at', dayAgo),
      supabase.from('analytics_alerts').select('id', { count: 'exact', head: true }).eq('status', 'open').limit(1),
      supabase
        .from('analytics_alerts')
        .select('id,alert_day,severity,title,description,status,created_at')
        .order('created_at', { ascending: false })
        .limit(5),
      supabase.from('settings').select('analytics_rollup_last_run,analytics_alert_last_run').eq('id', 'global').maybeSingle(),
      supabase.from('analytics_daily').select('day,updated_at').order('day', { ascending: false }).limit(1).maybeSingle(),
    ]);

    const status = {
      supabase: products.ok || events.ok || redirects.ok || conversions.ok ? 'ok' : 'error',
      products,
      events_24h: events,
      redirects_24h: redirects,
      conversions_24h: conversions,
      open_alerts: alertsOpen.error ? null : (alertsOpen.count || 0),
      recent_alerts: latestAlerts.error ? [] : (latestAlerts.data || []),
      rollup_last_run: settings.data?.analytics_rollup_last_run || null,
      alert_last_run: settings.data?.analytics_alert_last_run || null,
      latest_rollup_day: latestRollup.data?.day || null,
      latest_rollup_updated_at: latestRollup.data?.updated_at || null,
      generated_at: new Date().toISOString(),
    };

    return new Response(JSON.stringify(status), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
}
