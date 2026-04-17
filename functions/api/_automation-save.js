import { normalizeAbsoluteUrl } from './_image-url.js';
import {
  CATEGORY_DEFAULT,
  inferCategoryFromProduct,
  inferCategoryWithScore,
  getCategoryRoutingDecision,
  normalizeCategory,
} from './category-utils.js';
import { bumpProductsCacheVersion, prependProductsSnapshot } from './cache-utils.js';
import { captureImageToR2 } from './capture-image-to-r2.js';
import { buildDispatchQueueItems, enqueueDispatchQueueItems } from './_dispatch-queue.js';
import { getGlobalSettingsCached } from './_settings-cache.js';
import { getActiveWhatsappTargets, normalizeCategorySlug, resolveWhatsappTargetsForCategory } from './_whatsapp-admin.js';


const DEFAULT_BATCH_SIZE = 12;

function isGeneralDispatchTarget(target) {
  const normalizedCategory = normalizeCategorySlug(target?.category_slug);
  const normalizedType = String(target?.group_type || '').toLowerCase().trim();
  return normalizedType === 'general' || normalizedCategory === 'geral' || !normalizedCategory;
}

function sanitizeBulletPoints(value) {
  return Array.isArray(value) ? value.filter(Boolean).slice(0, 8) : [];
}

function sanitizeProduct(product = {}) {
  const inferredCategory = inferCategoryWithScore(`${product.name || ''} ${product.description || ''} ${product.platform || ''}`);
  const categoryDecision = getCategoryRoutingDecision({
    nativeCategory: product.category,
    inferredCategory,
    fallbackCategory: inferCategoryFromProduct(product) || CATEGORY_DEFAULT,
  });

  return {
    name: String(product.name || '').trim().slice(0, 220),
    slug: String(product.slug || '').trim().slice(0, 220),
    image_url: normalizeAbsoluteUrl(product.image_url) || '',
    price: Number(product.price || 0),
    old_price: Number(product.old_price || 0),
    description: String(product.description || '').trim().slice(0, 2000),
    bullet_points: sanitizeBulletPoints(product.bullet_points),
    affiliate_url: String(product.affiliate_url || '').trim(),
    product_link: String(product.product_link || '').trim() || null,
    platform: String(product.platform || '').trim().toLowerCase(),
    category: categoryDecision.finalCategory || normalizeCategory(product.category) || inferCategoryFromProduct(product) || CATEGORY_DEFAULT,
    coupon_code: product.coupon_code ? String(product.coupon_code).trim().slice(0, 80) : null,
    source_network: product.source_network ? String(product.source_network).trim().slice(0, 80) : null,
  };
}

function chunk(items, size = DEFAULT_BATCH_SIZE) {
  const output = [];
  for (let index = 0; index < items.length; index += size) {
    output.push(items.slice(index, index + size));
  }
  return output;
}

async function insertSingleProduct(db, product) {
  try {
    const existing = await db.prepare("SELECT id FROM products WHERE name = ? OR (product_link IS NOT NULL AND product_link = ?) OR (affiliate_url IS NOT NULL AND affiliate_url = ?) LIMIT 1")
      .bind(product.name, product.product_link || '', product.affiliate_url || '')
      .first();
    if (existing) return null;

    const id = product.id || crypto.randomUUID();
    const bp = Array.isArray(product.bullet_points) ? JSON.stringify(product.bullet_points) : null;
    
    const sql = `
      INSERT INTO products (id, name, slug, image_url, price, old_price, description, bullet_points, affiliate_url, product_link, platform, category, coupon_code, source_network)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING
      RETURNING *
    `;
    const result = await db.prepare(sql).bind(
      id, product.name, product.slug, product.image_url, product.price, product.old_price, product.description, bp, product.affiliate_url, product.product_link, product.platform, product.category, product.coupon_code, product.source_network
    ).first();
    
    return result || null;
  } catch (error) {
    console.error("D1 Single Insert Error:", error);
    return null;
  }
}

async function enqueueAutomationDispatch(env, insertedProducts, dispatchOptions = {}) {
  if (!env?.DB || !insertedProducts?.length) return { queued_whatsapp: 0, queued_telegram: 0, queued_total: 0 };

  const postWhatsapp = dispatchOptions.postWhatsapp === true;
  const postTelegram = dispatchOptions.postTelegram === true;
  if (!postWhatsapp && !postTelegram) return { queued_whatsapp: 0, queued_telegram: 0, queued_total: 0 };

  const whatsappEnabled =
    postWhatsapp &&
    Boolean(String(env.EVOLUTION_API_URL || '').trim()) &&
    Boolean(String(env.EVOLUTION_API_KEY || '').trim()) &&
    Boolean(String(env.EVOLUTION_INSTANCE_NAME || '').trim());

  const globalSettings = postTelegram ? await getGlobalSettingsCached(env).catch(() => ({})) : {};
  const telegramEnabled = postTelegram && Boolean(globalSettings?.telegram_bot_token);
  const globalTelegramChatId = telegramEnabled ? String(globalSettings?.telegram_chat_id || '').trim() : '';
  const hasGlobalTelegramFallback = Boolean(globalTelegramChatId);

  if (!whatsappEnabled && !telegramEnabled) return { queued_whatsapp: 0, queued_telegram: 0, queued_total: 0 };

  const allTargets = await getActiveWhatsappTargets(env);
  if (!allTargets.length && !hasGlobalTelegramFallback) {
    return { queued_whatsapp: 0, queued_telegram: 0, queued_total: 0 };
  }

  const baseUrl = String(env.APP_URL || env.PUBLIC_SITE_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
  const queueItems = [];

  for (const product of insertedProducts) {
    const routingCategory = normalizeCategorySlug(product.category);
    const scopedTargets = allTargets.length
      ? resolveWhatsappTargetsForCategory(allTargets, routingCategory)
      : [];
    const whatsappGeneralTargets = allTargets.filter((target) => isGeneralDispatchTarget(target));
    if (!scopedTargets.length && !whatsappGeneralTargets.length && !hasGlobalTelegramFallback) continue;

    const telegramTargets = telegramEnabled
      ? scopedTargets.filter((target) => target.allow_telegram_post && target.telegram_chat_id)
      : [];
    const whatsappTargets = whatsappEnabled ? whatsappGeneralTargets : [];

    queueItems.push(...buildDispatchQueueItems({
      product,
      baseUrl,
      categorySlug: routingCategory || normalizeCategorySlug(product.category),
      aiCaption: null,
      whatsappTargets,
      telegramTargets,
      fallbackWhatsappGroupId: null,
      fallbackTelegramChatId: hasGlobalTelegramFallback ? globalTelegramChatId : null,
    }));
  }

  if (!queueItems.length) return { queued_whatsapp: 0, queued_telegram: 0, queued_total: 0 };

  const queued = await enqueueDispatchQueueItems(env, queueItems);
  return {
    queued_whatsapp: queued.filter((entry) => entry.channel === 'whatsapp').length,
    queued_telegram: queued.filter((entry) => entry.channel === 'telegram').length,
    queued_total: queued.length,
  };
}

export async function insertAutomationProducts(db, products, options = {}) {
  const batchSize = Math.max(1, Math.min(25, Number(options.batchSize) || DEFAULT_BATCH_SIZE));
  const env = options.env || null;
  const sanitized = (products || [])
    .map((product) => sanitizeProduct(product))
    .filter((product) =>
      product.name &&
      product.slug &&
      product.affiliate_url &&
      product.platform &&
      Number.isFinite(product.price) &&
      product.price > 0,
    );

  const inserted = [];

  for (const batch of chunk(sanitized, batchSize)) {
    // Process images for the whole batch in parallel to improve performance
    if (env && env.IMAGES_BUCKET) {
      await Promise.all(batch.map(async (p) => {
        try {
          p.image_url = await captureImageToR2(env, p.image_url);
        } catch (e) {
          console.warn(`[Automation Save] Image capture failed for ${p.slug}:`, e.message);
        }
      }));
    }

    for (const product of batch) {
      const row = await insertSingleProduct(db, product);
      if (row) inserted.push(row);
    }
  }


  if (env && inserted.length) {
    await prependProductsSnapshot(env, inserted);
    await bumpProductsCacheVersion(env);
  }

  let dispatchSummary = { queued_whatsapp: 0, queued_telegram: 0, queued_total: 0 };
  if (env && inserted.length && options.dispatch) {
    dispatchSummary = await enqueueAutomationDispatch(env, inserted, options.dispatch);
  }
  if (typeof options.onDispatchQueued === 'function') {
    options.onDispatchQueued(dispatchSummary);
  }

  return inserted;
}
