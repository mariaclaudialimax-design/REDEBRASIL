import { getSupabaseAdmin, json, normalizeEmail } from './_email-audience.js';
import { markOnboardingEmailSent, sendOnboardingEmail } from './_email-delivery.js';

export async function onRequestPost(context) {
  try {
    const body = await context.request.json().catch(() => ({}));
    const email = normalizeEmail(body?.email);
    const variant = body?.variant || 'welcome';

    if (!email) {
      return json({ error: 'Email é obrigatório.' }, 400);
    }

    const supabase = getSupabaseAdmin(context.env);
    const { data: audience, error } = await supabase
      .from('email_audience')
      .select('*')
      .eq('email', email)
      .maybeSingle();

    if (error) throw error;
    if (!audience) return json({ error: 'Contato não encontrado.' }, 404);

    if (audience.onboarding_email_sent_at) {
      return json({ ok: true, skipped: true, reason: 'already_sent' });
    }

    await sendOnboardingEmail(context.env, audience, variant);
    await markOnboardingEmailSent(context.env, email);

    return json({ ok: true });
  } catch (err) {
    console.error('email-onboarding error:', err);
    return json({ error: err.message || 'Erro ao enviar onboarding.' }, 500);
  }
}
