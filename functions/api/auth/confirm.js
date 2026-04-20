
import { json } from '../_email-audience.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  const url = new URL(request.url);
  const token = String(url.searchParams.get('token') || '').trim();
  const baseUrl = env.PUBLIC_SITE_URL || url.origin;

  if (!token || !db) return Response.redirect(`${baseUrl}/?auth=invalid`, 302);

  try {
    const profile = await db.prepare("SELECT * FROM profiles WHERE confirmation_token = ?").bind(token).first();
    if (!profile) return Response.redirect(`${baseUrl}/?auth=invalid`, 302);

    const now = new Date().toISOString();
    await db.prepare("UPDATE profiles SET is_confirmed = 1, confirmed_at = ?, confirmation_token = NULL WHERE id = ?")
      .bind(now, profile.id).run();

    // Também marca como confirmado no email_audience se existir
    try {
      await db.prepare("UPDATE email_audience SET account_status = 'active', confirmed_account_at = COALESCE(confirmed_account_at, ?) WHERE email = ?")
        .bind(now, profile.email).run();
    } catch (e) { /* ignore */ }

    return Response.redirect(`${baseUrl}/?auth=confirmed`, 302);
  } catch (err) {
    console.error('auth-confirm error:', err);
    return Response.redirect(`${baseUrl}/?auth=error`, 302);
  }
}
