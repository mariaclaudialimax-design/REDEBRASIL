
import { json, normalizeEmail } from './_email-audience.js';
import { markOnboardingEmailSent, sendOnboardingEmail } from './_email-delivery.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    const body = await request.json().catch(() => ({}));
    const email = normalizeEmail(body?.email);
    const variant = body?.variant || 'welcome';

    if (!email) return json({ error: 'Email é obrigatório.' }, 400);

    const audience = await db.prepare("SELECT * FROM email_audience WHERE email = ?").bind(email).first();
    if (!audience) return json({ error: 'Contato não encontrado.' }, 404);

    if (audience.onboarding_email_sent_at) {
      return json({ ok: true, skipped: true, reason: 'already_sent' });
    }

    await sendOnboardingEmail(env, audience, variant);
    await markOnboardingEmailSent(env, email);

    return json({ ok: true });
  } catch (err) {
    console.error('email-onboarding error:', err);
    return json({ error: err.message || 'Erro ao enviar onboarding.' }, 500);
  }
}
