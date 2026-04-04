import { createClient } from '@supabase/supabase-js';
import { buildPublicAssetUrl } from './_image-url.js';

const R2_CACHE_CONTROL = 'public, max-age=31536000, immutable';

function sanitizeFileName(value) {
  return String(value || 'file')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'file';
}

function extensionFromType(contentType, fallbackName = '') {
  const normalizedType = String(contentType || '').toLowerCase();
  if (normalizedType.includes('webp')) return 'webp';
  if (normalizedType.includes('png')) return 'png';
  if (normalizedType.includes('gif')) return 'gif';
  if (normalizedType.includes('svg')) return 'svg';
  if (normalizedType.includes('jpeg') || normalizedType.includes('jpg')) return 'jpg';

  const fallbackExt = String(fallbackName).split('.').pop();
  return fallbackExt ? fallbackExt.toLowerCase() : 'bin';
}

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const form = await request.formData();
    const file = form.get('file');
    const folder = String(form.get('folder') || 'misc').trim();

    if (!(file instanceof File)) {
      throw new Error('Arquivo não enviado.');
    }

    const contentType = file.type || 'application/octet-stream';
    const ext = extensionFromType(contentType, file.name);
    const baseName = sanitizeFileName(file.name.replace(/\.[^.]+$/, ''));
    const arrayBuffer = await file.arrayBuffer();
    const hash = (await sha256Hex(arrayBuffer)).slice(0, 20);
    const fileName = `${folder}/${hash}_${baseName}.${ext}`;

    if (env.IMAGES_BUCKET && env.R2_PUBLIC_DOMAIN) {
      await env.IMAGES_BUCKET.put(fileName, arrayBuffer, {
        httpMetadata: {
          contentType,
          cacheControl: R2_CACHE_CONTROL,
        },
      });

      return new Response(JSON.stringify({
        success: true,
        url: buildPublicAssetUrl(env.R2_PUBLIC_DOMAIN, fileName),
        storage: 'r2',
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }

    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
    const blob = new Blob([arrayBuffer], { type: contentType });
    const { error: uploadError } = await supabase.storage.from('images').upload(fileName, blob, {
      contentType,
      upsert: false,
      cacheControl: '3600',
    });

    if (uploadError) throw uploadError;

    const {
      data: { publicUrl },
    } = supabase.storage.from('images').getPublicUrl(fileName);

    return new Response(JSON.stringify({
      success: true,
      url: publicUrl,
      storage: 'supabase',
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
}
