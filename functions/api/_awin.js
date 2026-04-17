const DEFAULT_ALLOWED_ADVERTISERS = {
  17648: { name: 'C&A', platform: 'C&A', defaultCategory: 'Moda e Acessórios' },
  124204: { name: "Sam's Club", platform: "Sam's Club", defaultCategory: 'Alimentos e Bebidas' },
  17729: { name: 'Kabum BR', platform: 'Kabum', defaultCategory: 'Eletrônicos e Tecnologia' },
};

export function parseAllowedAwinAdvertisers(rawValue) {
  const raw = String(rawValue || '').trim();
  if (!raw) return DEFAULT_ALLOWED_ADVERTISERS;

  const parsed = {};
  for (const chunk of raw.split(',')) {
    const [idPart, namePart, categoryPart] = chunk.split(':').map((token) => String(token || '').trim());
    const id = Number(idPart);
    if (!Number.isFinite(id) || !namePart) continue;
    parsed[id] = {
      name: namePart,
      platform: namePart,
      defaultCategory: categoryPart || 'Outros',
    };
  }

  return Object.keys(parsed).length ? parsed : DEFAULT_ALLOWED_ADVERTISERS;
}

export function normalizeAwinPlatform(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function getAwinAdvertiserByPlatform(platform, env) {
  const normalized = normalizeAwinPlatform(platform);
  if (!normalized) return null;

  const advertisers = parseAllowedAwinAdvertisers(env?.AWIN_ALLOWED_ADVERTISERS);
  for (const [id, info] of Object.entries(advertisers)) {
    if (normalizeAwinPlatform(info?.platform || info?.name) === normalized) {
      return { id: Number(id), ...info };
    }
  }
  return null;
}

export function isLikelyAwinEntity(entity, env) {
  const sourceNetwork = String(entity?.source_network || '').trim().toLowerCase();
  if (sourceNetwork === 'awin') return true;

  const advertiserId = Number(entity?.awin_advertiser_id || 0);
  if (Number.isFinite(advertiserId) && advertiserId > 0) return true;

  return !!getAwinAdvertiserByPlatform(entity?.platform, env);
}

export function buildAwinClickRef(prefix = 'RB') {
  return `${prefix}${Date.now()}${Math.random().toString(36).slice(2, 10)}`.slice(0, 50);
}

function hasAwinTrackingHostname(rawUrl) {
  try {
    const url = new URL(String(rawUrl || '').trim());
    return /(^|\.)awin1\.com$/i.test(url.hostname) || /(^|\.)dlvrit\.com$/i.test(url.hostname);
  } catch (_error) {
    return false;
  }
}

export function resolveAwinDestinationUrl(entity) {
  const candidates = [
    entity?.awin_destination_url,
    entity?.product_link,
    entity?.affiliate_url,
  ];

  for (const candidate of candidates) {
    const value = String(candidate || '').trim();
    if (!value) continue;
    if (!hasAwinTrackingHostname(value)) return value;
  }

  return String(entity?.affiliate_url || entity?.product_link || '').trim() || null;
}

export async function generateAwinTrackingLink({
  env,
  advertiserId,
  destinationUrl,
  clickRef,
  campaign,
  shorten = false,
}) {
  const awinToken = String(env?.AWIN_API_TOKEN || '').trim();
  const publisherId = String(env?.AWIN_PUBLISHER_ID || '').trim();
  if (!awinToken || !publisherId || !advertiserId) return null;

  const response = await fetch(`https://api.awin.com/publishers/${publisherId}/linkbuilder/generate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${awinToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      advertiserId: Number(advertiserId),
      destinationUrl: String(destinationUrl || '').trim() || undefined,
      parameters: {
        clickref: clickRef,
        campaign: String(campaign || '').trim() || undefined,
      },
      shorten,
    }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`AWIN link builder falhou (${response.status}): ${text.slice(0, 180)}`);
  }

  const payload = await response.json().catch(() => null);
  const generatedUrl = String(payload?.shortUrl || payload?.url || '').trim();
  return generatedUrl || null;
}
