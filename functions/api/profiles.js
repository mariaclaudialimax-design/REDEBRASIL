import { json } from './_email-audience.js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.replace('Bearer ', '').trim();

  try {
    const { results } = await db.prepare("SELECT * FROM profiles").all();
    return json(results || []);
  } catch (error) {
    return json({ error: error.message }, 500);
  }
}
