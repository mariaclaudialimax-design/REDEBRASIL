import { createClient } from '@supabase/supabase-js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const { productData, id } = await request.json();

    // 1. Save to Supabase
    let result;
    if (id) {
      result = await supabase.from('products').update(productData).eq('id', id).select().single();
    } else {
      result = await supabase.from('products').insert([productData]).select().single();
    }

    if (result.error) throw result.error;

    // 2. REGENERATE CACHE (The Secret Sauce)
    // Fetch top 100 products to keep the cache fresh for the Home page
    const { data: allProducts } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (allProducts && env.PRODUCT_CACHE) {
      // Save the global list to KV
      await env.PRODUCT_CACHE.put('all_products', JSON.stringify(allProducts));
      
      // Also cache by platform for faster category filtering
      const platforms = ['Amazon', 'Mercado Livre', 'Shopee', 'AliExpress', 'Magalu', 'Samsung'];
      for (const p of platforms) {
        const platformProducts = allProducts.filter(item => item.platform.toLowerCase() === p.toLowerCase());
        await env.PRODUCT_CACHE.put(`platform_${p.toLowerCase()}`, JSON.stringify(platformProducts));
      }

      // Cache the platform list itself
      const distinctPlatforms = Array.from(new Set(allProducts.map(p => p.platform)));
      await env.PRODUCT_CACHE.put('available_platforms', JSON.stringify(distinctPlatforms));
    }

    return new Response(JSON.stringify({ success: true, product: result.data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error('Save Product Error:', err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
