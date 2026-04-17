export async function fetchAdminApi(pathAndQuery: string, options: RequestInit = {}) {
  const normalizedPath = pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`;
  const cloudflareUrl = `/api${normalizedPath}`;

  const session = JSON.parse(localStorage.getItem('cf-worker-auth') || 'null');
  const accessToken = session?.access_token || '';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as any || {})
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(cloudflareUrl, { 
    ...options,
    headers,
    cache: 'no-store', 
  });
  
  const payload = await response.json().catch(() => ({}));
  if (response.ok && payload?.success !== false) {
    if (payload.data !== undefined) return payload.data;
    return payload;
  }
  
  const errorMsg = payload?.error || `Falha em ${normalizedPath} (HTTP ${response.status}).`;
  throw new Error(typeof errorMsg === 'object' ? JSON.stringify(errorMsg) : String(errorMsg));
}
