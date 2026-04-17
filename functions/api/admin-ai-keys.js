import { requireAdmin, json } from './_email-audience.js';
import { queryAll, execute } from './_db.js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const results = await queryAll(
      db,
      `SELECT id, provider, key_value, status, usage_count, quota_limit, last_used_at, last_error_msg, created_at, updated_at
       FROM ai_keys
       ORDER BY updated_at DESC`,
    );
    return json({ success: true, data: results });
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
    const provider = String(body?.provider || '').trim().toLowerCase();
    const keyValue = String(body?.key_value || '').trim();
    const quotaLimitRaw = Number(body?.quota_limit);
    const hasIsActive = Object.prototype.hasOwnProperty.call(body || {}, 'is_active');

    if (id) {
      if (hasIsActive) {
        const nextStatus = Number(body.is_active) === 1 ? 'active' : 'inactive';
        await execute(db, 'UPDATE ai_keys SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [nextStatus, id]);
      } else {
        const updates = [];
        const params = [];

        if (provider) {
          updates.push('provider = ?');
          params.push(provider);
        }
        if (keyValue) {
          updates.push('key_value = ?');
          params.push(keyValue);
        }
        if (Number.isFinite(quotaLimitRaw) && quotaLimitRaw > 0) {
          updates.push('quota_limit = ?');
          params.push(Math.floor(quotaLimitRaw));
        }

        if (!updates.length) {
          return json({ success: false, error: 'Nenhum campo valido para atualizar.' }, 400);
        }

        updates.push('updated_at = CURRENT_TIMESTAMP');
        await execute(db, `UPDATE ai_keys SET ${updates.join(', ')} WHERE id = ?`, [...params, id]);
      }
    } else {
      if (!keyValue) return json({ success: false, error: 'key_value obrigatorio.' }, 400);
      const newId = crypto.randomUUID();
      const safeProvider = provider || 'gemini';
      const safeQuota = Number.isFinite(quotaLimitRaw) && quotaLimitRaw > 0 ? Math.floor(quotaLimitRaw) : 1500;
      await execute(
        db,
        'INSERT INTO ai_keys (id, provider, key_value, status, usage_count, quota_limit) VALUES (?, ?, ?, ?, 0, ?)',
        [newId, safeProvider, keyValue, 'active', safeQuota],
      );
    }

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
    const id = url.searchParams.get('id');
    if (!id) return json({ error: 'ID is required' }, 400);

    await db.prepare("DELETE FROM ai_keys WHERE id=?").bind(id).run();
    return json({ success: true });
  } catch (error) {
    return json({ success: false, error: error.message }, 500);
  }
}
