import { createClient } from '@supabase/supabase-js';
import { shouldHardBlockByCountry, shouldSkipHeavyTracking } from '../_utils/request-guards.js';

function readCookie(cookieHeader, name) {
  const match = String(cookieHeader || '').match(new RegExp(`(?:^|; )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function makeFbp() {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1000000000);
  return `fb.1.${timestamp}.${random}`;
}

function makeFbc(fbclid) {
  return `fb.1.${Date.now()}.${fbclid}`;
}

function appendTrackingCookies(headers, url, fbp, fbc) {
  const maxAge = 90 * 24 * 60 * 60;
  headers.append('Set-Cookie', `_fbp=${encodeURIComponent(fbp)}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
  if (fbc) {
    headers.append('Set-Cookie', `_fbc=${encodeURIComponent(fbc)}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
  }

  const passthroughParams = [
    'gclid',
    'fbclid',
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
  ];

  for (const key of passthroughParams) {
    const value = url.searchParams.get(key);
    if (!value) continue;
    headers.append('Set-Cookie', `${key}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
  }

  const src = String(url.searchParams.get('src') || '').toLowerCase();
  if (!url.searchParams.get('utm_source')) {
    if (src === 'wa') {
      headers.append('Set-Cookie', `utm_source=whatsapp; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
      headers.append('Set-Cookie', `utm_medium=social; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
      headers.append('Set-Cookie', `utm_campaign=grupo_ofertas; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
    } else if (src === 'tg') {
      headers.append('Set-Cookie', `utm_source=telegram; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
      headers.append('Set-Cookie', `utm_medium=social; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
      headers.append('Set-Cookie', `utm_campaign=canal_ofertas; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
    } else if (src === 'share') {
      headers.append('Set-Cookie', `utm_source=compartilhamento; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
      headers.append('Set-Cookie', `utm_medium=social; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
      headers.append('Set-Cookie', `utm_campaign=share_link; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
    }
  }
}

async function generateShopeeShortLink(env, originUrl, traceId) {
  const appId = env.VITE_SHOPEE_APP_ID || '';
  const secret = env.SHOPEE_SECRET || '';
  if (!originUrl || !appId || !secret) return null;

  const query = `mutation($input: ShortLinkInput!) { generateShortLink(input: $input) { shortLink } }`;
  const variables = { input: { originUrl, subIds: [traceId, 'redebrasil'] } };
  const body = JSON.stringify({ query, variables });
  const timestamp = Math.floor(Date.now() / 1000);
  const signaturePayload = appId + timestamp + body + secret;
  const msgUint8 = new TextEncoder().encode(signaturePayload);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const signature = Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, '0')).join('');

  const response = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`,
    },
    body,
  });

  if (!response.ok) return null;
  const data = await response.json().catch(() => ({}));
  return data?.data?.generateShortLink?.shortLink || null;
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (shouldHardBlockByCountry({ request, env })) {
    return new Response('Acesso indisponível para esta região.', { status: 403 });
  }
  const url = new URL(request.url);
  const productId = url.searchParams.get('id');

  if (!productId) {
    return new Response('Produto nao especificado.', { status: 400 });
  }

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const { data: product, error } = await supabase
      .from('products')
      .select('id, affiliate_url, product_link, name, price, old_price, coupon_code, platform')
      .eq('id', productId)
      .single();

    if (error || !product) {
      return new Response('Produto nao encontrado.', { status: 404 });
    }

    const cookieHeader = request.headers.get('Cookie') || '';
    const fbclid = url.searchParams.get('fbclid');
    const fbp = readCookie(cookieHeader, '_fbp') || makeFbp();
    const fbc = fbclid ? makeFbc(fbclid) : readCookie(cookieHeader, '_fbc');

    const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Real-IP');
    const ua = request.headers.get('User-Agent');
    const cf = request.cf || {};
    const city = cf.city || request.headers.get('cf-ipcity');
    const region = cf.region || cf.regionCode || request.headers.get('cf-region-code');
    const postalCode = cf.postalCode || request.headers.get('cf-postal-code');
    const country = request.headers.get('cf-ipcountry') || cf.country;

    const traceId = `RB${Date.now()}${Math.random().toString(36).slice(2, 8)}`;

    const skipHeavy = shouldSkipHeavyTracking({ request, env });

    if (!skipHeavy) {
      try {
        await supabase.from('clicks_tracking').insert({
          product_id: productId,
          platform: product.platform || 'unknown',
          fbp,
          fbc,
          ip_address: ip,
          user_agent: ua,
          shopee_subid: traceId,
          city,
          region,
          postal_code: postalCode,
          country,
        });
      } catch (trackErr) {
        console.error('[Redirect] Tracking insert failed (non-fatal):', trackErr?.message || trackErr);
      }
    }

    const originUrl = product.product_link || product.affiliate_url;
    let redirectUrl = product.affiliate_url || originUrl;

    const isShopee = String(product.platform || '').toLowerCase().includes('shopee');
    if (isShopee && !skipHeavy) {
      try {
        const shortLink = await generateShopeeShortLink(env, originUrl, traceId);
        if (shortLink) redirectUrl = shortLink;
      } catch (err) {
        console.error('[Redirect] generateShortLink failed:', err?.message || err);
      }
    }

    const delay = product.coupon_code ? 5000 : 1800;
    const platformName = product.platform
      ? product.platform.charAt(0).toUpperCase() + product.platform.slice(1)
      : 'Loja parceira';

    const safeProductName = String(product.name || 'Oferta');
    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Redirecionando...</title>
  <style>
    body{margin:0;display:flex;align-items:center;justify-content:center;height:100vh;background:#f7f9fc;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#0f172a}
    .card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;max-width:420px;width:92%;padding:22px;text-align:center}
    .loader{width:28px;height:28px;border-radius:50%;border:3px solid #e2e8f0;border-top-color:#2563eb;margin:0 auto 14px;animation:spin .9s linear infinite}
    @keyframes spin{to{transform:rotate(360deg)}}
    h1{font-size:18px;margin:0 0 8px}
    p{margin:0;color:#475569;font-size:13px;line-height:1.45}
    .coupon{margin:14px 0;border:1px dashed #60a5fa;background:#eff6ff;border-radius:10px;padding:12px}
    .coupon-code{font-size:24px;font-weight:800;letter-spacing:.03em}
    .btn{margin-top:8px;border:0;background:#2563eb;color:#fff;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer}
    .timer{margin-top:14px;font-size:12px;color:#64748b}
  </style>
</head>
<body>
  <div class="card">
    <div class="loader"></div>
    <h1>Indo para ${platformName}</h1>
    <p>${safeProductName}</p>
    ${
      product.coupon_code
        ? `<div class="coupon"><div>Cupom</div><div class="coupon-code" id="coupon">${product.coupon_code}</div><button class="btn" onclick="copyCoupon()">Copiar cupom</button></div>`
        : ''
    }
    <div class="timer">Redirecionando em <span id="secs">${Math.round(delay / 1000)}</span>s...</div>
  </div>
  <script>
    let secs = ${Math.round(delay / 1000)};
    const timer = setInterval(() => {
      secs -= 1;
      const el = document.getElementById('secs');
      if (el) el.textContent = String(Math.max(secs, 0));
      if (secs <= 0) {
        clearInterval(timer);
        window.location.href = ${JSON.stringify(redirectUrl)};
      }
    }, 1000);
    function copyCoupon() {
      const c = document.getElementById('coupon');
      if (!c) return;
      navigator.clipboard.writeText(c.textContent || '');
    }
    setTimeout(() => { window.location.href = ${JSON.stringify(redirectUrl)}; }, ${delay + 800});
  </script>
</body>
</html>`;

    const headers = new Headers({
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    appendTrackingCookies(headers, url, fbp, fbc);

    return new Response(html, { headers });
  } catch (err) {
    console.error('Redirect Logic Error:', err);
    return new Response('Erro ao processar redirecionamento.', { status: 500 });
  }
}
