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
  product: any;
  event_type: 'view' | 'click';
}) {
  const event_id = crypto.randomUUID();
  const settings = await getSettings();
  const { data: { user } } = await supabase.auth.getUser();
  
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
  const product = data.product;

  // Browser Tracking (Pixel/GA4)
  if (window.fbq && (settings?.meta_pixel_id || import.meta.env.VITE_META_PIXEL_ID)) {
    // Advanced Matching: Enviar dados do usuário logado se houver
    if (user?.email) {
      window.fbq('set', 'user_data', { 
        em: user.email.toLowerCase().trim(),
        fn: user.user_metadata?.full_name?.split(' ')[0],
        external_id: user.id
      });
    }

    if (data.event_type === 'view') {
      // @ts-ignore
      (window as any).fbq('track', 'ViewContent', {
        content_ids: [product?.id],
        content_name: product?.name,
        content_category: product?.platform,
        content_type: 'product',
        contents: [
          {
            id: product?.id,
            quantity: 1
          }
        ],
        value: product?.price || 1.0,
        currency: 'BRL'
      }, { eventID: event_id });
    } else {
      // Click no "Comprar" → InitiateCheckout (NÃO Purchase)
      // O Meta só deve receber Purchase quando a compra for confirmada pela Shopee
      // @ts-ignore
      (window as any).fbq('track', 'InitiateCheckout', { 
        content_ids: [product?.id],
        content_name: product?.name,
        content_category: product?.platform,
        content_type: 'product',
        contents: [
          {
            id: product?.id,
            quantity: 1
          }
        ],
        value: product?.price || 1.0,
        currency: 'BRL'
      }, { eventID: event_id });
    }
  }

  if (window.gtag) {
    if (data.event_type === 'view') {
      window.gtag('event', 'page_view', {
        page_title: product?.name,
        page_location: window.location.href,
        content_id: product?.id
      });
    } else {
      // GA4 Event
      window.gtag('event', 'view_item', {
        currency: 'BRL',
        value: product?.price || 1.0,
        items: [{
          item_id: product?.id,
          item_name: product?.name,
          item_brand: product?.platform,
          price: product?.price
        }]
      });

      // Google Ads Conversion
      if (gads_id && gads_label) {
        window.gtag('event', 'conversion', {
          'send_to': `${gads_id}/${gads_label}`,
          'value': product?.price || 1.0,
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
        event_id,
        product_id: product?.id,
        product_name: product?.name,
        event_type: data.event_type,
        gclid,
        fbp,
        fbc,
        user_agent,
        value: product?.price,
        currency: 'BRL',
        email: user?.email,
        external_id: user?.id,
        user_data: {
          client_ip_address: null, // O servidor Cloudflare Function pode preencher isso
          client_user_agent: user_agent,
          em: user?.email ? user.email.toLowerCase().trim() : null,
          fn: user?.user_metadata?.full_name?.split(' ')[0] || null
        }
      })
    });
  } catch (err) {
    console.error('Tracking error:', err);
  }
}

export async function initAdvancedTracking(pixelId: string) {
  const { data: { user } } = await supabase.auth.getUser();

  if (window.fbq) {
    if (user?.email) {
      window.fbq('init', pixelId, {
        em: user.email.toLowerCase().trim(),
        fn: user.user_metadata?.full_name?.split(' ')[0],
        external_id: user.id
      });
    } else {
      window.fbq('init', pixelId);
    }
  }
}

export async function trackPageView(url: string) {
  const event_id = crypto.randomUUID();
  const settings = await getSettings();
  const { data: { user } } = await supabase.auth.getUser();

  let fbc = getCookie('_fbc');
  const fbclid = getUrlParam('fbclid');
  if (fbclid) {
    fbc = generateFbc(fbclid);
    setCookie('_fbc', fbc);
  }
  const fbp = getFbp();

  if (window.fbq && (settings?.meta_pixel_id || import.meta.env.VITE_META_PIXEL_ID)) {
    // @ts-ignore - Allow eventID for deduplication
    window.fbq('track', 'PageView', {}, { eventID: event_id });
  }

  // Server Tracking for PageView
  try {
    await fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_id,
        event_type: 'page_view',
        gclid: getCookie('gclid') || getUrlParam('gclid'),
        fbp,
        fbc,
        user_agent: navigator.userAgent,
        email: user?.email,
        external_id: user?.id,
        user_data: {
          client_user_agent: navigator.userAgent,
          em: user?.email ? user.email.toLowerCase().trim() : null,
          fn: user?.user_metadata?.full_name?.split(' ')[0] || null
        }
      })
    });
  } catch (err) {}
}

export async function trackWhatsAppClick() {
  const event_id = crypto.randomUUID();
  const settings = await getSettings();

  if (window.fbq && (settings?.meta_pixel_id || import.meta.env.VITE_META_PIXEL_ID)) {
    // @ts-ignore
    window.fbq('track', 'Lead', { content_name: 'WhatsApp Group' }, { eventID: event_id });
  }

  // Server Tracking for WhatsApp Click
  try {
    await fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_id,
        event_type: 'lead',
        product_name: 'WhatsApp Group',
        gclid: getCookie('gclid') || getUrlParam('gclid'),
        fbp: getFbp(),
        fbc: getCookie('_fbc'),
        user_agent: navigator.userAgent
      })
    });
  } catch (err) {}
}
