import { createClient } from '@supabase/supabase-js';

function platformPatterns(input) {
  const value = String(input || '').toLowerCase().trim();
  if (!value) return [];
  const map = {
    amazon: '%amazon%',
    shopee: '%shopee%',
    'mercado livre': '%mercado%',
    aliexpress: '%ali%',
    magalu: '%mag%',
    samsung: '%samsung%',
  };
  return map[value] || `%${value}%`;
}

function normalizeCategoryValue(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-');
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  
  const platform = url.searchParams.get('platform');
  const category = String(url.searchParams.get('category') || '').trim();
  const search = String(url.searchParams.get('search') || '').trim();
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '20'), 100);
  const page = Math.max(parseInt(url.searchParams.get('page') || '1'), 1);
  const offset = (page - 1) * limit;
  const selectFields = 'id,name,slug,image_url,price,old_price,affiliate_url,platform,category,coupon_code,created_at';

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_KEY);
  try {
    let query = supabase
      .from('products')
      .select(selectFields)
      .order('created_at', { ascending: false });

    if (!category) {
      query = query.range(offset, offset + limit - 1);
    } else {
      query = query.range(0, Math.max(limit * 25, 100) - 1);
    }

    if (platform && platform !== 'null') {
      const pattern = platformPatterns(platform);
      query = query.ilike('platform', pattern);
    }

    if (search) {
      const searchPattern = `%${search}%`;
      query = query.or(
        `name.ilike.${searchPattern},category.ilike.${searchPattern},platform.ilike.${searchPattern}`
      );
    }

    const { data, error } = await query;
    if (error) throw error;

    const filteredData = category
      ? (data || [])
          .filter((item) => normalizeCategoryValue(item.category) === category)
          .slice(offset, offset + limit)
      : (data || []);

    return new Response(JSON.stringify({ data: filteredData, total: filteredData.length, from_cache: false }), {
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
