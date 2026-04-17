
import { getJsonCache, putJsonCache } from './cache-utils.js';

const GLOBAL_SETTINGS_CACHE_KEY = 'global_settings_v1';
const GLOBAL_SETTINGS_CACHE_TTL = 90;

export async function getGlobalSettingsCached(env, options = {}) {
  const ttl = Math.max(10, Number(options.ttl) || GLOBAL_SETTINGS_CACHE_TTL);
  const db = env.DB;

  if (!options.forceRefresh) {
    const cached = await getJsonCache(env, GLOBAL_SETTINGS_CACHE_KEY);
    if (cached && typeof cached === 'object') return cached;
  }

  if (!db) return {};

  const data = await db.prepare("SELECT * FROM settings WHERE id = ?").bind('global').first();
  const settings = data || {};

  await putJsonCache(env, GLOBAL_SETTINGS_CACHE_KEY, settings, ttl);
  return settings;
}
