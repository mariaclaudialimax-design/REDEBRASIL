import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from './_email-audience.js';
import { getProductsSnapshot, PRODUCT_LIST_SELECT_FIELDS } from './cache-utils.js';

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function matchesSearch(item, search) {
  if (!search) return true;
  const haystack = normalizeText([
    item?.name,
    item?.category,
    item?.platform,
    item?.source_network,
    item?.coupon_code,
  ].filter(Boolean).join(' '));
  return haystack.includes(normalizeText(search));
}

function createSupabaseClient(env, timeoutMs = 10000) {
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

async function getExactProductsCount(supabase, search) {
  let query = supabase
    .from('products')
    .select('id', { count: 'exact', head: true });

  if (search) {
    query = query.ilike('name', `%${search}%`);
  }

  const { count, error } = await query;
  if (error) throw error;
  return Number(count || 0);
}

export async function onRequestGet(context) {
  const { request, env } = context;

  try {
    await requireAdmin(request, env);

    const url = new URL(request.url);
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(60, Math.max(1, Number.parseInt(url.searchParams.get('limit') || '30', 10) || 30));
    const search = String(url.searchParams.get('search') || '').trim();
    const offset = (page - 1) * limit;
    const supabase = createSupabaseClient(env);
    const exactCountPromise = getExactProductsCount(supabase, search).catch(() => null);

    const snapshot = await getProductsSnapshot(env);
    if (snapshot.length && !search) {
      const filteredSnapshot = (snapshot || []).filter((item) => matchesSearch(item, search));
      const snapshotPage = filteredSnapshot.slice(offset, offset + limit);
      const snapshotHasMore = filteredSnapshot.length > offset + limit;
      const exactTotal = await exactCountPromise;
      return new Response(JSON.stringify({
        data: snapshotPage,
        total: exactTotal ?? filteredSnapshot.length,
        has_more: (exactTotal ?? filteredSnapshot.length) > offset + limit,
        source: 'kv-snapshot',
        degraded: exactTotal == null,
      }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'private, max-age=15, stale-while-revalidate=30',
        },
      });
    }

    let query = supabase
      .from('products')
      .select(PRODUCT_LIST_SELECT_FIELDS)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (search) {
      query = query.ilike('name', `%${search}%`);
    }

    const { data, error } = await query;
    if (error) throw error;
    const exactTotal = await exactCountPromise;

    return new Response(JSON.stringify({
      data: data || [],
      total: exactTotal ?? 0,
      has_more: Number(exactTotal || 0) > offset + limit,
      source: 'supabase',
      degraded: exactTotal == null,
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, max-age=10, stale-while-revalidate=20',
      },
    });
  } catch (error) {
    const snapshot = await getProductsSnapshot(env);
    const url = new URL(request.url);
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(60, Math.max(1, Number.parseInt(url.searchParams.get('limit') || '30', 10) || 30));
    const search = String(url.searchParams.get('search') || '').trim();
    const offset = (page - 1) * limit;

    if (snapshot.length) {
      const filteredSnapshot = (snapshot || []).filter((item) => matchesSearch(item, search));
      const snapshotPage = filteredSnapshot.slice(offset, offset + limit);
      return new Response(JSON.stringify({
        data: snapshotPage,
        total: filteredSnapshot.length,
        has_more: filteredSnapshot.length > offset + limit,
        source: 'kv-snapshot-fallback',
        degraded: true,
      }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'private, max-age=10, stale-while-revalidate=20',
        },
      });
    }

    return new Response(JSON.stringify({ error: error.message || 'Falha ao carregar produtos do admin.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
