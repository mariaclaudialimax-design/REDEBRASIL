import { getProductsCacheVersion } from './api/cache-utils.js';

const PRODUCTS_PER_SITEMAP = 1000;
const COUPONS_PER_SITEMAP = 1000;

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

const LAST_GOOD_CACHE_KEY = 'sitemap:index:last_good:v1';

function escapeXml(v) {
  return String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function safeIso(value, fallbackIso) {
  if (!value) return fallbackIso;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return fallbackIso;
  return d.toISOString();
}

export async function onRequestGet(context) {
  const { env } = context;
  const db = env.DB;
  const kv = env.CACHE_KV;
  if (!db) return new Response('DB binding missing', { status: 500 });
  const siteUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');

  try {
    const productCacheVersion = await getProductsCacheVersion(env);
    const bucket10m = Math.floor(Date.now() / (10 * 60 * 1000));
    const cacheKey = `sitemap:index:v3:${productCacheVersion}:${bucket10m}`;
    if (kv) {
      const cached = await kv.get(cacheKey);
      if (cached) return xmlResponse(cached, 'KV-HIT');
    }

    const res = await db.prepare(`
      SELECT COUNT(*) as total
      FROM products
      WHERE is_public = 1
        AND is_archived = 0
        AND slug <> ''
    `).first();
    const latestProduct = await db.prepare(`
      SELECT COALESCE(MAX(updated_at), MAX(created_at)) AS lastmod
      FROM products
      WHERE is_public = 1
        AND is_archived = 0
        AND slug <> ''
    `).first();
    const count = Number(res?.total || 0);
    const chunks = Math.ceil(count / PRODUCTS_PER_SITEMAP);

    let couponChunks = 0;
    let latestCoupon = null;
    try {
      const { results: couponColumnsRaw } = await db.prepare('PRAGMA table_info(coupons)').all();
      const couponColumns = new Set((couponColumnsRaw || []).map((row) => row.name));
      if (couponColumns.size > 0) {
        const couponWhere = [];
        if (couponColumns.has('affiliate_url')) {
          couponWhere.push("COALESCE(affiliate_url, '') <> ''");
        } else if (couponColumns.has('url')) {
          couponWhere.push("COALESCE(url, '') <> ''");
        } else if (couponColumns.has('link')) {
          couponWhere.push("COALESCE(link, '') <> ''");
        }
        if (couponColumns.has('is_active')) {
          couponWhere.push('COALESCE(is_active, 1) = 1');
        }
        if (couponColumns.has('expiry_date')) {
          couponWhere.push("(expiry_date IS NULL OR expiry_date = '' OR expiry_date >= datetime('now', '-3 hours'))");
        }
        if (couponColumns.has('coupon_type')) {
          couponWhere.push('LOWER(COALESCE(coupon_type, "coupon")) = "coupon"');
        }
        const couponCountSql = `SELECT COUNT(*) as total FROM coupons ${couponWhere.length ? `WHERE ${couponWhere.join(' AND ')}` : ''}`;
        const couponCountRes = await db.prepare(couponCountSql).first();
        const couponCount = Number(couponCountRes?.total || 0);
        couponChunks = Math.ceil(couponCount / COUPONS_PER_SITEMAP);

        const latestCouponSql = `SELECT COALESCE(MAX(updated_at), MAX(created_at)) AS lastmod FROM coupons ${couponWhere.length ? `WHERE ${couponWhere.join(' AND ')}` : ''}`;
        latestCoupon = await db.prepare(latestCouponSql).first();
      }
    } catch (couponErr) {
      console.warn('Sitemap coupons section skipped:', couponErr?.message || couponErr);
    }

    const nowIso = new Date().toISOString();
    const productLastmod = safeIso(latestProduct?.lastmod, nowIso);
    const couponLastmod = safeIso(latestCoupon?.lastmod, nowIso);

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${escapeXml(`${siteUrl}/sitemap-static.xml`)}</loc>
    <lastmod>${nowIso}</lastmod>
  </sitemap>`;

    for (let p = 1; p <= chunks; p++) {
      xml += `\n  <sitemap>\n    <loc>${escapeXml(`${siteUrl}/sitemap-products.xml?page=${p}`)}</loc>\n    <lastmod>${productLastmod}</lastmod>\n  </sitemap>`;
    }
    for (let p = 1; p <= couponChunks; p++) {
      xml += `\n  <sitemap>\n    <loc>${escapeXml(`${siteUrl}/sitemap-coupons.xml?page=${p}`)}</loc>\n    <lastmod>${couponLastmod}</lastmod>\n  </sitemap>`;
    }

    xml += `\n</sitemapindex>`;
    if (kv) {
      await kv.put(cacheKey, xml, { expirationTtl: 1800 });
      await kv.put(LAST_GOOD_CACHE_KEY, xml, { expirationTtl: 7 * 24 * 60 * 60 });
    }
    return xmlResponse(xml, 'KV-MISS');
  } catch (err) {
    console.error('Sitemap Index Error:', err);
    if (kv) {
      try {
        const stale = await kv.get(LAST_GOOD_CACHE_KEY);
        if (stale) return xmlResponse(stale, 'KV-STALE');
      } catch {
        // ignore stale cache read failure
      }
    }
    return new Response('Error generating sitemap index', { status: 500 });
  }
}
