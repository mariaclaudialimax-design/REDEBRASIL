
import { verifyJWT } from './_auth.js';

const SECRET = "rede-brasil-2024-secret-key-elite";

export function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export async function getAuthenticatedUser(request, env) {
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) throw new Error('Não autenticado.');
  const payload = await verifyJWT(token, env.API_SECRET || SECRET);
  if (!payload) throw new Error('Sessão inválida.');
  return payload;
}

export async function requireAdmin(request, env) {
  const user = await getAuthenticatedUser(request, env);
  const profile = await env.DB.prepare('SELECT role FROM profiles WHERE id = ?').bind(user.id || user.sub).first();
  if (!profile || !['admin', 'editor'].includes(profile.role)) throw new Error('Acesso negado.');
  return user;
}

export async function upsertEmailAudience(env, payload) {
  const db = env.DB;
  const email = normalizeEmail(payload.email);
  if (!email) throw new Error('Email obrigatório.');

  const existing = await db.prepare("SELECT * FROM email_audience WHERE email = ?").bind(email).first();
  const id = existing?.id || crypto.randomUUID();
  
  const metadata = {
    ...(existing?.metadata ? (typeof existing.metadata === 'string' ? JSON.parse(existing.metadata) : existing.metadata) : {}),
    ...(payload.metadata || {}),
  };

  const values = {
    id,
    email,
    user_id: payload.user_id ?? existing?.user_id ?? null,
    full_name: payload.full_name ?? existing?.full_name ?? null,
    source: payload.source ?? existing?.source ?? 'unknown',
    account_status: payload.account_status ?? existing?.account_status ?? 'lead',
    newsletter_status: payload.newsletter_status ?? existing?.newsletter_status ?? 'not_subscribed',
    marketing_consent: typeof payload.marketing_consent === 'boolean' ? (payload.marketing_consent ? 1 : 0) : (existing?.marketing_consent ?? 0),
    confirmed_account_at: payload.confirmed_account_at ?? existing?.confirmed_account_at ?? null,
    last_seen_at: new Date().toISOString(),
    metadata: JSON.stringify(metadata)
  };

  await db.prepare(`
    INSERT INTO email_audience (id, email, user_id, full_name, source, account_status, newsletter_status, marketing_consent, confirmed_account_at, last_seen_at, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET 
      user_id=excluded.user_id, full_name=excluded.full_name, source=excluded.source, 
      account_status=excluded.account_status, newsletter_status=excluded.newsletter_status, 
      marketing_consent=excluded.marketing_consent, confirmed_account_at=excluded.confirmed_account_at, 
      last_seen_at=excluded.last_seen_at, metadata=excluded.metadata, updated_at=CURRENT_TIMESTAMP
  `).bind(values.id, values.email, values.user_id, values.full_name, values.source, values.account_status, values.newsletter_status, values.marketing_consent, values.confirmed_account_at, values.last_seen_at, values.metadata).run();

  return await db.prepare("SELECT * FROM email_audience WHERE id = ?").bind(id).first();
}

export function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
