import { normalizeAbsoluteUrl } from './_image-url.js';
import { captureImageToR2 } from './capture-image-to-r2.js';
import { bumpProductsCacheVersion, getProductsSnapshot, writeProductsSnapshot } from './cache-utils.js';

async function refreshSnapshotImageUrls(env, changed = []) {
  if (!changed.length) return 0;
  const byId = new Map(changed.map((item) => [String(item.id), String(item.image_url)]));
  const snapshot = await getProductsSnapshot(env);
  if (!snapshot.length) return 0;

  let touched = 0;
  const next = snapshot.map((item) => {
    const id = String(item?.id || '');
    if (!id || !byId.has(id)) return item;
    touched += 1;
    return { ...item, image_url: byId.get(id) || item.image_url };
  });

  if (!touched) return 0;
  await writeProductsSnapshot(env, next);
  return touched;
}

function verifyInternalToken(request, env) {
  const internalToken = String(env.INTERNAL_CRON_TOKEN || '').trim();
  const cronSecret = String(env.CRON_SECRET || '').trim();
  if (!internalToken && !cronSecret) return true;
  const providedInternal = String(request.headers.get('x-internal-token') || '').trim();
  const providedCron = String(request.headers.get('x-cron-secret') || '').trim();
  return (
    (internalToken && providedInternal === internalToken) ||
    (cronSecret && (providedInternal === cronSecret || providedCron === cronSecret))
  );
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return new Response('DB missing', { status: 500 });

  const r2PublicUrl = String(env.R2_PUBLIC_DOMAIN || '').replace(/\/$/, '') || '';
  if (!r2PublicUrl || !env.IMAGES_BUCKET) return new Response('R2 config missing', { status: 500 });
  if (!verifyInternalToken(request, env)) return new Response('Unauthorized', { status: 401 });

  try {
    const url = new URL(request.url);
    const limit = Math.max(1, Math.min(400, Number(url.searchParams.get('limit') || 120)));
    const r2DomainPart = r2PublicUrl.split('//').pop();

    const { results: products } = await db.prepare(
      "SELECT id, name, image_url FROM products WHERE image_url IS NOT NULL AND image_url <> '' AND image_url NOT LIKE ? LIMIT ?"
    ).bind(`%${r2DomainPart}%`, limit).all();

    if (!products || !products.length) {
      return new Response(JSON.stringify({ message: 'Tudo no R2', remaining: 0, processed: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const results = [];
    const changedRows = [];

    for (const p of products) {
      try {
        const externalUrl = normalizeAbsoluteUrl(p.image_url);
        if (!externalUrl) throw new Error('empty_url');

        const newUrl = await captureImageToR2(env, externalUrl);
        if (!newUrl || newUrl === externalUrl) throw new Error('rehost_skipped');

        await db.prepare('UPDATE products SET image_url = ? WHERE id = ?').bind(newUrl, p.id).run();
        changedRows.push({ id: p.id, image_url: newUrl });
        results.push({ id: p.id, name: p.name, status: 'migrado' });
      } catch (e) {
        results.push({ id: p.id, name: p.name, status: `erro:${String(e?.message || e)}` });
      }
    }

    const migrated = changedRows.length;
    if (migrated > 0) {
      await refreshSnapshotImageUrls(env, changedRows).catch(() => 0);
      await bumpProductsCacheVersion(env).catch(() => null);
    }

    return new Response(JSON.stringify({
      message: `${migrated} imagens migradas para R2`,
      processed: results.length,
      migrated,
      failed: results.length - migrated,
      results,
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(e.message, { status: 500 });
  }
}

export async function onRequestPost(context) {
  return onRequestGet(context);
}
