import { createClient } from '@supabase/supabase-js';
import { shouldHardBlockByCountry, shouldSkipHeavyTracking } from '../_utils/request-guards.js';

export async function onRequestGet(context) {
  const { env, params, request } = context;
  if (shouldHardBlockByCountry({ request, env })) {
    return new Response('Acesso indisponível para esta região.', { status: 403 });
  }
  const requestUrl = new URL(request.url);
  const rawId = String(params.id || '').trim();
  const productId = rawId.toLowerCase();

  const sourceByPrefix = {
    w: 'wa',
    t: 'tg',
    s: 'share',
  };
  const prefix = productId.charAt(0);
  const hasPrefixedShort = !!sourceByPrefix[prefix] && productId.length >= 8 && productId.length <= 14;
  const sourceFromPath = hasPrefixedShort ? sourceByPrefix[prefix] : null;
  const lookupToken = hasPrefixedShort ? productId.slice(1) : productId;

  if (!productId) return new Response('Produto nao especificado.', { status: 400 });

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const { data: product, error: exactError } = await supabase
      .from('products')
      .select('id')
      .eq('id', productId)
      .maybeSingle();

    if (exactError) {
      console.error('[r/:id] exact lookup error:', exactError);
    }

    if (product?.id) {
      const destination = new URL('/api/redirect', request.url);
      destination.searchParams.set('id', product.id);
      for (const [key, value] of requestUrl.searchParams.entries()) {
        if (key.toLowerCase() === 'id') continue;
        destination.searchParams.set(key, value);
      }
      return Response.redirect(destination.toString(), 302);
    }

    // Fallback para links legados com ID curto (8 chars):
    // busca um lote recente e resolve por prefixo em memória.
    let shortMatch = null;
    const skipHeavyLookup = shouldSkipHeavyTracking({ request, env });
    if (!skipHeavyLookup && lookupToken.length >= 6 && lookupToken.length < 36) {
      const { data: recentProducts, error: recentError } = await supabase
        .from('products')
        .select('id')
        .order('created_at', { ascending: false })
        .limit(3000);

      if (recentError) {
        console.error('[r/:id] short fallback lookup error:', recentError);
      } else if (Array.isArray(recentProducts)) {
        shortMatch =
          recentProducts.find((item) =>
            String(item.id || '')
              .toLowerCase()
              .startsWith(lookupToken)
          ) || null;
      }
    }

    if (shortMatch?.id) {
      const destination = new URL('/api/redirect', request.url);
      destination.searchParams.set('id', shortMatch.id);
      for (const [key, value] of requestUrl.searchParams.entries()) {
        if (key.toLowerCase() === 'id') continue;
        destination.searchParams.set(key, value);
      }
      if (sourceFromPath && !destination.searchParams.get('src')) {
        destination.searchParams.set('src', sourceFromPath);
      }
      return Response.redirect(destination.toString(), 302);
    }

    return new Response('Produto nao encontrado.', { status: 404 });
  } catch (err) {
    console.error('[r/:id] error:', err);
    return new Response('Erro ao redirecionar.', { status: 500 });
  }
}
