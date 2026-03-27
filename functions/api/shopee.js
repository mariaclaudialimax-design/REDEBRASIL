import { createClient } from '@supabase/supabase-js';

export async function onRequestPost(context) {
  const { request, env } = context;
  
  try {
    const { action, params } = await request.json();

    // Prioridade absoluta para as chaves sincronizadas no ambiente
    let appId = (env.VITE_SHOPEE_APP_ID || '').trim();
    let secret = (env.SHOPEE_SECRET || '').trim();
    
    // FALLBACK: Apenas se não houver NADA no ambiente
    if (!appId || !secret) {
      console.log('Shopee keys missing in env. Checking Supabase fallback...');
      const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
      const { data: settings } = await supabase.from('settings').select('*').eq('id', 'global').single();
      
      if (settings) {
        appId = (settings.shopee_app_id || appId || '').trim();
        secret = (settings.shopee_secret || secret || '').trim();
        console.log('Keys loaded from Supabase: ', appId ? 'AppID OK' : 'AppID missing', secret ? 'Secret OK' : 'Secret missing');
      }
    }

    if (!appId || !secret) {
      console.error('Shopee Credentials Missing:', { appId: !!appId, secret: !!secret });
      return new Response(JSON.stringify({ error: 'Credenciais da Shopee ausentes. Por favor, configure no Painel Admin ou via Cloudflare Secrets.' }), { status: 400 });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const apiBase = 'https://open-api.affiliate.shopee.com.br/graphql';

    let query = '';
    let variables = {};

    if (action === 'getOfferList') {
        query = `
            query($keyword: String, $limit: Int, $page: Int, $sortType: Int, $listType: Int, $isAMSOffer: Boolean, $productCatId: Int) {
                productOfferV2(keyword: $keyword, limit: $limit, page: $page, sortType: $sortType, listType: $listType, isAMSOffer: $isAMSOffer, productCatId: $productCatId) {
                    nodes {
                        productName
                        productLink
                        offerLink
                        imageUrl
                        priceMin
                        priceMax
                        commissionRate
                        sales
                        ratingStar
                        shopName
                        shopType
                        priceDiscountRate
                        productCatIds
                    }
                }
            }
        `;
        variables = { 
            keyword: params.keyword || null, 
            limit: params.limit || 50,
            page: params.page || 1,
            sortType: params.sortType || 1,
            listType: params.listType || null,
            isAMSOffer: params.isAMSOffer || null,
            productCatId: params.productCatId || null
        };
    } else if (action === 'getShopOffers') {
        query = `
            query($keyword: String, $sortType: Int, $shopType: Int, $limit: Int, $page: Int) {
                shopOfferV2(keyword: $keyword, sortType: $sortType, shopType: $shopType, limit: $limit, page: $page) {
                    nodes {
                        shopId
                        shopName
                        shopType
                        commissionRate
                        offerLink
                        imageUrl
                    }
                }
            }
        `;
        variables = {
            keyword: params.keyword || null,
            sortType: params.sortType || 2,
            shopType: params.shopType || null,
            limit: params.limit || 50,
            page: params.page || 1
        };
    } else if (action === 'getCategoryList') {
        query = `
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
        variables = {};
    } else if (action === 'generateLink') {
        query = `
            mutation($input: ShortLinkInput!) {
                generateShortLink(input: $input) {
                    shortLink
                }
            }
        `;
        // subIds é array: [subId1, subId2, subId3]
        const subIds = [params.subId1, params.subId2, params.subId3].filter(Boolean);
        variables = { input: { originUrl: params.url, subIds: subIds.length ? subIds : undefined } };
    } else if (action === 'getConversionReport') {
        query = `
            query($startTime: Int!, $endTime: Int!, $limit: Int, $cursor: String) {
                conversionReport(startTime: $startTime, endTime: $endTime, limit: $limit, cursor: $cursor) {
                    nodes {
                        orderId
                        checkoutStatus
                        orderStatus
                        actualAmount
                        commissionAmount
                        subId1
                        checkoutTime
                        items {
                            productName
                            qty
                        }
                    }
                    pageInfo {
                        nextCursor
                    }
                }
            }
        `;
        variables = { 
            startTime: params.startTime, 
            endTime: params.endTime, 
            limit: params.limit || 50, 
            cursor: params.cursor 
        };
    }

    const body = JSON.stringify({ query, variables });
    
    // Shopee Signature: SHA256(AppId + Timestamp + Body + AppSecret)
    const signaturePayload = appId + timestamp + body + secret;
    
    // Web Crypto API SHA256 (Native for Cloudflare Workers)
    const msgUint8 = new TextEncoder().encode(signaturePayload);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const signature = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

    const response = await fetch(apiBase, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`
      },
      body
    });

    const data = await response.json();
    
    if (data.errors) {
      console.error('Shopee GraphQL Errors:', JSON.stringify(data.errors, null, 2));
      return new Response(JSON.stringify({ error: data.errors[0]?.message || 'Erro no GraphQL da Shopee' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error('Shopee Proxy Error:', err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
