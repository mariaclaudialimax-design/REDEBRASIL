
/**
 * Simple JWT Auth for Cloudflare Workers (UTF-8 Reliable 2.0)
 */

const SECRET = "rede-brasil-2024-secret-key-elite";

function base64url_encode(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64url_decode(str) {
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

async function hmac_sha256(secret, data) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return base64url_encode(signature);
}

export async function createJWT(payload, secret) {
  const header = { alg: "HS256", typ: "JWT" };
  const encodedHeader = base64url_encode(new TextEncoder().encode(JSON.stringify(header)));
  const encodedPayload = base64url_encode(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await hmac_sha256(secret || SECRET, `${encodedHeader}.${encodedPayload}`);
  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

export async function verifyJWT(token, secret) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    const computedSignature = await hmac_sha256(secret || SECRET, `${header}.${payload}`);
    if (signature !== computedSignature) return null;
    return JSON.parse(base64url_decode(payload));
  } catch (err) {
    return null;
  }
}
