
import { requireAdmin, json } from './_email-audience.js';
import { bumpProductsCacheVersion } from './cache-utils.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB connection missing' }, 500);

  try {
    await requireAdmin(request, env);
    const body = await request.json().catch(() => ({}));
    const ids = body.ids || (body.id ? [body.id] : []);

    if (!ids.length) {
      return json({ error: 'Nenhum ID fornecido.' }, 400);
    }

    const placeholders = ids.map(() => '?').join(', ');
    await db.prepare(`DELETE FROM products WHERE id IN (${placeholders})`).bind(...ids).run();

    await bumpProductsCacheVersion(env);

    return json({ success: true, count: ids.length });

  } catch (error) {
    console.error('[Admin Product Delete Error]', error);
    return json({ success: false, error: error.message }, 500);
  }
}
