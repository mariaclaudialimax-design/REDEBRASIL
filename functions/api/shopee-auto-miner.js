import { createClient } from '@supabase/supabase-js';

// Robot Miner: Busca, filtra e publica ofertas da Shopee automaticamente.
// Gatilho: Cron a cada X minutos.

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
  const appId = env.VITE_SHOPEE_APP_ID;
  const secret = env.SHOPEE_SECRET;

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

    // 2. Verificar se está dentro do intervalo (ex: a cada 10 min)
    const now = new Date();
    const lastRun = config.last_run ? new Date(config.last_run) : new Date(0);
    const diffMin = (now - lastRun) / (1000 * 60);

    if (diffMin < config.interval_min) {
      return jsonResponse({ message: `Ainda no intervalo. Faltam ${Math.round(config.interval_min - diffMin)} min.` }, 200);
    }

    // 3. Buscar produtos na Shopee (Página Atual do Robô)
    const page = config.current_page || 1;
    console.log(`[AutoBot] Minerando página ${page}...`);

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
    const variables = { limit: 50, page, listType: 2, isAMSOffer: true }; // AMS Offer (mais comissão)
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
    const rawProducts = shopeeData.data?.productOfferV2?.nodes || [];

    if (rawProducts.length === 0) {
      // Reinicia pág se vazio
      await supabase.from('automation_settings').update({ current_page: 1 }).eq('id', 'shopee_bot');
      return jsonResponse({ message: 'Shopee retornou vazio. Reiniciando contador de páginas.' });
    }

    // 4. Filtrar Melhor Produto (Deduplicação e Critérios)
    let selectedProduct = null;
    for (const p of rawProducts) {
      const commRate = parseFloat(p.commissionRate || '0');
      const commission = commRate < 1 ? commRate * 100 : commRate;

      // Filtro 1: Comissão Mínima
      if (commission < config.min_commission) continue;

      // Filtro 2: Já existe esse LINK exato?
      const { data: existsLink } = await supabase
        .from('products')
        .select('id')
        .eq('product_link', p.productLink)
        .maybeSingle();
      if (existsLink) continue;

      // Filtro 3: DIVERSIDADE DE NICHO (Evitar flood de um só tipo de produto, ex: Tintas)
      const firstWord = p.productName.split(' ')[0].replace(/[^a-zA-Z]/g, '');
      if (firstWord.length > 3) { // Ignora palavras curtas como 'O', 'De', 'Kit'
        const twelveHoursAgo = new Date(now.getTime() - (12 * 60 * 60 * 1000)).toISOString();
        const { count: nicheCount } = await supabase
          .from('products')
          .select('*', { count: 'exact', head: true })
          .ilike('name', `${firstWord}%`)
          .gt('created_at', twelveHoursAgo);
        
        // Se já postamos 3+ itens desse nicho nas últimas 12h, pula para variar o feed
        if (nicheCount && nicheCount >= 3) {
          console.log(`[AutoBot] Niche flood detected for "${firstWord}" (${nicheCount}). Skipping...`);
          continue; 
        }
      }

      // Filtro 4: DEDUPLICAÇÃO POR NOME (Similaridade)
      const searchTerms = p.productName.split(' ').slice(0, 3).join(' ');
      const { data: similarName } = await supabase
        .from('products')
        .select('id, created_at')
        .ilike('name', `%${searchTerms}%`)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (similarName) {
        const lastIdentical = new Date(similarName.created_at);
        if ((now - lastIdentical) / (1000 * 60 * 60) < 24) continue;
      }

      selectedProduct = p;
      selectedProduct.commission = commission;
      break;
    }

    const nextPage = page >= 100 ? 1 : page + 1;

    if (!selectedProduct) {
      // Nenhum produto novo nessa página, pula para a próxima página no próximo ciclo
      await supabase.from('automation_settings')
        .update({ current_page: nextPage, last_run: now.toISOString() })
        .eq('id', 'shopee_bot');
      return jsonResponse({ message: 'Todos produtos da página já foram postados. Pulando.' });
    }

    // 5. Salvar e Auto-Postar (Avança de página para o próximo robô pegar novidades)
    const slug = generateSlug(selectedProduct.productName);
    const currentPrice = parseFloat(selectedProduct.priceMin);
    const disc = selectedProduct.priceDiscountRate || 0;
    const oldPrice = disc > 0 ? (currentPrice / (1 - (disc / 100))) : 0;

    const productData = {
      name: selectedProduct.productName,
      slug,
      short_url: `${env.APP_URL || ''}/${slug}`,
      image_url: selectedProduct.imageUrl,
      price: currentPrice,
      old_price: oldPrice,
      affiliate_url: selectedProduct.productLink, // SALVAR LINK CRU (para redirect dinâmico no site)
      product_link: selectedProduct.productLink,
      platform: 'shopee',
      description: 'Oferta importada automaticamente pelo Robô Rede Brasil.',
      bullet_points: ['Melhor Preço do Ano', 'Oferta por Tempo Limitado', 'Entrega Rápida']
    };

    // Detectar a baseUrl dinamicamente (Local ou Cloudflare)
    const urlObj = new URL(request.url);
    const baseUrl = env.APP_URL || `${urlObj.protocol}//${urlObj.host}`;
    
    // Salvar via API interna (para disparar notificações WA/TG)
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

    // 6. Atualizar Estado da Automação
    await supabase.from('automation_settings')
      .update({ 
        last_run: now.toISOString(),
        current_page: nextPage 
      })
      .eq('id', 'shopee_bot');

    return jsonResponse({ 
      success: true, 
      product: selectedProduct.productName, 
      commission: selectedProduct.commission.toFixed(1) + '%',
      wa: saveResult.whatsapp?.ok || 'skip',
      tg: saveResult.telegram?.ok || 'skip'
    });

  } catch (err) {
    console.error('[AutoBot Error]', err);
    return jsonResponse({ error: err.message }, 500);
  }
}

function generateSlug(text) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Math.random().toString(36).substr(2, 5);
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
