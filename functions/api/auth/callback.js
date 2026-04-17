
import { upsertEmailAudience } from '../_email-audience.js';
import { markOnboardingEmailSent, sendOnboardingEmail } from '../_email-delivery.js';
import { createJWT } from '../_auth.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const db = env.DB;
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error');

  if (error) return Response.redirect(`${url.origin}/?auth_error=${error}`, 302);
  if (!code || !db) return Response.redirect(`${url.origin}/`, 302);

  try {
    const googleClientId = env.VITE_GOOGLE_CLIENT_ID;
    const googleClientSecret = env.GOOGLE_CLIENT_SECRET;

    // 1. Trocar código por tokens do Google
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: googleClientId, client_secret: googleClientSecret, redirect_uri: `${url.origin}/api/auth/callback`, grant_type: 'authorization_code' }),
    });
    const tokens = await tokenRes.json();
    if (!tokens.id_token) throw new Error('Falha Google OAuth');

    // 2. Decodificar ID Token (simplificado, apenas extração de dados)
    const base64Payload = tokens.id_token.split('.')[1];
    const googleUser = JSON.parse(atob(base64Payload.replace(/-/g, '+').replace(/_/g, '/')));

    // 3. Upsert Perfil no D1
    const userId = googleUser.sub;
    const email = googleUser.email;
    const fullName = googleUser.name || email.split('@')[0];
    const avatarUrl = googleUser.picture;

    await db.prepare(`
        INSERT INTO profiles (id, email, full_name, avatar_url, updated_at)
        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(id) DO UPDATE SET email=excluded.email, full_name=excluded.full_name, avatar_url=excluded.avatar_url, updated_at=CURRENT_TIMESTAMP
    `).bind(userId, email, fullName, avatarUrl).run();

    // 4. Sync com Audience
    const audience = await upsertEmailAudience(env, {
        email, user_id: userId, full_name: fullName, source: 'google_oauth',
        metadata: { avatar_url: avatarUrl }
    }).catch(() => null);

    if (audience && !audience.onboarding_email_sent_at) {
        await sendOnboardingEmail(env, audience, 'welcome').catch(() => null);
        await markOnboardingEmailSent(env, email).catch(() => null);
    }

    // 5. Criar JWT da nossa aplicação
    const profile = await db.prepare("SELECT role FROM profiles WHERE id = ?").bind(userId).first();
    const role = profile?.role || 'user';
    const jwt = await createJWT({ id: userId, email, role, user_metadata: { full_name: fullName, avatar_url: avatarUrl } }, env.API_SECRET);

    // 6. Redirecionar injetando o token no fragmento (compatibilidade com frontend)
    const redirectPath = role === 'admin' ? '/admin' : '/';
    const fragment = `access_token=${jwt}&expires_in=3600&token_type=bearer&type=signup`;
    
    return Response.redirect(`${url.origin}${redirectPath}#${fragment}`, 302);
  } catch (err) {
    console.error('Auth Callback Error:', err);
    return Response.redirect(`${url.origin}/?auth_error=failed`, 302);
  }
}
