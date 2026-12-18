#!/usr/bin/env node
// =============================================================================
// NYGRA ERP — Reconcile "hidden stock"
//
// THE PROBLEM IT FIXES
// --------------------
// stock_balances counts an item's opening_stock whether or not the catalog row is
// active — it must, because CHECK(qty_milli >= 0) has to cover every quantity that
// physically exists. The inventory engine the screens render from does the opposite:
// it drops rows whose is_active = 0. An item deactivated while it still held stock
// therefore vanished from every computer's screen while the server kept counting it,
// and the two numbers disagreed from then on.
//
// WHAT THIS SCRIPT DOES
// ---------------------
// Lists every such row and, with --apply, REACTIVATES it (is_active = 1) so the stock
// that is on the books is visible again and staff can issue, transfer or write it off
// through the normal audited routes. It changes no quantity whatsoever — only
// visibility. Run it with the server stopped.
//
//   node scripts/migrations/002_reconcile_hidden_stock.mjs <dbPath>            # report only
//   node scripts/migrations/002_reconcile_hidden_stock.mjs <dbPath> --apply    # reactivate
// =============================================================================
import { DatabaseSync } from 'node:sqlite';

const dbPath = process.argv[2];
const apply = process.argv.includes('--apply');
if (!dbPath) {
  console.error('Usage: node scripts/migrations/002_reconcile_hidden_stock.mjs <dbPath> [--apply]');
  process.exit(1);
}

const db = new DatabaseSync(dbPath);
const LABELS = { ch: 'Chemicals Inventory', pk: 'Packing Materials', fg: 'Main Godown FG' };
const TABLES = { ch: 'chemical_catalog', pk: 'packing_catalog', fg: 'fg_catalog' };

const rows = db
  .prepare(
    `SELECT 'ch' AS module, c.id, c.name, b.qty_milli FROM chemical_catalog c
        JOIN stock_balances b ON b.module = 'ch' AND b.item_key = lower(trim(c.name))
       WHERE c.is_active = 0 AND b.qty_milli > 0
     UNION ALL
     SELECT 'pk', p.id, p.name, b.qty_milli FROM packing_catalog p
        JOIN stock_balances b ON b.module = 'pk' AND b.item_key = lower(trim(p.name))
       WHERE p.is_active = 0 AND b.qty_milli > 0
     UNION ALL
     SELECT 'fg', f.id, f.name, b.qty_milli FROM fg_catalog f
        JOIN stock_balances b ON b.module = 'fg' AND b.item_key = lower(trim(f.name))
       WHERE f.is_active = 0 AND b.qty_milli > 0`
  )
  .all();

if (rows.length === 0) {
  console.log('No hidden stock: every item that carries a balance is visible on screen.');
  process.exit(0);
}

console.log(`${rows.length} deactivated item(s) still carry stock:\n`);
for (const r of rows) {
  console.log(`  ${LABELS[r.module]} — "${r.name}"  ${Number(r.qty_milli) / 1000}  (${r.id})`);
}

if (!apply) {
  console.log('\nReport only. Re-run with --apply to make these items visible again.');
  console.log('No quantity is changed either way — only whether the item shows on screen.');
  process.exit(0);
}

db.exec('BEGIN IMMEDIATE');
try {
  let n = 0;
  for (const r of rows) {
    db.prepare(`UPDATE ${TABLES[r.module]} SET is_active = 1 WHERE id = ?`).run(r.id);
    n += 1;
  }
  db.exec('COMMIT');
  console.log(`\nReactivated ${n} item(s). Their stock is now visible on every computer.`);
  console.log('Issue, transfer or write off anything that is no longer really in the godown.');
} catch (err) {
  db.exec('ROLLBACK');
  console.error('Failed, nothing changed:', err?.message);
  process.exit(1);
}
