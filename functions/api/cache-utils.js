const CACHE_VERSION_KEY = 'products_cache_version';
const PRODUCTS_SNAPSHOT_KEY = 'products_recent_snapshot_v1';
const PRODUCTS_SNAPSHOT_MAX_ITEMS = 6000;

export const PRODUCT_LIST_SELECT_FIELDS = 'id,name,slug,image_url,price,old_price,affiliate_url,platform,category,coupon_code,source_network,seo_title,seo_description,quality_tier,created_at';

export function getCacheBinding(env) {
  return env?.PRODUCT_CACHE || env?.CACHE_KV || env?.KV || null;
}

export async function getJsonCache(env, key) {
  try {
    const kv = getCacheBinding(env);
    if (!kv || typeof kv.get !== 'function' || !key) return null;
    const raw = await kv.get(String(key));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (error) {
    console.warn('[cache-utils] getJsonCache failed:', error?.message || error);
    return null;
  }
}

export async function putJsonCache(env, key, value, expirationTtl = 60) {
  try {
    const kv = getCacheBinding(env);
    if (!kv || typeof kv.put !== 'function' || !key) return false;
    await kv.put(String(key), JSON.stringify(value), {
      expirationTtl: Math.max(1, Number(expirationTtl) || 60),
    });
    return true;
  } catch (error) {
    console.warn('[cache-utils] putJsonCache failed:', error?.message || error);
    return false;
  }
}

export async function deleteCacheKey(env, key) {
  try {
    const kv = getCacheBinding(env);
    if (!kv || typeof kv.delete !== 'function' || !key) return false;
    await kv.delete(String(key));
    return true;
  } catch (error) {
    console.warn('[cache-utils] deleteCacheKey failed:', error?.message || error);
    return false;
  }
}

function normalizeCachedProduct(product = {}) {
  const id = product?.id ? String(product.id).trim() : '';
  const slug = product?.slug ? String(product.slug).trim() : '';
  const affiliateUrl = product?.affiliate_url ? String(product.affiliate_url).trim() : '';

  if (!id || !slug || !affiliateUrl) return null;

  return {
    id,
    name: String(product.name || '').trim(),
    slug,
    image_url: String(product.image_url || '').trim(),
    price: Number(product.price || 0),
    old_price: Number(product.old_price || 0),
    affiliate_url: affiliateUrl,
    platform: String(product.platform || '').trim(),
    category: String(product.category || '').trim(),
    coupon_code: product.coupon_code ? String(product.coupon_code).trim() : null,
    source_network: product.source_network ? String(product.source_network).trim() : null,
    seo_title: product.seo_title ? String(product.seo_title).trim() : null,
    seo_description: product.seo_description ? String(product.seo_description).trim() : null,
    quality_tier: product.quality_tier ? String(product.quality_tier).trim() : 'fallback',
    created_at: product.created_at ? new Date(product.created_at).toISOString() : new Date(0).toISOString(),
  };
}

function dedupeProductsById(products = []) {
  const seen = new Set();
  const deduped = [];

  for (const item of products) {
    const normalized = normalizeCachedProduct(item);
    if (!normalized || seen.has(normalized.id)) continue;
    seen.add(normalized.id);
    deduped.push(normalized);
  }

  return deduped;
}

function sortProductsByCreatedAt(products = []) {
  return [...products].sort((left, right) => {
    const leftTs = Date.parse(left?.created_at || '') || 0;
    const rightTs = Date.parse(right?.created_at || '') || 0;
    return rightTs - leftTs;
  });
}

function serializeSnapshot(products = []) {
  return JSON.stringify({
    updated_at: new Date().toISOString(),
    items: sortProductsByCreatedAt(dedupeProductsById(products)).slice(0, PRODUCTS_SNAPSHOT_MAX_ITEMS),
  });
}

function parseSnapshot(raw) {
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed) ? parsed : parsed?.items;
    if (!Array.isArray(items)) return [];
    return sortProductsByCreatedAt(dedupeProductsById(items)).slice(0, PRODUCTS_SNAPSHOT_MAX_ITEMS);
  } catch (error) {
    console.warn('[cache-utils] parseSnapshot failed:', error?.message || error);
    return [];
  }
}

export function listPlatformsFromProducts(products = []) {
  return Array.from(
    new Set(
      (products || [])
        .map((product) => String(product?.platform || '').trim())
        .filter(Boolean),
    ),
  );
}

export async function bumpProductsCacheVersion(env) {
  try {
    const kv = getCacheBinding(env);
    if (!kv || typeof kv.put !== 'function') return null;

    const nextVersion = Date.now().toString();
    await kv.put(CACHE_VERSION_KEY, nextVersion);
    return nextVersion;
  } catch (error) {
    console.warn('[cache-utils] bumpProductsCacheVersion failed:', error?.message || error);
    return null;
  }
}

export async function getProductsCacheVersion(env) {
  try {
    const kv = getCacheBinding(env);
    if (!kv || typeof kv.get !== 'function') return '1';
    const current = await kv.get(CACHE_VERSION_KEY);
    return String(current || '1');
  } catch (error) {
    console.warn('[cache-utils] getProductsCacheVersion failed:', error?.message || error);
    return '1';
  }
}

export async function getProductsSnapshot(env) {
  try {
    const kv = getCacheBinding(env);
    if (!kv || typeof kv.get !== 'function') return [];
    const raw = await kv.get(PRODUCTS_SNAPSHOT_KEY);
    return parseSnapshot(raw);
  } catch (error) {
    console.warn('[cache-utils] getProductsSnapshot failed:', error?.message || error);
    return [];
  }
}

export async function writeProductsSnapshot(env, products) {
  try {
    const kv = getCacheBinding(env);
    if (!kv || typeof kv.put !== 'function') return 0;

    const normalized = sortProductsByCreatedAt(dedupeProductsById(products)).slice(0, PRODUCTS_SNAPSHOT_MAX_ITEMS);
    await kv.put(PRODUCTS_SNAPSHOT_KEY, serializeSnapshot(normalized));
    return normalized.length;
  } catch (error) {
    console.warn('[cache-utils] writeProductsSnapshot failed:', error?.message || error);
    return 0;
  }
}

export async function prependProductsSnapshot(env, products) {
  try {
    const normalizedIncoming = sortProductsByCreatedAt(dedupeProductsById(products)).slice(0, PRODUCTS_SNAPSHOT_MAX_ITEMS);
    if (!normalizedIncoming.length) return 0;

    const current = await getProductsSnapshot(env);
    const merged = sortProductsByCreatedAt(
      dedupeProductsById([...normalizedIncoming, ...current]),
    ).slice(0, PRODUCTS_SNAPSHOT_MAX_ITEMS);

    return await writeProductsSnapshot(env, merged);
  } catch (error) {
    console.warn('[cache-utils] prependProductsSnapshot failed:', error?.message || error);
    return 0;
  }
}
