
import { CATEGORY_PROMPT, CATEGORY_DEFAULT, normalizeCategory, inferCategoryFromProduct, inferCategoryWithScore, getCategoryRoutingDecision } from './category-utils.js';
import { buildDispatchQueueItems, enqueueDispatchQueueItems } from './_dispatch-queue.js';
import { getActiveWhatsappTargets, normalizeCategorySlug, resolveWhatsappTargetsForCategory } from './_whatsapp-admin.js';
import { bumpProductsCacheVersion, prependProductsSnapshot } from './cache-utils.js';
import { normalizeAbsoluteUrl } from './_image-url.js';
import { captureImageToR2 } from './capture-image-to-r2.js';
import { buildProductSeoFields, calculateSeoPriority } from './_product-seo.js';

async function getProductsTableColumns(db) {
  const { results } = await db.prepare('PRAGMA table_info(products)').all();
  return new Set((results || []).map((row) => String(row.name || '').toLowerCase()));
}

function isGeneralDispatchTarget(target) {
  const normalizedCategory = normalizeCategorySlug(target?.category_slug);
  const normalizedType = String(target?.group_type || '').toLowerCase().trim();
  return normalizedType === 'general' || normalizedCategory === 'geral' || !normalizedCategory;
}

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

async function captureRemoteImageIfNeeded(env, db, productData) {
  const normalizedInputImageUrl = normalizeAbsoluteUrl(productData.image_url);
  if (!normalizedInputImageUrl) {
    productData.image_url = '';
    return;
  }

  // Use R2 exclusively as per the requirements
  if (env.IMAGES_BUCKET && env.R2_PUBLIC_DOMAIN) {
    productData.image_url = await captureImageToR2(env, normalizedInputImageUrl);
    return;
  }

  productData.image_url = normalizedInputImageUrl;
}

async function generateCaption(env, db, title, price, settings, apiKeys) {
  const cfPrompt = `Responda APENAS JSON {"caption":"..."}.
${settings?.ai_caption_jokes === true
    ? 'Crie uma legenda com gancho informal, emojis e bom humor para WhatsApp.'
    : 'Crie apenas uma frase seria, curta e direta. Sem piadas e sem emojis excessivos.'}
Produto: ${title} - R$ ${price}`;
  const cfParsed = await runCloudflareAI(env, cfPrompt);
  if (cfParsed?.caption) return String(cfParsed.caption).trim();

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
        
        // Update D1
        await db.prepare('UPDATE ai_keys SET usage_count = usage_count + 1, last_used_at = CURRENT_TIMESTAMP WHERE id = ?')
          .bind(keyObj.id).run();
          
        return parsed.caption || null;
      }

      if (res.status === 429) {
        await db.prepare('UPDATE ai_keys SET status = ?, last_error_at = CURRENT_TIMESTAMP WHERE id = ?')
          .bind('quota_hit', keyObj.id).run();
      }
    } catch (error) {
      console.error('Caption Gen fail:', error);
    }
  }
  return null;
}

async function getAIEnhancements(env, db, rawTitle, rawPrice) {
  const inputHash = rawTitle.toLowerCase().trim();
  
  // 1. Check D1 AI Cache (Note: I added ai_cache to my schema thought process, let's ensure it exists)
  const cached = await db.prepare('SELECT * FROM ai_cache WHERE input_hash = ?').bind(inputHash).first();
  if (cached) {
    return {
      cleanTitle: cached.clean_title,
      aiCategory: normalizeCategory(cached.ai_category) || null,
    };
  }

  // 2. Settings & Keys from D1
  const settings = await db.prepare('SELECT * FROM settings WHERE id = ?').bind('global').first();
  const { results: apiKeys } = await db.prepare('SELECT * FROM ai_keys WHERE status = ? ORDER BY last_used_at ASC').bind('active').all();

  let cleanTitle = rawTitle;
  let aiCategory = null;

  const cfPrompt = `Responda APENAS JSON {"title":"...", "category":"..."}.
Instrucoes: Limpe o nome do produto (max 50 carac). Categorize em: ${CATEGORY_PROMPT}.
Produto: ${rawTitle} - R$ ${rawPrice}`;
  const cfParsed = await runCloudflareAI(env, cfPrompt);
  if (cfParsed) {
    cleanTitle = String(cfParsed.title || rawTitle).trim() || rawTitle;
    aiCategory = normalizeCategory(cfParsed.category) || null;
  } else if (apiKeys?.length) {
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

          // Cache in D1
          await db.prepare('INSERT OR IGNORE INTO ai_cache (id, input_hash, original_title, clean_title, ai_category) VALUES (?, ?, ?, ?, ?)')
            .bind(crypto.randomUUID(), inputHash, rawTitle, cleanTitle, aiCategory).run();

          await db.prepare('UPDATE ai_keys SET usage_count = usage_count + 1, last_used_at = CURRENT_TIMESTAMP WHERE id = ?')
            .bind(keyObj.id).run();
          break;
        }

        if (res.status === 429) {
          await db.prepare('UPDATE ai_keys SET status = ?, last_error_at = CURRENT_TIMESTAMP WHERE id = ?')
            .bind('quota_hit', keyObj.id).run();
        }
      } catch (error) {
        console.error('AI fail:', error);
      }
    }
  }

  if (cleanTitle !== rawTitle || aiCategory) {
    await db.prepare('INSERT OR IGNORE INTO ai_cache (id, input_hash, original_title, clean_title, ai_category) VALUES (?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), inputHash, rawTitle, cleanTitle, aiCategory).run();
  }

  return { cleanTitle, aiCategory };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return new Response("DB connection missing", { status: 500 });

  try {
    const {
      productData,
      id,
      whatsapp_notify,
      telegram_notify,
      skip_cache_bump = false,
      defer_distribution = false,
    } = await request.json();

    // Image capture
    await captureRemoteImageIfNeeded(env, db, productData);

    // AI Processing
    const nativeCategory = normalizeCategory(productData.category);
    const { cleanTitle, aiCategory } = await getAIEnhancements(env, db, productData.name, productData.price);
    productData.name = cleanTitle;
    const inferredCategory = inferCategoryWithScore(`${productData.name || ''} ${productData.description || ''} ${productData.platform || ''}`);
    const categoryDecision = getCategoryRoutingDecision({
      nativeCategory,
      aiCategory,
      inferredCategory,
      fallbackCategory: inferCategoryFromProduct(productData) || CATEGORY_DEFAULT,
    });
    productData.category = categoryDecision.finalCategory;
    const seoFields = buildProductSeoFields(productData);
    const seoPriority = calculateSeoPriority(
      { ...productData, ...seoFields },
      { views: 0, clicks: 0, ctr: 0, trend_score: 0 },
    );
    const productColumns = await getProductsTableColumns(db);
    const supportsSeoColumns =
      productColumns.has('seo_title') &&
      productColumns.has('seo_description') &&
      productColumns.has('seo_template_version') &&
      productColumns.has('seo_priority_score') &&
      productColumns.has('seo_updated_at');

    // Caption for distribution
    const currentSettings = await db.prepare('SELECT * FROM settings WHERE id = ?').bind('global').first();
    const { results: activeKeys } = await db.prepare('SELECT * FROM ai_keys WHERE status = ? ORDER BY last_used_at ASC').bind('active').all();
    const aiCaption = await generateCaption(env, db, cleanTitle, productData.price, currentSettings, activeKeys || []);

    // Save/Upsert in D1
    const p = productData;
    const pid = id || p.id || crypto.randomUUID();
    
    // SQLite UPSERT
    const columns = [
      'id',
      'name',
      'slug',
      'image_url',
      'price',
      'old_price',
      'description',
      'bullet_points',
      'affiliate_url',
      'product_link',
      'platform',
      'category',
      'coupon_code',
    ];
    if (supportsSeoColumns) {
      columns.push('seo_title', 'seo_description', 'seo_template_version', 'seo_priority_score', 'seo_updated_at');
    }
    const placeholders = columns.map(() => '?').join(', ');
    const updateClause = columns.filter(c => c !== 'id').map(c => `${c} = EXCLUDED.${c}`).join(', ');
    
    const sql = `
      INSERT INTO products (${columns.join(', ')})
      VALUES (${placeholders})
      ON CONFLICT(id) DO UPDATE SET ${updateClause}, updated_at = CURRENT_TIMESTAMP
      RETURNING *
    `;

    const product = await db.prepare(sql).bind(
      pid,
      p.name,
      p.slug,
      p.image_url,
      p.price,
      p.old_price || 0,
      p.description,
      JSON.stringify(p.bullet_points || []),
      p.affiliate_url,
      p.product_link,
      p.platform,
      p.category,
      p.coupon_code,
      ...(supportsSeoColumns
        ? [
            seoFields.seo_title,
            seoFields.seo_description,
            seoFields.seo_template_version,
            seoPriority,
            new Date().toISOString(),
          ]
        : []),
    ).first();

    // Hot Cache Updates
    await prependProductsSnapshot(env, [product]);
    if (!skip_cache_bump) {
      await bumpProductsCacheVersion(env);
    }

    let queuedDispatches = [];
    if (!defer_distribution) {
      const baseUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
      const routingCategory = normalizeCategorySlug(
        categoryDecision.segmentCategory ||
        categoryDecision.finalCategory ||
        product?.category ||
        p.category,
      );
      
      const allTargets = await getActiveWhatsappTargets(env); // This likely uses env.DB internally now? Let's check.
      const scopedTargets = resolveWhatsappTargetsForCategory(allTargets, routingCategory);
      const whatsappGeneralTargets = allTargets.filter((target) => isGeneralDispatchTarget(target));
      const telegramTargets = scopedTargets.filter((target) => target.allow_telegram_post && target.telegram_chat_id);

      const queueItems = buildDispatchQueueItems({
        product,
        baseUrl,
        categorySlug: routingCategory || normalizeCategorySlug(product.category),
        aiCaption,
        whatsappTargets: whatsapp_notify && env.EVOLUTION_API_URL ? whatsappGeneralTargets : [],
        telegramTargets: telegram_notify && currentSettings?.telegram_bot_token ? telegramTargets : [],
        fallbackWhatsappGroupId: whatsapp_notify && env.EVOLUTION_API_URL ? env.EVOLUTION_WA_GROUP_ID : null,
        fallbackTelegramChatId: telegram_notify && currentSettings?.telegram_bot_token ? currentSettings?.telegram_chat_id : null,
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
        })),
      ai_enhanced: Boolean(aiCaption),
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
