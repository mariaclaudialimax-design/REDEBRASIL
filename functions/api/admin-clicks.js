import { createClient } from '@supabase/supabase-js';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequestGet(context) {
  try {
    const { env, request } = context;
    const url = new URL(request.url);
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    const limit = Math.max(1, Math.min(5000, Number(url.searchParams.get('limit') || 1000)));
    const countOnly = String(url.searchParams.get('count_only') || '0') === '1';

    if (!from || !to) {
      return json({ success: false, error: 'Parâmetros from e to são obrigatórios.' }, 400);
    }

    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

    if (countOnly) {
      const { count, error } = await supabase
        .from('clicks_tracking')
        .select('product_id', { count: 'exact', head: true })
        .gte('created_at', from)
        .lte('created_at', to);

      if (error) return json({ success: false, error: error.message }, 500);
      return json({ success: true, count: Number(count || 0) });
    }

    const { data, error } = await supabase
      .from('clicks_tracking')
      .select('product_id,platform,shopee_subid,city,region,country,created_at')
      .gte('created_at', from)
      .lte('created_at', to)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) return json({ success: false, error: error.message }, 500);
    return json({ success: true, data: data || [] });
  } catch (error) {
    return json({ success: false, error: String(error?.message || error) }, 500);
  }
}

