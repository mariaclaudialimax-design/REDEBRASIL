
import { requireAdmin, json } from './_email-audience.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB connection missing' }, 500);

  try {
    await requireAdmin(request, env);
    const { results } = await db.prepare("SELECT * FROM profiles ORDER BY updated_at DESC").all();
    return json({ success: true, data: results || [] });
  } catch (error) {
    return json({ success: false, error: error.message }, 500);
  }
}
