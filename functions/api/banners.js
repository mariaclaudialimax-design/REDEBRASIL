import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  const position = url.searchParams.get('position');

  // Fonte de verdade dos banners: Supabase.
  // Evitamos KV para impedir desincronizacao entre painel e site ao vivo.
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);

  try {
    let query = supabase
      .from('banners')
      .select('*')
      .eq('active', true)
      .order('order_index', { ascending: true })
      .order('created_at', { ascending: false });

    if (position && position !== 'null') {
      query = query.eq('position', position);
    }

    const { data: banners, error } = await query;
    if (error) throw error;

    return new Response(JSON.stringify(banners || []), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
        'Surrogate-Control': 'no-store',
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  }
}
