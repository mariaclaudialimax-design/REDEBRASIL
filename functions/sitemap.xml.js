import { createClient } from '@supabase/supabase-js';

const PRODUCTS_PER_SITEMAP = 5000;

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

export async function onRequestGet(context) {
  const { env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
  const siteUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');

  try {
    const { count, error } = await supabase
      .from('products')
      .select('id', { count: 'exact', head: true });

    if (error) throw error;

    const productCount = Number(count || 0);
    const chunkCount = Math.max(1, Math.ceil(productCount / PRODUCTS_PER_SITEMAP));
    const today = new Date().toISOString();

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${escapeXml(`${siteUrl}/sitemap-static.xml`)}</loc>
    <lastmod>${today}</lastmod>
  </sitemap>`;

    for (let page = 1; page <= chunkCount; page += 1) {
      xml += `
  <sitemap>
    <loc>${escapeXml(`${siteUrl}/sitemap-products.xml?page=${page}`)}</loc>
    <lastmod>${today}</lastmod>
  </sitemap>`;
    }

    xml += `
</sitemapindex>`;

    return xmlResponse(xml);
  } catch (error) {
    console.error('Error generating sitemap index:', error);
    return new Response('Error generating sitemap index', { status: 500 });
  }
}
