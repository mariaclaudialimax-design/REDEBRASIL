export function normalizeAbsoluteUrl(value, baseUrl = '') {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^\/\//.test(raw)) return `https:${raw}`;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(raw)) return `https://${raw}`;

  const origin = String(baseUrl || '').trim().replace(/\/$/, '');
  if (!origin) return raw;
  return `${origin}${raw.startsWith('/') ? raw : `/${raw}`}`;
}

export function buildPublicAssetUrl(domainOrUrl, fileName) {
  const base = normalizeAbsoluteUrl(String(domainOrUrl || '').replace(/\/$/, ''));
  if (!base) return '';
  return `${base}/${String(fileName || '').replace(/^\/+/, '')}`;
}
