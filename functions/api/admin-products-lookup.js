
import { requireAdmin, json } from './_email-audience.js';
import { queryAll } from './_db.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB connection missing' }, 500);

  try {
    await requireAdmin(request, env);
    const body = await request.json().catch(() => ({}));
    const ids = body.ids || [];

    if (!ids.length) {
      return json({ success: true, data: [] });
    }

    const placeholders = ids.map(() => '?').join(', ');
    const results = await queryAll(db, `
      SELECT id, name, platform, category
      FROM products
      WHERE id IN (${placeholders})
    `, ids);


    return json({ success: true, data: results || [] });

  } catch (error) {
    console.error('[Admin Products Lookup Error]', error);
    return json({ success: false, error: String(error?.message || error) }, 500);
  }
}
