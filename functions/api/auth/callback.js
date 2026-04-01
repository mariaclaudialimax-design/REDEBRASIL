import { createClient } from '@supabase/supabase-js';
import { upsertEmailAudience } from '../_email-audience.js';
import { markOnboardingEmailSent, sendOnboardingEmail } from '../_email-delivery.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error');

  if (error) {
    return Response.redirect(`${url.origin}/?auth_error=${error}`, 302);
  }

  if (!code) {
    return Response.redirect(`${url.origin}/`, 302);
  }

  try {
    const googleClientId = env.VITE_GOOGLE_CLIENT_ID;
    const googleClientSecret = env.GOOGLE_CLIENT_SECRET;
    const supabaseUrl = env.VITE_SUPABASE_URL;
    const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY;

    // 1. Trocar o código do Google por Tokens
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: googleClientId,
        client_secret: googleClientSecret,
        redirect_uri: `${url.origin}/api/auth/callback`,
        grant_type: 'authorization_code',
      }),
    });

    const tokens = await tokenResponse.json();

    if (!tokens.id_token) {
      throw new Error('Falha ao obter ID Token do Google');
    }

    // 2. Autenticar no Supabase usando o ID Token do Google
    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    const supabaseAdmin = env.SUPABASE_SERVICE_KEY
      ? createClient(supabaseUrl, env.SUPABASE_SERVICE_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        })
      : supabase;
    const { data: { session, user }, error: sbError } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: tokens.id_token,
      access_token: tokens.access_token,
    });

    if (sbError) throw sbError;

    // 2.1 Garantir que o perfil existe no banco de dados
    if (user) {
      await supabaseAdmin.from('profiles').upsert({
        id: user.id,
        email: user.email,
        full_name: user.user_metadata?.full_name || user.email?.split('@')[0],
        avatar_url: user.user_metadata?.avatar_url,
        updated_at: new Date().toISOString(),
      });

      const audience = await upsertEmailAudience(env, {
        email: user.email,
        user_id: user.id,
        full_name: user.user_metadata?.full_name || user.email?.split('@')[0],
        source: 'google_oauth',
        account_status: 'registered',
        newsletter_status: 'not_subscribed',
        marketing_consent: false,
        confirmed_account_at: new Date().toISOString(),
        metadata: {
          login_method: 'google',
          avatar_url: user.user_metadata?.avatar_url || null,
        },
      }).catch((audienceError) => {
        console.error('Audience sync error:', audienceError);
      });

      if (audience && !audience.onboarding_email_sent_at) {
        await sendOnboardingEmail(env, audience, 'welcome').catch((emailError) => {
          console.error('Onboarding email error:', emailError);
        });

        await markOnboardingEmailSent(env, user.email).catch((markError) => {
          console.error('Mark onboarding email error:', markError);
        });
      }
    }

    // 3. Redirecionamento Inteligente com Persistência
    // Devolvemos os tokens no hash (#) da URL para o Supabase Client pescar no navegador
    const isAdmin = user?.app_metadata?.role === 'admin' || user?.user_metadata?.role === 'admin';
    const redirectPath = isAdmin ? '/admin' : '/';
    
    const fragment = `access_token=${session.access_token}&refresh_token=${session.refresh_token}&expires_in=${session.expires_in}&token_type=bearer&type=signup`;
    
    return Response.redirect(`${url.origin}${redirectPath}#${fragment}`, 302);

  } catch (err) {
    console.error('Auth Error:', err);
    return Response.redirect(`${url.origin}/?auth_error=auth_failed`, 302);
  }
}
