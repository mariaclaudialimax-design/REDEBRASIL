
import { json } from './_email-audience.js';

export async function onRequestGet(context) {
  const { env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB connection missing' }, 500);

  try {
    const settings = await db.prepare('SELECT ai_correct_titles, ai_auto_category, ai_caption_jokes, ai_eco_mode FROM settings WHERE id = ?').bind('global').first();
    return json({ success: true, settings: settings || {} });
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}

export async function onRequestPost(context) {
  try {
    const { env, request } = context;
    const db = env.DB;
    if (!db) return json({ error: 'DB connection missing' }, 500);

    const body = await request.json();

    const fields = {
      ai_correct_titles: body?.ai_correct_titles ? 1 : 0,
      ai_auto_category: body?.ai_auto_category ? 1 : 0,
      ai_caption_jokes: body?.ai_caption_jokes ? 1 : 0,
      ai_eco_mode: body?.ai_eco_mode ? 1 : 0,
    };

    const sql = `
        INSERT INTO settings (id, ai_correct_titles, ai_auto_category, ai_caption_jokes, ai_eco_mode)
        VALUES ('global', ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET 
            ai_correct_titles = excluded.ai_correct_titles,
            ai_auto_category = excluded.ai_auto_category,
            ai_caption_jokes = excluded.ai_caption_jokes,
            ai_eco_mode = excluded.ai_eco_mode,
            updated_at = CURRENT_TIMESTAMP
    `;

    await db.prepare(sql).bind(
        fields.ai_correct_titles,
        fields.ai_auto_category,
        fields.ai_caption_jokes,
        fields.ai_eco_mode
    ).run();

    return json({
      success: true,
      saved: fields
    });
  } catch (err) {
    return json({ error: err?.message || 'Erro interno ao salvar configuração IA no D1.' }, 500);
  }
}
