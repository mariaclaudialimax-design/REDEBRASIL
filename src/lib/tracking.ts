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

export async function getSettings() {
  const { data } = await supabase
    .from('settings')
    .select('*')
    .eq('id', 'global')
    .single();
  return data;
}

export async function trackEvent(data: {
  product_id: string;
  event_type: 'view' | 'click';
}) {
  const settings = await getSettings();
  const gads_id = settings?.gads_id || import.meta.env.VITE_GADS_ID;
  const gads_label = settings?.gads_label || import.meta.env.VITE_GADS_LABEL;

  const gclid = getCookie('gclid') || getUrlParam('gclid');
  const fbclid = getUrlParam('fbclid');
  let fbc = getCookie('_fbc');
  
  if (fbclid) {
    fbc = generateFbc(fbclid);
    setCookie('_fbc', fbc);
  }

  const fbp = getFbp();
  const user_agent = navigator.userAgent;

  // Browser Tracking (Pixel/GA4)
  if (window.fbq && (settings?.meta_pixel_id || import.meta.env.VITE_META_PIXEL_ID)) {
    if (data.event_type === 'view') {
      window.fbq('track', 'PageView');
    } else {
      window.fbq('track', 'ViewContent', { // Optimized for Ads: ViewContent on CTA click
        content_ids: [data.product_id],
        content_type: 'product'
      });
    }
  }

  if (window.gtag) {
    if (data.event_type === 'view') {
      window.gtag('event', 'page_view');
    } else {
      // GA4 Event
      window.gtag('event', 'add_to_cart', {
        items: [{ item_id: data.product_id }]
      });

      // Google Ads Conversion
      if (gads_id && gads_label) {
        window.gtag('event', 'conversion', {
          'send_to': `${gads_id}/${gads_label}`,
          'value': 1.0,
          'currency': 'BRL'
        });
      }
    }
  }

  // Server Tracking
  try {
    await fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...data,
        gclid,
        fbp,
        fbc,
        user_agent
      })
    });
  } catch (err) {
    console.error('Tracking error:', err);
  }
}
