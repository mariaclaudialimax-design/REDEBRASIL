const SEO_TEMPLATE_VERSION = 'v1';

function stableVariantSeed(value) {
  const text = normalizeText(value);
  if (!text) return 0;
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) % 2147483647;
  }
  return Math.abs(hash);
}

function normalizeText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function truncateSmart(value, maxLength) {
  const text = normalizeText(value);
  if (!text) return '';
  if (text.length <= maxLength) return text;

  const trimmed = text.slice(0, Math.max(0, maxLength - 3));
  const safe = trimmed.slice(0, Math.max(0, trimmed.lastIndexOf(' '))).trim();
  return `${safe || trimmed}...`;
}

function normalizeCategory(value) {
  return normalizeText(value).toLowerCase();
}

function titleCaseStore(value) {
  const normalized = normalizeText(value).toLowerCase();
  const known = {
    shopee: 'Shopee',
    amazon: 'Amazon',
    magalu: 'Magalu',
    mercadolivre: 'Mercado Livre',
    'mercado livre': 'Mercado Livre',
    aliexpress: 'AliExpress',
    awin: 'AWIN',
    samsung: 'Samsung',
  };
  return known[normalized] || normalizeText(value);
}

function formatPrice(value) {
  const price = Number(value || 0);
  if (!Number.isFinite(price) || price <= 0) return '';
  return price.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function discountPercent(price, oldPrice) {
  const current = Number(price || 0);
  const previous = Number(oldPrice || 0);
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return 0;
  if (current <= 0 || previous <= current) return 0;
  return Math.max(0, Math.round((1 - current / previous) * 100));
}

function categoryIntentLabel(category) {
  const normalized = normalizeCategory(category);
  if (!normalized) return 'ofertas verificadas';
  if (normalized.includes('eletr')) return 'tecnologia com desconto';
  if (normalized.includes('casa') || normalized.includes('decor')) return 'ofertas para casa';
  if (normalized.includes('moda') || normalized.includes('acessor')) return 'achados de moda';
  if (normalized.includes('beleza') || normalized.includes('saude')) return 'itens de autocuidado';
  if (normalized.includes('beb')) return 'produtos essenciais para bebe';
  if (normalized.includes('auto')) return 'ofertas automotivas';
  if (normalized.includes('esporte')) return 'itens esportivos';
  return 'ofertas verificadas';
}

function cleanDescriptionFallback(value) {
  const text = normalizeText(value);
  const blocked = new Set([
    'Oferta importada automaticamente pelo Robo Rede Brasil.',
    'Oferta publicada na Rede Brasil Ofertas.',
  ]);
  if (!text || blocked.has(text)) return '';
  return text;
}

export function buildProductSeoFields(product = {}) {
  const name = normalizeText(product.name);
  const category = normalizeText(product.category || '');
  const store = titleCaseStore(product.platform);
  const price = formatPrice(product.price);
  const discount = discountPercent(product.price, product.old_price);
  const coupon = normalizeText(product.coupon_code || '');

  const discountSnippet = discount > 0 ? `${discount}% OFF` : '';
  const variant = stableVariantSeed(product.id || product.slug || product.name) % 3;
  const titleTemplates = [
    [name, price ? `R$ ${price}` : '', discountSnippet, store || 'Rede Brasil Ofertas'],
    [name, discountSnippet, price ? `Oferta R$ ${price}` : '', store || 'Rede Brasil Ofertas'],
    [name, store ? `na ${store}` : '', price ? `R$ ${price}` : '', discountSnippet],
  ];
  const titleParts = titleTemplates[variant].filter(Boolean);
  const seoTitle = truncateSmart(titleParts.filter(Boolean).join(' | '), 60);

  const dbDescription = cleanDescriptionFallback(product.description);
  const descriptionTemplates = [
    [
      price ? `${name} por R$ ${price}.` : `${name}.`,
      discount > 0 ? `Desconto de ${discount}% ativo agora.` : '',
      coupon ? `Use o cupom ${coupon}.` : '',
      store ? `Oferta em ${store}.` : '',
      category ? `${categoryIntentLabel(category)}.` : 'Compare e compre com seguranca.',
    ],
    [
      `${name}.`,
      store ? `Disponivel na ${store}.` : '',
      price ? `Preco atual: R$ ${price}.` : '',
      discount > 0 ? `Economia de ${discount}% na oferta.` : '',
      coupon ? `Cupom ativo: ${coupon}.` : '',
    ],
    [
      category ? `${categoryIntentLabel(category)} com oportunidade real.` : 'Oferta verificada para economizar.',
      price ? `Compre ${name} por R$ ${price}.` : `${name}.`,
      store ? `Loja parceira: ${store}.` : '',
      coupon ? `Aplique o cupom ${coupon}.` : '',
      discount > 0 ? `Aproveite ${discount}% OFF.` : '',
    ],
  ];
  const generatedDescription = descriptionTemplates[variant].filter(Boolean).join(' ');

  const seoDescription = truncateSmart(dbDescription || generatedDescription, 158);

  return {
    seo_title: seoTitle || truncateSmart(`${name} | Rede Brasil Ofertas`, 60),
    seo_description: seoDescription || truncateSmart(`${name}. Oferta na Rede Brasil Ofertas.`, 158),
    seo_template_version: `${SEO_TEMPLATE_VERSION}-${String.fromCharCode(97 + variant)}`,
  };
}

export function calculateSeoPriority(product = {}, stats = {}) {
  const views = Number(stats.views || 0);
  const clicks = Number(stats.clicks || 0);
  const ctr = Number(stats.ctr || 0);
  const trendScore = Number(stats.trend_score || 0);
  const missingTitle = !normalizeText(product.seo_title);
  const missingDescription = !normalizeText(product.seo_description);
  const missingSeoBoost = missingTitle || missingDescription ? 120 : 0;

  let ctrGapBoost = 0;
  if (views >= 50 && ctr > 0 && ctr < 0.012) ctrGapBoost = 80;
  else if (views >= 30 && ctr > 0 && ctr < 0.02) ctrGapBoost = 40;

  return Number((
    missingSeoBoost +
    Math.min(500, views * 0.3) +
    Math.min(500, clicks * 2.4) +
    Math.min(150, trendScore * 25) +
    ctrGapBoost
  ).toFixed(2));
}

export function hasMissingSeo(product = {}) {
  return !normalizeText(product.seo_title) || !normalizeText(product.seo_description);
}
