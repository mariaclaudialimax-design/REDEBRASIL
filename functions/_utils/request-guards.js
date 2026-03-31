const SEO_BOTS = [
  'googlebot',
  'google-inspectiontool',
  'bingbot',
  'bingpreview',
  'yandexbot',
  'duckduckbot',
  'baiduspider',
];

const PREVIEW_BOTS = [
  'facebookexternalhit',
  'meta-externalagent',
  'meta-externalfetcher',
  'twitterbot',
  'linkedinbot',
  'slackbot',
  'telegrambot',
  'whatsapp',
  'discordbot',
];

const NOISY_AGENTS = [
  'bot',
  'spider',
  'crawler',
  'curl',
  'wget',
  'python-requests',
  'axios',
  'go-http-client',
  'httpclient',
  'headlesschrome',
  'phantomjs',
];

function normalizeUa(ua) {
  return String(ua || '').toLowerCase();
}

export function getCountryCode(request) {
  const cf = request.cf || {};
  return String(request.headers.get('cf-ipcountry') || cf.country || '').toUpperCase();
}

export function isVerifiedBot(request) {
  const bm = request.cf?.botManagement;
  return !!(bm && bm.verifiedBot);
}

export function isSeoBot(request) {
  const ua = normalizeUa(request.headers.get('user-agent'));
  return SEO_BOTS.some((token) => ua.includes(token));
}

export function isPreviewBot(request) {
  const ua = normalizeUa(request.headers.get('user-agent'));
  return PREVIEW_BOTS.some((token) => ua.includes(token));
}

export function isLikelyAutomatedRequest(request) {
  if (isVerifiedBot(request)) return true;
  const ua = normalizeUa(request.headers.get('user-agent'));
  return NOISY_AGENTS.some((token) => ua.includes(token));
}

export function shouldHardBlockByCountry({ request, env }) {
  const enabled = String(env.BR_ONLY_HARD_BLOCK || '').toLowerCase() === 'true';
  if (!enabled) return false;
  const country = getCountryCode(request);
  if (!country || country === 'BR') return false;
  if (isSeoBot(request) || isPreviewBot(request) || isVerifiedBot(request)) return false;
  return true;
}

export function shouldSkipHeavyTracking({ request, env }) {
  const country = getCountryCode(request);
  const trackingBrOnly = String(env.TRACKING_BR_ONLY || '').toLowerCase() === 'true';
  if (trackingBrOnly && country && country !== 'BR' && !isSeoBot(request) && !isPreviewBot(request)) {
    return true;
  }

  if (isSeoBot(request) || isPreviewBot(request)) return true;
  if (isLikelyAutomatedRequest(request)) return true;
  return false;
}
