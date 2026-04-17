import { parseAllowedAwinAdvertisers } from './_awin.js';
import {
  buildCouponSeoDescription,
  buildCouponSeoTitle,
  buildCouponSlug,
  couponTypeFromCode,
  isCodeCoupon,
} from './_coupons.js';

const TABLE_COLUMNS_CACHE = new Map();

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function verifyCronSecret(request, env) {
  const required = String(env.CRON_SECRET || '').trim();
  if (!required) return true;
  const providedCron = String(request.headers.get('x-cron-secret') || '').trim();
  const providedInternal = String(request.headers.get('x-internal-token') || '').trim();
  return providedCron === required || providedInternal === required;
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function sanitizeText(value, max = 240) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, max);
}

function stableHash(value) {
  const input = String(value || '');
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

function hasBlockedKeyword(text, blockedKeywords = []) {
  const source = String(text || '').toLowerCase();
  return blockedKeywords.some((keyword) => source.includes(String(keyword || '').toLowerCase()));
}

function parseBlockedKeywords(raw) {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((item) => sanitizeText(item, 120).toLowerCase())
    .filter(Boolean);
}

function buildAwinCouponCode(promotion) {
  const type = String(promotion?.type || '').toLowerCase();
  const voucherCode = sanitizeText(promotion?.voucher?.code || promotion?.voucherCode || '', 80);
  if (type === 'voucher' && voucherCode) return voucherCode;
  return 'ATIVAR OFERTA';
}

function buildAwinBenefit(title, description) {
  const text = `${title} ${description}`.toLowerCase();
  const percentMatch = text.match(/(\d{1,3})\s?%/);
  if (percentMatch) return `Ate ${percentMatch[1]}% OFF`;
  const moneyMatch = text.match(/r\$\s?(\d+[.,]?\d{0,2})/i);
  if (moneyMatch) return `Economize R$ ${moneyMatch[1]}`;
  return null;
}

async function getTableColumns(db, table) {
  if (TABLE_COLUMNS_CACHE.has(table)) return TABLE_COLUMNS_CACHE.get(table);
  const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
  const columns = new Set((results || []).map((row) => row.name));
  TABLE_COLUMNS_CACHE.set(table, columns);
  return columns;
}

async function upsertCoupon(db, columns, rawRow) {
  const row = { ...rawRow };
  if (columns.has('slug') && !row.slug) row.slug = buildCouponSlug(row);
  if (columns.has('coupon_type') && !row.coupon_type) row.coupon_type = couponTypeFromCode(row.code);
  if (columns.has('seo_title') && !row.seo_title) row.seo_title = buildCouponSeoTitle(row);
  if (columns.has('seo_description') && !row.seo_description) row.seo_description = buildCouponSeoDescription(row);
  if (columns.has('is_active') && row.is_active === undefined) row.is_active = 1;
  if (columns.has('updated_at')) row.updated_at = new Date().toISOString();
  if (columns.has('created_at') && !row.created_at) row.created_at = new Date().toISOString();

  const keys = Object.keys(row).filter((key) => columns.has(key));
  if (!keys.length || !keys.includes('id')) return false;

  const placeholders = keys.map(() => '?').join(', ');
  const updateKeys = keys.filter((key) => key !== 'id' && key !== 'created_at');
  const updateSql = updateKeys.map((key) => `${key}=excluded.${key}`).join(', ');
  const sql = `
    INSERT INTO coupons (${keys.join(', ')})
    VALUES (${placeholders})
    ON CONFLICT(id) DO UPDATE SET ${updateSql}
  `;

  await db.prepare(sql).bind(...keys.map((key) => row[key] ?? null)).run();
  return true;
}

async function fetchJoinedAdvertisers({ awinToken, publisherId }) {
  const response = await fetch(`https://api.awin.com/publishers/${publisherId}/programmes?relationship=joined`, {
    headers: { Authorization: `Bearer ${awinToken}` },
  });

  if (!response.ok) {
    throw new Error(`Falha ao buscar anunciantes AWIN (${response.status})`);
  }

  const payload = await response.json().catch(() => []);
  return Array.isArray(payload) ? payload : [];
}

async function fetchAwinPromotions({ awinToken, publisherId, advertiserIds, lookbackHours }) {
  if (!advertiserIds.length) return [];

  const allPromotions = [];
  const pageSize = 100;
  const maxPages = 6;
  const updatedSince = new Date(Date.now() - lookbackHours * 60 * 60 * 1000).toISOString();

  for (let page = 1; page <= maxPages; page += 1) {
    const response = await fetch(`https://api.awin.com/publisher/${publisherId}/promotions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${awinToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        filters: {
          advertiserIds,
          membership: 'joined',
          status: 'active',
          type: 'all',
          updatedSince,
        },
        pagination: { page, pageSize },
      }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`Falha ao buscar promocoes AWIN (${response.status}): ${text.slice(0, 120)}`);
    }

    const payload = await response.json().catch(() => ({}));
    const data = Array.isArray(payload?.data) ? payload.data : [];
    allPromotions.push(...data);
    if (data.length < pageSize) break;
  }

  return allPromotions;
}

async function syncAwinCoupons({ db, env, columns, blockedKeywords }) {
  const awinToken = String(env.AWIN_API_TOKEN || '').trim();
  const publisherId = String(env.AWIN_PUBLISHER_ID || '').trim();
  if (!awinToken || !publisherId) {
    return { enabled: false, scanned: 0, upserted: 0 };
  }

  const lookbackHours = clampNumber(env.AWIN_PROMOTIONS_LOOKBACK_HOURS, 1, 720, 96);
  const joinedProgrammes = await fetchJoinedAdvertisers({ awinToken, publisherId });
  const joinedIds = new Set(joinedProgrammes.map((item) => Number(item?.id)).filter((id) => Number.isFinite(id)));
  const allowed = parseAllowedAwinAdvertisers(env.AWIN_ALLOWED_ADVERTISERS);
  const allowedIds = Object.keys(allowed).map((id) => Number(id)).filter((id) => joinedIds.has(id));
  if (!allowedIds.length) {
    return { enabled: true, scanned: 0, upserted: 0 };
  }

  const advertiserById = new Map(
    Object.entries(allowed).map(([id, info]) => [Number(id), info]),
  );

  const promotions = await fetchAwinPromotions({
    awinToken,
    publisherId,
    advertiserIds: allowedIds,
    lookbackHours,
  });

  let upserted = 0;
  for (const promotion of promotions) {
    const advertiserId = Number(promotion?.advertiser?.id);
    const advertiser = advertiserById.get(advertiserId);
    if (!advertiser) continue;

    const trackingUrl = String(promotion?.urlTracking || promotion?.url || '').trim();
    const destinationUrl = String(promotion?.url || promotion?.landingPageUrl || trackingUrl).trim();
    if (!trackingUrl) continue;

    const title = sanitizeText(promotion?.title || `Oferta ${advertiser.platform}`, 170);
    const description = sanitizeText(promotion?.description || promotion?.terms || '', 300);
    if (!title) continue;
    if (hasBlockedKeyword(`${title} ${description}`, blockedKeywords)) continue;

    const code = buildAwinCouponCode(promotion);
    const promotionId = String(promotion?.id || promotion?.promotionId || '').trim();
    const id = promotionId
      ? `awin_coupon_${promotionId}`
      : `awin_coupon_${stableHash(`${advertiserId}:${trackingUrl}`)}`;

    const row = {
      id,
      title,
      description,
      code,
      discount_value: buildAwinBenefit(title, description),
      store: advertiser.platform || advertiser.name || 'Awin',
      platform: advertiser.platform || advertiser.name || 'Awin',
      affiliate_url: trackingUrl,
      source_network: 'awin',
      awin_advertiser_id: advertiserId || null,
      awin_promotion_id: promotionId || null,
      awin_destination_url: destinationUrl || null,
      awin_tracking_url: trackingUrl,
      awin_type: sanitizeText(promotion?.type || '', 40) || null,
      awin_exclusive: promotion?.voucher?.exclusive ? 1 : 0,
      awin_attributable: promotion?.voucher?.attributable ? 1 : 0,
      awin_updated_at: promotion?.lastUpdated || promotion?.updatedAt || null,
      expiry_date: promotion?.endDate || null,
      coupon_type: couponTypeFromCode(code),
      is_active: 1,
      slug: buildCouponSlug({
        id,
        title,
        store: advertiser.platform || advertiser.name || 'Awin',
      }),
    };

    const ok = await upsertCoupon(db, columns, row);
    if (ok) upserted += 1;
  }

  return {
    enabled: true,
    scanned: promotions.length,
    upserted,
  };
}

async function syncProductCoupons({ db, columns, limit }) {
  const { results } = await db.prepare(`
    SELECT id, name, platform, source_network, coupon_code, affiliate_url, product_link, description, price, old_price, updated_at, created_at
    FROM products
    WHERE is_public = 1
      AND is_archived = 0
      AND coupon_code IS NOT NULL
      AND TRIM(coupon_code) <> ''
      AND UPPER(TRIM(coupon_code)) <> 'ATIVAR OFERTA'
      AND (affiliate_url IS NOT NULL AND TRIM(affiliate_url) <> '')
    ORDER BY updated_at DESC, created_at DESC
    LIMIT ?
  `).bind(limit).all();

  const products = Array.isArray(results) ? results : [];
  let upserted = 0;

  for (const product of products) {
    const platform = sanitizeText(product.platform || 'Loja parceira', 60);
    const code = sanitizeText(product.coupon_code || '', 80);
    if (!isCodeCoupon(code)) continue;

    const title = sanitizeText(`Cupom ${platform}: ${product.name}`, 170);
    const description = sanitizeText(product.description || `Use o cupom ${code} e aproveite esta oferta na ${platform}.`, 300);
    const price = Number(product.price || 0);
    const oldPrice = Number(product.old_price || 0);
    const discountValue = oldPrice > price && oldPrice > 0
      ? `Ate ${Math.round((1 - price / oldPrice) * 100)}% OFF`
      : null;

    const id = `product_coupon_${product.id}`;
    const row = {
      id,
      title,
      description,
      code,
      discount_value: discountValue,
      store: platform,
      platform,
      affiliate_url: sanitizeText(product.affiliate_url || product.product_link || '', 1200),
      source_network: sanitizeText(product.source_network || platform.toLowerCase(), 40),
      expiry_date: null,
      coupon_type: 'coupon',
      is_active: 1,
      slug: buildCouponSlug({
        id,
        title,
        store: platform,
      }),
      updated_at: product.updated_at || product.created_at || new Date().toISOString(),
    };

    const ok = await upsertCoupon(db, columns, row);
    if (ok) upserted += 1;
  }

  return {
    scanned: products.length,
    upserted,
  };
}

async function deactivateExpiredCoupons(db, columns) {
  if (!columns.has('expiry_date') || !columns.has('is_active')) return 0;
  const { meta } = await db.prepare(`
    UPDATE coupons
    SET is_active = 0
    WHERE is_active = 1
      AND expiry_date IS NOT NULL
      AND TRIM(expiry_date) <> ''
      AND datetime(expiry_date) < datetime('now', '-3 hours')
  `).run();
  return Number(meta?.changes || 0);
}

export async function onRequestPost(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return jsonResponse({ error: 'DB connection missing' }, 500);
  if (!verifyCronSecret(request, env)) return jsonResponse({ error: 'Unauthorized' }, 401);

  try {
    const url = new URL(request.url);
    const blockedKeywords = parseBlockedKeywords(env.AWIN_BLOCKED_KEYWORDS);
    const columns = await getTableColumns(db, 'coupons');
    const productLimit = clampNumber(
      url.searchParams.get('product_limit') || env.COUPON_SYNC_PRODUCT_LIMIT,
      10,
      1500,
      500,
    );

    const [awinSync, productSync] = await Promise.all([
      syncAwinCoupons({ db, env, columns, blockedKeywords }).catch((error) => ({
        enabled: true,
        scanned: 0,
        upserted: 0,
        error: String(error?.message || error),
      })),
      syncProductCoupons({ db, columns, limit: productLimit }),
    ]);

    const expiredDeactivated = await deactivateExpiredCoupons(db, columns);

    return jsonResponse({
      success: true,
      awin: awinSync,
      products: productSync,
      expired_deactivated: expiredDeactivated,
      total_upserted: Number(awinSync?.upserted || 0) + Number(productSync?.upserted || 0),
    });
  } catch (error) {
    console.error('[coupons-sync] error:', error);
    return jsonResponse({ error: error.message || 'Coupons sync failed' }, 500);
  }
}
