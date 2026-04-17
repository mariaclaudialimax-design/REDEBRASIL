import { requireAdmin, json } from './_email-audience.js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    
    // We hardcode awinPlatforms here or allow generic if we want
    const awinPlatforms = "('C&A', 'Sam''s Club')";
    
    const [latestCouponsRes, latestProductsRes, coupons24hRes, products24hRes] = await Promise.all([
       db.prepare(`SELECT created_at FROM coupons WHERE platform IN ${awinPlatforms} ORDER BY created_at DESC LIMIT 1`).first(),
       db.prepare(`SELECT created_at FROM products WHERE platform IN ${awinPlatforms} ORDER BY created_at DESC LIMIT 1`).first(),
       db.prepare(`SELECT COUNT(id) as count FROM coupons WHERE platform IN ${awinPlatforms} AND created_at >= ?`).bind(dayAgo).first(),
       db.prepare(`SELECT COUNT(id) as count FROM products WHERE platform IN ${awinPlatforms} AND created_at >= ?`).bind(dayAgo).first()
    ]);
    
    return json({ 
      success: true, 
      data: {
        latestCouponAt: latestCouponsRes ? latestCouponsRes.created_at : null,
        latestProductAt: latestProductsRes ? latestProductsRes.created_at : null,
        couponCount24h: coupons24hRes ? coupons24hRes.count : 0,
        productCount24h: products24hRes ? products24hRes.count : 0
      } 
    });
  } catch (error) {
    return json({ success: false, error: String(error) }, 500);
  }
}
