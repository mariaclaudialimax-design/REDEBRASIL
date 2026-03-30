import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { env } = context;
  
  // 1. Try KV for ultra-fast response
  if (env.PRODUCT_CACHE) {
    const cached = await env.PRODUCT_CACHE.get('available_platforms');
    if (cached) {
      return new Response(cached, {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'X-Cache': 'HIT'
        }
      });
    }
  }

  // 2. Fallback to Supabase
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);

  try {
    const { data: platforms, error: pError } = await supabase
      .from('products')
      .select('platform')
      .not('platform', 'is', null);

    if (pError) throw pError;

    const uniquePlatforms = Array.from(new Set(platforms.map(p => p.platform)));

    // Background update if KV exists
    if (env.PRODUCT_CACHE) {
        await env.PRODUCT_CACHE.put('available_platforms', JSON.stringify(uniquePlatforms));
    }

    return new Response(JSON.stringify(uniquePlatforms), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=6000, s-maxage=6000'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
