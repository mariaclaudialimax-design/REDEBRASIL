
import { writeProductsSnapshot } from './cache-utils.js';

function verifyInternalToken(request, env) {
  const req = env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || 'shopee-cron-2024';
  const provInternal = request.headers.get('x-internal-token') || '';
  const provCron = request.headers.get('x-cron-secret') || '';
  return provInternal === req || provCron === req;
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return new Response('DB missing', { status: 500 });

  if (!verifyInternalToken(request, env)) return new Response('Unauthorized', { status: 401 });

  try {
    const url = new URL(request.url);
    const limit = Math.min(6000, Math.max(200, Number(url.searchParams.get('limit') || 3000)));

    const { results } = await db.prepare("SELECT id, name, slug, image_url, price, old_price, platform, category, coupon_code, seo_title, seo_description, quality_tier, created_at FROM products WHERE is_public = 1 AND is_archived = 0 ORDER BY created_at DESC LIMIT ?").bind(limit).all();

    const count = await writeProductsSnapshot(env, results || []);
    return new Response(JSON.stringify({ success: true, count }), { headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), { status: 500 });
  }
}
