import { CATEGORY_PROMPT, CATEGORY_DEFAULT, normalizeCategory, inferCategoryFromProduct } from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';
import { json } from './_email-audience.js';

function parseJsonObjectFromText(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function runCloudflareAI(env, prompt) {
  const ai = env?.AI;
  if (!ai || typeof ai.run !== 'function') return null;
  try {
    const result = await ai.run('@cf/meta/llama-3.1-8b-instruct', { prompt });
    const text =
      result?.response ||
      result?.result ||
      result?.output_text ||
      (Array.isArray(result) ? result.join('\n') : '');
    return parseJsonObjectFromText(text);
  } catch {
    return null;
  }
}

async function runGeminiWithKey(keyValue, prompt) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${keyValue}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { response_mime_type: 'application/json' },
    }),
  });
  if (!res.ok) return { ok: false, status: res.status, parsed: null };
  const aiData = await res.json();
  const parsed = parseJsonObjectFromText(aiData?.candidates?.[0]?.content?.parts?.[0]?.text);
  return { ok: Boolean(parsed), status: res.status, parsed };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;

  try {
    const { productId, force } = await request.json();
    if (!db) return json({ error: 'DB connection missing' }, 500);

    const product = await db.prepare('SELECT * FROM products WHERE id = ?').bind(productId).first();
    if (!product) return json({ error: 'Produto nao encontrado' }, 404);

    const inputHash = String(product.name || '').toLowerCase().trim();
    if (!force) {
      const cached = await db.prepare('SELECT * FROM ai_cache WHERE input_hash = ?').bind(inputHash).first();
      if (cached) {
        const cachedCategory =
          normalizeCategory(cached.ai_category) ||
          inferCategoryFromProduct(product) ||
          CATEGORY_DEFAULT;
        await db.prepare('UPDATE products SET name = ?, category = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
          .bind(cached.clean_title, cachedCategory, productId).run();
        await bumpProductsCacheVersion(env);
        return json({
          success: true,
          from_cache: true,
          provider: 'cache',
          product: { name: cached.clean_title, category: cachedCategory },
        });
      }
    }

    const settings = await db.prepare("SELECT * FROM settings WHERE id = ?").bind('global').first();
    const { results: dbKeys } = await db.prepare("SELECT * FROM ai_keys WHERE status = 'active' ORDER BY last_used_at ASC").all();
    const inferredCategory = inferCategoryFromProduct(product) || CATEGORY_DEFAULT;
    let cleanTitle = String(product.name || '').trim();
    let aiCategory = normalizeCategory(product.category) || null;
    let provider = null;

    const instructions = ['Limpe o nome do produto (max 50 caracteres)', `Categorize em uma destas: ${CATEGORY_PROMPT}`];
    if (settings?.ai_eco_mode) instructions.push('Seja breve.');
    const prompt = `Responda APENAS JSON {"title":"...", "category":"..."}. Instrucoes: ${instructions.join('. ')}. Produto: ${product.name} - R$ ${product.price}`;

    const cfParsed = await runCloudflareAI(env, prompt);
    if (cfParsed) {
      cleanTitle = String(cfParsed.title || cleanTitle).trim() || cleanTitle;
      aiCategory = normalizeCategory(cfParsed.category) || aiCategory || inferredCategory;
      provider = 'cloudflare_ai';
    } else {
      for (const keyObj of (dbKeys || [])) {
        try {
          const gemini = await runGeminiWithKey(keyObj.key_value, prompt);
          if (gemini.ok && gemini.parsed) {
            cleanTitle = String(gemini.parsed.title || cleanTitle).trim() || cleanTitle;
            aiCategory = normalizeCategory(gemini.parsed.category) || aiCategory || inferredCategory;
            provider = 'gemini';
            await db.prepare('UPDATE ai_keys SET usage_count = usage_count + 1, last_used_at = CURRENT_TIMESTAMP WHERE id = ?')
              .bind(keyObj.id).run();
            break;
          }
          if (gemini.status === 429) {
            await db.prepare("UPDATE ai_keys SET status = 'quota_hit', last_error_at = CURRENT_TIMESTAMP WHERE id = ?")
              .bind(keyObj.id).run();
          }
        } catch (error) {
          console.error('AI key fail:', error);
        }
      }
    }

    if (!provider) return json({ error: 'IA falhou em processar' }, 500);

    await db.prepare('UPDATE products SET name = ?, category = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .bind(cleanTitle, aiCategory || inferredCategory, productId).run();
    await bumpProductsCacheVersion(env);

    await db.prepare(`
      INSERT INTO ai_cache (id, input_hash, original_title, clean_title, ai_category)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(input_hash) DO UPDATE SET
        clean_title = excluded.clean_title,
        ai_category = excluded.ai_category
    `).bind(crypto.randomUUID(), inputHash, product.name, cleanTitle, aiCategory).run();

    return json({
      success: true,
      provider,
      product: { name: cleanTitle, category: aiCategory || inferredCategory },
    });
  } catch (err) {
    console.error('IA Process Error:', err);
    return json({ error: err.message }, 500);
  }
}
