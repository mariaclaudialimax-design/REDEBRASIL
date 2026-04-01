import { getSupabaseAdmin, json, requireAdmin } from './_email-audience.js';
import { generateConfirmToken, sendNewsletterConfirmationEmail } from './_email-delivery.js';

export async function onRequestPost(context) {
  try {
    await requireAdmin(context.request, context.env);
    const body = await context.request.json().catch(() => ({}));
    const { id, action } = body || {};

    if (!id || !action) {
      return json({ error: 'id e action são obrigatórios.' }, 400);
    }

    const supabase = getSupabaseAdmin(context.env);
    const { data: record, error: fetchError } = await supabase
      .from('email_audience')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !record) {
      return json({ error: 'Contato não encontrado.' }, 404);
    }

    if (action === 'resend_confirmation') {
      const token = generateConfirmToken();
      const { data: updated, error: updateError } = await supabase
        .from('email_audience')
        .update({
          newsletter_status: 'pending',
          marketing_consent: true,
          newsletter_confirm_token: token,
          newsletter_confirm_sent_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select('*')
        .single();

      if (updateError) throw updateError;

      await sendNewsletterConfirmationEmail(context.env, context.request, updated);
      return json({ ok: true, record: updated });
    }

    if (action === 'mark_subscribed') {
      const now = new Date().toISOString();
      const { data: updated, error: updateError } = await supabase
        .from('email_audience')
        .update({
          newsletter_status: 'subscribed',
          marketing_consent: true,
          newsletter_confirm_token: null,
          newsletter_subscribed_at: now,
        })
        .eq('id', id)
        .select('*')
        .single();

      if (updateError) throw updateError;
      return json({ ok: true, record: updated });
    }

    if (action === 'unsubscribe') {
      const { data: updated, error: updateError } = await supabase
        .from('email_audience')
        .update({
          newsletter_status: 'unsubscribed',
          marketing_consent: false,
          newsletter_confirm_token: null,
        })
        .eq('id', id)
        .select('*')
        .single();

      if (updateError) throw updateError;
      return json({ ok: true, record: updated });
    }

    return json({ error: 'Ação inválida.' }, 400);
  } catch (err) {
    const status = ['Não autenticado.', 'Sessão inválida.', 'Acesso negado.'].includes(err.message) ? 401 : 500;
    return json({ error: err.message || 'Erro ao executar ação.' }, status);
  }
}
