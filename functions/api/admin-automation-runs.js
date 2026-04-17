import { requireAdmin, json } from './_email-audience.js';

const BOT_IDS = ['shopee_bot', 'amazon_bot', 'magalu_bot', 'awin_bot'];
const BRAZIL_TZ = 'America/Sao_Paulo';
const BRAZIL_OFFSET = '-03:00';

function getSaoPauloStartOfDayIso(now = new Date()) {
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: BRAZIL_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return new Date(`${ymd}T00:00:00${BRAZIL_OFFSET}`).toISOString();
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ success: false, error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const nowIso = new Date().toISOString();
    const since24h = getSaoPauloStartOfDayIso();

    const placeholders = BOT_IDS.map(() => '?').join(',');
    const [botsRes, products24Res, productsByHourRes, queue24Res] = await Promise.all([
      db.prepare(`
        SELECT id, is_active, interval_min, last_run, current_page, post_whatsapp, post_telegram, updated_at
        FROM automation_settings
        WHERE id IN (${placeholders})
        ORDER BY id ASC
      `).bind(...BOT_IDS).all(),
      db.prepare(`
        SELECT
          CASE
            WHEN LOWER(COALESCE(platform, '')) LIKE 'shopee%' THEN 'shopee'
            WHEN LOWER(COALESCE(platform, '')) LIKE 'amazon%' THEN 'amazon'
            WHEN LOWER(COALESCE(platform, '')) LIKE 'magalu%' THEN 'magalu'
            WHEN LOWER(COALESCE(platform, '')) LIKE 'awin-%' OR LOWER(COALESCE(platform, '')) IN ('kabum','cea','c&a','aliexpress') THEN 'awin'
            ELSE 'other'
          END AS bot,
          COUNT(*) AS qty
        FROM products
        WHERE created_at >= ?
        GROUP BY bot
        ORDER BY qty DESC
      `).bind(since24h).all(),
      db.prepare(`
        SELECT
          STRFTIME('%Y-%m-%d %H:00:00', created_at) AS hour_slot,
          CASE
            WHEN LOWER(COALESCE(platform, '')) LIKE 'shopee%' THEN 'shopee'
            WHEN LOWER(COALESCE(platform, '')) LIKE 'amazon%' THEN 'amazon'
            WHEN LOWER(COALESCE(platform, '')) LIKE 'magalu%' THEN 'magalu'
            WHEN LOWER(COALESCE(platform, '')) LIKE 'awin-%' OR LOWER(COALESCE(platform, '')) IN ('kabum','cea','c&a','aliexpress') THEN 'awin'
            ELSE 'other'
          END AS bot,
          COUNT(*) AS qty
        FROM products
        WHERE created_at >= ?
        GROUP BY hour_slot, bot
        ORDER BY hour_slot DESC, qty DESC
        LIMIT 120
      `).bind(since24h).all(),
      db.prepare(`
        SELECT channel, status, COUNT(*) AS qty
        FROM whatsapp_dispatch_queue
        WHERE created_at >= ?
        GROUP BY channel, status
        ORDER BY channel ASC, status ASC
      `).bind(since24h).all(),
    ]);

    return json({
      success: true,
      generated_at: nowIso,
      window_start: since24h,
      timezone: BRAZIL_TZ,
      bots: botsRes.results || [],
      products_24h: products24Res.results || [],
      products_by_hour: productsByHourRes.results || [],
      queue_24h: queue24Res.results || [],
    });
  } catch (error) {
    return json({ success: false, error: error.message }, 500);
  }
}
