import { runDispatchQueue } from './_dispatch-queue.js';

function verifyInternalToken(request, env) {
  const requiredToken = env.INTERNAL_CRON_TOKEN || '';
  if (!requiredToken) return true;
  const provided = request.headers.get('x-internal-token') || '';
  return provided && provided === requiredToken;
}

export async function onRequestPost(context) {
  try {
    if (!verifyInternalToken(context.request, context.env)) {
      return new Response(JSON.stringify({ error: 'Nao autorizado.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const summary = await runDispatchQueue(context.env, { limit: 60 });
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
