import { runWhatsappGeneralPoolMaintenance, verifyWhatsappPoolInternalToken } from './_whatsapp-general-pool.js';

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function parseOptionsFromRequest(request, env) {
  const url = new URL(request.url);
  const threshold = Number(url.searchParams.get('threshold') || env.WHATSAPP_GROUP_ROTATION_THRESHOLD || 0);
  const capacityLimit = Number(url.searchParams.get('capacity_limit') || env.WHATSAPP_GROUP_CAPACITY_LIMIT || 0);
  const initiatedBy = String(url.searchParams.get('by') || 'cron');
  return {
    threshold: Number.isFinite(threshold) && threshold > 0 ? threshold : undefined,
    capacityLimit: Number.isFinite(capacityLimit) && capacityLimit > 0 ? capacityLimit : undefined,
    initiatedBy,
  };
}

async function handle(context) {
  const { request, env } = context;
  if (!verifyWhatsappPoolInternalToken(request, env)) {
    return json({ error: 'Nao autorizado.' }, 401);
  }
  try {
    const options = parseOptionsFromRequest(request, env);
    const summary = await runWhatsappGeneralPoolMaintenance(env, options);
    return json({ success: true, ...summary });
  } catch (error) {
    return json({ success: false, error: error?.message || 'Falha na manutencao do pool geral.' }, 500);
  }
}

export async function onRequestPost(context) {
  return handle(context);
}

export async function onRequestGet(context) {
  return handle(context);
}
