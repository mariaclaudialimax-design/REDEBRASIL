import { createClient } from '@supabase/supabase-js';
import {
  CATEGORY_PROMPT,
  CATEGORY_DEFAULT,
  normalizeCategory,
  inferCategoryFromProduct,
  inferCategoryWithScore,
  needsCategoryBackfill,
  isLikelyMisclassified,
} from './category-utils.js';
import { bumpProductsCacheVersion } from './cache-utils.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const body = await request.json().catch(() => ({}));
    const limit = Math.min(Math.max(parseInt(body.limit || '200', 10) || 200, 1), 500);
    const offset = Math.max(parseInt(body.offset || '0', 10) || 0, 0);
    const force = !!body.force;
    const forceAi = !!body.force_ai;
    const scanMode = ['needs_backfill', 'audit', 'all'].includes(body.scan_mode)
      ? body.scan_mode
      : 'needs_backfill';

    const { data: products, error } = await supabase
      .from('products')
      .select('id, name, description, platform, category, created_at')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    const batch = products || [];
    const targets = batch.filter((product) => {
      if (force || scanMode === 'all') return true;
      if (scanMode === 'audit') {
        return needsCategoryBackfill(product.category) || isLikelyMisclassified(product, 1);
      }
      return needsCategoryBackfill(product.category);
    });

    if (targets.length === 0) {
      return json({
        success: true,
        scanned: batch.length,
        total: 0,
        updated: 0,
        skipped: 0,
        errors: 0,
        mismatches: 0,
        ai_calls: 0,
        offset,
        next_offset: offset + batch.length,
        has_more: batch.length === limit,
        message: 'Nenhum produto precisava de correcao de categoria.',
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
    let mismatches = 0;
    let aiCalls = 0;

    for (const product of targets) {
      try {
        const titleInference = inferCategoryWithScore(product.name || '');
        const fullInference = inferCategoryWithScore(
          `${product.name || ''} ${product.description || ''} ${product.platform || ''}`
        );
        const bestInference = (titleInference.hits >= fullInference.hits ? titleInference : fullInference);
        const inferredCategory = normalizeCategory(bestInference.category) || inferCategoryFromProduct(product) || CATEGORY_DEFAULT;
        const likelyMismatch = isLikelyMisclassified(product, 1);
        if (likelyMismatch) mismatches += 1;

        let nextCategory = inferredCategory;
        const shouldUseAI =
          force ||
          forceAi ||
          scanMode === 'all' ||
          (likelyMismatch && bestInference.hits < 2) ||
          (!bestInference.category) ||
          needsCategoryBackfill(product.category);

        if (shouldUseAI) {
          aiCalls += 1;
          nextCategory = await categorizeWithAI(product, aiKeys, supabase, inferredCategory) || inferredCategory;
        }

        nextCategory = normalizeCategory(nextCategory) || inferredCategory || CATEGORY_DEFAULT;

        if (!force && nextCategory === normalizeCategory(product.category)) {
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
          await supabase
            .from('ai_cache')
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
      scanned: batch.length,
      total: targets.length,
      updated,
      skipped,
      errors,
      mismatches,
      ai_calls: aiCalls,
      offset,
      next_offset: offset + batch.length,
      has_more: batch.length === limit,
      message: `Categorias ajustadas em ${updated} produto(s).`,
    });
  } catch (err) {
    return json({ error: err.message || 'Falha ao processar backfill' }, 500);
  }
}

async function categorizeWithAI(product, aiKeys, supabase, heuristicCategory) {
  if (!aiKeys.length) return null;

  const currentCategory = normalizeCategory(product.category) || 'sem categoria valida';
  const prompt = [
    'Responda apenas JSON {"category":"..."}',
    `Categorias validas: ${CATEGORY_PROMPT}`,
    `Categoria atual: ${currentCategory}`,
    heuristicCategory ? `Melhor palpite heuristico: ${heuristicCategory}` : null,
    `Produto: ${product.name}`,
    product.description ? `Descricao: ${product.description}` : null,
    'Escolha a categoria funcional do produto.',
    'Exemplos: utensilios, facas, tabua, espatula, panela e itens de cozinha = Casa e Decoração.',
    'Roupas de academia, dry fit, meia fitness, regata esportiva = Esportes e Lazer.',
    'Capacete bluetooth, intercomunicador de moto e acessorios de carro/moto = Automotivo.',
    'Eletronicos apenas para gadgets, audio, acessorios USB, memoria, telas e aparelhos.',
  ]
    .filter(Boolean)
    .join('. ');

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

        await supabase
          .from('ai_keys')
          .update({
            usage_count: (keyObj.usage_count || 0) + 1,
            last_used_at: new Date().toISOString(),
          })
          .eq('id', keyObj.id);

        return nextCategory;
      }

      if (res.status === 429) {
        await supabase
          .from('ai_keys')
          .update({
            status: 'quota_hit',
            last_error_at: new Date().toISOString(),
          })
          .eq('id', keyObj.id);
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
