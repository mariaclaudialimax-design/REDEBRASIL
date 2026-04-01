import { supabase } from '@/src/lib/supabase';

export function setCookie(name: string, value: string, days = 90) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${value}; path=/; expires=${expires}; SameSite=Lax`;
}

export function getCookie(name: string): string | null {
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) return parts.pop()?.split(';').shift() || null;
  return null;
}

export function getUrlParam(param: string): string | null {
  return new URLSearchParams(window.location.search).get(param);
}

function getAttributionParam(param: string): string | null {
  return getUrlParam(param) || getCookie(param);
}

function buildTrackedUrl(): string {
  try {
    const current = new URL(window.location.href);
    const paramsToCarry = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid'];
    paramsToCarry.forEach((key) => {
      if (!current.searchParams.get(key)) {
        const value = getAttributionParam(key);
        if (value) current.searchParams.set(key, value);
      }
    });
    return current.toString();
  } catch {
    return window.location.href;
  }
}

export function generateFbc(fbclid: string): string {
  const timestamp = Date.now();
  return `fb.1.${timestamp}.${fbclid}`;
}

export function getFbp(): string {
  let fbp = getCookie('_fbp');
  if (!fbp) {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000000000);
    fbp = `fb.1.${timestamp}.${random}`;
    setCookie('_fbp', fbp);
  }
  return fbp;
}

export function getGaClientId(): string | null {
  const ga = getCookie('_ga');
  if (!ga) return null;
  // Formato comum: GA1.1.1234567890.1234567890 -> client_id = 1234567890.1234567890
  const parts = ga.split('.');
  if (parts.length >= 4) {
    return `${parts[2]}.${parts[3]}`;
  }
  return null;
}

async function postTrackPayload(payload: Record<string, any>, preferBeacon = false) {
  const body = JSON.stringify(payload);

  if (preferBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([body], { type: 'application/json' });
      const queued = navigator.sendBeacon('/api/track', blob);
      if (queued) return;
    } catch {
      // fallback below
    }
  }

  await fetch('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: preferBeacon,
  });
}

export async function getSettings() {
  const { data } = await supabase.from('settings').select('*').eq('id', 'global').single();
  return data;
}

export async function trackEvent(data: { product: any; event_type: 'view' | 'click' }) {
  const event_id = crypto.randomUUID();
  const settings = await getSettings();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const gads_id = settings?.gads_id || import.meta.env.VITE_GADS_ID;
  const gads_label = settings?.gads_label || import.meta.env.VITE_GADS_LABEL;

  const gclid = getCookie('gclid') || getUrlParam('gclid');
  const ga_client_id = getGaClientId();
  const fbclid = getUrlParam('fbclid');
  let fbc = getCookie('_fbc');

  if (fbclid) {
    fbc = generateFbc(fbclid);
    setCookie('_fbc', fbc);
  }

  const fbp = getFbp();
  const user_agent = navigator.userAgent;
  const product = data.product;
  const trackedUrl = buildTrackedUrl();

  const basePayload = {
    event_id,
    product_id: product?.id,
    product_name: product?.name,
    event_type: data.event_type,
    event_source_url: trackedUrl,
    gclid,
    ga_client_id,
    fbp,
    fbc,
    user_agent,
    value: product?.price,
    currency: 'BRL',
    email: user?.email,
    external_id: user?.id,
    user_data: {
      client_ip_address: null,
      client_user_agent: user_agent,
      em: user?.email ? user.email.toLowerCase().trim() : null,
      fn: user?.user_metadata?.full_name?.split(' ')[0] || null,
    },
  };

  if (data.event_type === 'click') {
    // Garante rastreio mesmo com navegação imediata para /api/redirect.
    postTrackPayload(basePayload, true).catch((err) => console.error('Tracking error:', err));
  }

  if (window.fbq && (settings?.meta_pixel_id || import.meta.env.VITE_META_PIXEL_ID)) {
    if (user?.email) {
      window.fbq('set', 'user_data', {
        em: user.email.toLowerCase().trim(),
        fn: user.user_metadata?.full_name?.split(' ')[0],
        external_id: user.id,
      });
    }

    if (data.event_type === 'view') {
      (window as any).fbq(
        'track',
        'ViewContent',
        {
          content_ids: [product?.id],
          content_name: product?.name,
          content_category: product?.platform,
          content_type: 'product',
          contents: [{ id: product?.id, quantity: 1 }],
          value: product?.price || 1.0,
          currency: 'BRL',
        },
        { eventID: event_id }
      );
    } else {
      (window as any).fbq(
        'track',
        'InitiateCheckout',
        {
          content_ids: [product?.id],
          content_name: product?.name,
          content_category: product?.platform,
          content_type: 'product',
          contents: [{ id: product?.id, quantity: 1 }],
          value: product?.price || 1.0,
          currency: 'BRL',
        },
        { eventID: event_id }
      );
    }
  }

  if (window.gtag) {
    if (data.event_type === 'view') {
      window.gtag('event', 'view_item', {
        event_id,
        currency: 'BRL',
        value: product?.price || 1.0,
        items: [
          {
            item_id: product?.id,
            item_name: product?.name,
            item_brand: product?.platform,
            price: product?.price,
          },
        ],
      });
    } else {
      window.gtag('event', 'begin_checkout', {
        event_id,
        currency: 'BRL',
        value: product?.price || 1.0,
        items: [
          {
            item_id: product?.id,
            item_name: product?.name,
            item_brand: product?.platform,
            price: product?.price,
          },
        ],
      });

      if (gads_id && gads_label) {
        window.gtag('event', 'conversion', {
          event_id,
          send_to: `${gads_id}/${gads_label}`,
          value: product?.price || 1.0,
          currency: 'BRL',
        });
      }
    }
  }

  if (data.event_type === 'view') {
    try {
      await postTrackPayload(basePayload, false);
    } catch (err) {
      console.error('Tracking error:', err);
    }
  }
}

export async function initAdvancedTracking(pixelId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (window.fbq) {
    if (user?.email) {
      window.fbq('init', pixelId, {
        em: user.email.toLowerCase().trim(),
        fn: user.user_metadata?.full_name?.split(' ')[0],
        external_id: user.id,
      });
    } else {
      window.fbq('init', pixelId);
    }
  }
}

export async function trackPageView(url: string) {
  const event_id = crypto.randomUUID();
  const settings = await getSettings();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let fbc = getCookie('_fbc');
  const ga_client_id = getGaClientId();
  const fbclid = getUrlParam('fbclid');
  if (fbclid) {
    fbc = generateFbc(fbclid);
    setCookie('_fbc', fbc);
  }
  const fbp = getFbp();

  if (window.fbq && (settings?.meta_pixel_id || import.meta.env.VITE_META_PIXEL_ID)) {
    window.fbq('track', 'PageView', {}, { eventID: event_id });
  }

  if (window.gtag) {
    window.gtag('event', 'page_view', {
      event_id,
      page_location: window.location.href,
      page_path: url,
      page_title: document.title,
    });
  }

  try {
    const trackedUrl = buildTrackedUrl();
    await fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_id,
        event_type: 'page_view',
        event_source_url: trackedUrl,
        gclid: getCookie('gclid') || getUrlParam('gclid'),
        ga_client_id,
        fbp,
        fbc,
        user_agent: navigator.userAgent,
        email: user?.email,
        external_id: user?.id,
        user_data: {
          client_user_agent: navigator.userAgent,
          em: user?.email ? user.email.toLowerCase().trim() : null,
          fn: user?.user_metadata?.full_name?.split(' ')[0] || null,
        },
      }),
    });
  } catch {}
}

export async function trackWhatsAppClick() {
  const event_id = crypto.randomUUID();
  const settings = await getSettings();

  if (window.fbq && (settings?.meta_pixel_id || import.meta.env.VITE_META_PIXEL_ID)) {
    window.fbq('track', 'Lead', { content_name: 'WhatsApp Group' }, { eventID: event_id });
  }

  if (window.gtag) {
    window.gtag('event', 'generate_lead', {
      event_id,
      source: 'whatsapp_group',
    });
  }

  try {
    const trackedUrl = buildTrackedUrl();
    await fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_id,
        event_type: 'lead',
        product_name: 'WhatsApp Group',
        event_source_url: trackedUrl,
        gclid: getCookie('gclid') || getUrlParam('gclid'),
        ga_client_id: getGaClientId(),
        fbp: getFbp(),
        fbc: getCookie('_fbc'),
        user_agent: navigator.userAgent,
      }),
    });
  } catch {}
}
