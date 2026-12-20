// =============================================================================
// NYGRA ERP — Immutable, tamper-evident audit trail (database-enforced)
//
// * Generated AFTER INSERT/UPDATE/DELETE triggers on every critical business table write
//   the complete BEFORE and AFTER row as JSON. They run inside the same transaction as the
//   change: no change can commit without its audit row, and a rolled-back change leaves none.
// * Who/where/how comes from `audit_context` (one row), written by the request transaction
//   (user, impersonating Super Admin, IP, device, method, path, request id).
// * `audit_trail` is append-only: UPDATE and DELETE are aborted by triggers.
// * Each row carries a SHA-256 hash chained to the previous row; verifyAuditChain()
//   detects any edit, deletion or re-ordering done outside the application.
// =============================================================================
import crypto from 'node:crypto';

export const AUDITED_TABLES = [
  'users',
  'user_granular_permissions',
  'godown_ops',
  'production_vouchers',
  'packing_journals',
  'finished_goods_logs',
  'extra_material_issues',
  'inter_godown_despatch_forms',
  'stock_thresholds',
  'chemical_catalog',
  'packing_catalog',
  'fg_catalog',
  'fg_brands',
  'product_master_profiles',
  'production_formulas',
  'packaging_bom_kits',
  'packing_unit_weights',
  'ingredient_purchase_requests',
  'packing_purchase_requests',
  'chemical_vendors',
  'packing_vendors',
  'branch_fg_inventory',
  'branch_fg_tx',
  'sales_location_orders',
  'van_inventory',
  'van_invoices',
  'van_payments',
  'van_stock_transfers',
  'system_configurations',
  'role_dashboard_layouts',
  'role_dashboard_layout_versions',
  'enterprise_studio_snapshots',
  'sub_godowns',
  'sub_godown_inventory',
  'sub_godown_ledger',
  'auth_security_audit',
  'app_settings',
  'admin_deletion_requests',
  'admin_deletion_audit_log',
  'super_admin_protection_log',
  'user_management_audit_log'
];

// Never copied into the audit trail (secrets) / summarised as length only (large images/signatures)
const SECRET_COLUMNS = new Set(['password_hash', 'api_key']);
const BULKY_COLUMNS = new Set(['profile_photo', 'id_document_url', 'digital_signature', 'logo_data_url', 'banner_data_url']);

const SYSTEM_CONTEXT = {
  actor_user_id: 'SYSTEM',
  actor_name: 'System Process',
  actor_role: 'System',
  session_user_id: 'SYSTEM',
  impersonating: 0,
  ip_address: '',
  user_agent: '',
  request_method: '',
  request_path: '',
  request_id: ''
};

const qid = (name) => `"${String(name).replace(/"/g, '""')}"`;

/** Must be called on every connection that writes to audited tables (server and scripts). */
export function registerAuditFunctions(db) {
  db.function('erp_audit_hash', { deterministic: true }, (prev, payload) =>
    crypto.createHash('sha256').update(`${prev ?? ''}␞${payload ?? ''}`).digest('hex')
  );
}

// The exact text that is hashed for a row (shared by the triggers and the verifier)
const HASH_PAYLOAD_SQL = (p) =>
  [
    'occurred_at', 'table_name', 'operation', 'row_key', 'actor_user_id', 'session_user_id',
    'ip_address', 'request_method', 'request_path', 'request_id', 'before_json', 'after_json'
  ]
    .map((c) => `coalesce(${p(c)}, '')`)
    .join(" || '␟' || ");

function columnExpr(prefix, col) {
  if (SECRET_COLUMNS.has(col)) return `CASE WHEN ${prefix}.${qid(col)} IS NULL THEN NULL ELSE '[redacted]' END`;
  if (BULKY_COLUMNS.has(col)) {
    return `CASE WHEN ${prefix}.${qid(col)} IS NULL THEN NULL ELSE '[' || length(${prefix}.${qid(col)}) || ' chars, sha:' || substr(erp_audit_hash('', ${prefix}.${qid(col)}), 1, 16) || ']' END`;
  }
  return `${prefix}.${qid(col)}`;
}

function rowJson(prefix, cols) {
  // json_object is limited to 127 arguments in some builds: chunk and merge with json_patch
  const parts = [];
  for (let i = 0; i < cols.length; i += 50) {
    const chunk = cols.slice(i, i + 50);
    parts.push(`json_object(${chunk.map((c) => `'${c.replace(/'/g, "''")}', ${columnExpr(prefix, c)}`).join(', ')})`);
  }
  return parts.reduce((acc, p) => (acc ? `json_patch(${acc}, ${p})` : p), '');
}

export function installAuditTrail(db, { tables = AUDITED_TABLES } = {}) {
  registerAuditFunctions(db);
  db.exec(`
    CREATE TABLE IF NOT EXISTS audit_trail (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      occurred_at TEXT NOT NULL,
      table_name TEXT NOT NULL,
      operation TEXT NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
      row_key TEXT,
      actor_user_id TEXT,
      actor_name TEXT,
      actor_role TEXT,
      session_user_id TEXT,
      impersonating INTEGER DEFAULT 0,
      ip_address TEXT,
      user_agent TEXT,
      request_method TEXT,
      request_path TEXT,
      request_id TEXT,
      before_json TEXT,
      after_json TEXT,
      prev_hash TEXT NOT NULL,
      row_hash TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_trail_table_key ON audit_trail(table_name, row_key);
    CREATE INDEX IF NOT EXISTS idx_audit_trail_actor ON audit_trail(actor_user_id, occurred_at);
    CREATE INDEX IF NOT EXISTS idx_audit_trail_time ON audit_trail(occurred_at);

    CREATE TRIGGER IF NOT EXISTS audit_trail_no_update BEFORE UPDATE ON audit_trail
    BEGIN SELECT RAISE(ABORT, 'audit_trail is append-only: records cannot be modified'); END;
    CREATE TRIGGER IF NOT EXISTS audit_trail_no_delete BEFORE DELETE ON audit_trail
    BEGIN SELECT RAISE(ABORT, 'audit_trail is append-only: records cannot be deleted'); END;

    CREATE TABLE IF NOT EXISTS audit_context (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      actor_user_id TEXT, actor_name TEXT, actor_role TEXT, session_user_id TEXT,
      impersonating INTEGER DEFAULT 0, ip_address TEXT, user_agent TEXT,
      request_method TEXT, request_path TEXT, request_id TEXT
    );
    INSERT OR IGNORE INTO audit_context (id) VALUES (1);
  `);
  setAuditContext(db, null);

  const existing = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
  let installed = 0;
  for (const table of tables) {
    if (!existing.has(table)) continue;
    const info = db.prepare(`PRAGMA table_info(${qid(table)})`).all();
    const cols = info.map((c) => c.name);
    const pkCols = info.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
    const keyExpr = (p) => (pkCols.length ? pkCols.map((c) => `${p}.${qid(c)}`).join(" || ':' || ") : `${p}.rowid`);
    const changedWhen = cols.map((c) => `OLD.${qid(c)} IS NOT NEW.${qid(c)}`).join(' OR ');

    const insertSql = (op, keyPrefix, beforeExpr, afterExpr) => `
      INSERT INTO audit_trail (
        occurred_at, table_name, operation, row_key, actor_user_id, actor_name, actor_role, session_user_id,
        impersonating, ip_address, user_agent, request_method, request_path, request_id, before_json, after_json,
        prev_hash, row_hash
      )
      SELECT v.*, p.prev, erp_audit_hash(p.prev, ${HASH_PAYLOAD_SQL((c) => `v.${c}`)})
      FROM (
        SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now') AS occurred_at, '${table}' AS table_name, '${op}' AS operation,
               CAST(${keyExpr(keyPrefix)} AS TEXT) AS row_key,
               ctx.actor_user_id, ctx.actor_name, ctx.actor_role, ctx.session_user_id, ctx.impersonating,
               ctx.ip_address, ctx.user_agent, ctx.request_method, ctx.request_path, ctx.request_id,
               ${beforeExpr} AS before_json, ${afterExpr} AS after_json
        FROM audit_context ctx WHERE ctx.id = 1
      ) v,
      (SELECT coalesce((SELECT row_hash FROM audit_trail ORDER BY seq DESC LIMIT 1), 'GENESIS') AS prev) p;`;

    const tq = qid(table);
    db.exec(`
      DROP TRIGGER IF EXISTS ${qid(`audit_${table}_ins`)};
      DROP TRIGGER IF EXISTS ${qid(`audit_${table}_upd`)};
      DROP TRIGGER IF EXISTS ${qid(`audit_${table}_del`)};
      CREATE TRIGGER ${qid(`audit_${table}_ins`)} AFTER INSERT ON ${tq}
      BEGIN ${insertSql('INSERT', 'NEW', 'NULL', rowJson('NEW', cols))} END;
      CREATE TRIGGER ${qid(`audit_${table}_upd`)} AFTER UPDATE ON ${tq} WHEN ${changedWhen}
      BEGIN ${insertSql('UPDATE', 'NEW', rowJson('OLD', cols), rowJson('NEW', cols))} END;
      CREATE TRIGGER ${qid(`audit_${table}_del`)} AFTER DELETE ON ${tq}
      BEGIN ${insertSql('DELETE', 'OLD', rowJson('OLD', cols), 'NULL')} END;
    `);
    installed += 1;
  }
  return { installed };
}

/** Sets who/where for audit rows written by the current transaction (null = system process). */
export function setAuditContext(db, ctx) {
  const c = { ...SYSTEM_CONTEXT, ...(ctx || {}) };
  db.prepare(`
    UPDATE audit_context SET actor_user_id = ?, actor_name = ?, actor_role = ?, session_user_id = ?, impersonating = ?,
      ip_address = ?, user_agent = ?, request_method = ?, request_path = ?, request_id = ? WHERE id = 1
  `).run(
    String(c.actor_user_id || ''),
    String(c.actor_name || ''),
    String(c.actor_role || ''),
    String(c.session_user_id || ''),
    c.impersonating ? 1 : 0,
    String(c.ip_address || '').slice(0, 64),
    String(c.user_agent || '').slice(0, 200),
    String(c.request_method || ''),
    String(c.request_path || '').slice(0, 300),
    String(c.request_id || '')
  );
}

/** Recomputes the hash chain. Returns { ok, checked, brokenAt? }. */
export function verifyAuditChain(db) {
  const rows = db
    .prepare(`SELECT seq, prev_hash, row_hash, ${HASH_PAYLOAD_SQL((c) => c)} AS payload FROM audit_trail ORDER BY seq ASC`)
    .all();
  let prev = 'GENESIS';
  for (const r of rows) {
    const expected = crypto.createHash('sha256').update(`${prev}␞${r.payload ?? ''}`).digest('hex');
    if (r.prev_hash !== prev || r.row_hash !== expected) {
      return { ok: false, checked: rows.length, brokenAt: r.seq };
    }
    prev = r.row_hash;
  }
  return { ok: true, checked: rows.length, head: prev };
}
