
import { sendOnboardingEmail } from './_email-delivery.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  const url = new URL(request.url);
  const token = String(url.searchParams.get('token') || '').trim();
  const baseUrl = env.PUBLIC_SITE_URL || url.origin;

  if (!token || !db) return Response.redirect(`${baseUrl}/?newsletter=invalid`, 302);

  try {
    const audience = await db.prepare("SELECT * FROM email_audience WHERE newsletter_confirm_token = ?").bind(token).first();
    if (!audience) return Response.redirect(`${baseUrl}/?newsletter=invalid`, 302);

    const now = new Date().toISOString();
    await db.prepare("UPDATE email_audience SET newsletter_status = 'subscribed', marketing_consent = 1, newsletter_subscribed_at = ?, newsletter_confirm_token = NULL, confirmed_account_at = COALESCE(confirmed_account_at, ?) WHERE id = ?")
      .bind(now, now, audience.id).run();

    if (!audience.onboarding_email_sent_at) {
      await sendOnboardingEmail(env, audience, 'welcome').catch(() => null);
      await db.prepare("UPDATE email_audience SET onboarding_email_sent_at = ? WHERE id = ?").bind(now, audience.id).run();
    }

    return Response.redirect(`${baseUrl}/?newsletter=confirmed`, 302);
  } catch (err) {
    console.error('email-confirm error:', err);
    return Response.redirect(`${baseUrl}/?newsletter=error`, 302);
  }
}
