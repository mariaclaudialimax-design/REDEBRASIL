export type PublicWhatsappGroup = {
  group_jid: string;
  subject: string;
  public_title?: string | null;
  public_description?: string | null;
  invite_link?: string | null;
  logo_url?: string | null;
  cover_url?: string | null;
  category_slug?: string | null;
  group_type?: string | null;
  display_order?: number | null;
  capacity_limit?: number | null;
  capacity_current?: number | null;
  member_count?: number | null;
  is_default?: boolean | null;
  tags?: string[] | null;
};

export async function getPublicWhatsappGroups() {
  const response = await fetch('/api/public-whatsapp-groups', {
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload?.error || 'Falha ao carregar grupos públicos.');
  }

  return payload?.groups || [];
}
