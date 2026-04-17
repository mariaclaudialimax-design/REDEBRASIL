// Queue consumer for redebrasil-dispatch
// Deploy with: wrangler deploy --config workers/dispatch-consumer.wrangler.toml

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function summarizeBatch(messages = []) {
  const byType = {};
  const byChannel = {};
  for (const msg of messages) {
    const body = msg?.body && typeof msg.body === 'object' ? msg.body : {};
    const type = String(body.type || 'unknown');
    const channel = String(body.channel || 'unknown');
    byType[type] = (byType[type] || 0) + 1;
    byChannel[channel] = (byChannel[channel] || 0) + 1;
  }
  return { count: messages.length, byType, byChannel };
}

async function triggerDispatchProcessing(env, messageCount) {
  const appUrl = String(env.APP_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
  const token = String(env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '').trim();
  const limit = Math.min(80, Math.max(8, Number(messageCount || 0) * 2));

  const response = await fetch(`${appUrl}/api/process-dispatch-queue?limit=${limit}&light=1`, {
    method: 'POST',
    headers: {
      'x-internal-token': token,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ source: 'queue-consumer', received: messageCount }),
  });

  const payload = await response.text().catch(() => '');
  if (!response.ok) {
    throw new Error(`process-dispatch-queue failed (${response.status}): ${payload.slice(0, 300)}`);
  }

  return payload.slice(0, 300);
}

export default {
  async queue(batch, env, _ctx) {
    const summary = summarizeBatch(batch.messages || []);
    console.log('[dispatch-consumer] batch received', summary);

    // If the downstream processing endpoint fails, throw to retry this queue batch.
    const resultPreview = await triggerDispatchProcessing(env, summary.count);
    console.log('[dispatch-consumer] processing triggered', {
      count: summary.count,
      resultPreview,
    });
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return json({ ok: true, worker: 'dispatch-queue-consumer', app_url: env.APP_URL || null });
    }
    return json({ ok: true, message: 'dispatch queue consumer online' });
  },
};

