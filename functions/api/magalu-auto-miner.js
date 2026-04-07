import { createClient } from '@supabase/supabase-js';
import { runDispatchQueue } from './_dispatch-queue.js';
import { normalizeCategory, inferCategoryFromText } from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';
import { BOT_IMPORT_LIMITS } from './automation-profiles.js';
import { insertAutomationProducts } from './_automation-save.js';
import { captureImageToR2 } from './capture-image-to-r2.js';

const MAGALU_AWIN_ADVERTISER_ID = Number(process.env?.AWIN_MAGALU_ADVERTISER_ID || 6473);
const MAGALU_AWIN_NAME = 'Magazine Luiza';
const MAGALU_PLATFORM = 'magalu';
const MAX_PRODUCTS_PER_RUN = BOT_IMPORT_LIMITS.magalu.importPerRun;
const MAX_CANDIDATES = BOT_IMPORT_LIMITS.magalu.maxCandidatesPerCategory;
const MAGALU_FETCH_TIMEOUT_MS = 15000;
const MAGALU_MAX_FEED_ROWS = 800;
const CATEGORY_MAP = {
  'Eletronicos': ['eletr\u00f4nicos', 'eletronicos', 'inform\u00e1tica', 'telefonia', 'games', 'tv', 'som', '\u00e1udio'],
  'Casa e Decoracao': ['casa', 'decora\u00e7\u00e3o', 'm\u00f3veis', 'cozinha', 'utilidades dom\u00e9sticas', 'cama', 'mesa', 'banho'],
  'Esportes e Lazer': ['esportes', 'lazer', 'academia', 'ciclismo', 'corrida', 'fitness'],
  'Moda e Acessorios': ['moda', 'cal\u00e7ados', 'roupas', 'acess\u00f3rios', 'bolsas', 'rel\u00f3gios', 'oculos'],
  'Automotivo': ['automotivo', 'carro', 'acess\u00f3rios automotivos'],
  'Bebes': ['beb\u00eas', 'bebes', 'brinquedos', 'infantil'],
  'Beleza e Saude': ['beleza', 'perfumaria', 'sa\u00fade', 'cuidados pessoais', 'cosm\u00e9ticos', 'skincare'],
};

const BLOCKED_KEYWORDS = ['cart\u00e3o presente', 'cartao presente', 'gift card', 'vale presente'];

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  if (!verifyCronSecret(request, env)) {
    return jsonResponse({ error: 'Nao autorizado.' }, 401);
  }

  try {
    const urlObj = new URL(request.url);
    const shouldDispatch = urlObj.searchParams.get('dispatch') !== '0';

    const { data: config, error: configError } = await supabase
      .from('automation_settings')
      .select('*')
      .eq('id', 'magalu_bot')
      .maybeSingle();

    if (configError) throw configError;
    if (!config || !config.is_active) {
      return jsonResponse({ message: 'Automacao Magalu desativada ou nao configurada.' }, 200);
    }

    const now = new Date();
    const lastRun = config.last_run ? new Date(config.last_run) : new Date(0);
    const diffMin = (now - lastRun) / (1000 * 60);
    if (diffMin < Number(config.interval_min || 0)) {
      return jsonResponse({ message: `Ainda no intervalo. Faltam ${Math.round(config.interval_min - diffMin)} min.` }, 200);
    }

    // Step 1: Get Magalu feed list from AWIN
    const feeds = await fetchMagaluFeedList(env);
    if (!feeds || !feeds.length) {
      await updateMagaluConfig(supabase, { last_run: now.toISOString() });
      return jsonResponse({ message: 'Nenhum feed Awin encontrado para o Magazine Luiza.', feed_count: 0 }, 200);
    }

    // Step 2: Pick the best feed
    const bestFeed = selectBestFeed(feeds);

    // Step 3: Download and parse the feed
    const feedRows = await parseFeedFromAwin(env, bestFeed);
    if (!feedRows || !feedRows.length) {
      await updateMagaluConfig(supabase, { last_run: now.toISOString() });
      return jsonResponse({ message: 'Feed Magalu vazio ou invalido.', feed_url: bestFeed?.downloadUrl }, 200);
    }

    // Step 4: Categorize, dedupe, and save
    const imported = await processMagaluFeedRows(env, supabase, feedRows);

    await updateMagaluConfig(supabase, {
      last_run: now.toISOString(),
      current_page: Number(config?.current_page || 0) + 1,
    });

    const dispatchResult = shouldDispatch && imported.length > 0
      ? await runDispatchQueue(env, { limit: 20 }).catch((e) => ({ success: false, error: e.message }))
      : { success: true, skipped: imported.length === 0 ? 'no-new-products' : 'dispatch-disabled' };

    return jsonResponse({
      success: true,
      imported_count: imported.length,
      imported: imported.slice(0, 10),
      total_feed_rows: feedRows.length,
      dispatch: dispatchResult,
    });
  } catch (error) {
    console.error('[Magalu AutoBot Error]', error);
    return jsonResponse({ error: error.message || 'Falha no minerador Magalu.' }, 500);
  }
}

// --- Feed discovery ---

async function fetchMagaluFeedList(env) {
  const awinToken = String(env.AWIN_API_TOKEN || '').trim();
  const publisherId = String(env.AWIN_PUBLISHER_ID || '').trim();
  const masterFeedListUrl = String(env.AWIN_MASTER_FEED_LIST_URL || '').trim();

  if (!awinToken || !publisherId || !masterFeedListUrl) {
    throw new Error('Variaveis AWIN ausentes. Configure AWIN_API_TOKEN, AWIN_PUBLISHER_ID e AWIN_MASTER_FEED_LIST_URL.');
  }

  const response = await fetchWithTimeout(masterFeedListUrl, MAGALU_FETCH_TIMEOUT_MS);
  if (!response.ok) throw new Error(`Falha ao buscar lista de feeds (${response.status})`);

  const csvText = await response.text();
  const rows = parseCsvRows(csvText);
  if (rows.length <= 1) return [];

  const [header, ...dataRows] = rows;
  const normalizedHeaders = (header || []).map(normalizeHeader);
  const advertiserIdIndex = findHeaderIndex(normalizedHeaders, ['advertiser_id', 'merchant_id']);
  const formatIndex = findHeaderIndex(normalizedHeaders, ['datafeed_format', 'format']);
  const languageIndex = findHeaderIndex(normalizedHeaders, ['language']);
  const membershipIndex = findHeaderIndex(normalizedHeaders, ['membership_status', 'membership', 'relationship']);
  const lastImportedIndex = findHeaderIndex(normalizedHeaders, ['last_imported', 'last_import']);
  const regionIndex = findHeaderIndex(normalizedHeaders, ['primary_region', 'region', 'country']);

  const feeds = [];
  for (const row of dataRows) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const advId = Number(safeCell(row, advertiserIdIndex >= 0 ? advertiserIdIndex : 0));
    if (advId !== MAGALU_AWIN_ADVERTISER_ID) continue;

    const url = row.find((cell) => /^https?:\/\//i.test(String(cell || '').trim()));
    if (!url) continue;

    feeds.push({
      advertiserId: advId,
      downloadUrl: String(url).trim(),
      datafeedFormat: safeCell(row, formatIndex),
      language: safeCell(row, languageIndex),
      membershipStatus: safeCell(row, membershipIndex),
      lastImported: safeCell(row, lastImportedIndex),
      primaryRegion: safeCell(row, regionIndex),
    });
  }

  return feeds;
}

function selectBestFeed(feeds) {
  if (!feeds.length) return null;
  if (feeds.length === 1) return feeds[0];

  const scored = feeds.map((feed) => {
    const format = String(feed.datafeedFormat || '').toLowerCase();
    const membership = String(feed.membershipStatus || '').toLowerCase();
    const language = String(feed.language || '').toLowerCase();
    const importedAt = Date.parse(feed.lastImported || '') || 0;

    let score = 0;
    if (membership.includes('active') || membership.includes('joined')) score += 1000;
    if (format.includes('google')) score += 150;
    if (language.includes('portugu')) score += 100;
    if (format.includes('tab')) score += 20;
    score += Math.floor(importedAt / 1000);

    return { ...feed, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0];
}

// --- Feed parsing ---

async function parseFeedFromAwin(env, feed) {
  if (!feed) return [];

  const isGoogleJsonl = String(feed.datafeedFormat || '').toLowerCase().includes('google');

  if (isGoogleJsonl) {
    return await parseGoogleFeeds(env, feed);
  }

  // Fallback to standard AWIN CSV/TSV feed
  return await parseStandardFeed(env, feed);
}

async function parseGoogleFeeds(env, feed) {
  const awinToken = String(env.AWIN_API_TOKEN || '').trim();
  const publisherId = String(env.AWIN_PUBLISHER_ID || '').trim();

  // Download the enhanced JSONL feed
  const feedUrl = `https://api.awin.com/publishers/${publisherId}/awinfeeds/download/${feed.advertiserId}-retail-${resolveLocale(feed.language)}.jsonl`;

  const response = await fetchWithAuth(feedUrl, awinToken, MAGALU_FETCH_TIMEOUT_MS);
  if (!response.ok) {
    // Fallback to direct download URL
    return await fetchAndParseCsv(env, feed.downloadUrl, MAGALU_FETCH_TIMEOUT_MS);
  }

  const jsonlText = await response.text();
  if (!jsonlText.trim()) return await fetchAndParseCsv(env, feed.downloadUrl);

  return parseJsonlProducts(jsonlText);
}

async function parseStandardFeed(env, feed) {
  try {
    // Try gzip decompression if available
    const response = await fetchWithTimeout(feed.downloadUrl, MAGALU_FETCH_TIMEOUT_MS, {
      'Accept-Encoding': 'gzip',
    });
    if (!response.ok) {
      console.warn('[Magalu] Feed direct download failed:', response.status);
      return [];
    }

    const encoding = String(response.headers.get('content-encoding') || '').toLowerCase();
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    const isGzip = encoding.includes('gzip') || contentType.includes('gzip');

    let text;
    if (isGzip && typeof DecompressionStream !== 'undefined' && response.body) {
      try {
        const decompressed = response.body.pipeThrough(new DecompressionStream('gzip'));
        text = await new Response(decompressed).text();
      } catch {
        text = await response.text();
      }
    } else {
      text = await response.text();
    }

    return parseCsvProducts(text);
  } catch (error) {
    console.warn('[Magalu] Standard feed parse failed:', error.message);
    return [];
  }
}

async function fetchAndParseCsv(env, url, timeoutMs) {
  try {
    const response = await fetchWithTimeout(url, timeoutMs || 15000, {
      'Accept-Encoding': 'gzip',
    });
    if (!response.ok) return [];

    const text = await response.text();
    return parseCsvProducts(text);
  } catch (error) {
    console.warn('[Magalu] CSV fallback fetch failed:', error.message);
    return [];
  }
}

function parseJsonlProducts(jsonlText) {
  const lines = String(jsonlText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const products = [];

  for (const line of lines) {
    try {
      const parsed = JSON.parse(line);
      if (parsed?.error) break;

      const name = parsed?.product_basic?.title || '';
      const price = parsePrice(parsed?.price?.sale_price || parsed?.price?.price || '');
      const deepLink = parsed?.links?.tracking || parsed?.product_basic?.link || '';
      const merchantUrl = parsed?.product_basic?.link || '';
      const imageUrl = parsed?.media?.image_link || '';
      const oldPrice = parsePrice(parsed?.price?.price || '');
      const awProductId = parsed?.product_basic?.id || '';

      if (!name || !deepLink || price <= 0) continue;

      products.push({ name, price, oldPrice, deepLink, merchantUrl, imageUrl, awProductId });
    } catch {
      break;
    }
    if (products.length >= MAGALU_MAX_FEED_ROWS) break;
  }

  return products;
}

function parseCsvProducts(csvText) {
  const rows = parseCsvRows(csvText);
  if (rows.length <= 1) return [];

  const [header, ...dataRows] = rows;
  const map = buildProductColumnMap(header);
  if (map.name < 0 || map.price < 0 || map.deepLink < 0) return [];

  const products = [];
  for (const row of dataRows.slice(0, MAGALU_MAX_FEED_ROWS)) {
    const name = safeCell(row, map.name);
    const price = parsePrice(safeCell(row, map.price));
    const oldPrice = map.oldPrice >= 0 ? parsePrice(safeCell(row, map.oldPrice)) : 0;
    const deepLink = safeCell(row, map.deepLink);
    const merchantUrl = map.merchantUrl >= 0 ? safeCell(row, map.merchantUrl) : '';
    const imageUrl = map.image >= 0 ? safeCell(row, map.image) : '';
    const awProductId = map.awProductId >= 0 ? safeCell(row, map.awProductId) : '';

    if (!name || !deepLink || price <= 0) continue;
    if (containsBlockedKeyword(name)) continue;

    products.push({ name, price, oldPrice, deepLink, merchantUrl, imageUrl, awProductId });
  }

  return products;
}

// --- Product processing ---

async function processMagaluFeedRows(env, supabase, feedRows) {
  const existingLinksSet = await loadExistingLinksBatch(supabase, feedRows.map((r) => r.deepLink));
  const seenKeys = new Set();
  const productsToInsert = [];

  for (const row of feedRows) {
    if (productsToInsert.length >= MAX_PRODUCTS_PER_RUN) break;

    // Dedupe by name+price
    const dedupeKey = `${normalizeForKey(row.name)}_${row.price.toFixed(2)}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    // Skip if already in DB
    if (existingLinksSet.has(row.deepLink)) continue;

    const image_url = await captureImageToR2(env, row.imageUrl || '').catch(() => row.imageUrl || '');

    const category = inferMagaluCategory(row.name);

    const product = {
      name: row.name.trim().slice(0, 180),
      slug: generateSlug(row.name),
      image_url,
      price: row.price,
      old_price: row.oldPrice && row.oldPrice > row.price ? row.oldPrice : row.price * 1.15,
      affiliate_url: row.deepLink,
      product_link: row.merchantUrl || row.deepLink,
      platform: MAGALU_PLATFORM,
      category,
      description: `Produto importado via catalogo Awin Magazine Luiza.`,
    };

    productsToInsert.push(product);
  }

  if (!productsToInsert.length) {
    return [];
  }

  const inserted = await insertAutomationProducts(supabase, productsToInsert, {
    batchSize: 12,
    env,
  });

  return inserted.map((item) => ({
    name: item.name,
    category: item.category,
    price: item.price,
  }));
}

async function loadExistingLinksBatch(supabase, links) {
  const uniqueLinks = [...new Set(links.filter(Boolean))];
  if (!uniqueLinks.length) return new Set();

  // Break into chunks because Supabase IN clause has limits
  const chunkSize = 100;
  const result = new Set();

  for (let i = 0; i < uniqueLinks.length; i += chunkSize) {
    const chunk = uniqueLinks.slice(i, i + chunkSize);
    const { data, error } = await supabase
      .from('products')
      .select('product_link')
      .in('product_link', chunk);

    if (!error && data) {
      for (const row of data) result.add(row.product_link);
    }
  }

  return result;
}

function inferMagaluCategory(productName) {
  const normalized = productName.toLowerCase();

  for (const [category, keywords] of Object.entries(CATEGORY_MAP)) {
    for (const kw of keywords) {
      if (normalized.includes(kw.toLowerCase())) return category;
    }
  }

  return normalizeCategory(inferCategoryFromText(productName) || null) || 'Eletronicos';
}

// --- Helpers ---

function normalizeHeader(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function normalizeForKey(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 50);
}

function findHeaderIndex(headers, candidates) {
  for (const c of candidates) {
    const idx = headers.indexOf(c);
    if (idx >= 0) return idx;
  }
  return -1;
}

function buildProductColumnMap(headerRow) {
  const h = (headerRow || []).map(normalizeHeader);
  return {
    name: findHeaderIndex(h, ['product_name', 'productname', 'name', 'title']),
    price: findHeaderIndex(h, ['search_price', 'price', 'merchant_price', 'current_price']),
    oldPrice: findHeaderIndex(h, ['rrp_price', 'recommended_price', 'retail_price', 'original_price', 'was_price']),
    deepLink: findHeaderIndex(h, ['aw_deep_link', 'deep_link', 'merchant_deep_link', 'product_url', 'url']),
    merchantUrl: findHeaderIndex(h, ['merchant_deep_link', 'product_url', 'merchant_url', 'url']),
    image: findHeaderIndex(h, ['aw_image_url', 'image_url', 'merchant_image_url', 'image', 'imageurl']),
    awProductId: findHeaderIndex(h, ['aw_product_id', 'product_id', 'awproductid', 'sku']),
    currency: findHeaderIndex(h, ['currency', 'currency_code']),
  };
}

function safeCell(row, index) {
  if (index < 0 || index >= row.length) return '';
  return String(row[index] || '').trim();
}

function parsePrice(value) {
  const digits = String(value || '').replace(/[^\d,.-]/g, '');
  if (!digits) return 0;
  if (digits.includes(',') && digits.includes('.')) return Number.parseFloat(digits.replace(/\./g, '').replace(',', '.'));
  if (digits.includes(',')) return Number.parseFloat(digits.replace(',', '.'));
  return Number.parseFloat(digits) || 0;
}

function parseCsvRows(raw) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') { cell += '"'; i++; } else { inQuotes = !inQuotes; }
      continue;
    }
    if (ch === ',' && !inQuotes) { row.push(cell.trim()); cell = ''; continue; }
    if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      row.push(cell.trim());
      rows.push(row.map((v) => v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1).replace(/""/g, '"').trim() : v.trim()));
      row = []; cell = '';
      continue;
    }
    cell += ch;
  }

  if (cell.length || row.length) {
    row.push(cell.trim());
    rows.push(row.map((v) => v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1).replace(/""/g, '"').trim() : v.trim()));
  }

  return rows.filter((r) => r.some((v) => String(v || '').trim().length));
}

function generateSlug(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80) + '-' + Math.random().toString(36).slice(2, 7);
}

function containsBlockedKeyword(text) {
  const normalized = normalizeForKey(text);
  return BLOCKED_KEYWORDS.some((kw) => normalized.includes(normalizeForKey(kw)));
}

function normalizeForMatch(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function resolveLocale(language) {
  const l = String(language || '').toLowerCase();
  if (l.includes('portugu')) return 'pt_BR';
  if (l.includes('english')) return 'en_BR';
  return 'pt_BR';
}

function fetchWithTimeout(url, timeoutMs, headers = {}) {
  return fetch(url, {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
}

function fetchWithAuth(url, token, timeoutMs) {
  return fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/x-ndjson,application/json,text/plain',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
}

async function updateMagaluConfig(supabase, updates) {
  await supabase
    .from('automation_settings')
    .upsert([{ id: 'magalu_bot', ...updates }], { onConflict: 'id' });
}

function verifyCronSecret(request, env) {
  const required = String(env.CRON_SECRET || '').trim();
  if (!required) return true;
  const providedCron = String(request.headers.get('x-cron-secret') || '').trim();
  const providedInternal = String(request.headers.get('x-internal-token') || '').trim();
  return providedCron === required || providedInternal === required;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
