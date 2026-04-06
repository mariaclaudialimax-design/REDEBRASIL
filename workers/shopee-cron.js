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

  if (shouldRunMiner) minerTasks.push({ label: 'shopee', run: () => runMiner(env, appUrl) });
  if (shouldRunMagaluMiner) minerTasks.push({ label: 'magalu', run: () => runMagaluMiner(env, appUrl) });
  if (shouldRunAmazonMiner) minerTasks.push({ label: 'amazon', run: () => runAmazonMiner(env, appUrl) });
  if (shouldRunAwinMiner) minerTasks.push({ label: 'awin', run: () => runAwinMiner(env, appUrl) });

  if (shouldRunDispatchQueue) supportTasks.push({ label: 'dispatch-queue', run: () => runDispatchQueue(env, appUrl) });
  if (shouldRunAwinTransactions) supportTasks.push({ label: 'awin-transactions', run: () => runAwinTransactions(env, appUrl) });
  if (shouldRunRollup) supportTasks.push({ label: 'analytics-rollup', run: () => runAnalyticsRollup(env, appUrl) });
  if (shouldRunAlerts) supportTasks.push({ label: 'analytics-alerts', run: () => runAnalyticsAlerts(env, appUrl) });

  await runTaskGroup(minerTasks);
  await runTaskGroup(supportTasks);
}

async function runTaskGroup(tasks = []) {
  if (!Array.isArray(tasks) || !tasks.length) return;

  const results = await Promise.allSettled(
    tasks.map(async (task) => {
      await task.run();
      return task.label;
    }),
  );

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') return;
    const label = tasks[index]?.label || 'unknown';
    console.error(`[Cron] Task failure (${label}):`, result.reason?.message || result.reason || 'unknown');
  });
}

async function runMiner(env, appUrl) {
  console.log(`[Cron] Disparando minerador: ${appUrl}`);
  try {
    const response = await fetch(`${appUrl}/api/shopee-auto-miner?dispatch=0`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': env.CRON_SECRET || '',
      },
    });
    const text = await response.text();
    console.log('[Cron] Miner resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no minerador:', error.message);
  }
}

async function runAwinMiner(env, appUrl) {
  console.log(`[Cron] Disparando minerador AWIN: ${appUrl}`);
  try {
    const response = await fetch(`${appUrl}/api/awin-auto-miner?dispatch=0`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': env.CRON_SECRET || '',
      },
    });
    const text = await response.text();
    console.log('[Cron] Miner Awin resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no minerador AWIN:', error.message);
  }
}

async function runAmazonMiner(env, appUrl) {
  console.log(`[Cron] Disparando minerador Amazon: ${appUrl}`);
  try {
    const response = await fetch(`${appUrl}/api/amazon-auto-miner?dispatch=0`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': env.CRON_SECRET || '',
      },
    });
    const text = await response.text();
    console.log('[Cron] Miner Amazon resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no minerador Amazon:', error.message);
  }
}

async function runMagaluMiner(env, appUrl) {
  console.log(`[Cron] Disparando minerador Magalu: ${appUrl}`);
  try {
    const response = await fetch(`${appUrl}/api/magalu-auto-miner?dispatch=0`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': env.CRON_SECRET || '',
      },
    });
    const text = await response.text();
    console.log('[Cron] Miner Magalu resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no minerador Magalu:', error.message);
  }
}

async function runAwinTransactions(env, appUrl) {
  console.log(`[Cron] Disparando sync de transacoes AWIN: ${appUrl}`);
  try {
    const response = await fetch(`${appUrl}/api/awin-transactions-sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': env.CRON_SECRET || '',
      },
    });
    const text = await response.text();
    console.log('[Cron] Sync transacoes AWIN resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no sync de transacoes AWIN:', error.message);
  }
}

async function runAnalyticsRollup(env, appUrl) {
  console.log('[Cron] Disparando analytics rollup');
  try {
    const response = await fetch(`${appUrl}/api/analytics-rollup?days=30`, {
      method: 'POST',
      headers: {
        'x-internal-token': env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '',
      },
    });
    const text = await response.text();
    console.log('[Cron] Rollup resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro no rollup:', error.message);
  }
}

async function runDispatchQueue(env, appUrl) {
  console.log('[Cron] Disparando processamento da fila de dispatch');
  try {
    const response = await fetch(`${appUrl}/api/process-dispatch-queue?limit=24&light=1`, {
      method: 'POST',
      headers: {
        'x-internal-token': env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '',
      },
    });
    const text = await response.text();
    console.log('[Cron] Fila resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro na fila de dispatch:', error.message);
  }
}

async function runAnalyticsAlerts(env, appUrl) {
  console.log('[Cron] Disparando analytics alerts');
  try {
    const response = await fetch(`${appUrl}/api/analytics-alerts`, {
      method: 'POST',
      headers: {
        'x-internal-token': env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '',
      },
    });
    const text = await response.text();
    console.log('[Cron] Alerts resposta:', text);
  } catch (error) {
    console.error('[Cron] Erro nos alerts:', error.message);
  }
}
