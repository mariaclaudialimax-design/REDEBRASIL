import { createClient } from '@supabase/supabase-js';

// Endpoint de reconciliação: consulta conversionReport da Shopee,
// cruza com clicks_tracking, e envia Purchase real ao Meta CAPI.
// Pode ser chamado via cron ou manualmente.

export async function onRequestPost(context) {
  const { env } = context;

  const appId = env.VITE_SHOPEE_APP_ID;
  const secret = env.SHOPEE_SECRET;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  if (!appId || !secret) {
    return jsonResponse({ error: 'Shopee credentials missing' }, 400);
  }

  try {
    // 1. Consultar conversionReport dos últimos 7 dias
    const now = Math.floor(Date.now() / 1000);
    const sevenDaysAgo = now - (7 * 24 * 60 * 60);

    const query = `
      query($startTime: Int!, $endTime: Int!, $limit: Int) {
        conversionReport(startTime: $startTime, endTime: $endTime, limit: $limit) {
          nodes {
            orderId
            checkoutStatus
            orderStatus
            actualAmount
            commissionAmount
            subId1
            subId2
            checkoutTime
            items { productName qty }
          }
          pageInfo { nextCursor }
        }
      }
    `;
    const variables = { startTime: sevenDaysAgo, endTime: now, limit: 50 };
    const body = JSON.stringify({ query, variables });

    const timestamp = Math.floor(Date.now() / 1000);
    const msgUint8 = new TextEncoder().encode(appId + timestamp + body + secret);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
    const sig = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');

    const shopeeRes = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${sig}`
      },
      body
    });

    const shopeeData = await shopeeRes.json();
    const conversions = shopeeData.data?.conversionReport?.nodes || [];
    console.log(`[Reconcile] Found ${conversions.length} conversions in last 7 days`);

    if (conversions.length === 0) {
      return jsonResponse({ success: true, message: 'No conversions found', processed: 0 });
    }

    // 2. Filtrar conversões novas (não processadas ainda)
    const orderIds = conversions.map(c => c.orderId);
    const { data: existing } = await supabase
      .from('shopee_conversions')
      .select('order_id')
      .in('order_id', orderIds);

    const existingIds = new Set((existing || []).map(e => e.order_id));
    const newConversions = conversions.filter(c => !existingIds.has(c.orderId));
    console.log(`[Reconcile] ${newConversions.length} new conversions to process`);

    let purchasesSent = 0;

    // 3. Processar cada nova conversão
    for (const conv of newConversions) {
      // Salvar conversão no banco
      await supabase.from('shopee_conversions').upsert({
        order_id: conv.orderId,
        checkout_status: conv.checkoutStatus,
        order_status: conv.orderStatus,
        actual_amount: parseFloat(conv.actualAmount) || 0,
        commission_amount: parseFloat(conv.commissionAmount) || 0,
        sub_id1: conv.subId1,
        sub_id2: conv.subId2,
        checkout_time: conv.checkoutTime,
        product_name: conv.items?.[0]?.productName || '',
        purchase_sent: false
      }, { onConflict: 'order_id' });

      // Verificar se é nosso (subId contém 'redebrasil' ou começa com 'RB')
      const isOurs = conv.subId1?.startsWith('RB') || 
                     conv.subId1 === 'redebrasil' || 
                     conv.subId2 === 'redebrasil';

      if (!isOurs) {
        console.log(`[Reconcile] Skipping order ${conv.orderId} - not ours (subId1: ${conv.subId1})`);
        continue;
      }

      // 4. Buscar dados do usuário na clicks_tracking (para cliques do site)
      let userData = {};
      if (conv.subId1?.startsWith('RB')) {
        const { data: clickData } = await supabase
          .from('clicks_tracking')
          .select('fbp, fbc, ip_address, user_agent, product_id')
          .eq('shopee_subid', conv.subId1)
          .single();

        if (clickData) {
          userData = {
            fbp: clickData.fbp,
            fbc: clickData.fbc,
            ip: clickData.ip_address,
            user_agent: clickData.user_agent,
            product_id: clickData.product_id
          };
        }
      }

      // 5. Enviar Purchase REAL ao Meta CAPI
      const { data: settings } = await supabase.from('settings').select('*').eq('id', 'global').single();
      const metaPixelId = settings?.meta_pixel_id || env.META_PIXEL_ID;
      const metaAccessToken = settings?.meta_access_token || env.META_ACCESS_TOKEN;

      if (metaPixelId && metaAccessToken) {
        const eventId = `shopee_${conv.orderId}`;
        const metaBody = {
          data: [{
            event_name: 'Purchase',
            event_time: conv.checkoutTime || Math.floor(Date.now() / 1000),
            event_id: eventId,
            action_source: 'website',
            user_data: {
              client_ip_address: userData.ip || '0.0.0.0',
              client_user_agent: userData.user_agent || 'Shopee-Reconcile',
              fbp: userData.fbp || undefined,
              fbc: userData.fbc || undefined
            },
            custom_data: {
              value: parseFloat(conv.actualAmount) || 0,
              currency: 'BRL',
              content_type: 'product',
              content_name: conv.items?.[0]?.productName || 'Shopee Product',
              content_ids: userData.product_id ? [userData.product_id] : [],
              order_id: conv.orderId
            }
          }]
        };

        const metaTestCode = settings?.meta_test_event_code || env.META_TEST_EVENT_CODE;
        if (metaTestCode) metaBody.test_event_code = metaTestCode;

        const metaRes = await fetch(
          `https://graph.facebook.com/v18.0/${metaPixelId}/events?access_token=${metaAccessToken}`,
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(metaBody) }
        );

        const metaResult = await metaRes.json();
        console.log(`[Reconcile] Purchase sent for order ${conv.orderId}:`, metaResult);

        // Marcar como enviado
        await supabase
          .from('shopee_conversions')
          .update({ purchase_sent: true })
          .eq('order_id', conv.orderId);

        purchasesSent++;
      }
    }

    return jsonResponse({
      success: true,
      total_conversions: conversions.length,
      new_conversions: newConversions.length,
      purchases_sent: purchasesSent
    });

  } catch (err) {
    console.error('[Reconcile] Error:', err);
    return jsonResponse({ error: err.message }, 500);
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}
