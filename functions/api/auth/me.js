
import { getAuthenticatedUser } from '../_email-audience.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return new Response("DB connection missing", { status: 500 });

  try {
    const userPayload = await getAuthenticatedUser(request, env);
    
    // Fetch full profile from D1
    const profile = await db.prepare('SELECT * FROM profiles WHERE id = ?').bind(userPayload.id || userPayload.sub).first();

    return new Response(JSON.stringify({ 
      user: { ...userPayload, ...profile } 
    }), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ user: null, error: err.message }), { 
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}



