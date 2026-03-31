import { createClient } from '@supabase/supabase-js';

function platformPatterns(input) {
  const value = String(input || '').toLowerCase().trim();
  if (!value) return [];
  const map = {
    amazon: ['%amazon%'],
    shopee: ['%shopee%'],
    'mercado livre': ['%mercado livre%', '%mercadolivre%'],
    aliexpress: ['%aliexpress%'],
    magalu: ['%magalu%', '%magazineluiza%'],
    samsung: ['%samsung%'],
  };
  return map[value] || [`%${value}%`];
}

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
      const patterns = platformPatterns(platform);
      if (patterns.length > 0) {
        const orClause = patterns.map((p) => `platform.ilike.${p}`).join(',');
        query = query.or(orClause);
      }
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
