
import { buildPublicAssetUrl, normalizeAbsoluteUrl } from './_image-url.js';

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

const R2_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const IMAGE_TIMEOUT_MS = 8000;

export async function captureImageToR2(env, originalImageUrl) {
  const normalizedUrl = normalizeAbsoluteUrl(originalImageUrl);
  if (!normalizedUrl) return '';

  const r2Domain = String(env.R2_PUBLIC_DOMAIN || '').replace(/\/$/, '').replace(/^https?:\/\//, '');
  if (r2Domain && normalizedUrl.includes(r2Domain)) return normalizedUrl;

  try {
    const response = await fetch(normalizedUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36' },
      signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
    });
    if (!response.ok) return normalizedUrl;

    const contentType = response.headers.get('content-type') || 'image/jpeg';
    const ext = contentType.split('/')[1] || 'jpg';
    const arrayBuffer = await response.arrayBuffer();
    const hash = (await sha256Hex(arrayBuffer)).slice(0, 20);

    if (env.IMAGES_BUCKET) {
      const fileName = `remote/${hash}.${ext}`;
      await env.IMAGES_BUCKET.put(fileName, arrayBuffer, {
        httpMetadata: { contentType, cacheControl: R2_CACHE_CONTROL },
      });
      return buildPublicAssetUrl(env.R2_PUBLIC_DOMAIN, fileName);
    }
  } catch (error) {
    console.warn('[capture-image-to-r2] Failed:', error?.message);
  }
  return normalizedUrl;
}
