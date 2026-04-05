import { createClient } from '@supabase/supabase-js';
import { normalizeAbsoluteUrl } from './api/_image-url.js';
import { maybeKickOverdueAutomations } from './api/_automation-fallback.js';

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

function shouldSkipSeo(pathname) {
  if (!pathname || pathname === '/') return true;
  if (pathname.startsWith('/api/')) return true;
  if (pathname.startsWith('/assets/')) return true;
  if (pathname.startsWith('/categoria/')) return true;
  if (pathname.startsWith('/r/')) return true;
  if (pathname.includes('.')) return true;

  const segments = pathname.split('/').filter(Boolean);
  if (segments.length !== 1) return true;

  return RESERVED_SINGLE_SEGMENT_ROUTES.has(segments[0]);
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
  };
  return known[normalized] || String(value || '').trim();
}

function cleanProductDescription(value) {
  const text = String(value || '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';

  const blocked = [
    'Oferta importada automaticamente pelo Robô Rede Brasil.',
    'Oferta publicada na Rede Brasil Ofertas.',
  ];

  if (blocked.includes(text)) return '';
  return text;
}

function trimDescription(value, maxLength = 158) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= maxLength) return text;
  const trimmed = text.slice(0, maxLength - 1);
  const safe = trimmed.slice(0, Math.max(0, trimmed.lastIndexOf(' '))).trim();
  return `${safe || trimmed}…`;
}

function buildSeoPayload(product, origin) {
  const price = Number(product.price || 0);
  const oldPrice = Number(product.old_price || 0);
  const discount = oldPrice > price && price > 0 ? Math.round((1 - price / oldPrice) * 100) : 0;
  const priceText = price > 0
    ? price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : null;
  const canonicalUrl = `${origin}/${product.slug || product.id}`;
  const imageUrl = absoluteUrl(product.image_url, origin);
  const storeName = titleCaseStore(product.platform);
  const cleanDbDescription = cleanProductDescription(product.description);
  const title = priceText
    ? `${product.name} por R$ ${priceText}${discount > 0 ? ` | ${discount}% OFF` : ''} | ${storeName || 'Rede Brasil Ofertas'}`
    : `${product.name} - Rede Brasil Ofertas`;
  const generatedDescription = trimDescription(
    [
      priceText ? `${product.name} por R$ ${priceText}.` : `${product.name}.`,
      discount > 0 ? `Aproveite ${discount}% OFF.` : '',
      storeName ? `Oferta na ${storeName}.` : '',
      product.category ? `${product.category} em destaque.` : '',
      product.coupon_code ? `Cupom: ${product.coupon_code}.` : '',
      'Compare e aproveite enquanto estiver disponível.',
    ]
      .filter(Boolean)
      .join(' ')
      .trim(),
  );
  const description = cleanDbDescription
    ? trimDescription(cleanDbDescription)
    : generatedDescription;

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

  return {
    title,
    description,
    canonicalUrl,
    imageUrl,
    jsonLd: JSON.stringify(jsonLd),
  };
}

async function getProductBySlug(env, slug) {
  const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_KEY;

  if (!supabaseUrl || !serviceKey) return null;

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data, error } = await supabase
    .from('products')
    .select('id,name,slug,image_url,price,old_price,platform,category,description')
    .eq('slug', slug)
    .maybeSingle();

  if (error || !data) return null;
  return data;
}

class ReplaceTextHandler {
  constructor(replacementText) {
    this.replacementText = replacementText;
  }

  text(text) {
    text.replace(this.replacementText);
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
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1" data-cf-product-seo="1">
<link rel="canonical" href="${escapeHtml(this.payload.canonicalUrl)}" data-cf-product-seo="1">
<meta property="og:type" content="product" data-cf-product-seo="1">
<meta property="og:title" content="${escapeHtml(this.payload.title)}" data-cf-product-seo="1">
<meta property="og:description" content="${escapeHtml(this.payload.description)}" data-cf-product-seo="1">
<meta property="og:url" content="${escapeHtml(this.payload.canonicalUrl)}" data-cf-product-seo="1">
<meta property="og:site_name" content="Rede Brasil Ofertas" data-cf-product-seo="1">
${this.payload.imageUrl ? `<meta property="og:image" content="${escapeHtml(this.payload.imageUrl)}" data-cf-product-seo="1">` : ''}
<meta name="twitter:card" content="summary_large_image" data-cf-product-seo="1">
<meta name="twitter:title" content="${escapeHtml(this.payload.title)}" data-cf-product-seo="1">
<meta name="twitter:description" content="${escapeHtml(this.payload.description)}" data-cf-product-seo="1">
${this.payload.imageUrl ? `<meta name="twitter:image" content="${escapeHtml(this.payload.imageUrl)}" data-cf-product-seo="1">` : ''}
<script type="application/ld+json" data-cf-product-seo="1">${this.payload.jsonLd}</script>
      `,
      { html: true },
    );
  }
}

export async function onRequest(context) {
  const { request } = context;
  if (!['GET', 'HEAD'].includes(request.method)) {
    return context.next();
  }

  await maybeKickOverdueAutomations(context).catch(() => {});

  const url = new URL(request.url);
  if (shouldSkipSeo(url.pathname)) {
    return context.next();
  }

  const slug = url.pathname.split('/').filter(Boolean)[0];
  if (!slug) {
    return context.next();
  }

  const product = await getProductBySlug(context.env, slug);
  if (!product) {
    return context.next();
  }

  const response = await context.next();
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) {
    return response;
  }

  const seo = buildSeoPayload(product, url.origin);

  return new HTMLRewriter()
    .on('title', new ReplaceTextHandler(seo.title))
    .on('meta[name="description"]', new SetAttributeHandler('content', seo.description))
    .on('head', new AppendToHeadHandler(seo))
    .transform(response);
}
