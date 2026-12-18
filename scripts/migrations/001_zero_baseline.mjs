#!/usr/bin/env node
// =============================================================================
// NYGRA ERP — Migration 001: Zero Stock Baseline
//
// Brings Chemical Inventory, Packing Inventory and Main Godown FG to a true zero baseline
// so real opening balances can be entered as proper, audited inward entries.
//
// WHAT IT TOUCHES
//   * <catalog>.opening_stock -> 0   (chemical_catalog, packing_catalog, fg_catalog)
//   * sticker_variants.opening_stock -> 0, inventory_items.quantity -> 0 (legacy table)
//   * godown_ops rows with k IN ('tx','dmg')  -> archived, then removed
//   * stock_balances                          -> rebuilt (all zero)
//
// WHAT IT PRESERVES
//   Items, brands, units, godowns, vendors, suppliers, users, formulas, BOM kits, purchase
//   orders (k='po'/'post' are procurement documents, not stock), and the whole audit trail.
//
// SAFETY
//   * Dry run by default. Nothing is written without --confirm-reset.
//   * Takes a VACUUM INTO backup before writing, unless --backup points at an existing file.
//   * One transaction: either the entire reset lands or none of it does.
//   * Idempotent: recorded in erp_migrations and refuses to run twice without --force.
//   * Refuses a UNC / network path unless --yes-remote is given.
//   * Prints affected row counts before and after.
//
// MODES
//   --mode=zero             (default) archive the ledger and reset everything to 0.
//   --mode=import-baseline  do NOT reset. Instead replay the hardcoded workbook opening
//                           quantities in src/data/*.js into godown_ops as real, dated,
//                           audited "OPENING BALANCE" inward entries. Use this when a site
//                           wants to keep today's figures while still making the database
//                           the single source of truth.
//   --fix-negative          post correcting inward entries for items whose ledger issues
//                           more than their recorded opening ever held (legacy shortfalls).
//
// ROLLBACK
//   --down restores opening_stock and the ledger from the archive tables written by --up.
//
// USAGE
//   node scripts/migrations/001_zero_baseline.mjs --db=./nygra_erp.sqlite
//   node scripts/migrations/001_zero_baseline.mjs --db=./nygra_erp.sqlite --confirm-reset
//   node scripts/migrations/001_zero_baseline.mjs --db=./nygra_erp.sqlite --down --confirm-reset
// =============================================================================

import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { registerAuditFunctions, setAuditContext } from '../../server/auditTrail.js';
import {
  installStockLedger,
  dropStockLedgerTriggers,
  rebuildStockBalances,
  verifyStockBalances
} from '../../server/stockLedger.js';

const args = new Map(
  process.argv.slice(2).map((a) => {
    const [k, ...rest] = a.replace(/^--/, '').split('=');
    return [k, rest.length ? rest.join('=') : true];
  })
);
const DB_PATH = String(args.get('db') || './nygra_erp.sqlite');
const CONFIRM = args.has('confirm-reset');
const MODE = String(args.get('mode') || 'zero');
const IS_DOWN = args.has('down');
const FORCE = args.has('force');
const FIX_NEGATIVE = args.has('fix-negative');
const STAMP = new Date().toISOString().slice(0, 10).replace(/-/g, '');

const CATALOGS = [
  { table: 'chemical_catalog', nameCol: 'name', module: 'ch', label: 'Chemicals' },
  { table: 'packing_catalog', nameCol: 'name', module: 'pk', label: 'Packing Materials' },
  { table: 'fg_catalog', nameCol: 'name', module: 'fg', label: 'Main Godown FG' }
];

const log = (...m) => console.log(...m);
const money = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

function fail(msg) {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Pre-flight
// ---------------------------------------------------------------------------
const resolved = path.resolve(DB_PATH);
if (!fs.existsSync(resolved)) fail(`Database not found: ${resolved}`);
if ((resolved.startsWith('\\\\') || /^[a-z]:[\\/]{2}/i.test(resolved)) && !args.has('yes-remote')) {
  fail(`${resolved} looks like a network path. Re-run with --yes-remote only if you intend to reset a non-local database.`);
}

const db = new DatabaseSync(resolved);
db.exec('PRAGMA foreign_keys = ON');
// godown_ops and the catalogs carry immutable-audit triggers that call this function; without
// it registered, every write below would fail with "no such function: erp_audit_hash".
registerAuditFunctions(db);
installStockLedger(db);

db.exec(`CREATE TABLE IF NOT EXISTS erp_migrations (
  id TEXT PRIMARY KEY, applied_at TEXT NOT NULL, mode TEXT, notes TEXT
)`);

// stock_balances is a derived cache of data that already exists; materialise it so the BEFORE
// report shows real balances. This is the only write a dry run performs, and it changes no
// business data — the server does exactly the same on start-up.
let materialisedCache = false;
if (db.prepare('SELECT COUNT(*) c FROM stock_balances').get().c === 0) {
  rebuildStockBalances(db);
  materialisedCache = true;
}

const MIGRATION_ID = '001_zero_baseline';
const already = db.prepare('SELECT * FROM erp_migrations WHERE id = ?').get(MIGRATION_ID);

const tableExists = (t) =>
  Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?").get(t));

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------
function snapshot() {
  const rows = [];
  for (const c of CATALOGS) {
    const cat = db.prepare(`SELECT COUNT(*) items, COALESCE(SUM(opening_stock),0) opening FROM ${c.table}`).get();
    const led = db
      .prepare(
        `SELECT COUNT(*) rows, COALESCE(SUM(n),0) inward, COALESCE(SUM(o),0) outward
         FROM godown_ops WHERE k IN ('tx','dmg') AND m = ?`
      )
      .get(c.module);
    const bal = db
      .prepare('SELECT COUNT(*) items, COALESCE(SUM(qty_milli),0)/1000.0 stock FROM stock_balances WHERE module = ?')
      .get(c.module);
    rows.push({ label: c.label, ...cat, ...led, balItems: bal.items, stock: bal.stock });
  }
  return rows;
}

function printSnapshot(title) {
  log(`\n${title}`);
  log('  module              items   opening_stock   ledger rows     inward      outward   balance total');
  for (const r of snapshot()) {
    log(
      `  ${r.label.padEnd(18)} ${String(r.items).padStart(5)} ${money(r.opening).padStart(15)} ` +
        `${String(r.rows).padStart(13)} ${money(r.inward).padStart(10)} ${money(r.outward).padStart(12)} ${money(r.stock).padStart(14)}`
    );
  }
  const po = db.prepare("SELECT COUNT(*) c FROM godown_ops WHERE k NOT IN ('tx','dmg')").get().c;
  log(`  (preserved: ${po} purchase-order / status rows, all master data, full audit trail)`);
}

// ---------------------------------------------------------------------------
// Archive helpers
// ---------------------------------------------------------------------------
function archiveLedger() {
  const target = `godown_ops_archive_${STAMP}`;
  if (!tableExists(target)) {
    db.exec(`CREATE TABLE ${target} AS SELECT * FROM godown_ops WHERE k IN ('tx','dmg')`);
  } else {
    db.exec(`INSERT INTO ${target} SELECT * FROM godown_ops WHERE k IN ('tx','dmg')`);
  }
  return { table: target, rows: db.prepare(`SELECT COUNT(*) c FROM ${target}`).get().c };
}

function archiveOpening() {
  const target = `catalog_opening_archive_${STAMP}`;
  db.exec(`CREATE TABLE IF NOT EXISTS ${target} (
    source_table TEXT NOT NULL, item_name TEXT NOT NULL, opening_stock REAL NOT NULL,
    archived_at TEXT NOT NULL, PRIMARY KEY (source_table, item_name)
  )`);
  const ins = db.prepare(
    `INSERT INTO ${target} (source_table, item_name, opening_stock, archived_at)
     VALUES (?, ?, ?, ?) ON CONFLICT(source_table, item_name) DO UPDATE SET opening_stock = excluded.opening_stock`
  );
  const now = new Date().toISOString();
  let n = 0;
  for (const c of [...CATALOGS, { table: 'sticker_variants', nameCol: 'sku_name' }]) {
    if (!tableExists(c.table)) continue;
    for (const r of db.prepare(`SELECT ${c.nameCol} AS nm, opening_stock FROM ${c.table}`).all()) {
      ins.run(c.table, String(r.nm), Number(r.opening_stock || 0), now);
      n += 1;
    }
  }
  return { table: target, rows: n };
}

function exportCsv() {
  const dir = path.join(path.dirname(resolved), 'erp_stock_archive');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `godown_ops_${STAMP}.csv`);
  const rows = db.prepare("SELECT * FROM godown_ops WHERE k IN ('tx','dmg') ORDER BY ts").all();
  if (rows.length) {
    const cols = Object.keys(rows[0]);
    const esc = (v) => {
      const s = v === null || v === undefined ? '' : String(v);
      // Neutralise spreadsheet formula injection, matching the ERP's own CSV export policy
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    fs.writeFileSync(file, [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n'), 'utf8');
  }
  return { file, rows: rows.length };
}

function backup() {
  const given = args.get('backup');
  if (typeof given === 'string' && fs.existsSync(given)) return { file: path.resolve(given), reused: true };
  const dir = path.join(path.dirname(resolved), 'erp_backups');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${path.basename(resolved, path.extname(resolved))}_pre_${MIGRATION_ID}_${Date.now()}.sqlite`);
  // Must be a single-quoted SQL string literal: double quotes would be read as an identifier
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  return { file, reused: false };
}

// ---------------------------------------------------------------------------
// Operations
// ---------------------------------------------------------------------------
function postOpeningEntries(rows, reference) {
  const ins = db.prepare(
    `INSERT INTO godown_ops (id, k, m, d, i, o, n, p, r, notes, by_role, by_user, ts)
     VALUES (?, 'tx', ?, ?, ?, 0, ?, 'Opening Balance Migration', ?, ?, 'System Migration', ?, ?)`
  );
  const today = new Date().toISOString().slice(0, 10);
  let posted = 0;
  rows.forEach((r, idx) => {
    if (!(Number(r.qty) > 0)) return;
    ins.run(
      `OPEN-${r.module.toUpperCase()}-${STAMP}-${String(idx + 1).padStart(4, '0')}`,
      r.module,
      today,
      r.item,
      Number(r.qty),
      reference,
      r.note || 'Opening balance posted by migration 001',
      MIGRATION_ID,
      Date.now()
    );
    posted += 1;
  });
  return posted;
}

function runUp() {
  const results = {};

  if (MODE === 'import-baseline') {
    // Make today's figures real: replay catalog opening_stock as dated ledger entries, then
    // zero the opening columns so the ledger alone carries the balance.
    const rows = [];
    for (const c of CATALOGS) {
      for (const r of db.prepare(`SELECT name, opening_stock FROM ${c.table} WHERE opening_stock > 0`).all()) {
        rows.push({ module: c.module, item: r.name, qty: Number(r.opening_stock) });
      }
    }
    results.archivedOpening = archiveOpening();
    results.postedOpeningEntries = postOpeningEntries(rows, 'OPENING BALANCE');
    for (const c of CATALOGS) db.exec(`UPDATE ${c.table} SET opening_stock = 0 WHERE opening_stock <> 0`);
    results.mode = 'import-baseline';
  } else {
    results.csv = exportCsv();
    results.archivedLedger = archiveLedger();
    results.archivedOpening = archiveOpening();

    // ORDER MATTERS. The zero floor is live while this runs, so the balance of every item has
    // to stay >= 0 at each statement. Clearing the issue/damage ledger first only ever RAISES
    // balances (back up to opening); zeroing opening_stock first would drive every item that
    // has issues recorded against it straight through zero and abort the whole migration.
    results.ledgerRowsRemoved = db.prepare("DELETE FROM godown_ops WHERE k IN ('tx','dmg')").run().changes;

    for (const c of CATALOGS) {
      const r = db.prepare(`UPDATE ${c.table} SET opening_stock = 0, updated_at = ? WHERE opening_stock <> 0`).run(
        new Date().toISOString()
      );
      results[`${c.table}_zeroed`] = r.changes;
    }
    if (tableExists('sticker_variants')) {
      results.sticker_variants_zeroed = db
        .prepare('UPDATE sticker_variants SET opening_stock = 0 WHERE opening_stock <> 0')
        .run().changes;
    }
    if (tableExists('inventory_items')) {
      results.inventory_items_zeroed = db
        .prepare('UPDATE inventory_items SET quantity = 0 WHERE quantity <> 0')
        .run().changes;
    }
    results.mode = 'zero';
  }

  rebuildStockBalances(db);

  if (FIX_NEGATIVE) {
    const chk = verifyStockBalances(db);
    results.correctedShortfalls = postOpeningEntries(
      chk.shortfalls.map((s) => ({
        module: s.module,
        item: s.item,
        qty: s.shortfall,
        note: `Correcting entry: ledger issued ${s.shortfall} more than the recorded opening balance held`
      })),
      'OPENING CORRECTION'
    );
    rebuildStockBalances(db);
  }

  db.prepare('INSERT OR REPLACE INTO erp_migrations (id, applied_at, mode, notes) VALUES (?, ?, ?, ?)').run(
    MIGRATION_ID,
    new Date().toISOString(),
    results.mode,
    JSON.stringify(results)
  );
  return results;
}

function runDown() {
  const ledgerArchives = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'godown_ops_archive_%' ORDER BY name DESC")
    .all();
  const openingArchives = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'catalog_opening_archive_%' ORDER BY name DESC")
    .all();
  if (!ledgerArchives.length && !openingArchives.length) fail('No archive tables found — nothing to roll back.');

  const results = {};
  // Replaying an archive is an administrative restore: the archived data may itself contain
  // items that issue more than their opening balance ever held (4 did, pre-migration), so the
  // live floor is suspended for the restore and re-established immediately afterwards.
  results.triggersSuspended = dropStockLedgerTriggers(db);
  if (openingArchives.length) {
    const src = openingArchives[0].name;
    let restored = 0;
    for (const c of [...CATALOGS, { table: 'sticker_variants', nameCol: 'sku_name' }]) {
      if (!tableExists(c.table)) continue;
      restored += db
        .prepare(
          `UPDATE ${c.table} SET opening_stock = COALESCE((
             SELECT opening_stock FROM ${src} WHERE source_table = ? AND item_name = ${c.table}.${c.nameCol}
           ), opening_stock)`
        )
        .run(c.table).changes;
    }
    results.openingRestoredFrom = src;
    results.openingRowsTouched = restored;
  }
  if (ledgerArchives.length) {
    const src = ledgerArchives[0].name;
    const cols = db
      .prepare(`SELECT name FROM pragma_table_info(?)`)
      .all(src)
      .map((c) => `"${c.name}"`)
      .join(', ');
    db.exec("DELETE FROM godown_ops WHERE k IN ('tx','dmg')");
    results.ledgerRestored = db.prepare(
      `INSERT OR REPLACE INTO godown_ops (${cols}) SELECT ${cols} FROM ${src}`
    ).run().changes;
    results.ledgerRestoredFrom = src;
  }
  installStockLedger(db);
  rebuildStockBalances(db);
  db.prepare('DELETE FROM erp_migrations WHERE id = ?').run(MIGRATION_ID);
  return results;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
log('='.repeat(96));
log(`NYGRA ERP — Migration ${MIGRATION_ID}  (${IS_DOWN ? 'ROLLBACK' : `MODE: ${MODE}`})`);
log(`Database: ${resolved}`);
log('='.repeat(96));

if (already && !IS_DOWN && !FORCE) {
  log(`\nAlready applied on ${already.applied_at} (mode: ${already.mode}).`);
  log('Re-running would archive and reset a second time. Pass --force if that is genuinely intended.');
  printSnapshot('CURRENT STATE');
  process.exit(0);
}

printSnapshot('BEFORE');

const preCheck = verifyStockBalances(db);
if (preCheck.shortfalls.length) {
  log(`\n⚠ ${preCheck.shortfalls.length} item(s) issue more stock than their recorded opening balance ever held:`);
  preCheck.shortfalls.slice(0, 10).forEach((s) => log(`    ${s.module}  ${s.item} — short by ${money(s.shortfall)}`));
  log('  These balances floor at 0. Pass --fix-negative to post correcting inward entries.');
}

if (!CONFIRM) {
  log(`\n${'-'.repeat(96)}`);
  log(
    materialisedCache
      ? 'DRY RUN — no business data was written (only the derived balance cache was materialised).'
      : 'DRY RUN — nothing has been written.'
  );
  log(IS_DOWN ? '  Would restore opening_stock and the ledger from the newest archive tables.' : '');
  if (!IS_DOWN && MODE === 'zero') {
    log('  Would: back up the database, export the ledger to CSV, copy it to an archive table,');
    log('         archive every opening_stock value, set all opening stock to 0, delete every');
    log("         k IN ('tx','dmg') ledger row, and rebuild all balances to zero.");
    log('  Would preserve: items, brands, units, godowns, vendors, users, formulas, BOM kits,');
    log('                  purchase orders and the complete audit trail.');
  }
  if (!IS_DOWN && MODE === 'import-baseline') {
    log('  Would: archive opening_stock, post it as dated "OPENING BALANCE" inward ledger');
    log('         entries, then zero the opening columns. Balances stay as they are today.');
  }
  log('\nRe-run with --confirm-reset to apply.');
  log('-'.repeat(96));
  process.exit(0);
}

const bk = IS_DOWN ? null : backup();
if (bk) log(`\n${bk.reused ? 'Using existing backup' : 'Backup written'}: ${bk.file}`);

// Attribute every audited row this migration writes to the migration itself. Databases from
// before the immutable audit trail shipped have no audit_context row, and nothing to attribute.
const hasAuditContext = tableExists('audit_context');
const withAuditContext = (ctx) => {
  if (hasAuditContext) setAuditContext(db, ctx);
};
withAuditContext({
  actorUserId: 'SYSTEM',
  actorName: `Migration ${MIGRATION_ID}`,
  actorRole: 'System Migration',
  requestMethod: 'CLI',
  requestPath: `scripts/migrations/${MIGRATION_ID}.mjs`,
  ip: 'local',
  ua: `node ${process.version}`
});

let out;
db.exec('BEGIN IMMEDIATE');
try {
  out = IS_DOWN ? runDown() : runUp();
  db.exec('COMMIT');
} catch (err) {
  db.exec('ROLLBACK');
  withAuditContext(null);
  fail(`Migration failed and was rolled back — the database is unchanged.\n  ${err.message}`);
}
withAuditContext(null);

log('\nResult:');
for (const [k, v] of Object.entries(out)) log(`  ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`);

printSnapshot('AFTER');

const post = verifyStockBalances(db);
log(`\nProjection check: ${post.ok ? 'OK' : 'DRIFT'} — ${post.checked} balances, ${post.drift.length} drift, ${post.shortfalls.length} shortfall(s)`);
log(`\n✔ Migration ${MIGRATION_ID} ${IS_DOWN ? 'rolled back' : 'applied'}.`);
if (!IS_DOWN && out.mode === 'zero') {
  log('  Enter real opening balances through Inward / +In entries in each module.');
}
log('='.repeat(96));
