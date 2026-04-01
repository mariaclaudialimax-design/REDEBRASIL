import { getAuthenticatedUser, getSupabaseAdmin, json, normalizeEmail, upsertEmailAudience } from './_email-audience.js';
import { generateConfirmToken, sendNewsletterConfirmationEmail } from './_email-delivery.js';

export async function onRequestGet(context) {
  try {
    const user = await getAuthenticatedUser(context.request, context.env);
    const supabase = getSupabaseAdmin(context.env);
    const email = normalizeEmail(user.email);

    const { data, error } = await supabase
      .from('email_audience')
      .select('*')
      .eq('email', email)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return json({ ok: true, record: data });
  } catch (err) {
    const status = err.message === 'Não autenticado.' || err.message === 'Sessão inválida.' ? 401 : 500;
    return json({ error: err.message || 'Erro ao carregar preferências.' }, status);
  }
}

export async function onRequestPost(context) {
  try {
    const user = await getAuthenticatedUser(context.request, context.env);
    const body = await context.request.json().catch(() => ({}));
    const wantsMarketing = Boolean(body.marketing_consent);

    const record = await upsertEmailAudience(context.env, {
      email: user.email,
      user_id: user.id,
      full_name: user.user_metadata?.full_name || user.email?.split('@')[0] || null,
      source: body.source || 'profile_settings',
      account_status: 'registered',
      newsletter_status: wantsMarketing ? 'pending' : 'not_subscribed',
      marketing_consent: wantsMarketing,
      confirmed_account_at: new Date().toISOString(),
      metadata: {
        ...(body.metadata || {}),
        updated_via: 'profile_settings',
      },
    });

    if (wantsMarketing) {
      if (record.newsletter_status === 'subscribed' && record.marketing_consent) {
        return json({ ok: true, record });
      }

      const supabase = getSupabaseAdmin(context.env);
      const token = generateConfirmToken();

      const { data: pendingRecord, error: updateError } = await supabase
        .from('email_audience')
        .update({
          newsletter_status: 'pending',
          marketing_consent: true,
          newsletter_confirm_token: token,
          newsletter_confirm_sent_at: new Date().toISOString(),
        })
        .eq('id', record.id)
        .select('*')
        .single();

      if (updateError) throw updateError;

      await sendNewsletterConfirmationEmail(context.env, context.request, pendingRecord);

      return json({ ok: true, record: pendingRecord });
    }

    const supabase = getSupabaseAdmin(context.env);
    const nextStatus =
      record.newsletter_status === 'subscribed' || record.newsletter_status === 'pending'
        ? 'unsubscribed'
        : 'not_subscribed';

    const { data: optedOutRecord, error: optOutError } = await supabase
      .from('email_audience')
      .update({
        newsletter_status: nextStatus,
        marketing_consent: false,
        newsletter_confirm_token: null,
      })
      .eq('id', record.id)
      .select('*')
      .single();

    if (optOutError) throw optOutError;

    return json({ ok: true, record: optedOutRecord });
  } catch (err) {
    const status = err.message === 'Não autenticado.' || err.message === 'Sessão inválida.' ? 401 : 500;
    return json({ error: err.message || 'Erro ao salvar preferências.' }, status);
  }
}
