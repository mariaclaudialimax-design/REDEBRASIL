import { shouldHardBlockByCountry, shouldSkipHeavyTracking } from '../_utils/request-guards.js';
import {
  generateAwinTrackingLink,
  getAwinAdvertiserByPlatform,
  isLikelyAwinEntity,
  resolveAwinDestinationUrl,
} from './_awin.js';

const TABLE_COLUMNS_CACHE = new Map();

function readCookie(cookieHeader, name) {
  const match = String(cookieHeader || '').match(new RegExp(`(?:^|; )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function makeFbp() {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1_000_000_000);
  return `fb.1.${timestamp}.${random}`;
}

function makeFbc(fbclid) {
  return `fb.1.${Date.now()}.${fbclid}`;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sha256Hex(input) {
  const data = new TextEncoder().encode(String(input || ''));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest)).map((n) => n.toString(16).padStart(2, '0')).join('');
}

function makeClickId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `clk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function appendTrackingCookies(headers, fbp, fbc, clickId) {
  const maxAge = 90 * 24 * 60 * 60;
  headers.append('Set-Cookie', `_fbp=${encodeURIComponent(fbp)}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
  if (fbc) {
    headers.append('Set-Cookie', `_fbc=${encodeURIComponent(fbc)}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
  }
  if (clickId) {
    headers.append('Set-Cookie', `rb_last_click_id=${encodeURIComponent(clickId)}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
  }
}

function appendSubid(urlValue, clickId) {
  if (!urlValue) return urlValue;
  try {
    const parsed = new URL(urlValue);
    if (!parsed.searchParams.get('subid')) parsed.searchParams.set('subid', clickId);
    if (!parsed.searchParams.get('click_id')) parsed.searchParams.set('click_id', clickId);
    return parsed.toString();
  } catch {
    const join = String(urlValue).includes('?') ? '&' : '?';
    return `${urlValue}${join}subid=${encodeURIComponent(clickId)}&click_id=${encodeURIComponent(clickId)}`;
  }
}

async function generateShopeeShortLink(originUrl, clickId, appId, secret, extraSubIds = []) {
  if (!originUrl || !appId || !secret) return null;

  const query = `mutation($input: ShortLinkInput!) { generateShortLink(input: $input) { shortLink } }`;
  const subIds = [clickId, ...extraSubIds, 'redebrasil']
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .slice(0, 5);
  const variables = { input: { originUrl, subIds } };
  const body = JSON.stringify({ query, variables });
  const timestamp = Math.floor(Date.now() / 1000);
  const signaturePayload = appId + timestamp + body + secret;
  const msgUint8 = new TextEncoder().encode(signaturePayload);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const signature = Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, '0')).join('');

  const response = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`,
    },
    body,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.errors?.length) {
    console.error('[redirect][shopee-shortlink] failed', {
      status: response.status,
      errors: data?.errors || null,
      originUrl,
    });
    return null;
  }
  return data?.data?.generateShortLink?.shortLink || null;
}

function isPlainShopeeProductUrl(urlValue) {
  try {
    const parsed = new URL(String(urlValue || ''));
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    return host.includes('shopee.com.br') && path.includes('/product/');
  } catch {
    return false;
  }
}

function normalizeAffiliateId(value) {
  const clean = String(value || '').trim();
  if (!clean) return '';
  if (clean.startsWith('an_')) return clean.slice(3);
  return clean;
}

function normalizeSourceToken(value, fallback = 'site') {
  const normalized = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 80);
  return normalized || fallback;
}

function resolveConversionSource(requestUrl) {
  const srcRaw = String(requestUrl.searchParams.get('src') || requestUrl.searchParams.get('s') || '').toLowerCase().trim();
  const srcDetailRaw = String(requestUrl.searchParams.get('src_detail') || requestUrl.searchParams.get('d') || '').trim();

  let base = 'site';
  if (srcRaw === 'wa' || srcRaw === 'whatsapp') base = 'whatsapp';
  else if (srcRaw === 'tg' || srcRaw === 'telegram') base = 'telegram';
  else if (srcRaw === 'share') base = 'share';

  const detail = normalizeSourceToken(srcDetailRaw, '');
  return detail ? `${base}:${detail}`.slice(0, 80) : base;
}

function encodeContentSegment(value, fallback = 'na') {
  return String(value || fallback)
    .replace(/[^a-zA-Z0-9]+/g, '')
    .slice(0, 36) || fallback;
}

function buildShopeeSubIdParts({ source, clickId, visitorId, entityId, sessionId }) {
  return [
    encodeContentSegment(source || 'site', 'site'),
    encodeContentSegment(clickId || 'na'),
    encodeContentSegment(visitorId || 'anon', 'anon'),
    encodeContentSegment(entityId || 'na'),
    encodeContentSegment(sessionId || 'na'),
  ];
}

function buildShopeeUtmContent(input) {
  return buildShopeeSubIdParts(input).join('-');
}

function buildShopeeAffiliateUrl(originUrl, clickId, affiliateId, utm = {}) {
  if (!originUrl) return originUrl;
  const normalizedAffiliateId = normalizeAffiliateId(affiliateId);
  if (!normalizedAffiliateId) return originUrl;

  const sourceToken = `an_${normalizedAffiliateId}`;

  try {
    const parsed = new URL(originUrl);
    const params = parsed.searchParams;
    params.set('mmp_pid', sourceToken);
    params.set('uls_trackid', clickId);
    params.set('utm_medium', 'affiliates');
    params.set('utm_source', sourceToken);
    params.set('utm_campaign', String(utm.campaign || `id_${clickId.slice(0, 12)}`));
    params.set('utm_term', String(utm.term || clickId));
    params.set('utm_content', String(utm.content || 'site-subid1-subid2-subid3-subid4'));
    return parsed.toString();
  } catch {
    const join = String(originUrl).includes('?') ? '&' : '?';
    const q = new URLSearchParams();
    q.set('mmp_pid', sourceToken);
    q.set('uls_trackid', clickId);
    q.set('utm_medium', 'affiliates');
    q.set('utm_source', sourceToken);
    q.set('utm_campaign', String(utm.campaign || `id_${clickId.slice(0, 12)}`));
    q.set('utm_term', String(utm.term || clickId));
    q.set('utm_content', String(utm.content || 'site-subid1-subid2-subid3-subid4'));
    return `${originUrl}${join}${q.toString()}`;
  }
}

async function resolveShopeeCredentials(env, db) {
  let appId = String(env.VITE_SHOPEE_APP_ID || '').trim();
  let secret = String(env.SHOPEE_SECRET || '').trim();
  let affiliateId = normalizeAffiliateId(env.SHOPEE_AFFILIATE_ID || env.VITE_SHOPEE_AFFILIATE_ID || appId);

  if ((!appId || !secret) && db) {
    const settings = await db.prepare("SELECT shopee_app_id, shopee_secret, shopee_affiliate_id FROM settings WHERE id = 'global'").first();
    if (settings) {
      if (!appId) appId = String(settings?.shopee_app_id || '').trim();
      if (!secret) secret = String(settings?.shopee_secret || '').trim();
      if (!affiliateId) affiliateId = normalizeAffiliateId(settings?.shopee_affiliate_id || settings?.shopee_app_id || '');
    }
  }

  if (!affiliateId) affiliateId = normalizeAffiliateId(appId);
  return { appId, secret, affiliateId };
}

async function getTableColumns(db, table) {
  if (TABLE_COLUMNS_CACHE.has(table)) return TABLE_COLUMNS_CACHE.get(table);
  const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
  const columns = new Set((results || []).map((row) => row.name));
  TABLE_COLUMNS_CACHE.set(table, columns);
  return columns;
}

async function insertClickTracking(db, row) {
  const columns = await getTableColumns(db, 'clicks_tracking');
  const keys = Object.keys(row).filter((key) => columns.has(key));
  if (!keys.length) return;

  const placeholders = keys.map(() => '?').join(', ');
  const sql = `INSERT OR IGNORE INTO clicks_tracking (${keys.join(', ')}) VALUES (${placeholders})`;
  const values = keys.map((key) => {
    const value = row[key];
    return value === undefined ? null : value;
  });

  await db.prepare(sql).bind(...values).run();
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (shouldHardBlockByCountry({ request, env })) {
    return new Response('Acesso indisponivel para esta regiao.', { status: 403 });
  }

  const db = env.DB;
  if (!db) {
    return new Response('Database configuration error.', { status: 500 });
  }

  const requestUrl = new URL(request.url);
  const productId = requestUrl.searchParams.get('id');
  const couponId = requestUrl.searchParams.get('coupon_id');
  if (!productId && !couponId) {
    return new Response('Destino nao especificado.', { status: 400 });
  }

  try {
    let entity = null;
    let entityType = 'product';

    if (productId) {
      entity = await db.prepare('SELECT * FROM products WHERE id = ?').bind(productId).first();
      if (!entity) return new Response('Produto nao encontrado.', { status: 404 });
    } else {
      entityType = 'coupon';
      entity = await db.prepare('SELECT * FROM coupons WHERE id = ?').bind(couponId).first();
      if (!entity) return new Response('Cupom nao encontrado.', { status: 404 });
    }

    const cookieHeader = request.headers.get('Cookie') || '';
    const fbclid = requestUrl.searchParams.get('fbclid') || requestUrl.searchParams.get('fbclid'.toUpperCase());
    const fbp = readCookie(cookieHeader, '_fbp') || makeFbp();
    const fbc = fbclid ? makeFbc(fbclid) : readCookie(cookieHeader, '_fbc');

    const clickId = String(requestUrl.searchParams.get('click_id') || '').trim() || makeClickId();
    const visitorId = requestUrl.searchParams.get('visitor_id') || readCookie(cookieHeader, 'rb_visitor_id') || null;
    const sessionId = requestUrl.searchParams.get('session_id') || readCookie(cookieHeader, 'rb_session_id') || null;

    const utmSource = requestUrl.searchParams.get('utm_source') || readCookie(cookieHeader, 'utm_source') || null;
    const utmMedium = requestUrl.searchParams.get('utm_medium') || readCookie(cookieHeader, 'utm_medium') || null;
    const utmCampaign = requestUrl.searchParams.get('utm_campaign') || readCookie(cookieHeader, 'utm_campaign') || null;
    const utmContent = requestUrl.searchParams.get('utm_content') || readCookie(cookieHeader, 'utm_content') || null;
    const utmTerm = requestUrl.searchParams.get('utm_term') || readCookie(cookieHeader, 'utm_term') || null;
    const gclid = requestUrl.searchParams.get('gclid') || readCookie(cookieHeader, 'gclid') || null;
    const conversionSource = resolveConversionSource(requestUrl);
    const shopeeSubIdParts = buildShopeeSubIdParts({
      source: conversionSource,
      clickId,
      visitorId,
      entityId: entityType === 'product' ? entity?.id : couponId,
      sessionId,
    });
    const shopeeContentPack = shopeeSubIdParts.join('-');

    const skipHeavy = shouldSkipHeavyTracking({ request, env });
    const isAwin = isLikelyAwinEntity(entity, env);
    const isShopee = String(entity.platform || entity.store || '').toLowerCase().includes('shopee');
    const effectiveUtmContent = isShopee ? shopeeContentPack : utmContent;
    const effectiveUtmTerm = isShopee ? conversionSource : (utmTerm || conversionSource);
    const skipHeavyForAnalytics = skipHeavy && !isShopee;
    const awinAdvertiser = getAwinAdvertiserByPlatform(entity?.platform || entity?.store, env);

    const originUrl = entityType === 'product'
      ? (isShopee
          ? entity.affiliate_url || entity.product_link || entity.awin_destination_url
          : entity.product_link || entity.awin_destination_url || entity.affiliate_url)
      : entity.awin_destination_url || entity.affiliate_url;
    let redirectUrl = entity.affiliate_url || originUrl;

    if (isShopee) {
      const { appId, secret, affiliateId } = await resolveShopeeCredentials(env, db);
      redirectUrl = buildShopeeAffiliateUrl(originUrl, clickId, affiliateId, {
        campaign: utmCampaign || null,
        term: effectiveUtmTerm,
        content: effectiveUtmContent,
      });
      const shortLink = appId && secret
        ? await generateShopeeShortLink(
            redirectUrl,
            clickId,
            appId,
            secret,
            shopeeSubIdParts,
          )
        : null;
      if (shortLink) redirectUrl = shortLink;
      if (!shortLink && isPlainShopeeProductUrl(redirectUrl)) {
        console.warn('[redirect][shopee] fallback to plain URL', {
          entityType,
          entityId: entity?.id || null,
          hasAppId: Boolean(appId),
          hasSecret: Boolean(secret),
          hasAffiliateId: Boolean(affiliateId),
        });
      }
    }

    if (isAwin && awinAdvertiser?.id && !skipHeavyForAnalytics) {
      const awinDestinationUrl = resolveAwinDestinationUrl(entity) || originUrl;
      const generatedUrl = await generateAwinTrackingLink({
        env,
        advertiserId: awinAdvertiser.id,
        destinationUrl: awinDestinationUrl,
        clickRef: clickId,
        campaign: entityType === 'coupon' ? 'coupon' : 'product',
      });
      if (generatedUrl) redirectUrl = generatedUrl;
    }

    if (!isShopee) {
      redirectUrl = appendSubid(redirectUrl, clickId);
    }
    if (!redirectUrl) {
      return new Response('Link de afiliado indisponivel.', { status: 404 });
    }

    const clientIp = request.headers.get('cf-connecting-ip') || '0.0.0.0';
    const now = new Date().toISOString();

    if (!skipHeavyForAnalytics) {
      await insertClickTracking(db, {
        id: clickId,
        click_id: clickId,
        product_id: entityType === 'product' ? entity.id : null,
        coupon_id: entityType === 'coupon' ? entity.id : null,
        platform: String(entity.platform || entity.store || '').toLowerCase() || null,
        awin_click_ref: isAwin ? clickId : null,
        external_click_ref: clickId,
        shopee_subid: clickId,
        visitor_id: visitorId,
        session_id: sessionId,
        utm_source: utmSource || conversionSource,
        utm_medium: utmMedium,
        utm_campaign: utmCampaign,
        utm_content: effectiveUtmContent,
        utm_term: effectiveUtmTerm,
        gclid,
        fbp,
        fbc,
        user_agent: request.headers.get('user-agent') || null,
        ip: clientIp,
        ip_hash: await sha256Hex(clientIp),
        ip_address: clientIp,
        city: request.cf?.city || null,
        region: request.cf?.region || null,
        country: request.cf?.country || null,
        event_source_url: requestUrl.toString(),
        destination_url: redirectUrl,
        created_at: now,
        updated_at: now,
      });
    }

    const headers = new Headers({
      Location: redirectUrl,
      'Cache-Control': 'no-store',
      'X-Click-Id': clickId,
    });
    headers.set(
      'X-Redirect-Affiliate',
      isShopee ? (isPlainShopeeProductUrl(redirectUrl) ? 'shopee-fallback-plain' : 'shopee-aff') : 'default',
    );
    appendTrackingCookies(headers, fbp, fbc, clickId);

    if (!skipHeavyForAnalytics) {
      await delay(160 + Math.floor(Math.random() * 141));
    }

    return new Response(null, { status: 302, headers });
  } catch (error) {
    console.error('[redirect] failure:', error);
    return new Response('Erro ao processar redirecionamento.', { status: 500 });
  }
}
