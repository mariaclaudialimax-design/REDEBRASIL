import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  
  const platform = url.searchParams.get('platform');
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '48'), 100);

  // Vai direto ao Supabase — sem depender do KV que pode estar preso
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_KEY);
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

    return new Response(JSON.stringify({ data, from_cache: false }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
