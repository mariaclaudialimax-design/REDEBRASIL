import { verifyJWT } from './_auth.js';
import { json } from './_email-audience.js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.replace('Bearer ', '').trim();
  if (!token) return json({ error: 'Unauthorized' }, 401);

  const decoded = await verifyJWT(token);
  if (!decoded || !decoded.id) return json({ error: 'Unauthorized' }, 401);

  try {
    // Return saved products joining with products table
    const sql = `
      SELECT p.*
      FROM saved_promotions sp
      JOIN products p ON p.id = sp.product_id
      WHERE sp.user_id = ?
    `;
    const { results } = await db.prepare(sql).bind(decoded.id).all();
    return json({ success: true, data: results || [] });
  } catch (error) {
    return json({ success: false, error: error.message }, 500);
  }
}
