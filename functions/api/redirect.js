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
      .select('affiliate_url, product_link, name, price, coupon_code, platform')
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

    // Tracking não-fatal: se tabela não existir, não quebra o redirect
    try {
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
    } catch (trackErr) {
      console.error('[Redirect] Tracking insert failed (non-fatal):', trackErr.message);
    }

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

    // 5. Retornar página de redirecionamento minimalista (Sem cabeçalho)
    const delay = product.coupon_code ? 5000 : 2000;
    const platformName = product.platform ? product.platform.charAt(0).toUpperCase() + product.platform.slice(1) : 'Loja';

    const html = `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Redirecionando... | Rede Brasil Ofertas</title>
      <style>
        body { 
          margin: 0; padding: 0; 
          display: flex; align-items: center; justify-content: center; 
          height: 100vh; background-color: #f7f9fc; 
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          color: #1a202c;
        }
        .card { 
          background: white; padding: 2rem; border-radius: 1rem; 
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
          max-width: 400px; width: 90%; text-align: center;
        }
        .loader {
          border: 3px solid #f3f3f3; border-top: 3px solid #3182ce;
          border-radius: 50%; width: 30px; height: 30px;
          animation: spin 1s linear infinite; margin: 0 auto 1.5rem;
        }
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        h1 { font-size: 1.25rem; margin-bottom: 0.5rem; font-weight: 700; }
        p { color: #4a5568; font-size: 0.875rem; line-height: 1.5; }
        .coupon-box {
          margin: 1.5rem 0; padding: 1rem; background: #ebf8ff;
          border: 2px dashed #4299e1; border-radius: 0.5rem;
        }
        .coupon-label { font-size: 0.75rem; color: #2b6cb0; text-transform: uppercase; font-weight: 700; margin-bottom: 0.25rem; }
        .coupon-code { font-size: 1.5rem; font-weight: 800; color: #2c5282; letter-spacing: 0.05em; }
        .copy-btn {
          margin-top: 0.5rem; background: #3182ce; color: white; border: none;
          padding: 0.5rem 1rem; border-radius: 0.25rem; cursor: pointer; font-weight: 600;
        }
        .timer { font-size: 0.75rem; color: #a0aec0; margin-top: 2rem; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="loader"></div>
        <h1>Estamos te levando para a ${platformName}</h1>
        <p>Aguarde uns instantes enquanto preparamos o seu desconto especial.</p>
        
        ${product.coupon_code ? `
          <div class="coupon-box">
            <div class="coupon-label">Cupom de Desconto</div>
            <div class="coupon-code" id="coupon">${product.coupon_code}</div>
            <button class="copy-btn" onclick="copyCoupon()">Copiar Cupom</button>
          </div>
          <p style="font-size: 11px; color: #e53e3e;">Copiou? Agora é só colar no carrinho da loja!</p>
        ` : ''}

        <div class="timer">Redirecionando em <span id="secs">${delay/1000}</span> segundos...</div>
      </div>

      <script>
        let timeLeft = ${delay/1000};
        const timerEl = document.getElementById('secs');
        
        const countdown = setInterval(() => {
          timeLeft--;
          if (timerEl) timerEl.innerText = timeLeft;
          if (timeLeft <= 0) {
            clearInterval(countdown);
            window.location.href = "${redirectUrl}";
          }
        }, 1000);

        function copyCoupon() {
          const coupon = document.getElementById('coupon').innerText;
          navigator.clipboard.writeText(coupon);
          document.querySelector('.copy-btn').innerText = 'Copiado! ✅';
          setTimeout(() => {
             document.querySelector('.copy-btn').innerText = 'Copiar Cupom';
          }, 2000);
        }
        
        // Redirecionamento de segurança caso o JS trave
        setTimeout(() => {
          window.location.href = "${redirectUrl}";
        }, ${delay + 500});
      </script>
    </body>
    </html>
    `;

    return new Response(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });

  } catch (err) {
    console.error('Redirect Logic Error:', err);
    return new Response('Erro ao processar redirecionamento.', { status: 500 });
  }
}
