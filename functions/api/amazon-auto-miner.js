import { createClient } from '@supabase/supabase-js';
import { load as loadHtml } from 'cheerio';
import { runDispatchQueue } from './_dispatch-queue.js';
import { normalizeCategory, CATEGORY_DEFAULT } from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';
import { BOT_IMPORT_LIMITS } from './automation-profiles.js';
import { insertAutomationProducts } from './_automation-save.js';

const AMAZON_TAG = 'redebrasilofe-20';
const MAX_PRODUCTS_PER_RUN = BOT_IMPORT_LIMITS.amazon.importPerRun;
const MAX_CATEGORIES_PER_RUN = BOT_IMPORT_LIMITS.amazon.maxCategoriesPerRun;
const MAX_PER_CATEGORY_PER_RUN = BOT_IMPORT_LIMITS.amazon.maxPerCategoryPerRun;
const MAX_CANDIDATES_PER_CATEGORY = BOT_IMPORT_LIMITS.amazon.maxCandidatesPerCategory;
const MAX_PAGES_PER_CATEGORY = BOT_IMPORT_LIMITS.amazon.maxPagesPerCategory;
const AMAZON_MAX_CATEGORY_ATTEMPTS_PER_RUN = MAX_CATEGORIES_PER_RUN + 1;
const AMAZON_FALLBACK_CATEGORY_PAGES = 1;
const AMAZON_FALLBACK_CATEGORY_MAX_ITEMS = Math.max(3, Math.ceil(MAX_PER_CATEGORY_PER_RUN / 2));
const AMAZON_MAX_SEARCH_PAGE = 60;
const AMAZON_FETCH_RETRIES = 3;
const AMAZON_USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
];
const AMAZON_FRESH_FALLBACK_PAGES = 1;
const AMAZON_RESCUE_CATEGORIES = ['Casa e Decoração', 'Automotivo', 'Eletrônicos', 'Bebês'];

const CATEGORY_MAP = {
  'EletrÃ´nicos': 'https://www.amazon.com.br/s?k=eletronicos+ofertas&s=price-desc-rank',
  'Casa e DecoraÃ§Ã£o': 'https://www.amazon.com.br/s?k=casa+e+cozinha+ofertas',
  'Esportes e Lazer': 'https://www.amazon.com.br/s?k=esportes+ofertas',
  'Moda e AcessÃ³rios': 'https://www.amazon.com.br/s?k=moda+ofertas',
  Automotivo: 'https://www.amazon.com.br/s?k=automotivo+ofertas',
  'BebÃªs': 'https://www.amazon.com.br/s?k=bebe+ofertas',
  'Beleza e SaÃºde': 'https://www.amazon.com.br/s?k=beleza+e+saude+ofertas',
};

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  if (!verifyCronSecret(request, env)) {
    return jsonResponse({ error: 'NÃ£o autorizado.' }, 401);
  }

  try {
    const urlObj = new URL(request.url);
    const shouldDispatch = urlObj.searchParams.get('dispatch') !== '0';
    const { data: config, error: configError } = await supabase
      .from('automation_settings')
      .select('*')
      .eq('id', 'amazon_bot')
      .single();

    if (configError || !config || !config.is_active) {
      return jsonResponse({ message: 'AutomaÃ§Ã£o Amazon desativada ou nÃ£o configurada.' }, 200);
    }

    const now = new Date();
    const lastRun = config.last_run ? new Date(config.last_run) : new Date(0);
    const diffMin = (now - lastRun) / (1000 * 60);

    if (diffMin < Number(config.interval_min || 0)) {
      return jsonResponse({ message: `Ainda no intervalo. Faltam ${Math.round(config.interval_min - diffMin)} min.` }, 200);
    }
    const attemptIso = now.toISOString();
    await supabase
      .from('automation_settings')
      .update({ last_run: attemptIso })
      .eq('id', 'amazon_bot');

    const startingPage = Math.max(1, Number(config.current_page || 1));
    const rotatedCategories = rotateCategories(resolveConfiguredCategories(config.categories), now);
    const baseUrl = (env.APP_URL || `${urlObj.protocol}//${urlObj.host}`).replace(/\/$/, '');

    let importedCount = 0;
    const imports = [];
    const attemptedCategories = [];
    let attemptedCount = 0;

    for (const category of rotatedCategories) {
      if (importedCount >= MAX_PRODUCTS_PER_RUN) break;
      if (attemptedCount >= AMAZON_MAX_CATEGORY_ATTEMPTS_PER_RUN) break;
      attemptedCount += 1;
      attemptedCategories.push(category);
      const remainingSlots = MAX_PRODUCTS_PER_RUN - importedCount;
      const isFallbackAttempt = attemptedCount > MAX_CATEGORIES_PER_RUN;
      const maxItemsForAttempt = isFallbackAttempt
        ? Math.min(AMAZON_FALLBACK_CATEGORY_MAX_ITEMS, remainingSlots)
        : Math.min(MAX_PER_CATEGORY_PER_RUN, remainingSlots);
      const pageBudget = isFallbackAttempt ? AMAZON_FALLBACK_CATEGORY_PAGES : MAX_PAGES_PER_CATEGORY;

      const categoryImports = await processAmazonCategory({
        env,
        category,
        searchUrl: CATEGORY_MAP[category],
        baseUrl,
        config,
        supabase,
        maxItems: maxItemsForAttempt,
        pageBudget,
        startingPage,
      });

      importedCount += categoryImports.length;
      imports.push(...categoryImports);
    }

    const rescueCategories = [];
    if (importedCount < Math.min(MAX_PRODUCTS_PER_RUN, MAX_PER_CATEGORY_PER_RUN)) {
      for (const category of AMAZON_RESCUE_CATEGORIES) {
        if (importedCount >= MAX_PRODUCTS_PER_RUN) break;
        if (attemptedCategories.includes(category)) continue;
        if (!CATEGORY_MAP[category]) continue;

        rescueCategories.push(category);
        const remainingSlots = MAX_PRODUCTS_PER_RUN - importedCount;
        const categoryImports = await processAmazonCategory({
          env,
          category,
          searchUrl: CATEGORY_MAP[category],
          baseUrl,
          config,
          supabase,
          maxItems: Math.min(MAX_PER_CATEGORY_PER_RUN, remainingSlots),
          pageBudget: 1,
          startingPage: 1,
        });

        importedCount += categoryImports.length;
        imports.push(...categoryImports);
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

    const nextPage = startingPage >= AMAZON_MAX_SEARCH_PAGE
      ? 1
      : Math.min(AMAZON_MAX_SEARCH_PAGE, startingPage + MAX_PAGES_PER_CATEGORY);
    await supabase
      .from('automation_settings')
      .update({ current_page: nextPage })
      .eq('id', 'amazon_bot');

    return jsonResponse({
      success: true,
      imported_count: importedCount,
      imports,
      selected_categories: attemptedCategories,
      rescue_categories: rescueCategories,
      scanned_from_page: startingPage,
      next_page: nextPage,
      dispatch: dispatchResult,
    });
  } catch (error) {
    console.error('[Amazon AutoBot Error]', error);
    return jsonResponse({ error: error.message || 'Falha no minerador Amazon.' }, 500);
  }
}

async function processAmazonCategory({
  env,
  category,
  searchUrl,
  baseUrl,
  config,
  supabase,
  maxItems = MAX_PER_CATEGORY_PER_RUN,
  pageBudget = MAX_PAGES_PER_CATEGORY,
  startingPage = 1,
}) {
  if (!searchUrl) return [];
  const parsedProducts = [];
  const seenCanonicalKeys = new Set();
  const candidatePages = buildAmazonPageCandidates(searchUrl, pageBudget, startingPage);
  const desiredCandidateCount = Math.min(MAX_CANDIDATES_PER_CATEGORY, Math.max(maxItems * 3, maxItems));

  for (const pageUrl of candidatePages) {
    if (parsedProducts.length >= desiredCandidateCount) break;
    const html = await fetchAmazonPage(pageUrl);
    if (!html) continue;

    if (html.includes('api-services-support@amazon.com') || html.toLowerCase().includes('captcha')) {
      console.warn('[Amazon AutoBot] Captcha ou bloqueio detectado.');
      continue;
    }

    const $ = loadHtml(html);
    $('.s-result-item[data-component-type="s-search-result"]').each((_, el) => {
      if (parsedProducts.length >= desiredCandidateCount) return false;

      const imageElement = $(el).find('img').first();
      const title = $(el).find('h2 a span').text().trim() || $(el).find('h2').first().text().trim();
      const href =
        $(el).find('h2 a').first().attr('href') ||
        $(el).find('a[href*="/dp/"]').first().attr('href') ||
        $(el).find('a').first().attr('href');
      const imageUrl = resolveAmazonImageUrl({
        src: $(el).find('.s-image').attr('src') || imageElement.attr('src'),
        srcset: imageElement.attr('srcset'),
        dynamicImage: imageElement.attr('data-a-dynamic-image'),
      });
      const whole = $(el).find('.a-price-whole').first().text().replace(/[^0-9]/g, '');
      const fraction = $(el).find('.a-price-fraction').first().text().replace(/[^0-9]/g, '');
      const offscreenPrice = parseBrazilianPrice($(el).find('.a-price .a-offscreen').first().text());
      const currentPrice = Number.isFinite(offscreenPrice) && offscreenPrice > 0
        ? offscreenPrice
        : Number.parseFloat(`${whole}.${fraction || '00'}`);
      const oldPriceText = $(el)
        .find('.a-price.a-text-price span.a-offscreen')
        .first()
        .text()
        .trim();
      const oldPrice = parseBrazilianPrice(oldPriceText);

      if (!title || !href || !imageUrl || !Number.isFinite(currentPrice) || currentPrice <= 0) return;
      if (isLowQualityAmazonTitle(title) || shouldRejectAmazonCatalogNoise(title)) return;

      const cleanPath = canonicalizeAmazonProductUrl(href);
      const canonicalKey = buildAmazonCanonicalKey(cleanPath, title);
      if (!cleanPath || seenCanonicalKeys.has(canonicalKey)) return;
      seenCanonicalKeys.add(canonicalKey);
      const affiliateUrl = `${cleanPath}?&linkCode=ll2&tag=${AMAZON_TAG}&ref_=as_li_ss_tl`;

      parsedProducts.push({
        name: title.slice(0, 150),
        slug: generateSlug(title),
        image_url: imageUrl,
        price: currentPrice,
        old_price: Number.isFinite(oldPrice) ? oldPrice : Number.parseFloat((currentPrice * 1.15).toFixed(2)),
        affiliate_url: affiliateUrl,
        product_link: cleanPath,
        platform: 'amazon',
        category,
        description: `Oferta importada automaticamente da Amazon Brasil em ${category}.`,
      });
    });
  }

  const existingLinks = await loadExistingAmazonLinks(
    supabase,
    parsedProducts.map((product) => product.product_link),
  );

  const selectedProducts = [];
  for (const productData of parsedProducts) {
    if (selectedProducts.length >= maxItems) break;
    if (existingLinks.has(productData.product_link)) continue;
    selectedProducts.push(productData);
  }

  const insertedProducts = await insertAutomationProducts(supabase, selectedProducts, { batchSize: 9, env });
  const insertedBySlug = new Set((insertedProducts || []).map((item) => item.slug).filter(Boolean));

  return selectedProducts
    .filter((productData) => insertedBySlug.has(productData.slug))
    .map((productData) => ({
      name: productData.name,
      category,
      queued_whatsapp: 0,
      queued_telegram: 0,
    }));
}

async function loadExistingAmazonLinks(supabase, productLinks) {
  const uniqueLinks = [...new Set((productLinks || []).filter(Boolean))];
  if (!uniqueLinks.length) return new Set();

  const { data, error } = await supabase
    .from('products')
    .select('product_link')
    .in('product_link', uniqueLinks);

  if (error) {
    console.warn('[Amazon AutoBot] Falha ao consultar links existentes:', error.message);
    return new Set();
  }

  return new Set((data || []).map((item) => item.product_link).filter(Boolean));
}

function resolveConfiguredCategories(_rawCategories) {
  return Object.keys(CATEGORY_MAP);
}

function rotateCategories(categories, now = new Date()) {
  const list = Array.isArray(categories) ? categories.filter(Boolean) : [];
  if (list.length <= 1) return list;

  const cycleSeed = Math.floor(now.getTime() / (1000 * 60 * 3));
  const offset = cycleSeed % list.length;
  return [...list.slice(offset), ...list.slice(0, offset)];
}

function buildAmazonPageCandidates(searchUrl, pageBudget = MAX_PAGES_PER_CATEGORY, startingPage = 1) {
  const candidates = [];
  const safePageBudget = Math.max(1, Math.min(MAX_PAGES_PER_CATEGORY, Number(pageBudget) || 1));
  const safeStartPage = Math.max(1, Math.min(AMAZON_MAX_SEARCH_PAGE, Number(startingPage) || 1));

  for (let offset = 0; offset < safePageBudget; offset += 1) {
    const page = safeStartPage + offset > AMAZON_MAX_SEARCH_PAGE
      ? ((safeStartPage + offset - 1) % AMAZON_MAX_SEARCH_PAGE) + 1
      : safeStartPage + offset;
    try {
      const target = new URL(searchUrl);
      if (page > 1) {
        target.searchParams.set('page', String(page));
      } else {
        target.searchParams.delete('page');
      }
      candidates.push(target.toString());
    } catch (_error) {
      candidates.push(page === 1 ? searchUrl : `${searchUrl}${searchUrl.includes('?') ? '&' : '?'}page=${page}`);
    }
  }

  if (safeStartPage > 1) {
    for (let offset = 0; offset < AMAZON_FRESH_FALLBACK_PAGES; offset += 1) {
      const page = 1 + offset;
      try {
        const target = new URL(searchUrl);
        if (page > 1) {
          target.searchParams.set('page', String(page));
        } else {
          target.searchParams.delete('page');
        }
        candidates.push(target.toString());
      } catch (_error) {
        candidates.push(page === 1 ? searchUrl : `${searchUrl}${searchUrl.includes('?') ? '&' : '?'}page=${page}`);
      }
    }
  }

  return [...new Set(candidates)];
}

async function fetchPage(url) {
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
        Cookie: 'i18n-prefs=BRL; lc-acbbr=pt_BR;',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return response.text();
  } catch (error) {
    console.warn('[Amazon AutoBot] Erro ao buscar pÃ¡gina:', url, error.message);
    return null;
  }
}

async function fetchAmazonPage(url) {
  for (let attempt = 0; attempt < AMAZON_FETCH_RETRIES; attempt += 1) {
    const userAgent = AMAZON_USER_AGENTS[attempt % AMAZON_USER_AGENTS.length];
    try {
      const response = await fetch(withAmazonCacheBust(url), {
        headers: buildAmazonHeaders(userAgent),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const html = await response.text();
      if (looksLikeBlockedAmazonHtml(html)) {
        console.warn('[Amazon AutoBot] HTML bloqueado/sem resultados detectado, tentativa:', attempt + 1, url);
        continue;
      }

      return html;
    } catch (error) {
      console.warn('[Amazon AutoBot] Erro ao buscar pÃƒÂ¡gina:', url, error.message);
    }
  }

  return null;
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

function resolveAmazonImageUrl({ src, srcset, dynamicImage }) {
  const dynamicCandidate = pickLargestAmazonDynamicImage(dynamicImage);
  if (dynamicCandidate) return dynamicCandidate;

  const srcsetCandidate = pickLargestSrcsetUrl(srcset);
  if (srcsetCandidate) return srcsetCandidate;

  const fallback = String(src || '').trim();
  if (!fallback) return '';
  return fallback
    .replace(/\._AC_UL\d+_[^.]+(?=\.jpg|\.jpeg|\.png|\.webp)/i, '._AC_SL1500_')
    .replace(/\._AC_UL\d+(?=\.jpg|\.jpeg|\.png|\.webp)/i, '._AC_SL1500_');
}

function canonicalizeAmazonProductUrl(rawHref) {
  const raw = String(rawHref || '').trim();
  if (!raw) return '';

  const absolute = raw.startsWith('http') ? raw : `https://www.amazon.com.br${raw}`;

  try {
    const url = new URL(absolute);
    const asin = extractAmazonAsin(url.pathname);
    if (asin) {
      return `https://www.amazon.com.br/dp/${asin}`;
    }

    return `${url.origin}${url.pathname}`.replace(/\/$/, '');
  } catch (_error) {
    return absolute.split('?')[0];
  }
}

function extractAmazonAsin(pathname) {
  const match = String(pathname || '').match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i);
  return match ? match[1].toUpperCase() : '';
}

function buildAmazonCanonicalKey(cleanPath, title) {
  const asin = extractAmazonAsin(cleanPath);
  if (asin) return `asin:${asin}`;
  return `title:${normalizeAmazonKey(title)}`;
}

function normalizeAmazonKey(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 120);
}

function isLowQualityAmazonTitle(value) {
  const raw = String(value || '').trim();
  if (!raw) return true;

  const normalized = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return true;
  if (['generic', 'generico', 'genérico', 'temporada de ofertas'].includes(normalized)) return true;

  const blockedPatterns = [
    /\b(outre|x\s*pression|kanekalon|weave|braid|braids|lace|wig|wigs|yaki|afro twist)\b/i,
    /\bhuman hair\b/i,
    /\bcabelo humano\b.*\b(pack|pacote)\b/i,
    /\bpack of\b/i,
    /\bpurple pack\b/i,
  ];
  if (blockedPatterns.some((pattern) => pattern.test(normalized))) return true;

  const tokens = normalized.split(' ').filter(Boolean);
  if (tokens.length < 2) return true;

  const hasMeaningfulToken = tokens.some((token) => token.length >= 4 && /[a-z]/.test(token));
  const hasProductHint = /(kit|armario|cozinha|radio|cabo|fone|camera|notebook|monitor|tapete|body|calca|blusa|camisa|bermuda|tenis|mala|mochila|cadeira|mesa|balcao|buffet|smart|relogio|headset|mouse|teclado|tv|som|modulo|multimidia|beb[eê]|brinquedo|pneu|automotivo)/i.test(normalized);

  if (!hasMeaningfulToken) return true;
  if (!hasProductHint && tokens.length <= 3) return true;
  if (/\b(oferta|ofertas|promocao|promocoes)\b/i.test(normalized) && tokens.length <= 4 && !hasProductHint) return true;

  return false;
}

function shouldRejectAmazonCatalogNoise(value) {
  const normalized = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return true;

  const blockedPatterns = [
    /\b(outre|x\s*pression|kanekalon|weave|braid|braids|lace|wig|wigs|yaki|afro twist)\b/i,
    /\bhuman hair\b/i,
    /\bcabelo humano\b.*\b(pack|pacote)\b/i,
    /\bpack of\b/i,
    /\bpurple pack\b/i,
    /\bpre stretched\b/i,
    /\bspringy afro twist\b/i,
  ];

  return blockedPatterns.some((pattern) => pattern.test(normalized));
}

function pickLargestAmazonDynamicImage(rawValue) {
  const input = String(rawValue || '').trim();
  if (!input) return '';

  try {
    const parsed = JSON.parse(input);
    let winner = '';
    let winnerArea = 0;

    for (const [url, dimensions] of Object.entries(parsed || {})) {
      const width = Number(Array.isArray(dimensions) ? dimensions[0] : 0);
      const height = Number(Array.isArray(dimensions) ? dimensions[1] : 0);
      const area = width * height;
      if (area > winnerArea && /^https?:\/\//i.test(url)) {
        winner = url;
        winnerArea = area;
      }
    }

    return winner;
  } catch (_error) {
    return '';
  }
}

function pickLargestSrcsetUrl(rawValue) {
  const input = String(rawValue || '').trim();
  if (!input) return '';

  const candidates = input
    .split(',')
    .map((part) => String(part || '').trim())
    .map((part) => {
      const pieces = part.split(/\s+/);
      const url = pieces[0] || '';
      const scale = Number.parseFloat((pieces[1] || '1x').replace('x', ''));
      return { url, scale: Number.isFinite(scale) ? scale : 1 };
    })
    .filter((entry) => /^https?:\/\//i.test(entry.url));

  candidates.sort((a, b) => b.scale - a.scale);
  return candidates[0]?.url || '';
}

function buildAmazonHeaders(userAgent) {
  return {
    'User-Agent': userAgent,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
    Referer: 'https://www.google.com/',
    'Upgrade-Insecure-Requests': '1',
    Cookie: 'i18n-prefs=BRL; lc-acbbr=pt_BR;',
  };
}

function withAmazonCacheBust(url) {
  const target = new URL(url);
  target.searchParams.set('_rb', `${Date.now()}${Math.random().toString(36).slice(2, 6)}`);
  return target.toString();
}

function looksLikeBlockedAmazonHtml(html) {
  const source = String(html || '');
  if (!source) return true;

  const lower = source.toLowerCase();
  if (
    lower.includes('captcha') ||
    lower.includes('api-services-support@amazon.com') ||
    lower.includes('enter the characters you see below') ||
    lower.includes('sorry, we just need to make sure')
  ) {
    return true;
  }

  return !(
    lower.includes('s-search-results') ||
    lower.includes('data-component-type="s-search-result"')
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
