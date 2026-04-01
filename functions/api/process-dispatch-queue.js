import { runDispatchQueue } from './_dispatch-queue.js';

export async function onRequestPost(context) {
  try {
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
