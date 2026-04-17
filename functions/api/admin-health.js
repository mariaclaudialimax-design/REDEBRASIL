
import { requireAdmin, json } from './_email-audience.js';
import { getJsonCache, putJsonCache } from './cache-utils.js';

async function fetchWorkerHealth(url, token, fallbackToken = '') {
  const endpoint = String(url || '').trim().replace(/\/$/, '');
  if (!endpoint) return { ok: false, reason: 'not_configured' };
  const internalToken = String(token || '').trim();
  const cronToken = String(fallbackToken || '').trim();

  const tryFetch = async (headerValue) => {
    const response = await fetch(`${endpoint}/health`, {
      method: 'GET',
      headers: headerValue ? { 'x-internal-token': headerValue } : {},
    });
    const data = await response.json().catch(() => ({}));
    return { response, data };
  };

  try {
    let { response, data } = await tryFetch(internalToken);
    if (!response.ok && (response.status === 401 || response.status === 403) && cronToken && cronToken !== internalToken) {
      const retry = await tryFetch(cronToken);
      response = retry.response;
      data = retry.data;
    }
    return {
      ok: response.ok && data?.ok !== false,
      status: response.status,
      data,
    };
  } catch (error) {
    return { ok: false, error: String(error?.message || error) };
  }
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB connection missing' }, 500);

  try {
    await requireAdmin(request, env);
    const cacheKey = 'admin:health:v2';
    const cached = await getJsonCache(env, cacheKey);
    if (cached && typeof cached === 'object') {
      return json({ ...cached, cached: true });
    }

    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const countTable = async (table, dateField = null, value = null) => {
      try {
        let sql = `SELECT COUNT(*) as count FROM ${table}`;
        let params = [];
        if (dateField && value) {
          sql += ` WHERE ${dateField} >= ?`;
          params = [value];
        }
        const { count } = await db.prepare(sql).bind(...params).first();
        return { ok: true, count };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    };

    const token = String(env.INTERNAL_CRON_TOKEN || '').trim();
    const cronToken = String(env.CRON_SECRET || '').trim();
    const [products, events, redirects, conversions, alerts, settings, latestRollup, queueBreakdown, workerHealth] = await Promise.all([
      countTable('products'),
      countTable('events', 'created_at', dayAgo),
      countTable('clicks_tracking', 'created_at', dayAgo),
      countTable('shopee_conversions', 'created_at', dayAgo),
      db.prepare(`
        SELECT id, alert_day, severity, title, description, status, created_at 
        FROM analytics_alerts 
        ORDER BY created_at DESC 
        LIMIT 5
      `).all(),
      db.prepare(`
        SELECT analytics_rollup_last_run, analytics_alert_last_run 
        FROM settings 
        WHERE id = 'global'
      `).first(),
      db.prepare(`
        SELECT day, updated_at 
        FROM analytics_daily 
        ORDER BY day DESC 
        LIMIT 1
      `).first(),
      db.prepare(`
        SELECT status, COUNT(*) as count
        FROM whatsapp_dispatch_queue
        GROUP BY status
      `).all(),
      Promise.all([
        fetchWorkerHealth(env.OPS_WORKFLOW_URL, token, cronToken),
        fetchWorkerHealth(env.DISPATCH_LOCK_URL, token, cronToken),
        fetchWorkerHealth(env.DISPATCH_CONSUMER_URL, token, cronToken),
      ]),
    ]);

    const openAlertsCount = await db.prepare("SELECT COUNT(*) as count FROM analytics_alerts WHERE status = 'open'").first();
    const queueByStatus = Object.fromEntries((queueBreakdown?.results || []).map((row) => [String(row.status || 'unknown'), Number(row.count || 0)]));
    const [workflowHealth, lockHealth, consumerHealth] = workerHealth;

    const payload = {
      db_status: products.ok ? 'ok' : 'error',
      products,
      events_24h: events,
      redirects_24h: redirects,
      conversions_24h: conversions,
      open_alerts: openAlertsCount?.count || 0,
      recent_alerts: alerts.results || [],
      queue_status: queueByStatus,
      workers: {
        workflow: workflowHealth,
        dispatch_lock: lockHealth,
        dispatch_consumer: consumerHealth,
      },
      rollup_last_run: settings?.analytics_rollup_last_run || null,
      alert_last_run: settings?.analytics_alert_last_run || null,
      latest_rollup_day: latestRollup?.day || null,
      generated_at: new Date().toISOString(),
    };
    await putJsonCache(env, cacheKey, payload, 45);
    return json(payload);

  } catch (error) {
    console.error('[Admin Health D1 Error]', error);
    return json({ 
      success: false, 
      error: String(error?.message || error),
      stack: String(error?.stack || ''),
      details: error
    }, 500);
  }
}
