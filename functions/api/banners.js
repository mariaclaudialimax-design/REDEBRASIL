import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  const position = url.searchParams.get('position');

  // 1. Tentar ler do CLOUDFLARE KV (Edge Cache Ultra Rápido)
  if (env.PRODUCT_CACHE) {
    const cacheKey = position && position !== 'null' ? `banners_${position}` : 'all_banners';
    const cachedData = await env.PRODUCT_CACHE.get(cacheKey);
    
    if (cachedData) {
      return new Response(cachedData, {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'X-Cache': 'HIT',
          'Cache-Control': 'public, max-age=60, s-maxage=300'
        }
      });
    }
  }

  // 2. Se não tiver no cache, busca do Supabase
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);
  try {
    let query = supabase
      .from('banners')
      .select('*')
      .eq('active', true)
      .order('order_index', { ascending: true })
      .order('created_at', { ascending: false });

    if (position && position !== 'null') {
      query = query.eq('position', position);
    }

    const { data: banners, error } = await query;
    if (error) throw error;

    const responseJSON = JSON.stringify(banners || []);

    // Atualiza o KV Cache em segundo plano
    if (env.PRODUCT_CACHE) {
      const cacheKey = position && position !== 'null' ? `banners_${position}` : 'all_banners';
      await env.PRODUCT_CACHE.put(cacheKey, responseJSON, { expirationTtl: 3600 }); // Cache de 1 hora
    }

    return new Response(responseJSON, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'X-Cache': 'MISS'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
