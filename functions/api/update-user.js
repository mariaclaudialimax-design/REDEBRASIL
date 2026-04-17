
import { json } from './_email-audience.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  
  try {
    const { id, email, full_name, role, username, avatar_url } = await request.json();

    if (!id) return json({ error: 'ID do usuário ausente.' }, 400);
    if (!db) return json({ error: 'DB connection missing' }, 500);

    const profileUpdate = {};
    if (full_name !== undefined) profileUpdate.full_name = full_name;
    if (role !== undefined) profileUpdate.role = role;
    if (username !== undefined) profileUpdate.username = username;
    if (email !== undefined) profileUpdate.email = String(email).toLowerCase().trim();
    if (avatar_url !== undefined) profileUpdate.avatar_url = avatar_url;

    if (Object.keys(profileUpdate).length > 0) {
      const keys = Object.keys(profileUpdate);
      const setClause = keys.map(k => `${k} = ?`).join(', ');
      const values = keys.map(k => profileUpdate[k]);
      
      const sql = `UPDATE profiles SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`;
      await db.prepare(sql).bind(...values, id).run();
    }

    return json({ success: true });

  } catch (err) {
    console.error('Update User Error:', err);
    return json({ error: err.message || 'Erro ao atualizar usuário no D1.' }, 500);
  }
}
