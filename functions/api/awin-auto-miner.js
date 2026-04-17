
import { runDispatchQueue } from './_dispatch-queue.js';
import { normalizeCategory, inferCategoryFromText } from './category-utils.js';
import { parseAllowedAwinAdvertisers } from './_awin.js';
import { bumpProductsCacheVersion } from './cache-utils.js';
import { BOT_IMPORT_LIMITS } from './automation-profiles.js';

const DEFAULT_IMPORT_BATCH_SIZE = BOT_IMPORT_LIMITS.awin.importBatchSize;
const DEFAULT_MAX_PER_ADVERTISER = BOT_IMPORT_LIMITS.awin.maxProductsPerAdvertiser;
const DEFAULT_FEED_CANDIDATE_MULTIPLIER = 4;
const DEFAULT_AWIN_QUARANTINE_MINUTES = 180;
const DEFAULT_AWIN_MAX_FEED_BYTES = 4_500_000;
const DEFAULT_AWIN_MAX_FEED_ROWS = 1200;
const DEFAULT_AWIN_MAX_FETCH_MS = 15000;
const DEFAULT_BLOCKED_KEYWORDS = [
  'cartao presente',
  'cart�o presente',
  'gift card',
  'vale presente',
  'vale-compra',
  'vale compra',
];

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;

  if (!verifyCronSecret(request, env)) {
    return jsonResponse({ error: 'N�o autorizado.' }, 401);
  }

  const awinToken = String(env.AWIN_API_TOKEN || '').trim();
  const publisherId = String(env.AWIN_PUBLISHER_ID || '').trim();
  const masterFeedListUrl = String(env.AWIN_MASTER_FEED_LIST_URL || '').trim();

  if (!awinToken || !publisherId || !masterFeedListUrl) {
    return jsonResponse({
      error: 'Vari�veis AWIN ausentes. Configure AWIN_API_TOKEN, AWIN_PUBLISHER_ID e AWIN_MASTER_FEED_LIST_URL.',
    }, 500);
  }

  try {
    const urlObj = new URL(request.url);
    const baseUrl = (env.APP_URL || `${urlObj.protocol}//${urlObj.host}`).replace(/\/$/, '');
    const shouldDispatch = urlObj.searchParams.get('dispatch') !== '0';
    const config = await db.prepare("SELECT * FROM automation_settings WHERE id = 'awin_bot'").first();
    const configError = null;

    if (configError) {
      throw configError;
    }

    const awinConfig = {
      is_active: config?.is_active ?? true,
      interval_min: Number(config?.interval_min || 10),
      categories: Array.isArray(config?.categories) ? config.categories : [],
      post_whatsapp: config?.post_whatsapp ?? false,
      post_telegram: config?.post_telegram ?? false,
      last_run: config?.last_run || null,
    };

    if (!awinConfig.is_active) {
      return jsonResponse({ message: 'Automa��o AWIN desativada no painel.' }, 200);
    }

    const now = new Date();
    const lastRun = awinConfig.last_run ? new Date(awinConfig.last_run) : new Date(0);
    const diffMin = (now - lastRun) / (1000 * 60);

    if (diffMin < awinConfig.interval_min) {
      return jsonResponse({ message: `Ainda no intervalo. Faltam ${Math.round(awinConfig.interval_min - diffMin)} min.` }, 200);
    }

    const enableProductFeeds =
      urlObj.searchParams.get('products') === '1' ||
      String(env.AWIN_ENABLE_PRODUCT_FEEDS || 'false').toLowerCase() === 'true';
    const allowedAdvertisers = parseAllowedAdvertisers(env.AWIN_ALLOWED_ADVERTISERS);
    const maxPerAdvertiser = clampNumber(env.AWIN_MAX_PRODUCTS_PER_ADVERTISER, 1, 100, DEFAULT_MAX_PER_ADVERTISER);
    const batchSize = clampNumber(env.AWIN_IMPORT_BATCH_SIZE, 1, 30, DEFAULT_IMPORT_BATCH_SIZE);
    const feedCandidateLimit = Math.max(maxPerAdvertiser, maxPerAdvertiser * DEFAULT_FEED_CANDIDATE_MULTIPLIER);
    const quarantineMinutes = clampNumber(env.AWIN_QUARANTINE_MINUTES, 15, 1440, DEFAULT_AWIN_QUARANTINE_MINUTES);
    const maxFeedBytes = clampNumber(env.AWIN_MAX_FEED_BYTES, 500000, 20000000, DEFAULT_AWIN_MAX_FEED_BYTES);
    const maxFeedRows = clampNumber(env.AWIN_MAX_FEED_ROWS, 100, 10000, DEFAULT_AWIN_MAX_FEED_ROWS);
    const maxFetchMs = clampNumber(env.AWIN_MAX_FETCH_MS, 3000, 60000, DEFAULT_AWIN_MAX_FETCH_MS);
    const blockedKeywords = parseBlockedKeywords(env.AWIN_BLOCKED_KEYWORDS);

    const progRes = await fetch(`https://api.awin.com/publishers/${publisherId}/programmes?relationship=joined`, {
      headers: { Authorization: `Bearer ${awinToken}` },
    });

    if (!progRes.ok) {
      return jsonResponse({ error: 'Erro ao conectar � Awin API para buscar anunciantes.' }, 500);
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
      return jsonResponse({ message: 'Nenhum anunciante-alvo da Awin est� aprovado na conta.' });
    }

    const selectableAdvertiserIds = selectableAdvertisers.map((entry) => entry.id);
    const advertiserById = new Map(selectableAdvertisers.map((entry) => [entry.id, entry]));
    const advertiserGuards = await loadAwinAdvertiserGuards(db, selectableAdvertiserIds, quarantineMinutes);

    const promotions = await fetchAwinPromotions({
      awinToken,
      publisherId,
      advertiserIds: selectableAdvertiserIds,
      updatedSinceHours: clampNumber(env.AWIN_PROMOTIONS_LOOKBACK_HOURS, 1, 720, 72),
    });
    const importedCoupons = await saveAwinCoupons({
      db,
      promotions,
      advertiserById,
      blockedKeywords,
    });

    const saveResults = [];
    let importedCount = 0;

    if (enableProductFeeds) {
      const feeds = await fetchAwinFeedList(masterFeedListUrl);
      const selectedFeedMap = selectBestFeedsByAdvertiser(feeds);
      const selectedFeeds = selectableAdvertisers.filter((adv) => selectedFeedMap.has(adv.id));
      const feedCursor = Math.max(0, Number(config?.current_page || 0));
      const advertisersForThisRun = selectedFeeds.length
        ? [selectedFeeds[feedCursor % selectedFeeds.length]]
        : [];

      for (const advertiser of advertisersForThisRun) {
        const guard = advertiserGuards.get(advertiser.id);
        if (isAdvertiserQuarantined(guard)) {
          saveResults.push({
            advertiser_id: advertiser.id,
            advertiser_name: advertiser.name,
            skipped: true,
            reason: 'quarantined',
            quarantine_until: computeQuarantineUntil(guard),
          });
          continue;
        }

        const selectedFeed = selectedFeedMap.get(advertiser.id);
        const feedUrl = selectedFeed?.downloadUrl;
        if (!feedUrl && !selectedFeed) continue;

        const parsedFeed = await loadAwinProductFeed({
          awinToken,
          publisherId,
          advertiserId: advertiser.id,
          selectedFeed,
          fallbackFeedUrl: feedUrl,
          maxFeedBytes,
          maxFeedRows,
          maxFetchMs,
        }).catch(async (error) => {
          await markAwinAdvertiserFailure(db, advertiser.id, quarantineMinutes, error?.message || 'feed-failure');
          return null;
        });
        if (!parsedFeed) continue;

        const { rows, map, feedSource, metrics } = parsedFeed;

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
          const sanitizedName = buildAwinDisplayName(advertiser.platform || advertiser.name, name);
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

          if (candidates.length >= feedCandidateLimit) {
            break;
          }
        }

        const uniqueCandidates = dedupeByProductLink(candidates).slice(0, maxPerAdvertiser);
        const importedForAdvertiser = await saveAwinProducts({
          db,
          baseUrl,
          batchSize,
          products: uniqueCandidates,
          whatsappNotify: awinConfig.post_whatsapp,
          telegramNotify: awinConfig.post_telegram,
        });

        importedCount += importedForAdvertiser.length;
        await clearAwinAdvertiserFailure(db, advertiser.id);
        saveResults.push({
          advertiser_id: advertiser.id,
          advertiser_name: advertiser.name,
          feed_url: feedUrl,
          feed_source: feedSource,
          feed_metrics: metrics,
          feed_last_imported_at: selectedFeed?.lastImported || null,
          imported_count: importedForAdvertiser.length,
          imported_preview: importedForAdvertiser.slice(0, 10),
        });
      }
    }

        if (config?.id) {
      await db.prepare("UPDATE automation_settings SET last_run = ?, current_page = ?, updated_at = ? WHERE id = 'awin_bot'").bind(now.toISOString(), Number(config?.current_page || 0) + 1, now.toISOString()).run();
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

    if (importedCount > 0) {
      await bumpProductsCacheVersion(env);
    }

    const dispatchResult = shouldDispatch && importedCount > 0
      ? await runDispatchQueue(env, { limit: 20 }).catch((err) => ({
        success: false,
        error: err.message,
      }))
      : { success: true, skipped: true, reason: shouldDispatch ? 'no-new-items' : 'dispatch-disabled' };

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

function resolveConfiguredCategories(rawCategories) {
  return Array.isArray(rawCategories)
    ? rawCategories.map((value) => normalizeCategory(value)).filter(Boolean)
    : [];
}

async function fetchAwinFeedList(feedListUrl) {
  const csvText = await fetchTextWithGzipSupport(feedListUrl);
  const rows = parseCsvRows(csvText);
  if (rows.length <= 1) return [];

  const [header, ...dataRows] = rows;
  const normalizedHeaders = (header || []).map(normalizeHeader);
  const advertiserIdIndex = findHeaderIndex(normalizedHeaders, ['advertiser_id', 'merchant_id']);
  const regionIndex = findHeaderIndex(normalizedHeaders, ['primary_region', 'region', 'country']);
  const membershipIndex = findHeaderIndex(normalizedHeaders, ['membership_status', 'membership', 'relationship']);
  const formatIndex = findHeaderIndex(normalizedHeaders, ['datafeed_format', 'format']);
  const feedIdIndex = findHeaderIndex(normalizedHeaders, ['feed_id', 'feedid']);
  const feedNameIndex = findHeaderIndex(normalizedHeaders, ['feed_name', 'feedname']);
  const languageIndex = findHeaderIndex(normalizedHeaders, ['language']);
  const verticalIndex = findHeaderIndex(normalizedHeaders, ['vertical', 'sector']);
  const lastImportedIndex = findHeaderIndex(normalizedHeaders, ['last_imported', 'last_imported_at', 'last_import']);

  const feeds = [];
  for (const row of dataRows) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const advertiserId = Number(safeCell(row, advertiserIdIndex >= 0 ? advertiserIdIndex : 0));
    const downloadUrl = row.find((cell) => /^https?:\/\//i.test(String(cell || '').trim()));
    if (!Number.isFinite(advertiserId) || !downloadUrl) continue;
    feeds.push({
      advertiserId,
      downloadUrl: String(downloadUrl).trim(),
      primaryRegion: safeCell(row, regionIndex),
      membershipStatus: safeCell(row, membershipIndex),
      datafeedFormat: safeCell(row, formatIndex),
      feedId: safeCell(row, feedIdIndex),
      feedName: safeCell(row, feedNameIndex),
      language: safeCell(row, languageIndex),
      vertical: safeCell(row, verticalIndex),
      lastImported: safeCell(row, lastImportedIndex),
    });
  }
  return feeds;
}

function selectBestFeedsByAdvertiser(feeds) {
  const grouped = new Map();
  for (const feed of feeds || []) {
    if (!grouped.has(feed.advertiserId)) {
      grouped.set(feed.advertiserId, []);
    }
    grouped.get(feed.advertiserId).push(feed);
  }

  const selected = new Map();
  for (const [advertiserId, advertiserFeeds] of grouped.entries()) {
    const winner = [...advertiserFeeds].sort(compareFeeds)[0];
    if (winner) {
      selected.set(advertiserId, winner);
    }
  }
  return selected;
}

function compareFeeds(a, b) {
  return scoreFeed(b) - scoreFeed(a);
}

function scoreFeed(feed) {
  const format = String(feed?.datafeedFormat || '').toLowerCase();
  const membership = String(feed?.membershipStatus || '').toLowerCase();
  const language = String(feed?.language || '').toLowerCase();
  const vertical = String(feed?.vertical || '').toLowerCase();
  const importedAt = Date.parse(feed?.lastImported || '') || 0;

  let score = 0;
  if (membership.includes('active') || membership.includes('joined')) score += 1000;
  if (format.includes('google')) score += 150;
  if (language.includes('portugu')) score += 100;
  if (vertical.includes('fashion')) score += 30;
  if (vertical.includes('retail')) score += 20;
  score += Math.floor(importedAt / 1000);
  return score;
}

async function loadAwinProductFeed({
  awinToken,
  publisherId,
  advertiserId,
  selectedFeed,
  fallbackFeedUrl,
  maxFeedBytes,
  maxFeedRows,
  maxFetchMs,
}) {
  const enhancedFeedUrl = buildEnhancedFeedUrl({ publisherId, advertiserId, selectedFeed });

  if (enhancedFeedUrl) {
    const startedAt = Date.now();
    const jsonlText = await fetchAwinEnhancedFeedText(enhancedFeedUrl, awinToken).catch(() => '');
    const fetchMs = Date.now() - startedAt;
    enforceAwinFeedSafety({
      feedSource: 'enhanced_api',
      rawText: jsonlText,
      fetchMs,
      maxFeedBytes,
      maxFeedRows,
      maxFetchMs,
    });
    const parsedJsonl = parseAwinEnhancedJsonl(jsonlText);
    if (parsedJsonl) {
      return {
        ...parsedJsonl,
        feedSource: 'enhanced_api',
        metrics: buildFeedMetrics('enhanced_api', jsonlText.length, parsedJsonl.rows.length, fetchMs),
      };
    }
  }

  if (!fallbackFeedUrl) return null;

  const startedAt = Date.now();
  const feedText = await fetchTextWithGzipSupport(fallbackFeedUrl, {
    'Accept-Encoding': 'gzip',
  });
  const fetchMs = Date.now() - startedAt;
  enforceAwinFeedSafety({
    feedSource: 'classic_feed',
    rawText: feedText,
    fetchMs,
    maxFeedBytes,
    maxFeedRows,
    maxFetchMs,
  });
  const records = parseCsvRows(feedText);
  if (records.length <= 1) return null;

  const [header, ...rows] = records;
  const map = buildProductColumnMap(header);
  if (map.name < 0 || map.price < 0 || map.deepLink < 0) return null;

  return {
    rows: rows.slice(0, maxFeedRows),
    map,
    feedSource: 'classic_feed',
    metrics: buildFeedMetrics('classic_feed', feedText.length, rows.length, fetchMs),
  };
}

function buildEnhancedFeedUrl({ publisherId, advertiserId, selectedFeed }) {
  const format = String(selectedFeed?.datafeedFormat || '').toLowerCase();
  if (!format.includes('google')) return '';

  const locale = resolveAwinLocale(selectedFeed?.language, selectedFeed?.primaryRegion);
  if (!locale) return '';

  return `https://api.awin.com/publishers/${publisherId}/awinfeeds/download/${advertiserId}-retail-${locale}.jsonl`;
}

async function fetchAwinEnhancedFeedText(url, awinToken) {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${awinToken}`,
      Accept: 'application/x-ndjson,application/json,text/plain',
    },
  });

  if (!response.ok) {
    throw new Error(`Enhanced feed AWIN falhou (${response.status})`);
  }

  return response.text();
}

function parseAwinEnhancedJsonl(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (!lines.length) return null;

  const rows = [];
  for (const line of lines) {
    try {
      const parsed = JSON.parse(line);
      if (parsed?.error) break;

      rows.push([
        parsed?.product_basic?.title || '',
        parsed?.price?.sale_price || parsed?.price?.price || '',
        parsed?.links?.tracking || parsed?.product_basic?.link || '',
        parsed?.product_basic?.link || '',
        parsed?.media?.image_link || '',
        parsed?.price?.price || '',
        parsed?.price?.currency || '',
        parsed?.product_basic?.id || '',
        parsed?.product_identifiers?.item_group_id || '',
      ]);
    } catch (_error) {
      return null;
    }
  }

  if (!rows.length) return null;

  return {
    rows,
    map: {
      name: 0,
      price: 1,
      deepLink: 2,
      merchantUrl: 3,
      image: 4,
      oldPrice: 5,
      currency: 6,
      awProductId: 7,
      merchantProductId: 8,
    },
  };
}

function resolveAwinLocale(language, region) {
  const languageValue = String(language || '').toLowerCase();
  const regionValue = String(region || '').toUpperCase();

  const languageCodeMap = {
    portuguese: 'pt',
    english: 'en',
    german: 'de',
    french: 'fr',
    spanish: 'es',
    dutch: 'nl',
    italian: 'it',
  };

  const languageCode = languageCodeMap[languageValue];
  if (!languageCode || !regionValue) return '';
  return `${languageCode}_${regionValue}`;
}

function enforceAwinFeedSafety({ feedSource, rawText, fetchMs, maxFeedBytes, maxFeedRows, maxFetchMs }) {
  const rawSize = String(rawText || '').length;
  if (fetchMs > maxFetchMs) {
    throw new Error(`${feedSource}:fetch-too-slow:${fetchMs}`);
  }
  if (rawSize > maxFeedBytes) {
    throw new Error(`${feedSource}:feed-too-large:${rawSize}`);
  }
  const lineCount = String(rawText || '').split(/\r?\n/).length;
  if (lineCount > maxFeedRows * 8) {
    throw new Error(`${feedSource}:too-many-rows:${lineCount}`);
  }
}

function buildFeedMetrics(source, bytes, rows, fetchMs) {
  return {
    source,
    bytes,
    rows,
    fetch_ms: fetchMs,
  };
}

function buildAwinAdvertiserGuardId(advertiserId) {
  return `awin_adv_${advertiserId}`;
}

async function loadAwinAdvertiserGuards(db, advertiserIds, quarantineMinutes) {
  if (!advertiserIds.length) return new Map();
  const ids = advertiserIds.map(buildAwinAdvertiserGuardId);
  const placeholders = ids.map(() => '?').join(',');
  const { results: data } = await db.prepare(`SELECT * FROM automation_settings WHERE id IN (${placeholders})`).bind(...ids).all();
  const map = new Map();
  for (const advertiserId of advertiserIds) {
    const row = (data || []).find((entry) => entry.id === buildAwinAdvertiserGuardId(advertiserId)) || null;
    map.set(advertiserId, row || {
      id: buildAwinAdvertiserGuardId(advertiserId),
      is_active: true,
      interval_min: quarantineMinutes,
      current_page: 0,
      last_run: null,
    });
  }
  return map;
}

function isAdvertiserQuarantined(guard) {
  if (!guard?.last_run) return false;
  const failures = Number(guard?.current_page || 0);
  const cooldownMinutes = Number(guard?.interval_min || 0);
  if (failures < 2 || cooldownMinutes <= 0) return false;
  const until = new Date(new Date(guard.last_run).getTime() + cooldownMinutes * 60 * 1000).getTime();
  return Date.now() < until;
}

function computeQuarantineUntil(guard) {
  if (!guard?.last_run) return null;
  return new Date(new Date(guard.last_run).getTime() + Number(guard?.interval_min || 0) * 60 * 1000).toISOString();
}

async function markAwinAdvertiserFailure(db, advertiserId, quarantineMinutes, reason) {
  const id = buildAwinAdvertiserGuardId(advertiserId);
  const existing = await db.prepare("SELECT id, current_page FROM automation_settings WHERE id = ?").bind(id).first();

  const failures = Number(existing?.current_page || 0) + 1;
  const cats = reason ? JSON.stringify([String(reason).slice(0, 120)]) : "[]";
  const now = new Date().toISOString();
  await db.prepare(`
    INSERT INTO automation_settings (id, is_active, interval_min, current_page, last_run, updated_at, categories)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET is_active=excluded.is_active, interval_min=excluded.interval_min, current_page=excluded.current_page, last_run=excluded.last_run, updated_at=excluded.updated_at, categories=excluded.categories
  `).bind(id, 1, quarantineMinutes, failures, now, now, cats).run();
}

async function clearAwinAdvertiserFailure(db, advertiserId) {
  const id = buildAwinAdvertiserGuardId(advertiserId);
  const now = new Date().toISOString();
  await db.prepare(`
    INSERT INTO automation_settings (id, is_active, interval_min, current_page, last_run, updated_at, categories)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET is_active=excluded.is_active, interval_min=excluded.interval_min, current_page=excluded.current_page, last_run=excluded.last_run, updated_at=excluded.updated_at, categories=excluded.categories
  `).bind(id, 1, DEFAULT_AWIN_QUARANTINE_MINUTES, 0, now, now, "[]").run();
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
      throw new Error(`Falha ao buscar promo��es Awin (${response.status})`);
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

async function saveAwinCoupons({ db, promotions, advertiserById, blockedKeywords }) {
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

  const { results: existing } = await db.prepare("SELECT affiliate_url, awin_promotion_id FROM coupons").all();

  const existingSet = new Set(
    (existing || []).map((row) => String(row.awin_promotion_id || row.affiliate_url || '').trim()).filter(Boolean),
  );
  const toInsert = deduped.filter((coupon) => !existingSet.has(String(coupon.awin_promotion_id || coupon.affiliate_url || '').trim()));
  if (!toInsert.length) return [];

    for (const coupon of toInsert) {
      const id = coupon.id || crypto.randomUUID();
      try {
          await db.prepare(`INSERT INTO coupons (id, title, store, platform, affiliate_url, source_network, awin_advertiser_id, awin_promotion_id, awin_destination_url, awin_tracking_url, awin_type, expiry_date, code) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`)
          .bind(id, coupon.title, coupon.store, coupon.platform, coupon.affiliate_url, coupon.source_network, coupon.awin_advertiser_id, coupon.awin_promotion_id, coupon.awin_destination_url, coupon.awin_tracking_url, coupon.awin_type, coupon.expiry_date, coupon.code).run();
      } catch(e){}
  }
  return toInsert;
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
  if (percentMatch) return `At� ${percentMatch[1]}% OFF`;
  const moneyMatch = text.match(/r\$\s?(\d+[.,]?\d{0,2})/i);
  if (moneyMatch) return `Economize R$ ${moneyMatch[1]}`;
  return String(type || '').toLowerCase() === 'voucher' ? 'Cupom aplicado no checkout' : 'Oferta ativa';
}

async function fetchTextWithGzipSupport(url, headers = {}) {
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Falha no download AWIN (${response.status})`);
  }

  // Ler como ArrayBuffer para poder detectar gzip magic bytes
  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Verificar magic bytes do gzip: 0x1f 0x8b
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

  if (!isGzip) {
    // N�o est� comprimido, decodificar como UTF-8
    return new TextDecoder('utf-8').decode(bytes);
  }

  // Est� comprimido: usar DecompressionStream (Cloudflare Workers)
  if (typeof DecompressionStream !== 'undefined') {
    try {
      const decompressed = new DecompressionStream('gzip');
      const stream = new Response(bytes).body.pipeThrough(decompressed);
      return await new Response(stream).text();
    } catch (e) {
      console.warn('[AWIN] DecompressionStream falhou, usando fallback:', e.message);
    }
  }

  // Fallback: tentar ler como texto mesmo assim (pode corromper)
  return new TextDecoder('utf-8').decode(bytes);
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
  if (!/[��]/.test(input)) return input;
  try {
    const bytes = Uint8Array.from(Array.from(input).map((ch) => ch.charCodeAt(0) & 0xff));
    const decoded = new TextDecoder('utf-8').decode(bytes);
    if (decoded && !decoded.includes('?')) return decoded;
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

function buildAwinDisplayName(storeName, productName) {
  const cleanStore = sanitizeAwinText(storeName || '');
  const cleanProduct = sanitizeAwinText(productName || '');
  if (!cleanProduct) return '';
  if (!cleanStore) return cleanProduct;

  const normalizedStore = normalizeForMatch(cleanStore);
  const normalizedProduct = normalizeForMatch(cleanProduct);
  if (
    normalizedProduct === normalizedStore ||
    normalizedProduct.startsWith(`${normalizedStore} -`) ||
    normalizedProduct.startsWith(`${normalizedStore} `)
  ) {
    return cleanProduct;
  }

  return `${cleanStore} - ${cleanProduct}`;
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

async function saveAwinProducts({ db, baseUrl, batchSize, products, whatsappNotify, telegramNotify }) {
  const saved = [];
  if (!products.length) return saved;

  const filteredProducts = dedupeByCanonicalKey(products);
  if (!filteredProducts.length) return saved;

  for (let i = 0; i < filteredProducts.length; i += batchSize) {
    const batch = filteredProducts.slice(i, i + batchSize);
    const links = batch.map((product) => product.product_link);
        const placeholders = links.map(() => '?').join(',');
    const { results: existing } = await db.prepare(`SELECT product_link FROM products WHERE product_link IN (${placeholders})`).bind(...links).all();

    const existingSet = new Set((existing || []).map((row) => row.product_link));
    for (const productData of batch) {
      if (existingSet.has(productData.product_link)) {
        continue;
      }

      const saveRes = await fetch(`${baseUrl}/api/save-product`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productData,
          whatsapp_notify: whatsappNotify,
          telegram_notify: telegramNotify,
          skip_cache_bump: true,
        }),
      });

      const payload = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok || payload?.error || !payload?.product?.id) {
        continue;
      }

      const row = payload.product;
      saved.push({
        id: row.id,
        name: row.name,
        platform: row.platform,
        category: row.category,
        price: row.price,
        product_link: row.product_link,
        product_url: `${baseUrl}/${row.id}`,
        queued_whatsapp: payload.whatsapp?.length || 0,
        queued_telegram: payload.telegram?.length || 0,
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


