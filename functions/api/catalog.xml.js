import { createClient } from '@supabase/supabase-js';
import { resolveCategory } from './category-utils.js';

export async function onRequestGet(context) {
  const { env } = context;
  const supabase = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  // Busca os últimos 500 produtos para o catálogo
  const { data: products, error } = await supabase
    .from('products')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  const baseUrl = 'https://redebrasilofertas.com.br';

  // Mapeamento de categorias internas para nomes padrão do Google (opcional, mas ajuda)
  const categoryMap = {
    'Eletrônicos': 'Electronics',
    'Casa e Decoração': 'Home & Garden',
    'Moda e Acessórios': 'Apparel & Accessories',
    'Beleza e Saúde': 'Health & Beauty',
    'Brinquedos e Hobbies': 'Toys & Games',
    'Esportes e Lazer': 'Sporting Goods',
    'Automotivo': 'Vehicles & Parts',
    'Bebês': 'Baby & Toddler',
    'Alimentos e Bebidas': 'Food, Beverages & Tobacco',
  };

  const items = products.map(p => {
    const title = p.name.replace(/[&<>"']/g, ""); // Escapa caracteres básicos
    const category = categoryMap[resolveCategory(p)] || 'Other';
    const link = `${baseUrl}/${p.slug}`;
    const price = `${p.price.toFixed(2)} BRL`;

    return `
    <item>
      <g:id>${p.id}</g:id>
      <g:title>${title}</g:title>
      <g:description>Oferta imperdível na ${p.platform}: ${title} por apenas R$ ${p.price.toLocaleString('pt-BR')}. Confira na Rede Brasil Ofertas!</g:description>
      <g:link>${link}</g:link>
      <g:image_link>${p.image_url}</g:image_link>
      <g:condition>new</g:condition>
      <g:availability>in stock</g:availability>
      <g:price>${price}</g:price>
      <g:google_product_category>${category}</g:google_product_category>
      <g:brand>${p.platform}</g:brand>
      <g:identifier_exists>no</g:identifier_exists>
    </item>`;
  }).join('');

  const xml = `<?xml version="1.0"?>
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">
  <channel>
    <title>Rede Brasil Ofertas - Catálogo Dinâmico</title>
    <link>${baseUrl}</link>
    <description>As melhores ofertas e cupons do Brasil integrados com I.A.</description>
    ${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600'
    }
  });
}
