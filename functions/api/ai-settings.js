const REQUEST_TIMEOUT_MS = 8000;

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

function isMissingColumnMessage(message = '') {
  return /Could not find the '([^']+)' column/.exec(String(message));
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

    const baseUrl = `${env.SUPABASE_URL}/rest/v1/settings`;
    const headers = {
      apikey: env.SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    };

    // Garante linha base.
    await fetchWithTimeout(baseUrl, {
      method: 'POST',
      headers: {
        ...headers,
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify({ id: 'global' }),
    });

    const missingColumns = [];
    const savedFields = {};

    for (const [field, value] of Object.entries(fields)) {
      const response = await fetchWithTimeout(`${baseUrl}?id=eq.global`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ [field]: value }),
      });

      if (!response.ok) {
        const errText = await response.text();
        const missing = isMissingColumnMessage(errText);
        if (missing?.[1]) {
          missingColumns.push(missing[1]);
          continue;
        }
        return json({ error: errText || `Falha ao salvar ${field}` }, 500);
      }

      savedFields[field] = value;
    }

    return json({
      success: true,
      saved: savedFields,
      missing_columns: Array.from(new Set(missingColumns)),
    });
  } catch (error) {
    const message = String(error?.message || '');
    if (message.toLowerCase().includes('abort')) {
      return json({ error: 'Timeout ao salvar configuração IA.' }, 504);
    }
    return json({ error: message || 'Erro interno ao salvar configuração IA.' }, 500);
  }
}

