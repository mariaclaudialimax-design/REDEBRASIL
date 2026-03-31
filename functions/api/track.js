import { shouldHardBlockByCountry, shouldSkipHeavyTracking } from '../_utils/request-guards.js';

export async function onRequestPost(context) {
  try {
    if (shouldHardBlockByCountry({ request: context.request, env: context.env })) {
      return new Response(JSON.stringify({ success: false, blocked: true, reason: 'country_restricted' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (shouldSkipHeavyTracking({ request: context.request, env: context.env })) {
      return new Response(JSON.stringify({ success: true, skipped: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const body = await context.request.json();

    const {
      event_id,
      product_id,
      event_type,
      event_source_url,
      gclid,
      ga_client_id,
      fbp,
      fbc,
      user_agent,
      email,
      external_id,
      value,
      currency,
      user_data
    } = body;

    const ip = context.request.headers.get("CF-Connecting-IP") || "0.0.0.0";
    const cf = context.request.cf || {};
    
    function normalizeGeo(str) {
      if (!str) return "";
      return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
    }

    const country = normalizeGeo(context.request.headers.get("cf-ipcountry") || cf.country);
    const region = normalizeGeo(cf.region || cf.regionCode || context.request.headers.get("cf-region"));
    const city = normalizeGeo(cf.city || context.request.headers.get("cf-ipcity"));

    // 0. Buscar configurações do Supabase
    let settings = {};
    try {
      const settingsResponse = await fetch(`${context.env.SUPABASE_URL}/rest/v1/settings?id=eq.global&select=*`, {
        headers: {
          "apikey": context.env.SUPABASE_SERVICE_KEY,
          "Authorization": `Bearer ${context.env.SUPABASE_SERVICE_KEY}`
        }
      });
      if (settingsResponse.ok) {
        const data = await settingsResponse.json();
        if (data && data.length > 0) settings = data[0];
      }
    } catch (e) {
      console.error("Error fetching settings:", e);
    }

    const metaPixelId = settings.meta_pixel_id || context.env.META_PIXEL_ID;
    const metaAccessToken = settings.meta_access_token || context.env.META_ACCESS_TOKEN;
    const metaTestCode = settings.meta_test_event_code || context.env.META_TEST_EVENT_CODE;
    const gaMeasurementId = settings.ga_id || context.env.GA4_MEASUREMENT_ID;
    const gaApiSecret = settings.ga_api_secret || context.env.GA4_API_SECRET;

    // 1. Salvar no Supabase
    async function insertEvent(payload) {
      const response = await fetch(`${context.env.SUPABASE_URL}/rest/v1/events`, {
        method: "POST",
        headers: {
          "apikey": context.env.SUPABASE_SERVICE_KEY,
          "Authorization": `Bearer ${context.env.SUPABASE_SERVICE_KEY}`,
          "Content-Type": "application/json",
          "Prefer": "return=minimal"
        },
        body: JSON.stringify(payload)
      });
      if (response.ok) return true;
      const errorText = await response.text().catch(() => "");
      return { ok: false, errorText };
    }

    const basePayload = {
      product_id, event_type, gclid, fbp, fbc, user_agent, ip, city, region, country,
      user_id: external_id, email, value, currency, event_id
    };

    const fullPayload = {
      ...basePayload,
      event_source_url: event_source_url || null,
      ga_client_id: ga_client_id || null,
    };

    const insertResult = await insertEvent(fullPayload);
    if (insertResult !== true) {
      const fallbackResult = await insertEvent(basePayload);
      if (fallbackResult !== true) {
        console.error('[track] failed to persist event:', insertResult.errorText || fallbackResult.errorText || 'unknown');
      }
    }

    // Helper function for SHA-256
    async function hash(string) {
      if (!string) return null;
      const normalized = string.toLowerCase().trim().replace(/[^a-z0-9]/g, "");
      const msgUint8 = new TextEncoder().encode(normalized);
      const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
    }

    const hashedEmail = await hash(user_data?.em);
    const hashedFirstName = await hash(user_data?.fn);
    const hashedCity = await hash(city);
    const hashedRegion = await hash(region);
    const hashedCountry = await hash(country);

    // 2. META CAPI
    if (metaPixelId && metaAccessToken) {
      // Mapeamento correto de eventos:
      // view -> ViewContent | click -> InitiateCheckout | purchase -> Purchase
      const eventMap = {
        'view': 'ViewContent',
        'click': 'InitiateCheckout',
        'purchase': 'Purchase',
        'page_view': 'PageView',
        'lead': 'Lead'
      };
      const metaEventName = eventMap[event_type] || 'PageView';

      const metaBody = {
        data: [{
          event_name: metaEventName,
          event_time: Math.floor(Date.now() / 1000),
          event_id: event_id,
          action_source: "website",
          event_source_url: event_source_url || null,
          user_data: {
            client_ip_address: ip, client_user_agent: user_agent, fbp, fbc,
            em: hashedEmail, fn: hashedFirstName,
            ct: hashedCity, st: hashedRegion, country: hashedCountry,
            external_id: external_id
          },
          custom_data: {
            content_ids: [product_id],
            content_name: body.product_name,
            content_type: "product",
            value: parseFloat(value) || 1.0,
            currency: currency || 'BRL'
          }
        }]
      };

      if (metaTestCode) metaBody.test_event_code = metaTestCode;

      await fetch(`https://graph.facebook.com/v18.0/${metaPixelId}/events?access_token=${metaAccessToken}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(metaBody)
      });
    }

    // 3. GA4 SERVER
    if (gaMeasurementId && gaApiSecret) {
      const gaEventName =
        event_type === "click"
          ? "begin_checkout"
          : event_type === "purchase"
          ? "purchase"
          : event_type === "view"
          ? "view_item"
          : event_type === "lead"
          ? "generate_lead"
          : "page_view";

      await fetch(`https://www.google-analytics.com/mp/collect?measurement_id=${gaMeasurementId}&api_secret=${gaApiSecret}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: ga_client_id || gclid || crypto.randomUUID(),
          events: [{
            name: gaEventName,
            params: {
              item_id: product_id,
              item_name: body.product_name || undefined,
              value: parseFloat(value) || undefined,
              currency: currency || 'BRL',
              page_location: event_source_url || undefined
            }
          }]
        })
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 500, headers: { "Content-Type": "application/json" }
    });
  }
}
