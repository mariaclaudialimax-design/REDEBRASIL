import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const productId = url.searchParams.get('id');

  if (!productId) {
    return new Response('Produto não especificado.', { status: 400 });
  }

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    // 1. Buscar produto do banco
    const { data: product, error: productError } = await supabase
      .from('products')
      .select('affiliate_url, product_link, name, price')
      .eq('id', productId)
      .single();

    if (productError || !product) {
      return new Response('Produto não encontrado.', { status: 404 });
    }

    // 2. Capturar metadados para rastreamento CAPI
    const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Real-IP');
    const ua = request.headers.get('User-Agent');
    const cf = request.cf || {};
    const city = cf.city || request.headers.get('cf-ipcity');
    const region = cf.region || cf.regionCode || request.headers.get('cf-region-code');
    const postalCode = cf.postalCode || request.headers.get('cf-postal-code');
    const country = request.headers.get('cf-ipcountry') || cf.country;
    const cookieHeader = request.headers.get('Cookie') || '';
    
    const fbp = cookieHeader.match(/_fbp=([^;]+)/)?.[1];
    const fbc = cookieHeader.match(/_fbc=([^;]+)/)?.[1];

    // 3. Gerar traceId ALFANUMÉRICO (Shopee rejeita _, - nos subIds)
    const traceId = `RB${Date.now()}${Math.random().toString(36).substr(2, 6)}`;

    await supabase
      .from('clicks_tracking')
      .insert({
        product_id: productId,
        platform: 'shopee',
        fbp,
        fbc,
        ip_address: ip,
        user_agent: ua,
        shopee_subid: traceId,
        city,
        region,
        postal_code: postalCode,
        country
      });

    // 4. Gerar link de afiliado com subIds via Shopee API
    // Usa product_link (URL crua) como originUrl → Shopee adiciona afiliado + subIds
    const originUrl = product.product_link || product.affiliate_url;
    let redirectUrl = product.affiliate_url || originUrl;
    console.log('[Redirect] Product:', productId, '| Origin URL:', originUrl, '| TraceId:', traceId);

    try {
      const appId = env.VITE_SHOPEE_APP_ID || '';
      const secret = env.SHOPEE_SECRET || '';

      if (appId && secret) {
        const query = `
          mutation($input: ShortLinkInput!) {
            generateShortLink(input: $input) { shortLink }
          }
        `;
        const variables = {
          input: {
            originUrl: originUrl,
            subIds: [traceId, 'redebrasil']
          }
        };
        const body = JSON.stringify({ query, variables });
        const timestamp = Math.floor(Date.now() / 1000);
        const signaturePayload = appId + timestamp + body + secret;
        const msgUint8 = new TextEncoder().encode(signaturePayload);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const signature = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

        const shopeeRes = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`
          },
          body
        });

        const shopeeData = await shopeeRes.json();
        console.log('[Redirect] Shopee response:', JSON.stringify(shopeeData));
        
        const shortLink = shopeeData.data?.generateShortLink?.shortLink;
        if (shortLink) {
          redirectUrl = shortLink;
          console.log('[Redirect] ✅ Generated tracked link:', shortLink);
        } else {
          console.log('[Redirect] ⚠️ No shortLink returned, using original');
        }
      } else {
        console.log('[Redirect] ⚠️ Shopee credentials missing, using original');
      }
    } catch (e) {
      console.error('[Redirect] ❌ generateShortLink failed:', e.message);
    }

    // 5. Redirecionar o usuário
    console.log('[Redirect] → Final URL:', redirectUrl);
    return Response.redirect(redirectUrl, 302);

  } catch (err) {
    console.error('Redirect Logic Error:', err);
    return new Response('Erro ao processar redirecionamento.', { status: 500 });
  }
}
