import { createClient } from '@supabase/supabase-js';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function firstTruthy(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && String(value).trim() !== '') return value;
  }
  return null;
}

function asMoney(value) {
  const n = Number(String(value ?? '').replace(',', '.'));
  return Number.isFinite(n) ? Number(n.toFixed(2)) : null;
}

async function handleNotification(context, payload) {
  const { env } = context;
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

  const transactionId = String(firstTruthy(payload?.id, payload?.transactionId, payload?.transactionID) || '').trim();
  const clickRef = String(firstTruthy(payload?.clickRef, payload?.clickref) || '').trim();

  if (!transactionId) {
    return jsonResponse({ success: true, ignored: true, reason: 'Sem transaction id.' });
  }

  let matchedClick = null;
  if (clickRef) {
    const { data } = await supabase
      .from('clicks_tracking')
      .select('id,product_id,coupon_id')
      .or(`awin_click_ref.eq.${clickRef},external_click_ref.eq.${clickRef}`)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    matchedClick = data || null;
  }

  await supabase
    .from('awin_transactions')
    .upsert({
      awin_transaction_id: transactionId,
      awin_order_reference: String(firstTruthy(payload?.orderRef, payload?.orderReference) || '').trim() || null,
      awin_click_ref: clickRef || null,
      awin_advertiser_id: Number(firstTruthy(payload?.advertiser?.id, payload?.advertiserId) || 0) || null,
      awin_advertiser_name: String(firstTruthy(payload?.advertiser?.name, payload?.advertiserName) || '').trim() || null,
      awin_publisher_id: Number(env.AWIN_PUBLISHER_ID || 0) || null,
      awin_amount: asMoney(firstTruthy(payload?.saleAmount?.amount, payload?.saleAmount, payload?.amount)),
      awin_commission: asMoney(firstTruthy(payload?.commissionAmount?.amount, payload?.commissionAmount, payload?.commission)),
      awin_currency: String(firstTruthy(payload?.saleAmount?.currency, payload?.currency, 'BRL') || 'BRL').trim(),
      awin_status: String(firstTruthy(payload?.status, payload?.commissionStatus, 'pending') || 'pending').trim(),
      awin_transaction_date: payload?.transactionDate || payload?.date || null,
      awin_validation_date: payload?.validationDate || null,
      awin_amendment_date: payload?.amendedDate || payload?.updatedAt || null,
      matched_click_id: matchedClick?.id || null,
      matched_product_id: matchedClick?.product_id || null,
      matched_coupon_id: matchedClick?.coupon_id || null,
      raw_payload: payload,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'awin_transaction_id' });

  return jsonResponse({ success: true });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const payload = await request.json().catch(() => ({}));
    return await handleNotification(context, payload);
  } catch (error) {
    console.error('[AWIN notification]', error);
    return jsonResponse({ error: error.message || 'Falha ao receber notificação AWIN.' }, 500);
  }
}

export async function onRequestGet(context) {
  try {
    const { request } = context;
    const url = new URL(request.url);
    const payload = Object.fromEntries(url.searchParams.entries());
    return await handleNotification(context, payload);
  } catch (error) {
    console.error('[AWIN notification GET]', error);
    return jsonResponse({ error: error.message || 'Falha ao receber notificação AWIN.' }, 500);
  }
}
