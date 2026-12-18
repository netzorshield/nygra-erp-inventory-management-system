#!/usr/bin/env node
// =============================================================================
// NYGRA ERP — Multi-computer concurrency & live-sync verification
//
// Simulates the real deployment shape: several DIFFERENT computers, each signed in
// with its own session, reading and writing the SAME stock at the same moment.
//
// It proves the four things that decide whether a hosted ERP can be trusted from
// many machines at once:
//   1. NO OVERSELL      — parallel issues can never drive an item below zero, and the
//                         number that succeed is exactly the number the stock allowed.
//   2. NO LOST UPDATE   — the sum of accepted movements equals the balance change.
//   3. NO DRIFT         — the materialised projection still agrees with the ledger.
//   4. LIVE SYNC        — a write on computer A reaches computers B and C over SSE,
//                         and every computer then reads the SAME number.
//
//   node scripts/tests/multi_client_sync.test.mjs <baseUrl> <dbPath>
// =============================================================================
import { DatabaseSync } from 'node:sqlite';
import { computeCanonicalInventory } from '../../src/utils/erpSmartEngine.js';

const BASE = process.argv[2] || 'http://127.0.0.1:3904';
const DB_PATH = process.argv[3];
if (!DB_PATH) {
  console.error('Usage: node scripts/tests/multi_client_sync.test.mjs <baseUrl> <dbPath>');
  process.exit(1);
}
const PASSWORD = process.env.TEST_SA_PASSWORD || process.env.SEED_SUPERADMIN_PASSWORD || '';
if (!PASSWORD) {
  console.error('Set TEST_SA_PASSWORD or SEED_SUPERADMIN_PASSWORD before running multi_client_sync.test.mjs');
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

// --- one "computer": its own cookie jar + its own access token -----------------
class Computer {
  constructor(label) {
    this.label = label;
    this.token = '';
    this.cookie = '';
    this.events = [];
  }
  async login(identifier, password) {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ identifier, password })
    });
    const setCookie = res.headers.getSetCookie?.() || [];
    this.cookie = setCookie.map((c) => c.split(';')[0]).join('; ');
    const json = await res.json();
    this.token = json.accessToken || '';
    return Boolean(this.token);
  }
  async api(method, path, body) {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        authorization: `Bearer ${this.token}`,
        'x-requested-with': 'nygra-erp',
        ...(this.cookie ? { cookie: this.cookie } : {})
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let json;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { raw: text };
    }
    return { status: res.status, json };
  }
  /** Open the live-sync stream exactly as the browser does: ticket, then EventSource. */
  async openStream() {
    const t = await this.api('POST', '/api/events/ticket');
    if (t.status !== 200 || !t.json?.ticket) return false;
    const res = await fetch(`${BASE}/api/events?ticket=${encodeURIComponent(t.json.ticket)}`, {
      headers: { accept: 'text/event-stream', ...(this.cookie ? { cookie: this.cookie } : {}) }
    });
    if (!res.ok || !res.body) return false;
    this.abort = () => res.body.cancel().catch(() => {});
    (async () => {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n\n')) !== -1) {
            const frame = buf.slice(0, i);
            buf = buf.slice(i + 2);
            const line = frame.split('\n').find((l) => l.startsWith('data: '));
            if (!line) continue;
            try {
              this.events.push(JSON.parse(line.slice(6)));
            } catch {}
          }
        }
      } catch {}
    })();
    return true;
  }
  close() {
    this.abort?.();
  }
}

const uniq = Date.now().toString(36);
const ITEM = `ZZ Concurrency Chemical ${uniq}`;
const nextId = (p) => `${p}-${uniq}-${Math.random().toString(36).slice(2, 8)}`;

// -----------------------------------------------------------------------------
// Sign three separate computers in as the same real account (as a user would at
// the factory, the godown and head office).
// -----------------------------------------------------------------------------
const pcA = new Computer('A');
const pcB = new Computer('B');
const pcC = new Computer('C');
for (const pc of [pcA, pcB, pcC]) {
  const ok = await pc.login('absalomkaliyas', PASSWORD);
  if (!ok) {
    console.error(`Computer ${pc.label} could not sign in — is the scratch server running?`);
    process.exit(1);
  }
}
check('three computers each hold their own independent session', pcA.token !== pcB.token && pcB.token !== pcC.token);

const streams = await Promise.all([pcA.openStream(), pcB.openStream(), pcC.openStream()]);
check('every computer opened its live-sync stream', streams.every(Boolean), `${streams.filter(Boolean).length}/3`);
await new Promise((r) => setTimeout(r, 400));

// -----------------------------------------------------------------------------
// 1. Create the item on computer A, load it with exactly 100 KG.
// -----------------------------------------------------------------------------
await pcA.api('POST', '/api/chemicals', { name: ITEM, category: 'Test', uom: 'KG', opening_stock: 0 });
const stockIn = (pc, qty) =>
  pc.api('POST', '/api/godown-ops', {
    k: 'tx', m: 'ch', i: ITEM, n: qty, o: 0, r: nextId('IN'), d: new Date().toISOString().slice(0, 10)
  });
const issue = (pc, qty) =>
  pc.api('POST', '/api/godown-ops', {
    k: 'tx', m: 'ch', i: ITEM, n: 0, o: qty, r: nextId('OUT'), d: new Date().toISOString().slice(0, 10)
  });

await stockIn(pcA, 100);
check('stock loaded on computer A is 100', balanceOf('ch', ITEM) === 100, `balance=${balanceOf('ch', ITEM)}`);

// -----------------------------------------------------------------------------
// 2. THE OVERSELL TEST — 3 computers issue 40 KG each, simultaneously, against 100.
//    Exactly two may succeed; the third must be refused. 120 KG can never leave.
// -----------------------------------------------------------------------------
pcA.events.length = pcB.events.length = pcC.events.length = 0;
const burst = await Promise.all([issue(pcA, 40), issue(pcB, 40), issue(pcC, 40)]);
const accepted = burst.filter((r) => r.status === 200).length;
const refused = burst.filter((r) => r.status === 400).length;
check('3 computers x 40 KG against 100 KG: exactly 2 succeed', accepted === 2, `accepted=${accepted} refused=${refused}`);
check('the refusal is a clean 400, not a crash', accepted + refused === 3, burst.map((r) => r.status).join('/'));
check('balance is exactly 20 — no oversell, no lost update', balanceOf('ch', ITEM) === 20, `balance=${balanceOf('ch', ITEM)}`);

// -----------------------------------------------------------------------------
// 3. A heavier burst: 12 parallel issues of 5 KG against 20 KG left.
// -----------------------------------------------------------------------------
const burst2 = await Promise.all(Array.from({ length: 12 }, () => issue(pcB, 5)));
const ok2 = burst2.filter((r) => r.status === 200).length;
check('12 parallel issues of 5 KG against 20 KG: exactly 4 succeed', ok2 === 4, `accepted=${ok2}`);
check('the item lands exactly on zero', balanceOf('ch', ITEM) === 0, `balance=${balanceOf('ch', ITEM)}`);
check('no issue was accepted below zero', balanceOf('ch', ITEM) >= 0);

// -----------------------------------------------------------------------------
// 4. Interleaved reads and writes: while A keeps writing, B and C keep reading.
//    No read may ever observe a number the ledger cannot justify.
// -----------------------------------------------------------------------------
await stockIn(pcA, 500);
const mixed = await Promise.all([
  ...Array.from({ length: 10 }, () => issue(pcA, 7)),
  ...Array.from({ length: 10 }, () => pcB.api('GET', '/api/chemicals')),
  ...Array.from({ length: 10 }, () => pcC.api('GET', '/api/bootstrap'))
]);
const readsOk = mixed.slice(10).every((r) => r.status === 200);
check('reads on other computers never fail while writes are in flight', readsOk);
check('balance after 10 x 7 KG issues is exactly 430', balanceOf('ch', ITEM) === 430, `balance=${balanceOf('ch', ITEM)}`);

// -----------------------------------------------------------------------------
// 5. ALL THREE COMPUTERS MUST SEE THE SAME NUMBER (the "data mismatch" test).
// -----------------------------------------------------------------------------
// Every screen derives stock the same way the browser does: catalog + godown_ops run
// through computeCanonicalInventory. So the test reads what each computer is actually
// served by /api/bootstrap and recomputes exactly as the UI would.
const readItem = async (pc) => {
  const r = await pc.api('GET', '/api/bootstrap');
  if (r.status !== 200) return null;
  const b = r.json;
  const canon = computeCanonicalInventory({
    godownOps: b.godownOps || [],
    chemicalCatalog: b.chemicalCatalog || [],
    packingCatalog: b.packingCatalog || [],
    fgCatalog: b.fgCatalog || [],
    stickerVariants: b.stickerVariants || []
  });
  return Number(canon.getChemStock(ITEM));
};
const [vA, vB, vC] = await Promise.all([readItem(pcA), readItem(pcB), readItem(pcC)]);
check('all three computers compute an identical stock figure', vA === vB && vB === vC, `A=${vA} B=${vB} C=${vC}`);
check('the figure on screen matches the authoritative database balance', vA === balanceOf('ch', ITEM), `screen=${vA} database=${balanceOf('ch', ITEM)}`);

// -----------------------------------------------------------------------------
// 5b. NO ITEM ANYWHERE MAY DIVERGE between what the screens compute and what the
//     database holds. This is the regression guard for the hidden-stock defect:
//     deactivating an item that still carried stock used to erase it from every
//     screen while stock_balances went on counting it.
// -----------------------------------------------------------------------------
const bootstrap = (await pcA.api('GET', '/api/bootstrap')).json;
const fullCanon = computeCanonicalInventory({
  godownOps: bootstrap.godownOps || [],
  chemicalCatalog: bootstrap.chemicalCatalog || [],
  packingCatalog: bootstrap.packingCatalog || [],
  fgCatalog: bootstrap.fgCatalog || [],
  stickerVariants: bootstrap.stickerVariants || []
});
const getters = { ch: fullCanon.getChemStock, pk: fullCanon.getPackStock, fg: fullCanon.getFgStock };
const divergent = [];
for (const row of db.prepare('SELECT module, item_key, qty_milli FROM stock_balances').all()) {
  const screen = Number(getters[row.module]?.(row.item_key));
  const truth = Number(row.qty_milli) / 1000;
  if (Number.isFinite(screen) && Math.abs(screen - truth) > 0.0005) {
    divergent.push(`${row.module}:${row.item_key} screen=${screen} db=${truth}`);
  }
}
check(
  'no item in any module differs between the screens and the database',
  divergent.length === 0,
  divergent.slice(0, 3).join(' | ') || 'all items agree'
);

// A catalog item that still holds stock may not be hidden from the screens.
const guardItem = `ZZ Guard Item ${uniq}`;
await pcA.api('POST', '/api/chemicals', { name: guardItem, category: 'Test', uom: 'KG', opening_stock: 0 });
await stockIn(pcA, 1);
await pcA.api('POST', '/api/godown-ops', {
  k: 'tx', m: 'ch', i: guardItem, n: 25, o: 0, r: nextId('GIN'), d: new Date().toISOString().slice(0, 10)
});
const guardRow = db.prepare('SELECT id FROM chemical_catalog WHERE name = ?').get(guardItem);
const blocked = await pcA.api('DELETE', `/api/chemicals/${guardRow?.id}`);
check('deactivating an item that still holds stock is refused', blocked.status === 400, `status=${blocked.status} code=${blocked.json?.code}`);
check('that item is still visible with its stock intact', balanceOf('ch', guardItem) === 25, `balance=${balanceOf('ch', guardItem)}`);
await pcA.api('POST', '/api/godown-ops', {
  k: 'tx', m: 'ch', i: guardItem, n: 0, o: 25, r: nextId('GOUT'), d: new Date().toISOString().slice(0, 10)
});
const allowed = await pcA.api('DELETE', `/api/chemicals/${guardRow?.id}`);
check('once emptied, the same item deactivates cleanly', allowed.status === 200, `status=${allowed.status}`);

// -----------------------------------------------------------------------------
// 6. LIVE SYNC — a write on A must push an invalidation to B and C.
// -----------------------------------------------------------------------------
pcA.events.length = pcB.events.length = pcC.events.length = 0;
await issue(pcA, 30);
await new Promise((r) => setTimeout(r, 1200));
const mutationOn = (pc) => pc.events.filter((e) => e.type === 'erp_mutation').length;
check('computer B was notified of the write made on computer A', mutationOn(pcB) > 0, `events=${mutationOn(pcB)}`);
check('computer C was notified of the write made on computer A', mutationOn(pcC) > 0, `events=${mutationOn(pcC)}`);
const vers = [...pcB.events, ...pcC.events].filter((e) => e.version).map((e) => e.version);
check('the live signal carries a monotonic data version for gap detection', vers.length > 0 && vers.every((v) => v >= vers[0]), `versions=${vers.join(',')}`);

// -----------------------------------------------------------------------------
// 7. Ledger vs projection must still agree after everything above.
// -----------------------------------------------------------------------------
const verify = await pcA.api('GET', '/api/stock-balances/verify');
check('ledger and materialised balances agree (zero drift)', verify.status === 200 && verify.json.ok === true && verify.json.drift.length === 0, `drift=${verify.json?.drift?.length}`);

// -----------------------------------------------------------------------------
// 8. Double-click / duplicate submit from the same computer must post once.
// -----------------------------------------------------------------------------
const before = balanceOf('ch', ITEM);
const ref = nextId('DUP');
const dupBody = { k: 'tx', m: 'ch', i: ITEM, n: 0, o: 10, r: ref, d: new Date().toISOString().slice(0, 10) };
const dup = await Promise.all([pcA.api('POST', '/api/godown-ops', dupBody), pcA.api('POST', '/api/godown-ops', dupBody)]);
const after = balanceOf('ch', ITEM);
check('an identical double submission deducts the quantity only once', before - after === 10, `before=${before} after=${after} statuses=${dup.map((d) => d.status).join('/')}`);

for (const pc of [pcA, pcB, pcC]) pc.close();
console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
