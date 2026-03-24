import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  
  const platform = url.searchParams.get('platform');
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '48'), 100);
  
  // 1. Try reading from CLOUDFLARE KV (Edge Cache)
  if (env.PRODUCT_CACHE) {
    let cacheKey = platform && platform !== 'null' 
      ? `platform_${platform.toLowerCase()}` 
      : 'all_products';
      
    const cachedData = await env.PRODUCT_CACHE.get(cacheKey);
    
    if (cachedData) {
      const all = JSON.parse(cachedData);
      // Even if cached, respects limit for bandwidth
      const slice = all.slice(0, limit);
      return new Response(JSON.stringify({ data: slice, from_cache: true }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'X-Cache': 'HIT',
          'Cache-Control': 'public, max-age=60, s-maxage=300'
        }
      });
    }
  }

  // 2. Fallback to Supabase (Database)
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);
  try {
    let query = supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (platform && platform !== 'null') {
      query = query.eq('platform', platform);
    }

    const { data, error } = await query;
    if (error) throw error;

    // Return and attempt to populate cache in the background (Optional)
    return new Response(JSON.stringify({ data, from_cache: false }), {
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
