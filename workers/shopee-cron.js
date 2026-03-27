// Cloudflare Worker separado para cron trigger
// Deploy: npx wrangler deploy --name shopee-reconcile-cron
// Configurar cron no Cloudflare Dashboard > Workers > Triggers > Cron

export default {
  // Executado pelo cron trigger
  async scheduled(event, env, ctx) {
    let reconcileUrl = (env.APP_URL || 'https://redebrasilofertas.com.br').trim();
    if (reconcileUrl.endsWith('/')) reconcileUrl = reconcileUrl.slice(0, -1);
    
    console.log(`[Cron] Pulse check: ${reconcileUrl}`);
    
    try {
      // 1. Chamar o Auto-Minerador (Ofertas Automáticas + Autopost)
      // Ele verifica o intervalo internamente via DB
      const minerRes = await fetch(`${reconcileUrl}/api/shopee-auto-miner`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Cron-Secret': env.CRON_SECRET || 'shopee-cron-2024' }
      });
      const minerData = await minerRes.json();
      console.log('[Cron] Miner Bot:', JSON.stringify(minerData));

      // 2. Chamar Reconciliação de Pedidos (CAPI/Purchase)
      // Executa toda hora (o Cron Trigger do Cloudflare já cuida desse ritmo padrão)
      const reconRes = await fetch(`${reconcileUrl}/api/shopee-reconcile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Cron-Secret': env.CRON_SECRET || 'shopee-cron-2024' }
      });
      const reconData = await reconRes.json();
      console.log('[Cron] CAPI Reconcile:', JSON.stringify(reconData));
      
    } catch (err) {
      console.error('[Cron] Failed:', err.message);
    }
  }
};
