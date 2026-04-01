import { createClient } from '@supabase/supabase-js';
import { CATEGORY_OPTIONS } from './api/category-utils.js';

// Gerador Dinâmico de Sitemap para SEO Explosivo 🚀🇧🇷🎯
export async function onRequestGet(context) {
  const { env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
  const siteUrl = env.APP_URL || 'https://redebrasilofertas.com.br';

  try {
    // 1. Buscar todos os slugs de produtos
    const { data: products } = await supabase
      .from('products')
      .select('slug, updated_at, created_at, price, old_price')
      .order('updated_at', { ascending: false });

    // 2. Montar XML do Sitemap
    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url>
        <loc>${siteUrl}/</loc>
        <changefreq>always</changefreq>
        <priority>1.0</priority>
    </url>
    <url>
        <loc>${siteUrl}/cupons</loc>
        <changefreq>daily</changefreq>
        <priority>0.8</priority>
    </url>
    <url>
        <loc>${siteUrl}/contato</loc>
        <changefreq>weekly</changefreq>
        <priority>0.5</priority>
    </url>
    <url>
        <loc>${siteUrl}/termos-de-uso</loc>
        <changefreq>monthly</changefreq>
        <priority>0.2</priority>
    </url>
    <url>
        <loc>${siteUrl}/politica-de-privacidade</loc>
        <changefreq>monthly</changefreq>
        <priority>0.2</priority>
    </url>`;

    CATEGORY_OPTIONS.forEach((category) => {
      const slug = category
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/&/g, ' e ')
        .replace(/[^\w\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');

      xml += `
    <url>
        <loc>${siteUrl}/categoria/${slug}</loc>
        <changefreq>daily</changefreq>
        <priority>0.8</priority>
    </url>`;
    });

    // Inserir cada produto no sitemap
    if (products) {
      products.forEach(p => {
        const discount = p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0;
        const priority = discount >= 40 ? '0.9' : discount >= 20 ? '0.8' : '0.7';
        const lastmodBase = p.updated_at || p.created_at;
        if (!p.slug || !lastmodBase) return;
        xml += `
    <url>
        <loc>${siteUrl}/${p.slug}</loc>
        <lastmod>${new Date(lastmodBase).toISOString().split('T')[0]}</lastmod>
        <changefreq>daily</changefreq>
        <priority>${priority}</priority>
    </url>`;
      });
    }

    xml += `
</urlset>`;

    return new Response(xml, {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300, s-maxage=300'
      }
    });

  } catch (err) {
    return new Response('Error generating sitemap', { status: 500 });
  }
}
