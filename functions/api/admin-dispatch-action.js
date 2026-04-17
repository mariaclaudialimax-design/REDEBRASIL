import { requireAdmin, json } from './_email-audience.js';
import { runDispatchQueue } from './_dispatch-queue.js';

function normalizeStatuses(value) {
  const list = Array.isArray(value) ? value : [];
  const safe = list.map((item) => String(item || '').trim().toLowerCase()).filter(Boolean);
  return safe.length ? safe : ['failed'];
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ success: false, error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || '').trim();

    if (action === 'process_now') {
      const limit = Math.min(120, Math.max(1, Number(body?.limit || 40)));
      const summary = await runDispatchQueue(env, { limit, lightMode: true, forceMaintenance: true });
      return json({ success: true, action, summary });
    }

    if (action === 'retry_failed') {
      const result = await db.prepare(`
        UPDATE whatsapp_dispatch_queue
        SET status = 'pending',
            available_after = CURRENT_TIMESTAMP,
            error_message = NULL,
            updated_at = CURRENT_TIMESTAMP
        WHERE status = 'failed'
      `).run();
      return json({ success: true, action, retried: result?.meta?.changes || 0 });
    }

    if (action === 'clear_statuses') {
      const statuses = normalizeStatuses(body?.statuses);
      const placeholders = statuses.map(() => '?').join(',');
      const result = await db.prepare(`
        UPDATE whatsapp_dispatch_queue
        SET status = 'cancelled',
            error_message = 'Cancelado via painel admin',
            updated_at = CURRENT_TIMESTAMP
        WHERE status IN (${placeholders})
      `).bind(...statuses).run();
      return json({ success: true, action, statuses, cancelled: result?.meta?.changes || 0 });
    }

    return json({ success: false, error: `Ação inválida: ${action || 'vazia'}` }, 400);
  } catch (error) {
    return json({ success: false, error: error.message }, 500);
  }
}
