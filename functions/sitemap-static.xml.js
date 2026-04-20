import { CATEGORY_OPTIONS } from './api/category-utils.js';

function xmlResponse(body, xCache = null) {
  const headers = {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400',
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

function categorySlug(category) {
  return String(category || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' e ')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export async function onRequestGet(context) {
  const { env } = context;
  const kv = env.CACHE_KV;
  const siteUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
  const cacheKey = 'sitemap:static:v4';

  try {
    if (kv) {
      const cached = await kv.get(cacheKey);
      if (cached) return xmlResponse(cached, 'KV-HIT');
    }

    const staticUrls = [
      { loc: `${siteUrl}/`, changefreq: 'always', priority: '1.0' },
      { loc: `${siteUrl}/cupons/`, changefreq: 'daily', priority: '0.8' },
      { loc: `${siteUrl}/grupos/`, changefreq: 'weekly', priority: '0.6' },
      { loc: `${siteUrl}/contato/`, changefreq: 'weekly', priority: '0.5' },
      { loc: `${siteUrl}/termos-de-uso/`, changefreq: 'monthly', priority: '0.2' },
      { loc: `${siteUrl}/politica-de-privacidade/`, changefreq: 'monthly', priority: '0.2' },
      { loc: `${siteUrl}/aviso-legal/`, changefreq: 'monthly', priority: '0.2' },
    ];

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`;

    for (const entry of staticUrls) {
      xml += `
  <url>
    <loc>${escapeXml(entry.loc)}</loc>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`;
    }

    for (const category of CATEGORY_OPTIONS) {
      xml += `
  <url>
    <loc>${escapeXml(`${siteUrl}/categoria/${categorySlug(category)}/`)}</loc>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`;
    }

    xml += `
</urlset>`;

    if (kv) {
      await kv.put(cacheKey, xml, { expirationTtl: 86400 });
    }
    return xmlResponse(xml, 'KV-MISS');
  } catch (error) {
    console.error('Error generating static sitemap:', error);
    return new Response('Error generating static sitemap', { status: 500 });
  }
}
