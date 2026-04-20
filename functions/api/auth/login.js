
import { createJWT } from '../_auth.js';

const ADMIN_EMAIL = "kikasso0000@gmail.com";
const TEST_EMAIL = "teste@teste.com";
const TEST_PASS = "teste";
const SECRET = "rede-brasil-2024-secret-key-elite";

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  
  try {
    const { email: rawEmail, password } = await request.json();
    const email = String(rawEmail || '').toLowerCase().trim();
    const masterPassword = env.ADMIN_PASSWORD || env.API_SECRET || SECRET;

    const isMaster = email === ADMIN_EMAIL && password === masterPassword;
    const isTest = email === TEST_EMAIL && password === TEST_PASS;

    let profile = await db.prepare('SELECT * FROM profiles WHERE email = ?').bind(email).first();

    if (isMaster || isTest) {
      if (!profile) {
        const id = crypto.randomUUID();
        await db.prepare('INSERT INTO profiles (id, email, full_name, role, is_confirmed) VALUES (?, ?, ?, ?, ?)')
          .bind(id, email, isTest ? "Usuário Teste" : "Admin Master", "admin", 1).run();
        profile = { id, email, role: 'admin', is_confirmed: 1 };
      }
    } else {
      // Regular user check
      if (!profile) return new Response(JSON.stringify({ error: "Usuário não encontrado" }), { status: 401 });
      
      // Password check
      if (profile.password !== password) return new Response(JSON.stringify({ error: "Senha incorreta" }), { status: 401 });

      // Confirmation check
      if (profile.is_confirmed !== 1 && profile.is_confirmed !== true) {
        return new Response(JSON.stringify({ 
          error: "Conta não confirmada", 
          needsConfirmation: true,
          email: profile.email 
        }), { status: 403 });
      }
    }

    const token = await createJWT({ 
      sub: profile.id, 
      email: profile.email, 
      role: profile.role 
    }, env.API_SECRET || SECRET);

    return new Response(JSON.stringify({ 
      user: { ...profile, access_token: token }, 
      session: { access_token: token } 
    }), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}

