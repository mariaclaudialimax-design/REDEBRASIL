import { createClient } from '@supabase/supabase-js';
import { getCacheBinding, getProductsCacheVersion } from './cache-utils.js';

const AUTOMATION_FALLBACK_ROUTES = [
  { id: 'shopee_bot', path: '/api/shopee-auto-miner?dispatch=0' },
  { id: 'amazon_bot', path: '/api/amazon-auto-miner?dispatch=0' },
  { id: 'magalu_bot', path: '/api/magalu-auto-miner?dispatch=0' },
  { id: 'awin_bot', path: '/api/awin-auto-miner?dispatch=0' },
];
const AUTOMATION_SWEEP_INTERVAL_MS = 60 * 1000;
const AUTOMATION_OVERDUE_GRACE_MS = 90 * 1000;

let lastAutomationSweepAt = 0;
const automationKickState = new Map();

function platformPatterns(input) {
  const value = String(input || '').toLowerCase().trim();
  if (!value) return [];
  const map = {
    amazon: '%amazon%',
    shopee: '%shopee%',
    'mercado livre': '%mercado%',
    aliexpress: '%ali%',
    magalu: '%mag%',
    samsung: '%samsung%',
  };
  return map[value] || `%${value}%`;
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

async function maybeKickOverdueAutomations(context) {
  const now = Date.now();
  if (now - lastAutomationSweepAt < AUTOMATION_SWEEP_INTERVAL_MS) return;
  lastAutomationSweepAt = now;

  const { env, request } = context;
  if (!env?.SUPABASE_URL || !env?.SUPABASE_SERVICE_KEY || !env?.CRON_SECRET) return;

  const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const botIds = AUTOMATION_FALLBACK_ROUTES.map((entry) => entry.id);
  const { data, error } = await admin
    .from('automation_settings')
    .select('id,last_run,interval_min,is_active')
    .in('id', botIds);

  if (error || !Array.isArray(data)) return;

  const baseUrl = new URL(request.url).origin;
  const overdueRoutes = data
    .filter((bot) => {
      if (!bot?.is_active) return false;
      const intervalMs = Math.max(1, Number(bot.interval_min || 0)) * 60 * 1000;
      const lastRunMs = new Date(bot.last_run || 0).getTime();
      if (now - lastRunMs < intervalMs + AUTOMATION_OVERDUE_GRACE_MS) return false;

      const lastKickAt = automationKickState.get(bot.id) || 0;
      return now - lastKickAt >= intervalMs;
    })
    .map((bot) => {
      automationKickState.set(bot.id, now);
      return AUTOMATION_FALLBACK_ROUTES.find((entry) => entry.id === bot.id);
    })
    .filter(Boolean);

  if (!overdueRoutes.length) return;

  const triggerPromise = Promise.allSettled(
    overdueRoutes.map((route) =>
      fetch(`${baseUrl}${route.path}`, {
        method: 'POST',
        headers: { 'x-cron-secret': env.CRON_SECRET },
      }),
    ),
  );

  if (typeof context.waitUntil === 'function') {
    context.waitUntil(triggerPromise);
    return;
  }

  await triggerPromise;
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  await maybeKickOverdueAutomations(context).catch(() => {});
  
  const platform = url.searchParams.get('platform');
  const category = String(url.searchParams.get('category') || '').trim();
  const search = String(url.searchParams.get('search') || '').trim();
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '20'), 100);
  const page = Math.max(parseInt(url.searchParams.get('page') || '1'), 1);
  const offset = (page - 1) * limit;
  const paginationWindow = category ? Math.max(limit * 10, 40) : Math.max(offset + limit * 3, limit * 3);
  const selectFields = 'id,name,slug,image_url,price,old_price,affiliate_url,platform,category,coupon_code,created_at';
  const cacheVersion = await getProductsCacheVersion(env);
  const kv = getCacheBinding(env);
  const cacheKey = [
    'products',
    cacheVersion,
    platform || 'all',
    category || 'all',
    search || 'all',
    page,
    limit,
  ].join(':');

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_KEY);
  try {
    if (kv?.get) {
      const cached = await kv.get(cacheKey);
      if (cached) {
        return new Response(cached, {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=30, s-maxage=180, stale-while-revalidate=600',
            'X-Cache': 'HIT',
            'X-Cache-Version': cacheVersion,
          },
        });
      }
    }

    let query = supabase
      .from('products')
      .select(selectFields)
      .order('created_at', { ascending: false });

    query = query.range(0, paginationWindow - 1);

    if (platform && platform !== 'null') {
      const pattern = platformPatterns(platform);
      query = query.ilike('platform', pattern);
    }

    if (search) {
      const searchPattern = `%${search}%`;
      query = query.or(
        `name.ilike.${searchPattern},category.ilike.${searchPattern},platform.ilike.${searchPattern}`
      );
    }

    const { data, error } = await query;
    if (error) throw error;

    const dedupedData = dedupeProducts(data || []);
    const filteredPool = category
      ? dedupedData.filter((item) => normalizeCategoryValue(item.category) === category)
      : dedupedData;
    const paginatedData = filteredPool.slice(offset, offset + limit);
    const hasMore = filteredPool.length > offset + limit;

    const payload = JSON.stringify({
      data: paginatedData,
      total: filteredPool.length,
      has_more: hasMore,
      from_cache: false,
    });
    if (kv?.put) {
      await kv.put(cacheKey, payload, { expirationTtl: 300 });
    }

    return new Response(payload, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=30, s-maxage=180, stale-while-revalidate=600',
        'X-Cache': 'MISS',
        'X-Cache-Version': cacheVersion,
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
