
import { CATEGORY_PROMPT, CATEGORY_DEFAULT, normalizeCategory, inferCategoryFromProduct, inferCategoryWithScore } from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    const { productId } = await request.json();
    const product = await db.prepare("SELECT id, name, description, platform, category FROM products WHERE id = ?").bind(productId).first();

    if (!product) return json({ error: 'Produto não encontrado' }, 404);

    const { results: dbKeys } = await db.prepare("SELECT * FROM ai_keys WHERE status = 'active' ORDER BY last_used_at ASC").all();
    if (!dbKeys?.length) return json({ error: 'Nenhuma chave de IA ativa' }, 400);

    const titleInf = inferCategoryWithScore(product.name || '');
    const fullInf = inferCategoryWithScore(`${product.name || ''} ${product.description || ''} ${product.platform || ''}`);
    const heuristic = normalizeCategory(titleInf.hits >= fullInf.hits ? titleInf.category : fullInf.category) || inferCategoryFromProduct(product) || CATEGORY_DEFAULT;

    const prompt = [
      'JSON {"category":"..."} apenas.',
      `Categorias válidas: ${CATEGORY_PROMPT}`,
      `Categoria atual: ${product.category || 'sem categoria'}`,
      `Melhor palpite heurístico: ${heuristic}`,
      `Produto: ${product.name}`,
      product.description ? `Descrição: ${product.description}` : null,
      'Utensílios de cozinha = Casa e Decoração.',
      'Fitness/Roupas academia = Esportes e Lazer.',
      'Acessórios moto/carro = Automotivo.',
    ].filter(Boolean).join(' ');

    for (const keyObj of dbKeys) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${keyObj.key_value}`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { response_mime_type: 'application/json' } })
        });

        if (res.ok) {
          const aiData = await res.json();
          const parsed = JSON.parse(aiData.candidates[0].content.parts[0].text);
          const newCategory = normalizeCategory(parsed.category) || heuristic || CATEGORY_DEFAULT;

          await db.prepare("UPDATE products SET category = ? WHERE id = ?").bind(newCategory, productId).run();
          await bumpProductsCacheVersion(env);

          const inputHash = product.name.toLowerCase().trim();
          await db.prepare("UPDATE ai_cache SET ai_category = ? WHERE input_hash = ?").bind(newCategory, inputHash).run();
          await db.prepare("UPDATE ai_keys SET usage_count = usage_count + 1, last_used_at = CURRENT_TIMESTAMP WHERE id = ?").bind(keyObj.id).run();

          return json({ success: true, category: newCategory, changed: newCategory !== product.category });
        } else if (res.status === 429) {
          await db.prepare("UPDATE ai_keys SET status = 'quota_hit', last_error_at = CURRENT_TIMESTAMP WHERE id = ?").bind(keyObj.id).run();
        }
      } catch (e) {
        console.error('ai-fix-categories fail:', e);
      }
    }
    return json({ error: 'IA falhou' }, 500);
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
