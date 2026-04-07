import { normalizeAbsoluteUrl } from './_image-url.js';
import { CATEGORY_DEFAULT, inferCategoryFromProduct, normalizeCategory } from './category-utils.js';
import { prependProductsSnapshot, PRODUCT_LIST_SELECT_FIELDS } from './cache-utils.js';

const DEFAULT_BATCH_SIZE = 12;

function sanitizeBulletPoints(value) {
  return Array.isArray(value) ? value.filter(Boolean).slice(0, 8) : [];
}

function sanitizeProduct(product = {}) {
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
    category: normalizeCategory(product.category) || inferCategoryFromProduct(product) || CATEGORY_DEFAULT,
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

async function insertSingleProduct(supabase, product) {
  const { data, error } = await supabase
    .from('products')
    .upsert([product], { onConflict: 'id', ignoreDuplicates: true })
    .select(PRODUCT_LIST_SELECT_FIELDS)
    .single();

  if (error) {
    const message = String(error.message || '').toLowerCase();
    const code = String(error.code || '').trim();
    if (code === '23505' || message.includes('duplicate')) {
      return null;
    }
    throw error;
  }

  return data || null;
}

export async function insertAutomationProducts(supabase, products, options = {}) {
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
    const { data, error } = await supabase
      .from('products')
      .upsert(batch, { onConflict: 'id', ignoreDuplicates: true })
      .select(PRODUCT_LIST_SELECT_FIELDS);

    if (!error && data) {
      inserted.push(...data);
    } else {
      for (const product of batch) {
        const row = await insertSingleProduct(supabase, product);
        if (row) inserted.push(row);
      }
    }
  }

  if (env && inserted.length) {
    await prependProductsSnapshot(env, inserted);
  }

  return inserted;
}
