import { getSupabaseAdmin, json, normalizeEmail } from './_email-audience.js';

export async function onRequestPost(context) {
  try {
    const body = await context.request.json().catch(() => ({}));
    const email = normalizeEmail(body?.email);

    if (!email) {
      return json({ error: 'Email é obrigatório.' }, 400);
    }

    const supabase = getSupabaseAdmin(context.env);
    const { data, error } = await supabase
      .from('email_audience')
      .update({
        newsletter_status: 'unsubscribed',
        marketing_consent: false,
        last_seen_at: new Date().toISOString(),
      })
      .eq('email', email)
      .select('*')
      .maybeSingle();

    if (error) {
      throw error;
    }

    return json({ ok: true, record: data });
  } catch (err) {
    console.error('email-unsubscribe error:', err);
    return json({ error: err.message || 'Erro ao descadastrar email.' }, 500);
  }
}
