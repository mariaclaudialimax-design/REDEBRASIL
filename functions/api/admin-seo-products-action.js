import { requireAdmin, json } from './_email-audience.js';
import { enqueueProductSeoJobs, processProductSeoQueue } from './_product-seo-queue.js';

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    await requireAdmin(request, env);

    const body = await request.json().catch(() => ({}));
    const action = String(body.action || '').trim().toLowerCase();

    if (action === 'enqueue') {
      const limit = Math.min(50000, Math.max(1, Number(body.limit) || 5000));
      const onlyMissing = body.only_missing !== false;
      const result = await enqueueProductSeoJobs(env, {
        limit,
        onlyMissing,
        source: 'admin_enqueue',
      });
      return json({ success: true, action, ...result });
    }

    if (action === 'process') {
      const batchSize = Math.min(2000, Math.max(1, Number(body.batch_size) || 200));
      const result = await processProductSeoQueue(env, {
        batchSize,
        source: 'admin_process',
      });
      return json({ success: true, action, ...result });
    }

    return json({ success: false, error: 'Invalid action. Use enqueue or process.' }, 400);
  } catch (error) {
    return json({ success: false, error: String(error?.message || error) }, 500);
  }
}
