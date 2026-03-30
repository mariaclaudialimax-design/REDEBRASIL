import { createClient } from '@supabase/supabase-js';
import {
  CATEGORY_PROMPT,
  CATEGORY_DEFAULT,
  normalizeCategory,
  resolveCategory,
  needsCategoryBackfill,
} from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const body = await request.json().catch(() => ({}));
    const limit = Math.min(Math.max(parseInt(body.limit || '200', 10) || 200, 1), 500);
    const force = !!body.force;

    const { data: products, error } = await supabase
      .from('products')
      .select('id, name, description, platform, category, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;

    const targets = (products || []).filter((product) => force || needsCategoryBackfill(product.category));

    if (targets.length === 0) {
      return json({
        success: true,
        total: 0,
        updated: 0,
        skipped: 0,
        message: 'Nenhum produto precisava de correção de categoria.',
      });
    }

    const { data: dbKeys } = await supabase
      .from('ai_keys')
      .select('*')
      .eq('status', 'active')
      .order('last_used_at', { ascending: true });

    const aiKeys = dbKeys || [];

    let updated = 0;
    let skipped = 0;
    let errors = 0;

    for (const product of targets) {
      try {
        const inferredCategory = resolveCategory(product);
        let nextCategory = inferredCategory;

        if (force || inferredCategory === CATEGORY_DEFAULT) {
          nextCategory = await categorizeWithAI(product, aiKeys, supabase) || inferredCategory;
        }

        nextCategory = normalizeCategory(nextCategory) || inferredCategory || CATEGORY_DEFAULT;

        if (!needsCategoryBackfill(product.category) && !force && nextCategory === normalizeCategory(product.category)) {
          skipped += 1;
          continue;
        }

        const { error: updateError } = await supabase
          .from('products')
          .update({ category: nextCategory })
          .eq('id', product.id);

        if (updateError) throw updateError;
        await bumpProductsCacheVersion(env);

        const inputHash = String(product.name || '').toLowerCase().trim();
        if (inputHash) {
          await supabase.from('ai_cache')
            .update({ ai_category: nextCategory })
            .eq('input_hash', inputHash);
        }

        updated += 1;
      } catch (err) {
        console.error('[AI Backfill] Failed:', product.id, err);
        errors += 1;
      }
    }

    return json({
      success: true,
      total: targets.length,
      updated,
      skipped,
      errors,
      message: `Categorias ajustadas em ${updated} produto(s).`,
    });
  } catch (err) {
    return json({ error: err.message || 'Falha ao processar backfill' }, 500);
  }
}

async function categorizeWithAI(product, aiKeys, supabase) {
  if (!aiKeys.length) return null;

  const prompt = `JSON {"category":"..."} apenas. Categorias válidas: ${CATEGORY_PROMPT}. Produto: ${product.name}`;

  for (const keyObj of aiKeys) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${keyObj.key_value}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { response_mime_type: 'application/json' },
          }),
        }
      );

      if (res.ok) {
        const aiData = await res.json();
        const parsed = JSON.parse(aiData.candidates[0].content.parts[0].text);
        const nextCategory = normalizeCategory(parsed.category);

        await supabase.from('ai_keys').update({
          usage_count: (keyObj.usage_count || 0) + 1,
          last_used_at: new Date().toISOString(),
        }).eq('id', keyObj.id);

        return nextCategory;
      }

      if (res.status === 429) {
        await supabase.from('ai_keys').update({
          status: 'quota_hit',
          last_error_at: new Date().toISOString(),
        }).eq('id', keyObj.id);
      }
    } catch (err) {
      console.error('[AI Backfill] Gemini fail:', err);
    }
  }

  return null;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
