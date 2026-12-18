#!/usr/bin/env node
// =============================================================================
// NYGRA ERP — Zero-baseline & zero-floor verification suite
//
// Runs against a LIVE SERVER plus its database file. Never point it at production:
// it posts and reverses real stock movements.
//
//   node scripts/tests/stock_floor.test.mjs <baseUrl> <dbPath>
// =============================================================================
import { DatabaseSync } from 'node:sqlite';

const BASE = process.argv[2] || 'http://127.0.0.1:3904';
const DB_PATH = process.argv[3];
if (!DB_PATH) {
  console.error('Usage: node scripts/tests/stock_floor.test.mjs <baseUrl> <dbPath>');
  process.exit(1);
}

// Seeded accounts all share the password the server was started with
// (SEED_SUPERADMIN_PASSWORD), so both are read from the environment and the suite works
// against a scratch server whatever that password is.
const SA_PASSWORD = process.env.TEST_SA_PASSWORD || process.env.SEED_SUPERADMIN_PASSWORD || '';
const STAFF_PASSWORD = process.env.TEST_STAFF_PASSWORD || process.env.SEED_SUPERADMIN_PASSWORD || SA_PASSWORD;
if (!SA_PASSWORD || !STAFF_PASSWORD) {
  console.error('Set TEST_SA_PASSWORD / TEST_STAFF_PASSWORD (or SEED_SUPERADMIN_PASSWORD) before running stock_floor.test.mjs');
  process.exit(1);
}

let pass = 0;
let fail = 0;
const results = [];
const check = (name, cond, extra = '') => {
  if (cond) pass += 1;
  else fail += 1;
  results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`);
};

const db = new DatabaseSync(DB_PATH, { readOnly: true });
const balanceOf = (mod, name) => {
  const r = db
    .prepare('SELECT qty_milli FROM stock_balances WHERE module = ? AND item_key = ?')
    .get(mod, String(name).trim().toLowerCase());
  return r ? Number(r.qty_milli) / 1000 : 0;
};

async function login(identifier, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identifier, password })
  });
  const json = await res.json();
  return json.accessToken;
}

let token = '';
async function api(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      authorization: `Bearer ${token}`
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text.slice(0, 120) };
  }
  return { status: res.status, json };
}

const uniq = Date.now().toString(36);
let seq = 0;
const nextId = (tag) => `TEST-${tag}-${uniq}-${(seq += 1)}`;

/** Post an inward receipt so a test has stock to work with. */
const stockIn = (mod, item, qty) =>
  api('POST', '/api/godown-ops', { id: nextId('IN'), k: 'tx', m: mod, d: '2026-12-15', i: item, n: qty, p: 'Test Supplier', r: nextId('REF') });

/** Attempt an outward issue. */
const stockOut = (mod, item, qty, extra = {}) =>
  api('POST', '/api/godown-ops', { id: nextId('OUT'), k: 'tx', m: mod, d: '2026-12-15', i: item, o: qty, p: 'Test Line', r: nextId('REF'), ...extra });

token = await login('absalomkaliyas', SA_PASSWORD);
if (!token) {
  console.error('Could not authenticate — is the test server running with the scratch database?');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Pick a chemical that exists in the catalog
// ---------------------------------------------------------------------------
const ITEM = db.prepare('SELECT name FROM chemical_catalog WHERE is_active = 1 ORDER BY name LIMIT 1').get().name;
const ITEM2 = db.prepare('SELECT name FROM chemical_catalog WHERE is_active = 1 ORDER BY name LIMIT 1 OFFSET 1').get().name;

// ---------------------------------------------------------------------------
// 1. New items default to zero
// ---------------------------------------------------------------------------
const newChemName = `ZZ Test Chemical ${uniq}`;
const created = await api('POST', '/api/chemicals', { name: newChemName, category: 'Chemicals', uom: 'KG', unit_price: 10 });
check('new item is created with zero stock', created.status === 200 && balanceOf('ch', newChemName) === 0, `balance=${balanceOf('ch', newChemName)}`);
check(
  'new item defaults opening_stock to 0 in the database',
  Number(db.prepare('SELECT opening_stock FROM chemical_catalog WHERE name = ?').get(newChemName)?.opening_stock) === 0
);

// ---------------------------------------------------------------------------
// 2. Stock-out from zero stock is blocked
// ---------------------------------------------------------------------------
const fromZero = await stockOut('ch', newChemName, 1);
check('stock-out from 0 stock is blocked with HTTP 400', fromZero.status === 400, `status=${fromZero.status}`);
check(
  'the 400 carries the required message and the item/available fields',
  /Insufficient stock\. Stock quantity cannot go below 0\./.test(fromZero.json.error || '') &&
    fromZero.json.item === newChemName &&
    fromZero.json.available === 0 &&
    fromZero.json.requested === 1,
  JSON.stringify(fromZero.json).slice(0, 150)
);
check('nothing was written by the blocked stock-out', balanceOf('ch', newChemName) === 0);

// ---------------------------------------------------------------------------
// 3. Stock-in is never blocked, and raises the balance
// ---------------------------------------------------------------------------
const inRes = await stockIn('ch', newChemName, 100);
check('stock-in is allowed and raises the balance', inRes.status === 200 && balanceOf('ch', newChemName) === 100, `balance=${balanceOf('ch', newChemName)}`);

// ---------------------------------------------------------------------------
// 4. qty > stock blocked; qty = stock allowed and lands exactly on 0
// ---------------------------------------------------------------------------
const over = await stockOut('ch', newChemName, 100.001);
check('quantity greater than available is blocked', over.status === 400 && over.json.available === 100, `status=${over.status} avail=${over.json.available}`);
check('balance unchanged after the blocked issue', balanceOf('ch', newChemName) === 100);

const exact = await stockOut('ch', newChemName, 100);
check('quantity exactly equal to stock is allowed', exact.status === 200, `status=${exact.status}`);
check('stock lands exactly on zero (not a rounding artefact)', balanceOf('ch', newChemName) === 0, `balance=${balanceOf('ch', newChemName)}`);

const afterZero = await stockOut('ch', newChemName, 0.001);
check('a further issue from zero is blocked', afterZero.status === 400);

// ---------------------------------------------------------------------------
// 5. Invalid quantities
// ---------------------------------------------------------------------------
await stockIn('ch', newChemName, 50);
for (const [label, qty] of [
  ['negative', -5],
  ['zero', 0],
  ['NaN', 'NaN'],
  ['Infinity', 'Infinity'],
  ['non-numeric string', '5abc'],
  ['empty string', '']
]) {
  const r = await stockOut('ch', newChemName, qty);
  check(`${label} quantity is rejected`, r.status === 400, `status=${r.status}`);
}
check('a rejected negative quantity did not become a stock-in', balanceOf('ch', newChemName) === 50, `balance=${balanceOf('ch', newChemName)}`);

// ---------------------------------------------------------------------------
// 6. Decimal precision stays exact
// ---------------------------------------------------------------------------
await stockOut('ch', newChemName, 50);
await stockIn('ch', newChemName, 0.1);
await stockIn('ch', newChemName, 0.2);
check('0.1 + 0.2 is stored exactly as 0.3 (integer base units)', balanceOf('ch', newChemName) === 0.3, `balance=${balanceOf('ch', newChemName)}`);
const tooPrecise = await stockOut('ch', newChemName, 0.0001);
check('a quantity finer than 0.001 is rejected rather than silently rounded', tooPrecise.status === 400, `status=${tooPrecise.status}`);
const decOut = await stockOut('ch', newChemName, 0.3);
check('an exact decimal issue empties the item cleanly', decOut.status === 200 && balanceOf('ch', newChemName) === 0, `balance=${balanceOf('ch', newChemName)}`);

// ---------------------------------------------------------------------------
// 7. Concurrency — two simultaneous issues of 60 against 100
// ---------------------------------------------------------------------------
await stockIn('ch', newChemName, 100);
const [c1, c2] = await Promise.all([stockOut('ch', newChemName, 60), stockOut('ch', newChemName, 60)]);
const accepted = [c1, c2].filter((r) => r.status === 200).length;
check('two concurrent issues of 60 against 100: exactly one succeeds', accepted === 1, `accepted=${accepted} (${c1.status}/${c2.status})`);
check('concurrent issues leave a correct balance of 40', balanceOf('ch', newChemName) === 40, `balance=${balanceOf('ch', newChemName)}`);

// ---------------------------------------------------------------------------
// 8. Multi-item operation with one short item changes nothing
// ---------------------------------------------------------------------------
const beforeA = balanceOf('ch', ITEM);
const beforeB = balanceOf('ch', ITEM2);
await stockIn('ch', ITEM, 10);
// Extra Issues are restricted to the material custodian by design, so this multi-line test
// runs as the Chemical Manager rather than the Super Admin.
const saToken = token;
token = await login('rajesh', STAFF_PASSWORD);
const multi = await api('POST', '/api/extra-issues', {
  module_type: 'chemical',
  reference_no: nextId('XTRA'),
  batch_no: `TESTBATCH-${uniq}`,
  reason: 'Zero-floor multi-line test',
  items: [
    { material: ITEM, qty: 5, uom: 'KG' },
    { material: ITEM2, qty: beforeB + 10000, uom: 'KG' }
  ]
});
token = saToken;
check('multi-item issue with one short line is rejected', multi.status === 400, `status=${multi.status}`);
check(
  'the satisfiable line in that operation was not written either (all-or-nothing)',
  balanceOf('ch', ITEM) === beforeA + 10,
  `before=${beforeA + 10} after=${balanceOf('ch', ITEM)}`
);

// ---------------------------------------------------------------------------
// 9. Reversing a prior inward entry cannot drive stock negative
// ---------------------------------------------------------------------------
const revItem = `ZZ Reverse Test ${uniq}`;
await api('POST', '/api/chemicals', { name: revItem, category: 'Chemicals', uom: 'KG', unit_price: 10 });
const receipt = await stockIn('ch', revItem, 20);
await stockOut('ch', revItem, 15);
const delRes = await api('DELETE', `/api/godown-ops/${receipt.json.id}`);
check('deleting an inward receipt that stock has been issued against is blocked', delRes.status === 400, `status=${delRes.status}`);
check('balance survives the blocked reversal', balanceOf('ch', revItem) === 5, `balance=${balanceOf('ch', revItem)}`);

// ---------------------------------------------------------------------------
// 10. The database itself refuses a negative balance
// ---------------------------------------------------------------------------
let dbRejected = false;
let dbMessage = '';
try {
  const rw = new DatabaseSync(DB_PATH);
  const victim = rw.prepare("SELECT item_key FROM stock_balances WHERE module = 'ch'").get().item_key;
  rw.prepare("UPDATE stock_balances SET qty_milli = -1 WHERE module = 'ch' AND item_key = ?").run(victim);
  rw.close();
} catch (err) {
  dbRejected = true;
  dbMessage = err.message;
}
check('a direct SQL write of a negative balance is rejected by the database', dbRejected, dbMessage.slice(0, 70));

// ---------------------------------------------------------------------------
// 11. Projection integrity
// ---------------------------------------------------------------------------
const verify = await api('GET', '/api/stock-balances/verify');
check(
  'the materialised projection still agrees with the ledger after every test',
  verify.status === 200 && verify.json.ok === true && verify.json.drift.length === 0,
  `drift=${verify.json?.drift?.length}`
);
check('balance reconciliation is Super Admin only', (await (async () => {
  const staff = await login('rajesh', STAFF_PASSWORD);
  const saved = token;
  token = staff;
  const r = await api('GET', '/api/stock-balances/verify');
  token = saved;
  return r;
})()).status === 403);

console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
