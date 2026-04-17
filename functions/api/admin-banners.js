import { requireAdmin, json } from './_email-audience.js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const { results } = await db.prepare("SELECT * FROM banners ORDER BY created_at DESC").all();
    return json({ success: true, data: results || [] });
  } catch (error) {
    return json({ success: false, error: error.message }, 500);
  }
}

export async function onRequestPost(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const body = await request.json();
    const { id, title, image_url, target_url, position, active } = body;
    
    if (id) {
      await db.prepare("UPDATE banners SET title=?, image_url=?, target_url=?, position=?, active=? WHERE id=?")
        .bind(title ?? null, image_url ?? null, target_url ?? null, position ?? null, active ?? 1, id).run();
    } else {
      const newId = crypto.randomUUID();
      await db.prepare("INSERT INTO banners (id, title, image_url, target_url, position, active) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(newId, title ?? null, image_url ?? null, target_url ?? null, position ?? null, active ?? 1).run();
    }
    return json({ success: true });
  } catch (error) {
    return json({ success: false, error: error.message }, 500);
  }
}

export async function onRequestDelete(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (!id) return json({ error: 'ID is required' }, 400);

    await db.prepare("DELETE FROM banners WHERE id=?").bind(id).run();
    return json({ success: true });
  } catch (error) {
    return json({ success: false, error: error.message }, 500);
  }
}
