// =============================================================================
// NYGRA ERP — Centralized API client, token management & real-time sync
//
// Auth model:
//  * Short-lived JWT access token held ONLY in memory (never localStorage/sessionStorage),
//    attached as "Authorization: Bearer" to every /api request — including the many
//    components that call window.fetch directly (global interceptor).
//  * Refresh token lives in an HttpOnly, SameSite cookie scoped to /api/auth; JavaScript can
//    never read it. Refresh is single-flight and serialized ACROSS TABS (Web Locks), because
//    the server rotates the refresh token on every use.
//  * 401 TOKEN_EXPIRED / TOKEN_REVOKED -> one silent refresh + one retry; otherwise sign-in.
//
// Sync model:
//  * ONE shared EventSource per tab (previously each view opened its own, exhausting the
//    server's stream limit), authenticated with a single-use ticket instead of a URL token.
//  * After a reconnect or when the window regains focus, a "resync" signal is emitted so every
//    view refetches: events missed while offline or asleep can never leave stale data on screen.
//  * Every successful mutation emits DATA_MUTATED_EVENT so server-state caches invalidate.
// =============================================================================

const RAW_API_BASE = (import.meta.env?.VITE_API_URL || '').trim().replace(/\/+$/, '');

export function apiUrl(path) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return RAW_API_BASE ? `${RAW_API_BASE}${cleanPath}` : cleanPath;
}

export const AUTH_REQUIRED_EVENT = 'nygra:auth-required';
export const SESSION_UPDATED_EVENT = 'nygra:session-updated';
export const DATA_MUTATED_EVENT = 'nygra:data-mutated';
export const RESYNC_EVENT = 'nygra:resync';
const CSRF_HEADERS = { 'X-Requested-With': 'nygra-erp' };

let nativeFetch = typeof window !== 'undefined' ? window.fetch.bind(window) : null;

// ---------------------------------------------------------------------------
// In-memory access token
// ---------------------------------------------------------------------------
const tokenState = { token: null, expiresAt: 0, userId: null, timer: null };

export function getSessionUserId() {
  return tokenState.userId;
}

function scheduleProactiveRefresh() {
  if (tokenState.timer) clearTimeout(tokenState.timer);
  if (!tokenState.token) return;
  const delay = Math.max(5000, tokenState.expiresAt - Date.now() - 60000);
  tokenState.timer = setTimeout(() => {
    refreshAccessToken().catch(() => {});
  }, delay);
}

export function setAccessToken(token, expiresInSec, userId) {
  tokenState.token = token || null;
  tokenState.expiresAt = token ? Date.now() + Number(expiresInSec || 0) * 1000 : 0;
  if (userId) tokenState.userId = userId;
  scheduleProactiveRefresh();
}

export function clearAccessToken() {
  if (tokenState.timer) clearTimeout(tokenState.timer);
  tokenState.token = null;
  tokenState.expiresAt = 0;
  tokenState.userId = null;
  tokenState.timer = null;
}

let refreshInFlight = null;

async function performRefresh() {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await nativeFetch(apiUrl('/api/auth/refresh'), {
      method: 'POST',
      credentials: RAW_API_BASE ? 'include' : 'same-origin',
      cache: 'no-store',
      headers: CSRF_HEADERS
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.accessToken) {
      // A different account signed in on another tab: this tab must not keep showing the old user's data
      if (tokenState.userId && json.user?.id && json.user.id !== tokenState.userId) {
        clearAccessToken();
        broadcastAuth({ type: 'identity_changed' });
        window.dispatchEvent(new CustomEvent(AUTH_REQUIRED_EVENT, { detail: { reason: 'identity_changed' } }));
        return null;
      }
      setAccessToken(json.accessToken, json.expiresIn, json.user?.id);
      return json;
    }
    if (res.status === 409 && json.code === 'REFRESH_RACE') {
      await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      continue; // another tab just rotated the cookie; the browser now holds the new one
    }
    clearAccessToken();
    return null;
  }
  clearAccessToken();
  return null;
}

/** Single-flight refresh, serialized across all tabs of this browser. Resolves to the refresh payload or null. */
export function refreshAccessToken() {
  if (refreshInFlight) return refreshInFlight;
  const run = () => performRefresh();
  refreshInFlight = (typeof navigator !== 'undefined' && navigator.locks?.request
    ? navigator.locks.request('nygra-erp-token-refresh', run)
    : run()
  ).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

// ---------------------------------------------------------------------------
// Cross-tab auth coordination
// ---------------------------------------------------------------------------
const authChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('nygra-erp-auth') : null;
export function broadcastAuth(message) {
  try {
    authChannel?.postMessage({ ...message, ts: Date.now() });
  } catch {}
}
export function onAuthBroadcast(handler) {
  if (!authChannel) return () => {};
  const fn = (e) => handler(e.data || {});
  authChannel.addEventListener('message', fn);
  return () => authChannel.removeEventListener('message', fn);
}

// ---------------------------------------------------------------------------
// Global fetch interceptor
// ---------------------------------------------------------------------------
function isErpApiRequest(url) {
  try {
    const u = new URL(url, window.location.href);
    if (!u.pathname.startsWith('/api/')) return false;
    if (u.origin === window.location.origin) return true;
    return Boolean(RAW_API_BASE) && url.startsWith(RAW_API_BASE);
  } catch {
    return false;
  }
}

function withAuthHeaders(input, init, { skipBearer = false, isAuthCall = false } = {}) {
  const headers = new Headers(init.headers || (typeof input !== 'string' ? input?.headers : undefined) || {});
  if (skipBearer) {
    headers.delete('Authorization');
  } else if (tokenState.token) {
    headers.set('Authorization', `Bearer ${tokenState.token}`);
  }
  if (isAuthCall) {
    headers.set('X-Requested-With', 'nygra-erp');
  }
  headers.set('Cache-Control', 'no-cache');
  return {
    ...init,
    headers,
    cache: 'no-store',
    credentials: RAW_API_BASE ? 'include' : 'same-origin'
  };
}

export function installErpFetchInterceptor() {
  if (typeof window === 'undefined' || window.__nygraFetchInstalled) return;
  window.__nygraFetchInstalled = true;
  nativeFetch = window.fetch.bind(window);
  const inFlight = new Map();

  window.fetch = (input, init = {}) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (!isErpApiRequest(url)) return nativeFetch(input, init);

    const method = String(init.method || (typeof input !== 'string' && input?.method) || 'GET').toUpperCase();
    const isAuthCall = /\/api\/auth\//.test(url);
    const isAuthExchange = /\/api\/auth\/(login|refresh)(\/|\?|$)/.test(url);
    const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
    const replayable = init.body == null || typeof init.body === 'string';

    const send = () => nativeFetch(input, withAuthHeaders(input, init, { skipBearer: isAuthExchange, isAuthCall }));

    const run = async () => {
      if (!isAuthCall && tokenState.token && tokenState.expiresAt - Date.now() < 5000) {
        await refreshAccessToken();
      }
      let res = await send();
      if (res.status === 401 && !isAuthCall) {
        const code = (await res.clone().json().catch(() => ({})))?.code;
        if ((code === 'TOKEN_EXPIRED' || code === 'TOKEN_REVOKED') && replayable) {
          const refreshed = await refreshAccessToken();
          if (refreshed) {
            if (code === 'TOKEN_REVOKED') window.dispatchEvent(new CustomEvent(SESSION_UPDATED_EVENT, { detail: refreshed }));
            res = await send();
          }
        }
        if (res.status === 401) window.dispatchEvent(new CustomEvent(AUTH_REQUIRED_EVENT));
      }
      if (isMutation && !isAuthCall && res.ok && !/\/api\/events\//.test(url)) {
        window.dispatchEvent(new CustomEvent(DATA_MUTATED_EVENT, { detail: { method, url } }));
      }
      // Someone else saved this record first: pull the latest data so the user can redo the edit on it
      if (isMutation && res.status === 409) {
        res
          .clone()
          .json()
          .then((body) => {
            if (body?.code !== 'STALE_RECORD') return;
            window.dispatchEvent(new CustomEvent(DATA_MUTATED_EVENT, { detail: { method, url, stale: true } }));
            emitResync('stale_record');
          })
          .catch(() => {});
      }
      return res;
    };

    // Identical in-flight mutations (double-clicked Save) collapse into one request
    if (!isMutation || isAuthCall || !replayable) return run();
    const key = `${method} ${url} ${init.body || ''}`;
    const existing = inFlight.get(key);
    if (existing) return existing.then((r) => r.clone());
    const p = run().finally(() => inFlight.delete(key));
    inFlight.set(key, p);
    return p.then((r) => r.clone());
  };
}

export async function apiFetch(path, options = {}) {
  const { headers = {}, body, ...rest } = options;
  const finalHeaders = { ...headers };
  let serializedBody = body;
  if (body && typeof body === 'object' && !(body instanceof FormData)) {
    finalHeaders['Content-Type'] = finalHeaders['Content-Type'] || 'application/json';
    serializedBody = JSON.stringify(body);
  }
  const res = await fetch(apiUrl(path), { cache: 'no-store', ...rest, headers: finalHeaders, body: serializedBody });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const err = new Error(json?.error || json?.message || `Server returned HTTP ${res.status}`);
    err.status = res.status;
    err.code = json?.code;
    err.payload = json;
    throw err;
  }
  return json;
}

// ---------------------------------------------------------------------------
// Shared real-time stream (one EventSource per tab, multiplexed to all subscribers)
// ---------------------------------------------------------------------------
const sse = {
  listeners: new Set(),
  statusListeners: new Set(),
  es: null,
  retryTimer: null,
  retryDelay: 2000,
  everConnected: false,
  enabled: false,
  lastVersion: 0,
  status: 'offline'
};

function setSseStatus(status) {
  sse.status = status;
  sse.statusListeners.forEach((fn) => {
    try {
      fn(status);
    } catch {}
  });
}

function emitToListeners(payload) {
  sse.listeners.forEach((fn) => {
    try {
      fn(payload);
    } catch (err) {
      console.error('[live-sync listener]', err);
    }
  });
}

// A synthetic event every view's filter accepts: "refetch everything you show"
export function emitResync(reason = 'resync') {
  emitToListeners({ type: 'erp_mutation', domain: 'production-planner', path: '/api/production-planner/resync', resync: true, reason, ts: Date.now() });
  window.dispatchEvent(new CustomEvent(RESYNC_EVENT, { detail: { reason } }));
}

function scheduleReconnect() {
  if (!sse.enabled || sse.retryTimer) return;
  setSseStatus('reconnecting');
  const delay = sse.retryDelay;
  sse.retryDelay = Math.min(30000, sse.retryDelay * 2);
  sse.retryTimer = setTimeout(() => {
    sse.retryTimer = null;
    connectSse();
  }, delay);
}

async function connectSse() {
  if (!sse.enabled || sse.es || typeof EventSource === 'undefined') return;
  let ticket = null;
  try {
    const res = await fetch(apiUrl('/api/events/ticket'), { method: 'POST' });
    if (res.ok) ticket = (await res.json()).ticket;
  } catch {}
  if (!sse.enabled) return;
  if (!ticket) {
    scheduleReconnect();
    return;
  }
  const es = new EventSource(apiUrl(`/api/events?ticket=${encodeURIComponent(ticket)}`), { withCredentials: Boolean(RAW_API_BASE) });
  sse.es = es;
  es.onmessage = (evt) => {
    let payload;
    try {
      payload = JSON.parse(evt.data);
    } catch {
      return;
    }
    if (payload.type === 'connected') {
      const missedUpdates = sse.everConnected && Number(payload.version) !== sse.lastVersion;
      sse.lastVersion = Number(payload.version) || sse.lastVersion;
      sse.retryDelay = 2000;
      setSseStatus('connected');
      if (missedUpdates) emitResync('reconnected');
      sse.everConnected = true;
      return;
    }
    if (payload.type === 'erp_mutation') {
      if (payload.version) sse.lastVersion = Number(payload.version);
      emitToListeners(payload);
      return;
    }
    if (payload.type === 'session_updated') {
      // Role / permissions changed by an administrator: pick up a token with the new claims now
      refreshAccessToken().then((refreshed) => {
        if (refreshed) window.dispatchEvent(new CustomEvent(SESSION_UPDATED_EVENT, { detail: refreshed }));
        else window.dispatchEvent(new CustomEvent(AUTH_REQUIRED_EVENT));
      });
      return;
    }
    if (payload.type === 'session_revoked') {
      clearAccessToken();
      window.dispatchEvent(new CustomEvent(AUTH_REQUIRED_EVENT, { detail: { reason: 'revoked' } }));
    }
  };
  es.onerror = () => {
    es.close();
    if (sse.es === es) sse.es = null;
    scheduleReconnect();
  };
}

/** Start the shared stream (after sign-in). */
export function startErpEvents() {
  if (sse.enabled) return;
  sse.enabled = true;
  sse.everConnected = false;
  sse.retryDelay = 2000;
  connectSse();
}

/** Stop the shared stream (sign-out / session ended). */
export function stopErpEvents() {
  sse.enabled = false;
  if (sse.retryTimer) clearTimeout(sse.retryTimer);
  sse.retryTimer = null;
  if (sse.es) sse.es.close();
  sse.es = null;
  setSseStatus('offline');
}

/**
 * Subscribe to live ERP mutation signals. Multiple views share ONE connection.
 * Returns an unsubscribe function. (Signature kept compatible with existing views.)
 */
export function subscribeErpEvents(onChange, onStatusChange) {
  if (typeof onChange === 'function') sse.listeners.add(onChange);
  if (typeof onStatusChange === 'function') {
    sse.statusListeners.add(onStatusChange);
    onStatusChange(sse.status);
  }
  return () => {
    sse.listeners.delete(onChange);
    sse.statusListeners.delete(onStatusChange);
  };
}

// Window focus / tab visible again -> resync (throttled). Covers laptops waking from sleep,
// background tabs throttled by the browser, and flaky Wi-Fi that silently dropped the stream.
if (typeof window !== 'undefined') {
  let lastFocusResync = 0;
  const onVisible = () => {
    if (!sse.enabled || document.visibilityState !== 'visible') return;
    if (Date.now() - lastFocusResync < 5000) return;
    lastFocusResync = Date.now();
    if (!sse.es) connectSse();
    emitResync('focus');
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('focus', onVisible);
  window.addEventListener('online', () => {
    if (sse.enabled && !sse.es) connectSse();
  });
}
