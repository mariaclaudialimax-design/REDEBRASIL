import { createClient } from '@supabase/supabase-js';
import { getProductsSnapshot, listPlatformsFromProducts } from './cache-utils.js';

function jsonResponse(payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=900',
      ...extraHeaders,
    },
  });
}

function createSupabaseClient(env, timeoutMs = 8000) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      fetch: (resource, options = {}) =>
        fetch(resource, {
          ...options,
          signal: AbortSignal.timeout(timeoutMs),
        }),
    },
  });
}

export async function onRequestGet(context) {
  const { env } = context;

  const snapshot = await getProductsSnapshot(env);
  if (snapshot.length) {
    return jsonResponse(listPlatformsFromProducts(snapshot), {
      'X-Data-Source': 'kv-snapshot',
    });
  }

  const supabase = createSupabaseClient(env);

  try {
    const { data: platforms, error } = await supabase
      .from('products')
      .select('platform')
      .not('platform', 'is', null);

    if (error) throw error;

    const uniquePlatforms = Array.from(
      new Set((platforms || []).map((item) => item.platform).filter(Boolean)),
    );

    return jsonResponse(uniquePlatforms, {
      'X-Data-Source': 'supabase',
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
