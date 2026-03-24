import { createClient } from '@supabase/supabase-js';

export async function onRequestGet(context) {
  const { env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    // 1. Find products with external images
    // We look for anything that doesn't contain our supabase URL in the image_url
    const { data: products, error: fetchError } = await supabase
      .from('products')
      .select('id, image_url, name')
      .not('image_url', 'ilike', `%${env.SUPABASE_URL.split('//')[1]}%`)
      .limit(20); // Process in small batches to avoid timeout

    if (fetchError) throw fetchError;

    if (!products || products.length === 0) {
      return new Response(JSON.stringify({ 
        message: 'Todos os produtos já estão com imagens internas! ✅',
        remaining: 0 
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }

    const results = [];
    
    for (const product of products) {
      try {
        const imageRes = await fetch(product.image_url, {
           headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36' }
        });
        
        if (!imageRes.ok) throw new Error(`Status ${imageRes.status}`);

        const blob = await imageRes.blob();
        const contentType = imageRes.headers.get('content-type') || 'image/jpeg';
        const ext = contentType.split('/')[1] || 'jpg';
        const fileName = `remotemigration/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from('images')
          .upload(fileName, blob, { contentType, upsert: true });

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage.from('images').getPublicUrl(fileName);

        const { error: updateError } = await supabase
          .from('products')
          .update({ image_url: publicUrl })
          .eq('id', product.id);

        if (updateError) throw updateError;

        results.push({ name: product.name, status: 'Migrado ✅' });

      } catch (err) {
        results.push({ name: product.name, status: `Erro: ${err.message} ❌` });
      }
    }

    // Refresh KV Cache after batch
    const { data: freshList } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
      
    if (freshList && env.PRODUCT_CACHE) {
      await env.PRODUCT_CACHE.put('all_products', JSON.stringify(freshList));
    }

    return new Response(JSON.stringify({
      message: `${results.length} imagens processadas nesta rodada.`,
      results,
      hint: 'Se ainda houver produtos externos, atualize esta página para processar o próximo lote.'
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
