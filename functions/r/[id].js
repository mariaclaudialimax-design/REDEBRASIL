import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { env, params, request } = context;
  const rawId = String(params.id || '').trim();
  const productId = rawId.toLowerCase();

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
      const destination = new URL(`/api/redirect?id=${encodeURIComponent(product.id)}`, request.url).toString();
      return Response.redirect(destination, 302);
    }

    // Fallback para links legados com ID curto (8 chars):
    // busca um lote recente e resolve por prefixo em memória.
    let shortMatch = null;
    if (productId.length >= 6 && productId.length < 36) {
      const { data: recentProducts, error: recentError } = await supabase
        .from('products')
        .select('id')
        .order('created_at', { ascending: false })
        .limit(1500);

      if (recentError) {
        console.error('[r/:id] short fallback lookup error:', recentError);
      } else if (Array.isArray(recentProducts)) {
        shortMatch =
          recentProducts.find((item) =>
            String(item.id || '')
              .toLowerCase()
              .startsWith(productId)
          ) || null;
      }
    }

    if (shortMatch?.id) {
      const destination = new URL(`/api/redirect?id=${encodeURIComponent(shortMatch.id)}`, request.url).toString();
      return Response.redirect(destination, 302);
    }

    return new Response('Produto nao encontrado.', { status: 404 });
  } catch (err) {
    console.error('[r/:id] error:', err);
    return new Response('Erro ao redirecionar.', { status: 500 });
  }
}
