import { createClient } from '@supabase/supabase-js';
import { runDispatchQueue } from './_dispatch-queue.js';
import { normalizeCategory, inferCategoryFromText } from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';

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

const DEFAULT_IMPORT_BATCH_SIZE = 4;
const MAX_PER_CATEGORY_IN_BATCH = 1;

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
  const appId = (env.VITE_SHOPEE_APP_ID || '').trim();
  const secret = (env.SHOPEE_SECRET || '').trim();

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

    if (diffMin < config.interval_min) {
      return jsonResponse({ message: `Ainda no intervalo. Faltam ${Math.round(config.interval_min - diffMin)} min.` }, 200);
    }

    const page = config.current_page || 1;
    console.log(`[AutoBot] Minerando página ${page}...`);

    if (!appId || !secret) {
      return jsonResponse({ error: 'Credenciais Shopee ausentes no ambiente Cloudflare.' }, 500);
    }

    const gqlQuery = `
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
    const variables = { limit: 50, page, listType: 2, isAMSOffer: true };
    const body = JSON.stringify({ query: gqlQuery, variables });
    const timestamp = Math.floor(Date.now() / 1000);
    const msgUint8 = new TextEncoder().encode(appId + timestamp + body + secret);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
    const sig = Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, '0')).join('');

    const shopeeRes = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${sig}`,
      },
      body,
    });

    const shopeeData = await shopeeRes.json();

    if (shopeeData.errors) {
      console.error('[AutoBot] Shopee API Error:', shopeeData.errors);
      return jsonResponse({ error: shopeeData.errors[0]?.message || 'Shopee GraphQL error' }, 500);
    }

    const rawProducts = shopeeData.data?.productOfferV2?.nodes || [];
    const categoryNodes = await fetchShopeeCategoryList(appId, secret);

    if (rawProducts.length === 0) {
      await supabase.from('automation_settings').update({ current_page: 1 }).eq('id', 'shopee_bot');
      return jsonResponse({ message: 'Shopee retornou vazio. Reiniciando contador de páginas.' });
    }

    const productLinks = rawProducts.map((p) => p.productLink);
    const { data: existingProducts } = await supabase
      .from('products')
      .select('product_link')
      .in('product_link', productLinks);

    const existingLinks = new Set(existingProducts?.map((p) => p.product_link) || []);
    const targetCategories = resolveConfiguredCategories(config?.categories);

    const candidates = rawProducts
      .filter((p) => !existingLinks.has(p.productLink))
      .map((p) => {
        const commRate = parseFloat(p.commissionRate || '0');
        const commission = commRate < 1 ? commRate * 100 : commRate;
        const nativeCategory = resolveShopeeNativeCategory(p.productCatIds, categoryNodes);
        const inferredCategory = normalizeCategory(nativeCategory) || inferCategoryFromText(`${p.productName || ''} ${nativeCategory || ''}`);
        const categoryMatch = inferredCategory ? targetCategories.includes(inferredCategory) : false;
        return { ...p, commission, nativeCategory: inferredCategory, categoryMatch };
      })
      .sort((a, b) => scoreCandidate(b, config.min_commission) - scoreCandidate(a, config.min_commission));

    const selectedProducts = selectBalancedProducts(candidates, targetCategories, config.min_commission);

    const nextPage = page >= 100 ? 1 : page + 1;

    if (!selectedProducts.length) {
      await supabase
        .from('automation_settings')
        .update({ current_page: nextPage, last_run: now.toISOString() })
        .eq('id', 'shopee_bot');
      return jsonResponse({ message: 'Shopee não retornou nada novo nem para fallback.' });
    }

    const baseUrl = (env.APP_URL || `${urlObj.protocol}//${urlObj.host}`).replace(/\/$/, '');
    const saveResults = [];
    let totalQueuedWhatsapp = 0;
    let totalQueuedTelegram = 0;

    for (const selectedProduct of selectedProducts) {
      const slug = generateSlug(selectedProduct.productName);
      const currentPrice = parseShopeePrice(selectedProduct.priceMin);
      const disc = selectedProduct.priceDiscountRate || 0;
      const oldPrice = disc > 0 ? currentPrice / (1 - disc / 100) : 0;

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
          whatsapp_notify: config.post_whatsapp,
          telegram_notify: config.post_telegram,
          skip_cache_bump: true,
        }),
      });

      const saveResult = await saveRes.json();
      saveResults.push({
        name: selectedProduct.productName,
        category: selectedProduct.nativeCategory || null,
        priority_match: Boolean(selectedProduct.categoryMatch),
        commission: `${selectedProduct.commission.toFixed(1)}%`,
        queued_whatsapp: saveResult.whatsapp?.length || 0,
        queued_telegram: saveResult.telegram?.length || 0,
      });
      totalQueuedWhatsapp += saveResult.whatsapp?.length || 0;
      totalQueuedTelegram += saveResult.telegram?.length || 0;
    }

    if (selectedProducts.length > 0) {
      await bumpProductsCacheVersion(env);
    }

    const dispatchResult = shouldDispatch && selectedProducts.length > 0
      ? await runDispatchQueue(env, { limit: 20 }).catch((error) => ({
        success: false,
        error: error.message,
      }))
      : { success: true, skipped: true, reason: shouldDispatch ? 'no-new-products' : 'dispatch-disabled' };

    await supabase
      .from('automation_settings')
      .update({ last_run: now.toISOString(), current_page: nextPage })
      .eq('id', 'shopee_bot');

    return jsonResponse({
      success: true,
      imported_count: selectedProducts.length,
      imports: saveResults,
      prioritized_categories: targetCategories,
      queued_whatsapp: totalQueuedWhatsapp,
      queued_telegram: totalQueuedTelegram,
      dispatch: dispatchResult,
    });
  } catch (err) {
    console.error('[AutoBot Error]', err);
    return jsonResponse({ error: err.message }, 500);
  }
}

async function fetchShopeeCategoryList(appId, secret) {
  const query = `
    query {
      categoryList {
        nodes {
          categoryId
          categoryName
          parentId
        }
      }
    }
  `;
  const body = JSON.stringify({ query, variables: {} });
  const timestamp = Math.floor(Date.now() / 1000);
  const msgUint8 = new TextEncoder().encode(appId + timestamp + body + secret);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const sig = Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, '0')).join('');

  const response = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${sig}`,
    },
    body,
  });

  const data = await response.json();
  if (data?.errors) {
    console.warn('[AutoBot] Falha ao buscar categorias da Shopee:', data.errors[0]?.message || data.errors);
    return [];
  }

  return data?.data?.categoryList?.nodes || [];
}

function resolveConfiguredCategories(rawCategories) {
  if (!Array.isArray(rawCategories) || !rawCategories.length) {
    return DEFAULT_TARGET_CATEGORIES;
  }

  const normalized = rawCategories.map((value) => normalizeCategory(value)).filter(Boolean);
  return normalized.length ? Array.from(new Set(normalized)) : DEFAULT_TARGET_CATEGORIES;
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
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') +
    '-' +
    Math.random().toString(36).substr(2, 5)
  );
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
