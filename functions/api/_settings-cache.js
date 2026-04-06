import { createClient } from '@supabase/supabase-js';
import { getJsonCache, putJsonCache } from './cache-utils.js';

const GLOBAL_SETTINGS_CACHE_KEY = 'global_settings_v1';
const GLOBAL_SETTINGS_CACHE_TTL = 90;

export async function getGlobalSettingsCached(env, options = {}) {
  const ttl = Math.max(10, Number(options.ttl) || GLOBAL_SETTINGS_CACHE_TTL);

  if (!options.forceRefresh) {
    const cached = await getJsonCache(env, GLOBAL_SETTINGS_CACHE_KEY);
    if (cached && typeof cached === 'object') {
      return cached;
    }
  }

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      fetch: (resource, fetchOptions = {}) =>
        fetch(resource, {
          ...fetchOptions,
          signal: AbortSignal.timeout(5000),
        }),
    },
  });
  const { data, error } = await supabase
    .from('settings')
    .select('*')
    .eq('id', 'global')
    .single();

  if (error) throw error;

  await putJsonCache(env, GLOBAL_SETTINGS_CACHE_KEY, data || {}, ttl);
  return data || {};
}
