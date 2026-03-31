import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { env, params } = context;
  const productId = params.id;

  if (!productId) return new Response('Produto nao especificado.', { status: 400 });

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const { data: product } = await supabase
      .from('products')
      .select('id')
      .eq('id', productId)
      .maybeSingle();

    if (product?.id) return Response.redirect(`/api/redirect?id=${product.id}`, 302);

    const { data: shortMatch } = await supabase
      .from('products')
      .select('id')
      .ilike('id', `${productId}%`)
      .limit(1)
      .maybeSingle();

    if (shortMatch?.id) return Response.redirect(`/api/redirect?id=${shortMatch.id}`, 302);

    return new Response('Produto nao encontrado.', { status: 404 });
  } catch (err) {
    console.error('[r/:id] error:', err);
    return new Response('Erro ao redirecionar.', { status: 500 });
  }
}
