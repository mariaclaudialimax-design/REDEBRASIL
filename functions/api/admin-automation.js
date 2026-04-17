import { requireAdmin, json } from './_email-audience.js';
import { execute, queryAll, queryOne } from './_db.js';

const ALLOWED_COLUMNS = new Set([
  'is_active',
  'interval_min',
  'min_commission',
  'categories',
  'post_whatsapp',
  'post_telegram',
  'last_run',
  'current_page',
  'updated_at',
]);

function normalizeValue(key, value) {
  if (key === 'categories') {
    if (Array.isArray(value)) return JSON.stringify(value);
    if (typeof value === 'string') return value;
    return JSON.stringify([]);
  }
  if (key === 'is_active' || key === 'post_whatsapp' || key === 'post_telegram') {
    return Number(Boolean(value));
  }
  if (key === 'interval_min' || key === 'current_page') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0;
  }
  if (key === 'min_commission') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return value ?? null;
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const rows = await queryAll(db, 'SELECT * FROM automation_settings ORDER BY updated_at DESC');
    return json({ success: true, data: rows || [] });
  } catch (error) {
    return json({ success: false, error: error.message }, 500);
  }
}

export async function onRequestPost(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const body = await request.json();
    const id = String(body?.id || '').trim();
    if (!id) return json({ success: false, error: 'id obrigatorio.' }, 400);

    const existing = await queryOne(db, 'SELECT id FROM automation_settings WHERE id = ?', [id]);
    if (!existing) {
      await execute(
        db,
        'INSERT INTO automation_settings (id, is_active, interval_min, min_commission, categories, post_whatsapp, post_telegram, updated_at) VALUES (?, 0, 10, 0, ?, 0, 0, CURRENT_TIMESTAMP)',
        [id, JSON.stringify([])],
      );
    }

    const fields = Object.entries(body || {}).filter(([key]) => key !== 'id' && ALLOWED_COLUMNS.has(key));
    if (!fields.length) return json({ success: true });

    const setParts = [];
    const values = [];
    for (const [key, rawValue] of fields) {
      setParts.push(`${key} = ?`);
      values.push(normalizeValue(key, rawValue));
    }
    if (!fields.some(([key]) => key === 'updated_at')) {
      setParts.push('updated_at = CURRENT_TIMESTAMP');
    }

    await execute(
      db,
      `UPDATE automation_settings SET ${setParts.join(', ')} WHERE id = ?`,
      [...values, id],
    );

    return json({ success: true });
  } catch (error) {
    return json({ success: false, error: error.message }, 500);
  }
}

export async function onRequestDelete(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const url = new URL(request.url);
    const id = String(url.searchParams.get('id') || '').trim();
    if (!id) return json({ success: false, error: 'id obrigatorio.' }, 400);
    await execute(db, 'DELETE FROM automation_settings WHERE id = ?', [id]);
    return json({ success: true });
  } catch (error) {
    return json({ success: false, error: error.message }, 500);
  }
}
