import { CATEGORY_OPTIONS } from './api/category-utils.js';

function xmlResponse(body) {
  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=300',
    },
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
  const siteUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');

  try {
    const staticUrls = [
      { loc: `${siteUrl}/`, changefreq: 'always', priority: '1.0' },
      { loc: `${siteUrl}/cupons`, changefreq: 'daily', priority: '0.8' },
      { loc: `${siteUrl}/contato`, changefreq: 'weekly', priority: '0.5' },
      { loc: `${siteUrl}/termos-de-uso`, changefreq: 'monthly', priority: '0.2' },
      { loc: `${siteUrl}/politica-de-privacidade`, changefreq: 'monthly', priority: '0.2' },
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
    <loc>${escapeXml(`${siteUrl}/categoria/${categorySlug(category)}`)}</loc>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`;
    }

    xml += `
</urlset>`;

    return xmlResponse(xml);
  } catch (error) {
    console.error('Error generating static sitemap:', error);
    return new Response('Error generating static sitemap', { status: 500 });
  }
}
