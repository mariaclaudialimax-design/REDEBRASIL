
import { json } from '../_email-audience.js';

export async function onRequestPost(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    const { email, password, full_name } = await request.json();
    if (!email || !password) return json({ error: 'Faltam dados' }, 400);

    const emailNorm = String(email).trim().toLowerCase();
    
    // Verifica se já existe
    const exists = await db.prepare("SELECT id FROM profiles WHERE email = ?").bind(emailNorm).first();
    if (exists) return json({ error: 'E-mail já cadastrado' }, 400);

    const id = crypto.randomUUID();
    // No mundo real, a senha deveria ser hasheada. Aqui usamos o fluxo simplificado do D1 conforme o projeto.
    await db.prepare("INSERT INTO profiles (id, email, password, full_name, role) VALUES (?, ?, ?, ?, ?)").bind(id, emailNorm, password, full_name || emailNorm.split('@')[0], 'user').run();

    return json({ success: true, user: { id, email: emailNorm, full_name } });
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}
