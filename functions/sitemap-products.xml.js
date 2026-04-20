import { getProductsCacheVersion } from './api/cache-utils.js';
import { normalizeAbsoluteUrl } from './api/_image-url.js';

const PRODUCTS_PER_SITEMAP = 5000;

function xmlResponse(body, xCache = null) {
  const headers = {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': 'public, max-age=300, s-maxage=900, stale-while-revalidate=86400',
  };
  if (xCache) headers['X-Cache'] = xCache;
  return new Response(body, {
    headers,
  });
}

function escapeXml(v) {
  return String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function absoluteUrl(value, origin) {
  return normalizeAbsoluteUrl(value, origin);
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const siteUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
  const db = env.DB;
  const kv = env.CACHE_KV;

  if (!db) return new Response('DB binding missing', { status: 500 });

  try {
    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1') || 1);
    const cacheVersion = await getProductsCacheVersion(env);
    const cacheKey = `sitemap:products:v3:${cacheVersion}:page:${page}`;
    if (kv) {
      const cached = await kv.get(cacheKey);
      if (cached) return xmlResponse(cached, 'KV-HIT');
    }

    const limit = PRODUCTS_PER_SITEMAP;
    const offset = (page - 1) * limit;

    const { results: products } = await db.prepare(`
      SELECT slug, image_url, updated_at, created_at, price, old_price
      FROM products
      WHERE is_public = 1
        AND is_archived = 0
        AND slug <> ''
      ORDER BY updated_at DESC, id DESC
      LIMIT ? OFFSET ?
    `).bind(limit, offset).all();

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">`;

    for (const p of products || []) {
      const disc = Number(p.old_price) > Number(p.price) ? Math.round((1 - Number(p.price) / Number(p.old_price)) * 100) : 0;
      const prio = disc >= 40 ? '0.9' : disc >= 20 ? '0.8' : '0.7';
      const mod = p.updated_at || p.created_at;
      if (!p.slug || !mod) continue;

      const loc = `${siteUrl}/${p.slug}/`;
      const img = p.image_url ? absoluteUrl(p.image_url, siteUrl) : null;

      xml += `\n  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${new Date(mod).toISOString()}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>${prio}</priority>${img ? `\n    <image:image>\n      <image:loc>${escapeXml(img)}</image:loc>\n    </image:image>` : ''}\n  </url>`;
    }

    xml += `\n</urlset>`;
    if (kv) {
      await kv.put(cacheKey, xml, { expirationTtl: 3600 });
    }
    return xmlResponse(xml, 'KV-MISS');
  } catch (err) {
    console.error('Sitemap Error:', err);
    return new Response('Error generating sitemap', { status: 500 });
  }
}
