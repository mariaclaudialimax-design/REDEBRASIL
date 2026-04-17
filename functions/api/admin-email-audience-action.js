
import { json, requireAdmin } from './_email-audience.js';
import { generateConfirmToken, sendNewsletterConfirmationEmail } from './_email-delivery.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;

  try {
    await requireAdmin(request, env);
    if (!db) return json({ error: 'DB connection missing' }, 500);

    const body = await request.json().catch(() => ({}));
    const { id, action } = body || {};

    if (!id || !action) {
      return json({ error: 'id e action são obrigatórios.' }, 400);
    }

    const record = await db.prepare('SELECT * FROM email_audience WHERE id = ?').bind(id).first();

    if (!record) {
      return json({ error: 'Contato não encontrado.' }, 404);
    }

    const now = new Date().toISOString();

    if (action === 'resend_confirmation') {
      const token = generateConfirmToken();
      await db.prepare(`
        UPDATE email_audience 
        SET newsletter_status = 'pending', marketing_consent = 1, newsletter_confirm_token = ?, newsletter_confirm_sent_at = ?, updated_at = ?
        WHERE id = ?
      `).bind(token, now, now, id).run();

      const updated = await db.prepare('SELECT * FROM email_audience WHERE id = ?').bind(id).first();
      await sendNewsletterConfirmationEmail(env, request, updated);
      return json({ ok: true, record: updated });
    }

    if (action === 'mark_subscribed') {
      await db.prepare(`
        UPDATE email_audience 
        SET newsletter_status = 'subscribed', marketing_consent = 1, newsletter_confirm_token = NULL, newsletter_subscribed_at = ?, updated_at = ?
        WHERE id = ?
      `).bind(now, now, id).run();

      const updated = await db.prepare('SELECT * FROM email_audience WHERE id = ?').bind(id).first();
      return json({ ok: true, record: updated });
    }

    if (action === 'unsubscribe') {
      await db.prepare(`
        UPDATE email_audience 
        SET newsletter_status = 'unsubscribed', marketing_consent = 0, newsletter_confirm_token = NULL, updated_at = ?
        WHERE id = ?
      `).bind(now, id).run();

      const updated = await db.prepare('SELECT * FROM email_audience WHERE id = ?').bind(id).first();
      return json({ ok: true, record: updated });
    }

    return json({ error: 'Ação inválida.' }, 400);
  } catch (err) {
    const status = ['Não autenticado.', 'Sessão inválida.', 'Acesso negado.'].includes(err.message) ? 401 : 500;
    return json({ error: err.message || 'Erro ao executar ação no D1.' }, status);
  }
}
