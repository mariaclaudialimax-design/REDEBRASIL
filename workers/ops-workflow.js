import { WorkflowEntrypoint } from 'cloudflare:workers';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function normalizeMode(mode) {
  const value = String(mode || '').trim().toLowerCase();
  if (['all', 'miners', 'support'].includes(value)) return value;
  return 'all';
}

function buildAuthHeaders(env) {
  const token = String(env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '').trim();
  return {
    'content-type': 'application/json',
    'x-internal-token': token,
    'x-cron-secret': token,
  };
}

async function callInternalApi(env, path, body = null) {
  const appUrl = String(env.APP_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
  const response = await fetch(`${appUrl}${path}`, {
    method: 'POST',
    headers: buildAuthHeaders(env),
    body: body ? JSON.stringify(body) : null,
  });
  const text = await response.text().catch(() => '');
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} @ ${path}: ${text.slice(0, 220)}`);
  }
  return {
    ok: true,
    status: response.status,
    path,
    preview: text.slice(0, 220),
  };
}

export class RedeBrasilOpsWorkflow extends WorkflowEntrypoint {
  async run(event, step) {
    const payload = event.payload || {};
    const mode = normalizeMode(payload.mode);
    const summary = {
      mode,
      started_at: new Date().toISOString(),
      steps: [],
    };

    const runMiners = mode === 'all' || mode === 'miners';
    const runSupport = mode === 'all' || mode === 'support';

    if (runMiners) {
      summary.steps.push(await step.do('miner-shopee', async () => callInternalApi(this.env, '/api/shopee-auto-miner?dispatch=0')));
      summary.steps.push(await step.do('miner-amazon', async () => callInternalApi(this.env, '/api/amazon-auto-miner?dispatch=0')));
      summary.steps.push(await step.do('miner-magalu', async () => callInternalApi(this.env, '/api/magalu-auto-miner?dispatch=0')));
      summary.steps.push(await step.do('miner-awin', async () => callInternalApi(this.env, '/api/awin-auto-miner?dispatch=0&products=1')));
    }

    if (runSupport) {
      summary.steps.push(await step.do('shopee-reconcile', async () => callInternalApi(this.env, '/api/shopee-reconcile')));
      summary.steps.push(await step.do('rehost-images', async () => callInternalApi(this.env, '/api/rehost-images?limit=200')));
      summary.steps.push(await step.do('dispatch-queue', async () => callInternalApi(this.env, '/api/process-dispatch-queue?limit=24&light=1')));
      summary.steps.push(await step.do('track-forward-queue', async () => callInternalApi(this.env, '/api/process-track-forward-queue?limit=80')));
      summary.steps.push(await step.do('analytics-rollup', async () => callInternalApi(this.env, '/api/analytics-rollup?days=30')));
      summary.steps.push(await step.do('analytics-alerts', async () => callInternalApi(this.env, '/api/analytics-alerts')));
    }

    summary.finished_at = new Date().toISOString();
    return summary;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return json({ ok: true, worker: 'redebrasil-ops-workflow' });
    }

    if (url.pathname === '/run') {
      const mode = normalizeMode(url.searchParams.get('mode') || 'all');
      const instance = await env.OPS_WORKFLOW.create({
        params: { mode, source: 'manual' },
      });
      return json({ ok: true, instance_id: instance.id, mode });
    }

    if (url.pathname === '/status') {
      const id = String(url.searchParams.get('id') || '').trim();
      if (!id) return json({ ok: false, error: 'id is required' }, 400);
      const instance = await env.OPS_WORKFLOW.get(id);
      return json({ ok: true, status: await instance.status() });
    }

    return json({
      ok: true,
      message: 'Use /run?mode=all|miners|support and /status?id=<instance_id>',
    });
  },
};
