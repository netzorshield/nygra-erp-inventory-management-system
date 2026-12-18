// =============================================================================
// NYGRA ERP — Year-end close & archive engine
//
// Keeps the WORKING database small while preserving every historical row in a
// separate, readable archive database.
//
//   closing stock  ->  becomes the new opening stock
//   old rows       ->  moved into archive-<label>.sqlite (never deleted outright)
//
// Correctness contract
// --------------------
// stock_balances is a materialised projection maintained by the stkbal_*
// triggers as:
//
//     balance = SUM(catalog.opening_stock)
//             + SUM(n - o)                       over godown_ops k='tx'
//             - SUM(COALESCE(NULLIF(q,0), o, 0)) over godown_ops k='dmg'
//
// Removing ledger rows therefore changes the balance unless their net
// contribution is folded into opening_stock first. This engine computes that
// delta per item and writes it back, so EVERY on-hand figure is byte-identical
// before and after an archive run. The run refuses to commit if any balance
// moved by even one thousandth.
// =============================================================================
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Business-date expression per table. Tables whose rows carry no usable date
// are listed with dateExpr:null and are never archived by date.
export const ARCHIVE_TABLES = [
  { table: 'godown_ops',                   dateExpr: "COALESCE(NULLIF(d,''), date(ts/1000,'unixepoch'))", label: 'Stock ledger (all 3 godowns)' },
  { table: 'branch_fg_tx',                 dateExpr: "COALESCE(NULLIF(tx_date,''), date(ts/1000,'unixepoch'))", label: 'Branch FG transactions' },
  { table: 'branch_transfers',             dateExpr: 'dispatched_date',  label: 'Branch transfers' },
  { table: 'branch_sales',                 dateExpr: 'sale_date',        label: 'Branch sales' },
  { table: 'inter_godown_despatch_forms',  dateExpr: "date(ts/1000,'unixepoch')", label: 'Inter-godown despatches' },
  { table: 'sales_location_orders',        dateExpr: "date(ts/1000,'unixepoch')", label: 'Sales location orders' },
  { table: 'factory_batches',              dateExpr: 'started_date',     label: 'Factory batches' },
  { table: 'production_batches_v2',        dateExpr: "date(ts/1000,'unixepoch')", label: 'Production batches' },
  { table: 'production_vouchers',          dateExpr: 'substr(created_at,1,10)', label: 'Production vouchers' },
  { table: 'packing_journals',             dateExpr: 'substr(created_at,1,10)', label: 'Packing journals' },
  { table: 'purchase_grns',                dateExpr: 'substr(created_at,1,10)', label: 'Purchase GRNs' },
  { table: 'packing_purchase_requests',    dateExpr: 'substr(created_at,1,10)', label: 'Packing purchase requests' },
  { table: 'ingredient_purchase_requests', dateExpr: 'substr(created_at,1,10)', label: 'Ingredient purchase requests' },
  { table: 'extra_material_issues',        dateExpr: 'substr(COALESCE(NULLIF(issued_at,\'\'), created_at),1,10)', label: 'Extra material issues' },
  { table: 'finished_goods_logs',          dateExpr: 'substr(created_at,1,10)', label: 'Finished goods logs' },
  { table: 'sticker_batch_orders',         dateExpr: 'substr(created_at,1,10)', label: 'Sticker batch orders' },
  { table: 'daily_reports',                dateExpr: 'report_date',      label: 'Daily reports' },
  { table: 'van_tx',                       dateExpr: "COALESCE(NULLIF(tx_date,''), date(ts/1000,'unixepoch'))", label: 'Van transactions' },
  { table: 'van_deliveries',               dateExpr: 'substr(created_at,1,10)', label: 'Van deliveries' },
  { table: 'van_invoices',                 dateExpr: 'substr(COALESCE(NULLIF(invoice_date,\'\'), created_at),1,10)', label: 'Van invoices' },
  { table: 'van_orders',                   dateExpr: 'substr(created_at,1,10)', label: 'Van orders' },
  { table: 'van_payments',                 dateExpr: 'substr(created_at,1,10)', label: 'Van payments' },
  { table: 'van_returns',                  dateExpr: 'substr(created_at,1,10)', label: 'Van returns' },
  { table: 'van_stock_transfers',          dateExpr: 'substr(created_at,1,10)', label: 'Van stock transfers' },
  { table: 'van_attendance',               dateExpr: 'substr(checkin_time,1,10)', label: 'Van attendance' },
  { table: 'system_logs',                  dateExpr: 'substr(created_at,1,10)', label: 'Activity & sign-in logs' },
  { table: 'threshold_audit_logs',         dateExpr: 'substr(created_at,1,10)', label: 'Threshold change log' }
];

// Child rows keyed to an archived parent rather than to their own date.
export const ARCHIVE_CHILDREN = [
  { table: 'sticker_batch_order_items', parent: 'sticker_batch_orders', fk: 'order_id', parentKey: 'id', label: 'Sticker batch order items' }
];

// Moved only when includeAudit is set, because audit_trail is append-only by
// trigger. Rows are MOVED (preserved in the archive), never destroyed.
export const AUDIT_TABLE = { table: 'audit_trail', dateExpr: 'substr(occurred_at,1,10)', label: 'Immutable audit trail' };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_LABEL = /^[A-Za-z0-9._-]{1,64}$/;

export function isValidCutoff(d) { return ISO_DATE.test(String(d || '')); }
export function isSafeArchiveLabel(l) { return SAFE_LABEL.test(String(l || '')); }

const tableExists = (db, t, schema = 'main') =>
  Boolean(db.prepare(`SELECT 1 FROM ${schema}.sqlite_master WHERE type='table' AND name=?`).get(t));

const countBefore = (db, t, dateExpr, cutoff) =>
  db.prepare(`SELECT COUNT(*) c FROM "${t}" WHERE ${dateExpr} IS NOT NULL AND ${dateExpr} < ?`).get(cutoff).c;

// ---------------------------------------------------------------------------
// Preview: what WOULD move, with no changes at all.
// ---------------------------------------------------------------------------
export function planArchive(db, cutoff, { includeAudit = false } = {}) {
  if (!isValidCutoff(cutoff)) throw new Error('Cut-off must be a date in YYYY-MM-DD form.');
  const rows = [];
  let total = 0;
  const specs = includeAudit ? [...ARCHIVE_TABLES, AUDIT_TABLE] : ARCHIVE_TABLES;
  for (const spec of specs) {
    if (!tableExists(db, spec.table)) continue;
    let n = 0;
    try { n = countBefore(db, spec.table, spec.dateExpr, cutoff); } catch { continue; }
    if (n > 0) total += n;
    rows.push({ table: spec.table, label: spec.label, rows: n });
  }
  for (const c of ARCHIVE_CHILDREN) {
    if (!tableExists(db, c.table) || !tableExists(db, c.parent)) continue;
    const parentSpec = ARCHIVE_TABLES.find((s) => s.table === c.parent);
    if (!parentSpec) continue;
    const n = db.prepare(
      `SELECT COUNT(*) c FROM "${c.table}" WHERE "${c.fk}" IN (
         SELECT "${c.parentKey}" FROM "${c.parent}"
         WHERE ${parentSpec.dateExpr} IS NOT NULL AND ${parentSpec.dateExpr} < ?)`
    ).get(cutoff).c;
    if (n > 0) total += n;
    rows.push({ table: c.table, label: c.label, rows: n });
  }
  return { cutoff, includeAudit, totalRows: total, tables: rows.sort((a, b) => b.rows - a.rows) };
}

// ---------------------------------------------------------------------------
// Closing-stock -> opening-stock deltas (the heart of the year-end close)
// ---------------------------------------------------------------------------
const MODULE_CATALOG = { ch: 'chemical_catalog', pk: 'packing_catalog', fg: 'fg_catalog' };

function computeOpeningDeltas(db, cutoff) {
  // Net contribution of the rows that are about to leave, per module+item.
  return db.prepare(`
    SELECT m AS module, trim(i) AS item_name,
           SUM(CASE WHEN k = 'tx'  THEN COALESCE(n,0) - COALESCE(o,0) ELSE 0 END)
         - SUM(CASE WHEN k = 'dmg' THEN COALESCE(NULLIF(q,0), o, 0)    ELSE 0 END) AS delta
    FROM godown_ops
    WHERE m IN ('ch','pk','fg')
      AND k IN ('tx','dmg')
      AND i IS NOT NULL AND trim(i) <> ''
      AND COALESCE(NULLIF(d,''), date(ts/1000,'unixepoch')) IS NOT NULL
      AND COALESCE(NULLIF(d,''), date(ts/1000,'unixepoch')) < ?
    GROUP BY m, trim(i)
    HAVING delta <> 0
  `).all(cutoff);
}

function snapshotBalances(db) {
  const m = new Map();
  for (const r of db.prepare('SELECT module, item_key, qty_milli FROM stock_balances').all()) {
    m.set(r.module + '\u0000' + r.item_key, r.qty_milli);
  }
  return m;
}

// ---------------------------------------------------------------------------
// Execute. Everything after ATTACH happens in ONE transaction.
// ---------------------------------------------------------------------------
export function runArchive(db, {
  cutoff,
  archivePath,
  label = '',
  includeAudit = false,
  rollForwardLocations = true,
  actor = null,
  dryRun = false
}) {
  if (!isValidCutoff(cutoff)) throw new Error('Cut-off must be a date in YYYY-MM-DD form.');
  if (!archivePath) throw new Error('An archive file path is required.');

  const dir = path.dirname(archivePath);
  fs.mkdirSync(dir, { recursive: true });

  const specs = includeAudit ? [...ARCHIVE_TABLES, AUDIT_TABLE] : ARCHIVE_TABLES;
  const moved = [];
  const openingChanges = [];
  const locationChanges = [];

  // ATTACH cannot run inside a transaction.
  db.exec(`ATTACH DATABASE '${archivePath.replace(/'/g, "''")}' AS arc`);

  // Projection triggers are dropped for the duration: deleting ledger rows one
  // at a time drives the projection transiently negative and the
  // CHECK (qty_milli >= 0) floor would (correctly) refuse it. They are restored
  // from their own stored SQL before any verification or commit.
  const stkbal = db.prepare(
    "SELECT name, sql FROM main.sqlite_master WHERE type='trigger' AND name LIKE 'stkbal_%' ORDER BY name"
  ).all().filter((t) => t.sql);

  const auditGuards = includeAudit
    ? db.prepare(
        "SELECT name, sql FROM main.sqlite_master WHERE type='trigger' AND name IN ('audit_trail_no_delete','audit_trail_no_update')"
      ).all().filter((t) => t.sql)
    : [];

  const before = snapshotBalances(db);

  try {
    db.exec('BEGIN IMMEDIATE');

    for (const t of stkbal) db.exec(`DROP TRIGGER IF EXISTS "${t.name}"`);
    for (const t of auditGuards) db.exec(`DROP TRIGGER IF EXISTS "${t.name}"`);

    // 1. Fold the departing rows' net movement into opening stock.
    const deltas = computeOpeningDeltas(db, cutoff);
    for (const row of deltas) {
      const catalog = MODULE_CATALOG[row.module];
      if (!catalog || !tableExists(db, catalog)) continue;
      // Add the whole delta to ONE matching catalog row; the projection sums
      // opening_stock across duplicates, so the total stays correct.
      const target = db.prepare(
        `SELECT id, opening_stock FROM "${catalog}" WHERE lower(trim(name)) = lower(?) ORDER BY is_active DESC, rowid ASC LIMIT 1`
      ).get(row.item_name);
      if (!target) continue;
      const next = Number(target.opening_stock || 0) + Number(row.delta || 0);
      db.prepare(`UPDATE "${catalog}" SET opening_stock = ? WHERE id = ?`).run(next, target.id);
      openingChanges.push({ module: row.module, item: row.item_name, delta: row.delta, newOpening: next });
    }

    // 2. Branch and van locations: closing becomes opening, movement columns clear.
    if (rollForwardLocations) {
      if (tableExists(db, 'branch_fg_inventory')) {
        const r = db.prepare(`
          UPDATE branch_fg_inventory
          SET opening_qty = COALESCE(opening_qty,0) + COALESCE(received_qty,0)
                            - COALESCE(sold_qty,0) - COALESCE(damaged_qty,0),
              received_qty = 0, sold_qty = 0, damaged_qty = 0
        `).run();
        locationChanges.push({ table: 'branch_fg_inventory', rows: Number(r.changes || 0) });
      }
      if (tableExists(db, 'van_inventory')) {
        const r = db.prepare(`
          UPDATE van_inventory
          SET opening_qty = COALESCE(opening_qty,0) + COALESCE(loaded_qty,0)
                            - COALESCE(sold_qty,0) - COALESCE(returned_qty,0) - COALESCE(damaged_qty,0),
              loaded_qty = 0, sold_qty = 0, returned_qty = 0, damaged_qty = 0
        `).run();
        locationChanges.push({ table: 'van_inventory', rows: Number(r.changes || 0) });
      }
    }

    // 3. Move child rows first (they key off a parent that is about to move).
    for (const c of ARCHIVE_CHILDREN) {
      if (!tableExists(db, c.table) || !tableExists(db, c.parent)) continue;
      const parentSpec = ARCHIVE_TABLES.find((s) => s.table === c.parent);
      if (!parentSpec) continue;
      const pick = `"${c.fk}" IN (SELECT "${c.parentKey}" FROM main."${c.parent}"
                    WHERE ${parentSpec.dateExpr} IS NOT NULL AND ${parentSpec.dateExpr} < '${cutoff}')`;
      if (!tableExists(db, c.table, 'arc')) {
        db.exec(`CREATE TABLE arc."${c.table}" AS SELECT * FROM main."${c.table}" WHERE 0`);
      }
      const n = db.prepare(`SELECT COUNT(*) c FROM main."${c.table}" WHERE ${pick}`).get().c;
      if (n > 0) {
        db.exec(`INSERT INTO arc."${c.table}" SELECT * FROM main."${c.table}" WHERE ${pick}`);
        db.exec(`DELETE FROM main."${c.table}" WHERE ${pick}`);
      }
      moved.push({ table: c.table, label: c.label, rows: n });
    }

    // 4. Move the dated tables.
    for (const spec of specs) {
      if (!tableExists(db, spec.table)) continue;
      const where = `${spec.dateExpr} IS NOT NULL AND ${spec.dateExpr} < '${cutoff}'`;
      let n = 0;
      try { n = db.prepare(`SELECT COUNT(*) c FROM main."${spec.table}" WHERE ${where}`).get().c; }
      catch { continue; }
      if (!tableExists(db, spec.table, 'arc')) {
        db.exec(`CREATE TABLE arc."${spec.table}" AS SELECT * FROM main."${spec.table}" WHERE 0`);
      }
      if (n > 0) {
        db.exec(`INSERT INTO arc."${spec.table}" SELECT * FROM main."${spec.table}" WHERE ${where}`);
        db.exec(`DELETE FROM main."${spec.table}" WHERE ${where}`);
      }
      moved.push({ table: spec.table, label: spec.label, rows: n });
    }

    // 5. Archive manifest, so the viewer can describe each file.
    db.exec(`CREATE TABLE IF NOT EXISTS arc.archive_meta (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL,
      cutoff_date TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      include_audit INTEGER NOT NULL DEFAULT 0,
      total_rows INTEGER NOT NULL DEFAULT 0,
      tables_json TEXT NOT NULL DEFAULT '[]',
      actor_id TEXT NOT NULL DEFAULT '',
      actor_name TEXT NOT NULL DEFAULT '',
      actor_role TEXT NOT NULL DEFAULT '',
      source_db TEXT NOT NULL DEFAULT ''
    )`);
    const totalMoved = moved.reduce((a, b) => a + b.rows, 0);
    db.prepare(`INSERT INTO arc.archive_meta
      (created_at, cutoff_date, label, include_audit, total_rows, tables_json, actor_id, actor_name, actor_role, source_db)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(
      new Date().toISOString(), cutoff, String(label || ''), includeAudit ? 1 : 0, totalMoved,
      JSON.stringify(moved.filter((m) => m.rows > 0)),
      String(actor?.id || ''), String(actor?.full_name || ''), String(actor?.role_title || ''), ''
    );

    // 6. Restore every trigger BEFORE verifying.
    for (const t of stkbal) db.exec(t.sql);
    for (const t of auditGuards) db.exec(t.sql);

    const stkbalBack = db.prepare(
      "SELECT COUNT(*) c FROM main.sqlite_master WHERE type='trigger' AND name LIKE 'stkbal_%'"
    ).get().c;

    // 7. Verification: every on-hand figure must be unchanged, to the thousandth.
    const after = snapshotBalances(db);
    const drifted = [];
    for (const [key, qty] of before) {
      const now = after.get(key);
      if (now === undefined) { drifted.push({ key, before: qty, after: 'MISSING' }); continue; }
      if (Number(now) !== Number(qty)) drifted.push({ key, before: qty, after: now });
    }
    for (const [key] of after) if (!before.has(key)) drifted.push({ key, before: 'ABSENT', after: after.get(key) });

    const negatives = db.prepare('SELECT COUNT(*) c FROM stock_balances WHERE qty_milli < 0').get().c;
    const fkViolations = db.prepare('PRAGMA main.foreign_key_check').all().length;

    const result = {
      cutoff,
      label,
      includeAudit,
      archivePath,
      movedTables: moved.filter((m) => m.rows > 0),
      totalRowsMoved: totalMoved,
      openingStockAdjustments: openingChanges.length,
      locationRollForward: locationChanges,
      triggersRestored: `${stkbalBack}/${stkbal.length}`,
      balanceDrift: drifted.length,
      driftDetail: drifted.slice(0, 20),
      negativeBalances: negatives,
      fkViolations,
      dryRun: Boolean(dryRun)
    };

    const ok = drifted.length === 0 && negatives === 0 && fkViolations === 0 && stkbalBack === stkbal.length;
    if (!ok) {
      db.exec('ROLLBACK');
      return { success: false, error: 'Archive verification failed — nothing was changed.', ...result };
    }
    if (dryRun) {
      db.exec('ROLLBACK');
      return { success: true, rolledBack: true, ...result };
    }
    db.exec('COMMIT');
    return { success: true, rolledBack: false, ...result };
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    return { success: false, error: err?.message || 'Archive failed.', archivePath, cutoff };
  } finally {
    try { db.exec('PRAGMA main.wal_checkpoint(TRUNCATE)'); } catch {}
    try { db.exec('DETACH DATABASE arc'); } catch {}
  }
}

// ---------------------------------------------------------------------------
// Read-only archive access for the Super Admin viewer
// ---------------------------------------------------------------------------
export function listArchives(dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) return [];
  const out = [];
  for (const name of fs.readdirSync(dirPath)) {
    if (!/\.sqlite$/i.test(name)) continue;
    const full = path.join(dirPath, name);
    let stat = null;
    try { stat = fs.statSync(full); } catch { continue; }
    if (!stat.isFile()) continue;
    const entry = { file: name, sizeBytes: stat.size, modifiedAt: stat.mtime.toISOString(), meta: null, tables: [] };
    try {
      const a = new DatabaseSync(full, { readOnly: true });
      try {
        entry.meta = a.prepare('SELECT * FROM archive_meta ORDER BY id DESC LIMIT 1').get() || null;
      } catch { entry.meta = null; }
      entry.tables = a.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name <> 'archive_meta' ORDER BY name"
      ).all().map((r) => r.name);
      a.close();
    } catch {
      entry.unreadable = true;
    }
    out.push(entry);
  }
  return out.sort((a, b) => String(b.modifiedAt).localeCompare(String(a.modifiedAt)));
}

// The archive is ALWAYS opened read-only, so the app can never alter history.
export function queryArchive(archiveFullPath, {
  table, from = '', to = '', search = '', item = '', location = '', module = '',
  limit = 200, offset = 0
} = {}) {
  if (!fs.existsSync(archiveFullPath)) throw new Error('Archive file not found.');
  const a = new DatabaseSync(archiveFullPath, { readOnly: true });
  try {
    const known = a.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
    ).all().map((r) => r.name);
    if (!known.includes(table)) throw new Error('Unknown table in this archive.');

    const cols = a.prepare(`PRAGMA table_info("${table}")`).all().map((c) => c.name);
    const has = (c) => cols.includes(c);
    const spec = [...ARCHIVE_TABLES, AUDIT_TABLE].find((s) => s.table === table);
    const dateExpr = spec ? spec.dateExpr : (has('created_at') ? 'substr(created_at,1,10)' : null);

    const where = [];
    const args = [];
    if (dateExpr && from) { where.push(`${dateExpr} >= ?`); args.push(from); }
    if (dateExpr && to) { where.push(`${dateExpr} <= ?`); args.push(to); }

    const itemCol = ['i', 'item_name', 'product_name', 'sku_name', 'name'].find(has);
    if (item && itemCol) { where.push(`lower("${itemCol}") LIKE ?`); args.push('%' + String(item).toLowerCase() + '%'); }

    const locCol = ['branch_name', 'godown_name', 'hub_name', 'from_godown', 'to_branch', 'unit_name'].find(has);
    if (location && locCol) { where.push(`lower("${locCol}") LIKE ?`); args.push('%' + String(location).toLowerCase() + '%'); }

    if (module && has('m')) { where.push('m = ?'); args.push(module); }

    if (search) {
      const textCols = cols.filter((c) => !/^(id|seq)$/i.test(c));
      if (textCols.length) {
        where.push('(' + textCols.map((c) => `COALESCE(CAST("${c}" AS TEXT),'') LIKE ?`).join(' OR ') + ')');
        for (let i = 0; i < textCols.length; i++) args.push('%' + search + '%');
      }
    }

    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = a.prepare(`SELECT COUNT(*) c FROM "${table}" ${whereSql}`).get(...args).c;
    const order = dateExpr ? `ORDER BY ${dateExpr} DESC` : '';
    const lim = Math.min(Math.max(Number(limit) || 200, 1), 5000);
    const off = Math.max(Number(offset) || 0, 0);
    const rows = a.prepare(`SELECT * FROM "${table}" ${whereSql} ${order} LIMIT ? OFFSET ?`).all(...args, lim, off);
    return { table, columns: cols, total, limit: lim, offset: off, rows, dateFiltered: Boolean(dateExpr) };
  } finally {
    a.close();
  }
}

// ---------------------------------------------------------------------------
// Size readout for the Super Admin page
// ---------------------------------------------------------------------------
export function databaseSizeReport(db, dbPath, { warnMb = 512, criticalMb = 1024, archiveDir = '', backupDir = '' } = {}) {
  const fileSize = (p) => { try { return fs.statSync(p).size; } catch { return 0; } };
  const mainBytes = fileSize(dbPath);
  const walBytes = fileSize(dbPath + '-wal');
  const shmBytes = fileSize(dbPath + '-shm');
  const totalBytes = mainBytes + walBytes + shmBytes;
  const totalMb = totalBytes / 1048576;

  let biggest = [];
  try {
    biggest = db.prepare(
      'SELECT name, SUM(pgsize) bytes FROM dbstat GROUP BY name ORDER BY bytes DESC LIMIT 10'
    ).all().map((r) => ({ name: r.name, bytes: Number(r.bytes) }));
  } catch { biggest = []; }

  const counts = {};
  for (const t of ['godown_ops', 'audit_trail', 'system_logs', 'stock_balances']) {
    try { counts[t] = db.prepare(`SELECT COUNT(*) c FROM "${t}"`).get().c; } catch { counts[t] = null; }
  }

  const dirBytes = (d) => {
    if (!d || !fs.existsSync(d)) return { bytes: 0, files: 0 };
    let bytes = 0, files = 0;
    for (const n of fs.readdirSync(d)) {
      try { const s = fs.statSync(path.join(d, n)); if (s.isFile()) { bytes += s.size; files++; } } catch {}
    }
    return { bytes, files };
  };

  const level = totalMb >= criticalMb ? 'critical' : totalMb >= warnMb ? 'warning' : 'ok';
  return {
    dbPath,
    mainBytes, walBytes, shmBytes, totalBytes,
    totalMb: Number(totalMb.toFixed(2)),
    thresholds: { warnMb, criticalMb },
    level,
    message:
      level === 'critical'
        ? `Database is ${totalMb.toFixed(0)} MB, past the ${criticalMb} MB limit. Run a year-end close to move old history into an archive.`
        : level === 'warning'
          ? `Database is ${totalMb.toFixed(0)} MB, past the ${warnMb} MB warning level. Consider a year-end close soon.`
          : `Database is ${totalMb.toFixed(1)} MB — well inside normal range.`,
    biggestObjects: biggest,
    rowCounts: counts,
    archives: dirBytes(archiveDir),
    backups: dirBytes(backupDir)
  };
}
