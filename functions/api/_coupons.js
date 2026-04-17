function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function slugify(value) {
  return normalizeText(value)
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function isCodeCoupon(code) {
  const normalized = String(code || '').trim().toUpperCase();
  return normalized.length > 0 && normalized !== 'ATIVAR OFERTA';
}

export function couponTypeFromCode(code) {
  return isCodeCoupon(code) ? 'coupon' : 'offer';
}

export function buildCouponSlug(coupon) {
  const explicit = String(coupon?.slug || '').trim();
  if (explicit) return explicit;

  const title = String(coupon?.title || coupon?.description || '').trim();
  const store = String(coupon?.store || coupon?.platform || 'cupom').trim();
  const base = slugify(`${store} ${title || coupon?.code || 'oferta'}`) || 'cupom-oferta';
  const idTail = String(coupon?.id || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 10)
    .toLowerCase();

  return idTail ? `${base}-${idTail}` : base;
}

export function buildCouponSeoTitle(coupon) {
  const title = String(coupon?.title || 'Cupom de desconto').trim();
  const store = String(coupon?.store || coupon?.platform || '').trim();
  const code = String(coupon?.code || '').trim();

  if (isCodeCoupon(code) && store) {
    return `${title} | Cupom ${code} na ${store}`;
  }
  if (store) return `${title} | Ofertas e cupons ${store}`;
  return `${title} | Cupons e ofertas`;
}

export function buildCouponSeoDescription(coupon) {
  const title = String(coupon?.title || 'Cupom de desconto').trim();
  const store = String(coupon?.store || coupon?.platform || 'loja parceira').trim();
  const code = String(coupon?.code || '').trim();
  const benefit = String(coupon?.discount_value || '').trim();

  const parts = [
    `${title}.`,
    isCodeCoupon(code) ? `Use o cupom ${code} no checkout da ${store}.` : `Ative a oferta na ${store}.`,
    benefit ? `Beneficio: ${benefit}.` : '',
    'Acesse ofertas atualizadas e economize com links oficiais.',
  ].filter(Boolean);

  return parts.join(' ');
}
