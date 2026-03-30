import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  
  const platform = url.searchParams.get('platform');
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '20'), 100);
  const page = Math.max(parseInt(url.searchParams.get('page') || '1'), 1);
  const offset = (page - 1) * limit;
  const selectFields = 'id,name,slug,image_url,price,old_price,affiliate_url,platform,category,coupon_code,created_at';

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_KEY);
  try {
    let query = supabase
      .from('products')
      .select(selectFields)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (platform && platform !== 'null') {
      query = query.eq('platform', platform);
    }

    const { data, error } = await query;
    if (error) throw error;

    return new Response(JSON.stringify({ data, total: data?.length || 0, from_cache: false }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=30, s-maxage=60'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
