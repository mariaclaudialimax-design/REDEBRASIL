import { createClient } from '@supabase/supabase-js';
import { getCacheBinding, getProductsCacheVersion } from './cache-utils.js';

export async function onRequestGet(context) {
  const { env } = context;
  const kv = getCacheBinding(env);
  const cacheVersion = await getProductsCacheVersion(env);
  const cacheKey = `available_platforms:${cacheVersion}`;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);

  try {
    if (kv?.get) {
      const cached = await kv.get(cacheKey);
      if (cached) {
        return new Response(cached, {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=900',
            'X-Cache': 'HIT',
            'X-Cache-Version': cacheVersion,
          }
        });
      }
    }

    const { data: platforms, error: pError } = await supabase
      .from('products')
      .select('platform')
      .not('platform', 'is', null);

    if (pError) throw pError;

    const uniquePlatforms = Array.from(
      new Set((platforms || []).map((p) => p.platform).filter(Boolean))
    );
    const payload = JSON.stringify(uniquePlatforms);

    if (kv?.put) {
      await kv.put(cacheKey, payload, { expirationTtl: 900 });
    }

    return new Response(payload, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=900',
        'X-Cache': 'MISS',
        'X-Cache-Version': cacheVersion,
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
