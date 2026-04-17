import { requireAdmin, json } from './_email-audience.js';
import { queryOne, execute } from './_db.js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const result = await queryOne(db, "SELECT * FROM settings WHERE id = 'global'");
    return json({ success: true, data: result || { id: 'global' } });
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
    const { id, ...fields } = body;
    
    // Simplistic upsert for known keys
    const recordId = id || 'global';
    
    // check if it exists:
    const existing = await queryOne(db, "SELECT id FROM settings WHERE id=?", [recordId]);
    
    if (!existing) {
       await execute(db, "INSERT INTO settings (id) VALUES (?)", [recordId]);
    }
    
    for (const [key, val] of Object.entries(fields)) {
       await execute(db, `UPDATE settings SET ${key}=? WHERE id=?`, [val, recordId]);
    }


    return json({ success: true });
  } catch (error) {
    if (error.message.includes('no such column')) {
        return json({ success: false, missing_columns: [error.message] }, 400); 
    }
    return json({ success: false, error: error.message }, 500);
  }
}

export async function onRequestDelete(context) {
  return json({ error: 'Not allowed' }, 403);
}
