// Cloudflare Worker separado para cron trigger
// Deploy: npx wrangler deploy --config workers/wrangler.toml

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runScheduledTasks(env, 'auto'));
  },

  // Teste manual:
  // /?task=all | /?task=miner | /?task=analytics | /?task=alerts | /?task=queue | /?task=tracking | /?task=coupons | /?task=whatsapp-pool | /?task=seo
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const task = url.searchParams.get('task') || 'all';
    ctx.waitUntil(runScheduledTasks(env, task));
    return new Response(JSON.stringify({ status: 'triggered', task, time: new Date().toISOString() }), {
      headers: { 'Content-Type': 'application/json' },
    });
  },
};

const MINER_TIMEOUT_MS = 40000;
const SUPPORT_TIMEOUT_MS = 20000;

async function runScheduledTasks(env, mode = 'auto') {
  const automationPaused = String(env.PAUSE_AUTOMATION_TASKS || '').trim() === '1';
  if (automationPaused && mode === 'auto') {
    console.log('[Cron] Automatic automation tasks paused by PAUSE_AUTOMATION_TASKS=1');
    return;
  }

  const appUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').trim().replace(/\/$/, '');
  const minute = new Date().getUTCMinutes();
  const hour = new Date().getUTCHours();

  const shouldRunMiner = mode === 'all' || mode === 'miner' || mode === 'auto';
  const shouldRunAmazonMiner = mode === 'all' || mode === 'amazon' || mode === 'miner' || mode === 'auto';
  const shouldRunAwinMiner = mode === 'all' || mode === 'awin' || mode === 'miner' || mode === 'auto';
  const shouldRunAwinTransactions = mode === 'all' || mode === 'awin-transactions' || (mode === 'auto' && minute % 15 === 5);
  const shouldRunShopeeConversions = mode === 'all' || mode === 'conversions' || mode === 'shopee-conversions' || (mode === 'auto' && minute % 15 === 10);
  const shouldRunCouponsSync = mode === 'all' || mode === 'coupons' || mode === 'coupon-sync' || (mode === 'auto' && minute % 15 === 12);
  const shouldRunDispatchQueue = mode === 'all' || mode === 'queue' || mode === 'auto';
  const shouldRunTrackForwardQueue = mode === 'all' || mode === 'tracking' || mode === 'auto';
  const shouldRunRollup = mode === 'all' || mode === 'analytics' || (mode === 'auto' && minute % 5 === 0);
  const shouldRunAlerts = mode === 'all' || mode === 'alerts' || (mode === 'auto' && minute % 30 === 5);
  const shouldRunWhatsappGeneralPool = mode === 'all' || mode === 'whatsapp-pool' || (mode === 'auto' && hour === 6 && minute === 30);
  const shouldRunSeoAutopilot = mode === 'all' || mode === 'seo' || mode === 'auto';
  const shouldRunCategoryBackfill = mode === 'all' || mode === 'category-backfill' || (mode === 'auto' && minute % 2 === 1);

  const minerTasks = [];
  const supportTasks = [];

  if (shouldRunMiner) minerTasks.push({ label: 'shopee', run: (signal) => runMiner(env, appUrl, signal) });
  if (shouldRunAmazonMiner) minerTasks.push({ label: 'amazon', run: (signal) => runAmazonMiner(env, appUrl, signal) });
  if (shouldRunMiner) minerTasks.push({ label: 'magalu', run: (signal) => runMagaluMiner(env, appUrl, signal) });
  if (shouldRunAwinMiner) {
    minerTasks.push({ label: 'awin', run: (signal) => runAwinMiner(env, appUrl, signal, '1') });
  }

  if (shouldRunDispatchQueue) supportTasks.push({ label: 'dispatch-queue', run: (signal) => runDispatchQueue(env, appUrl, signal) });
  if (shouldRunTrackForwardQueue) supportTasks.push({ label: 'track-forward-queue', run: (signal) => runTrackForwardQueue(env, appUrl, signal) });
  if (shouldRunAwinTransactions) supportTasks.push({ label: 'awin-transactions', run: (signal) => runAwinTransactions(env, appUrl, signal) });
  if (shouldRunShopeeConversions) supportTasks.push({ label: 'shopee-reconcile', run: (signal) => runShopeeReconcile(env, appUrl, signal) });
  if (shouldRunCouponsSync) supportTasks.push({ label: 'coupons-sync', run: (signal) => runCouponsSync(env, appUrl, signal) });
  if (shouldRunRollup) supportTasks.push({ label: 'analytics-rollup', run: (signal) => runAnalyticsRollup(env, appUrl, signal) });
  if (shouldRunAlerts) supportTasks.push({ label: 'analytics-alerts', run: (signal) => runAnalyticsAlerts(env, appUrl, signal) });
  if (shouldRunWhatsappGeneralPool) supportTasks.push({ label: 'whatsapp-general-pool', run: (signal) => runWhatsappGeneralPool(env, appUrl, signal) });
  if (shouldRunSeoAutopilot) supportTasks.push({ label: 'seo-autopilot', run: (signal) => runSeoAutopilot(env, appUrl, signal) });
  if (shouldRunCategoryBackfill) supportTasks.push({ label: 'category-backfill-autopilot', run: (signal) => runCategoryBackfillAutopilot(env, appUrl, signal) });

  // Executar mineradores em paralelo para maximizar throughput (Equalização)
  await Promise.allSettled(minerTasks.map(task => runTaskWithTimeout(task, MINER_TIMEOUT_MS)));
  
  // Tarefas de suporte continuam sequenciais para evitar concorrência no D1/Dispatch
  await runTaskSequence(supportTasks, { timeoutMs: SUPPORT_TIMEOUT_MS });
}

async function runTaskSequence(tasks = [], options = {}) {
  if (!Array.isArray(tasks) || !tasks.length) return;

  for (const task of tasks) {
    await runTaskWithTimeout(task, options.timeoutMs || SUPPORT_TIMEOUT_MS);
  }
}

async function runTaskWithTimeout(task, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(`${task.label || 'task'} timed out`), timeoutMs);

  try {
    await task.run(controller.signal);
  } catch (error) {
    console.error(`[Cron] Task failure (${task.label || 'unknown'}):`, error?.message || error || 'unknown');
  } finally {
    clearTimeout(timer);
  }
}

async function runMiner(env, appUrl, signal) {
  console.log(`[Cron] Disparando minerador: ${appUrl}`);
  try {
    const response = await fetch(`${appUrl}/api/shopee-auto-miner?dispatch=0`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': env.CRON_SECRET || '',
      },
      signal,
    });
    const text = await response.text();
    console.log('[Cron] Miner resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no minerador:', error.message);
  }
}

async function runAwinMiner(env, appUrl, signal, products = '0') {
  console.log(`[Cron] Disparando minerador AWIN: ${appUrl} (products=${products})`);
  try {
    const response = await fetch(`${appUrl}/api/awin-auto-miner?dispatch=0&products=${products}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': env.CRON_SECRET || '',
      },
      signal,
    });
    const text = await response.text();
    console.log('[Cron] Miner Awin resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no minerador AWIN:', error.message);
  }
}

async function runAmazonMiner(env, appUrl, signal) {
  console.log(`[Cron] Disparando minerador Amazon: ${appUrl}`);
  try {
    const response = await fetch(`${appUrl}/api/amazon-auto-miner?dispatch=0`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': env.CRON_SECRET || '',
      },
      signal,
    });
    const text = await response.text();
    console.log('[Cron] Miner Amazon resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no minerador Amazon:', error.message);
  }
}

async function runMagaluMiner(env, appUrl, signal) {
  console.log(`[Cron] Disparando minerador Magalu: ${appUrl}`);
  try {
    const response = await fetch(`${appUrl}/api/magalu-auto-miner?dispatch=0`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': env.CRON_SECRET || '',
      },
      signal,
    });
    const text = await response.text();
    console.log('[Cron] Miner Magalu resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no minerador Magalu:', error.message);
  }
}

async function runAwinTransactions(env, appUrl, signal) {
  console.log(`[Cron] Disparando sync de transacoes AWIN: ${appUrl}`);
  try {
    const response = await fetch(`${appUrl}/api/awin-transactions-sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': env.CRON_SECRET || '',
      },
      signal,
    });
    const text = await response.text();
    console.log('[Cron] Sync transacoes AWIN resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no sync de transacoes AWIN:', error.message);
  }
}

async function runShopeeReconcile(env, appUrl, signal) {
  console.log(`[Cron] Disparando reconcile de conversoes Shopee: ${appUrl}`);
  try {
    const response = await fetch(`${appUrl}/api/shopee-reconcile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': env.CRON_SECRET || '',
      },
      signal,
    });
    const text = await response.text();
    console.log('[Cron] Shopee reconcile resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no reconcile Shopee:', error.message);
  }
}

async function runCouponsSync(env, appUrl, signal) {
  console.log('[Cron] Disparando sync de cupons');
  try {
    const response = await fetch(`${appUrl}/api/coupons-sync?product_limit=600`, {
      method: 'POST',
      headers: {
        'x-internal-token': env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '',
      },
      signal,
    });
    const text = await response.text();
    console.log('[Cron] Coupons sync resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no sync de cupons:', error.message);
  }
}

async function runAnalyticsRollup(env, appUrl, signal) {
  console.log('[Cron] Disparando analytics rollup');
  try {
    const response = await fetch(`${appUrl}/api/analytics-rollup?days=30`, {
      method: 'POST',
      headers: {
        'x-internal-token': env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '',
      },
      signal,
    });
    const text = await response.text();
    console.log('[Cron] Rollup resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no rollup:', error.message);
  }
}

async function runDispatchQueue(env, appUrl, signal) {
  console.log('[Cron] Disparando processamento da fila de dispatch');
  try {
    const response = await fetch(`${appUrl}/api/process-dispatch-queue?limit=24&light=1`, {
      method: 'POST',
      headers: {
        'x-internal-token': env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '',
      },
      signal,
    });
    const text = await response.text();
    console.log('[Cron] Fila resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro na fila de dispatch:', error.message);
  }
}

async function runTrackForwardQueue(env, appUrl, signal) {
  console.log('[Cron] Disparando processamento da fila de tracking forward');
  try {
    const response = await fetch(`${appUrl}/api/process-track-forward-queue?limit=80`, {
      method: 'POST',
      headers: {
        'x-internal-token': env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '',
      },
      signal,
    });
    const text = await response.text();
    console.log('[Cron] Tracking forward resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro na fila de tracking forward:', error.message);
  }
}

async function runAnalyticsAlerts(env, appUrl, signal) {
  console.log('[Cron] Disparando analytics alerts');
  try {
    const response = await fetch(`${appUrl}/api/analytics-alerts`, {
      method: 'POST',
      headers: {
        'x-internal-token': env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '',
      },
      signal,
    });
    const text = await response.text();
    console.log('[Cron] Alerts resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro nos alerts:', error.message);
  }
}

async function runWhatsappGeneralPool(env, appUrl, signal) {
  console.log('[Cron] Verificando capacidade do pool geral WhatsApp');
  try {
    const response = await fetch(`${appUrl}/api/whatsapp-general-pool-maintenance`, {
      method: 'POST',
      headers: {
        'x-internal-token': env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '',
      },
      signal,
    });
    const text = await response.text();
    console.log('[Cron] Pool geral resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no pool geral WhatsApp:', error.message);
  }
}

async function runSeoAutopilot(env, appUrl, signal) {
  console.log('[Cron] Disparando SEO autopilot (enqueue + process)');
  try {
    const response = await fetch(`${appUrl}/api/process-product-seo-queue?auto_enqueue=1&enqueue_limit=1200&batch_size=300&only_missing=1`, {
      method: 'POST',
      headers: {
        'x-internal-token': env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '',
      },
      signal,
    });
    const text = await response.text();
    console.log('[Cron] SEO autopilot resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no SEO autopilot:', error.message);
  }
}

async function runCategoryBackfillAutopilot(env, appUrl, signal) {
  const kv = env.CACHE_KV;
  const kvKey = 'category_backfill_offset_v1';
  let offset = 0;

  try {
    const raw = kv ? await kv.get(kvKey) : null;
    const parsed = Number(raw || 0);
    offset = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    offset = 0;
  }

  console.log(`[Cron] Category backfill autopilot offset=${offset}`);
  try {
    const response = await fetch(`${appUrl}/api/ai-backfill-categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        limit: 200,
        offset,
        scan_mode: 'audit',
        force: false,
        force_ai: false,
      }),
      signal,
    });

    const text = await response.text();
    console.log('[Cron] Category backfill resposta:', text);

    if (!response.ok) return;

    let payload = null;
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
    if (!payload) return;

    const nextOffset = payload.has_more ? Number(payload.next_offset || 0) : 0;
    if (kv) {
      await kv.put(kvKey, String(Number.isFinite(nextOffset) ? nextOffset : 0), { expirationTtl: 30 * 24 * 60 * 60 });
    }
  } catch (error) {
    console.error('[Cron] Erro no category backfill autopilot:', error.message);
  }
}
