import { createClient } from '@supabase/supabase-js';
import { getProductsSnapshot, PRODUCT_LIST_SELECT_FIELDS, writeProductsSnapshot } from './cache-utils.js';

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function platformAliases(input) {
  const value = normalizeText(input);
  const map = {
    amazon: ['amazon'],
    shopee: ['shopee'],
    'mercado livre': ['mercado livre', 'mercadolivre'],
    aliexpress: ['aliexpress', 'ali express'],
    magalu: ['magalu', 'magazineluiza', 'magazine luiza'],
    samsung: ['samsung'],
  };

  return map[value] || [value];
}

function normalizeCategoryValue(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-');
}

function canonicalProductKey(item) {
  const link = String(item?.product_link || item?.affiliate_url || '').trim();
  const asinMatch = link.match(/\/dp\/([A-Z0-9]{10})/i) || link.match(/\/gp\/product\/([A-Z0-9]{10})/i);
  if (asinMatch) return `amazon:${asinMatch[1].toUpperCase()}`;

  return `${String(item?.platform || '').toLowerCase()}:${String(item?.name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 120)}`;
}

function dedupeProducts(items) {
  const seen = new Set();
  const deduped = [];

  for (const item of items || []) {
    const key = canonicalProductKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  return deduped;
}

function matchesPlatform(item, platform) {
  if (!platform || platform === 'null') return true;
  const normalizedPlatform = normalizeText(item?.platform);
  if (!normalizedPlatform) return false;
  return platformAliases(platform).some((alias) => normalizedPlatform.includes(alias));
}

function matchesSearch(item, search) {
  if (!search) return true;
  const haystack = normalizeText([
    item?.name,
    item?.category,
    item?.platform,
  ].filter(Boolean).join(' '));
  return haystack.includes(normalizeText(search));
}

function applyFilters(items, { platform, category, search }) {
  return (items || []).filter((item) => {
    if (!matchesPlatform(item, platform)) return false;
    if (category && normalizeCategoryValue(item?.category) !== category) return false;
    if (!matchesSearch(item, search)) return false;
    return true;
  });
}

function buildPayload(items, { page, limit, source, fromCache }) {
  const offset = (page - 1) * limit;
  const paginatedData = items.slice(offset, offset + limit);

  return {
    data: paginatedData,
    total: items.length,
    has_more: items.length > offset + limit,
    from_cache: Boolean(fromCache),
    source,
  };
}

function jsonResponse(payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=30, s-maxage=120, stale-while-revalidate=600',
      ...extraHeaders,
    },
  });
}

function createSupabaseClient(env, timeoutMs = 8000) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_KEY, {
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

export async function onRequestGet(context) {
  const { env, request } = context;
  const url = new URL(request.url);

  const platform = url.searchParams.get('platform');
  const category = String(url.searchParams.get('category') || '').trim();
  const search = String(url.searchParams.get('search') || '').trim();
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '20', 10), 100);
  const page = Math.max(parseInt(url.searchParams.get('page') || '1', 10), 1);
  const offset = (page - 1) * limit;
  const paginationWindow = Math.max(offset + limit * 2, 80);

  const snapshot = await getProductsSnapshot(env);
  if (snapshot.length && !search) {
    const filteredSnapshot = applyFilters(dedupeProducts(snapshot), { platform, category, search: '' });
    return jsonResponse(buildPayload(filteredSnapshot, {
      page,
      limit,
      source: 'kv-snapshot',
      fromCache: true,
    }), {
      'X-Data-Source': 'kv-snapshot',
    });
  }

  const fallbackSnapshotPayload = snapshot.length
    ? buildPayload(applyFilters(dedupeProducts(snapshot), { platform, category, search }), {
      page,
      limit,
      source: 'kv-snapshot-fallback',
      fromCache: true,
    })
    : null;

  const supabase = createSupabaseClient(env);

  try {
    let query = supabase
      .from('products')
      .select(PRODUCT_LIST_SELECT_FIELDS)
      .order('created_at', { ascending: false })
      .range(0, paginationWindow - 1);

    if (platform && platform !== 'null') {
      const aliases = platformAliases(platform);
      const orConditions = aliases.map((alias) => `platform.ilike.%${alias}%`).join(',');
      query = query.or(orConditions);
    }

    if (search) {
      const searchPattern = `%${search}%`;
      query = query.or(
        `name.ilike.${searchPattern},category.ilike.${searchPattern},platform.ilike.${searchPattern}`,
      );
    }

    const { data, error } = await query;
    if (error) throw error;

    const dedupedData = dedupeProducts(data || []);
    if (!snapshot.length && !search && !platform && !category && dedupedData.length) {
      await writeProductsSnapshot(env, dedupedData);
    }

    const filteredPool = applyFilters(dedupedData, { platform: null, category, search: '' });
    return jsonResponse(buildPayload(filteredPool, {
      page,
      limit,
      source: 'supabase',
      fromCache: false,
    }), {
      'X-Data-Source': 'supabase',
    });
  } catch (error) {
    if (fallbackSnapshotPayload) {
      return jsonResponse({
        ...fallbackSnapshotPayload,
        degraded: true,
        fallback_reason: error?.message || 'supabase-unavailable',
      }, {
        'X-Data-Source': 'kv-snapshot-fallback',
      });
    }

    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
