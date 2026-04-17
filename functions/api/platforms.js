
import { getCacheBinding, getProductsCacheVersion, getProductsSnapshot, listPlatformsFromProducts } from './cache-utils.js';

function jsonResponse(payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=900',
      ...extraHeaders,
    },
  });
}

export async function onRequestGet(context) {
  const { env } = context;
  const kv = getCacheBinding(env);
  const cacheVersion = await getProductsCacheVersion(env);
  const cacheKey = `platforms:list:v3:${cacheVersion}`;

  if (kv) {
    try {
      const cached = await kv.get(cacheKey);
      if (cached) {
        return jsonResponse(JSON.parse(cached), { 'X-Data-Source': 'kv' });
      }
    } catch (error) {
      console.warn('[platforms] cache read failed:', error?.message || error);
    }
  }

  const db = env.DB;
  if (!db) return new Response(JSON.stringify({ error: 'DB missing' }), { status: 500 });

  try {
    const snapshot = await getProductsSnapshot(env);
    const fromSnapshot = snapshot && snapshot.length ? listPlatformsFromProducts(snapshot) : [];

    const { results: productPlatforms } = await db.prepare(`
      SELECT DISTINCT platform
      FROM products
      WHERE platform IS NOT NULL
        AND TRIM(platform) <> ''
        AND COALESCE(is_public, 1) = 1
        AND COALESCE(is_archived, 0) = 0
      ORDER BY platform ASC
    `).all();

    const uniquePlatforms = Array.from(
      new Set([
        ...fromSnapshot,
        ...((productPlatforms || []).map((r) => r.platform).filter(Boolean)),
      ]),
    )
      .filter((platform) => {
        const normalized = String(platform || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .trim();
        return normalized !== 'aliexpress' && normalized !== 'ali express';
      })
      .sort((a, b) => String(a).localeCompare(String(b), 'pt-BR'));

    if (kv) {
      try {
        await kv.put(cacheKey, JSON.stringify(uniquePlatforms), { expirationTtl: 1800 });
      } catch (error) {
        console.warn('[platforms] cache write failed:', error?.message || error);
      }
    }

    return jsonResponse(uniquePlatforms, { 'X-Data-Source': 'd1+kv' });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
