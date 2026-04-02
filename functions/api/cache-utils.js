const CACHE_VERSION_KEY = 'products_cache_version';

export function getCacheBinding(env) {
  return env?.PRODUCT_CACHE || env?.CACHE_KV || env?.KV || null;
}

/**
 * Bump de versão de cache para listas de produtos.
 * Funciona quando houver binding KV (CACHE_KV/KV) e não quebra em ambientes sem KV.
 */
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
