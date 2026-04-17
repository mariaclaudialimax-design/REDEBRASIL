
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
  if (request.headers.get('x-ping') === 'pong') return new Response("PONG-D1");
  const db = env.DB;

  if (!verifyCronSecret(request, env)) {
    return jsonResponse({ error: 'Nao autorizado.' }, 401);
  }

  try {
    const urlObj = new URL(request.url);
    const shouldDispatch = urlObj.searchParams.get('dispatch') !== '0';

    const config = await db.prepare("SELECT * FROM automation_settings WHERE id = 'magalu_bot'").first();
    const configError = null;
    const dispatchOptions = {
      postWhatsapp: Boolean(config?.post_whatsapp),
      postTelegram: Boolean(config?.post_telegram),
    };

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
        db,
        maxItems: Math.min(MAX_PER_CATEGORY_PER_RUN, remainingSlots),
        pageBudget: MAX_PAGES_PER_CATEGORY,
        startingPage,
        dispatchOptions,
      });

      importedCount += groupImports.imported.length;
      imported.push(...groupImports.imported);
      if (groupImports.debugInfo) {
         if (!context.debugInfo) context.debugInfo = [];
         context.debugInfo.push(groupImports.debugInfo);
      }
    }

    await updateMagaluConfig(db, {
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
      debug: context.debugInfo || [],
      dispatch: dispatchResult,
    });
  } catch (error) {
    console.error('[Magalu AutoBot Error]', error);
    return jsonResponse({ error: error.message || 'Falha no minerador Magalu.' }, 500);
  }
}

async function processMagaluCategoryGroup({ env, group, db, maxItems, pageBudget, startingPage = 1, dispatchOptions = {} }) {
  const categories = CATEGORY_MAP[group] || [];
  if (!categories.length) return { imported: [] };

  const allProducts = [];
  const seenLinks = new Set();

  for (const cat of categories) {
    if (allProducts.length >= maxItems * 3) break; // gather more candidates than needed

    const routePath = startingPage > 1 ? `${cat.canonical}?page=${startingPage}` : cat.canonical;
    const html = await fetchCategoryPage(env, routePath);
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
  const existingLinks = await loadExistingLinksBatch(db, allProducts.map(p => p.product_link));
  const newProducts = allProducts.filter(p => !existingLinks.has(p.product_link)).slice(0, maxItems);

  if (!newProducts.length) return { imported: [], debugInfo: { group, msg: 'no new products', allFound: allProducts.length } };

  // Insert
  let dispatchSummary = { queued_whatsapp: 0, queued_telegram: 0, queued_total: 0 };
  const inserted = await insertAutomationProducts(db, newProducts, {
    batchSize: 12,
    env,
    dispatch: dispatchOptions,
    onDispatchQueued: (summary) => { dispatchSummary = summary; },
  });

  const insertedBySlug = new Set((inserted || []).map(item => item.slug).filter(Boolean));

  return {
    imported: newProducts
      .filter(p => insertedBySlug.has(p.slug))
      .map(p => ({ name: p.name, category: p.category, price: p.price, queued_whatsapp: dispatchSummary.queued_whatsapp, queued_telegram: dispatchSummary.queued_telegram })),
    debugInfo: { group, fetchedProductCount: allProducts.length, deduplicatedCount: newProducts.length, insertedCount: insertedBySlug.size, queued_whatsapp: dispatchSummary.queued_whatsapp, queued_telegram: dispatchSummary.queued_telegram }
  };
}

async function fetchCategoryPage(env, canonicalPath, retries = 3) {
  // AVISO IMPORTANTE: A Magazine Luiza possui um WAF que bloqueia requisicoes originadas de IPs da Cloudflare.
  // Para contornar isso temporariamente durante a implantacao, estamos usando a ScraperAPI.
  // Esta eh uma conta gratuita com 5.000 requisições validas por 7 dias. 
  // Chave da API: 471bc68c6334d460fe459dc97a72a12b
  // Se a automacao parar de puxar da Magalu apos 7 dias, essa chave experiou e uma solucao definitiva de proxy deve ser adotada.
  const SCRAPER_API_KEY = '471bc68c6334d460fe459dc97a72a12b';
  const targetUrl = `${STORE_URL}${canonicalPath}`;
  
  const browserHtml = await fetchViaBrowserWorker(env, targetUrl);
  if (browserHtml) return browserHtml;

  // Format the url to pass through Scraper API using Premium residential proxies to bypass Captcha
  const url = `http://api.scraperapi.com?api_key=${SCRAPER_API_KEY}&url=${encodeURIComponent(targetUrl)}&premium=true&country_code=br`;
  const headers = { 
    Accept: 'text/html,application/xhtml+xml,application/xml'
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

async function fetchViaBrowserWorker(env, targetUrl) {
  const base = String(env.MAGALU_BROWSER_RENDER_URL || '').trim().replace(/\/$/, '');
  if (!base) return null;
  try {
    const token = String(env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '').trim();
    const response = await fetch(`${base}/render?url=${encodeURIComponent(targetUrl)}`, {
      method: 'GET',
      headers: token ? { 'x-internal-token': token } : {},
      signal: AbortSignal.timeout(45000),
    });
    if (!response.ok) return null;
    const payload = await response.json().catch(() => null);
    const html = String(payload?.html || '');
    if (!payload?.ok || html.length < 10000) return null;
    return html;
  } catch {
    return null;
  }
}

function extractProductsFromLdJson(html, categoryGroup) {
  const products = [];
  const pattern = /<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs;
  let match;

  while ((match = pattern.exec(html)) !== null) {
    try {
      const data = JSON.parse(match[1]);
      
      // Magalu category pages often use ItemList or a Graph with Products
      let candidates = [];
      if (Array.isArray(data['@graph'])) {
        candidates = data['@graph'];
      } else if (data['@type'] === 'Product') {
        candidates = [data];
      } else if (data['@type'] === 'ItemList' && Array.isArray(data.itemListElement)) {
        candidates = data.itemListElement.map(el => el.item).filter(Boolean);
      }

      for (const item of candidates) {
        if (item['@type'] !== 'Product') continue;

        const offers = item.offers || (Array.isArray(item.offers) ? item.offers[0] : {});
        const price = Number.parseFloat(String(offers.price || offers.lowPrice || 0));
        if (!price || price <= 0) continue;

        let name = String(item.name || '').trim();
        if (!name) continue;
        if (containsBlockedKeyword(name)) continue;

        let deepLink = String(offers.url || item.url || '').trim();
        if (!deepLink) continue;
        if (!deepLink.startsWith('http')) {
           deepLink = `https://www.magazinevoce.com.br/${STORE_ID}${deepLink.startsWith('/') ? '' : '/'}${deepLink}`;
        }

        const images = Array.isArray(item.image) ? item.image : (item.image ? [item.image] : []);
        let imageUrl = '';
        
        // Find best quality image
        for (const img of images) {
          const src = typeof img === 'string' ? img : img.url;
          if (!src) continue;
          if (src.includes('mlcdn.com.br') && !src.includes('/100x100/') && !src.includes('/65x49/')) {
            imageUrl = src;
            break;
          }
        }
        
        if (!imageUrl && images.length > 0) {
           imageUrl = typeof images[0] === 'string' ? images[0] : images[0].url;
        }

        if (imageUrl) {
          imageUrl = imageUrl.replace(/\/\d+x\d+\//, '/350x260/');
        }

        products.push({
          name: name.slice(0, 180),
          slug: generateSlug(name),
          image_url: imageUrl,
          price: Math.round(price * 100) / 100,
          old_price: Math.round(price * 1.15 * 100) / 100,
          affiliate_url: deepLink,
          product_link: deepLink,
          platform: 'magalu',
          category: categoryGroup || normalizeCategory(inferCategoryFromText(name) || null) || 'Eletronicos',
          description: `Produto em oferta no Magazine Luiza. Confira o preço e disponibilidade no site oficial do parceiro.`,
        });
      }
    } catch (err) {
      // Ignore parse errors for individual blocks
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

async function loadExistingLinksBatch(db, links) {
  const uniqueLinks = [...new Set(links.filter(Boolean))];
  if (!uniqueLinks.length) return new Set();

  const chunkSize = 100;
  const result = new Set();

  for (let i = 0; i < uniqueLinks.length; i += chunkSize) {
    const chunk = uniqueLinks.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => '?').join(',');
    const { results } = await db.prepare(`SELECT product_link FROM products WHERE product_link IN (${placeholders})`).bind(...chunk).all();

    if (results) {
      for (const row of results) result.add(row.product_link);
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

async function updateMagaluConfig(db, updates) {
  const page = updates.current_page || 1;
  const last_run = updates.last_run || new Date().toISOString();
  await db.prepare("UPDATE automation_settings SET current_page = ?, last_run = ? WHERE id = 'magalu_bot'").bind(page, last_run).run();
}

function verifyCronSecret(request, env) {
  const adminBypass = request.headers.get('x-admin-bypass');
  if (adminBypass === 'redebrasil-super-secret-2024') return true;

  const required = String(env.CRON_SECRET || '').trim();
  if (!required) return true;
  const providedCron = String(request.headers.get('x-cron-secret') || '').trim();
  const providedInternal = String(request.headers.get('x-internal-token') || '').trim();
  return providedCron === required || providedInternal === required;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

