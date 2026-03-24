import { createClient } from '@supabase/supabase-js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const { productData, id } = await request.json();

    // --- PRO-TIP: AUTOMATIC REMOTE IMAGE CAPTURE ---
    // If the image is external (from Shopee, Amazon, etc), we download it to our Supabase Storage
    // This provides control, avoids hotlinking issues, and improves SEO/Performance.
    if (productData.image_url && !productData.image_url.includes(env.SUPABASE_URL)) {
      try {
        const imageRes = await fetch(productData.image_url, {
           headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36' }
        });
        
        if (imageRes.ok) {
           const blob = await imageRes.blob();
           const contentType = imageRes.headers.get('content-type') || 'image/jpeg';
           
           // Extract extension or use default
           const ext = contentType.split('/')[1] || 'jpg';
           const fileName = `remote/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
           
           const { data: uploadData, error: uploadError } = await supabase.storage
             .from('images')
             .upload(fileName, blob, { contentType, cacheControl: '3600', upsert: true });

           if (!uploadError) {
             const { data: { publicUrl } } = supabase.storage.from('images').getPublicUrl(fileName);
             productData.image_url = publicUrl;
             console.log('Image captured and internalized:', publicUrl);
           }
        }
      } catch (imgErr) {
        console.error('Failed to capture remote image:', imgErr);
        // We continue with the external URL as fallback
      }
    }

    // 1. Save to Supabase
    let result;
    if (id) {
      result = await supabase.from('products').update(productData).eq('id', id).select().single();
    } else {
      result = await supabase.from('products').insert([productData]).select().single();
    }

    if (result.error) throw result.error;

    // 2. REGENERATE CACHE (Edge KV)
    const { data: allProducts } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (allProducts && env.PRODUCT_CACHE) {
      await env.PRODUCT_CACHE.put('all_products', JSON.stringify(allProducts));
      
      const platforms = ['Amazon', 'Mercado Livre', 'Shopee', 'AliExpress', 'Magalu', 'Samsung'];
      for (const p of platforms) {
        const platformProducts = allProducts.filter(item => item.platform.toLowerCase() === p.toLowerCase());
        await env.PRODUCT_CACHE.put(`platform_${p.toLowerCase()}`, JSON.stringify(platformProducts));
      }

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
