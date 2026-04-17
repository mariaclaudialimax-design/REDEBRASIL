import { runDispatchQueue } from './_dispatch-queue.js';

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

export async function onRequestPost(context) {
  try {
    if (!verifyInternalToken(context.request, context.env)) {
      return new Response(JSON.stringify({ error: 'Nao autorizado.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const url = new URL(context.request.url);
    const limit = Math.min(60, Math.max(1, Number(url.searchParams.get('limit') || 60)));
    const lightMode = url.searchParams.get('light') === '1';
    const forceMaintenance = url.searchParams.get('maintenance') === '1';
    const enableBackfill = url.searchParams.get('backfill') === '1';
    const summary = await runDispatchQueue(context.env, {
      limit,
      lightMode,
      forceMaintenance,
      enableBackfill,
    });
    return new Response(JSON.stringify({ success: true, ...summary }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Process Dispatch Queue Error:', error);
    return new Response(JSON.stringify({ error: error.message || 'Falha ao processar fila.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
