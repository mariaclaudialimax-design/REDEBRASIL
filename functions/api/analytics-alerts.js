import { createClient } from '@supabase/supabase-js';

function verifyInternalToken(request, env) {
  const requiredToken = env.INTERNAL_CRON_TOKEN || '';
  if (!requiredToken) return true;
  const provided = request.headers.get('x-internal-token') || '';
  return provided && provided === requiredToken;
}

function toNumber(value) {
  const n = Number(value || 0);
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
  try {
    if (!verifyInternalToken(context.request, context.env)) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    }

    const supabase = createClient(context.env.SUPABASE_URL, context.env.SUPABASE_SERVICE_KEY);
    const { data: dailyRows, error } = await supabase
      .from('analytics_daily')
      .select('day,cta_clicks,redirect_clicks,purchases')
      .order('day', { ascending: false })
      .limit(10);

    if (error) throw error;

    const rows = dailyRows || [];
    if (rows.length < 2) {
      return new Response(JSON.stringify({ ok: true, alerts_created: 0, reason: 'insufficient_data' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const target = rows[1];
    const baselineRows = rows.slice(2, 6);
    const baselineCtaAvg =
      baselineRows.length > 0
        ? baselineRows.reduce((sum, row) => sum + toNumber(row.cta_clicks), 0) / baselineRows.length
        : toNumber(rows[0]?.cta_clicks || 0);

    const alerts = [];
    const targetDay = target.day;
    const targetCta = toNumber(target.cta_clicks);
    const targetRedirect = toNumber(target.redirect_clicks);
    const targetPurchases = toNumber(target.purchases);

    if (baselineCtaAvg >= 20 && targetCta <= baselineCtaAvg * 0.5) {
      alerts.push({
        alert_day: targetDay,
        alert_key: 'cta_drop_50',
        severity: 'critical',
        title: 'Queda forte de cliques CTA',
        description: `CTA caiu para ${targetCta} vs media recente ${baselineCtaAvg.toFixed(0)}.`,
        meta: { targetCta, baselineCtaAvg },
      });
    }

    if (targetRedirect >= 30 && targetPurchases === 0) {
      alerts.push({
        alert_day: targetDay,
        alert_key: 'zero_purchase_with_redirect',
        severity: 'warning',
        title: 'Redirect sem compras atribuídas',
        description: `${targetRedirect} redirects com 0 compras no dia ${targetDay}.`,
        meta: { targetRedirect, targetPurchases },
      });
    }

    let created = 0;
    for (const alert of alerts) {
      const { error: insertError, data } = await supabase
        .from('analytics_alerts')
        .upsert(alert, { onConflict: 'alert_day,alert_key' })
        .select('id')
        .limit(1);
      if (!insertError && data?.length) {
        created += 1;
        await sendWebhook(context.env, alert);
      }
    }

    await supabase
      .from('settings')
      .upsert({ id: 'global', analytics_alert_last_run: new Date().toISOString() }, { onConflict: 'id' });

    return new Response(JSON.stringify({ ok: true, alerts_created: created, checked_day: targetDay }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}

export async function onRequestPost(context) {
  return onRequestGet(context);
}
