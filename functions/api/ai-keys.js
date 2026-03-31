import { createClient } from '@supabase/supabase-js';

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function onRequestPost(context) {
  try {
    const { env, request } = context;
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
    const body = await request.json();

    const provider = String(body?.provider || 'gemini').trim().toLowerCase();
    const keyValue = String(body?.key_value || '').trim();
    const quotaLimit = Number(body?.quota_limit || 1500);

    if (!keyValue) {
      return json({ error: 'Informe o valor da chave.' }, 400);
    }

    const safeQuota = Number.isFinite(quotaLimit) && quotaLimit > 0 ? Math.floor(quotaLimit) : 1500;

    const { data, error } = await supabase
      .from('ai_keys')
      .insert([
        {
          provider,
          key_value: keyValue,
          quota_limit: safeQuota,
          status: 'active',
        },
      ])
      .select('id,provider,status,usage_count,quota_limit')
      .single();

    if (error) {
      return json({ error: error.message }, 400);
    }

    return json({ success: true, key: data });
  } catch (err) {
    return json({ error: err?.message || 'Erro interno ao salvar chave IA.' }, 500);
  }
}
