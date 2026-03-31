const CACHE_VERSION_KEY = 'products_cache_version';

/**
 * Bump de versão de cache para listas de produtos.
 * Funciona quando houver binding KV (CACHE_KV/KV) e não quebra em ambientes sem KV.
 */
export async function bumpProductsCacheVersion(env) {
  try {
    const kv = env?.CACHE_KV || env?.KV || null;
    if (!kv || typeof kv.put !== 'function') return null;

    const nextVersion = Date.now().toString();
    await kv.put(CACHE_VERSION_KEY, nextVersion);
    return nextVersion;
  } catch (error) {
    console.warn('[cache-utils] bumpProductsCacheVersion failed:', error?.message || error);
    return null;
  }
}

