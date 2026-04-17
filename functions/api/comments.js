
import { json } from './_email-audience.js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  const url = new URL(request.url);
  const productId = url.searchParams.get('product_id');
  if (!productId) return json({ error: 'product_id missing' }, 400);

  try {
    const { results } = await db.prepare(`
      SELECT c.id, c.content, c.created_at, p.full_name, p.avatar_url
      FROM comments c
      LEFT JOIN profiles p ON c.user_id = p.id
      WHERE c.product_id = ?
      ORDER BY c.created_at DESC
    `).bind(productId).all();

    // Formata o resultado para bater com a interface do frontend
    const formatted = results.map(r => ({
      id: r.id,
      content: r.content,
      created_at: r.created_at,
      profiles: {
        full_name: r.full_name || 'Usuário RedeBrasil',
        avatar_url: r.avatar_url || ''
      }
    }));

    return json(formatted);
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}

export async function onRequestPost(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    const { productId, content, userId } = await request.json();
    if (!productId || !content || !userId) return json({ error: 'Missing fields' }, 400);

    const id = crypto.randomUUID();
    await db.prepare("INSERT INTO comments (id, product_id, user_id, content) VALUES (?, ?, ?, ?)").bind(id, productId, userId, content).run();

    return json({ success: true, id });
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}
