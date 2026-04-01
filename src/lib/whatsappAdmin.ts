async function getAuthHeaders() {
  const { supabase } = await import('@/src/lib/supabase');
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parseApiResponse(response: Response, fallbackMessage: string) {
  const contentType = response.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload?.error || fallbackMessage);
    }
    return payload;
  }

  const text = await response.text().catch(() => '');
  if (!response.ok) {
    throw new Error(text || fallbackMessage);
  }

  return text;
}

export async function getAdminWhatsappGroups(params?: { search?: string; group_jid?: string }) {
  const query = new URLSearchParams();
  if (params?.search) query.set('search', params.search);
  if (params?.group_jid) query.set('group_jid', params.group_jid);

  const response = await fetch(`/api/admin-whatsapp-groups${query.toString() ? `?${query.toString()}` : ''}`, {
    headers: await getAuthHeaders(),
  });

  return parseApiResponse(response, 'Falha ao carregar grupos do WhatsApp.');
}

export async function runAdminWhatsappAction(action: string, payload: Record<string, unknown> = {}) {
  const response = await fetch('/api/admin-whatsapp-groups-action', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify({ action, ...payload }),
  });

  return parseApiResponse(response, 'Falha ao executar aÃ§Ã£o do WhatsApp.');
}

export async function exportAdminWhatsappGroup(groupJid: string) {
  const response = await fetch(`/api/admin-whatsapp-group-export?group_jid=${encodeURIComponent(groupJid)}`, {
    headers: await getAuthHeaders(),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(text || 'Falha ao exportar participantes.');
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/i);
  const fileName = match?.[1] || 'participantes.csv';
  return { blob, fileName };
}
