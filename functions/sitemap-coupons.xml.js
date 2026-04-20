import { buildCouponSlug, couponTypeFromCode } from './api/_coupons.js';

const COUPONS_PER_SITEMAP = 1000;
const TABLE_COLUMNS_CACHE = new Map();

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

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function getTableColumns(db, table) {
  if (TABLE_COLUMNS_CACHE.has(table)) return TABLE_COLUMNS_CACHE.get(table);
  const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
  const columns = new Set((results || []).map((row) => row.name));
  TABLE_COLUMNS_CACHE.set(table, columns);
  return columns;
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env.DB;
  const kv = env.CACHE_KV;
  if (!db) return new Response('DB binding missing', { status: 500 });

  const siteUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
  const requestUrl = new URL(request.url);
  const page = Math.max(Number.parseInt(requestUrl.searchParams.get('page') || '1', 10) || 1, 1);
  const bucket15m = Math.floor(Date.now() / (15 * 60 * 1000));
  const cacheKey = `sitemap:coupons:v3:page:${page}:bucket:${bucket15m}`;
  if (kv) {
    const cached = await kv.get(cacheKey);
    if (cached) return xmlResponse(cached, 'KV-HIT');
  }
  const offset = (page - 1) * COUPONS_PER_SITEMAP;

  try {
    const columns = await getTableColumns(db, 'coupons');
    const where = ['affiliate_url IS NOT NULL', "TRIM(COALESCE(affiliate_url,'')) <> ''"];
    if (columns.has('is_active')) {
      where.push('COALESCE(is_active, 1) = 1');
    }
    if (columns.has('expiry_date')) {
      where.push('(expiry_date IS NULL OR TRIM(expiry_date) = "" OR datetime(expiry_date) >= datetime("now", "-3 hours"))');
    }
    if (columns.has('coupon_type')) {
      where.push('LOWER(COALESCE(coupon_type, "coupon")) = "coupon"');
    }

    const orderByPrimary = columns.has('updated_at') ? 'updated_at' : columns.has('created_at') ? 'created_at' : 'id';
    const orderBySecondary = columns.has('created_at') ? 'created_at' : 'id';
    const fields = [
      'id',
      'slug',
      'title',
      'store',
      'platform',
      'code',
      'created_at',
      'updated_at',
      'coupon_type',
    ].filter((field) => columns.has(field));

    const sql = `
      SELECT ${fields.join(', ')}
      FROM coupons
      WHERE ${where.join(' AND ')}
      ORDER BY ${orderByPrimary} DESC, ${orderBySecondary} DESC
      LIMIT ? OFFSET ?
    `;
    const { results } = await db.prepare(sql).bind(COUPONS_PER_SITEMAP, offset).all();

    let coupons = Array.isArray(results)
      ? results.map((row) => ({
          ...row,
          slug: buildCouponSlug(row),
        }))
      : [];

    if (!columns.has('coupon_type')) {
      coupons = coupons.filter((coupon) => couponTypeFromCode(coupon.code) === 'coupon');
    }

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`;

    for (const coupon of coupons) {
      if (!coupon?.slug) continue;
      const lastmod = new Date(coupon.updated_at || coupon.created_at || Date.now()).toISOString();
      xml += `
  <url>
    <loc>${escapeXml(`${siteUrl}/cupons/${coupon.slug}/`)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>hourly</changefreq>
    <priority>0.7</priority>
  </url>`;
    }

    xml += '\n</urlset>';
    if (kv) {
      await kv.put(cacheKey, xml, { expirationTtl: 3600 });
    }
    return xmlResponse(xml, 'KV-MISS');
  } catch (error) {
    console.error('Error generating coupon sitemap:', error);
    return new Response('Error generating coupon sitemap', { status: 500 });
  }
}
