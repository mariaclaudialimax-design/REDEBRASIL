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
  const { request, env } = context;
  const siteUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const url = new URL(request.url);
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const from = (page - 1) * PRODUCTS_PER_SITEMAP;
    const to = from + PRODUCTS_PER_SITEMAP - 1;

    const { data: products, error } = await supabase
      .from('products')
      .select('slug, updated_at, created_at, price, old_price')
      .order('updated_at', { ascending: false })
      .range(from, to);

    if (error) throw error;

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`;

    for (const product of products || []) {
      const discount = Number(product.old_price) > Number(product.price)
        ? Math.round((1 - Number(product.price) / Number(product.old_price)) * 100)
        : 0;
      const priority = discount >= 40 ? '0.9' : discount >= 20 ? '0.8' : '0.7';
      const lastmodBase = product.updated_at || product.created_at;
      if (!product.slug || !lastmodBase) continue;

      xml += `
  <url>
    <loc>${escapeXml(`${siteUrl}/${product.slug}`)}</loc>
    <lastmod>${new Date(lastmodBase).toISOString()}</lastmod>
    <changefreq>daily</changefreq>
    <priority>${priority}</priority>
  </url>`;
    }

    xml += `
</urlset>`;

    return xmlResponse(xml);
  } catch (error) {
    console.error('Error generating product sitemap:', error);
    return new Response('Error generating product sitemap', { status: 500 });
  }
}
