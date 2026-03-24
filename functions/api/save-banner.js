import { createClient } from '@supabase/supabase-js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const { bannerData, id } = await request.json();

    // 1. Salvar no Supabase
    let result;
    if (id) {
      result = await supabase.from('banners').update(bannerData).eq('id', id).select().single();
    } else {
      result = await supabase.from('banners').insert([bannerData]).select().single();
    }

    if (result.error) throw result.error;

    // 2. REGENERAR CACHE (Edge KV)
    // Se estiver num ambiente com KV (Cloudflare Production), limpamos/atualizamos o cache
    if (env.PRODUCT_CACHE) {
      // Pequeno truque: Em vez de só deletar, a gente já busca os ativos e salva
      // Isso garante que a próxima visita seja instantânea
      const { data: allBanners } = await supabase
        .from('banners')
        .select('*')
        .eq('active', true)
        .order('order_index', { ascending: true })
        .order('created_at', { ascending: false });

      if (allBanners) {
        // Cache mestre
        await env.PRODUCT_CACHE.put('all_banners', JSON.stringify(allBanners));
        
        // Caches por posição (para carregar apenas o necessário no frontend)
        const positions = ['home_top', 'feed_inline', 'footer_bar', 'popup_global'];
        for (const pos of positions) {
           const filtered = allBanners.filter(b => b.position === pos);
           await env.PRODUCT_CACHE.put(`banners_${pos}`, JSON.stringify(filtered));
        }
        
        console.log('Banner Cache Updated Successfully');
      }
    }

    return new Response(JSON.stringify({ success: true, banner: result.data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error('Save Banner Error:', err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
