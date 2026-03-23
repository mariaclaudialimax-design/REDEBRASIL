export async function onRequestPost(context) {
  try {
    const body = await context.request.json();

    const {
      product_id,
      event_type,
      gclid,
      fbp,
      fbc,
      user_agent,
      email,
      external_id,
      value,
      currency,
      user_data // Novos dados de matching avançado
    } = body;

    const ip = context.request.headers.get("CF-Connecting-IP") || "0.0.0.0";
    // user_agent is already extracted from body

    // 0. Buscar configurações do Supabase (prioridade para o banco de dados)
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
        if (data && data.length > 0) {
          settings = data[0];
        }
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
    // Usando fetch direto para evitar dependências pesadas na function se possível, 
    // mas o usuário pediu integração com env vars do context.
    const supabaseResponse = await fetch(`${context.env.SUPABASE_URL}/rest/v1/events`, {
      method: "POST",
      headers: {
        "apikey": context.env.SUPABASE_SERVICE_KEY,
        "Authorization": `Bearer ${context.env.SUPABASE_SERVICE_KEY}`,
        "Content-Type": "application/json",
        "Prefer": "return=minimal"
      },
      body: JSON.stringify({
        product_id,
        event_type,
        gclid,
        fbp,
        fbc,
        user_agent,
        ip,
        user_id: external_id,
        email: email,
        value: value || 0,
        currency: currency || 'BRL'
      })
    });

    // Helper function for SHA-256 hashing required by Meta
    async function hash(string) {
      if (!string) return null;
      const msgUint8 = new TextEncoder().encode(string.toLowerCase().trim());
      const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
    }

    const hashedEmail = await hash(user_data?.em);
    const hashedFirstName = await hash(user_data?.fn);

    // 2. META CAPI (Conversion API)
    if (metaPixelId && metaAccessToken) {
      const metaBody = {
        data: [{
          event_name: (event_type === "view" || event_type === "click") ? "ViewContent" : "PageView",
          event_time: Math.floor(Date.now() / 1000),
          action_source: "website",
          user_data: {
            client_ip_address: ip,
            client_user_agent: user_agent,
            fbp,
            fbc,
            em: hashedEmail,
            fn: hashedFirstName,
            external_id: external_id
          },
          custom_data: {
            content_ids: [product_id],
            content_name: body.product_name, // Supondo que o nome venha no body
            content_type: "product",
            value: parseFloat(value) || 1.0, // Garantir que nunca seja 0
            currency: currency || 'BRL'
          }
        }]
      };

      if (metaTestCode) {
        metaBody.test_event_code = metaTestCode;
      }

      await fetch(`https://graph.facebook.com/v18.0/${metaPixelId}/events?access_token=${metaAccessToken}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(metaBody)
      });
    }

    // 3. GA4 SERVER (Measurement Protocol)
    if (gaMeasurementId && gaApiSecret) {
      await fetch(`https://www.google-analytics.com/mp/collect?measurement_id=${gaMeasurementId}&api_secret=${gaApiSecret}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: gclid || crypto.randomUUID(),
          events: [{
            name: event_type === "click" ? "view_item" : "page_view",
            params: {
              item_id: product_id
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
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
