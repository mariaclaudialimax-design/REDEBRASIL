export function resolveImageUrl(value: string | null | undefined, origin = window.location.origin) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^\/\//.test(raw)) return `https:${raw}`;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(raw)) return `https://${raw}`;
  const normalizedOrigin = String(origin || '').replace(/\/$/, '');
  return `${normalizedOrigin}${raw.startsWith('/') ? raw : `/${raw}`}`;
}
