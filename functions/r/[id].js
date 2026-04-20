import { shouldHardBlockByCountry, shouldSkipHeavyTracking } from '../_utils/request-guards.js';

export async function onRequestGet(context) {
  const { env, params, request } = context;
  if (shouldHardBlockByCountry({ request, env })) {
    return new Response('Acesso indisponível para esta região.', { status: 403 });
  }
  const requestUrl = new URL(request.url);
  const rawId = String(params.id || '').trim();
  const normalizedId = rawId.toLowerCase();

  const sourceByPrefix = {
    w: 'wa',
    t: 'tg',
    s: 'share',
  };
  const prefix = normalizedId.charAt(0);
  const hasPrefixedShort = !!sourceByPrefix[prefix] && normalizedId.length >= 8 && normalizedId.length <= 14;
  const sourceFromPath = hasPrefixedShort ? sourceByPrefix[prefix] : null;
  const lookupToken = hasPrefixedShort ? normalizedId.slice(1) : normalizedId;

  if (!rawId) return new Response('Destino nao especificado.', { status: 400 });

  const db = env.DB;
  if (!db) {
    return new Response('Database configuration error.', { status: 500 });
  }

  try {
    const product = await db.prepare("SELECT id FROM products WHERE id = ?").bind(rawId).first();

    if (product?.id) {
      const destination = new URL('/api/redirect', request.url);
      destination.searchParams.set('id', product.id);
      for (const [key, value] of requestUrl.searchParams.entries()) {
        if (key.toLowerCase() === 'id') continue;
        if (key === 's' && !destination.searchParams.has('src')) {
          destination.searchParams.set('src', value);
          continue;
        }
        if (key === 'd' && !destination.searchParams.has('src_detail')) {
          destination.searchParams.set('src_detail', value);
          continue;
        }
        destination.searchParams.set(key, value);
      }
      return Response.redirect(destination.toString(), 302);
    }

    const coupon = await db.prepare("SELECT id FROM coupons WHERE id = ?").bind(rawId).first();
    if (coupon?.id) {
      const destination = new URL('/api/redirect', request.url);
      destination.searchParams.set('coupon_id', coupon.id);
      for (const [key, value] of requestUrl.searchParams.entries()) {
        if (key.toLowerCase() === 'id') continue;
        if (key === 's' && !destination.searchParams.has('src')) {
          destination.searchParams.set('src', value);
          continue;
        }
        if (key === 'd' && !destination.searchParams.has('src_detail')) {
          destination.searchParams.set('src_detail', value);
          continue;
        }
        destination.searchParams.set(key, value);
      }
      return Response.redirect(destination.toString(), 302);
    }

    // Fallback para links legados com ID curto (8 chars):
    let shortMatch = null;
    const skipHeavyLookup = shouldSkipHeavyTracking({ request, env });
    if (!skipHeavyLookup && lookupToken.length >= 6 && lookupToken.length < 36) {
      shortMatch = await db.prepare("SELECT id FROM products WHERE id LIKE ? ORDER BY created_at DESC LIMIT 1").bind(`${lookupToken}%`).first();
    }

    if (shortMatch?.id) {
      const destination = new URL('/api/redirect', request.url);
      destination.searchParams.set('id', shortMatch.id);
      for (const [key, value] of requestUrl.searchParams.entries()) {
        if (key.toLowerCase() === 'id') continue;
        
        // Map short tracking params back to long ones for the final redirect API
        if (key === 's' && !destination.searchParams.has('src')) {
          destination.searchParams.set('src', value);
          continue;
        }
        if (key === 'd' && !destination.searchParams.has('src_detail')) {
          destination.searchParams.set('src_detail', value);
          continue;
        }

        destination.searchParams.set(key, value);
      }
      if (sourceFromPath && !destination.searchParams.get('src')) {
        destination.searchParams.set('src', sourceFromPath);
      }
      return Response.redirect(destination.toString(), 302);
    }

    return new Response('Destino nao encontrado.', { status: 404 });
  } catch (err) {
    console.error('[r/:id] error:', err);
    return new Response('Erro ao redirecionar.', { status: 500 });
  }
}
