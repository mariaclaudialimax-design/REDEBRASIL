import { createClient } from '@supabase/supabase-js';

function verifyCronSecret(request, env) {
  const required = String(env.CRON_SECRET || '').trim();
  if (!required) return true;
  const providedCron = String(request.headers.get('x-cron-secret') || '').trim();
  const providedInternal = String(request.headers.get('x-internal-token') || '').trim();
  return providedCron === required || providedInternal === required;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function asMoney(value) {
  const n = Number(String(value ?? '').replace(',', '.'));
  return Number.isFinite(n) ? Number(n.toFixed(2)) : null;
}

function firstTruthy(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && String(value).trim() !== '') return value;
  }
  return null;
}

function normalizeStatus(raw) {
  const value = String(raw || '').trim().toLowerCase();
  if (!value) return 'pending';
  if (['approved', 'paid', 'confirmed'].includes(value)) return 'paid';
  if (['declined', 'cancelled', 'rejected', 'void'].includes(value)) return 'cancelled';
  return value;
}

function toIso(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

async function fetchAwinTransactions({ env, startDate, endDate }) {
  const awinToken = String(env.AWIN_API_TOKEN || '').trim();
  const publisherId = String(env.AWIN_PUBLISHER_ID || '').trim();
  if (!awinToken || !publisherId) {
    throw new Error('Configure AWIN_API_TOKEN e AWIN_PUBLISHER_ID para sincronizar transações.');
  }

  const params = new URLSearchParams({
    startDate,
    endDate,
    timezone: 'UTC',
    dateType: 'transaction',
    showBasketProducts: 'true',
  });

  const response = await fetch(`https://api.awin.com/publishers/${publisherId}/transactions?${params.toString()}`, {
    headers: { Authorization: `Bearer ${awinToken}` },
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Falha ao buscar transações AWIN (${response.status}): ${text.slice(0, 220)}`);
  }

  const payload = await response.json().catch(() => null);
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.transactions)) return payload.transactions;
  return [];
}

function mapTransaction(raw, publisherId) {
  const clickRef = String(firstTruthy(raw?.clickRef, raw?.clickref, raw?.customParameters?.clickRef, raw?.customParameters?.clickref) || '').trim();
  const transactionId = String(firstTruthy(raw?.id, raw?.transactionId, raw?.transactionID) || '').trim();
  if (!transactionId) return null;

  const advertiser = raw?.advertiser || {};
  return {
    awin_transaction_id: transactionId,
    awin_order_reference: String(firstTruthy(raw?.orderRef, raw?.orderReference, raw?.customId) || '').trim() || null,
    awin_click_ref: clickRef || null,
    awin_advertiser_id: Number(firstTruthy(advertiser?.id, raw?.advertiserId, raw?.merchantId) || 0) || null,
    awin_advertiser_name: String(firstTruthy(advertiser?.name, raw?.advertiserName, raw?.merchantName) || '').trim() || null,
    awin_publisher_id: Number(publisherId) || null,
    awin_amount: asMoney(firstTruthy(raw?.saleAmount?.amount, raw?.saleAmount, raw?.amount?.amount, raw?.basketAmount)),
    awin_commission: asMoney(firstTruthy(raw?.commissionAmount?.amount, raw?.commissionAmount, raw?.commission, raw?.publisherCommission)),
    awin_currency: String(firstTruthy(raw?.saleAmount?.currency, raw?.commissionAmount?.currency, raw?.currency, 'BRL') || 'BRL').trim(),
    awin_status: String(firstTruthy(raw?.status, raw?.commissionStatus, raw?.transactionStatus) || 'pending').trim(),
    awin_transaction_date: toIso(firstTruthy(raw?.transactionDate, raw?.date, raw?.createdOn)),
    awin_validation_date: toIso(firstTruthy(raw?.validationDate, raw?.approvedDate)),
    awin_amendment_date: toIso(firstTruthy(raw?.amendedDate, raw?.updatedAt, raw?.lastUpdated)),
    raw_payload: raw,
  };
}

async function reconcileTransaction(supabase, transaction) {
  const clickRef = String(transaction.awin_click_ref || '').trim();
  if (!clickRef) return { clickId: null, productId: null, couponId: null };

  const { data: click } = await supabase
    .from('clicks_tracking')
    .select('id,product_id,coupon_id')
    .or(`awin_click_ref.eq.${clickRef},external_click_ref.eq.${clickRef}`)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!click?.id) return { clickId: null, productId: null, couponId: null };

  await supabase
    .from('clicks_tracking')
    .update({
      converted: true,
      converted_at: transaction.awin_transaction_date || new Date().toISOString(),
      awin_transaction_id: transaction.awin_transaction_id,
      awin_amount: transaction.awin_amount,
      awin_commission: transaction.awin_commission,
      awin_status: transaction.awin_status,
    })
    .eq('id', click.id);

  await supabase
    .from('conversions')
    .upsert({
      order_id: transaction.awin_transaction_id,
      product_id: click.product_id || click.coupon_id || null,
      platform: 'awin',
      amount: transaction.awin_amount,
      commission: transaction.awin_commission,
      status: normalizeStatus(transaction.awin_status),
      external_id: clickRef,
    }, { onConflict: 'order_id' });

  return {
    clickId: click.id,
    productId: click.product_id || null,
    couponId: click.coupon_id || null,
  };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!verifyCronSecret(request, env)) {
    return jsonResponse({ error: 'Não autorizado.' }, 401);
  }

  const publisherId = String(env.AWIN_PUBLISHER_ID || '').trim();
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
  const lookbackHours = clampNumber(env.AWIN_TRANSACTION_LOOKBACK_HOURS, 1, 24 * 30, 24 * 7);
  const endDate = new Date().toISOString();
  const startDate = new Date(Date.now() - lookbackHours * 60 * 60 * 1000).toISOString();

  try {
    const transactions = await fetchAwinTransactions({ env, startDate, endDate });
    let matched = 0;
    let inserted = 0;

    for (const raw of transactions) {
      const mapped = mapTransaction(raw, publisherId);
      if (!mapped) continue;

      const match = await reconcileTransaction(supabase, mapped);
      if (match.clickId) matched += 1;

      const { error } = await supabase
        .from('awin_transactions')
        .upsert({
          ...mapped,
          matched_click_id: match.clickId,
          matched_product_id: match.productId,
          matched_coupon_id: match.couponId,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'awin_transaction_id' });

      if (error) throw error;
      inserted += 1;
    }

    return jsonResponse({
      success: true,
      fetched: transactions.length,
      upserted: inserted,
      matched_clicks: matched,
      start_date: startDate,
      end_date: endDate,
    });
  } catch (error) {
    console.error('[AWIN transactions sync]', error);
    return jsonResponse({ error: error.message || 'Falha ao sincronizar transações AWIN.' }, 500);
  }
}
