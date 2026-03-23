export async function onRequestPost(context) {
  const { request, env } = context;
  
  try {
    const { action, params } = await request.json();

    const appId = env.VITE_SHOPEE_APP_ID || '';
    const secret = env.SHOPEE_SECRET || '';

    if (!appId || !secret) {
      return new Response(JSON.stringify({ error: 'Credenciais da Shopee ausentes no servidor.' }), { status: 400 });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const apiBase = 'https://open-api.affiliate.shopee.com.br/graphql';

    let query = '';
    let variables = {};

    if (action === 'getOfferList') {
        query = `
            query($keyword: String, $limit: Int, $page: Int) {
                shopeeOfferV2(keyword: $keyword, limit: $limit, page: $page, sortType: 1) {
                    nodes {
                        offerName
                        offerLink
                        imageUrl
                        price
                        commissionRate
                    }
                    pageInfo {
                        totalCount
                    }
                }
            }
        `;
        variables = { keyword: params.keyword || '', limit: params.limit || 12, page: params.page || 1 };
    } else if (action === 'generateLink') {
        query = `
            mutation($originUrl: String!) {
                generateShortLink(originUrl: $originUrl) {
                    shortLink
                }
            }
        `;
        variables = { originUrl: params.url };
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
    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error('Shopee Proxy Error:', err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
