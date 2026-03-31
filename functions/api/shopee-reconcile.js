import { createClient } from '@supabase/supabase-js';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function statusToText(value) {
  return String(value || '').trim().toLowerCase();
}

function isEligiblePurchase(conversion) {
  const orderStatus = statusToText(conversion.orderStatus);
  const checkoutStatus = statusToText(conversion.checkoutStatus);
  const positiveStatusWords = ['completed', 'delivered', 'paid', 'finished', 'confirmed', 'success'];
  return positiveStatusWords.some((word) => orderStatus.includes(word) || checkoutStatus.includes(word));
}

function isOurConversion(conversion) {
  const sub1 = String(conversion.subId1 || '');
  const sub2 = String(conversion.subId2 || '');
  return sub1.startsWith('RB') || sub1 === 'redebrasil' || sub2 === 'redebrasil';
}

async function shopeeSignature(appId, secret, body, timestamp) {
  const msgUint8 = new TextEncoder().encode(appId + timestamp + body + secret);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function fetchConversionPages(appId, secret, maxPages = 10) {
  const now = Math.floor(Date.now() / 1000);
  const sevenDaysAgo = now - 7 * 24 * 60 * 60;
  let cursor = null;
  let page = 0;
  const all = [];

  while (page < maxPages) {
    const query = `
      query($startTime: Int!, $endTime: Int!, $limit: Int, $cursor: String) {
        conversionReport(startTime: $startTime, endTime: $endTime, limit: $limit, cursor: $cursor) {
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

    const variables = { startTime: sevenDaysAgo, endTime: now, limit: 100, cursor };
    const body = JSON.stringify({ query, variables });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = await shopeeSignature(appId, secret, body, timestamp);

    const response = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`,
      },
      body,
    });

    const payload = await response.json().catch(() => ({}));
    const nodes = payload?.data?.conversionReport?.nodes || [];
    const nextCursor = payload?.data?.conversionReport?.pageInfo?.nextCursor || null;

    all.push(...nodes);
    page += 1;
    cursor = nextCursor;
    if (!cursor || nodes.length === 0) break;
  }

  return all;
}

async function sendMetaPurchase({ env, supabase, conversion, clickData }) {
  const { data: settings } = await supabase.from('settings').select('*').eq('id', 'global').single();
  const metaPixelId = settings?.meta_pixel_id || env.META_PIXEL_ID;
  const metaAccessToken = settings?.meta_access_token || env.META_ACCESS_TOKEN;

  if (!metaPixelId || !metaAccessToken) {
    return { ok: false, reason: 'missing_meta_credentials' };
  }

  const eventId = `shopee_${conversion.orderId}`;
  const value = parseFloat(conversion.actualAmount) || 0;
  const userData = {
    client_ip_address: clickData?.ip_address || '0.0.0.0',
    client_user_agent: clickData?.user_agent || 'Shopee-Reconcile',
    fbp: clickData?.fbp || undefined,
    fbc: clickData?.fbc || undefined,
  };

  const metaBody = {
    data: [
      {
        event_name: 'Purchase',
        event_time: conversion.checkoutTime || Math.floor(Date.now() / 1000),
        event_id: eventId,
        action_source: 'website',
        user_data: userData,
        custom_data: {
          value,
          currency: 'BRL',
          content_type: 'product',
          content_name: conversion.items?.[0]?.productName || 'Shopee Product',
          content_ids: clickData?.product_id ? [clickData.product_id] : [],
          order_id: conversion.orderId,
        },
      },
    ],
  };

  const metaTestCode = settings?.meta_test_event_code || env.META_TEST_EVENT_CODE;
  if (metaTestCode) metaBody.test_event_code = metaTestCode;

  const response = await fetch(
    `https://graph.facebook.com/v18.0/${metaPixelId}/events?access_token=${metaAccessToken}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metaBody),
    },
  );
  const result = await response.json().catch(() => ({}));

  const ok = response.ok && !result?.error;
  return { ok, result };
}

export async function onRequestPost(context) {
  const { env } = context;
  const appId = env.VITE_SHOPEE_APP_ID;
  const secret = env.SHOPEE_SECRET;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  if (!appId || !secret) {
    return jsonResponse({ error: 'Shopee credentials missing' }, 400);
  }

  try {
    const conversions = await fetchConversionPages(appId, secret, 10);
    if (!conversions.length) {
      return jsonResponse({ success: true, total_conversions: 0, processed: 0, purchases_sent: 0 });
    }

    const orderIds = conversions.map((conversion) => conversion.orderId);
    const { data: existingRows } = await supabase
      .from('shopee_conversions')
      .select('order_id,purchase_sent')
      .in('order_id', orderIds);

    const existingMap = new Map((existingRows || []).map((row) => [row.order_id, row]));
    let processed = 0;
    let purchasesSent = 0;
    let skippedNotOurs = 0;
    let skippedNotEligible = 0;

    for (const conversion of conversions) {
      const existing = existingMap.get(conversion.orderId);
      const alreadySent = !!existing?.purchase_sent;

      // Upsert sempre para manter status/valores atualizados nos relatórios
      await supabase.from('shopee_conversions').upsert(
        {
          order_id: conversion.orderId,
          checkout_status: conversion.checkoutStatus,
          order_status: conversion.orderStatus,
          actual_amount: parseFloat(conversion.actualAmount) || 0,
          commission_amount: parseFloat(conversion.commissionAmount) || 0,
          sub_id1: conversion.subId1,
          sub_id2: conversion.subId2,
          checkout_time: conversion.checkoutTime,
          product_name: conversion.items?.[0]?.productName || '',
          purchase_sent: alreadySent,
        },
        { onConflict: 'order_id' },
      );

      processed += 1;
      if (alreadySent) continue;
      if (!isOurConversion(conversion)) {
        skippedNotOurs += 1;
        continue;
      }
      if (!isEligiblePurchase(conversion)) {
        skippedNotEligible += 1;
        continue;
      }

      let clickData = null;
      if (String(conversion.subId1 || '').startsWith('RB')) {
        const { data } = await supabase
          .from('clicks_tracking')
          .select('fbp,fbc,ip_address,user_agent,product_id')
          .eq('shopee_subid', conversion.subId1)
          .maybeSingle();
        clickData = data || null;
      }

      const meta = await sendMetaPurchase({ env, supabase, conversion, clickData });
      if (meta.ok) {
        await supabase
          .from('shopee_conversions')
          .update({ purchase_sent: true })
          .eq('order_id', conversion.orderId);
        purchasesSent += 1;
      } else {
        console.error(`[Reconcile] Meta purchase failed for ${conversion.orderId}:`, meta.result || meta.reason);
      }
    }

    return jsonResponse({
      success: true,
      total_conversions: conversions.length,
      processed,
      purchases_sent: purchasesSent,
      skipped_not_ours: skippedNotOurs,
      skipped_not_eligible: skippedNotEligible,
    });
  } catch (err) {
    console.error('[Reconcile] Error:', err);
    return jsonResponse({ error: err.message || 'reconcile_failed' }, 500);
  }
}

