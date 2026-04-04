import { createClient } from '@supabase/supabase-js';
import { load as loadHtml } from 'cheerio';
import { runDispatchQueue } from './_dispatch-queue.js';
import { normalizeCategory, CATEGORY_DEFAULT } from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';

const MAX_PRODUCTS_PER_RUN = 5;
const MAX_CANDIDATES_PER_CATEGORY = 24;

function buildCategoryMap(storeUrl) {
  return {
    'Eletrônicos': `${storeUrl}/selecao/ofertasdodia/?filters=category---IN--TE--GA--EA--TB--CI`,
    'Casa e Decoração': `${storeUrl}/selecao/ofertasdodia/?filters=category---UD--CM--CJ--FS--MO`,
    'Esportes e Lazer': `${storeUrl}/esporte-e-lazer/l/es/`,
    'Moda e Acessórios': `${storeUrl}/moda/l/md/`,
    Automotivo: `${storeUrl}/automotivo/l/au/`,
    'Bebês': `${storeUrl}/bebe/l/bb/`,
    'Beleza e Saúde': `${storeUrl}/selecao/ofertasdodia/?filters=category---PF--CP`,
  };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  if (!verifyCronSecret(request, env)) {
    return jsonResponse({ error: 'Não autorizado.' }, 401);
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
      return jsonResponse({ message: 'Automação Magalu desativada ou não configurada.' }, 200);
    }

    const now = new Date();
    const lastRun = config.last_run ? new Date(config.last_run) : new Date(0);
    const diffMin = (now - lastRun) / (1000 * 60);

    if (diffMin < Number(config.interval_min || 0)) {
      return jsonResponse({ message: `Ainda no intervalo. Faltam ${Math.round(config.interval_min - diffMin)} min.` }, 200);
    }

    const storeUrl = String(env.MAGALU_STORE_URL || 'https://www.magazinevoce.com.br/magazineredebrasiloferta').replace(/\/$/, '');
    const categoryMap = buildCategoryMap(storeUrl);
    const selectedCategories = rotateCategories(resolveConfiguredCategories(config.categories, categoryMap));
    const baseUrl = (env.APP_URL || `${urlObj.protocol}//${urlObj.host}`).replace(/\/$/, '');

    let importedCount = 0;
    const imports = [];
    const diagnostics = [];

    for (const category of selectedCategories) {
      if (importedCount >= MAX_PRODUCTS_PER_RUN) break;

      const categoryResult = await processMagaluCategory({
        category,
        pageUrl: categoryMap[category],
        baseUrl,
        config,
        supabase,
        remainingSlots: MAX_PRODUCTS_PER_RUN - importedCount,
      });

      importedCount += categoryResult.imports.length;
      imports.push(...categoryResult.imports);
      diagnostics.push({
        category,
        parsed_count: categoryResult.parsedCount,
        existing_count: categoryResult.existingCount,
        save_failed_count: categoryResult.saveFailedCount,
        imported_count: categoryResult.imports.length,
      });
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

    await supabase
      .from('automation_settings')
      .update({ last_run: now.toISOString() })
      .eq('id', 'magalu_bot');

    return jsonResponse({
      success: true,
      imported_count: importedCount,
      imports,
      diagnostics,
      dispatch: dispatchResult,
    });
  } catch (error) {
    console.error('[Magalu AutoBot Error]', error);
    return jsonResponse({ error: error.message || 'Falha no minerador Magalu.' }, 500);
  }
}

async function processMagaluCategory({ category, pageUrl, baseUrl, config, supabase, remainingSlots }) {
  if (!pageUrl || remainingSlots <= 0) {
    return {
      imports: [],
      parsedCount: 0,
      existingCount: 0,
      saveFailedCount: 0,
    };
  }

  const html = await fetchPage(pageUrl);
  if (!html) {
    return {
      imports: [],
      parsedCount: 0,
      existingCount: 0,
      saveFailedCount: 0,
    };
  }

  const $ = loadHtml(html);
  const parsedProducts = [];
  const seenLinks = new Set();

  $('a.sc-cYxjnA').each((_, el) => {
    if (parsedProducts.length >= MAX_CANDIDATES_PER_CATEGORY) return false;

    const href = $(el).attr('href');
    const title = $(el).find('h2').text().trim();
    const imageUrl = resolveMagaluImageUrl($(el).find('img').attr('src'));
    const priceText = $(el).text().replace(/\s+/g, ' ').trim();
    const { currentPrice, oldPrice } = extractMagaluPrices(priceText);

    if (!title || !href || !imageUrl || currentPrice <= 0) return;

    const fullLink = href.startsWith('http') ? href : `https://www.magazinevoce.com.br${href}`;

    if (seenLinks.has(fullLink)) return;
    seenLinks.add(fullLink);

    parsedProducts.push({
      name: title.slice(0, 150),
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

  const imports = [];
  let existingCount = 0;
  let saveFailedCount = 0;
  for (const productData of parsedProducts) {
    if (imports.length >= remainingSlots) break;

    const { data: existing } = await supabase
      .from('products')
      .select('id')
      .eq('product_link', productData.product_link)
      .maybeSingle();

    if (existing?.id) {
      existingCount += 1;
      continue;
    }

    const saveRes = await fetch(`${baseUrl}/api/save-product`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productData,
          whatsapp_notify: config.post_whatsapp,
          telegram_notify: config.post_telegram,
          skip_cache_bump: true,
        }),
      });

    const saveResult = await saveRes.json().catch(() => ({}));
    if (!saveRes.ok || saveResult?.error) {
      console.warn('[Magalu AutoBot] Falha ao salvar produto:', saveResult?.error || saveRes.status);
      saveFailedCount += 1;
      continue;
    }

    imports.push({
      name: productData.name,
      category,
      queued_whatsapp: saveResult.whatsapp?.length || 0,
      queued_telegram: saveResult.telegram?.length || 0,
    });
  }

  return {
    imports,
    parsedCount: parsedProducts.length,
    existingCount,
    saveFailedCount,
  };
}

function resolveConfiguredCategories(_rawCategories, categoryMap) {
  return Object.keys(categoryMap);
}

function rotateCategories(categories) {
  if (!Array.isArray(categories) || categories.length <= 1) return categories;
  const offset = new Date().getUTCMinutes() % categories.length;
  return [...categories.slice(offset), ...categories.slice(0, offset)];
}

async function fetchPage(url) {
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return response.text();
  } catch (error) {
    console.warn('[Magalu AutoBot] Erro ao buscar página:', url, error.message);
    return null;
  }
}

function extractMagaluPrices(text) {
  const source = String(text || '').replace(/\s+/g, ' ').trim();
  if (!source) return { currentPrice: 0, oldPrice: 0 };

  const pixMatch = source.match(/ou\s*R\$\s*([\d.]+,\d{2})/i);
  const fullMatches = Array.from(source.matchAll(/R\$\s*([\d.]+,\d{2})/gi)).map((match) => parseBrazilianPrice(match[1]));
  const uniquePrices = fullMatches.filter((value, index, list) => Number.isFinite(value) && list.indexOf(value) === index);

  const currentPrice = Number.isFinite(parseBrazilianPrice(pixMatch?.[1]))
    ? parseBrazilianPrice(pixMatch?.[1])
    : (uniquePrices.length >= 2 ? uniquePrices[1] : (uniquePrices[0] || 0));

  let oldPrice = 0;
  if (uniquePrices.length) {
    oldPrice = uniquePrices[0];
  }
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
