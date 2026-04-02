import { createClient } from '@supabase/supabase-js';
import { getCacheBinding } from './cache-utils.js';

function getDiscountScore(value) {
  const raw = String(value || '').toLowerCase();
  const percent = raw.match(/(\d{1,3})\s?%/);
  if (percent) return Number(percent[1]);

  const money = raw.match(/r\$\s?(\d+[.,]?\d{0,2})/i);
  if (money) {
    return Number(String(money[1]).replace('.', '').replace(',', '.')) || 0;
  }

  return 0;
}

function buildCacheKey(limit, featuredOnly) {
  return `public_coupons:v1:limit:${limit}:featured:${featuredOnly ? '1' : '0'}`;
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  const featuredOnly = url.searchParams.get('featured') === '1';
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || (featuredOnly ? 3 : 100)), 1), 100);
  const cacheKey = buildCacheKey(limit, featuredOnly);
  const kv = getCacheBinding(env);

  try {
    if (kv?.get) {
      const cached = await kv.get(cacheKey);
      if (cached) {
        return new Response(cached, {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=600',
            'X-Cache': 'HIT',
          },
        });
      }
    }

    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_KEY);
    const { data, error } = await supabase
      .from('coupons')
      .select('id,title,description,store,platform,code,discount_value,affiliate_url,created_at,expiry_date')
      .not('affiliate_url', 'is', null)
      .order('created_at', { ascending: false })
      .limit(featuredOnly ? 40 : Math.max(limit, 50));

    if (error) throw error;

    let rows = Array.isArray(data) ? data : [];
    if (featuredOnly) {
      rows = rows
        .sort((a, b) => {
          const byDiscount = getDiscountScore(b.discount_value) - getDiscountScore(a.discount_value);
          if (byDiscount !== 0) return byDiscount;
          return String(b.created_at || '').localeCompare(String(a.created_at || ''));
        })
        .slice(0, limit);
    } else {
      rows = rows.slice(0, limit);
    }

    const body = JSON.stringify({ coupons: rows });
    if (kv?.put) {
      await kv.put(cacheKey, body, { expirationTtl: featuredOnly ? 180 : 300 });
    }

    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=600',
        'X-Cache': 'MISS',
      },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error?.message || 'Falha ao carregar cupons.' }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  }
}
