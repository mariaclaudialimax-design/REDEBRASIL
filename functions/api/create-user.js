
import { json } from './_email-audience.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  
  try {
    const { email, full_name, role, username } = await request.json();

    if (!db) {
      return json({ error: 'DB connection missing' }, 500);
    }

    const id = crypto.randomUUID();
    
    // Inserindo apenas no D1 profiles
    const sql = `
      INSERT INTO profiles (id, full_name, email, username, role)
      VALUES (?, ?, ?, ?, ?)
    `;
    
    await db.prepare(sql).bind(
      id, 
      full_name || null, 
      email ? String(email).toLowerCase().trim() : null, 
      username || null, 
      role || 'user'
    ).run();

    return json({ 
      success: true, 
      user: { id, email, full_name, role, username } 
    });

  } catch (err) {
    console.error('Create User Error:', err);
    return json({ error: err.message || 'Erro ao criar usuário no D1.' }, 500);
  }
}
