import { getProductsCacheVersion } from './cache-utils.js';
import { getPersonalizedFeed, getTrendingProducts, getProvenSellers } from './home-engine.js';

export async function onRequestGet(context) {
    const { env, request } = context;
    const url = new URL(request.url);
    const visitorId = url.searchParams.get('visitor_id') || null;
    const liteMode = url.searchParams.get('lite') === '1';
    const kv = env.CACHE_KV;
    let allowFullResponseCache = true;

    if (visitorId && kv) {
        // Only bypass shared cache when this visitor has explicit preference profile.
        // This avoids slow first-load for most users while preserving personalization when it exists.
        const hasPrefs = await kv.get(`user:prefs:${visitorId}`);
        allowFullResponseCache = !hasPrefs;
    }

    const cacheVersion = await getProductsCacheVersion(env);

    // Shared response cache for fast home first paint.
    const cacheKey = `home:resp:shared:v8:${cacheVersion}`;
    
    if (kv && allowFullResponseCache) {
        const cached = await kv.get(cacheKey);
        if (cached) {
            return new Response(cached, {
                headers: { 
                    'Content-Type': 'application/json',
                    'Cache-Control': 'public, max-age=60, s-maxage=600, stale-while-revalidate=1800',
                    'X-Cache': 'KV-HIT'
                }
            });
        }
    }

    try {
        let response;
        if (liteMode) {
            const feed = await getPersonalizedFeed(env, allowFullResponseCache ? null : visitorId);
            response = {
                feed,
                timestamp: new Date().toISOString(),
                lite: true,
            };
        } else {
            const [feed, trending, topClicks, proven] = await Promise.all([
                getPersonalizedFeed(env, allowFullResponseCache ? null : visitorId),
                getTrendingProducts(env, 240), 
                getTrendingProducts(env, 30),
                getProvenSellers(env)
            ]);

            response = {
                feed: feed,
                trending: trending,
                top_clicks: topClicks,
                proven: proven,
                timestamp: new Date().toISOString()
            };
        }

        const json = JSON.stringify(response);

        if (kv && allowFullResponseCache) {
            // Cache anonymous home response for 30 minutes.
            await kv.put(cacheKey, json, { expirationTtl: 1800 });
        }

        return new Response(json, {
            headers: { 
                'Content-Type': 'application/json',
                'Cache-Control': 'public, max-age=60, s-maxage=600, stale-while-revalidate=1800',
                'X-Cache': allowFullResponseCache ? 'KV-MISS' : 'BYPASS-PERSONALIZED'
            }
        });

    } catch (e) {
        return new Response(JSON.stringify({ error: e.message }), { status: 500 });
    }
}
