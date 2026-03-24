import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  
  // Options for pagination (Default: first 48 products)
  const limit = parseInt(url.searchParams.get('limit') || '48');
  const offset = parseInt(url.searchParams.get('offset') || '0');
  const platform = url.searchParams.get('platform');
  
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);

  try {
    let query = supabase
      .from('products')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (platform && platform !== 'null') {
      query = query.eq('platform', platform);
    }

    const { data, count, error } = await query;

    if (error) throw error;

    // Cache strategy:
    // Browser side: 1 minute (stale-while-revalidate)
    // Cloudflare Edge: 5 minutes (s-maxage)
    return new Response(JSON.stringify({ data, count }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400'
      }
    });

  } catch (err) {
    console.error('Products API Error:', err);
    return new Response(JSON.stringify({ error: 'Erro ao carregar banco de dados.' }), { 
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
