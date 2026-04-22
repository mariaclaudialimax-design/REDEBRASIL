import { getProductsCacheVersion, getProductsSnapshot, writeProductsSnapshot } from './cache-utils.js';

const HOME_PRODUCT_FIELDS = 'id,slug,name,price,old_price,image_url,platform,category,coupon_code,created_at';

const FAMOUS_BRANDS = ['Samsung', 'Apple', 'iPhone', 'iPad', 'MacBook', 'LG', 'Motorola', 'Acer', 'Dell', 'HP', 'Lenovo', 'Philips', 'Sony', 'Nike', 'Adidas', 'JBL', 'Xiaomi', 'Bose', 'Nintendo', 'PlayStation', 'Xbox', 'Electrolux', 'Brastemp', 'Consul', 'Whirlpool', 'Pioneer', 'Canon', 'Nikon'];

function isFamousBrand(name = '') {
    const lowerName = name.toLowerCase();
    return FAMOUS_BRANDS.some(brand => lowerName.includes(brand.toLowerCase()));
}

function compactProduct(item = {}) {
    return {
        id: item.id,
        slug: item.slug || null,
        name: item.name || '',
        price: Number(item.price || 0),
        old_price: Number(item.old_price || 0),
        image_url: item.image_url || '',
        platform: item.platform || '',
        category: item.category || null,
        coupon_code: item.coupon_code || null,
        quality_tier: item.quality_tier || 'fallback',
    };
}

function chunk(items = [], size = 80) {
    const output = [];
    for (let index = 0; index < items.length; index += size) {
        output.push(items.slice(index, index + size));
    }
    return output;
}

async function reconcileSnapshotWithD1(env, snapshot = [], maxCheck = 600) {
    const db = env?.DB;
    if (!db || !Array.isArray(snapshot) || !snapshot.length) {
        return { items: snapshot || [], changed: false };
    }

    const idsToCheck = Array.from(
        new Set(
            snapshot
                .slice(0, Math.max(1, maxCheck))
                .map((item) => String(item?.id || '').trim())
                .filter(Boolean),
        ),
    );
    if (!idsToCheck.length) return { items: snapshot, changed: false };

    const existingMap = new Map();
    for (const idsChunk of chunk(idsToCheck, 80)) {
        const placeholders = idsChunk.map(() => '?').join(',');
        const { results } = await db.prepare(
            `SELECT id, slug, quality_tier
             FROM products
             WHERE id IN (${placeholders})
               AND is_public = 1
               AND is_archived = 0`
        ).bind(...idsChunk).all();

        for (const row of (results || [])) {
            const rowId = String(row?.id || '').trim();
            if (!rowId) continue;
            existingMap.set(rowId, { 
                id: rowId, 
                slug: String(row?.slug || '').trim(),
                quality_tier: String(row?.quality_tier || 'fallback').trim()
            });
        }
    }

    let changed = false;
    const checkedSet = new Set(idsToCheck);
    const healed = [];

    for (const item of snapshot) {
        const id = String(item?.id || '').trim();
        if (!id) {
            changed = true;
            continue;
        }

        // Only enforce existence for the checked slice to keep query costs bounded.
        if (checkedSet.has(id)) {
            const dbRow = existingMap.get(id);
            if (!dbRow) {
                changed = true;
                continue;
            }

            const currentSlug = String(item?.slug || '').trim();
            const currentTier = String(item?.quality_tier || 'fallback').trim();
            
            if ((dbRow.slug && currentSlug !== dbRow.slug) || (dbRow.quality_tier && currentTier !== dbRow.quality_tier)) {
                healed.push({ ...item, slug: dbRow.slug, quality_tier: dbRow.quality_tier });
                changed = true;
                continue;
            }
        }

        healed.push(item);
    }

    return { items: healed, changed };
}

async function getProductsScoreMap(env) {
    const db = env.DB;
    if (!db) return new Map();

    try {
        const { results } = await db.prepare(`
            SELECT product_id, score, conversions, revenue
            FROM products_stats
            ORDER BY score DESC
            LIMIT 400
        `).all();
        return new Map((results || []).map((row) => [row.product_id, row]));
    } catch {
        return new Map();
    }
}

function toFiniteNumber(value, fallback = 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
}

function toTimestamp(value) {
    const ts = Date.parse(String(value || ''));
    return Number.isFinite(ts) ? ts : 0;
}

function isOfferFriendlyPrice(item, maxPrice) {
    const price = toFiniteNumber(item?.price, 0);
    return price > 0 && price <= maxPrice;
}

async function buildBalancedFeed(env, snapshot) {
    const buckets = new Map();
    const platformOrder = [];
    
    const scoreMap = await getProductsScoreMap(env);
    for (const item of snapshot) {
        const p = String(item.platform || 'Other').trim().toLowerCase();
        if (!buckets.has(p)) {
            buckets.set(p, []);
            platformOrder.push(p);
        }
        buckets.get(p).push(item);
    }

    const homeMaxPrice = Math.max(50, toFiniteNumber(env?.HOME_MAX_PRICE, 3999));

    for (const key of platformOrder) {
        const bucket = buckets.get(key) || [];
        bucket.sort((a, b) => {
            const tierScores = { premium: 2000, ok: 100, fallback: 0 };
            const brandBoost = isFamousBrand(a.name) ? 1000 : 0;
            const brandBoostB = isFamousBrand(b.name) ? 1000 : 0;
            const genericPenalty = /suporte|capa|pelicula|cabo|carregador|fone de ouvido/i.test(a.name) ? -1500 : 0;
            const genericPenaltyB = /suporte|capa|pelicula|cabo|carregador|fone de ouvido/i.test(b.name) ? -1500 : 0;
            const titleBonus = a.name.length < 60 ? 500 : (a.name.length < 90 ? 200 : 0);
            const titleBonusB = b.name.length < 60 ? 500 : (b.name.length < 90 ? 200 : 0);

            const scoreA = (tierScores[a.quality_tier] || 0) + brandBoost + genericPenalty + titleBonus;
            const scoreB = (tierScores[b.quality_tier] || 0) + brandBoostB + genericPenaltyB + titleBonusB;

            if (scoreA !== scoreB) return scoreB - scoreA;
            const dbScoreA = Number(scoreMap.get(a.id)?.score || 0);
            const dbScoreB = Number(scoreMap.get(b.id)?.score || 0);
            if (dbScoreA !== dbScoreB) return dbScoreB - dbScoreA;
            const offerA = isOfferFriendlyPrice(a, homeMaxPrice) ? 1 : 0;
            const offerB = isOfferFriendlyPrice(b, homeMaxPrice) ? 1 : 0;
            if (offerA !== offerB) return offerB - offerA;
            const createdA = toTimestamp(a?.created_at);
            const createdB = toTimestamp(b?.created_at);
            if (createdA !== createdB) return createdB - createdA;
            return toFiniteNumber(a?.price, Number.MAX_SAFE_INTEGER) - toFiniteNumber(b?.price, Number.MAX_SAFE_INTEGER);
        });
        buckets.set(key, bucket);
    }

    let balanced = [];
    const maxItems = 120;
    while (balanced.length < maxItems && platformOrder.some(p => buckets.get(p).length > 0)) {
        for (const p of platformOrder) {
            const bucket = buckets.get(p);
            if (bucket.length > 0) {
                balanced.push(bucket.shift());
                if (balanced.length >= maxItems) break;
            }
        }
    }

    if (balanced.length > 1) {
        const slot = Math.floor(Date.now() / (15 * 60 * 1000));
        const offset = slot % balanced.length;
        balanced = balanced.slice(offset).concat(balanced.slice(0, offset));
    }
    return balanced.map(compactProduct);
}

export async function getPersonalizedFeed(env, visitorId) {
    const kv = env.CACHE_KV;
    const cacheVersion = await getProductsCacheVersion(env);
    const cacheKey = `feed:v13:balanced:snapshot:${cacheVersion}`;
    
    let balanced = null;
    if (kv) {
        const cached = await kv.get(cacheKey);
        if (cached) {
            try {
                balanced = JSON.parse(cached);
            } catch (e) {
                balanced = null;
            }
        }
    }

    if (!balanced) {
        // FAST PATH: Use pre-built snapshot from KV
        const snapshot = await getProductsSnapshot(env);
        
        if (!snapshot || snapshot.length === 0) {
            // Ultimate fallback if snapshot is empty: minimal D1 query
            const { results } = await env.DB.prepare(`
                SELECT ${HOME_PRODUCT_FIELDS} FROM products 
                WHERE is_public = 1 AND is_archived = 0 
                ORDER BY created_at DESC LIMIT 60
            `).all();
            balanced = (results || []).map(compactProduct);
        } else {
            // DEFER RECONCILIATION: Return snapshot immediately and update it in background
            // This is the CRITICAL fix for the "slow first load"
            balanced = snapshot.slice(0, 300).map(compactProduct);
            
            // BACKGROUND TASK: Refresh the feed and cache it properly
            if (typeof env.waitUntil === 'function') {
                env.waitUntil((async () => {
                    try {
                        const { items: healedSnapshot, changed: snapshotChanged } = await reconcileSnapshotWithD1(env, snapshot, 500);
                        const safeSnapshot = Array.isArray(healedSnapshot) ? healedSnapshot : snapshot;
                        
                        if (snapshotChanged && kv && safeSnapshot.length > 0) {
                            await writeProductsSnapshot(env, safeSnapshot).catch(() => 0);
                        }

                        // Re-calculate balanced feed and update KV
                        const freshBalanced = await buildBalancedFeed(env, safeSnapshot);
                        if (kv && freshBalanced.length > 0) {
                            await kv.put(cacheKey, JSON.stringify(freshBalanced), { expirationTtl: 600 });
                        }
                        } catch (err) {
                            console.error('[home-engine] background refresh failed:', err);
                        }
                    })());
                }
            }
            
            balanced = (balanced || []).map(compactProduct);
            
            // Short cache for the balanced version (5 min)
            if (kv && balanced.length > 0) {
                await kv.put(cacheKey, JSON.stringify(balanced), { expirationTtl: 300 });
            }
        }

    // LIGHTWEIGHT PERSONALIZATION (Category matching only, no D1)
    if (visitorId && balanced && balanced.length > 0) {
        const userPrefsKey = `user:prefs:${visitorId}`;
        let preferred = null;

        if (kv) {
            const cachedPrefs = await kv.get(userPrefsKey);
            if (cachedPrefs) {
                try {
                    preferred = new Set(JSON.parse(cachedPrefs));
                    const total = balanced.length;
                    return balanced
                      .map((item, index) => ({
                        ...item,
                        // Simple boost for preferred categories, preserving original order without O(n^2) indexOf.
                        personalRank: (preferred.has(item.category) ? 1000 : 0) + (total - index),
                      }))
                      .sort((a, b) => (b.personalRank || 0) - (a.personalRank || 0));
                } catch (e) {}
            }
        }
    }

    return (balanced || []).slice(0, 120).map(compactProduct);
}

export async function getTrendingProducts(env, minutes = 60) {
    const db = env.DB;
    const kv = env.CACHE_KV;
    const cacheKey = `trending:${minutes}`;

    if (kv) {
        const cached = await kv.get(cacheKey);
        if (cached) return JSON.parse(cached);
    }

    const since = new Date(Date.now() - minutes * 60000).toISOString();
    
    let { results } = await db.prepare(`
        SELECT p.${HOME_PRODUCT_FIELDS.replace(/,/g, ', p.')}, COUNT(e.id) as trend_clicks
        FROM events e
        JOIN products p ON e.product_id = p.id
        WHERE e.event_type = 'view_product' AND e.created_at > ?
        GROUP BY e.product_id
        ORDER BY trend_clicks DESC
        LIMIT 10
    `).bind(since).all();

    if (results.length < 4) {
        const { results: backfill } = await db.prepare(`
            SELECT ${HOME_PRODUCT_FIELDS} FROM products 
            WHERE is_public = 1 AND is_archived = 0 
            ORDER BY created_at DESC 
            LIMIT 10
        `).all();
        results = backfill;
    }
    
    const compact = (results || []).map(compactProduct);
    if (kv) await kv.put(cacheKey, JSON.stringify(compact), { expirationTtl: 300 }); // 5 min cache
    return compact;
}

export async function getProvenSellers(env) {
    const db = env.DB;
    const kv = env.CACHE_KV;
    const cacheKey = 'proven_sellers:v1';

    if (kv) {
        const cached = await kv.get(cacheKey);
        if (cached) return JSON.parse(cached);
    }

    // Prefer pre-aggregated stats table to avoid full scans on events.
    let { results } = await db.prepare(`
        SELECT
          p.${HOME_PRODUCT_FIELDS.replace(/,/g, ', p.')},
          COALESCE(ps.ctr, 0) as ctr
        FROM products_stats ps
        JOIN products p ON p.id = ps.product_id
        WHERE COALESCE(ps.views, 0) > 5
          AND p.is_public = 1
          AND p.is_archived = 0
        ORDER BY ps.ctr DESC, ps.clicks DESC, ps.score DESC
        LIMIT 10
    `).all().catch(() => ({ results: [] }));

    if (results.length < 4) {
        const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const { results: backfill } = await db.prepare(`
            SELECT p.${HOME_PRODUCT_FIELDS.replace(/,/g, ', p.')},
                   CAST(SUM(CASE WHEN e.event_type = 'outbound_click' THEN 1 ELSE 0 END) AS FLOAT) /
                   NULLIF(SUM(CASE WHEN e.event_type = 'view_product' THEN 1 ELSE 0 END), 0) AS ctr
            FROM products p
            LEFT JOIN events e ON e.product_id = p.id
              AND e.created_at > ?
              AND e.event_type IN ('view_product', 'outbound_click')
            WHERE p.is_public = 1 AND p.is_archived = 0
            GROUP BY p.id
            HAVING SUM(CASE WHEN e.event_type = 'view_product' THEN 1 ELSE 0 END) > 5
            ORDER BY ctr DESC, p.created_at DESC
            LIMIT 10
        `).bind(since).all();
        results = backfill;
    }

    const compact = (results || []).map(compactProduct);
    if (kv) await kv.put(cacheKey, JSON.stringify(compact), { expirationTtl: 1800 }); // 30 min cache
    return compact;
}
