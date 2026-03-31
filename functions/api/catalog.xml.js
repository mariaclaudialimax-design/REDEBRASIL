import { createClient } from '@supabase/supabase-js';
import { resolveCategory } from './category-utils.js';

const DEFAULT_BASE_URL = 'https://redebrasilofertas.com.br';
const MAX_PRODUCTS = 10000;

// Mapeamento de categorias internas para taxonomia (path) amplamente aceito
// por Google Merchant e também útil para catálogo no Meta.
const GOOGLE_CATEGORY_PATH_BY_INTERNAL = {
  'Eletrônicos': 'Electronics',
  'Casa e Decoração': 'Home & Garden',
  'Moda e Acessórios': 'Apparel & Accessories',
  'Beleza e Saúde': 'Health & Beauty',
  'Brinquedos e Hobbies': 'Toys & Games',
  'Esportes e Lazer': 'Sporting Goods',
  Automotivo: 'Vehicles & Parts',
  'Bebês': 'Baby & Toddler',
  'Alimentos e Bebidas': 'Food, Beverages & Tobacco',
};

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toAbsoluteUrl(value, baseUrl) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  const normalized = raw.startsWith('/') ? raw : `/${raw}`;
  return `${baseUrl}${normalized}`;
}

function toMoneyBRL(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  return `${number.toFixed(2)} BRL`;
}

function getDiscountBucket(price, oldPrice) {
  const p = Number(price);
  const op = Number(oldPrice);
  if (!Number.isFinite(p) || !Number.isFinite(op) || op <= p || op <= 0) return 'sem_desconto';
  const off = Math.round((1 - p / op) * 100);
  if (off >= 60) return 'off_60_plus';
  if (off >= 40) return 'off_40_59';
  if (off >= 20) return 'off_20_39';
  return 'off_01_19';
}

function getPriceBucket(price) {
  const p = Number(price);
  if (!Number.isFinite(p) || p <= 0) return 'faixa_indefinida';
  if (p < 30) return 'faixa_0_29';
  if (p < 80) return 'faixa_30_79';
  if (p < 200) return 'faixa_80_199';
  if (p < 500) return 'faixa_200_499';
  return 'faixa_500_plus';
}

function buildDescription(product) {
  const name = String(product.name || '').trim();
  const platform = String(product.platform || '').trim();
  const category = resolveCategory(product);
  const price = Number(product.price);
  const priceText = Number.isFinite(price)
    ? `R$ ${price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : '';

  const parts = [
    name,
    category ? `Categoria: ${category}.` : '',
    platform ? `Loja parceira: ${platform}.` : '',
    priceText ? `Preço atual: ${priceText}.` : '',
    product.coupon_code ? `Cupom disponível: ${product.coupon_code}.` : '',
    'Oferta publicada na Rede Brasil Ofertas.',
  ].filter(Boolean);

  return parts.join(' ');
}

function buildItem(product, baseUrl) {
  const resolvedCategory = resolveCategory(product);
  const googleCategory = GOOGLE_CATEGORY_PATH_BY_INTERNAL[resolvedCategory] || 'Electronics';

  const id = String(product.id || '').trim().toLowerCase();
  const title = String(product.name || '').trim();
  const description = buildDescription(product);
  const linkPath = product.slug ? `/${product.slug}` : `/${id}`;
  const link = toAbsoluteUrl(linkPath, baseUrl);
  const imageLink = toAbsoluteUrl(product.image_url, baseUrl);
  const platform = String(product.platform || 'loja').trim().toLowerCase();

  const price = toMoneyBRL(product.price);
  const oldPrice = toMoneyBRL(product.old_price);
  const hasSale = oldPrice && price && Number(product.old_price) > Number(product.price);

  const productType = `${resolvedCategory} > ${platform}`;
  const brand = platform ? platform.charAt(0).toUpperCase() + platform.slice(1) : 'Rede Brasil Ofertas';

  const customLabel0 = platform || 'sem_plataforma';
  const customLabel1 = resolvedCategory.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_');
  const customLabel2 = getDiscountBucket(product.price, product.old_price);
  const customLabel3 = getPriceBucket(product.price);
  const customLabel4 = product.coupon_code ? 'cupom_sim' : 'cupom_nao';

  if (!id || !title || !price || !link || !imageLink) return null;

  return `
    <item>
      <g:id>${xmlEscape(id)}</g:id>
      <g:title>${xmlEscape(title)}</g:title>
      <g:description>${xmlEscape(description)}</g:description>
      <g:link>${xmlEscape(link)}</g:link>
      <g:mobile_link>${xmlEscape(link)}</g:mobile_link>
      <g:image_link>${xmlEscape(imageLink)}</g:image_link>
      <g:availability>in stock</g:availability>
      <g:condition>new</g:condition>
      <g:price>${xmlEscape(hasSale ? oldPrice : price)}</g:price>
      ${hasSale ? `<g:sale_price>${xmlEscape(price)}</g:sale_price>` : ''}
      <g:google_product_category>${xmlEscape(googleCategory)}</g:google_product_category>
      <g:product_type>${xmlEscape(productType)}</g:product_type>
      <g:brand>${xmlEscape(brand)}</g:brand>
      <g:mpn>${xmlEscape(id)}</g:mpn>
      <g:identifier_exists>no</g:identifier_exists>
      <g:custom_label_0>${xmlEscape(customLabel0)}</g:custom_label_0>
      <g:custom_label_1>${xmlEscape(customLabel1)}</g:custom_label_1>
      <g:custom_label_2>${xmlEscape(customLabel2)}</g:custom_label_2>
      <g:custom_label_3>${xmlEscape(customLabel3)}</g:custom_label_3>
      <g:custom_label_4>${xmlEscape(customLabel4)}</g:custom_label_4>
    </item>`;
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const url = new URL(request.url);

  const baseUrl = String(env.APP_URL || DEFAULT_BASE_URL).replace(/\/$/, '');
  const requestedLimit = parseInt(url.searchParams.get('limit') || '5000', 10);
  const limit = Math.min(Math.max(Number.isFinite(requestedLimit) ? requestedLimit : 5000, 1), MAX_PRODUCTS);

  const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const supabase = createClient(supabaseUrl, env.SUPABASE_SERVICE_KEY);

  const { data: products, error } = await supabase
    .from('products')
    .select('id,name,slug,image_url,price,old_price,platform,category,coupon_code,description,created_at')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const items = (products || [])
    .map((product) => buildItem(product, baseUrl))
    .filter(Boolean)
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">
  <channel>
    <title>Rede Brasil Ofertas - Catalogo de Produtos</title>
    <link>${xmlEscape(baseUrl)}</link>
    <description>Ofertas e cupons para Google Free Listings e Meta Catalog Ads.</description>
    ${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=900, s-maxage=900',
    },
  });
}

