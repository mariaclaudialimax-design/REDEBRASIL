function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function isAuthorized(request, env) {
  const expected = String(env.INTERNAL_CRON_TOKEN || env.CRON_SECRET || '').trim();
  if (!expected) return true;
  const provided = String(request.headers.get('x-internal-token') || request.headers.get('x-cron-secret') || '').trim();
  return provided === expected;
}

function nowMs() {
  return Date.now();
}

function normalizeTtlSeconds(value, fallback = 120) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(10, Math.min(600, Math.floor(n)));
}

export class DispatchLockDO {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/health') {
      return json({ ok: true, durable_object: 'DispatchLockDO' });
    }

    if (path === '/acquire') {
      const ttlSec = normalizeTtlSeconds(url.searchParams.get('ttl'), 120);
      const owner = String(url.searchParams.get('owner') || '').trim() || crypto.randomUUID();
      const key = 'lock';
      const existing = await this.state.storage.get(key);
      const now = nowMs();

      if (existing && Number(existing.expires_at || 0) > now && existing.owner !== owner) {
        return json({
          ok: true,
          acquired: false,
          owner: existing.owner,
          expires_at: existing.expires_at,
        });
      }

      const lock = {
        owner,
        acquired_at: now,
        expires_at: now + ttlSec * 1000,
      };
      await this.state.storage.put(key, lock);
      return json({ ok: true, acquired: true, ...lock });
    }

    if (path === '/release') {
      const owner = String(url.searchParams.get('owner') || '').trim();
      const key = 'lock';
      const existing = await this.state.storage.get(key);
      if (!existing) return json({ ok: true, released: false, reason: 'not_locked' });
      if (owner && existing.owner !== owner) {
        return json({ ok: true, released: false, reason: 'owner_mismatch', owner: existing.owner });
      }
      await this.state.storage.delete(key);
      return json({ ok: true, released: true });
    }

    if (path === '/inspect') {
      const lock = await this.state.storage.get('lock');
      return json({ ok: true, lock: lock || null });
    }

    return json({ ok: false, error: 'not_found' }, 404);
  }
}

export default {
  async fetch(request, env) {
    if (!isAuthorized(request, env)) {
      return json({ ok: false, error: 'unauthorized' }, 401);
    }

    const url = new URL(request.url);
    const key = String(url.searchParams.get('key') || 'dispatch_queue').trim().toLowerCase();
    const id = env.DISPATCH_LOCK.idFromName(key);
    const stub = env.DISPATCH_LOCK.get(id);
    return stub.fetch(request);
  },
};

