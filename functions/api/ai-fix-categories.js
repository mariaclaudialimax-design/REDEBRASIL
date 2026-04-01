import { createClient } from '@supabase/supabase-js';
import { CATEGORY_PROMPT, CATEGORY_DEFAULT, normalizeCategory, inferCategoryFromProduct, inferCategoryWithScore } from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';

// Endpoint otimizado: corrige APENAS a categoria de um produto.
// Prompt mínimo = menor custo de tokens.
export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const { productId } = await request.json();

    const { data: product, error: pErr } = await supabase
      .from('products').select('id, name, description, platform, category').eq('id', productId).single();

    if (pErr || !product) {
      return json({ error: 'Produto não encontrado' }, 404);
    }

    // Buscar chaves ativas
    const { data: dbKeys } = await supabase
      .from('ai_keys').select('*').eq('status', 'active').order('last_used_at', { ascending: true });

    if (!dbKeys || dbKeys.length === 0) {
      return json({ error: 'Nenhuma chave de IA ativa' }, 400);
    }

    // Prompt ultra-enxuto para economizar tokens
    const titleInference = inferCategoryWithScore(product.name || '');
    const fullInference = inferCategoryWithScore(`${product.name || ''} ${product.description || ''} ${product.platform || ''}`);
    const heuristicCategory =
      normalizeCategory((titleInference.hits >= fullInference.hits ? titleInference.category : fullInference.category)) ||
      inferCategoryFromProduct(product) ||
      CATEGORY_DEFAULT;

    const prompt = [
      'JSON {"category":"..."} apenas.',
      `Categorias válidas: ${CATEGORY_PROMPT}`,
      `Categoria atual: ${product.category || 'sem categoria'}`,
      `Melhor palpite heurístico: ${heuristicCategory}`,
      `Produto: ${product.name}`,
      product.description ? `Descrição: ${product.description}` : null,
      'Utensílios, facas, panelas e itens de cozinha = Casa e Decoração.',
      'Roupas de academia, dry fit e fitness = Esportes e Lazer.',
      'Capacete bluetooth e acessórios de moto/carro = Automotivo.',
    ].filter(Boolean).join(' ');

    for (const keyObj of dbKeys) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${keyObj.key_value}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { response_mime_type: 'application/json' }
            })
          }
        );

        if (res.ok) {
          const aiData = await res.json();
          const parsed = JSON.parse(aiData.candidates[0].content.parts[0].text);
          const newCategory =
            normalizeCategory(parsed.category) ||
            heuristicCategory ||
            CATEGORY_DEFAULT;

          // Atualizar produto
          await supabase.from('products').update({ category: newCategory }).eq('id', productId);
          await bumpProductsCacheVersion(env);

          // Atualizar também o cache se existir
          const inputHash = product.name.toLowerCase().trim();
          await supabase.from('ai_cache')
            .update({ ai_category: newCategory })
            .eq('input_hash', inputHash);

          // Incrementar uso da chave
          await supabase.from('ai_keys').update({
            usage_count: (keyObj.usage_count || 0) + 1,
            last_used_at: new Date().toISOString()
          }).eq('id', keyObj.id);

          return json({ success: true, category: newCategory, changed: newCategory !== product.category });

        } else if (res.status === 429) {
          await supabase.from('ai_keys').update({
            status: 'quota_hit', last_error_at: new Date().toISOString()
          }).eq('id', keyObj.id);
        }
      } catch (e) {
        console.error('ai-fix-categories fail:', e);
      }
    }

    return json({ error: 'IA falhou em processar' }, 500);

  } catch (err) {
    return json({ error: err.message }, 500);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}
