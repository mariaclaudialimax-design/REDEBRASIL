export const BOT_IMPORT_LIMITS = {
  shopee: {
    importPerRun: 150,
    maxPerCategoryPerRun: 25,
  },
  amazon: {
    importPerRun: 150,
    maxCategoriesPerRun: 10,
    maxPerCategoryPerRun: 25,
    maxCandidatesPerCategory: 100,
    maxPagesPerCategory: 5,
  },
  magalu: {
    importPerRun: 150,
    maxCategoriesPerRun: 10,
    maxPerCategoryPerRun: 25,
    maxCandidatesPerCategory: 100,
    maxPagesPerCategory: 8,
  },
  awin: {
    importBatchSize: 80,
    maxProductsPerAdvertiser: 60,
  },
};



export const DISPATCH_QUALITY_PROFILE = {
  targetPostsPerDay: 480,
  minimumDelayMinutes: 2,
  premiumThreshold: 75,
  okThreshold: 45,
};

const BRAND_PATTERNS = [
  /\b(apple|samsung|xiaomi|motorola|lg|dell|lenovo|asus|acer|hp|philips|sony|jbl|logitech|anker|kingston|sandisk)\b/i,
  /\b(nike|adidas|puma|olympikus|mizuno|fila|under armour|trifil|kolosh|havaianas)\b/i,
  /\b(natura|loreal|l'oréal|elseve|vichy|cerave|isdin|eudora|boticario|o boticario|victoria's secret)\b/i,
  /\b(mondial|arno|tramontina|brastemp|consul|electrolux|aramoveis|multimoveis|cosco|safety 1st)\b/i,
  /\b(motul|bosch|philco|britania|fischer)\b/i,
];

const LOW_SIGNAL_PATTERNS = [
  /\b(generic|generico|genérico|temporada de ofertas)\b/i,
  /\b(import|unissex|masculino|feminino)\b/i,
];

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getDiscountPercent(product = {}) {
  const price = Number(product.price || 0);
  const oldPrice = Number(product.old_price || 0);
  if (!(price > 0) || !(oldPrice > price)) return 0;
  return Math.round(((oldPrice - price) / oldPrice) * 100);
}

function hasKnownBrand(name = '') {
  return BRAND_PATTERNS.some((pattern) => pattern.test(name));
}

function getTitleQualityPenalty(name = '') {
  const normalized = normalizeText(name);
  if (!normalized) return 50;

  let penalty = 0;
  const tokens = normalized.split(' ').filter(Boolean);
  if (tokens.length < 3) penalty += 25;
  if (tokens.length > 22) penalty += 8;
  if (LOW_SIGNAL_PATTERNS.some((pattern) => pattern.test(normalized))) penalty += 14;
  if (/^[a-z0-9\s]{1,24}$/i.test(normalized) && tokens.length <= 3) penalty += 10;
  return penalty;
}

function getCategoryQualityBonus(product = {}) {
  const normalized = normalizeText(product.category);
  if (!normalized) return 0;
  if (['eletronicos', 'beleza e saude', 'moda e acessorios', 'bebes', 'automotivo'].includes(normalized)) return 6;
  return 3;
}

export function scoreDispatchProduct(product = {}) {
  const discountPercent = getDiscountPercent(product);
  const brandBonus = hasKnownBrand(product.name) ? 18 : 0;
  const titlePenalty = getTitleQualityPenalty(product.name);
  const imageBonus = product.image_url ? 8 : 0;
  const couponBonus = product.coupon_code ? 6 : 0;
  const categoryBonus = getCategoryQualityBonus(product);
  const freshnessBonus = 8;

  const score = Math.max(
    0,
    Math.min(
      100,
      discountPercent + brandBonus + imageBonus + couponBonus + categoryBonus + freshnessBonus - titlePenalty,
    ),
  );

  let tier = 'fallback';
  if (score >= DISPATCH_QUALITY_PROFILE.premiumThreshold) tier = 'premium';
  else if (score >= DISPATCH_QUALITY_PROFILE.okThreshold) tier = 'ok';

  return {
    score,
    tier,
    discountPercent,
    hasKnownBrand: brandBonus > 0,
  };
}
