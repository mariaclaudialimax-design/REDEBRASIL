import { getSupabaseAdmin, json, requireAdmin } from './_email-audience.js';

export async function onRequestGet(context) {
  try {
    await requireAdmin(context.request, context.env);
    const supabase = getSupabaseAdmin(context.env);
    const url = new URL(context.request.url);
    const search = String(url.searchParams.get('search') || '').trim().toLowerCase();
    const newsletterStatus = String(url.searchParams.get('newsletter_status') || '').trim();

    let query = supabase
      .from('email_audience')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(300);

    if (newsletterStatus) {
      query = query.eq('newsletter_status', newsletterStatus);
    }

    if (search) {
      query = query.or(`email.ilike.%${search}%,full_name.ilike.%${search}%`);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    return json({ ok: true, records: data || [] });
  } catch (err) {
    const status = ['Não autenticado.', 'Sessão inválida.', 'Acesso negado.'].includes(err.message) ? 401 : 500;
    return json({ error: err.message || 'Erro ao carregar audiência.' }, status);
  }
}
