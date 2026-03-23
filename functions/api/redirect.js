import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const productId = url.searchParams.get('id');

  if (!productId) {
    return new Response('Produto não especificado.', { status: 400 });
  }

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);

  try {
    // 1. Get Product Original URL from DB
    const { data: product, error: productError } = await supabase
      .from('products')
      .select('affiliate_url')
      .eq('id', productId)
      .single();

    if (productError || !product) {
      return new Response('Produto não encontrado.', { status: 404 });
    }

    // 2. Capture Metadata for CAPI Enrichment (Plus Geo Data)
    const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Real-IP');
    const ua = request.headers.get('User-Agent');
    const city = request.headers.get('cf-ipcity');
    const region = request.headers.get('cf-region-code');
    const postalCode = request.headers.get('cf-postal-code');
    const country = request.headers.get('cf-ipcountry');
    const cookieHeader = request.headers.get('Cookie') || '';
    
    // Extracting _fbp and _fbc from cookies
    const fbp = cookieHeader.match(/_fbp=([^;]+)/)?.[1];
    const fbc = cookieHeader.match(/_fbc=([^;]+)/)?.[1];

    // 3. Generate a Unique Trace ID (subId1)
    const traceId = `RB_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // 4. Save to Tracking Table
    const { error: trackError } = await supabase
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


    if (trackError) { 
        console.error('Tracking Error:', trackError); 
    }

    // 5. Finalize the Affiliate Link (Appending our unique SubID)
    // Most affiliate networks allow appending parameters.
    // In Shopee, if we use the generateShortLink API, we should have done it in step 4 or cached the link.
    // For now, we will use the base affiliate URL or generate it via our internal Shopee-Redirect API.
    
    // To be 100% accurate, we would call the Shopee API here to wrap the link with traceId.
    // But to save 300ms, we can redirect to a URL that Shopee can parse or use our Link Wrapper.
    
    // Redirecting user
    return Response.redirect(product.affiliate_url + `&subId1=${traceId}`, 302);

  } catch (err) {
    console.error('Redirect Logic Error:', err);
    return new Response('Erro ao processar redirecionamento.', { status: 500 });
  }
}
