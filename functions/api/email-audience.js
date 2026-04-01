import { json, upsertEmailAudience } from './_email-audience.js';

export async function onRequestPost(context) {
  try {
    const body = await context.request.json().catch(() => ({}));
    const record = await upsertEmailAudience(context.env, body || {});

    return json({ ok: true, record });
  } catch (err) {
    console.error('email-audience error:', err);
    return json({ error: err.message || 'Erro ao atualizar audiência.' }, 500);
  }
}
