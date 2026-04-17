
import { json, normalizeEmail } from './_email-audience.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    const body = await request.json().catch(() => ({}));
    const email = normalizeEmail(body?.email);

    if (!email) return json({ error: 'Email é obrigatório.' }, 400);

    const now = new Date().toISOString();
    await db.prepare("UPDATE email_audience SET newsletter_status = 'unsubscribed', marketing_consent = 0, last_seen_at = ? WHERE email = ?")
      .bind(now, email).run();

    const record = await db.prepare("SELECT * FROM email_audience WHERE email = ?").bind(email).first();
    return json({ ok: true, record });
  } catch (err) {
    console.error('email-unsubscribe error:', err);
    return json({ error: err.message || 'Erro ao descadastrar email.' }, 500);
  }
}
