#!/usr/bin/env node
// =============================================================================
// NYGRA ERP — Reset to clean start (remove demo data, keep masters & people)
//
//   node scripts/migrations/003_reset_to_clean_start.mjs <dbPath> [--apply]
//
// Without --apply it runs as a DRY RUN inside a transaction that is rolled back,
// so the planned row counts are real, measured numbers rather than estimates.
//
// KEEPS: users, passwords, roles, the credential vault, item/product names,
//        vendors, van & branch master data, settings, studio + layout config,
//        godown definitions, config audit history, and the immutable audit_trail.
// =============================================================================
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { registerAuditFunctions } from '../../server/auditTrail.js';

const dbPath = process.argv[2];
const APPLY = process.argv.includes('--apply');
if (!dbPath) {
  console.error('usage: node scripts/migrations/003_reset_to_clean_start.mjs <dbPath> [--apply]');
  process.exit(1);
}

// Transaction / history tables emptied completely (children before parents).
const PURGE_TABLES = [
  // stock ledger & movements
  'godown_ops',
  'branch_fg_tx',
  'branch_transfers',
  'inter_godown_despatch_forms',
  // sales
  'branch_sales',
  'sales_location_orders',
  // production
  'factory_batches',
  'production_batches_v2',
  'production_vouchers',
  'packing_journals',
  // purchasing
  'purchase_grns',
  'packing_purchase_requests',
  'ingredient_purchase_requests',
  // issues / dispatch
  'extra_material_issues',
  'finished_goods_logs',
  'sticker_batch_order_items',
  'sticker_batch_orders',
  // operational demo records & logs
  'daily_reports',
  'notifications',
  'schedule_events',
  'threshold_audit_logs',
  // van sales transactions
  'van_tx',
  'van_deliveries',
  'van_invoices',
  'van_orders',
  'van_payments',
  'van_returns',
  'van_stock_transfers',
  'van_attendance',
  // stale sessions (passwords untouched; everyone simply signs in again)
  'auth_refresh_tokens'
];

// system_logs is SHARED between transaction activity and password/credential
// audit entries, so it is filtered rather than emptied.
const SYSTEM_LOG_KEEP = [
  'PASSWORD_RESET_BY_ADMIN',
  'CREDENTIAL_VIEWED',
  'SYSTEM_CONFIG_UPDATE',
  'SYSTEM_CONFIG_ROLLBACK'
];

// Stock-bearing columns zeroed per location.
const ZERO_UPDATES = [
  ['chemical_catalog',    'UPDATE chemical_catalog SET opening_stock = 0 WHERE opening_stock <> 0'],
  ['fg_catalog',          'UPDATE fg_catalog SET opening_stock = 0 WHERE opening_stock <> 0'],
  ['packing_catalog',     'UPDATE packing_catalog SET opening_stock = 0 WHERE opening_stock <> 0'],
  ['inventory_items',     'UPDATE inventory_items SET quantity = 0 WHERE quantity <> 0'],
  ['branch_fg_inventory', 'UPDATE branch_fg_inventory SET opening_qty = 0, received_qty = 0, sold_qty = 0, damaged_qty = 0'],
  ['van_inventory',       'UPDATE van_inventory SET opening_qty = 0, loaded_qty = 0, sold_qty = 0, returned_qty = 0, damaged_qty = 0, reserved_qty = 0'],
  ['stock_balances',      'UPDATE stock_balances SET qty_milli = 0 WHERE qty_milli <> 0']
];

const db = new DatabaseSync(path.resolve(dbPath));
registerAuditFunctions(db);
db.exec('PRAGMA foreign_keys = ON');

const tableExists = (t) =>
  Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t));
const countOf = (t) => db.prepare(`SELECT COUNT(*) c FROM "${t}"`).get().c;

const before = {
  users: countOf('users'),
  vault: tableExists('user_credential_vault') ? countOf('user_credential_vault') : 0,
  chem: countOf('chemical_catalog'),
  fg: countOf('fg_catalog'),
  pack: countOf('packing_catalog'),
  audit: countOf('audit_trail'),
  logs: countOf('system_logs')
};

const deleted = [];
const zeroed = [];

// The stkbal_* triggers recompute stock_balances from the ledger on every row
// change. Deleting a ledger row at a time drives the projection transiently
// NEGATIVE, which the CHECK (qty_milli >= 0) floor correctly refuses. They are
// therefore dropped and recreated verbatim inside the SAME transaction, so the
// database is never observable without them. The audit_* triggers are left in
// place, so this reset is itself recorded in the immutable audit trail.
const stkbalTriggers = db
  .prepare("SELECT name, sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'stkbal_%' ORDER BY name")
  .all()
  .filter((t) => t.sql);

db.exec('BEGIN IMMEDIATE');
try {
  for (const t of stkbalTriggers) db.exec(`DROP TRIGGER IF EXISTS "${t.name}"`);

  for (const t of PURGE_TABLES) {
    if (!tableExists(t)) { deleted.push([t, 'absent']); continue; }
    const n = countOf(t);
    if (n > 0) db.prepare(`DELETE FROM "${t}"`).run();
    deleted.push([t, n]);
  }

  const placeholders = SYSTEM_LOG_KEEP.map(() => '?').join(',');
  const logsToDelete = db
    .prepare(`SELECT COUNT(*) c FROM system_logs WHERE action_type NOT IN (${placeholders})`)
    .get(...SYSTEM_LOG_KEEP).c;
  db.prepare(`DELETE FROM system_logs WHERE action_type NOT IN (${placeholders})`).run(...SYSTEM_LOG_KEEP);
  deleted.push(['system_logs (filtered)', logsToDelete]);

  for (const [label, sql] of ZERO_UPDATES) {
    if (!tableExists(label)) { zeroed.push([label, 'absent']); continue; }
    const res = db.prepare(sql).run();
    zeroed.push([label, Number(res.changes || 0)]);
  }

  // Restore the projection triggers before any verification or commit.
  for (const t of stkbalTriggers) db.exec(t.sql);
  const triggersBack = db
    .prepare("SELECT COUNT(*) c FROM sqlite_master WHERE type='trigger' AND name LIKE 'stkbal_%'")
    .get().c;

  // Verification INSIDE the transaction
  const checks = {
    stkbal_triggers_restored: `${triggersBack}/${stkbalTriggers.length}`,
    stock_balances_nonzero: db.prepare('SELECT COUNT(*) c FROM stock_balances WHERE qty_milli <> 0').get().c,
    chem_nonzero: db.prepare('SELECT COUNT(*) c FROM chemical_catalog WHERE opening_stock <> 0').get().c,
    fg_nonzero: db.prepare('SELECT COUNT(*) c FROM fg_catalog WHERE opening_stock <> 0').get().c,
    pack_nonzero: db.prepare('SELECT COUNT(*) c FROM packing_catalog WHERE opening_stock <> 0').get().c,
    inv_items_nonzero: db.prepare('SELECT COUNT(*) c FROM inventory_items WHERE quantity <> 0').get().c,
    branch_nonzero: db.prepare('SELECT COUNT(*) c FROM branch_fg_inventory WHERE opening_qty+received_qty+sold_qty+damaged_qty <> 0').get().c,
    van_nonzero: db.prepare('SELECT COUNT(*) c FROM van_inventory WHERE opening_qty+loaded_qty+sold_qty+returned_qty+damaged_qty+reserved_qty <> 0').get().c,
    ledger_rows: countOf('godown_ops'),
    users_after: countOf('users'),
    vault_after: tableExists('user_credential_vault') ? countOf('user_credential_vault') : 0,
    chem_after: countOf('chemical_catalog'),
    fg_after: countOf('fg_catalog'),
    pack_after: countOf('packing_catalog'),
    logs_kept: countOf('system_logs')
  };

  const fkViolations = db.prepare('PRAGMA foreign_key_check').all().length;

  console.log(APPLY ? '=== APPLY ===' : '=== DRY RUN (rolled back) ===');
  console.log('\n-- deleted --');
  for (const [t, n] of deleted) if (n !== 0) console.log(`   ${String(n).padStart(6)}  ${t}`);
  console.log('\n-- zeroed (rows changed) --');
  for (const [t, n] of zeroed) console.log(`   ${String(n).padStart(6)}  ${t}`);
  console.log('\n-- verification --');
  for (const [k, v] of Object.entries(checks)) console.log(`   ${k.padEnd(24)} ${v}`);
  console.log(`   ${'fk_violations'.padEnd(24)} ${fkViolations}`);

  const ok =
    checks.stock_balances_nonzero === 0 && checks.chem_nonzero === 0 && checks.fg_nonzero === 0 &&
    checks.pack_nonzero === 0 && checks.inv_items_nonzero === 0 && checks.branch_nonzero === 0 &&
    checks.van_nonzero === 0 && checks.ledger_rows === 0 && fkViolations === 0 &&
    checks.users_after === before.users && checks.vault_after === before.vault &&
    checks.chem_after === before.chem && checks.fg_after === before.fg && checks.pack_after === before.pack &&
    triggersBack === stkbalTriggers.length;

  if (!ok) {
    db.exec('ROLLBACK');
    console.error('\nFAILED verification — rolled back, database unchanged.');
    process.exit(1);
  }

  if (APPLY) {
    db.exec('COMMIT');
    console.log('\nCOMMITTED. All stock is zero; masters, people and settings intact.');
  } else {
    db.exec('ROLLBACK');
    console.log('\nDRY RUN rolled back — database unchanged. Re-run with --apply to commit.');
  }
} catch (err) {
  try { db.exec('ROLLBACK'); } catch {}
  console.error('\nERROR — rolled back, database unchanged:', err.message);
  process.exit(1);
} finally {
  try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch {}
  db.close();
}
