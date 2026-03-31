const REQUEST_TIMEOUT_MS = 15000;

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function fetchWithTimeout(url, init, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function extractMissingColumns(raw = '') {
  const message = String(raw || '');
  const matches = Array.from(message.matchAll(/Could not find the '([^']+)' column/g));
  return Array.from(new Set(matches.map((m) => m[1]).filter(Boolean)));
}

export async function onRequestPost(context) {
  try {
    const { env, request } = context;
    const body = await request.json();

    const fields = {
      ai_correct_titles: !!body?.ai_correct_titles,
      ai_auto_category: !!body?.ai_auto_category,
      ai_caption_jokes: !!body?.ai_caption_jokes,
      ai_eco_mode: !!body?.ai_eco_mode,
    };

    const serviceKey =
      env.SUPABASE_SERVICE_KEY ||
      env.SUPABASE_SERVICE_ROLE_KEY ||
      env.SUPABASE_ANON_KEY;

    if (!env.SUPABASE_URL || !serviceKey) {
      return json({ error: 'SUPABASE_URL/SUPABASE_SERVICE_KEY não configurados.' }, 500);
    }

    const baseUrl = `${env.SUPABASE_URL}/rest/v1/settings?on_conflict=id`;
    const headers = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
    };

    // Salva tudo em uma única operação para evitar falhas intermitentes por campo.
    const response = await fetchWithTimeout(baseUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ id: 'global', ...fields }),
    });

    if (!response.ok) {
      const errText = await response.text();
      const missingColumns = extractMissingColumns(errText);
      if (missingColumns.length > 0) {
        return json({
          success: true,
          saved: {},
          missing_columns: missingColumns,
        });
      }
      return json({ error: errText || 'Falha ao salvar automação IA.' }, 500);
    }

    return json({
      success: true,
      saved: fields,
      missing_columns: [],
    });
  } catch (error) {
    const message = String(error?.message || '');
    if (message.toLowerCase().includes('abort')) {
      return json({ error: 'Timeout ao salvar configuração IA.' }, 504);
    }
    return json({ error: message || 'Erro interno ao salvar configuração IA.' }, 500);
  }
}

