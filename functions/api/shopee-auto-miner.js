import { createClient } from '@supabase/supabase-js';
import { runDispatchQueue } from './_dispatch-queue.js';
import { normalizeCategory, inferCategoryFromText } from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';
import { BOT_IMPORT_LIMITS } from './automation-profiles.js';
import { runWithConcurrency } from './_automation-utils.js';

const DEFAULT_TARGET_CATEGORIES = [
  'Eletrônicos',
  'Casa e Decoração',
  'Esportes e Lazer',
  'Moda e Acessórios',
  'Automotivo',
  'Bebês',
  'Pet',
  'Pesca',
  'Beleza e Saúde',
  'Alimentos e Bebidas',
];

const DEFAULT_IMPORT_BATCH_SIZE = BOT_IMPORT_LIMITS.shopee.importPerRun;
const MAX_PER_CATEGORY_IN_BATCH = BOT_IMPORT_LIMITS.shopee.maxPerCategoryPerRun;
const SHOPEE_PAGE_SIZE = 50;
const SHOPEE_MAX_PAGE_SCANS_PER_RUN = 24;
const SHOPEE_SAVE_CONCURRENCY = 4;
const SHOPEE_MAX_PAGE = 5000;
const SHOPEE_TARGET_POOL_SIZE = Math.max(
  DEFAULT_IMPORT_BATCH_SIZE * 8,
  SHOPEE_PAGE_SIZE * SHOPEE_MAX_PAGE_SCANS_PER_RUN,
);

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
  const appId = String(env.VITE_SHOPEE_APP_ID || '').trim();
  const secret = String(env.SHOPEE_SECRET || '').trim();

  try {
    const urlObj = new URL(request.url);
    const shouldDispatch = urlObj.searchParams.get('dispatch') !== '0';
    const { data: config, error: configError } = await supabase
      .from('automation_settings')
      .select('*')
      .eq('id', 'shopee_bot')
      .single();

    if (configError || !config || !config.is_active) {
      return jsonResponse({ message: 'Automação desativada ou não configurada.' }, 200);
    }

    const now = new Date();
    const lastRun = config.last_run ? new Date(config.last_run) : new Date(0);
    const diffMin = (now - lastRun) / (1000 * 60);

    if (diffMin < Number(config.interval_min || 0)) {
      return jsonResponse({ message: `Ainda no intervalo. Faltam ${Math.round(config.interval_min - diffMin)} min.` }, 200);
    }

    if (!appId || !secret) {
      return jsonResponse({ error: 'Credenciais Shopee ausentes no ambiente Cloudflare.' }, 500);
    }

    const startingPage = Math.max(1, Number(config.current_page || 1));
    await persistShopeeProgress(supabase, {
      currentPage: startingPage,
      lastRunIso: now.toISOString(),
    });
    console.log(`[Shopee AutoBot] Minerando a partir da página ${startingPage}...`);

    const categoryNodes = await fetchShopeeCategoryList(appId, secret);
    const { rawProducts, nextPage, scannedPages } = await collectShopeeOfferPages({
      appId,
      secret,
      startingPage,
    });

    if (!rawProducts.length) {
      await persistShopeeProgress(supabase, {
        currentPage: nextPage,
        lastRunIso: now.toISOString(),
      });
      return jsonResponse({
        message: 'Shopee não retornou produtos novos nas páginas analisadas.',
        scanned_pages: scannedPages,
        next_page: nextPage,
      });
    }

    const dedupedRawProducts = dedupeShopeeProducts(rawProducts);
    const productLinks = dedupedRawProducts.map((product) => product.productLink).filter(Boolean);
    const existingLinks = await loadExistingShopeeLinks(supabase, productLinks);
    const targetCategories = resolveConfiguredCategories(config?.categories);

    const candidates = dedupedRawProducts
      .filter((product) => !existingLinks.has(product.productLink))
      .map((product) => {
        const commissionRate = parseFloat(product.commissionRate || '0');
        const commission = commissionRate < 1 ? commissionRate * 100 : commissionRate;
        const nativeCategory = resolveShopeeNativeCategory(product.productCatIds, categoryNodes);
        const inferredCategory =
          normalizeCategory(nativeCategory) ||
          inferCategoryFromText(`${product.productName || ''} ${nativeCategory || ''}`);
        const categoryMatch = inferredCategory ? targetCategories.includes(inferredCategory) : false;
        return {
          ...product,
          commission,
          nativeCategory: inferredCategory,
          categoryMatch,
        };
      })
      .sort((a, b) => scoreCandidate(b, config.min_commission) - scoreCandidate(a, config.min_commission));

    const selectedProducts = selectBalancedProducts(candidates, targetCategories, config.min_commission);

    if (!selectedProducts.length) {
      await persistShopeeProgress(supabase, {
        currentPage: nextPage,
        lastRunIso: now.toISOString(),
      });
      return jsonResponse({
        message: 'Shopee não encontrou produtos inéditos suficientes neste ciclo.',
        candidate_count: candidates.length,
        scanned_pages: scannedPages,
        next_page: nextPage,
      });
    }

    const baseUrl = (env.APP_URL || `${urlObj.protocol}//${urlObj.host}`).replace(/\/$/, '');
    const saveResults = (await runWithConcurrency(selectedProducts, SHOPEE_SAVE_CONCURRENCY, async (selectedProduct) => {
      const slug = generateSlug(selectedProduct.productName);
      const currentPrice = parseShopeePrice(selectedProduct.priceMin);
      const discountRate = Number(selectedProduct.priceDiscountRate || 0);
      const oldPrice = discountRate > 0 ? currentPrice / (1 - discountRate / 100) : 0;

      const productData = {
        name: selectedProduct.productName,
        slug,
        image_url: selectedProduct.imageUrl,
        price: currentPrice,
        old_price: oldPrice,
        affiliate_url: selectedProduct.productLink,
        product_link: selectedProduct.productLink,
        platform: 'shopee',
        category: selectedProduct.nativeCategory || resolveShopeeNativeCategory(selectedProduct.productCatIds, categoryNodes),
        description: 'Oferta importada automaticamente pelo Robô Rede Brasil.',
        bullet_points: [],
      };

      const saveRes = await fetch(`${baseUrl}/api/save-product`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productData,
          whatsapp_notify: false,
          telegram_notify: false,
          skip_cache_bump: true,
          defer_distribution: true,
        }),
      });

      const saveResult = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok || saveResult?.error) {
        console.warn('[Shopee AutoBot] Falha ao salvar produto:', saveResult?.error || saveRes.status);
        return null;
      }

      return {
        name: selectedProduct.productName,
        category: selectedProduct.nativeCategory || null,
        priority_match: Boolean(selectedProduct.categoryMatch),
        commission: `${selectedProduct.commission.toFixed(1)}%`,
        queued_whatsapp: saveResult.whatsapp?.length || 0,
        queued_telegram: saveResult.telegram?.length || 0,
      };
    })).filter(Boolean);

    const importedCount = saveResults.length;
    const totalQueuedWhatsapp = saveResults.reduce((sum, item) => sum + Number(item.queued_whatsapp || 0), 0);
    const totalQueuedTelegram = saveResults.reduce((sum, item) => sum + Number(item.queued_telegram || 0), 0);

    if (importedCount > 0) {
      await bumpProductsCacheVersion(env);
    }

    const dispatchResult = shouldDispatch && importedCount > 0
      ? await runDispatchQueue(env, { limit: 20 }).catch((error) => ({
        success: false,
        error: error.message,
      }))
      : { success: true, skipped: true, reason: shouldDispatch ? 'no-new-products' : 'dispatch-disabled' };

    await persistShopeeProgress(supabase, {
      currentPage: nextPage,
      lastRunIso: now.toISOString(),
    });

    return jsonResponse({
      success: true,
      imported_count: importedCount,
      imports: saveResults,
      prioritized_categories: targetCategories,
      candidate_count: candidates.length,
      scanned_pages: scannedPages,
      next_page: nextPage,
      queued_whatsapp: totalQueuedWhatsapp,
      queued_telegram: totalQueuedTelegram,
      dispatch: dispatchResult,
    });
  } catch (err) {
    console.error('[Shopee AutoBot Error]', err);
    return jsonResponse({ error: err.message }, 500);
  }
}

async function persistShopeeProgress(supabase, { currentPage, lastRunIso }) {
  const safePage = Math.min(
    SHOPEE_MAX_PAGE,
    Math.max(1, Math.trunc(Number(currentPage) || 1)),
  );
  const payload = {
    current_page: safePage,
    last_run: lastRunIso,
  };

  const updateResult = await supabase
    .from('automation_settings')
    .update(payload)
    .eq('id', 'shopee_bot')
    .select('id, current_page, last_run')
    .maybeSingle();

  if (!updateResult.error && updateResult.data) {
    return updateResult.data;
  }

  console.warn(
    '[Shopee AutoBot] Falha ao persistir progresso via update:',
    updateResult.error?.message || 'linha nao encontrada',
  );

  const upsertResult = await supabase
    .from('automation_settings')
    .upsert([{ id: 'shopee_bot', ...payload }], { onConflict: 'id' })
    .select('id, current_page, last_run')
    .maybeSingle();

  if (!upsertResult.error && upsertResult.data) {
    return upsertResult.data;
  }

  console.error(
    '[Shopee AutoBot] Falha ao persistir progresso via upsert:',
    upsertResult.error?.message || 'linha nao encontrada',
  );

  const lastRunOnlyResult = await supabase
    .from('automation_settings')
    .update({ last_run: lastRunIso })
    .eq('id', 'shopee_bot')
    .select('id, current_page, last_run')
    .maybeSingle();

  if (lastRunOnlyResult.error) {
    console.error(
      '[Shopee AutoBot] Falha ao persistir last_run isoladamente:',
      lastRunOnlyResult.error.message,
    );
    return null;
  }

  return lastRunOnlyResult.data || null;
}

async function collectShopeeOfferPages({ appId, secret, startingPage }) {
  const rawProducts = [];
  let currentPage = startingPage;
  let scannedPages = 0;

  for (let scan = 0; scan < SHOPEE_MAX_PAGE_SCANS_PER_RUN; scan += 1) {
    const pageProducts = await fetchShopeeOfferPage(appId, secret, currentPage);
    scannedPages += 1;

    if (!pageProducts.length) {
      return {
        rawProducts,
        scannedPages,
        nextPage: 1,
      };
    }

    rawProducts.push(...pageProducts);
    currentPage = currentPage >= SHOPEE_MAX_PAGE ? 1 : currentPage + 1;

    if (rawProducts.length >= SHOPEE_TARGET_POOL_SIZE) {
      break;
    }
  }

  return {
    rawProducts,
    scannedPages,
    nextPage: currentPage,
  };
}

async function fetchShopeeOfferPage(appId, secret, page) {
  const query = `
    query($limit: Int, $page: Int, $listType: Int, $isAMSOffer: Boolean) {
      productOfferV2(limit: $limit, page: $page, listType: $listType, isAMSOffer: $isAMSOffer) {
        nodes {
          productName
          productLink
          offerLink
          imageUrl
          priceMin
          commissionRate
          priceDiscountRate
          productCatIds
        }
      }
    }
  `;

  const payload = {
    query,
    variables: { limit: SHOPEE_PAGE_SIZE, page, listType: 2, isAMSOffer: true },
  };

  const response = await callShopeeGraphQL(appId, secret, payload);
  if (response?.errors) {
    throw new Error(response.errors[0]?.message || 'Shopee GraphQL error');
  }

  return response?.data?.productOfferV2?.nodes || [];
}

async function fetchShopeeCategoryList(appId, secret) {
  const payload = {
    query: `
      query {
        categoryList {
          nodes {
            categoryId
            categoryName
            parentId
          }
        }
      }
    `,
    variables: {},
  };

  const data = await callShopeeGraphQL(appId, secret, payload);
  if (data?.errors) {
    console.warn('[Shopee AutoBot] Falha ao buscar categorias da Shopee:', data.errors[0]?.message || data.errors);
    return [];
  }

  return data?.data?.categoryList?.nodes || [];
}

async function callShopeeGraphQL(appId, secret, payload) {
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000);
  const msgUint8 = new TextEncoder().encode(appId + timestamp + body + secret);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const signature = Array.from(new Uint8Array(hashBuffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

  const response = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`,
    },
    body,
  });

  return response.json();
}

async function loadExistingShopeeLinks(supabase, productLinks) {
  const uniqueLinks = [...new Set((productLinks || []).filter(Boolean))];
  if (!uniqueLinks.length) return new Set();

  const { data, error } = await supabase
    .from('products')
    .select('product_link')
    .in('product_link', uniqueLinks);

  if (error) {
    console.warn('[Shopee AutoBot] Falha ao consultar links existentes:', error.message);
    return new Set();
  }

  return new Set((data || []).map((item) => item.product_link).filter(Boolean));
}

function dedupeShopeeProducts(products) {
  const seenLinks = new Set();
  const deduped = [];

  for (const product of products || []) {
    const link = String(product?.productLink || '').trim();
    if (!link || seenLinks.has(link)) continue;
    seenLinks.add(link);
    deduped.push(product);
  }

  return deduped;
}

function resolveConfiguredCategories(_rawCategories) {
  return DEFAULT_TARGET_CATEGORIES;
}

function scoreCandidate(candidate, minCommission = 0) {
  const commissionScore = Number(candidate?.commission || 0);
  const thresholdBonus = commissionScore >= Number(minCommission || 0) ? 20 : 0;
  const categoryBonus = candidate?.categoryMatch ? 100 : 0;
  return categoryBonus + thresholdBonus + commissionScore;
}

function selectBalancedProducts(candidates, targetCategories, minCommission) {
  const selected = [];
  const selectedLinks = new Set();
  const perCategory = new Map();

  for (const category of targetCategories) {
    if (selected.length >= DEFAULT_IMPORT_BATCH_SIZE) break;

    const match = candidates.find((candidate) => {
      if (selectedLinks.has(candidate.productLink)) return false;
      if (candidate.nativeCategory !== category) return false;
      if (candidate.commission < Number(minCommission || 0)) return false;
      return (perCategory.get(category) || 0) < MAX_PER_CATEGORY_IN_BATCH;
    });

    if (!match) continue;
    selected.push(match);
    selectedLinks.add(match.productLink);
    perCategory.set(category, (perCategory.get(category) || 0) + 1);
  }

  for (const candidate of candidates) {
    if (selected.length >= DEFAULT_IMPORT_BATCH_SIZE) break;
    if (selectedLinks.has(candidate.productLink)) continue;

    const categoryKey = candidate.nativeCategory || '_fallback';
    const currentCount = perCategory.get(categoryKey) || 0;
    const maxPerCategory = candidate.categoryMatch ? MAX_PER_CATEGORY_IN_BATCH : 2;
    if (currentCount >= maxPerCategory) continue;

    selected.push(candidate);
    selectedLinks.add(candidate.productLink);
    perCategory.set(categoryKey, currentCount + 1);
  }

  return selected;
}

function resolveShopeeNativeCategory(productCatIds, categoryNodes) {
  if (!Array.isArray(productCatIds) || !productCatIds.length || !Array.isArray(categoryNodes) || !categoryNodes.length) {
    return null;
  }

  const byId = new Map(categoryNodes.map((node) => [String(node.categoryId), node]));
  const candidateIds = productCatIds.map((id) => String(id)).reverse();

  for (const categoryId of candidateIds) {
    const lineage = [];
    let current = byId.get(categoryId);
    let safety = 0;

    while (current && safety < 10) {
      lineage.unshift(current.categoryName);
      current = current.parentId ? byId.get(String(current.parentId)) : null;
      safety += 1;
    }

    const pathText = lineage.join(' > ');
    const resolved = normalizeCategory(pathText) || inferCategoryFromText(pathText);
    if (resolved) return resolved;
  }

  return null;
}

function parseShopeePrice(raw) {
  if (!raw) return 0;
  const str = String(raw).replace(/[^0-9.,]/g, '');
  if (str.includes(',')) {
    return parseFloat(str.replace(/\./g, '').replace(',', '.'));
  }
  return parseFloat(str);
}

function generateSlug(text) {
  return (
    String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') +
    '-' +
    Math.random().toString(36).slice(2, 7)
  );
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
