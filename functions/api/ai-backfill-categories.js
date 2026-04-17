
import { CATEGORY_PROMPT, CATEGORY_DEFAULT, normalizeCategory, inferCategoryFromProduct, inferCategoryWithScore, needsCategoryBackfill, isLikelyMisclassified } from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    const body = await request.json().catch(() => ({}));
    const limit = Math.min(Math.max(parseInt(body.limit) || 200, 1), 500);
    const offset = Math.max(parseInt(body.offset) || 0, 0);
    const force = !!body.force;
    const forceAi = !!body.force_ai;
    const scanMode = ['needs_backfill', 'audit', 'all'].includes(body.scan_mode) ? body.scan_mode : 'needs_backfill';

    const { results: products } = await db.prepare("SELECT id, name, description, platform, category, created_at FROM products ORDER BY created_at DESC LIMIT ? OFFSET ?").bind(limit, offset).all();
    const targets = (products || []).filter(p => force || scanMode === 'all' || (scanMode === 'audit' ? (needsCategoryBackfill(p.category) || isLikelyMisclassified(p, 1)) : needsCategoryBackfill(p.category)));

    if (!targets.length) {
      return json({
        success: true,
        scanned: products.length,
        total: 0,
        updated: 0,
        skipped: products.length,
        errors: 0,
        mismatches: 0,
        ai_calls: 0,
        offset,
        next_offset: offset + products.length,
        has_more: products.length === limit,
        message: 'Nenhum produto precisava de correcao.',
      });
    }

    const { results: aiKeys } = await db.prepare("SELECT * FROM ai_keys WHERE status = 'active' ORDER BY last_used_at ASC").all();

    let updated = 0, skipped = 0, errors = 0, mismatches = 0, aiCalls = 0;

    for (const product of targets) {
      try {
        const titleInf = inferCategoryWithScore(product.name || '');
        const fullInf = inferCategoryWithScore(`${product.name || ''} ${product.description || ''} ${product.platform || ''}`);
        const bestInf = (titleInf.hits >= fullInf.hits ? titleInf : fullInf);
        const inferred = normalizeCategory(bestInf.category) || inferCategoryFromProduct(product) || CATEGORY_DEFAULT;
        const likelyMismatch = isLikelyMisclassified(product, 1);
        if (likelyMismatch) mismatches++;

        const shouldUseAI =
          forceAi ||
          !bestInf.category ||
          (bestInf.hits < 2 && (force || scanMode === 'all' || likelyMismatch));

        let nextCategory = inferred;
        if (shouldUseAI && aiKeys?.length) {
          aiCalls++;
          nextCategory = await categorizeWithAI(product, aiKeys, db) || inferred;
        }

        nextCategory = normalizeCategory(nextCategory) || inferred || CATEGORY_DEFAULT;

        const normalizedCurrentCategory = normalizeCategory(product.category);
        const currentNeedsBackfill = needsCategoryBackfill(product.category);
        if (!force && !currentNeedsBackfill && nextCategory === normalizedCurrentCategory) {
          skipped++;
          continue;
        }

        await db.prepare("UPDATE products SET category = ? WHERE id = ?").bind(nextCategory, product.id).run();
        await db.prepare("UPDATE ai_cache SET ai_category = ? WHERE input_hash = ?").bind(nextCategory, String(product.name || '').toLowerCase().trim()).run();
        updated++;
      } catch (e) {
        console.error('[AI Backfill] Failed:', product.id, e);
        errors++;
      }
    }

    await bumpProductsCacheVersion(env);
    return json({ success: true, scanned: products.length, total: targets.length, updated, skipped, errors, mismatches, ai_calls: aiCalls, offset, next_offset: offset + products.length, has_more: products.length === limit });
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}

async function categorizeWithAI(product, aiKeys, db) {
  const prompt = [`JSON {"category":"..."}`, `Categorias: ${CATEGORY_PROMPT}`, `Produto: ${product.name}`, product.description ? `Desc: ${product.description}` : ''].filter(Boolean).join('. ');
  for (const keyObj of aiKeys) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${keyObj.key_value}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { response_mime_type: 'application/json' } })
      });
      if (res.ok) {
        const data = await res.json();
        const parsed = JSON.parse(data.candidates[0].content.parts[0].text);
        const next = normalizeCategory(parsed.category);
        await db.prepare("UPDATE ai_keys SET usage_count = usage_count + 1, last_used_at = CURRENT_TIMESTAMP WHERE id = ?").bind(keyObj.id).run();
        return next;
      }
      if (res.status === 429) await db.prepare("UPDATE ai_keys SET status = 'quota_hit', last_error_at = CURRENT_TIMESTAMP WHERE id = ?").bind(keyObj.id).run();
    } catch (e) { console.error('[AI Backfill] Gemini fail:', e); }
  }
  return null;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
