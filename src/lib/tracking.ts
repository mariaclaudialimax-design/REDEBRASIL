import FingerprintJS from '@fingerprintjs/fingerprintjs';
import queryString from 'query-string';

type TrackingEventName = string;

type TrackEventOptions = {
  immediate?: boolean;
};

type TrackingIdentity = {
  visitorId: string;
  sessionId: string;
};

type TrackingConfig = {
  metaPixelId?: string;
  ga4MeasurementId?: string;
  googleAdsId?: string;
  googleAdsLabel?: string;
};

type PreparedOutbound = {
  clickId: string;
  redirectUrl: string;
};

const VISITOR_KEY = 'rb_visitor_id';
const SESSION_KEY = 'rb_session_id';
const SESSION_TS_KEY = 'rb_session_ts';
const TRACKING_CONTEXT_KEY = 'rb_tracking_context';
const LAST_OUTBOUND_KEY = 'rb_last_outbound_ts';
const BUFFER_DELAY = 1000;
const SESSION_TTL_MS = 30 * 60 * 1000;

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid'] as const;

let fpPromise: Promise<any> | null = null;
let identityPromise: Promise<TrackingIdentity> | null = null;
let eventBuffer: any[] = [];
let bufferTimer: ReturnType<typeof setTimeout> | null = null;
let pageEnterTimestamp = Date.now();
let lastPageViewKey = '';
let runtimeConfig: TrackingConfig = {};
let initialized = false;

function ensureFingerprintPromise() {
  if (!fpPromise) {
    fpPromise = FingerprintJS.load();
  }
  return fpPromise;
}

function randomId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function nowIso() {
  return new Date().toISOString();
}

function safeLocalStorageGet(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalStorageSet(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

function parseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function setCookie(name: string, value: string, days = 90) {
  const date = new Date();
  date.setTime(date.getTime() + days * 24 * 60 * 60 * 1000);
  const secure = window.location.protocol === 'https:' ? ';Secure' : '';
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)};expires=${date.toUTCString()};path=/;SameSite=Lax${secure}`;
}

export function getCookie(name: string) {
  const encodedName = encodeURIComponent(name);
  const match = document.cookie.match(new RegExp(`(?:^|; )${encodedName}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function getUrlParam(name: string) {
  return new URLSearchParams(window.location.search).get(name);
}

function makeFbp() {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1_000_000_000);
  return `fb.1.${timestamp}.${random}`;
}

function makeFbc(fbclid: string) {
  return `fb.1.${Date.now()}.${fbclid}`;
}

function getTrackingContext() {
  return parseJson<Record<string, string>>(safeLocalStorageGet(TRACKING_CONTEXT_KEY), {});
}

function saveTrackingContext(context: Record<string, string>) {
  safeLocalStorageSet(TRACKING_CONTEXT_KEY, JSON.stringify(context));
}

function getPageType(pathname = window.location.pathname) {
  if (pathname === '/') return 'home';
  if (pathname.startsWith('/categoria/')) return 'category';
  if (pathname.startsWith('/cupons')) return 'coupons';
  if (pathname.startsWith('/admin')) return 'admin';
  if (pathname.startsWith('/r/')) return 'redirect';
  return pathname.split('/').filter(Boolean).length === 1 ? 'product_detail' : 'other';
}

function normalizeSettingsResponse(data: any) {
  if (!data) return null;
  if (Array.isArray(data)) {
    return data.find((item) => item?.id === 'global') || data[0] || null;
  }
  if (data?.settings && typeof data.settings === 'object') return data.settings;
  if (data?.data && typeof data.data === 'object' && !Array.isArray(data.data)) return data.data;
  return data;
}

export async function getSettings() {
  try {
    const res = await fetch('/api/settings', { headers: { 'Cache-Control': 'no-store' } });
    if (!res.ok) return null;
    const data = await res.json();
    return normalizeSettingsResponse(data);
  } catch {
    return null;
  }
}

function persistSession(sessionId: string, timestamp: number) {
  setCookie(SESSION_KEY, sessionId, 30);
  setCookie(SESSION_TS_KEY, String(timestamp), 30);
  safeLocalStorageSet(SESSION_KEY, sessionId);
  safeLocalStorageSet(SESSION_TS_KEY, String(timestamp));
}

function ensureSessionId() {
  const now = Date.now();
  const existingSessionId = getCookie(SESSION_KEY) || safeLocalStorageGet(SESSION_KEY);
  const existingTsRaw = getCookie(SESSION_TS_KEY) || safeLocalStorageGet(SESSION_TS_KEY) || '0';
  const existingTs = Number(existingTsRaw) || 0;

  let sessionId = existingSessionId;
  if (!sessionId || now - existingTs > SESSION_TTL_MS) {
    sessionId = randomId();
  }

  persistSession(sessionId, now);
  return sessionId;
}

async function ensureVisitorId() {
  const existing = getCookie(VISITOR_KEY) || safeLocalStorageGet(VISITOR_KEY);
  if (existing) {
    setCookie(VISITOR_KEY, existing, 365);
    safeLocalStorageSet(VISITOR_KEY, existing);
    return existing;
  }

  let generated = '';
  try {
    const fp = await ensureFingerprintPromise();
    const result = await fp.get();
    generated = String(result?.visitorId || '').trim();
  } catch {
    generated = '';
  }

  if (!generated) generated = randomId();
  setCookie(VISITOR_KEY, generated, 365);
  safeLocalStorageSet(VISITOR_KEY, generated);
  return generated;
}

export async function ensureTrackingIdentity(): Promise<TrackingIdentity> {
  if (!identityPromise) {
    identityPromise = (async () => {
      const visitorId = await ensureVisitorId();
      const sessionId = ensureSessionId();
      return { visitorId, sessionId };
    })();
  }

  const identity = await identityPromise;
  const sessionId = ensureSessionId();
  return { visitorId: identity.visitorId, sessionId };
}

export function persistTrackingParamsFromUrl(search = window.location.search) {
  const params = queryString.parse(search);
  const context = getTrackingContext();

  for (const key of UTM_KEYS) {
    const rawValue = params[key];
    if (rawValue === undefined || rawValue === null) continue;
    const value = String(rawValue).trim();
    if (!value) continue;
    context[key] = value;
    setCookie(key, value, 90);
  }

  const fbclid = context.fbclid || getCookie('fbclid') || getUrlParam('fbclid');
  if (fbclid) {
    const fbc = makeFbc(String(fbclid));
    context.fbc = fbc;
    setCookie('_fbc', fbc, 90);
  }

  const fbp = getCookie('_fbp') || makeFbp();
  context.fbp = fbp;
  setCookie('_fbp', fbp, 90);

  saveTrackingContext(context);
  return context;
}

function getPersistedTrackingValues() {
  const context = getTrackingContext();
  return {
    utm_source: context.utm_source || getCookie('utm_source') || getUrlParam('utm_source') || null,
    utm_medium: context.utm_medium || getCookie('utm_medium') || getUrlParam('utm_medium') || null,
    utm_campaign: context.utm_campaign || getCookie('utm_campaign') || getUrlParam('utm_campaign') || null,
    utm_content: context.utm_content || getCookie('utm_content') || getUrlParam('utm_content') || null,
    utm_term: context.utm_term || getCookie('utm_term') || getUrlParam('utm_term') || null,
    gclid: context.gclid || getCookie('gclid') || getUrlParam('gclid') || null,
    fbp: context.fbp || getCookie('_fbp') || null,
    fbc: context.fbc || getCookie('_fbc') || null,
  };
}

function normalizeValue(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Number(n.toFixed(2)));
}

function buildItems(productId: string | null, value: number, itemName?: string) {
  if (!productId) return [];
  return [{ item_id: productId, item_name: itemName || undefined, price: value, quantity: 1 }];
}

function mapGaEventName(eventName: string) {
  if (eventName === 'page_view') return 'page_view';
  if (eventName === 'view_product') return 'view_item';
  if (eventName === 'outbound_click') return 'select_item';
  if (eventName === 'begin_checkout') return 'begin_checkout';
  return eventName.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
}

function dispatchBrowserSignals(payload: any) {
  if (typeof window === 'undefined') return;

  const eventId = payload.event_id;
  const productId = payload.product_id || null;
  const value = normalizeValue(payload.value);
  const currency = payload.currency || 'BRL';
  const itemName = payload.data?.product_name;
  const items = buildItems(productId, value, itemName);

  try {
    if (window.fbq) {
      if (payload.event_name === 'page_view') {
        window.fbq('track', 'PageView', {}, { eventID: eventId });
      } else if (payload.event_name === 'view_product') {
        window.fbq(
          'track',
          'ViewContent',
          {
            value,
            currency,
            content_ids: productId ? [productId] : [],
            content_type: 'product',
          },
          { eventID: eventId },
        );
      } else if (payload.event_name === 'outbound_click') {
        window.fbq(
          'trackCustom',
          'outbound_click',
          {
            value,
            currency,
            content_ids: productId ? [productId] : [],
            content_type: 'product',
            click_id: payload.click_id || undefined,
          },
          { eventID: eventId },
        );
      } else if (payload.event_name === 'begin_checkout') {
        window.fbq(
          'track',
          'InitiateCheckout',
          {
            value,
            currency,
            content_ids: productId ? [productId] : [],
            content_type: 'product',
            num_items: productId ? 1 : 0,
          },
          { eventID: eventId },
        );
      }
    }

    if (window.gtag) {
      const gaEventName = mapGaEventName(payload.event_name);
      const gaParams: Record<string, any> = {
        event_id: eventId,
        currency,
        value,
        page_type: payload.page_type,
        page_location: payload.event_source_url,
        click_id: payload.click_id || undefined,
        traffic_source: payload.utm_source || undefined,
        traffic_campaign: payload.utm_campaign || undefined,
        traffic_medium: payload.utm_medium || undefined,
      };
      if (items.length) gaParams.items = items;

      if (gaEventName === 'page_view') {
        gaParams.page_path = new URL(payload.event_source_url).pathname;
        gaParams.page_title = document.title;
      }

      window.gtag('event', gaEventName, gaParams);

      if (payload.event_name === 'begin_checkout' && runtimeConfig.googleAdsId && runtimeConfig.googleAdsLabel) {
        window.gtag('event', 'conversion', {
          send_to: `${runtimeConfig.googleAdsId}/${runtimeConfig.googleAdsLabel}`,
          value,
          currency,
          transaction_id: payload.click_id || payload.event_id,
        });
      }
    }
  } catch (error) {
    console.warn('[tracking] browser signal dispatch failed:', error);
  }
}

async function buildEventPayload(eventName: TrackingEventName, data: Record<string, any> = {}) {
  const identity = await ensureTrackingIdentity();
  const persisted = getPersistedTrackingValues();
  const eventSourceUrl = window.location.href;
  const referrer = document.referrer || null;
  const productId = data.product_id ? String(data.product_id) : null;
  const value = normalizeValue(data.value);
  const contentIds = Array.isArray(data.content_ids)
    ? data.content_ids.map((item: any) => String(item))
    : productId
      ? [productId]
      : [];

  const payload = {
    id: randomId(),
    event: eventName,
    event_name: eventName,
    event_type: eventName,
    event_id: data.event_id || randomId(),
    timestamp: data.timestamp || nowIso(),
    visitor_id: identity.visitorId,
    session_id: identity.sessionId,
    click_id: data.click_id || null,
    product_id: productId,
    page_type: data.page_type || getPageType(),
    event_source_url: eventSourceUrl,
    referrer,
    user_agent: navigator.userAgent,
    utm_source: data.utm_source || persisted.utm_source,
    utm_medium: data.utm_medium || persisted.utm_medium,
    utm_campaign: data.utm_campaign || persisted.utm_campaign,
    utm_content: data.utm_content || persisted.utm_content,
    utm_term: data.utm_term || persisted.utm_term,
    gclid: data.gclid || persisted.gclid,
    fbp: data.fbp || persisted.fbp,
    fbc: data.fbc || persisted.fbc,
    value,
    currency: data.currency || 'BRL',
    content_ids: contentIds,
    content_type: data.content_type || 'product',
    data: {
      ...data,
      engagement_ms: Math.max(0, Date.now() - pageEnterTimestamp),
      path: window.location.pathname,
      title: document.title,
    },
  };

  return payload;
}

function pushToBuffer(payload: any, immediate = false) {
  eventBuffer.push(payload);

  if (bufferTimer) {
    clearTimeout(bufferTimer);
    bufferTimer = null;
  }

  if (immediate) {
    void flushTrackingBuffer();
    return;
  }

  bufferTimer = setTimeout(() => {
    void flushTrackingBuffer();
  }, BUFFER_DELAY);
}

export async function flushTrackingBuffer() {
  if (!eventBuffer.length) return;
  const batch = [...eventBuffer];
  eventBuffer = [];

  try {
    const body = JSON.stringify(batch);
    await fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    });
  } catch (error) {
    console.error('[tracking] batch send failed:', error);
    eventBuffer = [...batch, ...eventBuffer].slice(0, 200);
  }
}

async function trackEventInternal(eventName: TrackingEventName, data: Record<string, any> = {}, options: TrackEventOptions = {}) {
  persistTrackingParamsFromUrl();
  const payload = await buildEventPayload(eventName, data);
  dispatchBrowserSignals(payload);
  pushToBuffer(payload, Boolean(options.immediate));
  return payload;
}

export function trackEvent(event: TrackingEventName, data: Record<string, any> = {}, options: TrackEventOptions = {}) {
  void trackEventInternal(event, data, options);
}

export async function trackEventNow(event: TrackingEventName, data: Record<string, any> = {}, options: TrackEventOptions = {}) {
  return trackEventInternal(event, data, options);
}

export function trackWhatsAppClick() {
  trackEvent('whatsapp_click');
}

export function trackPageView(path: string) {
  const key = `${path}::${window.location.search}`;
  if (key === lastPageViewKey) return;
  lastPageViewKey = key;
  pageEnterTimestamp = Date.now();

  trackEvent('page_view', {
    path,
    page_type: getPageType(path),
  });
}

function setupAutoTracking() {
  const trackedDepths = new Set<number>();

  window.addEventListener(
    'scroll',
    () => {
      const totalHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const progress = Math.round((window.scrollY / totalHeight) * 100);
      for (const depth of [25, 50, 75, 100]) {
        if (progress >= depth && !trackedDepths.has(depth)) {
          trackedDepths.add(depth);
          trackEvent('scroll_depth', { depth });
        }
      }
    },
    { passive: true },
  );

  setTimeout(() => {
    trackEvent('time_on_page', { seconds: 15 });
  }, 15_000);

  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void flushTrackingBuffer();
    }
  });

  window.addEventListener('beforeunload', () => {
    void flushTrackingBuffer();
  });
}

export async function initAdvancedTracking(config?: string | TrackingConfig) {
  const settings = await getSettings();
  persistTrackingParamsFromUrl();
  const identity = await ensureTrackingIdentity();

  const configObj: TrackingConfig = typeof config === 'string' ? { metaPixelId: config } : (config || {});

  runtimeConfig = {
    metaPixelId: configObj.metaPixelId || settings?.meta_pixel_id || import.meta.env.VITE_META_PIXEL_ID,
    ga4MeasurementId: configObj.ga4MeasurementId || settings?.ga_id || import.meta.env.VITE_GA4_MEASUREMENT_ID,
    googleAdsId: configObj.googleAdsId || settings?.gads_id || import.meta.env.VITE_GOOGLE_ADS_ID,
    googleAdsLabel: configObj.googleAdsLabel || settings?.gads_label || import.meta.env.VITE_GOOGLE_ADS_LABEL,
  };

  if (window.fbq && runtimeConfig.metaPixelId) {
    window.fbq('init', runtimeConfig.metaPixelId, {
      external_id: identity.visitorId,
    });
  }

  if (window.gtag && runtimeConfig.ga4MeasurementId) {
    window.gtag('js', new Date());
    window.gtag('config', runtimeConfig.ga4MeasurementId, {
      send_page_view: false,
    });
  }

  if (!initialized) {
    initialized = true;
    setupAutoTracking();
  }

  return {
    visitor_id: identity.visitorId,
    session_id: identity.sessionId,
    ...runtimeConfig,
  };
}

export async function prepareOutboundRedirect(params: {
  redirectUrl: string;
  productId?: string | null;
  value?: number;
  platform?: string | null;
  pageType?: string;
}): Promise<PreparedOutbound> {
  const now = Date.now();
  const lastClick = Number(sessionStorage.getItem(LAST_OUTBOUND_KEY) || '0');
  if (now - lastClick < 1000) {
    return {
      clickId: '',
      redirectUrl: params.redirectUrl,
    };
  }
  sessionStorage.setItem(LAST_OUTBOUND_KEY, String(now));

  const identity = await ensureTrackingIdentity();
  const clickId = randomId();
  const value = normalizeValue(params.value);

  const commonPayload = {
    click_id: clickId,
    product_id: params.productId || null,
    value,
    currency: 'BRL',
    content_ids: params.productId ? [params.productId] : [],
    content_type: 'product',
    page_type: params.pageType || getPageType(),
    platform: params.platform || null,
  };

  await trackEventNow('outbound_click', commonPayload, { immediate: true });
  await trackEventNow('begin_checkout', commonPayload, { immediate: true });
  await flushTrackingBuffer();

  const url = new URL(params.redirectUrl, window.location.origin);
  url.searchParams.set('click_id', clickId);
  url.searchParams.set('visitor_id', identity.visitorId);
  url.searchParams.set('session_id', identity.sessionId);

  const persisted = getPersistedTrackingValues();
  if (persisted.utm_source) url.searchParams.set('utm_source', persisted.utm_source);
  if (persisted.utm_medium) url.searchParams.set('utm_medium', persisted.utm_medium);
  if (persisted.utm_campaign) url.searchParams.set('utm_campaign', persisted.utm_campaign);
  if (persisted.utm_content) url.searchParams.set('utm_content', persisted.utm_content);
  if (persisted.utm_term) url.searchParams.set('utm_term', persisted.utm_term);
  if (persisted.gclid) url.searchParams.set('gclid', persisted.gclid);

  const waitMs = 150 + Math.floor(Math.random() * 151);
  await new Promise((resolve) => setTimeout(resolve, waitMs));

  return {
    clickId,
    redirectUrl: url.toString(),
  };
}

export function getKnownVisitorId() {
  return getCookie(VISITOR_KEY) || safeLocalStorageGet(VISITOR_KEY) || null;
}
