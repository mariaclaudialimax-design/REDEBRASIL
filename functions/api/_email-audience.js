import { createClient } from '@supabase/supabase-js';

export function getSupabaseAdmin(env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) {
    throw new Error('SUPABASE_URL/SUPABASE_SERVICE_KEY não configurados.');
  }

  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      fetch: (resource, fetchOptions = {}) =>
        fetch(resource, {
          ...fetchOptions,
          signal: AbortSignal.timeout(5000),
        }),
    },
  });
}

export function getSupabasePublic(env) {
  const publicKey = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
  if (!env.SUPABASE_URL || !publicKey) {
    throw new Error('SUPABASE_URL/SUPABASE_ANON_KEY não configurados.');
  }

  return createClient(env.SUPABASE_URL, publicKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      fetch: (resource, fetchOptions = {}) =>
        fetch(resource, {
          ...fetchOptions,
          signal: AbortSignal.timeout(5000),
        }),
    },
  });
}

export function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export async function getAuthenticatedUser(request, env) {
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

  if (!token) {
    throw new Error('Não autenticado.');
  }

  const supabase = getSupabasePublic(env);
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data?.user) {
    throw new Error('Sessão inválida.');
  }

  return data.user;
}

export async function requireAdmin(request, env) {
  const user = await getAuthenticatedUser(request, env);
  const supabase = getSupabaseAdmin(env);

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (error || !profile || !['admin', 'editor'].includes(profile.role)) {
    throw new Error('Acesso negado.');
  }

  return user;
}

export async function upsertEmailAudience(env, payload) {
  const supabase = getSupabaseAdmin(env);
  const email = normalizeEmail(payload.email);

  if (!email) {
    throw new Error('Email é obrigatório.');
  }

  const { data: existing, error: fetchError } = await supabase
    .from('email_audience')
    .select('*')
    .eq('email', email)
    .maybeSingle();

  if (fetchError) {
    throw fetchError;
  }

  const next = {
    email,
    user_id: payload.user_id ?? existing?.user_id ?? null,
    full_name: payload.full_name ?? existing?.full_name ?? null,
    source: payload.source ?? existing?.source ?? 'unknown',
    account_status: payload.account_status ?? existing?.account_status ?? 'lead',
    newsletter_status: payload.newsletter_status ?? existing?.newsletter_status ?? 'not_subscribed',
    marketing_consent:
      typeof payload.marketing_consent === 'boolean'
        ? payload.marketing_consent
        : existing?.marketing_consent ?? false,
    confirmed_account_at: payload.confirmed_account_at ?? existing?.confirmed_account_at ?? null,
    last_seen_at: new Date().toISOString(),
    metadata: {
      ...(existing?.metadata || {}),
      ...(payload.metadata || {}),
    },
  };

  if (next.marketing_consent && next.newsletter_status === 'not_subscribed') {
    next.newsletter_status = 'pending';
  }

  const { data, error } = await supabase
    .from('email_audience')
    .upsert(next, { onConflict: 'email' })
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  return data;
}

export function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}
