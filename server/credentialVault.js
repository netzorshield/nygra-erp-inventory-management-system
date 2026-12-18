// =============================================================================
// NYGRA ERP — Super Admin Credential Vault (AES-256-GCM)
//
// WHAT THIS IS
// ------------
// A SECOND, reversible copy of each account's password, so the Super Admin (MD) can
// read as well as reset a staff member's password. It sits ALONGSIDE — never instead
// of — users.password_hash, which stays a one-way scrypt hash and remains the only
// thing sign-in ever checks. Deleting this whole table would not stop anyone logging in.
//
// WHAT IT COSTS, STATED PLAINLY
// -----------------------------
// Reversible storage means whoever holds BOTH the database file AND the key can read
// every staff password in plaintext. Because people reuse passwords, that exposure can
// reach their personal accounts. Mitigations built in here:
//
//   * The key NEVER lives in the repo or in the database. It comes from the environment
//     variable CREDENTIAL_VAULT_KEY alone, so a leaked database (or a backup .sqlite.gz,
//     which is the likeliest thing to go astray) is useless without it.
//   * AES-256-GCM is authenticated: a tampered ciphertext fails to decrypt rather than
//     silently returning wrong bytes. Each record has its own 12-byte random IV.
//   * Every READ is written to the audit log by the caller, so "who looked at whose
//     password, and when" is always answerable.
//   * Reads are Super Admin only; that gate lives in the route, not here.
//
// If the key is absent the vault is simply OFF: sealing silently does nothing and
// reading reports that it is unavailable. The ERP keeps working as a normal
// hash-only system, which is the safe default for a deployment that never sets the key.
// =============================================================================
import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12; // 96-bit nonce, the size GCM is specified for
const KEY_BYTES = 32; // AES-256

let cachedKey = null;
let cachedKeySource = '';

/**
 * Resolve the 32-byte key from CREDENTIAL_VAULT_KEY. Accepts base64, base64url or hex,
 * so whatever the host's secret manager hands over will work.
 */
function resolveKey() {
  const raw = String(process.env.CREDENTIAL_VAULT_KEY || '').trim();
  if (!raw) return null;
  if (cachedKey && cachedKeySource === raw) return cachedKey;

  let buf = null;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    buf = Buffer.from(raw, 'hex');
  } else {
    try {
      const b = Buffer.from(raw, 'base64');
      if (b.length === KEY_BYTES) buf = b;
    } catch {}
  }
  if (!buf || buf.length !== KEY_BYTES) {
    console.warn(
      '[vault] CREDENTIAL_VAULT_KEY is not a 32-byte key (expected base64 or 64 hex chars); the credential vault stays OFF.'
    );
    return null;
  }
  cachedKey = buf;
  cachedKeySource = raw;
  return cachedKey;
}

/** True when a usable key is configured. */
export function isVaultEnabled() {
  return resolveKey() !== null;
}

/** Generate a key for the operator to paste into the environment. Never called at runtime. */
export function generateVaultKey() {
  return crypto.randomBytes(KEY_BYTES).toString('base64');
}

export function installCredentialVault(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_credential_vault (
      user_id        TEXT PRIMARY KEY,
      ciphertext     TEXT NOT NULL,
      iv             TEXT NOT NULL,
      auth_tag       TEXT NOT NULL,
      key_version    INTEGER NOT NULL DEFAULT 1,
      updated_at     TEXT NOT NULL,
      updated_by_id  TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_vault_updated ON user_credential_vault(updated_at);
  `);
}

/**
 * Store (or replace) the recoverable copy of a user's password.
 * No-op when the vault is off, so callers never need to branch.
 * Returns true when something was written.
 */
export function sealPassword(db, userId, plainPassword, actorId = '') {
  const key = resolveKey();
  if (!key) return false;
  if (!userId || typeof plainPassword !== 'string' || plainPassword.length === 0) return false;

  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plainPassword, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  db.prepare(
    `INSERT INTO user_credential_vault (user_id, ciphertext, iv, auth_tag, key_version, updated_at, updated_by_id)
     VALUES (?, ?, ?, ?, 1, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       ciphertext = excluded.ciphertext,
       iv = excluded.iv,
       auth_tag = excluded.auth_tag,
       key_version = excluded.key_version,
       updated_at = excluded.updated_at,
       updated_by_id = excluded.updated_by_id`
  ).run(
    String(userId),
    ciphertext.toString('base64'),
    iv.toString('base64'),
    authTag.toString('base64'),
    new Date().toISOString(),
    String(actorId || '')
  );
  return true;
}

/**
 * Recover one user's password.
 * { ok: true, password, updated_at } | { ok: false, reason }
 * The CALLER must enforce Super Admin and must write the audit entry.
 */
export function openPassword(db, userId) {
  const key = resolveKey();
  if (!key) return { ok: false, reason: 'VAULT_DISABLED' };

  const row = db
    .prepare('SELECT ciphertext, iv, auth_tag, updated_at FROM user_credential_vault WHERE user_id = ?')
    .get(String(userId));
  if (!row) return { ok: false, reason: 'NOT_STORED' };

  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(row.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(row.auth_tag, 'base64'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(row.ciphertext, 'base64')),
      decipher.final()
    ]).toString('utf8');
    return { ok: true, password: plain, updated_at: row.updated_at };
  } catch {
    // Wrong key, or the stored bytes were altered. GCM refuses rather than guessing.
    return { ok: false, reason: 'KEY_MISMATCH_OR_TAMPERED' };
  }
}

/** Forget a user's recoverable copy (their hash, and so their sign-in, is untouched). */
export function forgetPassword(db, userId) {
  try {
    db.prepare('DELETE FROM user_credential_vault WHERE user_id = ?').run(String(userId));
    return true;
  } catch {
    return false;
  }
}

/** Which accounts have a recoverable copy — metadata only, never any secret. */
export function vaultStatus(db) {
  const enabled = isVaultEnabled();
  let stored = [];
  try {
    stored = db
      .prepare('SELECT user_id, updated_at, updated_by_id FROM user_credential_vault ORDER BY updated_at DESC')
      .all();
  } catch {}
  return { enabled, count: stored.length, entries: stored };
}
