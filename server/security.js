// =============================================================================
// NYGRA ERP — Server-Side Security Layer
//
//  1. Session authentication (HttpOnly cookie, server-side revocable sessions)
//  2. Actor binding: the authenticated identity overwrites every client-supplied
//     actor header / body field, so per-route RBAC checks can no longer be spoofed.
//     Super Admin "Hyper Jump" impersonation is honoured only for Super Admin sessions.
//  3. Tiered route policy (Super Admin / Admin / Staff) enforced before handlers run.
//  4. CSRF origin check for state-changing requests.
//  5. Payload hygiene (prototype-pollution keys, negative quantities, nesting depth).
//  6. Duplicate-submit / idempotency guard (double-click and network-retry safe).
// =============================================================================
import crypto from 'node:crypto';
import {
  isPlannerSuperAdminOrAdmin,
  isChemicalCustodianUser,
  isPackingCustodianUser,
  isMainGodownFgTeamUser,
  isProductionTeamUser
} from '../src/utils/productionPlannerRbac.js';
import { canExportCsv, getStoreProcurementRestriction } from '../src/utils/granularPermissions.js';
import { resolveDashboardRoleKey } from '../src/utils/roleDashboardLayouts.js';

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function envInt(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function parseCookies(header) {
  const out = {};
  String(header || '')
    .split(';')
    .forEach((part) => {
      const idx = part.indexOf('=');
      if (idx <= 0) return;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (!k) return;
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    });
  return out;
}

// Quantity / money style fields that must never be negative anywhere in a payload.
// Single-letter godown-op keys (o, n, q, pr) are validated by their own route.
const NON_NEGATIVE_KEY =
  /^(qty|quantity|amount|planned_qty|finished_qty|units_per_box|unit_price|price|rate|mrp|pack_size|opening_qty|received_qty|sold_qty|damaged_qty|loaded_qty|returned_qty|reserved_qty|critical_limit|reorder_limit|reorder_level|base_batch_qty|standard_batch_size|units_per_carton|paid_amount|payment_amount)$/i;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_PAYLOAD_DEPTH = 16;

function inspectPayload(value, depth = 0, path = 'body') {
  if (depth > MAX_PAYLOAD_DEPTH) return `Payload is nested too deeply at "${path}".`;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const err = inspectPayload(value[i], depth + 1, `${path}[${i}]`);
      if (err) return err;
    }
    return null;
  }
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (FORBIDDEN_KEYS.has(key)) return `Forbidden field name "${key}" in request payload.`;
      const v = value[key];
      if (NON_NEGATIVE_KEY.test(key) && v !== null && v !== '' && v !== undefined) {
        if (typeof v === 'number' || (typeof v === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(v))) {
          const num = Number(v);
          if (!Number.isFinite(num) || num < 0) {
            return `Field "${path}.${key}" must be a valid non-negative number.`;
          }
        }
      }
      const err = inspectPayload(v, depth + 1, `${path}.${key}`);
      if (err) return err;
    }
  }
  return null;
}

export const REFRESH_COOKIE = 'nygra_rt';
const JWT_ISSUER = 'nygra-erp';
const JWT_AUDIENCE = 'nygra-erp-api';
// Custom header required on cookie-authenticated endpoints: a cross-site page cannot set it
// without a CORS preflight, which the origin allowlist rejects.
export const CSRF_HEADER = 'x-requested-with';
export const CSRF_HEADER_VALUE = 'nygra-erp';

export function createSecurity({ getDb, isSuperAdminUser, sanitizeUser, isProduction, allowedOrigins, validateRequest, onSecurityEvent = null, onPolicyDenied = null }) {
  const ACCESS_TTL_SEC = envInt('ACCESS_TOKEN_TTL_SECONDS', 600); // short-lived access JWT (10 min)
  const REFRESH_TTL_MS = envInt('REFRESH_TOKEN_TTL_HOURS', 12) * 60 * 60 * 1000; // absolute sign-in lifetime
  const REFRESH_IDLE_MS = envInt('SESSION_IDLE_MINUTES', 240) * 60 * 1000; // idle sign-out
  const REFRESH_REUSE_GRACE_MS = 15000; // two tabs refreshing at the same instant is a race, not theft
  const SSE_TICKET_TTL_MS = 30000;
  const DUP_WINDOW_MS = envInt('DUPLICATE_SUBMIT_WINDOW_MS', 4000);
  const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
  const MAX_IDEMPOTENCY_ENTRIES = 5000;
  const SAME_SITE = ['Strict', 'Lax', 'None'].includes(process.env.COOKIE_SAMESITE)
    ? process.env.COOKIE_SAMESITE
    : 'Strict';

  const JWT_SECRET = (() => {
    const fromEnv = String(process.env.JWT_SECRET || '');
    if (fromEnv.length >= 32) return fromEnv;
    if (fromEnv) console.warn('[SECURITY] JWT_SECRET is shorter than 32 characters and was ignored.');
    if (isProduction) {
      console.warn('[SECURITY] JWT_SECRET is not set: using a random per-process key. Access tokens are re-issued via refresh after every restart; set JWT_SECRET for multi-instance deployments.');
    }
    return crypto.randomBytes(48).toString('base64url');
  })();

  const db = () => getDb();
  let revocationListener = () => {};
  const emitSecurityEvent = (event) => {
    if (typeof onSecurityEvent !== 'function') return;
    try {
      onSecurityEvent(event);
    } catch {
      // Security telemetry must never crash request processing
    }
  };

  // ---------------------------------------------------------------------------
  // Schema: refresh-token store + per-user token version
  // ---------------------------------------------------------------------------
  function init() {
    db().exec(`
      CREATE TABLE IF NOT EXISTS auth_refresh_tokens (
        id TEXT PRIMARY KEY,
        family_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        last_used_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        revoked_at INTEGER,
        revoked_reason TEXT,
        replaced_by TEXT,
        ip_address TEXT DEFAULT '',
        user_agent TEXT DEFAULT ''
      );
      CREATE INDEX IF NOT EXISTS idx_refresh_user ON auth_refresh_tokens(user_id);
      CREATE INDEX IF NOT EXISTS idx_refresh_family ON auth_refresh_tokens(family_id);
      CREATE INDEX IF NOT EXISTS idx_refresh_expires ON auth_refresh_tokens(expires_at);
      DROP TABLE IF EXISTS auth_sessions;
    `);
    // On a brand-new database the users table does not exist yet (the ERP schema is created
    // later in start-up). ensureUserAuthColumns() is therefore idempotent and is called again
    // by server.js once the schema exists, so a first boot on an empty DB cannot crash here.
    ensureUserAuthColumns();
    purgeExpiredTokens();
    // Rehydrate recently revoked session families from SQLite so access JWTs logged out
    // before a server restart remain rejected until their natural expiry window passes.
    try {
      const cutoff = Date.now() - (ACCESS_TTL_SEC + 60) * 1000;
      const recentlyRevoked = db()
        .prepare(
          "SELECT DISTINCT family_id FROM auth_refresh_tokens WHERE revoked_at IS NOT NULL AND revoked_at > ? AND COALESCE(revoked_reason, '') != 'rotated'"
        )
        .all(cutoff);
      for (const r of recentlyRevoked) {
        rememberRevokedFamily(r.family_id);
      }
    } catch (err) {
      console.error('[security] revoked family rehydration failed:', err?.message);
    }
    setInterval(purgeExpiredTokens, 60 * 60 * 1000).unref();
    setInterval(pruneIdempotencyCache, 60 * 1000).unref();
    setInterval(() => {
      const now = Date.now();
      for (const [fid, until] of revokedFamilies) if (until < now) revokedFamilies.delete(fid);
    }, 60 * 1000).unref();
  }

  /** Idempotent: adds auth columns to users once that table exists. Safe to call repeatedly. */
  function ensureUserAuthColumns() {
    try {
      const cols = db().prepare('PRAGMA table_info(users)').all();
      if (cols.length === 0) return false; // schema not created yet — server.js calls us again
      if (!cols.some((c) => c.name === 'token_version')) {
        db().exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0');
      }
      return true;
    } catch (err) {
      console.error('[security] ensureUserAuthColumns failed:', err?.message);
      return false;
    }
  }

  function purgeExpiredTokens() {
    try {
      const now = Date.now();
      // Keep revoked rows for a day so refresh-token reuse can still be detected
      db()
        .prepare('DELETE FROM auth_refresh_tokens WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)')
        .run(now, now - 24 * 60 * 60 * 1000);
    } catch (err) {
      console.error('[security] token purge failed:', err?.message);
    }
    for (const [k, v] of sseTickets) if (v.exp < Date.now()) sseTickets.delete(k);
  }

  // ---------------------------------------------------------------------------
  // JWT (HS256) — algorithm is pinned; "alg: none" / key-confusion tokens are rejected
  // ---------------------------------------------------------------------------
  const b64json = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const hmac = (data) => crypto.createHmac('sha256', JWT_SECRET).update(data).digest();

  function signJwt(claims) {
    const head = b64json({ alg: 'HS256', typ: 'JWT' });
    const body = b64json(claims);
    return `${head}.${body}.${hmac(`${head}.${body}`).toString('base64url')}`;
  }

  function verifyJwt(token) {
    const parts = String(token || '').split('.');
    if (parts.length !== 3 || token.length > 4096) return { error: 'AUTH_REQUIRED' };
    let header;
    let claims;
    try {
      header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
      claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    } catch {
      return { error: 'AUTH_REQUIRED' };
    }
    if (header?.alg !== 'HS256' || header?.typ !== 'JWT') return { error: 'AUTH_REQUIRED' };
    const expected = hmac(`${parts[0]}.${parts[1]}`);
    const given = Buffer.from(parts[2], 'base64url');
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return { error: 'AUTH_REQUIRED' };
    if (claims.iss !== JWT_ISSUER || claims.aud !== JWT_AUDIENCE || !claims.sub) return { error: 'AUTH_REQUIRED' };
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof claims.exp !== 'number' || claims.exp <= nowSec) return { error: 'TOKEN_EXPIRED' };
    if (typeof claims.nbf === 'number' && claims.nbf > nowSec + 30) return { error: 'AUTH_REQUIRED' };
    return { claims };
  }

  function issueAccessToken(user, familyId) {
    const iat = Math.floor(Date.now() / 1000);
    return signJwt({
      iss: JWT_ISSUER,
      aud: JWT_AUDIENCE,
      sub: String(user.id),
      role: String(user.role_title || ''),
      role_category: String(user.role_category || ''),
      tier: tierOf(user),
      tv: Number(user.token_version || 0),
      sid: familyId,
      iat,
      nbf: iat,
      exp: iat + ACCESS_TTL_SEC,
      jti: crypto.randomUUID()
    });
  }

  // ---------------------------------------------------------------------------
  // Refresh tokens: opaque, stored hashed, rotated on every use, reuse => family revoked
  // ---------------------------------------------------------------------------
  function isSecureRequest(req) {
    if (process.env.COOKIE_SECURE === 'true') return true;
    if (process.env.COOKIE_SECURE === 'false') return false;
    return Boolean(req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https');
  }

  function buildRefreshCookie(req, value, maxAgeSec) {
    const secure = isSecureRequest(req) || SAME_SITE === 'None';
    return [
      `${REFRESH_COOKIE}=${encodeURIComponent(value)}`,
      'Path=/api/auth',
      'HttpOnly',
      `SameSite=${SAME_SITE}`,
      `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`,
      secure ? 'Secure' : ''
    ]
      .filter(Boolean)
      .join('; ');
  }

  function readRefreshToken(req) {
    return parseCookies(req.headers.cookie)[REFRESH_COOKIE] || '';
  }

  function insertRefreshToken(req, userId, familyId, expiresAt) {
    const token = crypto.randomBytes(32).toString('base64url');
    const now = Date.now();
    const id = sha256Hex(token);
    db()
      .prepare(`
        INSERT INTO auth_refresh_tokens (id, family_id, user_id, created_at, last_used_at, expires_at, ip_address, user_agent)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        familyId,
        String(userId),
        now,
        now,
        expiresAt,
        String(req.ip || req.socket?.remoteAddress || '').slice(0, 64),
        String(req.headers['user-agent'] || '').slice(0, 200)
      );
    return { token, id };
  }

  // Login: new token family for this device
  function issueTokens(req, res, user) {
    const familyId = crypto.randomUUID();
    const expiresAt = Date.now() + REFRESH_TTL_MS;
    const { token } = insertRefreshToken(req, user.id, familyId, expiresAt);
    res.append('Set-Cookie', buildRefreshCookie(req, token, REFRESH_TTL_MS / 1000));
    return { accessToken: issueAccessToken(user, familyId), expiresIn: ACCESS_TTL_SEC, familyId, sessionExpiresAt: expiresAt };
  }

  // Families revoked during the lifetime of their access tokens. Logout of ONE device must kill
  // that device's still-unexpired access JWT immediately, not after up to ACCESS_TTL_SEC.
  const revokedFamilies = new Map(); // familyId -> forget-after timestamp
  function rememberRevokedFamily(familyId) {
    if (familyId) revokedFamilies.set(String(familyId), Date.now() + (ACCESS_TTL_SEC + 60) * 1000);
  }
  function revokeFamily(familyId, reason) {
    rememberRevokedFamily(familyId);
    db()
      .prepare('UPDATE auth_refresh_tokens SET revoked_at = ?, revoked_reason = ? WHERE family_id = ? AND revoked_at IS NULL')
      .run(Date.now(), String(reason || 'revoked'), familyId);
  }

  // Exchange the refresh cookie for a new access token (and rotate the refresh token)
  function refreshFromCookie(req, res) {
    const token = readRefreshToken(req);
    if (!token || token.length > 200) return { error: 'AUTH_REQUIRED' };
    const row = db().prepare('SELECT * FROM auth_refresh_tokens WHERE id = ?').get(sha256Hex(token));
    if (!row) return { error: 'AUTH_REQUIRED' };
    const now = Date.now();
    if (row.revoked_at) {
      if (row.revoked_reason === 'rotated' && now - row.revoked_at < REFRESH_REUSE_GRACE_MS) {
        return { error: 'REFRESH_RACE' }; // another tab rotated a moment ago; the browser already holds the new cookie
      }
      if (row.revoked_reason === 'rotated') {
        // A rotated (old) refresh token came back: treat as theft — kill the whole family and all access tokens
        revokeFamily(row.family_id, 'reuse_detected');
        bumpTokenVersion(row.user_id, { revokeRefresh: true, reason: 'refresh_token_reuse' });
        emitSecurityEvent({
          eventType: 'TOKEN_REUSED',
          userId: row.user_id,
          ipAddress: req.ip || req.socket?.remoteAddress || 'local',
          userAgent: req.headers['user-agent'] || '',
          outcome: 'BLOCKED',
          reason: `Rotated refresh token replay detected for family ${row.family_id}; all user sessions revoked.`
        });
        return { error: 'TOKEN_REUSED' };
      }
      return { error: 'AUTH_REQUIRED' };
    }
    if (row.expires_at < now || now - row.last_used_at > REFRESH_IDLE_MS) {
      revokeFamily(row.family_id, 'expired');
      return { error: 'AUTH_REQUIRED' };
    }
    const user = db().prepare('SELECT * FROM users WHERE id = ?').get(row.user_id);
    if (!user || user.deleted_at || (Number(user.is_active) === 0 && !isSuperAdminUser(user))) {
      revokeFamily(row.family_id, 'account_inactive');
      return { error: 'AUTH_REQUIRED' };
    }
    // Rotation keeps the family's ORIGINAL absolute expiry (no endless sliding sessions)
    const next = insertRefreshToken(req, user.id, row.family_id, row.expires_at);
    db()
      .prepare("UPDATE auth_refresh_tokens SET revoked_at = ?, revoked_reason = 'rotated', replaced_by = ? WHERE id = ?")
      .run(now, next.id, row.id);
    res.append('Set-Cookie', buildRefreshCookie(req, next.token, (row.expires_at - now) / 1000));
    return {
      user,
      accessToken: issueAccessToken(user, row.family_id),
      expiresIn: ACCESS_TTL_SEC,
      familyId: row.family_id,
      sessionExpiresAt: row.expires_at
    };
  }

  function clearRefreshCookie(req, res) {
    res.append('Set-Cookie', buildRefreshCookie(req, '', 0));
  }

  // Logout on this device: revoke the refresh-token family behind the cookie
  function revokeCurrentSession(req) {
    const token = readRefreshToken(req);
    if (!token) return null;
    const row = db().prepare('SELECT family_id, user_id FROM auth_refresh_tokens WHERE id = ?').get(sha256Hex(token));
    if (row) revokeFamily(row.family_id, 'logout');
    return row || null;
  }

  // Invalidate every access token of a user immediately (role/permission change, deactivation,
  // password change...). With revokeRefresh the user is signed out on all devices; without it,
  // devices silently refresh and receive a token carrying the NEW role claims.
  function bumpTokenVersion(userId, { revokeRefresh = false, exceptFamilyId = null, reason = 'updated' } = {}) {
    if (!userId) return;
    db().prepare('UPDATE users SET token_version = COALESCE(token_version, 0) + 1 WHERE id = ?').run(String(userId));
    if (revokeRefresh) {
      const q = exceptFamilyId
        ? db().prepare('UPDATE auth_refresh_tokens SET revoked_at = ?, revoked_reason = ? WHERE user_id = ? AND family_id != ? AND revoked_at IS NULL')
        : db().prepare('UPDATE auth_refresh_tokens SET revoked_at = ?, revoked_reason = ? WHERE user_id = ? AND revoked_at IS NULL');
      if (exceptFamilyId) q.run(Date.now(), reason, String(userId), exceptFamilyId);
      else q.run(Date.now(), reason, String(userId));
    }
    try {
      revocationListener(String(userId), revokeRefresh ? 'session_revoked' : 'session_updated', exceptFamilyId);
    } catch {}
  }

  // Backwards-compatible name used by the user-management routes: sign out everywhere (optionally keep one device)
  function revokeUserSessions(userId, exceptFamilyId = null) {
    bumpTokenVersion(userId, { revokeRefresh: true, exceptFamilyId, reason: 'security_revocation' });
  }

  function setRevocationListener(fn) {
    revocationListener = typeof fn === 'function' ? fn : () => {};
  }

  // Validate the access token on every API request. Role claims are informational only:
  // authorization always uses the CURRENT database row, and a token whose version (tv)
  // no longer matches is rejected immediately on every device.
  function loadAuth(req) {
    const authz = String(req.headers.authorization || '');
    if (!/^Bearer\s+/i.test(authz)) return { error: 'AUTH_REQUIRED' };
    const verified = verifyJwt(authz.replace(/^Bearer\s+/i, '').trim());
    if (verified.error) return { error: verified.error };
    const { claims } = verified;
    const user = db().prepare('SELECT * FROM users WHERE id = ?').get(claims.sub);
    if (!user || user.deleted_at || (Number(user.is_active) === 0 && !isSuperAdminUser(user))) return { error: 'TOKEN_REVOKED' };
    if (Number(user.token_version || 0) !== Number(claims.tv)) return { error: 'TOKEN_REVOKED' };
    if (claims.sid && revokedFamilies.has(String(claims.sid))) return { error: 'TOKEN_REVOKED' };
    return { user, claims, session: { id: claims.sid, expires_at: claims.exp * 1000 } };
  }

  // ---------------------------------------------------------------------------
  // SSE tickets: EventSource cannot send an Authorization header, and putting the JWT in
  // the URL would leak it into proxy/access logs. Clients exchange their access token for
  // a single-use, 30-second ticket instead.
  // ---------------------------------------------------------------------------
  const sseTickets = new Map();
  function issueSseTicket(auth) {
    const ticket = crypto.randomBytes(24).toString('base64url');
    sseTickets.set(ticket, {
      userId: auth.user.id,
      tv: Number(auth.user.token_version || 0),
      familyId: auth.session.id,
      exp: Date.now() + SSE_TICKET_TTL_MS
    });
    return ticket;
  }
  function consumeSseTicket(ticket) {
    const t = sseTickets.get(String(ticket || ''));
    if (!t) return null;
    sseTickets.delete(String(ticket));
    if (t.exp < Date.now()) return null;
    return isStreamStillAuthorized(t.userId, t.tv) ? t : null;
  }
  function isStreamStillAuthorized(userId, tv) {
    const user = db().prepare('SELECT id, role_title, role_category, is_active, token_version, deleted_at FROM users WHERE id = ?').get(userId);
    if (!user || user.deleted_at || (Number(user.is_active) === 0 && !isSuperAdminUser(user))) return false;
    return Number(user.token_version || 0) === Number(tv);
  }

  // ---------------------------------------------------------------------------
  // Role tiers
  // ---------------------------------------------------------------------------
  function tierOf(user) {
    if (!user) return 'anonymous';
    if (isSuperAdminUser(user)) return 'super_admin';
    if (isPlannerSuperAdminOrAdmin(user)) return 'admin';
    return 'staff';
  }
  const isSA = (u) => tierOf(u) === 'super_admin';
  const isAdminOrAbove = (u) => ['super_admin', 'admin'].includes(tierOf(u));
  const isSubGodownStaffUser = (u) => {
    if (!u) return false;
    const roleL = String(u.role_title || '').toLowerCase();
    const catL = String(u.role_category || '').toLowerCase();
    const unitId = String(u.unit_id || '').trim();
    return Boolean(
      unitId.startsWith('SG-') &&
        (roleL.includes('sub-godown manager') ||
          roleL.includes('sub-godown in-charge') ||
          roleL.includes('sub-godown incharge') ||
          catL.includes('sub-godown'))
    );
  };

  function loadPermissionRecords() {
    try {
      return db()
        .prepare('SELECT user_id, override_enabled, permissions_json FROM user_granular_permissions')
        .all()
        .map((r) => ({
          user_id: r.user_id,
          override_enabled: Boolean(r.override_enabled),
          permissions: (() => {
            try {
              return JSON.parse(r.permissions_json || '{}');
            } catch {
              return {};
            }
          })()
        }));
    } catch {
      return [];
    }
  }

  function canWriteSetting(user, key) {
    const k = String(key || '').toLowerCase();
    if (isAdminOrAbove(user)) {
      return k === 'export' ? canExportCsv(user) || isSA(user) : true;
    }
    if (k === 'po' || k.startsWith('po_')) {
      return getStoreProcurementRestriction(user, loadPermissionRecords()).canManagePurchaseOrders;
    }
    return false;
  }

  // Department membership for write rules below. A Super Admin can widen any account through
  // the granular permission matrix (override enabled + the section's can_write / named switch).
  function granted(user, section, ...keys) {
    if (!user?.id) return false;
    try {
      const row = db()
        .prepare('SELECT override_enabled, permissions_json FROM user_granular_permissions WHERE user_id = ?')
        .get(user.id);
      if (!row?.override_enabled) return false;
      const p = JSON.parse(row.permissions_json || '{}')[section] || {};
      return ['can_write', ...keys].some((k) => Boolean(p[k]));
    } catch {
      return false;
    }
  }
  const isPurchaseUser = (u) => {
    if (!u || Number(u.is_active) === 0) return false;
    const role = String(u.role_title || '').toLowerCase();
    const cat = String(u.role_category || '').toLowerCase();
    return role.includes('purchase manager') || role.includes('procurement manager') || cat.includes('procurement & purchase');
  };
  const chemTeam = (u) => isAdminOrAbove(u) || isChemicalCustodianUser(u) || granted(u, 'chemicals', 'edit_chemical_master', 'post_inward_grn');
  const packTeam = (u) => isAdminOrAbove(u) || isPackingCustodianUser(u) || granted(u, 'packing');
  const fgTeam = (u) => isAdminOrAbove(u) || isMainGodownFgTeamUser(u) || granted(u, 'finished_goods');
  const productionTeam = (u) =>
    isAdminOrAbove(u) || isProductionTeamUser(u) || granted(u, 'operations', 'create_production_batch', 'edit_master_formulas');
  const WRITE = ['POST', 'PUT', 'PATCH', 'DELETE'];

  // [methods ('*' = any), path regex, predicate(actor, req), message]
  const ROUTE_POLICY = [
    // ---- Department masters & registers: only the owning department (plus Admin / Super Admin)
    [WRITE, /^\/api\/chemicals(\/|$)/, chemTeam, 'Only the Chemicals godown team can change the chemical catalog.'],
    [WRITE, /^\/api\/grns(\/|$)/, (u) => chemTeam(u) || isPurchaseUser(u), 'Only the Chemicals godown team or Purchase can post goods receipts.'],
    [WRITE, /^\/api\/(packing-catalog|packaging-bom-kits|packing-unit-weights|stickers)(\/|$)/, packTeam, 'Only the Packing Materials team can change packing masters and sticker orders.'],
    [WRITE, /^\/api\/(fg-catalog|fg-channel-options)(\/|$)/, fgTeam, 'Only the Main Godown FG team can change the FG catalog and despatch channels.'],
    [['POST'], /^\/api\/despatch-forms\/receive\/?$/, (u) => fgTeam(u) || isSubGodownStaffUser(u), 'Only the FG or receiving Sub-Godown team can receive a despatch.'],
    [['PATCH'], /^\/api\/despatch-forms\/[^/]+\/signatures\/?$/, (u) => fgTeam(u) || isSubGodownStaffUser(u), 'Only the FG or receiving Sub-Godown team can sign a despatch form.'],
    [WRITE, /^\/api\/despatch-forms(\/|$)/, fgTeam, 'Only the Main Godown FG team can raise or change inter-godown despatch forms.'],
    [WRITE, /^\/api\/(production-formulas|production-batches-v2|batches)(\/|$)/, productionTeam, 'Only the Production team can change formulas and production batches.'],
    [['POST'], /^\/api\/product-master\/[^/]+\/issue-run\/?$/, productionTeam, 'Only the Production team can issue a production run.'],
    [['POST'], /^\/api\/erp\/reconcile-sync\/?$/, isAdminOrAbove, 'Formula and product master re-sync is restricted to Admin and Super Admin accounts.'],
    [['POST'], /^\/api\/ingredient-purchase-requests\/?$/, (u) => chemTeam(u) || isPurchaseUser(u), 'Chemical purchase requests are raised by the Chemicals godown team or Purchase.'],
    [['POST'], /^\/api\/packing-purchase-requests\/?$/, (u) => packTeam(u) || isPurchaseUser(u), 'Packing purchase requests are raised by the Packing Materials team or Purchase.'],
    [WRITE, /^\/api\/chemical-vendors(\/|$)/, (u) => chemTeam(u) || isPurchaseUser(u) || granted(u, 'procurement', 'manage_chemical_vendors', 'rename_vendor_names'), 'Only Purchase or the Chemicals godown team can change chemical vendors.'],
    [WRITE, /^\/api\/packing-vendors(\/|$)/, (u) => packTeam(u) || isPurchaseUser(u) || granted(u, 'procurement', 'manage_packing_vendors', 'rename_vendor_names'), 'Only Purchase or the Packing Materials team can change packing vendors.'],
    [['POST'], /^\/api\/users\/?$/, isSA, 'Only Super Admin accounts can create users.'],
    [['DELETE'], /^\/api\/users\/[^/]+\/?$/, isSA, 'Only Super Admin accounts can delete users.'],
    [['PATCH'], /^\/api\/users\/[^/]+\/status\/?$/, isSA, 'Only Super Admin accounts can activate or deactivate users.'],
    [['POST', 'PUT', 'PATCH', 'DELETE'], /^\/api\/permissions(\/|$)/, isSA, 'Only Super Admin accounts can change granular permissions.'],
    [['POST', 'PUT', 'PATCH', 'DELETE'], /^\/api\/system-config(\/|$)/, isSA, 'Only Super Admin accounts can change system configuration.'],
    [['POST', 'PUT', 'PATCH', 'DELETE'], /^\/api\/role-dashboard-layouts(\/|$)/, isSA, 'Only Super Admin accounts can change per-role dashboard layouts.'],
    [['*'], /^\/api\/enterprise-studio(\/|$)/, isSA, 'Enterprise Configuration Studio is strictly restricted to Super Admin accounts.'],
    [['*'], /^\/api\/hyper-jump(\/|$)/, (_actor, req) => isSA(req.auth?.user), 'Hyper Jump is strictly restricted to Super Admin accounts.'],
    [['GET'], /^\/api\/sub-godowns\/correction-requests\/?$/, isAdminOrAbove, 'Global Stock Correction approval queue is restricted to Admin and Super Admin accounts.'],
    [['POST'], /^\/api\/sub-godowns\/correction-requests\/[^/]+\/(approve|reject)\/?$/, isAdminOrAbove, 'Only Admin and Super Admin accounts can approve or reject Stock Correction requests.'],
    [['POST', 'PUT', 'PATCH', 'DELETE'], /^\/api\/sub-godowns\/?$/, isSA, 'Only Super Admin accounts can create Sub-Godowns.'],
    [['PUT', 'PATCH', 'DELETE'], /^\/api\/sub-godowns\/[^/]+\/?$/, isSA, 'Only Super Admin accounts can modify Sub-Godown configuration.'],
    [['POST', 'PUT', 'PATCH', 'DELETE'], /^\/api\/sub-godowns\/[^/]+\/assign-staff\/?$/, isSA, 'Only Super Admin accounts can create or assign Sub-Godown staff.'],
    [['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], /^\/api\/sub-godowns(\/|$)/, (u) => isAdminOrAbove(u) || isSubGodownStaffUser(u), 'Access to Sub-Godown inventory and ledgers is restricted to Admin, Super Admin, and assigned Sub-Godown Managers/In-Charges.'],
    [['GET'], /^\/api\/logs\/?$/, isSA, 'System audit logs are restricted to Super Admin accounts.'],
    [['*'], /^\/api\/logs\/retention(\/|$)/, isSA, 'Log retention settings are restricted to Super Admin accounts.'],
    [['DELETE'], /^\/api\/logs\/[^/]+\/?$/, isSA, 'Only Super Admin accounts can delete audit logs.'],
    [['POST'], /^\/api\/logs\/bulk-delete\/?$/, isSA, 'Only Super Admin accounts can delete audit logs.'],
    [['*'], /^\/api\/catalog-setup(\/|$)/, isSA, 'Catalog Setup is restricted to Super Admin accounts.'],
    [['*'], /^\/api\/audit-trail(\/|$)/, isSA, 'The immutable audit trail is restricted to Super Admin accounts.'],
    [['*'], /^\/api\/stock-balances(\/|$)/, isSA, 'Stock balance reconciliation is restricted to Super Admin accounts.'],
    [['GET'], /^\/api\/auth\/security-audit\/?$/, isSA, 'Authentication security audit logs are restricted to Super Admin accounts.'],
    [['GET'], /^\/api\/export\/snapshot\/?$/, isSA, 'The full ERP data snapshot export is restricted to Super Admin accounts.'],
    [['POST'], /^\/api\/export\/excel\/?$/, isSA, 'Server-side consolidated Excel export is restricted to Super Admin accounts.'],
    [['*'], /^\/api\/export(\/|$)/, (u) => canExportCsv(u), 'Data export is restricted to Admin and Super Admin accounts.'],
    [['POST'], /^\/api\/broadcast\/?$/, isAdminOrAbove, 'Broadcasts can only be sent by Admin or Super Admin accounts.'],
    [
      ['*'],
      /^\/api\/(van-[a-z-]+|vans|sales-locations|branch-fg-items|branch-fg-tx)(\/|$)/,
      isAdminOrAbove,
      'Van & branch sales network operations are restricted to Admin and Super Admin accounts.'
    ],
    [
      ['POST'],
      /^\/api\/(transfers|reports|programs)(\/|$)/,
      isAdminOrAbove,
      'This legacy operation is restricted to Admin and Super Admin accounts.'
    ],
    [
      ['PUT'],
      /^\/api\/settings\/[^/]+\/?$/,
      (u, req) => canWriteSetting(u, decodeURIComponent(req.path.split('/')[3] || '')),
      'You do not have permission to change this ERP setting.'
    ]
  ];

  function checkPolicy(actor, req) {
    for (const [methods, re, allow, message] of ROUTE_POLICY) {
      if (!(methods.includes('*') || methods.includes(req.method))) continue;
      if (!re.test(req.path)) continue;
      if (!allow(actor, req)) return message;
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Actor binding
  // ---------------------------------------------------------------------------
  function bindActor(req, sessionUser) {
    const b = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : null;
    const q = req.query || {};
    const requested = [
      req.headers['x-actor-user-id'],
      req.headers['x-actor-id'],
      req.headers['x-user-id'],
      b?.actor_user_id,
      b?.actor_id,
      b?.actor && typeof b.actor === 'object' ? b.actor.id : undefined,
      q.actor_user_id,
      q.actor_id
    ]
      .map((v) => String(v ?? '').trim())
      .find(Boolean);

    let actor = sessionUser;
    if (requested && requested !== sessionUser.id && isSuperAdminUser(sessionUser)) {
      // Super Admin "Hyper Jump": act with the target user's permissions (audited via req.auth)
      const target = db().prepare('SELECT * FROM users WHERE id = ?').get(requested);
      if (target && !target.deleted_at) actor = target;
    }

    const name = String(actor.full_name || '');
    const role = String(actor.role_title || '');
    req.headers['x-actor-user-id'] = actor.id;
    req.headers['x-actor-id'] = actor.id;
    req.headers['x-user-id'] = actor.id;
    req.headers['x-actor-name'] = name;
    req.headers['x-actor-role'] = role;
    req.headers['x-session-user-id'] = sessionUser.id;

    if (b) {
      if ('actor_id' in b) b.actor_id = actor.id;
      if ('actor_user_id' in b) b.actor_user_id = actor.id;
      if ('actor_name' in b) b.actor_name = name;
      if ('actor_role' in b) b.actor_role = role;
      if ('by_user' in b) b.by_user = name;
      if ('by_role' in b) b.by_role = role;
      // 'Performed by' identity fields recorded on ledger / request rows
      for (const f of ['requested_by_id', 'reviewed_by_id', 'created_by_id', 'updated_by_id']) {
        if (f in b) b[f] = actor.id;
      }
      if ('user_id' in b && req.path !== '/api/logs/session') b.user_id = actor.id;
      if ('actor' in b) {
        b.actor = {
          id: actor.id,
          full_name: name,
          role_title: role,
          role_category: actor.role_category || '',
          unit_id: actor.unit_id || '',
          unit_name: actor.unit_name || ''
        };
      }
      // Session log entries can only be written for yourself (Super Admin may log a Hyper Jump target)
      if (req.path === '/api/logs/session' && !isSuperAdminUser(sessionUser)) {
        b.user_id = actor.id;
        b.user_name = name;
        b.role_title = role;
        b.unit_name = actor.unit_name || b.unit_name;
      }
    }

    if ('actor_id' in q || 'actor_user_id' in q) {
      const nextQuery = { ...q };
      if ('actor_id' in nextQuery) nextQuery.actor_id = actor.id;
      if ('actor_user_id' in nextQuery) nextQuery.actor_user_id = actor.id;
      Object.defineProperty(req, 'query', { value: nextQuery, writable: true, configurable: true, enumerable: true });
    }

    return actor;
  }

  // ---------------------------------------------------------------------------
  // CSRF: reject cross-site state-changing requests
  // ---------------------------------------------------------------------------
  // In development Vite moves to the next free port when its default is taken
  // (5174, 5175, ...), so a fixed allowlist blocks an ordinary dev session with
  // an opaque "Cross-site request blocked". Any loopback origin is accepted in
  // development only; production behaviour is unchanged.
  function isDevLoopbackOrigin(origin) {
    if (isProduction) return false;
    try {
      const { hostname, protocol } = new URL(origin);
      if (protocol !== 'http:' && protocol !== 'https:') return false;
      return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
    } catch {
      return false;
    }
  }

  function isOriginAllowed(req) {
    const origin = String(req.headers.origin || '').replace(/\/+$/, '');
    if (!origin) return true; // same-origin navigations / non-browser clients (cookie is SameSite anyway)
    if (allowedOrigins.has(origin)) return true;
    if (isDevLoopbackOrigin(origin)) return true;
    try {
      return new URL(origin).host === String(req.headers.host || '');
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // Duplicate-submit & Idempotency-Key guard
  // ---------------------------------------------------------------------------
  const idempotencyCache = new Map(); // key -> { expires, status, body }

  function pruneIdempotencyCache() {
    const now = Date.now();
    for (const [k, v] of idempotencyCache) {
      if (v.expires < now) idempotencyCache.delete(k);
    }
    while (idempotencyCache.size > MAX_IDEMPOTENCY_ENTRIES) {
      idempotencyCache.delete(idempotencyCache.keys().next().value);
    }
  }

  // admin-deletion-requests: the database (unique pending index + status checks) already answers a
// repeat correctly; a replayed "request sent" after the request was withdrawn would be a lie.
const DEDUPE_EXEMPT = /^\/api\/(auth\/|logs\/event|events|export\/excel|role-dashboard-layouts(\/|$)|enterprise-studio(\/|$)|admin-deletion-requests(\/|$))/;

  function applyDuplicateGuard(req, res, actorKey) {
    if (DEDUPE_EXEMPT.test(req.path)) return false;
    const explicitKey = String(req.headers['idempotency-key'] || '').trim().slice(0, 200);
    const fingerprint = explicitKey
      ? `key:${actorKey}:${explicitKey}`
      : `fp:${actorKey}:${req.method}:${req.originalUrl}:${sha256Hex(JSON.stringify(req.body ?? null))}`;
    const ttl = explicitKey ? IDEMPOTENCY_TTL_MS : DUP_WINDOW_MS;

    const hit = idempotencyCache.get(fingerprint);
    if (hit && hit.expires > Date.now()) {
      res.setHeader('Idempotent-Replayed', 'true');
      res.status(hit.status).json(hit.body);
      return true;
    }

    const originalJson = res.json.bind(res);
    res.json = (payload) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        idempotencyCache.set(fingerprint, { expires: Date.now() + ttl, status: res.statusCode, body: payload });
      }
      return originalJson(payload);
    };
    return false;
  }

  // ---------------------------------------------------------------------------
  // Express middleware
  // ---------------------------------------------------------------------------
  const PUBLIC_ROUTES = [
    ['POST', /^\/api\/auth\/login\/?$/],
    ['POST', /^\/api\/auth\/logout\/?$/],
    ['POST', /^\/api\/auth\/refresh\/?$/],
    ['GET', /^\/api\/events\/?$/],
    ['GET', /^\/api\/auth\/session\/?$/],
    ['GET', /^\/api\/system-config\/?$/],
    ['GET', /^\/api\/health\/?$/]
  ];
  const isPublic = (req) => PUBLIC_ROUTES.some(([m, re]) => m === req.method && re.test(req.path));
  // Credential/token-exchange routes must never be polluted by a stale Authorization header
  // carried over from a previous session or another browser tab.
  const isAuthExchangeRoute = (req) =>
    req.method === 'POST' && /^\/api\/auth\/(login|refresh|logout)\/?$/.test(req.path);

  function middleware(req, res, next) {
    if (!req.path.startsWith('/api/')) return next();
    // Dynamic API data must never be served from a browser, CDN or proxy cache
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Vary', 'Authorization, Cookie');

    const mutating = MUTATING.has(req.method);
    if (mutating && !isOriginAllowed(req)) {
      emitSecurityEvent({
        eventType: 'CSRF_BLOCKED',
        ipAddress: req.ip || req.socket?.remoteAddress || 'local',
        userAgent: req.headers['user-agent'] || '',
        outcome: 'BLOCKED',
        reason: `Origin rejected on ${req.method} ${req.path}: ${String(req.headers.origin || '').slice(0, 120)}`
      });
      // Also to stdout, so an origin missing from CORS_ALLOWED_ORIGINS shows up in the host's logs.
      console.warn(`[security] CSRF_BLOCKED origin=${String(req.headers.origin || '').slice(0, 120)} host=${String(req.headers.host || '').slice(0, 120)} ${req.method} ${req.path}`);
      return res.status(403).json({ success: false, error: 'Cross-site request blocked.', code: 'CSRF_BLOCKED' });
    }

    // Endpoints authenticated by the refresh cookie must carry the anti-CSRF header
    if (/^\/api\/auth\/(refresh|logout)\/?$/.test(req.path) && String(req.headers[CSRF_HEADER] || '') !== CSRF_HEADER_VALUE) {
      emitSecurityEvent({
        eventType: 'CSRF_BLOCKED',
        ipAddress: req.ip || req.socket?.remoteAddress || 'local',
        userAgent: req.headers['user-agent'] || '',
        outcome: 'BLOCKED',
        reason: `Missing anti-CSRF header on ${req.method} ${req.path}`
      });
      return res.status(403).json({ success: false, error: 'Missing anti-CSRF header.', code: 'CSRF_BLOCKED' });
    }

    // Short-circuit credential & token exchange routes BEFORE loadAuth/bindActor so an expired
    // or prior-user Bearer token can never block or contaminate a fresh Super Admin sign-in.
    if (isAuthExchangeRoute(req)) {
      const problem = inspectPayload(req.body);
      if (problem) return res.status(400).json({ success: false, error: problem, code: 'INVALID_PAYLOAD' });
      if (typeof validateRequest === 'function') {
        const invalid = validateRequest(req);
        if (invalid) return res.status(400).json({ success: false, error: invalid, code: 'INVALID_PAYLOAD' });
      }
      return next();
    }

    let auth = null;
    try {
      auth = loadAuth(req);
    } catch (err) {
      return res.status(500).json({ success: false, error: `Token verification failed: ${err?.message}` });
    }

    if (!auth || auth.error) {
      if (isPublic(req)) {
        if (mutating) {
          const problem = inspectPayload(req.body);
          if (problem) return res.status(400).json({ success: false, error: problem, code: 'INVALID_PAYLOAD' });
        }
        if (mutating && typeof validateRequest === 'function') {
          const invalid = validateRequest(req);
          if (invalid) return res.status(400).json({ success: false, error: invalid, code: 'INVALID_PAYLOAD' });
        }
        return next();
      }
      const code = auth?.error || 'AUTH_REQUIRED';
      const message =
        code === 'TOKEN_EXPIRED'
          ? 'Access token expired.'
          : code === 'TOKEN_REVOKED'
            ? 'Your access was changed or revoked. Re-authenticating…'
            : 'You are not signed in. Please sign in again.';
      return res.status(401).json({ success: false, error: message, code });
    }

    // Strict server-side Hyper Jump / cross-user impersonation guard:
    // Non-Super-Admin sessions attempting to pass a different actor/impersonation header get an immediate 403.
    if (!isSuperAdminUser(auth.user)) {
      const spoofedHeaderActor = [
        req.headers['x-impersonate-user-id'],
        req.headers['x-actor-user-id'],
        req.headers['x-actor-id'],
        req.headers['x-user-id']
      ]
        .map((v) => String(v ?? '').trim())
        .find((v) => v && v !== String(auth.user.id));
      if (spoofedHeaderActor) {
        emitSecurityEvent({
          eventType: 'IMPERSONATION_BLOCKED',
          userId: auth.user.id,
          username: auth.user.username || auth.user.id,
          roleTitle: auth.user.role_title || '',
          ipAddress: req.ip || '',
          userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
          outcome: 'BLOCKED',
          reason: `Non-Super-Admin attempted Hyper Jump / actor header impersonation as "${spoofedHeaderActor}" on ${req.method} ${req.path}`
        });
        return res.status(403).json({
          success: false,
          code: 'HYPER_JUMP_FORBIDDEN',
          error: 'Forbidden: Hyper Jump perspective switching is restricted exclusively to Super Admin accounts.'
        });
      }
    }

    const actor = bindActor(req, auth.user);
    req.auth = {
      user: auth.user,
      session: auth.session,
      actor,
      tier: tierOf(actor),
      impersonating: actor.id !== auth.user.id
    };

    const denied = checkPolicy(actor, req);
    if (denied) {
      if (typeof onPolicyDenied === 'function') {
        try {
          onPolicyDenied(req, denied);
        } catch {}
      }
      return res.status(403).json({ success: false, error: `Forbidden: ${denied}`, code: 'FORBIDDEN' });
    }

    // A temporary password set by a Super Admin must be replaced before the account does
    // anything else: until then the only write it may make is its own password change.
    if (mutating && Number(auth.user.must_change_password || 0) === 1 && !req.auth.impersonating) {
      const ownPasswordPath = new RegExp(`^/api/users/${String(auth.user.id).replace(/[^A-Za-z0-9_-]/g, '')}/password/?$`);
      const allowed = ownPasswordPath.test(req.path) || /^\/api\/(auth|events|logs)\//.test(req.path);
      if (!allowed) {
        return res.status(403).json({
          success: false,
          error: 'You must set a new password before continuing. Your current password was set by the Super Admin and can only be used once.',
          code: 'PASSWORD_CHANGE_REQUIRED'
        });
      }
    }

    if (mutating) {
      const problem = inspectPayload(req.body);
      if (problem) return res.status(400).json({ success: false, error: problem, code: 'INVALID_PAYLOAD' });
      if (typeof validateRequest === 'function') {
        const invalid = validateRequest(req);
        if (invalid) return res.status(400).json({ success: false, error: invalid, code: 'INVALID_PAYLOAD' });
      }
      if (applyDuplicateGuard(req, res, `${auth.user.id}>${actor.id}`)) return undefined;
    }
    return next();
  }

  // Strip personal / security-sensitive data for lower tiers (bootstrap payload)
  const SENSITIVE_USER_FIELDS = [
    'bank_account_name',
    'bank_account_no',
    'bank_ifsc',
    'bank_name',
    'id_number',
    'id_document_url',
    'address',
    'dob',
    'spouse_name',
    'marital_status',
    'children_count',
    'email',
    'status_reason'
  ];

  function redactBootstrap(payload, actor) {
    const tier = tierOf(actor);
    if (tier === 'super_admin') return payload;
    const out = { ...payload };
    out.users = (payload.users || []).map((u) => {
      if (u.id === actor.id) return u;
      const copy = { ...u };
      SENSITIVE_USER_FIELDS.forEach((f) => {
        if (f in copy) copy[f] = null;
      });
      return copy;
    });
    if (tier !== 'admin') {
      out.logs = [];
      out.vanHubCredentials = [];
    }
    if (payload.roleDashboardLayouts && typeof payload.roleDashboardLayouts === 'object') {
      const ownRoleKey = resolveDashboardRoleKey(actor);
      const entry = payload.roleDashboardLayouts[ownRoleKey];
      if (entry) {
        // Live users only ever receive the published layout (never unpublished Super Admin drafts)
        const { draft: _omitDraft, ...publicEntry } = entry;
        out.roleDashboardLayouts = { [ownRoleKey]: publicEntry };
      } else {
        out.roleDashboardLayouts = {};
      }
    }
    if (Array.isArray(payload.subGodowns)) {
      if (tier === 'admin') {
        out.subGodowns = payload.subGodowns;
      } else if (isSubGodownStaffUser(actor)) {
        out.subGodowns = payload.subGodowns.filter((g) => g.id === actor.unit_id);
      } else {
        out.subGodowns = [];
      }
    }
    return out;
  }

  return {
    init,
    ensureUserAuthColumns,
    middleware,
    issueTokens,
    refreshFromCookie,
    clearRefreshCookie,
    loadAuth,
    revokeCurrentSession,
    revokeUserSessions,
    bumpTokenVersion,
    setRevocationListener,
    issueSseTicket,
    consumeSseTicket,
    isStreamStillAuthorized,
    redactBootstrap,
    tierOf,
    sanitizeUser
  };
}
