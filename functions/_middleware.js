import { normalizeAbsoluteUrl } from './api/_image-url.js';
import {
  buildCouponSeoDescription,
  buildCouponSeoTitle,
  buildCouponSlug,
} from './api/_coupons.js';
import { buildProductSeoFields } from './api/_product-seo.js';
import { getProductsSnapshot } from './api/cache-utils.js';

const RESERVED_SINGLE_SEGMENT_ROUTES = new Set([
  'admin',
  'api',
  'categoria',
  'contato',
  'cupons',
  'perfil',
  'politica-de-privacidade',
  'termos-de-uso',
  'aviso-legal',
  'robots.txt',
  'sitemap.xml',
  'catalog.xml',
  'favicon.ico',
  'favicon.svg',
]);

const TABLE_COLUMNS_CACHE = new Map();

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function resolveSeoTarget(pathname) {
  if (!pathname || pathname === '/') return { type: 'home' };
  if (pathname.startsWith('/api/')) return null;
  if (pathname.startsWith('/assets/')) return null;
  if (pathname.startsWith('/r/')) return null;
  if (pathname.includes('.')) return null;

  const segments = pathname.split('/').filter(Boolean);
  if (!segments.length) return { type: 'home' };

  if (segments.length === 1) {
    const slug = String(segments[0] || '').trim();
    if (!slug || RESERVED_SINGLE_SEGMENT_ROUTES.has(slug)) return null;
    return { type: 'product', slug };
  }

  if (segments.length === 2 && segments[0] === 'cupons') {
    const slug = String(segments[1] || '').trim();
    if (!slug) return null;
    return { type: 'coupon', slug };
  }

  if (segments.length === 2 && segments[0] === 'categoria') {
    const slug = String(segments[1] || '').trim();
    if (!slug) return null;
    return { type: 'category', slug };
  }

  return null;
}

function absoluteUrl(value, origin) {
  return normalizeAbsoluteUrl(value, origin);
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function titleCaseStore(value) {
  const normalized = String(value || '').trim().toLowerCase();
  const known = {
    shopee: 'Shopee',
    amazon: 'Amazon',
    'mercado livre': 'Mercado Livre',
    mercadolivre: 'Mercado Livre',
    aliexpress: 'AliExpress',
    magalu: 'Magalu',
    samsung: 'Samsung',
    awin: 'AWIN',
  };
  return known[normalized] || String(value || '').trim();
}

function cleanProductDescription(value) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const blocked = [
    'Oferta importada automaticamente pelo Robô Rede Brasil.',
    'Oferta publicada na Rede Brasil Ofertas.',
  ];
  return blocked.includes(text) ? '' : text;
}

function cleanCouponDescription(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function trimDescription(value, maxLength = 158) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= maxLength) return text;
  const trimmed = text.slice(0, maxLength - 1);
  const safe = trimmed.slice(0, Math.max(0, trimmed.lastIndexOf(' '))).trim();
  return `${safe || trimmed}…`;
}

function buildProductSeoPayload(product, origin) {
  const price = Number(product.price || 0);
  const oldPrice = Number(product.old_price || 0);
  const discount = oldPrice > price && price > 0 ? Math.round((1 - price / oldPrice) * 100) : 0;
  const priceText = price > 0 ? price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : null;
  const canonicalUrl = `${origin}/${product.slug || product.id}/`;
  const imageUrl = absoluteUrl(product.image_url, origin);
  const storeName = titleCaseStore(product.platform);
  const cleanDbDescription = cleanProductDescription(product.description);

  const generatedSeo = buildProductSeoFields(product);
  const title = String(product.seo_title || generatedSeo.seo_title || '').trim() || (priceText
    ? `${product.name} por R$ ${priceText}${discount > 0 ? ` | ${discount}% OFF` : ''} | ${storeName || 'Rede Brasil Ofertas'}`
    : `${product.name} - Rede Brasil Ofertas`);

  const description = cleanDbDescription
    ? trimDescription(cleanDbDescription)
    : String(product.seo_description || generatedSeo.seo_description || '').trim();
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    image: imageUrl ? [imageUrl] : [],
    description,
    sku: product.id,
    category: product.category || undefined,
    brand: storeName ? { '@type': 'Brand', name: storeName } : undefined,
    offers: {
      '@type': 'Offer',
      url: canonicalUrl,
      priceCurrency: 'BRL',
      price: Number.isFinite(price) ? price.toFixed(2) : undefined,
      availability: 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: product.category || 'Ofertas', item: `${origin}/categoria/${slugify(product.category || 'geral')}` },
      { '@type': 'ListItem', position: 3, name: product.name, item: canonicalUrl }
    ]
  };

  return {
    title,
    description,
    canonicalUrl,
    imageUrl,
    ogType: 'product',
    jsonLd: JSON.stringify(jsonLd),
    breadcrumbLd: JSON.stringify(breadcrumbSchema)
  };
}

function buildCouponSeoPayload(coupon, origin, couponSlug) {
  const slug = couponSlug || buildCouponSlug(coupon);
  const canonicalUrl = `${origin}/cupons/${slug}/`;
  const storeName = titleCaseStore(coupon.store || coupon.platform);
  const title = String(coupon.seo_title || buildCouponSeoTitle(coupon)).trim();
  const cleanDescription = cleanCouponDescription(coupon.description);
  const description = trimDescription(
    String(coupon.seo_description || cleanDescription || buildCouponSeoDescription(coupon)).trim(),
  );
  const code = String(coupon.code || '').trim();
  const discountValue = String(coupon.discount_value || '').trim();
  const name = String(coupon.title || `Cupom ${storeName || 'desconto'}`).trim();
  const validThrough = coupon.expiry_date ? new Date(coupon.expiry_date).toISOString() : undefined;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Offer',
    name,
    description,
    url: canonicalUrl,
    category: 'Coupon',
    availability: 'https://schema.org/InStock',
    validThrough,
    seller: storeName ? { '@type': 'Organization', name: storeName } : undefined,
    priceCurrency: 'BRL',
    itemOffered: {
      '@type': 'Service',
      name: code && code.toUpperCase() !== 'ATIVAR OFERTA' ? `Cupom ${code}` : name,
      description: discountValue || undefined,
    },
  };

  return {
    title: title || `${name} | Rede Brasil Ofertas`,
    description,
    canonicalUrl,
    imageUrl: null,
    ogType: 'website',
    jsonLd: JSON.stringify(jsonLd),
  };
}

function buildHomeSeoPayload(origin) {
  const title = 'Rede Brasil Ofertas - Promoções, Cupons e Ofertas da Shopee, Amazon e ML';
  const description = 'Sua central de economia! Encontre as melhores promoções, cupons de desconto e ofertas reais da Shopee, Amazon e Mercado Livre.';
  const canonicalUrl = `${origin}/`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Rede Brasil Ofertas',
    url: origin,
    description: description,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${origin}/?search={search_term_string}`,
      'query-input': 'required name=search_term_string'
    }
  };

  return {
    title,
    description,
    canonicalUrl,
    imageUrl: null,
    ogType: 'website',
    jsonLd: JSON.stringify(jsonLd),
  };
}

const CATEGORY_MAP = {
  'eletronicos': { name: 'Eletrônicos', desc: 'Celulares, acessórios, gadgets e tecnologia com alto potencial de interesse e busca.' },
  'casa-e-decoracao': { name: 'Casa e Decoração', desc: 'Produtos para casa, organização, cozinha e itens de decoração que puxam compra recorrente.' },
  'moda-e-acessorios': { name: 'Moda e Acessórios', desc: 'Roupas, bolsas, calçados e acessórios com apelo visual forte e compra por impulso.' },
  'beleza-e-saude': { name: 'Beleza e Saúde', desc: 'Skincare, cabelo, perfumes e autocuidado com boa recorrência e CTR visual.' },
  'brinquedos-e-hobbies': { name: 'Brinquedos e Hobbies', desc: 'Opções para presentes, lazer e hobby, ideais para datas sazonais e vitrines.' },
  'esportes-e-lazer': { name: 'Esportes e Lazer', desc: 'Itens fitness, esporte e aventura com busca sazonal e ticket variado.' },
  'automotivo': { name: 'Automotivo', desc: 'Acessórios e utilidades para carro e moto com intenção de compra prática.' },
  'bebes': { name: 'Bebês', desc: 'Produtos infantis e de cuidados com grande apelo de necessidade e confiança.' },
  'alimentos-e-bebidas': { name: 'Alimentos e Bebidas', desc: 'Gourmet, snacks e bebidas com forte apelo promocional e recompra.' }
};

function buildCategorySeoPayload(slug, origin) {
  const cat = CATEGORY_MAP[slug] || { name: slug.charAt(0).toUpperCase() + slug.slice(1), desc: 'Confira as melhores ofertas nesta categoria na Rede Brasil.' };
  const title = `${cat.name} em Oferta | Rede Brasil Ofertas`;
  const description = cat.desc;
  const canonicalUrl = `${origin}/categoria/${slug}/`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: title,
    description: description,
    url: canonicalUrl,
    breadcrumb: {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: cat.name, item: canonicalUrl }
      ]
    }
  };

  return {
    title,
    description,
    canonicalUrl,
    imageUrl: null,
    ogType: 'website',
    jsonLd: JSON.stringify(jsonLd),
  };
}

async function getTableColumns(db, table) {
  if (TABLE_COLUMNS_CACHE.has(table)) return TABLE_COLUMNS_CACHE.get(table);
  const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
  const columns = new Set((results || []).map((row) => row.name));
  TABLE_COLUMNS_CACHE.set(table, columns);
  return columns;
}

async function getProductBySlug(env, slug) {
  const db = env.DB;
  if (!db) return null;
  return await db
    .prepare(
      'SELECT id, name, slug, image_url, price, old_price, platform, category, description, coupon_code, seo_title, seo_description FROM products WHERE slug = ? LIMIT 1',
    )
    .bind(slug)
    .first();
}

async function getCouponBySlug(env, slug) {
  const db = env.DB;
  if (!db) return null;

  const columns = await getTableColumns(db, 'coupons');
  if (!columns.has('id')) return null;

  const where = ['affiliate_url IS NOT NULL', "TRIM(COALESCE(affiliate_url,'')) <> ''"];
  if (columns.has('is_active')) {
    where.push('COALESCE(is_active, 1) = 1');
  }
  if (columns.has('expiry_date')) {
    where.push('(expiry_date IS NULL OR TRIM(expiry_date) = "" OR datetime(expiry_date) >= datetime("now", "-3 hours"))');
  }

  const fields = [
    'id',
    'slug',
    'title',
    'description',
    'discount_value',
    'store',
    'platform',
    'code',
    'seo_title',
    'seo_description',
    'affiliate_url',
    'expiry_date',
    'created_at',
    'updated_at',
  ].filter((field) => columns.has(field));

  const orderBy = columns.has('updated_at') ? 'updated_at' : columns.has('created_at') ? 'created_at' : 'id';

  if (columns.has('slug')) {
    const sql = `
      SELECT ${fields.join(', ')}
      FROM coupons
      WHERE slug = ?
      ${where.length ? `AND ${where.join(' AND ')}` : ''}
      ORDER BY ${orderBy} DESC
      LIMIT 1
    `;
    const bySlug = await db.prepare(sql).bind(slug).first();
    if (bySlug) return bySlug;
  }

  const sql = `
    SELECT ${fields.join(', ')}
    FROM coupons
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY ${orderBy} DESC
    LIMIT 1500
  `;
  const { results } = await db.prepare(sql).all();
  const rows = Array.isArray(results) ? results : [];
  return rows.find((row) => buildCouponSlug(row) === slug) || null;
}

class ReplaceTextHandler {
  constructor(replacement) {
    this.replacement = replacement;
  }

  text(text) {
    text.replace(this.replacement);
  }
}

class SetAttributeHandler {
  constructor(attribute, value) {
    this.attribute = attribute;
    this.value = value;
  }

  element(element) {
    element.setAttribute(this.attribute, this.value);
  }
}

class AppendToHeadHandler {
  constructor(payload) {
    this.payload = payload;
  }

  element(element) {
    element.append(
      `
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1" data-cf-seo="1">
<link rel="canonical" href="${escapeHtml(this.payload.canonicalUrl)}" data-cf-seo="1">
<meta property="og:type" content="${escapeHtml(this.payload.ogType || 'website')}" data-cf-seo="1">
<meta property="og:title" content="${escapeHtml(this.payload.title)}" data-cf-seo="1">
<meta property="og:description" content="${escapeHtml(this.payload.description)}" data-cf-seo="1">
<meta property="og:url" content="${escapeHtml(this.payload.canonicalUrl)}" data-cf-seo="1">
<meta property="og:site_name" content="Rede Brasil Ofertas" data-cf-seo="1">
${this.payload.imageUrl ? `<meta property="og:image" content="${escapeHtml(this.payload.imageUrl)}" data-cf-seo="1">` : ''}
<meta name="twitter:card" content="summary_large_image" data-cf-seo="1">
<meta name="twitter:title" content="${escapeHtml(this.payload.title)}" data-cf-seo="1">
<meta name="twitter:description" content="${escapeHtml(this.payload.description)}" data-cf-seo="1">
${this.payload.imageUrl ? `<meta name="twitter:image" content="${escapeHtml(this.payload.imageUrl)}" data-cf-seo="1">` : ''}
<script type="application/ld+json" data-cf-seo="1">${this.payload.jsonLd}</script>
${this.payload.breadcrumbLd ? `<script type="application/ld+json" data-cf-seo="1">${this.payload.breadcrumbLd}</script>` : ''}
${this.payload.preloadedState ? `<script data-cf-seo="1">window.__PRELOADED_STATE__ = ${this.payload.preloadedState.replace(/</g, '\\u003c')};</script>` : ''}
`,
      { html: true },
    );
  }
}

function notFoundHtml(title, description) {
  const safeTitle = escapeHtml(title || 'Página não encontrada');
  const safeDescription = escapeHtml(description || 'O conteúdo solicitado não está mais disponível.');
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${safeTitle}</title>
    <meta name="robots" content="noindex,follow">
    <meta name="description" content="${safeDescription}">
  </head>
  <body>
    <h1>${safeTitle}</h1>
    <p>${safeDescription}</p>
  </body>
</html>`;
}

export async function onRequest(context) {
  const { request } = context;
  if (!['GET', 'HEAD'].includes(request.method)) return context.next();

  const url = new URL(request.url);
  const target = resolveSeoTarget(url.pathname);
  if (!target) return context.next();

  let seoPayload = null;
  if (target.type === 'product') {
    const product = await getProductBySlug(context.env, target.slug);
    if (!product) {
      return new Response(
        notFoundHtml('Produto não encontrado', 'Este produto não está mais disponível na Rede Brasil Ofertas.'),
        {
          status: 404,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        },
      );
    }
    seoPayload = buildProductSeoPayload(product, url.origin);
  } else if (target.type === 'coupon') {
    const coupon = await getCouponBySlug(context.env, target.slug);
    if (!coupon) {
      return new Response(
        notFoundHtml('Cupom não encontrado', 'Este cupom não está mais disponível na Rede Brasil Ofertas.'),
        {
          status: 404,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        },
      );
    }
    seoPayload = buildCouponSeoPayload(coupon, url.origin, target.slug);
  } else if (target.type === 'home') {
    seoPayload = buildHomeSeoPayload(url.origin);
  } else if (target.type === 'category') {
    seoPayload = buildCategorySeoPayload(target.slug, url.origin);
  }

  if (!seoPayload) return context.next();

  const response = await context.next();
  if (!response.headers.get('content-type')?.includes('text/html')) return response;

  return new HTMLRewriter()
    .on('title', new ReplaceTextHandler(seoPayload.title))
    .on('meta[name="description"]', new SetAttributeHandler('content', seoPayload.description))
    .on('head', new AppendToHeadHandler(seoPayload))
    .transform(response);
}


