
import { getProductsSnapshot, PRODUCT_LIST_SELECT_FIELDS } from './cache-utils.js';

function jsonResponse(payload, { source = 'd1', cacheProfile = 'default' } = {}) {
  const cacheHeaders = {
    default: 'public, max-age=30, s-maxage=120, stale-while-revalidate=600',
    kv: 'public, max-age=45, s-maxage=300, stale-while-revalidate=1200',
    specific: 'public, max-age=15, s-maxage=60, stale-while-revalidate=120',
  };

  return new Response(JSON.stringify(payload), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': cacheHeaders[cacheProfile] || cacheHeaders.default,
      'X-Data-Source': source,
    },
  });
}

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
    magalu: ['magalu', 'magazineluiza', 'magazine luiza'],
    samsung: ['samsung'],
    kabum: ['kabum', 'ka bum'],
    'c&a': ['c&a', 'c e a', 'cea'],
    "sam's club": ["sam's club", 'sams club', 'samsclub'],
  };
  return map[value] || [value];
}

function platformExactValues(input) {
  const value = normalizeText(input);
  const map = {
    amazon: ['Amazon'],
    shopee: ['Shopee'],
    'mercado livre': ['Mercado Livre', 'Mercadolivre'],
    magalu: ['Magalu', 'Magazine Luiza', 'Magazineluiza'],
    samsung: ['Samsung'],
    kabum: ['Kabum', 'KaBuM', 'Ka bum'],
    'c&a': ['C&A', 'CEA', 'C e A'],
    "sam's club": ["Sam's Club", 'Sams Club', 'Samsclub'],
  };
  return map[value] || [];
}

function isAliExpressPlatform(value) {
  const normalized = normalizeText(value);
  return normalized.includes('aliexpress') || normalized.includes('ali express');
}

function looksPortugueseTitle(value) {
  const raw = String(value || '').trim();
  if (!raw) return false;
  if (/[áàâãéêíóôõúç]/i.test(raw)) return true;
  const normalized = normalizeText(raw);
  const ptTokens = [
    ' de ', ' para ', ' com ', ' sem ', ' em ', ' feminino ', ' masculina ', ' masculino ',
    ' infantil ', ' promocao ', ' oferta ', ' desconto ', ' tamanho ', ' cor ', ' original ',
    ' cozinha ', ' casa ', ' criança ', ' crianca ', ' menino ', ' menina ', ' mulher ', ' homem ',
    ' vestido ', ' camiseta ', ' tenis ', ' sapato ', ' banho ', ' kit ', ' pronto entrega ',
  ];
  const wrapped = ` ${normalized} `;
  const ptHits = ptTokens.reduce((acc, token) => acc + (wrapped.includes(token) ? 1 : 0), 0);
  return ptHits >= 2;
}

function hasStrongForeignMarkers(value) {
  const normalized = normalizeText(value);
  const wrapped = ` ${normalized} `;
  const foreignMarkers = [
    // English
    ' women ', ' woman ', ' men ', ' dress ', ' dresses ', ' wedding ', ' party ', ' club ',
    ' fashion ', ' trendy ', ' summer ', ' beach ', ' mini ', ' shirt ', ' high quality ',
    ' sleeve ', ' sleeveless ', ' customized ', ' casual ', ' streetwear ', ' for ',
    // French
    ' pour ', ' enfants ', ' filles ', ' garcons ', ' ete ', ' mode ', ' chemise ',
    // Spanish (common in mixed feeds)
    ' para mujer ', ' para hombre ', ' ninos ', ' ninas ', ' verano ',
  ];
  let hits = 0;
  for (const marker of foreignMarkers) {
    if (wrapped.includes(marker)) hits += 1;
    if (hits >= 2) return true;
  }
  return false;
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

function dedupeByCanonicalKey(items = []) {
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

function encodeCursorFromRow(row) {
  if (!row?.created_at || !row?.id) return null;
  return `${String(row.created_at)}|${String(row.id)}`;
}

function decodeCursor(value) {
  const raw = String(value || '').trim();
  if (!raw || !raw.includes('|')) return null;
  const [createdAt, id] = raw.split('|');
  if (!createdAt || !id) return null;
  return { createdAt, id };
}

function applyFilters(items, { platform, category, search, slug, id, neq_id }) {
  const platformAliasSet = new Set(platformAliases(platform));
  const aliexpressSelected = platformAliasSet.has('aliexpress') || platformAliasSet.has('ali express');

  return (items || []).filter((item) => {
    if (isAliExpressPlatform(item?.platform)) return false;
    if (id && item.id !== id) return false;
    if (neq_id && item.id === neq_id) return false;
    if (slug && item.slug !== slug) return false;
    if (platform && platform !== 'null') {
        const normalizedItemPlatform = normalizeText(item?.platform);
        if (![...platformAliasSet].some((alias) => normalizedItemPlatform.includes(alias))) return false;
    }
    if (aliexpressSelected) {
      if (!looksPortugueseTitle(item?.name)) return false;
      if (hasStrongForeignMarkers(item?.name)) return false;
    }
    if (category) {
        const itemCat = normalizeCategoryValue(item?.category);
        const searchCat = normalizeCategoryValue(category);
        if (itemCat !== searchCat && !itemCat.includes(searchCat)) return false;
    }
    if (search) {
        const haystack = normalizeText([item?.name, item?.category, item?.platform].filter(Boolean).join(' '));
        if (!haystack.includes(normalizeText(search))) return false;
    }
    return true;
  });
}

function buildPayload(items, {
  page,
  limit,
  source,
  fromCache,
  single,
  hasMoreOverride = null,
  totalOverride = null,
  alreadyPaginated = false,
  nextCursorOverride = null,
}) {
  if (single) return items[0] || null;

  const offset = (page - 1) * limit;
  const paginatedData = alreadyPaginated ? items : items.slice(offset, offset + limit);
  const hasMore = typeof hasMoreOverride === 'boolean'
    ? hasMoreOverride
    : items.length > offset + limit;

  return {
    data: paginatedData,
    total: totalOverride === null ? items.length : Number(totalOverride),
    has_more: hasMore,
    next_cursor: nextCursorOverride || null,
    from_cache: Boolean(fromCache),
    source,
  };
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const url = new URL(request.url);

  const id = url.searchParams.get('id');
  const neq_id = url.searchParams.get('neq_id'); // Custom param for .neq('id', val)
  const slug = url.searchParams.get('slug');
  const platform = url.searchParams.get('platform');
  const category = String(url.searchParams.get('category') || '').trim();
  const search = String(url.searchParams.get('search') || '').trim();
  const isSingle = url.searchParams.get('single') === 'true';
  const selectedAliasSet = new Set(platformAliases(platform));
  const aliexpressSelected = selectedAliasSet.has('aliexpress') || selectedAliasSet.has('ali express');
  
  const limit = Math.min(parseInt(url.searchParams.get('limit') || (isSingle ? '1' : '20'), 10), 100);
  const page = Math.max(parseInt(url.searchParams.get('page') || '1', 10), 1);
  const offset = (page - 1) * limit;
  const cursor = decodeCursor(url.searchParams.get('cursor'));

  // 1. Snapshot Cache (KV) - Only for general feed without specific identifiers
  const snapshot = await getProductsSnapshot(env);
  const isSpecificLookup = Boolean(id || slug || search);

  if (snapshot.length && !isSpecificLookup && !isSingle) {
    const filtered = dedupeByCanonicalKey(applyFilters(snapshot, { platform, category, search, slug, id, neq_id }));
    if (filtered.length) {
        let sliceStart = offset;
        if (cursor) {
          const cursorIndex = filtered.findIndex(
            (item) => String(item?.created_at || '') === cursor.createdAt && String(item?.id || '') === cursor.id,
          );
          sliceStart = cursorIndex >= 0 ? cursorIndex + 1 : 0;
        }
        const pageRows = filtered.slice(sliceStart, sliceStart + limit + 1);
        const hasMore = pageRows.length > limit;
        const dataRows = hasMore ? pageRows.slice(0, limit) : pageRows;
        const nextCursor = hasMore ? encodeCursorFromRow(dataRows[dataRows.length - 1]) : null;
        return jsonResponse(
          buildPayload(dataRows, {
            page,
            limit,
            source: 'kv',
            fromCache: true,
            single: isSingle,
            hasMoreOverride: hasMore,
            totalOverride: filtered.length,
            alreadyPaginated: true,
            nextCursorOverride: nextCursor,
          }),
          { source: 'kv', cacheProfile: 'kv' },
        );
    }
  }

  // 2. D1 Fallback
  const db = env.DB;
  if (!db) return new Response("DB Not Found", { status: 500 });

  try {
    const selectFields = PRODUCT_LIST_SELECT_FIELDS;
    let sql = `SELECT ${selectFields} FROM products`;
    let where = [];
    let params = [];

    where.push("is_public = 1");
    where.push("is_archived = 0");
    if (id) { where.push("id = ?"); params.push(id); }
    if (neq_id) { where.push("id != ?"); params.push(neq_id); }
    if (slug) { where.push("slug = ?"); params.push(slug); }
    where.push("(LOWER(COALESCE(platform, '')) NOT LIKE '%aliexpress%' AND LOWER(COALESCE(platform, '')) NOT LIKE '%ali express%')");
    if (platform && platform !== 'null') {
      const exactValues = platformExactValues(platform);
      const aliases = platformAliases(platform);
      if (!aliases.length) {
        return jsonResponse(buildPayload([], {
          page,
          limit,
          source: 'd1',
          fromCache: false,
          single: isSingle,
          hasMoreOverride: false,
          totalOverride: 0,
        }), {
          source: 'd1',
          cacheProfile: 'specific',
        });
      }
      if (exactValues.length) {
        where.push(`(${exactValues.map(() => "platform = ? COLLATE NOCASE").join(" OR ")})`);
        params.push(...exactValues);
      } else {
        where.push(`(${aliases.map(() => "platform LIKE ?").join(" OR ")})`);
        params.push(...aliases.map(a => `%${a}%`));
      }
    }
    if (category) {
      where.push("category = ? COLLATE NOCASE");
      params.push(category);
    }
    if (search) {
      where.push("(LOWER(name) LIKE LOWER(?) OR LOWER(category) LIKE LOWER(?) OR LOWER(platform) LIKE LOWER(?))");
      const p = `%${search}%`; params.push(p, p, p);
    }

    const queryLimit = isSingle ? 1 : Math.min(101, limit + 1);
    const queryOffset = isSingle || cursor ? 0 : offset;
    if (cursor && !isSingle) {
      where.push("(created_at < ? OR (created_at = ? AND id < ?))");
      params.push(cursor.createdAt, cursor.createdAt, cursor.id);
    }
    if (where.length) sql += ` WHERE ${where.join(" AND ")}`;
    sql += ` ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`;
    params.push(queryLimit, queryOffset);

    const { results: rows } = await db.prepare(sql).bind(...params).all();
    let data = Array.isArray(rows) ? rows : [];
    if (aliexpressSelected) {
      data = data.filter((row) => looksPortugueseTitle(row?.name) && !hasStrongForeignMarkers(row?.name));
    }
    data = dedupeByCanonicalKey(data);

    let paged = data;
    if (!isSingle) {
      paged = data.slice(0, limit);
    }
    const hasMore = !isSingle && data.length > limit;
    const nextCursor = hasMore ? encodeCursorFromRow(paged[paged.length - 1]) : null;
    const effectiveOffset = cursor ? 0 : offset;
    const estimatedTotal = isSingle ? paged.length : effectiveOffset + paged.length + (hasMore ? 1 : 0);
    
    return jsonResponse(buildPayload(paged, {
      page,
      limit,
      source: 'd1',
      fromCache: false,
      single: isSingle,
      hasMoreOverride: hasMore,
      totalOverride: estimatedTotal,
      alreadyPaginated: true,
      nextCursorOverride: nextCursor,
    }), {
        source: 'd1',
        cacheProfile: isSpecificLookup || isSingle ? 'specific' : 'default',
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
}
