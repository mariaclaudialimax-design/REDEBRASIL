import { requireAdmin, json } from './_email-audience.js';

function decodeCursor(raw) {
  const value = String(raw || '').trim();
  if (!value) return null;
  return value;
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ success: false, error: 'DB missing' }, 500);

  try {
    await requireAdmin(request, env);
    const url = new URL(request.url);
    const failedLimit = Math.min(200, Math.max(10, Number(url.searchParams.get('failed_limit') || 25) || 25));
    const logsLimit = Math.min(200, Math.max(10, Number(url.searchParams.get('logs_limit') || 40) || 40));
    const failedCursor = decodeCursor(url.searchParams.get('failed_cursor'));
    const logsCursor = decodeCursor(url.searchParams.get('logs_cursor'));

    const failedWhere = [`status = 'failed'`];
    const failedParams = [];
    if (failedCursor) {
      failedWhere.push(`COALESCE(updated_at, created_at) < ?`);
      failedParams.push(failedCursor);
    }
    const logsWhere = [];
    const logsParams = [];
    if (logsCursor) {
      logsWhere.push(`created_at < ?`);
      logsParams.push(logsCursor);
    }

    const [statusRes, oldestRes, failedRes, recentRes] = await Promise.all([
      db.prepare(`
        SELECT channel, status, COUNT(*) AS qty
        FROM whatsapp_dispatch_queue
        GROUP BY channel, status
        ORDER BY channel ASC, status ASC
      `).all(),
      db.prepare(`
        SELECT channel, MIN(created_at) AS oldest_pending
        FROM whatsapp_dispatch_queue
        WHERE status = 'pending'
        GROUP BY channel
      `).all(),
      db.prepare(`
        SELECT channel, target_ref, product_id, error_message, attempt_count, created_at, COALESCE(updated_at, created_at) AS sort_cursor
        FROM whatsapp_dispatch_queue
        WHERE ${failedWhere.join(' AND ')}
        ORDER BY COALESCE(updated_at, created_at) DESC
        LIMIT ?
      `).bind(...failedParams, failedLimit + 1).all(),
      db.prepare(`
        SELECT channel, status, target_ref, product_id, sent_at, created_at
        FROM whatsapp_dispatch_logs
        ${logsWhere.length ? `WHERE ${logsWhere.join(' AND ')}` : ''}
        ORDER BY created_at DESC
        LIMIT ?
      `).bind(...logsParams, logsLimit + 1).all(),
    ]);

    const failedRows = Array.isArray(failedRes.results) ? failedRes.results : [];
    const recentRows = Array.isArray(recentRes.results) ? recentRes.results : [];
    const failedHasMore = failedRows.length > failedLimit;
    const logsHasMore = recentRows.length > logsLimit;
    const failedItems = failedHasMore ? failedRows.slice(0, failedLimit) : failedRows;
    const recentLogs = logsHasMore ? recentRows.slice(0, logsLimit) : recentRows;
    const failedNextCursor = failedHasMore
      ? String(failedItems[failedItems.length - 1]?.sort_cursor || '')
      : null;
    const logsNextCursor = logsHasMore
      ? String(recentLogs[recentLogs.length - 1]?.created_at || '')
      : null;

    return json({
      success: true,
      by_status: statusRes.results || [],
      oldest_pending: oldestRes.results || [],
      failed_items: failedItems,
      failed_has_more: failedHasMore,
      failed_next_cursor: failedNextCursor,
      recent_logs: recentLogs,
      logs_has_more: logsHasMore,
      logs_next_cursor: logsNextCursor,
      generated_at: new Date().toISOString(),
    });
  } catch (error) {
    return json({ success: false, error: error.message }, 500);
  }
}
