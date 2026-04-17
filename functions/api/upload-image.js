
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
  return (String(fallbackName).split('.').pop() || 'bin').toLowerCase();
}

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const form = await request.formData();
    const file = form.get('file');
    const folder = String(form.get('folder') || 'misc').trim();

    if (!(file instanceof File)) throw new Error('Arquivo não enviado.');

    const contentType = file.type || 'application/octet-stream';
    const ext = extensionFromType(contentType, file.name);
    const baseName = sanitizeFileName(file.name.replace(/\.[^.]+$/, ''));
    const arrayBuffer = await file.arrayBuffer();
    const hash = (await sha256Hex(arrayBuffer)).slice(0, 20);
    const fileName = `${folder}/${hash}_${baseName}.${ext}`;

    if (!env.IMAGES_BUCKET || !env.R2_PUBLIC_DOMAIN) {
        throw new Error('Configuração de R2 (IMAGES_BUCKET ou R2_PUBLIC_DOMAIN) ausente.');
    }

    await env.IMAGES_BUCKET.put(fileName, arrayBuffer, {
        httpMetadata: { contentType, cacheControl: R2_CACHE_CONTROL },
    });

    return new Response(JSON.stringify({
        success: true,
        url: buildPublicAssetUrl(env.R2_PUBLIC_DOMAIN, fileName),
        storage: 'r2',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}
