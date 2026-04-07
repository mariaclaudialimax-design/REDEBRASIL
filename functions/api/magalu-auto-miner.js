import { createClient } from '@supabase/supabase-js';
import { load as loadHtml } from 'cheerio';
import { runDispatchQueue } from './_dispatch-queue.js';
import { CATEGORY_DEFAULT } from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';
import { BOT_IMPORT_LIMITS } from './automation-profiles.js';
import { insertAutomationProducts } from './_automation-save.js';

const MAX_PRODUCTS_PER_RUN = BOT_IMPORT_LIMITS.magalu.importPerRun;
const MAX_CATEGORIES_PER_RUN = BOT_IMPORT_LIMITS.magalu.maxCategoriesPerRun;
const MAX_PER_CATEGORY_PER_RUN = BOT_IMPORT_LIMITS.magalu.maxPerCategoryPerRun;
const MAX_CANDIDATES_PER_CATEGORY = BOT_IMPORT_LIMITS.magalu.maxCandidatesPerCategory;
const MAX_PAGES_PER_CATEGORY = BOT_IMPORT_LIMITS.magalu.maxPagesPerCategory;
const MAGALU_FETCH_RETRIES = 3;
const MAGALU_FETCH_TIMEOUT_MS = 18000;
const MAGALU_MAX_SEARCH_PAGE = 60;
const MAGALU_FRESH_FALLBACK_PAGES = 1;
const MAGALU_MIN_HEALTHY_IMPORTS = Math.max(4, Math.ceil(MAX_PRODUCTS_PER_RUN / 3));
const MAGALU_RESCUE_PAGE_BUDGET = 1;
const MAGALU_USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
];

function buildCategoryMap(storeUrl) {
  return {
    Eletronicos: `${storeUrl}/selecao/ofertasdodia/?filters=category---IN--TE--GA--EA--TB--CI`,
    'Casa e Decoracao': `${storeUrl}/selecao/ofertasdodia/?filters=category---UD--CM--CJ--FS--MO`,
    'Esportes e Lazer': `${storeUrl}/esporte-e-lazer/l/es/`,
    'Moda e Acessorios': `${storeUrl}/moda/l/md/`,
    Automotivo: `${storeUrl}/automotivo/l/au/`,
    Bebes: `${storeUrl}/bebe/l/bb/`,
    'Beleza e Saude': `${storeUrl}/selecao/ofertasdodia/?filters=category---PF--CP`,
  };
}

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
      .single();

    if (configError || !config || !config.is_active) {
      return jsonResponse({ message: 'Automacao Magalu desativada ou nao configurada.' }, 200);
    }

    const now = new Date();
    const lastRun = config.last_run ? new Date(config.last_run) : new Date(0);
    const diffMin = (now - lastRun) / (1000 * 60);
    if (diffMin < Number(config.interval_min || 0)) {
      return jsonResponse({ message: `Ainda no intervalo. Faltam ${Math.round(config.interval_min - diffMin)} min.` }, 200);
    }

    const startingPage = resolveMagaluStartingPage(config.current_page);
    const nextPage = resolveNextMagaluPage(startingPage);
    await persistMagaluProgress(supabase, {
      currentPage: nextPage,
      lastRunIso: now.toISOString(),
    });
    const storeUrl = String(env.MAGALU_STORE_URL || 'https://www.magazinevoce.com.br/magazineredebrasiloferta').replace(/\/$/, '');
    const categoryMap = buildCategoryMap(storeUrl);
    const rotatedCategories = rotateCategories(resolveConfiguredCategories(categoryMap), now);
    const selectedCategories = rotatedCategories.slice(0, MAX_CATEGORIES_PER_RUN);

    let importedCount = 0;
    const imports = [];
    const diagnostics = [];

    for (const category of selectedCategories) {
      if (importedCount >= MAX_PRODUCTS_PER_RUN) break;

      const remainingSlots = MAX_PRODUCTS_PER_RUN - importedCount;
      const categoryResult = await processMagaluCategory({
        env,
        category,
        pageUrl: categoryMap[category],
        supabase,
        maxItems: Math.min(MAX_PER_CATEGORY_PER_RUN, remainingSlots),
        startingPage,
        pageBudget: MAX_PAGES_PER_CATEGORY,
      });

      importedCount += categoryResult.imports.length;
      imports.push(...categoryResult.imports);
      diagnostics.push({
        category,
        parsed_count: categoryResult.parsedCount,
        existing_count: categoryResult.existingCount,
        imported_count: categoryResult.imports.length,
      });
    }

    const rescueCategories = [];
    if (importedCount < MAX_PRODUCTS_PER_RUN) {
      for (const category of rotatedCategories.slice(MAX_CATEGORIES_PER_RUN)) {
        if (importedCount >= MAX_PRODUCTS_PER_RUN) break;

        rescueCategories.push(category);
        const remainingSlots = MAX_PRODUCTS_PER_RUN - importedCount;
        const categoryResult = await processMagaluCategory({
          env,
          category,
          pageUrl: categoryMap[category],
          supabase,
          maxItems: Math.min(MAX_PER_CATEGORY_PER_RUN, remainingSlots),
          startingPage: 1,
          pageBudget: MAGALU_RESCUE_PAGE_BUDGET,
        });

        importedCount += categoryResult.imports.length;
        imports.push(...categoryResult.imports);
        diagnostics.push({
          category,
          parsed_count: categoryResult.parsedCount,
          existing_count: categoryResult.existingCount,
          imported_count: categoryResult.imports.length,
          rescue: true,
        });

      }
    }

    if (importedCount > 0) {
      await bumpProductsCacheVersion(env);
    }

    const dispatchResult = shouldDispatch && importedCount > 0
      ? await runDispatchQueue(env, { limit: 20 }).catch((error) => ({
        success: false,
        error: error.message,
      }))
      : { success: true, skipped: true, reason: shouldDispatch ? 'no-new-products' : 'dispatch-disabled' };

    return jsonResponse({
      success: true,
      imported_count: importedCount,
      imports,
      diagnostics,
      rescue_categories: rescueCategories,
      scanned_from_page: startingPage,
      next_page: nextPage,
      dispatch: dispatchResult,
    });
  } catch (error) {
    console.error('[Magalu AutoBot Error]', error);
    return jsonResponse({ error: error.message || 'Falha no minerador Magalu.' }, 500);
  }
}

async function processMagaluCategory({
  env,
  category,
  pageUrl,
  supabase,
  maxItems = MAX_PER_CATEGORY_PER_RUN,
  startingPage = 1,
  pageBudget = MAX_PAGES_PER_CATEGORY,
}) {
  if (!pageUrl || maxItems <= 0) {
    return { imports: [], parsedCount: 0, existingCount: 0 };
  }

  const desiredCandidateCount = Math.min(MAX_CANDIDATES_PER_CATEGORY, Math.max(maxItems * 3, maxItems));
  const parsedProducts = [];
  const seenLinks = new Set();
  const candidatePages = buildMagaluPageCandidates(pageUrl, startingPage, pageBudget);

  for (const candidatePage of candidatePages) {
    if (parsedProducts.length >= desiredCandidateCount) break;

    const html = await fetchPage(candidatePage);
    if (!html) continue;

    const $ = loadHtml(html);
    const pageProducts = extractMagaluProducts($, category, seenLinks, desiredCandidateCount - parsedProducts.length);
    parsedProducts.push(...pageProducts);
  }

  if (!parsedProducts.length) {
    return { imports: [], parsedCount: 0, existingCount: 0 };
  }

  const existingLinks = await loadExistingProductLinks(
    supabase,
    parsedProducts.map((product) => product.product_link),
  );
  const existingFamilyKeys = await loadRecentMagaluFamilyKeys(supabase);
  const queuedFamilyKeys = new Set();
  const selectedProducts = [];
  let existingCount = 0;

  for (const productData of parsedProducts) {
    if (selectedProducts.length >= maxItems) break;

    if (existingLinks.has(productData.product_link)) {
      existingCount += 1;
      continue;
    }

    const familyKey = buildMagaluFamilyKey(productData.name);
    if (familyKey && (existingFamilyKeys.has(familyKey) || queuedFamilyKeys.has(familyKey))) {
      existingCount += 1;
      continue;
    }

    if (familyKey) queuedFamilyKeys.add(familyKey);
    selectedProducts.push(productData);
  }

  const insertedProducts = await insertAutomationProducts(supabase, selectedProducts, {
    batchSize: 9,
    env,
  });
  const insertedBySlug = new Set((insertedProducts || []).map((item) => item.slug).filter(Boolean));

  return {
    imports: selectedProducts
      .filter((productData) => insertedBySlug.has(productData.slug))
      .map((productData) => ({
        name: productData.name,
        category,
        queued_whatsapp: 0,
        queued_telegram: 0,
      })),
    parsedCount: parsedProducts.length,
    existingCount,
  };
}

async function loadExistingProductLinks(supabase, productLinks) {
  const uniqueLinks = [...new Set((productLinks || []).filter(Boolean))];
  if (!uniqueLinks.length) return new Set();

  const { data, error } = await supabase
    .from('products')
    .select('product_link')
    .in('product_link', uniqueLinks);

  if (error) {
    console.warn('[Magalu AutoBot] Falha ao consultar links existentes:', error.message);
    return new Set();
  }

  return new Set((data || []).map((item) => item.product_link).filter(Boolean));
}

async function loadRecentMagaluFamilyKeys(supabase) {
  const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from('products')
    .select('name')
    .eq('platform', 'magalu')
    .gte('created_at', sinceIso)
    .order('created_at', { ascending: false })
    .limit(240);

  if (error) {
    console.warn('[Magalu AutoBot] Falha ao consultar familias recentes:', error.message);
    return new Set();
  }

  return new Set((data || []).map((item) => buildMagaluFamilyKey(item.name)).filter(Boolean));
}

function resolveConfiguredCategories(categoryMap) {
  return Object.keys(categoryMap);
}

function rotateCategories(categories, now = new Date()) {
  const list = Array.isArray(categories) ? categories.filter(Boolean) : [];
  if (list.length <= 1) return list;

  const offset = Math.floor(now.getTime() / (1000 * 60 * 5)) % list.length;
  return [...list.slice(offset), ...list.slice(0, offset)];
}

async function fetchPage(url) {
  for (let attempt = 0; attempt < MAGALU_FETCH_RETRIES; attempt += 1) {
    if (attempt > 0) {
      const jitter = 2000 + Math.floor(Math.random() * 3000);
      await new Promise((resolve) => setTimeout(resolve, jitter));
    }

    const headers = {
      ...buildMagaluHeaders(MAGALU_USER_AGENTS[attempt % MAGALU_USER_AGENTS.length]),
      'sec-ch-ua': '"Google Chrome";v="123", "Not:A-Brand";v="8", "Chromium";v="123"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"',
      'sec-fetch-dest': 'document',
      'sec-fetch-mode': 'navigate',
      'sec-fetch-site': 'same-origin',
      'sec-fetch-user': '?1',
    };

    try {
      const response = await fetch(withCacheBust(url), {
        headers,
        signal: AbortSignal.timeout(MAGALU_FETCH_TIMEOUT_MS),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const html = await response.text();
      if (looksLikeBlockedMagaluHtml(html)) {
        console.warn('[Magalu AutoBot] HTML bloqueado/sem cards detectado:', url);
        continue;
      }

      return html;
    } catch (error) {
      console.warn('[Magalu AutoBot] Erro ao buscar pagina:', url, error.message);
    }
  }

  return null;
}

function extractMagaluPrices(text) {
  const source = String(text || '').replace(/\s+/g, ' ').trim();
  if (!source) return { currentPrice: 0, oldPrice: 0 };

  const pixMatch = source.match(/ou\s*R\$\s*([\d.]+,\d{2})/i);
  const fullMatches = Array.from(source.matchAll(/R\$\s*([\d.]+,\d{2})/gi))
    .map((match) => parseBrazilianPrice(match[1]))
    .filter((value, index, list) => Number.isFinite(value) && list.indexOf(value) === index);

  const currentPrice = Number.isFinite(parseBrazilianPrice(pixMatch?.[1]))
    ? parseBrazilianPrice(pixMatch?.[1])
    : (fullMatches.length >= 2 ? fullMatches[1] : (fullMatches[0] || 0));

  let oldPrice = fullMatches[0] || 0;
  if (oldPrice > 0 && currentPrice > 0 && oldPrice < currentPrice) {
    oldPrice = currentPrice;
  }

  return { currentPrice, oldPrice };
}

function parseBrazilianPrice(value) {
  const normalized = String(value || '')
    .replace(/[^\d,.-]/g, '')
    .replace(/\.(?=\d{3}(?:\D|$))/g, '')
    .replace(',', '.')
    .trim();

  if (!normalized) return Number.NaN;
  return Number.parseFloat(normalized);
}

function resolveMagaluImageUrl(value) {
  const input = String(value || '').trim();
  if (!input) return '';
  return input.replace(/\/\d+x\d+\//i, '/800x800/');
}

function buildMagaluFamilyKey(value) {
  const normalized = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return '';

  const noiseTokens = new Set([
    'de', 'da', 'do', 'dos', 'das', 'para', 'com', 'sem', 'e', 'em', 'no', 'na',
    'plus', 'kit', 'bomba', 'ar', 'azul', 'rosa', 'preto', 'preta', 'branco', 'branca',
    'oficial', 'pro', 'ii', 'iii', 'iv', 'mini', 'max', 'masculino', 'feminino',
    'infantil', 'slick', 'society', 'campo', 'futsal', 'volei', 'treino',
    'resistencia', 'resistencias', 'elastico', 'elasticos', 'faixa', 'faixas',
  ]);

  return normalized
    .split(' ')
    .filter((token) => token.length >= 3)
    .filter((token) => !noiseTokens.has(token))
    .filter((token) => !/^\d+$/.test(token))
    .slice(0, 3)
    .join('-');
}

function extractMagaluProducts($, category, seenLinks = new Set(), remaining = MAX_CANDIDATES_PER_CATEGORY) {
  const parsedProducts = [];
  const selectors = [
    'a[data-testid="product-card-container"]',
    'a.sc-cYxjnA',
    'a[href*="/p/"]',
  ];

  for (const selector of selectors) {
    $(selector).each((_, el) => {
      if (parsedProducts.length >= remaining) return false;

      const href = $(el).attr('href');
      const title =
        $(el).find('h2').first().text().trim() ||
        $(el).attr('title')?.trim() ||
        $(el).find('img').attr('alt')?.trim() ||
        '';
      const imageUrl = resolveMagaluImageUrl(
        $(el).find('img').attr('src') ||
        $(el).find('img').attr('data-src') ||
        extractFirstSrcFromSrcset($(el).find('img').attr('srcset')) ||
        extractFirstSrcFromSrcset($(el).find('source').attr('srcset')) ||
        '',
      );
      const priceText = $(el).text().replace(/\s+/g, ' ').trim();
      const { currentPrice, oldPrice } = extractMagaluPrices(priceText);

      if (!title || !href || !imageUrl || currentPrice <= 0) return;

      const fullLink = href.startsWith('http') ? href : `https://www.magazinevoce.com.br${href}`;
      if (!/\/p\//i.test(fullLink)) return;
      if (seenLinks.has(fullLink)) return;

      seenLinks.add(fullLink);
      parsedProducts.push({
        name: title.slice(0, 180),
        slug: generateSlug(title),
        image_url: imageUrl,
        price: currentPrice,
        old_price: oldPrice > 0 ? oldPrice : Number.parseFloat((currentPrice * 1.18).toFixed(2)),
        affiliate_url: fullLink,
        product_link: fullLink,
        platform: 'magalu',
        category,
        description: `Oferta importada automaticamente da vitrine Magalu em ${category}.`,
      });
    });

    if (parsedProducts.length > 0) break;
  }

  return parsedProducts;
}

function buildMagaluPageCandidates(pageUrl, startingPage = 1, pageBudget = MAX_PAGES_PER_CATEGORY) {
  const candidates = [];
  const safeStartPage = resolveMagaluStartingPage(startingPage);
  const safeBudget = Math.max(1, Math.min(MAX_PAGES_PER_CATEGORY, Number(pageBudget) || 1));

  for (let offset = 0; offset < safeBudget; offset += 1) {
    const page = safeStartPage + offset > MAGALU_MAX_SEARCH_PAGE
      ? ((safeStartPage + offset - 1) % MAGALU_MAX_SEARCH_PAGE) + 1
      : safeStartPage + offset;
    candidates.push(buildMagaluPageUrl(pageUrl, page));
  }

  if (safeStartPage > 1) {
    for (let offset = 0; offset < MAGALU_FRESH_FALLBACK_PAGES; offset += 1) {
      candidates.push(buildMagaluPageUrl(pageUrl, 1 + offset));
    }
  }

  return [...new Set(candidates)];
}

function resolveMagaluStartingPage(value) {
  return Math.max(1, Math.min(MAGALU_MAX_SEARCH_PAGE, Number(value) || 1));
}

function resolveNextMagaluPage(startingPage) {
  if (startingPage >= MAGALU_MAX_SEARCH_PAGE) return 1;
  return Math.min(MAGALU_MAX_SEARCH_PAGE, startingPage + MAX_PAGES_PER_CATEGORY);
}

function buildMagaluPageUrl(pageUrl, page) {
  try {
    const target = new URL(pageUrl);
    if (page > 1) target.searchParams.set('page', String(page));
    else target.searchParams.delete('page');
    return target.toString();
  } catch (_error) {
    return page === 1 ? pageUrl : `${pageUrl}${pageUrl.includes('?') ? '&' : '?'}page=${page}`;
  }
}

function extractFirstSrcFromSrcset(value) {
  const source = String(value || '').trim();
  if (!source) return '';
  return source.split(',')[0]?.trim().split(/\s+/)[0] || '';
}

function buildMagaluHeaders(userAgent) {
  return {
    'User-Agent': userAgent,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
    Referer: 'https://www.google.com/',
    'Upgrade-Insecure-Requests': '1',
  };
}

function withCacheBust(url) {
  const target = new URL(url);
  target.searchParams.set('_rb', `${Date.now()}${Math.random().toString(36).slice(2, 6)}`);
  return target.toString();
}

function looksLikeBlockedMagaluHtml(html) {
  const lower = String(html || '').toLowerCase();
  if (!lower) return true;
  if (lower.includes('access denied') || lower.includes('forbidden') || lower.includes('captcha')) return true;

  return !(
    lower.includes('product-card-container') ||
    lower.includes('/magazineredebrasiloferta/') ||
    lower.includes('sc-cyxjna')
  );
}

function generateSlug(text) {
  return (
    String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 80) || CATEGORY_DEFAULT.toLowerCase()
  ) + `-${Math.random().toString(36).slice(2, 7)}`;
}

async function persistMagaluProgress(supabase, { currentPage, lastRunIso }) {
  const payload = {
    current_page: resolveMagaluStartingPage(currentPage),
    last_run: lastRunIso,
  };

  const updateResult = await supabase
    .from('automation_settings')
    .update(payload)
    .eq('id', 'magalu_bot')
    .select('id,current_page,last_run')
    .maybeSingle();

  if (!updateResult.error && updateResult.data) {
    return updateResult.data;
  }

  const upsertResult = await supabase
    .from('automation_settings')
    .upsert([{ id: 'magalu_bot', ...payload }], { onConflict: 'id' })
    .select('id,current_page,last_run')
    .maybeSingle();

  if (!upsertResult.error && upsertResult.data) {
    return upsertResult.data;
  }

  throw updateResult.error || upsertResult.error || new Error('Falha ao persistir progresso da Magalu.');
}

function verifyCronSecret(request, env) {
  const required = String(env.CRON_SECRET || '').trim();
  if (!required) return true;
  const providedCron = String(request.headers.get('x-cron-secret') || '').trim();
  const providedInternal = String(request.headers.get('x-internal-token') || '').trim();
  return providedCron === required || providedInternal === required;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
