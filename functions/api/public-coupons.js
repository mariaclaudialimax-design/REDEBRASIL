import {
  buildCouponSeoDescription,
  buildCouponSeoTitle,
  buildCouponSlug,
  couponTypeFromCode,
} from './_coupons.js';

const TABLE_COLUMNS_CACHE = new Map();

function getDiscountScore(value) {
  const raw = String(value || '').toLowerCase();
  const percent = raw.match(/(\d{1,3})\s?%/);
  if (percent) return Number(percent[1]);

  const money = raw.match(/r\$\s?(\d+[.,]?\d{0,2})/i);
  if (money) {
    return Number(String(money[1]).replace('.', '').replace(',', '.')) || 0;
  }
  return 0;
}

async function getTableColumns(db, table) {
  if (TABLE_COLUMNS_CACHE.has(table)) return TABLE_COLUMNS_CACHE.get(table);
  const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
  const columns = new Set((results || []).map((row) => row.name));
  TABLE_COLUMNS_CACHE.set(table, columns);
  return columns;
}

function normalizeLikeSearch(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, '%');
}

function mapCouponRow(row) {
  const resolvedAffiliateUrl =
    row?.affiliate_url ||
    row?.awin_tracking_url ||
    row?.awin_destination_url ||
    null;

  const mapped = {
    ...row,
    affiliate_url: resolvedAffiliateUrl,
    store: row?.store || row?.platform || null,
  };

  mapped.slug = buildCouponSlug(mapped);
  mapped.coupon_type = String(row?.coupon_type || couponTypeFromCode(mapped.code)).toLowerCase();
  mapped.seo_title = row?.seo_title || buildCouponSeoTitle(mapped);
  mapped.seo_description = row?.seo_description || buildCouponSeoDescription(mapped);
  mapped.coupon_url = `/cupons/${mapped.slug}`;
  mapped.is_active = row?.is_active === undefined || row?.is_active === null ? 1 : Number(row.is_active) ? 1 : 0;
  return mapped;
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return new Response('DB connection missing', { status: 500 });

  const url = new URL(request.url);
  const featuredOnly = url.searchParams.get('featured') === '1';
  const includeExpired = url.searchParams.get('include_expired') === '1';
  const includeOffers = url.searchParams.get('include_offers') === '1';
  const explicitType = String(url.searchParams.get('type') || '').trim().toLowerCase();
  const type = explicitType || (includeOffers ? 'all' : 'coupon');
  const query = String(url.searchParams.get('q') || '').trim();
  const id = String(url.searchParams.get('id') || '').trim();
  const slug = String(url.searchParams.get('slug') || '').trim();
  const store = String(url.searchParams.get('store') || url.searchParams.get('platform') || '').trim();
  const single = url.searchParams.get('single') === '1' || Boolean(id) || Boolean(slug);
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || (featuredOnly ? 3 : 100)), 1), 200);

  try {
    const columns = await getTableColumns(db, 'coupons');
    const availableFields = [
      'id',
      'slug',
      'title',
      'description',
      'store',
      'platform',
      'code',
      'discount_value',
      'affiliate_url',
      'awin_tracking_url',
      'awin_destination_url',
      'source_network',
      'coupon_type',
      'is_active',
      'seo_title',
      'seo_description',
      'created_at',
      'updated_at',
      'expiry_date',
    ].filter((field) => columns.has(field));

    if (!availableFields.includes('id')) {
      return new Response(JSON.stringify({ error: 'Tabela de cupons invalida (sem campo id).' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const linkCandidates = [];
    if (columns.has('affiliate_url')) {
      linkCandidates.push("TRIM(COALESCE(affiliate_url,'')) <> ''");
    }
    if (columns.has('awin_tracking_url')) {
      linkCandidates.push("TRIM(COALESCE(awin_tracking_url,'')) <> ''");
    }
    if (columns.has('awin_destination_url')) {
      linkCandidates.push("TRIM(COALESCE(awin_destination_url,'')) <> ''");
    }
    const where = linkCandidates.length ? [`(${linkCandidates.join(' OR ')})`] : [];
    const params = [];

    if (columns.has('is_active')) {
      where.push('COALESCE(is_active, 1) = 1');
    }

    if (!includeExpired && columns.has('expiry_date')) {
      where.push('(expiry_date IS NULL OR expiry_date = "" OR datetime(expiry_date) >= datetime("now", "-3 hours"))');
    }

    if (id) {
      where.push('id = ?');
      params.push(id);
    }

    if (store) {
      where.push('(LOWER(COALESCE(store, "")) = LOWER(?) OR LOWER(COALESCE(platform, "")) = LOWER(?))');
      params.push(store, store);
    }

    if (query) {
      const like = `%${normalizeLikeSearch(query)}%`;
      where.push('(LOWER(COALESCE(title,"")) LIKE LOWER(?) OR LOWER(COALESCE(description,"")) LIKE LOWER(?) OR LOWER(COALESCE(code,"")) LIKE LOWER(?) OR LOWER(COALESCE(store,"")) LIKE LOWER(?) OR LOWER(COALESCE(platform,"")) LIKE LOWER(?))');
      params.push(like, like, like, like, like);
    }

    if (columns.has('coupon_type') && type !== 'all') {
      where.push('LOWER(COALESCE(coupon_type, "coupon")) = ?');
      params.push(type);
    }

    const orderByColumn = columns.has('updated_at') ? 'updated_at' : 'created_at';
    const sql = `
      SELECT ${availableFields.join(', ')}
      FROM coupons
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY ${orderByColumn} DESC, created_at DESC
      LIMIT ?
    `;

    const needsSlugScan = Boolean(slug) && !columns.has('slug');
    const fetchLimit = single
      ? Math.max(limit, needsSlugScan ? 3000 : 200)
      : featuredOnly
        ? Math.max(limit, 80)
        : Math.max(limit, 120);
    const { results: data } = await db.prepare(sql).bind(...params, fetchLimit).all();
    let rows = Array.isArray(data) ? data.map(mapCouponRow) : [];

    if (!columns.has('coupon_type') && type !== 'all') {
      rows = rows.filter((row) => row.coupon_type === type);
    }

    if (slug) {
      const slugNormalized = String(slug).trim().toLowerCase();
      rows = rows.filter((row) => String(row.slug || '').toLowerCase() === slugNormalized);
    }

    if (featuredOnly) {
      rows = rows
        .sort((a, b) => {
          const byDiscount = getDiscountScore(b.discount_value) - getDiscountScore(a.discount_value);
          if (byDiscount !== 0) return byDiscount;
          return String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || ''));
        })
        .slice(0, limit);
    } else {
      rows = rows.slice(0, limit);
    }

    if (single) {
      return new Response(JSON.stringify({ coupon: rows[0] || null }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=120',
        },
      });
    }

    return new Response(JSON.stringify({ coupons: rows }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
