// Cloudflare Worker separado para cron trigger
// Deploy: npx wrangler deploy --config workers/wrangler.toml

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runScheduledTasks(env, 'auto'));
  },

  // Teste manual:
  // /?task=all | /?task=miner | /?task=analytics | /?task=alerts | /?task=queue
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const task = url.searchParams.get('task') || 'all';
    ctx.waitUntil(runScheduledTasks(env, task));
    return new Response(JSON.stringify({ status: 'triggered', task, time: new Date().toISOString() }), {
      headers: { 'Content-Type': 'application/json' },
    });
  },
};

const MINER_STAGGER_MS = 1500;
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

  const shouldRunMiner = mode === 'all' || mode === 'miner' || mode === 'auto';
  const shouldRunAmazonMiner = mode === 'all' || mode === 'amazon' || mode === 'miner' || mode === 'auto';
  const shouldRunMagaluMiner = mode === 'all' || mode === 'magalu' || mode === 'miner' || mode === 'auto';
  const shouldRunAwinMiner = mode === 'all' || mode === 'awin' || (mode === 'auto' && minute % 10 === 0);
  const shouldRunAwinTransactions = mode === 'all' || mode === 'awin-transactions' || (mode === 'auto' && minute % 15 === 5);
  const shouldRunDispatchQueue = mode === 'all' || mode === 'queue' || mode === 'auto';
  const shouldRunRollup = mode === 'all' || mode === 'analytics' || (mode === 'auto' && minute % 5 === 0);
  const shouldRunAlerts = mode === 'all' || mode === 'alerts' || (mode === 'auto' && minute % 30 === 5);

  const minerTasks = [];
  const supportTasks = [];

  if (shouldRunMiner) minerTasks.push({ label: 'shopee', run: (signal) => runMiner(env, appUrl, signal) });
  if (shouldRunMagaluMiner) minerTasks.push({ label: 'magalu', run: (signal) => runMagaluMiner(env, appUrl, signal) });
  if (shouldRunAmazonMiner) minerTasks.push({ label: 'amazon', run: (signal) => runAmazonMiner(env, appUrl, signal) });
  if (shouldRunAwinMiner) minerTasks.push({ label: 'awin', run: (signal) => runAwinMiner(env, appUrl, signal) });

  if (shouldRunDispatchQueue) supportTasks.push({ label: 'dispatch-queue', run: (signal) => runDispatchQueue(env, appUrl, signal) });
  if (shouldRunAwinTransactions) supportTasks.push({ label: 'awin-transactions', run: (signal) => runAwinTransactions(env, appUrl, signal) });
  if (shouldRunRollup) supportTasks.push({ label: 'analytics-rollup', run: (signal) => runAnalyticsRollup(env, appUrl, signal) });
  if (shouldRunAlerts) supportTasks.push({ label: 'analytics-alerts', run: (signal) => runAnalyticsAlerts(env, appUrl, signal) });

  await runTaskWave(minerTasks, { staggerMs: MINER_STAGGER_MS, timeoutMs: MINER_TIMEOUT_MS });
  await runTaskSequence(supportTasks, { timeoutMs: SUPPORT_TIMEOUT_MS });
}

async function runTaskSequence(tasks = [], options = {}) {
  if (!Array.isArray(tasks) || !tasks.length) return;

  for (const task of tasks) {
    await runTaskWithTimeout(task, options.timeoutMs || SUPPORT_TIMEOUT_MS);
  }
}

async function runTaskWave(tasks = [], options = {}) {
  if (!Array.isArray(tasks) || !tasks.length) return;

  const staggerMs = Math.max(0, Number(options.staggerMs) || 0);
  const timeoutMs = Math.max(1000, Number(options.timeoutMs) || MINER_TIMEOUT_MS);

  await Promise.allSettled(
    tasks.map((task, index) =>
      delay(index * staggerMs).then(() => runTaskWithTimeout(task, timeoutMs)),
    ),
  );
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

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(ms) || 0)));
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

async function runAwinMiner(env, appUrl, signal) {
  console.log(`[Cron] Disparando minerador AWIN: ${appUrl}`);
  try {
    const response = await fetch(`${appUrl}/api/awin-auto-miner?dispatch=0`, {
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
