import { resolveCategory } from './category-utils.js';
import { normalizeAbsoluteUrl } from './_image-url.js';
import { getProductsCacheVersion } from './cache-utils.js';

const DEFAULT_BASE_URL = 'https://redebrasilofertas.com.br';
const MAX_PRODUCTS = 50000;

const GOOGLE_CATEGORY_PATH_BY_INTERNAL = {
  eletronicos: 'Electronics',
  'casa e decoracao': 'Home & Garden',
  'moda e acessorios': 'Apparel & Accessories',
  'beleza e saude': 'Health & Beauty',
  'brinquedos e hobbies': 'Toys & Games',
  'esportes e lazer': 'Sporting Goods',
  automotivo: 'Vehicles & Parts',
  bebes: 'Baby & Toddler',
  'alimentos e bebidas': 'Food, Beverages & Tobacco',
};

function normalizeCategoryKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toAbsoluteUrl(value, baseUrl) {
  return normalizeAbsoluteUrl(value, baseUrl);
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
    platform ? `Loja: ${platform}.` : '',
    priceText ? `Preco: ${priceText}.` : '',
    product.coupon_code ? `Cupom: ${product.coupon_code}.` : '',
    'Rede Brasil Ofertas.',
  ].filter(Boolean);

  return parts.join(' ');
}

function buildItem(product, baseUrl) {
  const resolvedCategory = resolveCategory(product);
  const googleCategory = GOOGLE_CATEGORY_PATH_BY_INTERNAL[normalizeCategoryKey(resolvedCategory)] || 'Electronics';
  const id = String(product.id || '').toLowerCase();
  const title = String(product.name || '').trim();
  const description = buildDescription(product);
  const link = toAbsoluteUrl(product.slug ? `/${product.slug}` : `/${id}`, baseUrl);
  const imageLink = toAbsoluteUrl(product.image_url, baseUrl);
  const platform = String(product.platform || 'loja').trim().toLowerCase();
  const price = toMoneyBRL(product.price);
  const oldPrice = toMoneyBRL(product.old_price);
  const hasSale = oldPrice && price && Number(product.old_price) > Number(product.price);
  const brand = platform ? platform.charAt(0).toUpperCase() + platform.slice(1) : 'Rede Brasil';

  if (!id || !title || !price || !link || !imageLink) return null;

  return `
    <item>
      <g:id>${xmlEscape(id)}</g:id>
      <g:title>${xmlEscape(title)}</g:title>
      <g:description>${xmlEscape(description)}</g:description>
      <g:link>${xmlEscape(link)}</g:link>
      <g:image_link>${xmlEscape(imageLink)}</g:image_link>
      <g:availability>in stock</g:availability>
      <g:condition>new</g:condition>
      <g:price>${xmlEscape(hasSale ? oldPrice : price)}</g:price>
      ${hasSale ? `<g:sale_price>${xmlEscape(price)}</g:sale_price>` : ''}
      <g:google_product_category>${xmlEscape(googleCategory)}</g:google_product_category>
      <g:brand>${xmlEscape(brand)}</g:brand>
      <g:identifier_exists>no</g:identifier_exists>
      <g:custom_label_0>${xmlEscape(platform)}</g:custom_label_0>
      <g:custom_label_1>${xmlEscape(resolvedCategory)}</g:custom_label_1>
      <g:custom_label_2>${xmlEscape(getDiscountBucket(product.price, product.old_price))}</g:custom_label_2>
      <g:custom_label_3>${xmlEscape(getPriceBucket(product.price))}</g:custom_label_3>
      <g:custom_label_4>${xmlEscape(product.coupon_code ? 'com_cupom' : 'sem_cupom')}</g:custom_label_4>
    </item>`;
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return new Response('DB missing', { status: 500 });

  const kv = env.CACHE_KV;
  const url = new URL(request.url);
  const baseUrl = String(env.APP_URL || DEFAULT_BASE_URL).replace(/\/$/, '');
  const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') || '5000', 10), 1), MAX_PRODUCTS);

  try {
    const cacheVersion = await getProductsCacheVersion(env);
    const cacheKey = `catalog:xml:v2:${cacheVersion}:${limit}`;

    if (kv) {
      const cached = await kv.get(cacheKey);
      if (cached) {
        return new Response(cached, {
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=600, s-maxage=3600, stale-while-revalidate=7200',
            'X-Cache': 'KV-HIT',
          },
        });
      }
    }

    const { results: products } = await db.prepare(`
      SELECT id, slug, name, image_url, price, old_price, platform, category, coupon_code, created_at, updated_at
      FROM products
      WHERE is_public = 1
        AND is_archived = 0
        AND slug IS NOT NULL
        AND TRIM(slug) <> ''
        AND image_url IS NOT NULL
        AND TRIM(image_url) <> ''
      ORDER BY updated_at DESC, created_at DESC
      LIMIT ?
    `).bind(limit).all();

    const items = (products || []).map((p) => buildItem(p, baseUrl)).filter(Boolean).join('');
    const xml = `<?xml version="1.0" encoding="UTF-8"?><rss xmlns:g="http://base.google.com/ns/1.0" version="2.0"><channel><title>Rede Brasil Ofertas</title><link>${xmlEscape(baseUrl)}</link><description>Catalogo de Ofertas</description>${items}</channel></rss>`;

    if (kv) {
      await kv.put(cacheKey, xml, { expirationTtl: 3600 });
    }

    return new Response(xml, {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=600, s-maxage=3600, stale-while-revalidate=7200',
        'X-Cache': 'KV-MISS',
      },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), { status: 500 });
  }
}
