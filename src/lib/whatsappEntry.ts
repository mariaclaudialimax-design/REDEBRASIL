import { SITE_INFO } from '@/src/lib/site';
import { trackWhatsAppClick } from '@/src/lib/tracking';
import { getPublicWhatsappGroups } from '@/src/lib/whatsappGroups';

let cachedWhatsappLink: string | null = null;

function sanitizeLink(value: unknown) {
  const candidate = String(value || '').trim();
  if (!candidate || candidate === '#') return '';
  return candidate;
}

export async function resolvePrimaryWhatsappLink() {
  if (cachedWhatsappLink) return cachedWhatsappLink;

  try {
    const groups = await getPublicWhatsappGroups();
    const primary = Array.isArray(groups)
      ? groups.find((group) => sanitizeLink(group?.invite_link))
      : null;
    const invite = sanitizeLink(primary?.invite_link);
    if (invite) {
      cachedWhatsappLink = invite;
      return invite;
    }
  } catch {
    // Fallback handled below.
  }

  const fallback = sanitizeLink(SITE_INFO.whatsappUrl);
  cachedWhatsappLink = fallback || SITE_INFO.whatsappUrl;
  return cachedWhatsappLink;
}

export async function openWhatsappGroupDirect() {
  const link = await resolvePrimaryWhatsappLink();
  if (!link) return;
  trackWhatsAppClick();
  window.open(link, '_blank', 'noopener,noreferrer');
}
