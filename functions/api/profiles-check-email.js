
import { json } from './_email-audience.js';

export async function onRequestPost(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    const { email } = await request.json();
    if (!email) return json({ error: 'Email missing' }, 400);

    const emailNorm = String(email).trim().toLowerCase();
    const result = await db.prepare("SELECT id FROM profiles WHERE email = ? LIMIT 1").bind(emailNorm).first();

    return json({ exists: !!result, id: result?.id || null });
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}
