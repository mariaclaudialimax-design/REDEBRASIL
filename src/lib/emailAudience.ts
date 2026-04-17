interface SyncEmailAudienceInput {
  email: string;
  user_id?: string | null;
  full_name?: string | null;
  source: string;
  account_status?: 'lead' | 'registered';
  newsletter_status?: 'not_subscribed' | 'pending' | 'subscribed' | 'unsubscribed';
  marketing_consent?: boolean;
  confirmed_account_at?: string | null;
  metadata?: Record<string, unknown>;
}

async function getAuthHeaders() {
  let token = null;
  if (typeof localStorage !== 'undefined') {
    const sessionStr = localStorage.getItem('cf-worker-auth');
    if (sessionStr) {
      try {
        const session = JSON.parse(sessionStr);
        token = session?.access_token;
      } catch {}
    }
  }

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
  const trimmed = text.trim().toLowerCase();
  if (trimmed.startsWith('<!doctype') || trimmed.startsWith('<html')) {
    throw new Error('API indisponível neste ambiente. Rode o projeto com Cloudflare Pages Functions ativas.');
  }

  if (!response.ok) {
    throw new Error(fallbackMessage);
  }

  throw new Error('Resposta inválida da API.');
}

export async function syncEmailAudience(input: SyncEmailAudienceInput) {
  const response = await fetch('/api/email-audience', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  return parseApiResponse(response, 'Falha ao sincronizar audiência.');
}

export async function getMyEmailPreferences() {
  const response = await fetch('/api/email-preferences', {
    headers: await getAuthHeaders(),
  });

  return parseApiResponse(response, 'Falha ao carregar preferências.');
}

export async function saveMyEmailPreferences(marketing_consent: boolean) {
  const response = await fetch('/api/email-preferences', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify({ marketing_consent }),
  });

  return parseApiResponse(response, 'Falha ao salvar preferências.');
}

export async function getAdminEmailAudience(params?: { search?: string; newsletter_status?: string; cursor?: string; limit?: number }) {
  const searchParams = new URLSearchParams();
  if (params?.search) searchParams.set('search', params.search);
  if (params?.newsletter_status) searchParams.set('newsletter_status', params.newsletter_status);
  if (params?.cursor) searchParams.set('cursor', params.cursor);
  if (params?.limit) searchParams.set('limit', String(params.limit));

  const response = await fetch(`/api/admin-email-audience${searchParams.toString() ? `?${searchParams.toString()}` : ''}`, {
    headers: await getAuthHeaders(),
  });

  return parseApiResponse(response, 'Falha ao carregar audiência.');
}

export async function runAdminEmailAudienceAction(id: string, action: 'resend_confirmation' | 'mark_subscribed' | 'unsubscribe') {
  const response = await fetch('/api/admin-email-audience-action', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify({ id, action }),
  });

  return parseApiResponse(response, 'Falha ao executar ação.');
}

export async function triggerOnboardingEmail(email: string, variant: 'signup_pending' | 'welcome' = 'welcome') {
  const response = await fetch('/api/email-onboarding', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, variant }),
  });

  return parseApiResponse(response, 'Falha ao disparar onboarding.');
}

export async function unsubscribeEmailAudience(email: string) {
  const response = await fetch('/api/email-unsubscribe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email }),
  });

  return parseApiResponse(response, 'Falha ao descadastrar email.');
}
