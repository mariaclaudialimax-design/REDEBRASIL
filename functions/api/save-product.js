import { createClient } from '@supabase/supabase-js';
import { CATEGORY_PROMPT, CATEGORY_DEFAULT, normalizeCategory, inferCategoryFromProduct, inferCategoryWithScore, getCategoryRoutingDecision } from './category-utils.js';
import { buildDispatchQueueItems, enqueueDispatchQueueItems } from './_dispatch-queue.js';
import { getActiveWhatsappTargets, normalizeCategorySlug, resolveWhatsappTargetsForCategory } from './_whatsapp-admin.js';
import { bumpProductsCacheVersion, prependProductsSnapshot } from './cache-utils.js';
import { buildPublicAssetUrl, normalizeAbsoluteUrl } from './_image-url.js';

const R2_CACHE_CONTROL = 'public, max-age=31536000, immutable';

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function captureRemoteImageIfNeeded(env, supabase, productData) {
  const normalizedInputImageUrl = normalizeAbsoluteUrl(productData.image_url);
  if (!normalizedInputImageUrl) {
    productData.image_url = '';
    return;
  }

  productData.image_url = normalizedInputImageUrl;

  if (normalizedInputImageUrl.includes(env.SUPABASE_URL) || normalizedInputImageUrl.includes('pub-')) {
    return;
  }

  try {
    const imageRes = await fetch(normalizedInputImageUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    });

    if (!imageRes.ok) return;

    const contentType = imageRes.headers.get('content-type') || 'image/jpeg';
    const ext = contentType.split('/')[1] || 'jpg';
    const arrayBuffer = await imageRes.arrayBuffer();
    const hash = (await sha256Hex(arrayBuffer)).slice(0, 20);
    const fileName = `remote/${hash}.${ext}`;

    if (env.IMAGES_BUCKET && env.R2_PUBLIC_DOMAIN) {
      await env.IMAGES_BUCKET.put(fileName, arrayBuffer, {
        httpMetadata: {
          contentType,
          cacheControl: R2_CACHE_CONTROL,
        },
      });
      productData.image_url = buildPublicAssetUrl(env.R2_PUBLIC_DOMAIN, fileName);
      return;
    }

    const blob = new Blob([arrayBuffer], { type: contentType });
    const { error: uploadError } = await supabase.storage.from('images').upload(fileName, blob, {
      contentType,
      cacheControl: '3600',
      upsert: true,
    });

    if (!uploadError) {
      const { data: { publicUrl } } = supabase.storage.from('images').getPublicUrl(fileName);
      productData.image_url = publicUrl;
    }
  } catch (error) {
    console.error('Failed to capture remote image:', error);
  }
}

async function generateCaption(supabase, title, price, settings, apiKeys) {
  if (!apiKeys?.length) return null;

  for (const keyObj of apiKeys) {
    try {
      let captionInstruction = settings?.ai_caption_jokes === true
        ? 'Crie uma legenda com gancho informal, emojis e bom humor para WhatsApp.'
        : 'Crie apenas uma frase seria, curta e direta. Sem piadas e sem emojis excessivos.';

      if (settings?.ai_eco_mode) captionInstruction += ' Seja extremamente breve.';

      const prompt = `Responda JSON {"caption":"..."}. ${captionInstruction}. Produto: ${title} - R$ ${price}`;
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${keyObj.key_value}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { response_mime_type: 'application/json' },
        }),
      });

      if (res.ok) {
        const aiData = await res.json();
        const parsed = JSON.parse(aiData.candidates[0].content.parts[0].text);
        await supabase.from('ai_keys').update({
          usage_count: (keyObj.usage_count || 0) + 1,
          last_used_at: new Date().toISOString(),
        }).eq('id', keyObj.id);
        return parsed.caption || null;
      }

      if (res.status === 429) {
        await supabase.from('ai_keys').update({ status: 'quota_hit', last_error_at: new Date().toISOString() }).eq('id', keyObj.id);
      }
    } catch (error) {
      console.error('Caption Gen fail:', error);
    }
  }

  return null;
}

async function getAIEnhancements(supabase, rawTitle, rawPrice) {
  const inputHash = rawTitle.toLowerCase().trim();
  const { data: cached } = await supabase.from('ai_cache').select('*').eq('input_hash', inputHash).single();
  if (cached) {
    return {
      cleanTitle: cached.clean_title,
      aiCategory: normalizeCategory(cached.ai_category) || null,
    };
  }

  const { data: settings } = await supabase.from('settings').select('*').eq('id', 'global').single();
  const { data: dbKeys } = await supabase.from('ai_keys').select('*').eq('status', 'active').order('last_used_at', { ascending: true });
  const apiKeys = dbKeys || [];

  let cleanTitle = rawTitle;
  let aiCategory = null;

  if (apiKeys.length) {
    for (const keyObj of apiKeys) {
      try {
        const instructions = [];
        if (settings?.ai_correct_titles) instructions.push('Limpe o nome do produto (max 50 carac)');
        if (settings?.ai_auto_category) instructions.push(`Categorize em: ${CATEGORY_PROMPT}`);
        if (!instructions.length) break;

        const prompt = `Responda JSON {"title":"...", "category":"..."}. Instrucoes: ${instructions.join('. ')}. Produto: ${rawTitle} - R$ ${rawPrice}`;
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${keyObj.key_value}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { response_mime_type: 'application/json' },
          }),
        });

        if (res.ok) {
          const aiData = await res.json();
          const parsed = JSON.parse(aiData.candidates[0].content.parts[0].text);
          cleanTitle = parsed.title || rawTitle;
          aiCategory = normalizeCategory(parsed.category) || null;

          await supabase.from('ai_cache').insert({
            input_hash: inputHash,
            original_title: rawTitle,
            clean_title: cleanTitle,
            ai_category: aiCategory,
          });

          await supabase.from('ai_keys').update({
            usage_count: (keyObj.usage_count || 0) + 1,
            last_used_at: new Date().toISOString(),
          }).eq('id', keyObj.id);
          break;
        }

        if (res.status === 429) {
          await supabase.from('ai_keys').update({ status: 'quota_hit', last_error_at: new Date().toISOString() }).eq('id', keyObj.id);
        }
      } catch (error) {
        console.error('AI fail:', error);
      }
    }
  }

  return { cleanTitle, aiCategory };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  try {
    const {
      productData,
      id,
      whatsapp_notify,
      telegram_notify,
      skip_cache_bump = false,
      defer_distribution = false,
    } = await request.json();
    await captureRemoteImageIfNeeded(env, supabase, productData);

    const nativeCategory = normalizeCategory(productData.category);
    const { cleanTitle, aiCategory } = await getAIEnhancements(supabase, productData.name, productData.price);
    productData.name = cleanTitle;
    const inferredCategory = inferCategoryWithScore(`${productData.name || ''} ${productData.description || ''} ${productData.platform || ''}`);
    const categoryDecision = getCategoryRoutingDecision({
      nativeCategory,
      aiCategory,
      inferredCategory,
      fallbackCategory: inferCategoryFromProduct(productData) || CATEGORY_DEFAULT,
    });
    productData.category = categoryDecision.finalCategory;

    const { data: currentSettings } = await supabase.from('settings').select('*').eq('id', 'global').single();
    const { data: activeKeys } = await supabase.from('ai_keys').select('*').eq('status', 'active').order('last_used_at', { ascending: true });
    const aiCaption = await generateCaption(supabase, cleanTitle, productData.price, currentSettings, activeKeys || []);

    const productToSave = id ? { ...productData, id } : productData;
    const { data: product, error: saveError } = await supabase.from('products').upsert([productToSave], { onConflict: 'id' }).select().single();
    if (saveError) throw saveError;
    await prependProductsSnapshot(env, [product]);
    if (!skip_cache_bump) {
      await bumpProductsCacheVersion(env);
    }

    let queuedDispatches = [];
    if (!defer_distribution) {
      const { data: settings } = await supabase.from('settings').select('*').eq('id', 'global').single();
      const baseUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
      const normalizedCategory = normalizeCategorySlug(product.category);
      const routingCategory = normalizeCategorySlug(categoryDecision.segmentCategory);
      const allTargets = await getActiveWhatsappTargets(env);
      const scopedTargets = resolveWhatsappTargetsForCategory(allTargets, routingCategory);
      const telegramTargets = scopedTargets.filter((target) => target.allow_telegram_post && target.telegram_chat_id);

      const queueItems = buildDispatchQueueItems({
        product,
        baseUrl,
        categorySlug: routingCategory || normalizedCategory,
        aiCaption,
        whatsappTargets: whatsapp_notify && env.EVOLUTION_API_URL ? scopedTargets : [],
        telegramTargets: telegram_notify && settings?.telegram_bot_token ? telegramTargets : [],
        fallbackWhatsappGroupId: whatsapp_notify && env.EVOLUTION_API_URL ? env.EVOLUTION_WA_GROUP_ID : null,
        fallbackTelegramChatId: telegram_notify && settings?.telegram_bot_token ? settings?.telegram_chat_id : null,
      });

      queuedDispatches = await enqueueDispatchQueueItems(env, queueItems);
    }

    return new Response(JSON.stringify({
      success: true,
      product,
      whatsapp: queuedDispatches
        .filter((entry) => entry.channel === 'whatsapp')
        .map((entry) => ({
          group_jid: entry.group_jid ?? entry.payload?.group_jid ?? null,
          queued: true,
          queue_id: entry.id,
          available_after: entry.available_after,
        })),
      telegram: queuedDispatches
        .filter((entry) => entry.channel === 'telegram')
        .map((entry) => ({
          group_jid: entry.group_jid ?? null,
          chat_id: entry.payload?.chat_id ?? null,
          queued: true,
          queue_id: entry.id,
          available_after: entry.available_after,
        })),
      ai_enhanced: Boolean(aiCaption),
      distribution_deferred: Boolean(defer_distribution),
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('Save Product Error:', err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
