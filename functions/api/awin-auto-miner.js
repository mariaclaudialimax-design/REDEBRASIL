import { createClient } from '@supabase/supabase-js';
import { runDispatchQueue } from './_dispatch-queue.js';
import { normalizeCategory, inferCategoryFromText } from './category-utils.js';
import { parseAllowedAwinAdvertisers } from './_awin.js';

const DEFAULT_IMPORT_BATCH_SIZE = 6;
const DEFAULT_MAX_PER_ADVERTISER = 30;
const DEFAULT_BLOCKED_KEYWORDS = [
  'cartao presente',
  'cartão presente',
  'gift card',
  'vale presente',
  'vale-compra',
  'vale compra',
];

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  if (!verifyCronSecret(request, env)) {
    return jsonResponse({ error: 'Não autorizado.' }, 401);
  }

  const awinToken = String(env.AWIN_API_TOKEN || '').trim();
  const publisherId = String(env.AWIN_PUBLISHER_ID || '').trim();
  const masterFeedListUrl = String(env.AWIN_MASTER_FEED_LIST_URL || '').trim();

  if (!awinToken || !publisherId || !masterFeedListUrl) {
    return jsonResponse({
      error: 'Variáveis AWIN ausentes. Configure AWIN_API_TOKEN, AWIN_PUBLISHER_ID e AWIN_MASTER_FEED_LIST_URL.',
    }, 500);
  }

  try {
    const urlObj = new URL(request.url);
    const baseUrl = (env.APP_URL || `${urlObj.protocol}//${urlObj.host}`).replace(/\/$/, '');
    const enableProductFeeds =
      String(env.AWIN_ENABLE_PRODUCT_FEEDS || 'false').toLowerCase() === 'true' ||
      urlObj.searchParams.get('products') === '1';
    const allowedAdvertisers = parseAllowedAdvertisers(env.AWIN_ALLOWED_ADVERTISERS);
    const maxPerAdvertiser = clampNumber(env.AWIN_MAX_PRODUCTS_PER_ADVERTISER, 1, 100, DEFAULT_MAX_PER_ADVERTISER);
    const batchSize = clampNumber(env.AWIN_IMPORT_BATCH_SIZE, 1, 30, DEFAULT_IMPORT_BATCH_SIZE);
    const blockedKeywords = parseBlockedKeywords(env.AWIN_BLOCKED_KEYWORDS);

    const progRes = await fetch(`https://api.awin.com/publishers/${publisherId}/programmes?relationship=joined`, {
      headers: { Authorization: `Bearer ${awinToken}` },
    });

    if (!progRes.ok) {
      return jsonResponse({ error: 'Erro ao conectar à Awin API para buscar anunciantes.' }, 500);
    }

    const programmes = await progRes.json();
    if (!Array.isArray(programmes) || !programmes.length) {
      return jsonResponse({ message: 'Nenhum parceiro Awin encontrado na conta.' });
    }

    const joinedAdvertiserIds = new Set(programmes.map((prog) => Number(prog?.id)).filter((id) => Number.isFinite(id)));
    const selectableAdvertisers = Object.entries(allowedAdvertisers)
      .map(([id, info]) => ({ id: Number(id), ...info }))
      .filter((entry) => joinedAdvertiserIds.has(entry.id));

    if (!selectableAdvertisers.length) {
      return jsonResponse({ message: 'Nenhum anunciante-alvo da Awin está aprovado na conta.' });
    }

    const selectableAdvertiserIds = selectableAdvertisers.map((entry) => entry.id);
    const advertiserById = new Map(selectableAdvertisers.map((entry) => [entry.id, entry]));

    const promotions = await fetchAwinPromotions({
      awinToken,
      publisherId,
      advertiserIds: selectableAdvertiserIds,
      updatedSinceHours: clampNumber(env.AWIN_PROMOTIONS_LOOKBACK_HOURS, 1, 720, 72),
    });
    const importedCoupons = await saveAwinCoupons({
      supabase,
      promotions,
      advertiserById,
      blockedKeywords,
    });

    const saveResults = [];
    let importedCount = 0;

    if (enableProductFeeds) {
      const feeds = await fetchAwinFeedList(masterFeedListUrl);
      const feedByAdvertiser = new Map(feeds.map((feed) => [feed.advertiserId, feed.downloadUrl]));
      const selectedFeeds = selectableAdvertisers.filter((adv) => feedByAdvertiser.has(adv.id));

      for (const advertiser of selectedFeeds) {
        const feedUrl = feedByAdvertiser.get(advertiser.id);
        if (!feedUrl) continue;

        const feedText = await fetchTextWithGzipSupport(feedUrl, {
          'Accept-Encoding': 'gzip',
        });
        const records = parseCsvRows(feedText);
        if (records.length <= 1) continue;

        const [header, ...rows] = records;
        const map = buildProductColumnMap(header);
        if (map.name < 0 || map.price < 0 || map.deepLink < 0) continue;

        const candidates = [];
        for (const row of rows) {
          if (!Array.isArray(row) || row.length === 0) continue;

          const name = safeCell(row, map.name);
          const price = parsePrice(safeCell(row, map.price));
          const oldPrice = map.oldPrice >= 0 ? parsePrice(safeCell(row, map.oldPrice)) : 0;
          const deepLink = safeCell(row, map.deepLink);
          const merchantUrl = map.merchantUrl >= 0 ? safeCell(row, map.merchantUrl) : '';
          const imageUrl = map.image >= 0 ? safeCell(row, map.image) : null;
          const currency = map.currency >= 0 ? safeCell(row, map.currency) : 'BRL';
          const awProductId = map.awProductId >= 0 ? safeCell(row, map.awProductId) : '';
          const merchantProductId = map.merchantProductId >= 0 ? safeCell(row, map.merchantProductId) : '';
          const sanitizedName = sanitizeAwinText(name);
          if (!sanitizedName || !deepLink || !price) continue;
          if (containsBlockedKeyword(`${sanitizedName} ${safeCell(row, map.deepLink)}`, blockedKeywords)) continue;

          const destinationUrl = merchantUrl || deepLink;
          const resolvedOldPrice = oldPrice && oldPrice > price ? oldPrice : null;

          candidates.push({
            name: sanitizedName.slice(0, 150),
            slug: generateSlug(sanitizedName),
            image_url: imageUrl || null,
            price,
            old_price: resolvedOldPrice,
            affiliate_url: deepLink,
            product_link: destinationUrl,
            platform: advertiser.platform,
            category: normalizeCategory(advertiser.defaultCategory) || inferCategoryFromText(sanitizedName) || advertiser.defaultCategory,
            description: `Produto importado automaticamente via catalogo Awin (${advertiser.name}).`,
            source_network: 'awin',
            awin_advertiser_id: advertiser.id,
            awin_product_id: awProductId || null,
            awin_merchant_product_id: merchantProductId || null,
            awin_destination_url: destinationUrl,
            awin_tracking_url: deepLink,
            awin_currency: currency || 'BRL',
            awin_last_imported_at: new Date().toISOString(),
          });
        }

        const uniqueCandidates = dedupeByProductLink(candidates).slice(0, maxPerAdvertiser);
        const importedForAdvertiser = await saveAwinProducts({
          supabase,
          baseUrl,
          batchSize,
          products: uniqueCandidates,
        });

        importedCount += importedForAdvertiser.length;
        saveResults.push({
          advertiser_id: advertiser.id,
          advertiser_name: advertiser.name,
          feed_url: feedUrl,
          imported_count: importedForAdvertiser.length,
          imported_preview: importedForAdvertiser.slice(0, 10),
        });
      }
    }

    if (!importedCount && !importedCoupons.length) {
      return jsonResponse({
        success: true,
        message: 'Sem novos produtos ou cupons Awin para importar neste ciclo.',
        imported_products_count: 0,
        imported_coupons_count: 0,
        advertisers: saveResults,
      });
    }

    const dispatchResult = await runDispatchQueue(env, { limit: 20 }).catch((err) => ({
      success: false,
      error: err.message,
    }));

    return jsonResponse({
      success: true,
      imported_products_count: importedCount,
      imported_coupons_count: importedCoupons.length,
      product_feed_enabled: enableProductFeeds,
      imported_coupons_preview: importedCoupons.slice(0, 10),
      advertisers: saveResults,
      dispatch: dispatchResult,
    });
  } catch (err) {
    console.error('[Awin AutoBot Error]', err);
    const errorMessage = err?.message || err?.cause?.message || 'Falha no minerador Awin.';
    return jsonResponse({ error: errorMessage }, 500);
  }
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

function parseAllowedAdvertisers(rawValue) {
  return parseAllowedAwinAdvertisers(rawValue);
}

function parseBlockedKeywords(rawValue) {
  const raw = String(rawValue || '').trim();
  if (!raw) return DEFAULT_BLOCKED_KEYWORDS;
  const tokens = raw
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean);
  return tokens.length ? tokens : DEFAULT_BLOCKED_KEYWORDS;
}

async function fetchAwinFeedList(feedListUrl) {
  const csvText = await fetchTextWithGzipSupport(feedListUrl);
  const rows = parseCsvRows(csvText);
  if (rows.length <= 1) return [];

  const feeds = [];
  const [, ...dataRows] = rows;
  for (const row of dataRows) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const advertiserId = Number(safeCell(row, 0));
    const downloadUrl = row.find((cell) => /^https?:\/\//i.test(String(cell || '').trim()));
    if (!Number.isFinite(advertiserId) || !downloadUrl) continue;
    feeds.push({ advertiserId, downloadUrl: String(downloadUrl).trim() });
  }
  return feeds;
}

async function fetchAwinPromotions({ awinToken, publisherId, advertiserIds, updatedSinceHours = 72 }) {
  const allPromotions = [];
  const pageSize = 100;
  const maxPages = 5;
  const updatedSince = new Date(Date.now() - updatedSinceHours * 60 * 60 * 1000).toISOString();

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
      throw new Error(`Falha ao buscar promoções Awin (${response.status})`);
    }

    const payload = await response.json();
    const data = Array.isArray(payload?.data) ? payload.data : [];
    allPromotions.push(...data);
    if (data.length < pageSize) break;
  }

  return allPromotions;
}

function buildCouponCode(rawPromotion) {
  const isVoucher = String(rawPromotion?.type || '').toLowerCase() === 'voucher';
  const voucherCode = sanitizeAwinText(rawPromotion?.voucher?.code || rawPromotion?.voucherCode || '');
  if (isVoucher && voucherCode) {
    return voucherCode.slice(0, 80);
  }
  return 'ATIVAR OFERTA';
}

async function saveAwinCoupons({ supabase, promotions, advertiserById, blockedKeywords }) {
  if (!promotions.length) return [];

  const mapped = promotions
    .map((promotion) => {
      const advertiserId = Number(promotion?.advertiser?.id);
      const advertiser = advertiserById.get(advertiserId);
      if (!advertiser) return null;

      const trackingUrl = String(promotion?.urlTracking || promotion?.url || '').trim();
      const destinationUrl = String(promotion?.url || promotion?.landingPageUrl || '').trim() || trackingUrl;
      if (!trackingUrl) return null;

      const title = sanitizeAwinText(String(promotion?.title || `Oferta ${advertiser.platform}`));
      const description = sanitizeAwinText(String(promotion?.description || promotion?.terms || ''));
      if (!title) return null;
      if (containsBlockedKeyword(`${title} ${description}`, blockedKeywords)) return null;

      return {
        title: title.slice(0, 150),
        code: buildCouponCode(promotion),
        description: buildCouponDescription(description, promotion?.terms),
        discount_value: buildCouponBenefit(title, description, promotion?.type),
        store: advertiser.platform,
        platform: advertiser.platform,
        affiliate_url: trackingUrl,
        source_network: 'awin',
        awin_advertiser_id: advertiserId,
        awin_promotion_id: String(promotion?.id || promotion?.promotionId || '').trim() || null,
        awin_destination_url: destinationUrl,
        awin_tracking_url: trackingUrl,
        awin_type: String(promotion?.type || '').trim() || null,
        awin_exclusive: Boolean(promotion?.voucher?.exclusive || promotion?.exclusive || false),
        awin_attributable: Boolean(promotion?.voucher?.attributable || promotion?.attributable || false),
        awin_updated_at: promotion?.lastUpdated || promotion?.updatedAt || promotion?.endDate || null,
        expiry_date: promotion?.endDate || null,
      };
    })
    .filter(Boolean);

  const deduped = [];
  const seenKeys = new Set();
  for (const coupon of mapped) {
    const key = String(coupon.awin_promotion_id || coupon.affiliate_url || '').trim();
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    deduped.push(coupon);
  }

  if (!deduped.length) return [];

  const { data: existing, error: existingError } = await supabase
    .from('coupons')
    .select('affiliate_url,awin_promotion_id');
  if (existingError) throw existingError;

  const existingSet = new Set(
    (existing || []).map((row) => String(row.awin_promotion_id || row.affiliate_url || '').trim()).filter(Boolean),
  );
  const toInsert = deduped.filter((coupon) => !existingSet.has(String(coupon.awin_promotion_id || coupon.affiliate_url || '').trim()));
  if (!toInsert.length) return [];

  const { data: inserted, error: insertError } = await supabase
    .from('coupons')
    .insert(toInsert)
    .select('id,title,platform,store,code,affiliate_url,expiry_date,awin_promotion_id');

  if (insertError) throw insertError;
  return inserted || [];
}

function buildCouponDescription(description, terms) {
  const base = sanitizeAwinText(description || '');
  if (base) return base.slice(0, 240);
  const fallback = sanitizeAwinText(terms || '');
  return fallback ? fallback.slice(0, 240) : null;
}

function buildCouponBenefit(title, description, type) {
  const text = `${sanitizeAwinText(title || '')} ${sanitizeAwinText(description || '')}`.toLowerCase();
  const percentMatch = text.match(/(\d{1,2}|\d{1,3})\s?%/);
  if (percentMatch) return `Até ${percentMatch[1]}% OFF`;
  const moneyMatch = text.match(/r\$\s?(\d+[.,]?\d{0,2})/i);
  if (moneyMatch) return `Economize R$ ${moneyMatch[1]}`;
  return String(type || '').toLowerCase() === 'voucher' ? 'Cupom aplicado no checkout' : 'Oferta ativa';
}

async function fetchTextWithGzipSupport(url, headers = {}) {
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Falha no download AWIN (${response.status})`);
  }

  const encoding = String(response.headers.get('content-encoding') || '').toLowerCase();
  const contentType = String(response.headers.get('content-type') || '').toLowerCase();
  const isGzip =
    encoding.includes('gzip') ||
    contentType.includes('application/gzip') ||
    contentType.includes('application/x-gzip');
  if (!isGzip) {
    return response.text();
  }

  if (typeof DecompressionStream === 'undefined' || !response.body) {
    return response.text();
  }

  const fallbackResponse = response.clone();
  try {
    const decompressed = response.body.pipeThrough(new DecompressionStream('gzip'));
    return await new Response(decompressed).text();
  } catch (_error) {
    return fallbackResponse.text();
  }
}

function parseCsvRows(rawCsv) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < rawCsv.length; i += 1) {
    const ch = rawCsv[i];
    const next = rawCsv[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (ch === ',' && !inQuotes) {
      row.push(cell.trim());
      cell = '';
      continue;
    }

    if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell.trim());
      rows.push(row.map(unquoteCsv));
      row = [];
      cell = '';
      continue;
    }

    cell += ch;
  }

  if (cell.length || row.length) {
    row.push(cell.trim());
    rows.push(row.map(unquoteCsv));
  }

  return rows.filter((parsedRow) => parsedRow.some((value) => String(value || '').trim().length));
}

function unquoteCsv(value) {
  const input = String(value || '').trim();
  if (input.startsWith('"') && input.endsWith('"')) {
    return input.slice(1, -1).replace(/""/g, '"').trim();
  }
  return input;
}

function normalizeHeader(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function buildProductColumnMap(headerRow) {
  const normalizedHeaders = (headerRow || []).map(normalizeHeader);
  return {
    name: findHeaderIndex(normalizedHeaders, ['product_name', 'productname', 'name', 'title']),
    price: findHeaderIndex(normalizedHeaders, ['search_price', 'price', 'merchant_price', 'current_price']),
    oldPrice: findHeaderIndex(normalizedHeaders, ['rrp_price', 'recommended_price', 'retail_price', 'original_price', 'was_price']),
    deepLink: findHeaderIndex(normalizedHeaders, ['aw_deep_link', 'deep_link', 'merchant_deep_link', 'product_url', 'url']),
    merchantUrl: findHeaderIndex(normalizedHeaders, ['merchant_deep_link', 'product_url', 'merchant_url', 'url']),
    image: findHeaderIndex(normalizedHeaders, ['aw_image_url', 'image_url', 'merchant_image_url', 'image', 'imageurl']),
    currency: findHeaderIndex(normalizedHeaders, ['currency', 'currency_code']),
    awProductId: findHeaderIndex(normalizedHeaders, ['aw_product_id', 'product_id', 'awproductid']),
    merchantProductId: findHeaderIndex(normalizedHeaders, ['merchant_product_id', 'merchantproductid', 'sku', 'ean']),
  };
}

function findHeaderIndex(headers, candidates) {
  for (const candidate of candidates) {
    const index = headers.indexOf(candidate);
    if (index >= 0) return index;
  }
  return -1;
}

function safeCell(row, index) {
  if (index < 0 || index >= row.length) return '';
  return String(row[index] || '').trim();
}

function parsePrice(rawValue) {
  const value = String(rawValue || '').trim();
  if (!value) return 0;

  const digits = value.replace(/[^0-9.,]/g, '');
  if (!digits) return 0;

  if (digits.includes(',') && digits.includes('.')) {
    return Number.parseFloat(digits.replace(/\./g, '').replace(',', '.'));
  }
  if (digits.includes(',')) {
    return Number.parseFloat(digits.replace(',', '.'));
  }
  return Number.parseFloat(digits);
}

function decodeHtmlEntities(value) {
  return String(value || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code) || 0));
}

function fixMojibake(value) {
  const input = String(value || '');
  if (!/[ÃÂ]/.test(input)) return input;
  try {
    const bytes = Uint8Array.from(Array.from(input).map((ch) => ch.charCodeAt(0) & 0xff));
    const decoded = new TextDecoder('utf-8').decode(bytes);
    if (decoded && !decoded.includes('�')) return decoded;
    return decoded || input;
  } catch (_error) {
    return input;
  }
}

function sanitizeAwinText(value) {
  return fixMojibake(decodeHtmlEntities(value))
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeForMatch(value) {
  return sanitizeAwinText(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function containsBlockedKeyword(text, blockedKeywords) {
  const hay = normalizeForMatch(text);
  if (!hay) return false;
  for (const keyword of blockedKeywords || []) {
    const needle = normalizeForMatch(keyword);
    if (needle && hay.includes(needle)) return true;
  }
  return false;
}

function generateSlug(text) {
  return (
    String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 80) +
    '-' +
    Math.random().toString(36).slice(2, 7)
  );
}

function dedupeByProductLink(products) {
  const seen = new Set();
  const deduped = [];
  for (const product of products) {
    const key = String(product?.awin_product_id || product?.awin_merchant_product_id || product?.product_link || '').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(product);
  }
  return deduped;
}

function canonicalProductKey(product) {
  const normalizedName = normalizeForMatch(product?.name || '');
  const normalizedPlatform = normalizeForMatch(product?.platform || '');
  const normalizedImage = String(product?.image_url || '')
    .trim()
    .toLowerCase()
    .replace(/\?.*$/, '');
  const normalizedPrice = Number(product?.price || 0).toFixed(2);
  const awinProductId = String(product?.awin_product_id || product?.awin_merchant_product_id || '').trim();
  return `${normalizedPlatform}|${awinProductId}|${normalizedName}|${normalizedPrice}|${normalizedImage}`;
}

function dedupeByCanonicalKey(products) {
  const seen = new Set();
  const deduped = [];
  for (const product of products) {
    const key = canonicalProductKey(product);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(product);
  }
  return deduped;
}

async function saveAwinProducts({ supabase, baseUrl, batchSize, products }) {
  const saved = [];
  if (!products.length) return saved;

  const uniqueByCanonical = dedupeByCanonicalKey(products);
  const {
    data: recentProducts,
    error: recentProductsError,
  } = await supabase
    .from('products')
    .select('id,name,platform,price,image_url,product_link,awin_product_id,awin_merchant_product_id,created_at')
    .in('platform', Array.from(new Set(uniqueByCanonical.map((entry) => entry.platform))))
    .gte('created_at', new Date(Date.now() - 1000 * 60 * 60 * 24 * 14).toISOString())
    .order('created_at', { ascending: false })
    .limit(5000);

  if (recentProductsError) {
    throw recentProductsError;
  }

  const existingCanonicalKeys = new Set((recentProducts || []).map((entry) => canonicalProductKey(entry)));
  const filteredProducts = uniqueByCanonical.filter((entry) => !existingCanonicalKeys.has(canonicalProductKey(entry)));
  if (!filteredProducts.length) return saved;

  for (let i = 0; i < filteredProducts.length; i += batchSize) {
    const batch = filteredProducts.slice(i, i + batchSize);
    const links = batch.map((product) => product.product_link);
    const { data: existing, error: existingError } = await supabase
      .from('products')
      .select('product_link')
      .in('product_link', links);

    if (existingError) {
      throw existingError;
    }

    const existingSet = new Set((existing || []).map((row) => row.product_link));
    const toInsert = batch.filter((product) => !existingSet.has(product.product_link));
    if (!toInsert.length) continue;

    const { data: inserted, error: insertError } = await supabase
      .from('products')
      .insert(toInsert)
      .select('id,name,product_link,platform,category,price');

    if (insertError) {
      throw insertError;
    }

    for (const row of inserted || []) {
      saved.push({
        id: row.id,
        name: row.name,
        platform: row.platform,
        category: row.category,
        price: row.price,
        product_link: row.product_link,
        product_url: `${baseUrl}/${row.id}`,
      });
    }
  }

  return saved;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
