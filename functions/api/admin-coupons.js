import { requireAdmin, json } from './_email-audience.js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const { results } = await db.prepare("SELECT * FROM coupons ORDER BY created_at DESC").all();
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
    const { id, title, code, description, discount_value, platform, affiliate_url, expiry_date } = body;
    
    if (id) {
      await db.prepare("UPDATE coupons SET title=?, code=?, description=?, discount_value=?, platform=?, affiliate_url=?, expiry_date=? WHERE id=?")
        .bind(title ?? null, code ?? null, description ?? null, discount_value ?? null, platform ?? null, affiliate_url ?? null, expiry_date ?? null, id).run();
    } else {
      const newId = crypto.randomUUID();
      await db.prepare("INSERT INTO coupons (id, title, code, description, discount_value, platform, affiliate_url, expiry_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(newId, title ?? null, code ?? null, description ?? null, discount_value ?? null, platform ?? null, affiliate_url ?? null, expiry_date ?? null).run();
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

    await db.prepare("DELETE FROM coupons WHERE id=?").bind(id).run();
    return json({ success: true });
  } catch (error) {
    return json({ success: false, error: error.message }, 500);
  }
}
