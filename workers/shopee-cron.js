// Cloudflare Worker separado para cron trigger
// Deploy: npx wrangler deploy --name shopee-reconcile-cron workers/shopee-cron.js

export default {
  // Executado pelo cron trigger (agendamento automático)
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runMiner(env));
  },

  // Handler HTTP: permite testar o disparo manualmente via browser/curl
  async fetch(request, env, ctx) {
    ctx.waitUntil(runMiner(env));
    return new Response(JSON.stringify({ status: 'triggered', time: new Date().toISOString() }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }
};

async function runMiner(env) {
  let reconcileUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').trim().replace(/\/$/, '');
  console.log(`[Cron] Disparando minerador: ${reconcileUrl}`);

  try {
    const minerRes = await fetch(`${reconcileUrl}/api/shopee-auto-miner`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': env.CRON_SECRET || 'shopee-cron-2024'
      }
    });
    const minerData = await minerRes.json();
    console.log('[Cron] Miner resultado:', JSON.stringify(minerData));
  } catch (err) {
    console.error('[Cron] Erro no minerador:', err.message);
  }
}
