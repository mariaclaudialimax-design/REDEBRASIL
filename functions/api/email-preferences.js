
import { getAuthenticatedUser, json, normalizeEmail, upsertEmailAudience } from './_email-audience.js';
import { generateConfirmToken, sendNewsletterConfirmationEmail } from './_email-delivery.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    const user = await getAuthenticatedUser(request, env);
    const email = normalizeEmail(user.email);
    const record = await db.prepare("SELECT * FROM email_audience WHERE email = ?").bind(email).first();
    return json({ ok: true, record });
  } catch (err) {
    const status = (err.message === 'Não autenticado.' || err.message === 'Sessão inválida.') ? 401 : 500;
    return json({ error: err.message }, status);
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    const user = await getAuthenticatedUser(request, env);
    const body = await request.json().catch(() => ({}));
    const wantsMarketing = Boolean(body.marketing_consent);

    const record = await upsertEmailAudience(env, {
      email: user.email,
      user_id: user.id || user.sub,
      full_name: user.full_name || user.email?.split('@')[0] || null,
      source: body.source || 'profile_settings',
      account_status: 'registered',
      newsletter_status: wantsMarketing ? 'pending' : 'not_subscribed',
      marketing_consent: wantsMarketing,
      confirmed_account_at: new Date().toISOString(),
      metadata: { ...(body.metadata || {}), updated_via: 'profile_settings' },
    });

    if (wantsMarketing) {
      if (record.newsletter_status === 'subscribed') return json({ ok: true, record });

      const token = generateConfirmToken();
      await db.prepare("UPDATE email_audience SET newsletter_status = 'pending', marketing_consent = 1, newsletter_confirm_token = ?, newsletter_confirm_sent_at = ? WHERE id = ?")
        .bind(token, new Date().toISOString(), record.id).run();

      const updated = { ...record, newsletter_confirm_token: token };
      await sendNewsletterConfirmationEmail(env, request, updated);
      return json({ ok: true, record: updated });
    }

    const nextStatus = (record.newsletter_status === 'subscribed' || record.newsletter_status === 'pending') ? 'unsubscribed' : 'not_subscribed';
    await db.prepare("UPDATE email_audience SET newsletter_status = ?, marketing_consent = 0, newsletter_confirm_token = NULL WHERE id = ?")
      .bind(nextStatus, record.id).run();

    return json({ ok: true, record: { ...record, newsletter_status: nextStatus, marketing_consent: 0 } });
  } catch (err) {
    const status = (err.message === 'Não autenticado.' || err.message === 'Sessão inválida.') ? 401 : 500;
    return json({ error: err.message }, status);
  }
}
