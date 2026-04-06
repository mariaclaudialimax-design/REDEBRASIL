import { createClient } from '@supabase/supabase-js';

const AUTOMATION_FALLBACK_ROUTES = [
  { id: 'shopee_bot', path: '/api/shopee-auto-miner?dispatch=0' },
  { id: 'amazon_bot', path: '/api/amazon-auto-miner?dispatch=0' },
  { id: 'magalu_bot', path: '/api/magalu-auto-miner?dispatch=0' },
  { id: 'awin_bot', path: '/api/awin-auto-miner?dispatch=0' },
];

const AUTOMATION_SWEEP_INTERVAL_MS = 60 * 1000;
const AUTOMATION_OVERDUE_GRACE_MS = 90 * 1000;

let lastAutomationSweepAt = 0;
const automationKickState = new Map();

export async function maybeKickOverdueAutomations(context) {
  const now = Date.now();
  if (now - lastAutomationSweepAt < AUTOMATION_SWEEP_INTERVAL_MS) return;
  lastAutomationSweepAt = now;

  const { env, request } = context;
  if (!env?.SUPABASE_URL || !env?.SUPABASE_SERVICE_KEY || !env?.CRON_SECRET) return;

  const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const botIds = AUTOMATION_FALLBACK_ROUTES.map((entry) => entry.id);
  const { data, error } = await admin
    .from('automation_settings')
    .select('id,last_run,interval_min,is_active')
    .in('id', botIds);

  if (error || !Array.isArray(data)) return;

  const baseUrl = new URL(request.url).origin;
  const overdueRoutes = data
    .filter((bot) => {
      if (!bot?.is_active) return false;
      const intervalMs = Math.max(1, Number(bot.interval_min || 0)) * 60 * 1000;
      const lastRunMs = new Date(bot.last_run || 0).getTime();
      if (now - lastRunMs < intervalMs + AUTOMATION_OVERDUE_GRACE_MS) return false;

      const lastKickAt = automationKickState.get(bot.id) || 0;
      return now - lastKickAt >= Math.max(intervalMs, AUTOMATION_SWEEP_INTERVAL_MS);
    })
    .sort((a, b) => {
      const overdueA = now - new Date(a.last_run || 0).getTime();
      const overdueB = now - new Date(b.last_run || 0).getTime();
      return overdueB - overdueA;
    })
    .map((bot) => {
      automationKickState.set(bot.id, now);
      return AUTOMATION_FALLBACK_ROUTES.find((entry) => entry.id === bot.id);
    })
    .filter(Boolean)
    .slice(0, 1);

  if (!overdueRoutes.length) return;

  const triggerPromise = Promise.allSettled(
    overdueRoutes.map((route) =>
      fetch(`${baseUrl}${route.path}`, {
        method: 'POST',
        headers: { 'x-cron-secret': env.CRON_SECRET },
      }),
    ),
  );

  if (typeof context.waitUntil === 'function') {
    context.waitUntil(triggerPromise);
    return;
  }

  await triggerPromise;
}
