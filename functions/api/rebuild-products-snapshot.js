import { createClient } from '@supabase/supabase-js';
import {
  PRODUCT_LIST_SELECT_FIELDS,
  writeProductsSnapshot,
} from './cache-utils.js';

const DEFAULT_CRON_SECRET = 'shopee-cron-2024';

function verifyInternalToken(request, env) {
  const internalToken = String(env.INTERNAL_CRON_TOKEN || '').trim();
  const cronSecret = String(env.CRON_SECRET || DEFAULT_CRON_SECRET).trim();
  const providedInternal = String(request.headers.get('x-internal-token') || '').trim();
  const providedCron = String(request.headers.get('x-cron-secret') || '').trim();

  if (!internalToken && !cronSecret) return true;

  return (
    (internalToken && providedInternal === internalToken) ||
    (cronSecret && (providedInternal === cronSecret || providedCron === cronSecret))
  );
}

function createSupabaseClient(env, timeoutMs = 15000) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      fetch: (resource, options = {}) =>
        fetch(resource, {
          ...options,
          signal: AbortSignal.timeout(timeoutMs),
        }),
    },
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!verifyInternalToken(request, env)) {
    return new Response(JSON.stringify({ error: 'Nao autorizado.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const url = new URL(request.url);
    const limit = Math.min(2000, Math.max(100, Number(url.searchParams.get('limit') || 1200)));
    const supabase = createSupabaseClient(env);

    const { data, error } = await supabase
      .from('products')
      .select(PRODUCT_LIST_SELECT_FIELDS)
      .order('created_at', { ascending: false })
      .range(0, limit - 1);

    if (error) throw error;

    const snapshotCount = await writeProductsSnapshot(env, data || []);

    return new Response(JSON.stringify({
      success: true,
      limit,
      fetched: Array.isArray(data) ? data.length : 0,
      snapshot_count: snapshotCount,
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message || 'Falha ao reconstruir snapshot.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
