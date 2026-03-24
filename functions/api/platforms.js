import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);

  try {
    // 1. Fetch distinct platforms
    const { data: platforms, error: pError } = await supabase
      .from('products')
      .select('platform')
      .neq('platform', null);

    if (pError) throw pError;

    // 2. Count distinct
    const uniquePlatforms = Array.from(new Set(platforms.map(p => p.platform)));

    // 3. Cache for 10 minutes (it doesn't change much)
    return new Response(JSON.stringify(uniquePlatforms), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=600, s-maxage=600'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
