
import { json, requireAdmin } from './_email-audience.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const { bannerData, id } = await request.json();

    const bannerId = id || crypto.randomUUID();
    const cols = Object.keys(bannerData).filter(k => bannerData[k] !== undefined);
    const vals = cols.map(k => bannerData[k]);

    if (id) {
        const setClause = cols.map(k => `${k} = ?`).join(', ');
        await db.prepare(`UPDATE banners SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(...vals, id).run();
    } else {
        const placeholders = cols.map(() => '?').join(', ');
        await db.prepare(`INSERT INTO banners (id, ${cols.join(', ')}) VALUES (?, ${placeholders})`).bind(bannerId, ...vals).run();
    }

    const saved = await db.prepare("SELECT * FROM banners WHERE id = ?").bind(bannerId).first();
    return json({ success: true, banner: saved });
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}
