
const AUTH_STORAGE_KEY = 'cf-worker-auth';
const AUTH_LAST_LOGIN_KEY = 'cf-worker-auth-last-login-at';

const listeners = new Set<(event: string, session: any) => void>();

function notifyListeners(event: string, session: any) {
  listeners.forEach((cb) => cb(event, session));
}

function readSession() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeSession(session: any) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  localStorage.setItem(AUTH_LAST_LOGIN_KEY, new Date().toISOString());
  notifyListeners('SIGNED_IN', session);
}

export const auth = {
  async getUser() {
    const session = readSession();
    if (!session?.access_token) return { data: { user: null }, error: 'No session' };
    try {
      const res = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${session.access_token}` } });
      const data = await res.json();
      if (!res.ok || !data?.user) {
        return { data: { user: null }, error: data?.error || 'Auth check failed' };
      }
      const merged = { ...session, user: { ...session?.user, ...data.user } };
      writeSession(merged);
      return { data: { user: merged.user }, error: null };
    } catch {
      return { data: { user: null }, error: 'Error' };
    }
  },
  async getSession() {
    return { data: { session: readSession() }, error: null };
  },
  async signInWithPassword({ email, password }: any) {
    const res = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    const data = await res.json();
    if (!res.ok) return { data: { user: null, session: null }, error: data };
    const sessionToStore = { ...data.session, user: data.user };
    writeSession(sessionToStore);
    return { data: { user: data.user, session: sessionToStore }, error: null };
  },
  async signUp({ email, password, options }: any) {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, full_name: options?.data?.full_name }),
    });
    const data = await res.json();
    if (!res.ok) return { data: { user: null }, error: data };
    return { data: { user: data.user }, error: null };
  },
  async signOut() {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(AUTH_LAST_LOGIN_KEY);
    notifyListeners('SIGNED_OUT', null);
    return { error: null };
  },
  onAuthStateChange(cb: (event: string, session: any) => void) {
    const session = readSession();
    if (session) setTimeout(() => cb('INITIAL_SESSION', session), 0);

    listeners.add(cb);

    const onStorage = (event: StorageEvent) => {
      if (event.key !== AUTH_STORAGE_KEY) return;
      const current = readSession();
      cb(current ? 'TOKEN_REFRESHED' : 'SIGNED_OUT', current);
    };

    window.addEventListener('storage', onStorage);
    return {
      data: {
        subscription: {
          unsubscribe: () => {
            listeners.delete(cb);
            window.removeEventListener('storage', onStorage);
          },
        },
      },
    };
  },
};
