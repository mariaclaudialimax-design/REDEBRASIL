import { createClient } from '@supabase/supabase-js';
import { runDispatchQueue } from './_dispatch-queue.js';
import { normalizeCategory, inferCategoryFromText } from './category-utils.js';

// Robot Miner: Busca, filtra e publica ofertas da Shopee automaticamente.
// Gatilho: Cron a cada X minutos via shopee-cron Worker.

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
  const appId = (env.VITE_SHOPEE_APP_ID || '').trim();
  const secret = (env.SHOPEE_SECRET || '').trim();

  try {
    // 1. Verificar Configurações de Automação
    const { data: config, error: configError } = await supabase
      .from('automation_settings')
      .select('*')
      .eq('id', 'shopee_bot')
      .single();

    if (configError || !config || !config.is_active) {
      return jsonResponse({ message: 'Automação desativada ou não configurada.' }, 200);
    }

    // 2. Verificar intervalo
    const now = new Date();
    const lastRun = config.last_run ? new Date(config.last_run) : new Date(0);
    const diffMin = (now - lastRun) / (1000 * 60);

    if (diffMin < config.interval_min) {
      return jsonResponse({ message: `Ainda no intervalo. Faltam ${Math.round(config.interval_min - diffMin)} min.` }, 200);
    }

    // 3. Buscar produtos na Shopee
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
    const sig = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');

    const shopeeRes = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${sig}`
      },
      body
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

    // 4. Filtrar Melhor Produto (Deduplicação em LOTE para evitar limite de subrequests)
    const productLinks = rawProducts.map(p => p.productLink);
    const { data: existingProducts } = await supabase
      .from('products')
      .select('product_link')
      .in('product_link', productLinks);

    const existingLinks = new Set(existingProducts?.map(p => p.product_link) || []);

    let selectedProduct = null;
    let fallbackProduct = null;

    for (const p of rawProducts) {
      const commRate = parseFloat(p.commissionRate || '0');
      const commission = commRate < 1 ? commRate * 100 : commRate;

      // 🛑 DEDUPLICAÇÃO EM MEMÓRIA (Muito mais rápido e seguro)
      if (existingLinks.has(p.productLink)) continue;

      const candidate = { ...p, commission };

      // ✅ PRIORIDADE 1: Bateu a comissão mínima?
      if (commission >= config.min_commission) {
        selectedProduct = candidate;
        break;
      }

      // ✅ PRIORIDADE 2: Melhor fallback da página
      if (!fallbackProduct || commission > fallbackProduct.commission) {
        fallbackProduct = candidate;
      }
    }

    // Se não achou nenhum com comissão alta, usa o melhor disponível
    if (!selectedProduct && fallbackProduct) {
      selectedProduct = fallbackProduct;
    }

    const nextPage = page >= 100 ? 1 : page + 1;

    if (!selectedProduct) {
      await supabase.from('automation_settings')
        .update({ current_page: nextPage, last_run: now.toISOString() })
        .eq('id', 'shopee_bot');
      return jsonResponse({ message: 'Shopee não retornou nada novo nem para fallback.' });
    }

    // 5. Montar produto e salvar via API interna
    const slug = generateSlug(selectedProduct.productName);
    const currentPrice = parseShopeePrice(selectedProduct.priceMin);
    const disc = selectedProduct.priceDiscountRate || 0;
    const oldPrice = disc > 0 ? (currentPrice / (1 - (disc / 100))) : 0;

    const productData = {
      name: selectedProduct.productName,
      slug,
      image_url: selectedProduct.imageUrl,
      price: currentPrice,
      old_price: oldPrice,
      affiliate_url: selectedProduct.productLink,
      product_link: selectedProduct.productLink,
      platform: 'shopee',
      category: resolveShopeeNativeCategory(selectedProduct.productCatIds, categoryNodes),
      description: 'Oferta importada automaticamente pelo Robô Rede Brasil.',
      bullet_points: []
    };

    const urlObj = new URL(request.url);
    const baseUrl = (env.APP_URL || `${urlObj.protocol}//${urlObj.host}`).replace(/\/$/, '');

    const saveRes = await fetch(`${baseUrl}/api/save-product`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productData,
        whatsapp_notify: config.post_whatsapp,
        telegram_notify: config.post_telegram
      })
    });

    const saveResult = await saveRes.json();
    const dispatchResult = await runDispatchQueue(env, { limit: 20 }).catch((error) => ({
      success: false,
      error: error.message,
    }));

    // 6. Atualizar Estado da Automação
    await supabase.from('automation_settings')
      .update({ last_run: now.toISOString(), current_page: nextPage })
      .eq('id', 'shopee_bot');

    return jsonResponse({
      success: true,
      product: selectedProduct.productName,
      commission: selectedProduct.commission.toFixed(1) + '%',
      queued_whatsapp: saveResult.whatsapp?.length || 0,
      queued_telegram: saveResult.telegram?.length || 0,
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
      'Authorization': `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${sig}`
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
  // Remove qualquer formatação de moeda
  const str = String(raw).replace(/[^0-9.,]/g, '');
  // Se vier com vírgula como separador decimal (ex: "2.449,00" → BR format)
  if (str.includes(',')) {
    return parseFloat(str.replace(/\./g, '').replace(',', '.'));
  }
  // Se vier como float puro (ex: "2449.00" ou "2.449")
  const val = parseFloat(str);
  return val;
}

function generateSlug(text) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Math.random().toString(36).substr(2, 5);
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
