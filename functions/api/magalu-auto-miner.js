import { createClient } from '@supabase/supabase-js';
import { normalizeCategory, inferCategoryFromText } from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';
import { BOT_IMPORT_LIMITS } from './automation-profiles.js';
import { insertAutomationProducts } from './_automation-save.js';
import { captureImageToR2 } from './capture-image-to-r2.js';

const STORE_ID = 'magazineredebrasiloferta';
const STORE_URL = 'https://www.magazinevoce.com.br/' + STORE_ID;
const MAGALU_AFFILIATE_TAG = STORE_ID;
const MAX_PRODUCTS_PER_RUN = BOT_IMPORT_LIMITS.magalu.importPerRun;
const MAX_CATEGORIES_PER_RUN = BOT_IMPORT_LIMITS.magalu.maxCategoriesPerRun;
const MAX_PER_CATEGORY_PER_RUN = BOT_IMPORT_LIMITS.magalu.maxPerCategoryPerRun;
const MAX_PAGES_PER_CATEGORY = BOT_IMPORT_LIMITS.magalu.maxPagesPerCategory;
const MAGALU_FETCH_TIMEOUT_MS = 20000;

const CATEGORY_MAP = {
  Eletronicos: [
    { id: 'TE', label: 'Celulares e Smartphones', canonical: '/magazineredebrasiloferta/celulares-e-smartphones/l/te/' },
    { id: 'EA', label: 'Áudio', canonical: '/magazineredebrasiloferta/audio/l/ea/' },
    { id: 'CF', label: 'Câmeras e Drones', canonical: '/magazineredebrasiloferta/cameras-e-drones/l/cf/' },
    { id: 'CI', label: 'Casa Inteligente', canonical: '/magazineredebrasiloferta/casa-inteligente/l/ci/' },
  ],
  'Casa e Decoracao': [
    { id: 'CM', label: 'Cama, Mesa e Banho', canonical: '/magazineredebrasiloferta/cama-mesa-e-banho/l/cm/' },
    { id: 'DE', label: 'Decoração', canonical: '/magazineredebrasiloferta/decoracao/l/de/' },
    { id: 'CJ', label: 'Casa e Construção', canonical: '/magazineredebrasiloferta/casa-e-construcao/l/cj/' },
  ],
  'Esportes e Lazer': [
    { id: 'ES', label: 'Esporte e Lazer', canonical: '/magazineredebrasiloferta/esporte-e-lazer/l/es/' },
  ],
  'Moda e Acessorios': [
    { id: 'PF', label: 'Beleza & Perfumaria', canonical: '/magazineredebrasiloferta/beleza-e-perfumaria/l/pf/' },
  ],
  Automotivo: [
    { id: 'AU', label: 'Automotivo', canonical: '/magazineredebrasiloferta/automotivo/l/au/' },
  ],
  Bebes: [
    { id: 'BB', label: 'Bebês', canonical: '/magazineredebrasiloferta/bebe/l/bb/' },
    { id: 'BR', label: 'Brinquedos', canonical: '/magazineredebrasiloferta/brinquedos/l/br/' },
  ],
  'Beleza e Saude': [
    { id: 'BS', label: 'Bem-estar Sexual', canonical: '/magazineredebrasiloferta/bem-estar-sexual/l/bs/' },
  ],
};

// Categories com paginação via URL param (?page=N)
const CATEGORY_URLS = {};
for (const [group, cats] of Object.entries(CATEGORY_MAP)) {
  for (const cat of cats) {
    CATEGORY_URLS[cat.id] = {
      ...cat,
      group: group,
      urls: cats.map(c => c.canonical),
    };
  }
}

const BLOCKED_KEYWORDS = ['cartão presente', 'cartao presente', 'gift card', 'vale presente'];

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

    // Rotate categories like Amazon
    const categoryGroups = Object.keys(CATEGORY_MAP);
    const selectedGroups = rotateCategories(categoryGroups, now).slice(0, MAX_CATEGORIES_PER_RUN);

    const startingPage = Math.max(1, Math.min(MAX_PAGES_PER_CATEGORY, Number(config?.current_page || 1)));
    let importedCount = 0;
    const imported = [];

    for (const group of selectedGroups) {
      if (importedCount >= MAX_PRODUCTS_PER_RUN) break;

      const remainingSlots = MAX_PRODUCTS_PER_RUN - importedCount;
      const groupImports = await processMagaluCategoryGroup({
        env,
        group,
        supabase,
        maxItems: Math.min(MAX_PER_CATEGORY_PER_RUN, remainingSlots),
        pageBudget: MAX_PAGES_PER_CATEGORY,
        startingPage,
      });

      importedCount += groupImports.imported.length;
      imported.push(...groupImports.imported);
    }

    await updateMagaluConfig(supabase, {
      last_run: now.toISOString(),
      current_page: startingPage >= MAX_PAGES_PER_CATEGORY ? 1 : startingPage + 1,
    });

    if (importedCount > 0) {
      await bumpProductsCacheVersion(env);
    }

    const dispatchResult = shouldDispatch && importedCount > 0
      ? await runDispatchQueue(env, { limit: 20 }).catch((e) => ({ success: false, error: e.message }))
      : { success: true, skipped: importedCount === 0 ? 'no-new-products' : 'dispatch-disabled' };

    return jsonResponse({
      success: true,
      imported_count: importedCount,
      imported: imported.slice(0, 10),
      selected_categories: selectedGroups,
      scanned_from_page: startingPage,
      dispatch: dispatchResult,
    });
  } catch (error) {
    console.error('[Magalu AutoBot Error]', error);
    return jsonResponse({ error: error.message || 'Falha no minerador Magalu.' }, 500);
  }
}

async function processMagaluCategoryGroup({ env, group, supabase, maxItems, pageBudget, startingPage = 1 }) {
  const categories = CATEGORY_MAP[group] || [];
  if (!categories.length) return { imported: [] };

  const allProducts = [];
  const seenLinks = new Set();

  for (const cat of categories) {
    if (allProducts.length >= maxItems * 3) break; // gather more candidates than needed

    const html = await fetchCategoryPage(cat.canonical);
    if (!html) continue;

    const products = extractProductsFromLdJson(html, group);
    for (const p of products) {
      if (allProducts.length >= maxItems * 3) break;
      if (!seenLinks.has(p.product_link)) {
        seenLinks.add(p.product_link);
        allProducts.push(p);
      }
    }
  }

  // Dedupe against existing DB products
  const existingLinks = await loadExistingLinksBatch(supabase, allProducts.map(p => p.product_link));
  const newProducts = allProducts.filter(p => !existingLinks.has(p.product_link)).slice(0, maxItems);

  if (!newProducts.length) return { imported: [] };

  // Insert
  const inserted = await insertAutomationProducts(supabase, newProducts, {
    batchSize: 12,
    env,
  });

  const insertedBySlug = new Set((inserted || []).map(item => item.slug).filter(Boolean));

  return {
    imported: newProducts
      .filter(p => insertedBySlug.has(p.slug))
      .map(p => ({ name: p.name, category: p.category, price: p.price })),
  };
}

async function fetchCategoryPage(canonicalPath, retries = 3) {
  const url = `${STORE_URL}${canonicalPath}`;
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
    'Accept-Encoding': 'identity',
    'sec-ch-ua': '"Google Chrome";v="131", "Chromium";v="131"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'sec-fetch-dest': 'document',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-site': 'same-origin',
    'sec-fetch-user': '?1',
    'Upgrade-Insecure-Requests': '1',
    Cookie: 'i18n-prefs=BRL;',
  };

  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const response = await fetch(url, {
        headers,
        redirect: 'follow',
        signal: AbortSignal.timeout(MAGALU_FETCH_TIMEOUT_MS),
      });

      if (!response.ok) {
        console.warn(`[Magalu AutoBot] Category fetch failed (${response.status}), attempt ${attempt + 1}`);
        if (attempt < retries - 1) continue;
        return null;
      }

      const text = await response.text();
      if (text.length < 10000) {
        console.warn(`[Magalu AutoBot] Response too small (${text.length} bytes), retrying...`);
        continue;
      }

      return text;
    } catch (error) {
      console.warn(`[Magalu AutoBot] Fetch error attempt ${attempt + 1}:`, error.message);
      if (attempt < retries - 1) continue;
      return null;
    }
  }

  return null;
}

function extractProductsFromLdJson(html, categoryGroup) {
  const products = [];
  const pattern = /<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs;
  let match;

  while ((match = pattern.exec(html)) !== null) {
    try {
      const data = JSON.parse(match[1]);
      const graph = Array.isArray(data['@graph']) ? data['@graph'] : (data['@type'] === 'Product' ? [data] : []);

      for (const item of graph) {
        if (item['@type'] !== 'Product') continue;

        const offers = item.offers || {};
        const price = Number.parseFloat(String(offers.price || offers.lowPrice || 0));
        if (!price || price <= 0) continue;

        let name = String(item.name || '').trim();
        if (!name) continue;
        if (containsBlockedKeyword(name)) continue;

        let deepLink = String(offers.url || '').trim();
        if (!deepLink) continue;
        if (!deepLink.startsWith('http')) deepLink = `https://www.magazinevoce.com.br${deepLink}`;

        const images = Array.isArray(item.image) ? item.image : (item.image ? [item.image] : []);
        let imageUrl = '';
        for (const img of images) {
          if (img.includes('mlcdn.com.br') && !img.includes('/100x100/') && !img.includes('/65x49/')) {
            imageUrl = img;
            break;
          }
        }
        if (imageUrl) {
          imageUrl = imageUrl.replace(/\/\d+x\d+\//, '/350x260/');
        }

        const affiliateUrl = buildAffiliateUrl(deepLink);

        products.push({
          name: name.slice(0, 180),
          slug: generateSlug(name),
          image_url: imageUrl,
          price: Math.round(price * 100) / 100,
          old_price: Math.round(price * 1.15 * 100) / 100,
          affiliate_url: affiliateUrl,
          product_link: deepLink,
          platform: 'magalu',
          category: categoryGroup || normalizeCategory(inferCategoryFromText(name) || null) || 'Eletronicos',
          description: `Produto importado automaticamente do Magazine Luiza via loja parceiro.`,
        });
      }
    } catch {
      // Ignore parse errors for individual ld+json blocks
    }
  }

  return products;
}

function buildAffiliateUrl(productUrl) {
  try {
    const url = new URL(productUrl);
    // Magalú affiliate link uses /magazineredebrasiloferta/ prefix which already has the store ID
    return productUrl;
  } catch {
    return productUrl;
  }
}

async function loadExistingLinksBatch(supabase, links) {
  const uniqueLinks = [...new Set(links.filter(Boolean))];
  if (!uniqueLinks.length) return new Set();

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

async function runDispatchQueue(env, options) {
  const appUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').trim().replace(/\/$/, '');
  const response = await fetch(`${appUrl}/api/process-dispatch-queue?limit=${options?.limit || 20}&light=1`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-internal-token': env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '',
    },
    signal: AbortSignal.timeout(20000),
  });
  return await response.json().catch(() => ({ success: false, error: 'invalid response' }));
}

function rotateCategories(categories, now = new Date()) {
  const list = Array.isArray(categories) ? categories.filter(Boolean) : [];
  if (list.length <= 1) return list;
  const cycleSeed = Math.floor(now.getTime() / (1000 * 60 * 5));
  const offset = cycleSeed % list.length;
  return [...list.slice(offset), ...list.slice(0, offset)];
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
  const normalized = String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return BLOCKED_KEYWORDS.some(kw => normalized.includes(kw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')));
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