import { createClient } from '@supabase/supabase-js';
import { CATEGORY_PROMPT, CATEGORY_DEFAULT, normalizeCategory, inferCategoryFromProduct } from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const { productId, force } = await request.json();

    // 1. Buscar produto
    const { data: product, error: pErr } = await supabase.from('products').select('*').eq('id', productId).single();
    if (pErr || !product) {
      return new Response(JSON.stringify({ error: 'Produto não encontrado' }), { status: 404 });
    }

    const inputHash = product.name.toLowerCase().trim();

    // 2. Verificar cache (se não for forçado)
    if (!force) {
      const { data: cached } = await supabase.from('ai_cache').select('*').eq('input_hash', inputHash).single();
      if (cached) {
        const cachedCategory =
          normalizeCategory(cached.ai_category) ||
          inferCategoryFromProduct(product) ||
          CATEGORY_DEFAULT;
        // Aplica o cache ao produto se necessário
          await supabase.from('products').update({ 
            name: cached.clean_title, 
            category: cachedCategory
          }).eq('id', productId);
          await bumpProductsCacheVersion(env);
        
        return new Response(JSON.stringify({ success: true, from_cache: true, product: { name: cached.clean_title, category: cachedCategory } }), {
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    // 3. IA Logic (Gemini)
    const { data: settings } = await supabase.from('settings').select('*').eq('id', 'global').single();
    const { data: dbKeys } = await supabase.from('ai_keys').select('*').eq('status', 'active').order('last_used_at', { ascending: true });
    
    if (!dbKeys || dbKeys.length === 0) {
      return new Response(JSON.stringify({ error: 'Nenhuma chave de IA ativa' }), { status: 400 });
    }

    let cleanTitle = product.name;
    let aiCategory = normalizeCategory(product.category) || null;
    const inferredCategory = inferCategoryFromProduct(product) || CATEGORY_DEFAULT;
    let success = false;

    for (const keyObj of dbKeys) {
      try {
        let instructions = ["Limpe o nome do produto (máx 50 carac)", `Categorize em uma destas: ${CATEGORY_PROMPT}`];
        if (settings?.ai_eco_mode) instructions.push("Seja breve.");

        const prompt = `Responda APENAS JSON {"title":"...", "category":"..."}. Instruções: ${instructions.join(". ")}. Produto: ${product.name} - R$ ${product.price}`;

        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${keyObj.key_value}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { response_mime_type: "application/json" }
          })
        });

        if (res.ok) {
          const aiData = await res.json();
          const parsed = JSON.parse(aiData.candidates[0].content.parts[0].text);
          cleanTitle = parsed.title || cleanTitle;
          aiCategory = normalizeCategory(parsed.category) || aiCategory || inferredCategory;

          // Atualizar produto
          await supabase
            .from('products')
            .update({ name: cleanTitle, category: aiCategory || inferredCategory })
            .eq('id', productId);
          await bumpProductsCacheVersion(env);

          // Salvar cache
          await supabase.from('ai_cache').upsert({
            input_hash: inputHash,
            original_title: product.name,
            clean_title: cleanTitle,
            ai_category: aiCategory
          }, { onConflict: 'input_hash' });

          // Atualizar uso da chave
          await supabase.from('ai_keys').update({ 
            usage_count: (keyObj.usage_count || 0) + 1, 
            last_used_at: new Date().toISOString() 
          }).eq('id', keyObj.id);

          success = true;
          break;
        } else if (res.status === 429) {
          await supabase.from('ai_keys').update({ status: 'quota_hit', last_error_at: new Date().toISOString() }).eq('id', keyObj.id);
        }
      } catch (e) {
        console.error('IA Single Fail:', e);
      }
    }

    if (!success) {
      return new Response(JSON.stringify({ error: 'IA falhou em processar' }), { status: 500 });
    }

        return new Response(JSON.stringify({ success: true, product: { name: cleanTitle, category: aiCategory || inferredCategory } }), {
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
