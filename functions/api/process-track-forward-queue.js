import { processTrackForwardQueue } from './_track-forward-queue.js';

const DEFAULT_CRON_SECRET = 'shopee-cron-2024';

function verifyInternalToken(request, env) {
  const internalToken = String(env.INTERNAL_CRON_TOKEN || '').trim();
  const cronSecret = String(env.CRON_SECRET || DEFAULT_CRON_SECRET).trim();
  const providedInternal = String(request.headers.get('x-internal-token') || '').trim();
  const providedCron = String(request.headers.get('x-cron-secret') || '').trim();

  if (!internalToken && !cronSecret) return true;

  return (
    (internalToken && providedInternal === internalToken) ||
    (cronSecret && (providedInternal === cronSecret || providedCron === cronSecret))
  );
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequestPost(context) {
  try {
    if (!verifyInternalToken(context.request, context.env)) {
      return jsonResponse({ error: 'Nao autorizado.' }, 401);
    }

    const url = new URL(context.request.url);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 60)));

    const summary = await processTrackForwardQueue(context.env, { limit });
    return jsonResponse(summary, 200);
  } catch (error) {
    console.error('Process Track Forward Queue Error:', error);
    return jsonResponse({ error: error.message || 'Falha ao processar fila de tracking.' }, 500);
  }
}
