import { getAuthenticatedUser, json } from './_email-audience.js';
import { enqueueProductSeoJobs, processProductSeoQueue, verifyInternalToken } from './_product-seo-queue.js';

async function isAdminRequest(request, env) {
  try {
    const user = await getAuthenticatedUser(request, env);
    const profile = await env.DB.prepare('SELECT role FROM profiles WHERE id = ?').bind(user.id || user.sub).first();
    return ['admin', 'editor'].includes(String(profile?.role || ''));
  } catch {
    return false;
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env.DB) return json({ success: false, error: 'DB connection missing' }, 500);

  const internal = verifyInternalToken(request, env);
  const admin = internal ? true : await isAdminRequest(request, env);
  if (!internal && !admin) {
    return json({ success: false, error: 'Unauthorized' }, 401);
  }

  try {
    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    const batchSize = Math.min(
      2000,
      Math.max(1, Number(body.batch_size || url.searchParams.get('batch_size')) || 250),
    );
    const autoEnqueue =
      String(body.auto_enqueue ?? url.searchParams.get('auto_enqueue') ?? '1').toLowerCase() !== '0';
    const enqueueLimit = Math.min(
      5000,
      Math.max(1, Number(body.enqueue_limit || url.searchParams.get('enqueue_limit')) || 1200),
    );
    const onlyMissing =
      String(body.only_missing ?? url.searchParams.get('only_missing') ?? '1').toLowerCase() !== '0';

    let enqueue = { queued: 0, scanned: 0 };
    if (autoEnqueue) {
      enqueue = await enqueueProductSeoJobs(env, {
        limit: enqueueLimit,
        onlyMissing,
        source: internal ? 'cron_enqueue' : 'manual_enqueue',
      });
    }

    const result = await processProductSeoQueue(env, {
      batchSize,
      source: internal ? 'cron' : 'manual',
    });

    return json({ success: true, enqueue, ...result });
  } catch (error) {
    return json({ success: false, error: String(error?.message || error) }, 500);
  }
}
