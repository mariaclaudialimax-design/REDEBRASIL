import { getSupabaseAdmin } from './_email-audience.js';
import { sendOnboardingEmail } from './_email-delivery.js';

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const token = String(url.searchParams.get('token') || '').trim();
  const baseUrl = context.env.PUBLIC_SITE_URL || url.origin;

  if (!token) {
    return Response.redirect(`${baseUrl}/?newsletter=invalid`, 302);
  }

  try {
    const supabase = getSupabaseAdmin(context.env);
    const { data: audience, error } = await supabase
      .from('email_audience')
      .select('*')
      .eq('newsletter_confirm_token', token)
      .maybeSingle();

    if (error || !audience) {
      return Response.redirect(`${baseUrl}/?newsletter=invalid`, 302);
    }

    const now = new Date().toISOString();
    const { error: updateError } = await supabase
      .from('email_audience')
      .update({
        newsletter_status: 'subscribed',
        marketing_consent: true,
        newsletter_subscribed_at: now,
        newsletter_confirm_token: null,
        confirmed_account_at: audience.confirmed_account_at || now,
      })
      .eq('id', audience.id);

    if (updateError) throw updateError;

    if (!audience.onboarding_email_sent_at) {
      await sendOnboardingEmail(context.env, audience, 'welcome').catch((emailError) => {
        console.error('welcome email on confirm error:', emailError);
      });

      await supabase
        .from('email_audience')
        .update({
          onboarding_email_sent_at: now,
        })
        .eq('id', audience.id);
    }

    return Response.redirect(`${baseUrl}/?newsletter=confirmed`, 302);
  } catch (err) {
    console.error('email-confirm error:', err);
    return Response.redirect(`${baseUrl}/?newsletter=error`, 302);
  }
}
