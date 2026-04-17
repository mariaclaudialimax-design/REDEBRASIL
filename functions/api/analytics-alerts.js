
function verifyInternalToken(request, env) {
  const req = env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '';
  if (!req) return true;
  const prov = request.headers.get('x-internal-token') || '';
  return prov === req;
}

function toNumber(v) {
  const n = Number(v || 0);
  return Number.isFinite(n) ? n : 0;
}

async function sendWebhook(env, alert) {
  if (!env.ALERT_WEBHOOK_URL) return;
  await fetch(env.ALERT_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(alert),
  }).catch(() => null);
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return new Response('DB missing', { status: 500 });

  try {
    if (!verifyInternalToken(request, env)) return new Response('Unauthorized', { status: 401 });

    const { results: rows } = await db.prepare("SELECT day, cta_clicks, redirect_clicks, purchases FROM analytics_daily ORDER BY day DESC LIMIT 10").all();

    if (!rows || rows.length < 2) return new Response(JSON.stringify({ ok: true, reason: 'insufficient_data' }), { status: 200, headers: { 'Content-Type': 'application/json' } });

    const target = rows[1];
    const baseline = rows.slice(2, 6);
    const baselineAvg = baseline.length > 0 ? baseline.reduce((s, r) => s + toNumber(r.cta_clicks), 0) / baseline.length : toNumber(rows[0]?.cta_clicks);

    const alerts = [];
    const tCta = toNumber(target.cta_clicks);
    const tRedir = toNumber(target.redirect_clicks);

    if (baselineAvg >= 20 && tCta <= baselineAvg * 0.5) {
      alerts.push({ alert_day: target.day, alert_key: 'cta_drop_50', severity: 'critical', title: 'Queda de cliques CTA', description: `Caiu para ${tCta} vs media ${baselineAvg.toFixed(0)}`, meta: JSON.stringify({ tCta, baselineAvg }) });
    }
    if (tRedir >= 30 && toNumber(target.purchases) === 0) {
      alerts.push({ alert_day: target.day, alert_key: 'zero_purchases', severity: 'warning', title: 'Redirect sem compras', description: `${tRedir} redirects com 0 compras em ${target.day}`, meta: JSON.stringify({ tRedir }) });
    }

    let created = 0;
    for (const a of alerts) {
      const res = await db.prepare("INSERT INTO analytics_alerts (id, alert_day, alert_key, severity, title, description, meta) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(alert_day, alert_key) DO UPDATE SET severity=excluded.severity, title=excluded.title, description=excluded.description, meta=excluded.meta").bind(crypto.randomUUID(), a.alert_day, a.alert_key, a.severity, a.title, a.description, a.meta).run();
      if (res.success) {
        created++;
        await sendWebhook(env, a);
      }
    }

    await db.prepare("UPDATE settings SET analytics_alert_last_run = ? WHERE id = 'global'").bind(new Date().toISOString()).run();

    return new Response(JSON.stringify({ ok: true, created, day: target.day }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}

export async function onRequestPost(context) { return onRequestGet(context); }
