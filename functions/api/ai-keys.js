
import { json } from './_email-audience.js';

export async function onRequestGet(context) {
  const { env } = context;
  const db = env.DB;
  if (!db) return json({ error: 'DB connection missing' }, 500);

  try {
    const { results } = await db.prepare('SELECT id, provider, status, usage_count, quota_limit, last_used_at, created_at FROM ai_keys ORDER BY created_at DESC').all();
    return json({ success: true, keys: results || [] });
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
    const provider = String(body?.provider || 'gemini').trim().toLowerCase();
    const keyValue = String(body?.key_value || '').trim();
    const quotaLimit = Number(body?.quota_limit || 1500);

    if (!keyValue) {
      return json({ error: 'Informe o valor da chave.' }, 400);
    }

    const id = crypto.randomUUID();
    const safeQuota = Number.isFinite(quotaLimit) && quotaLimit > 0 ? Math.floor(quotaLimit) : 1500;

    await db.prepare(`
      INSERT INTO ai_keys (id, provider, key_value, quota_limit, status)
      VALUES (?, ?, ?, ?, 'active')
    `).bind(id, provider, keyValue, safeQuota).run();

    return json({ 
      success: true, 
      key: { id, provider, status: 'active', usage_count: 0, quota_limit: safeQuota } 
    });
  } catch (err) {
    return json({ error: err?.message || 'Erro interno ao salvar chave IA.' }, 500);
  }
}

export async function onRequestDelete(context) {
    const { env, request } = context;
    const db = env.DB;
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    
    if (!id) return json({ error: 'ID missing' }, 400);
    
    try {
        await db.prepare('DELETE FROM ai_keys WHERE id = ?').bind(id).run();
        return json({ success: true });
    } catch(err) {
        return json({ error: err.message }, 500);
    }
}
