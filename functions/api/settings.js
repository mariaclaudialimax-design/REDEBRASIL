import { json } from './_email-audience.js';

export async function onRequestGet(context) {
  const { env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    const { results } = await db.prepare("SELECT * FROM settings").all();
    return json(results || []);
  } catch (error) {
    return json({ error: error.message }, 500);
  }
}
