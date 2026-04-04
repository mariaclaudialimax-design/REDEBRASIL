import { createClient } from '@supabase/supabase-js';
import { buildPublicAssetUrl, normalizeAbsoluteUrl } from './_image-url.js';

export async function onRequestGet(context) {
  const { env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
  
  // Tente obter a URL pública do R2 de uma variável de ambiente, ou use um fallback
  // O ideal é você colocar R2_PUBLIC_DOMAIN no seu painel da Cloudflare
  const r2PublicUrl = env.R2_PUBLIC_DOMAIN || 'https://pub-your-id.r2.dev'; 

  try {
    // 1. Busca produtos que ainda usam imagens externas ou do Supabase antigo
    // Queremos migrar tudo para o R2 (identificado pelo domínio no r2PublicUrl)
    const { data: products, error: fetchError } = await supabase
      .from('products')
      .select('id, image_url, name')
      .not('image_url', 'ilike', `%${r2PublicUrl.split('//')[1]}%`)
      .limit(15); 

    if (fetchError) throw fetchError;

    if (!products || products.length === 0) {
      return new Response(JSON.stringify({ 
        message: 'Todas as imagens já estão no Cloudflare R2! 🚀✨',
        remaining: 0 
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }

    const results = [];
    
    for (const product of products) {
      try {
        console.log(`Processando: ${product.name}`);
        
        const currentImageUrl = normalizeAbsoluteUrl(product.image_url);
        if (!currentImageUrl) throw new Error('URL de imagem vazia');

        const imageRes = await fetch(currentImageUrl, {
           headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36' }
        });
        
        if (!imageRes.ok) throw new Error(`Status ${imageRes.status}`);

        const arrayBuffer = await imageRes.arrayBuffer();
        const contentType = imageRes.headers.get('content-type') || 'image/jpeg';
        const ext = contentType.split('/')[1] || 'jpg';
        
        // Nome único para o arquivo no bucket
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;

        // 🚀 UPLOAD PARA O CLOUDFLARE R2
        await env.IMAGES_BUCKET.put(fileName, arrayBuffer, {
          httpMetadata: { contentType: contentType }
        });

        // Monta a URL final baseada no seu domínio público do R2
        const newImageUrl = buildPublicAssetUrl(r2PublicUrl, fileName);

        // Atualiza no banco de dados
        const { error: updateError } = await supabase
          .from('products')
          .update({ image_url: newImageUrl })
          .eq('id', product.id);

        if (updateError) throw updateError;

        results.push({ name: product.name, status: 'Migrado para R2 ✅' });

      } catch (err) {
        results.push({ name: product.name, status: `Erro: ${err.message} ❌` });
      }
    }

    return new Response(JSON.stringify({
      message: `${results.length} imagens movidas para o Cloudflare R2.`,
      results,
      hint: 'O R2 agora é o seu armazenamento principal de alta performance.'
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
