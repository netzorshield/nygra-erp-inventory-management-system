// Per-account write access: every seed account may change only its own department's
// registers and masters. Covers stock movements (in / out / damage / delete), purchase
// orders, department catalogs, and the item / register validation on stock entries.
//
// Usage: node scripts/tests/account_access.test.mjs <baseUrl> <password>
// Run against a scratch server with a fresh database (all seed accounts share <password>).

const BASE = process.argv[2] || 'http://127.0.0.1:3001';
const PW = process.argv[3];
if (!PW) {
  console.error('usage: account_access.test.mjs <baseUrl> <password>');
  process.exit(2);
}
let passed = 0;
let failed = 0;
const check = (name, cond, extra = '') => {
  if (cond) passed += 1;
  else failed += 1;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
};
const H = { 'content-type': 'application/json', 'x-requested-with': 'nygra-erp' };
async function login(u) {
  const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: H, body: JSON.stringify({ identifier: u, password: PW }) });
  return (await r.json().catch(() => ({}))).accessToken;
}
async function call(t, method, path, body) {
  const r = await fetch(BASE + path, { method, headers: { ...H, authorization: `Bearer ${t}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}
const ok = (r) => r.status >= 200 && r.status < 300;
const today = new Date().toISOString().slice(0, 10);
let n = 0;
const ref = (p) => `${p}-${Date.now()}-${(n += 1)}`;

const sa = await login('absalomkaliyas');
check('Super Admin signs in', !!sa);
if (!sa) process.exit(1);
const boot = (await call(sa, 'GET', '/api/bootstrap')).json;
const ITEM = {
  ch: (boot.chemicalCatalog || boot.chemicals || [])[0]?.name,
  pk: ((await call(sa, 'GET', '/api/packing-catalog')).json.items || [])[0]?.name,
  fg: ((await call(sa, 'GET', '/api/fg-catalog')).json.items || (await call(sa, 'GET', '/api/fg-catalog')).json.products || [])[0]?.name
};
if (!ITEM.ch) {
  const c = await call(sa, 'POST', '/api/chemicals', { name: `ZZ Access Chem ${Date.now()}`, category: 'Test', uom: 'KG', opening_stock: 0 });
  ITEM.ch = c.json.item?.name || c.json.name || c.json.chemical?.name;
}
check('test items found for all three registers', ITEM.ch && ITEM.pk && ITEM.fg, JSON.stringify(ITEM));
for (const m of ['ch', 'pk', 'fg']) {
  await call(sa, 'POST', '/api/godown-ops', { k: 'tx', m, i: ITEM[m], n: 5000, o: 0, r: ref('SEED'), d: today });
}

// Expected stock-register write access per account
const ACCESS = {
  jackson: [], // Admin (CEO): view-only on stock registers
  manoj: ['fg'],
  vinod: ['fg'],
  rajesh: ['ch'],
  anandakrishnan: ['ch'],
  suresh: ['pk'],
  riyas: ['pk'],
  nikhil: [],
  productionplanner: []
};
const NAMES = { ch: 'Chemicals', pk: 'Packing', fg: 'Main FG' };
for (const [user, allowed] of Object.entries(ACCESS)) {
  const t = await login(user);
  check(`${user}: signs in`, !!t);
  if (!t) continue;
  for (const m of ['ch', 'pk', 'fg']) {
    const want = allowed.includes(m);
    const inn = await call(t, 'POST', '/api/godown-ops', { k: 'tx', m, i: ITEM[m], n: 3, o: 0, r: ref('IN'), d: today });
    const out = await call(t, 'POST', '/api/godown-ops', { k: 'tx', m, i: ITEM[m], n: 0, o: 1, r: ref('OUT'), d: today });
    check(`${user}: ${NAMES[m]} inward ${want ? 'allowed' : 'refused'}`, want ? ok(inn) : inn.status === 403, `status ${inn.status}`);
    check(`${user}: ${NAMES[m]} outward ${want ? 'allowed' : 'refused'}`, want ? ok(out) : out.status === 403, `status ${out.status}`);
    // Deleting an entry someone else posted in that register
    const victim = await call(sa, 'POST', '/api/godown-ops', { k: 'tx', m, i: ITEM[m], n: 2, o: 0, r: ref('DEL'), d: today });
    const del = await call(t, 'DELETE', `/api/godown-ops/${victim.json.id}`);
    check(`${user}: ${NAMES[m]} delete ${want ? 'allowed' : 'refused'}`, want ? ok(del) : del.status === 403, `status ${del.status}`);
  }
}

// Purchase orders belong to procurement
{
  const po = (no) => ({ k: 'po', m: 'ch', d: today, no, v: 'Test Vendor', mat: ITEM.ch, q: 10, pr: 5, st: 'Ordered' });
  for (const [user, want] of [['nikhil', true], ['jackson', true], ['productionplanner', false], ['manoj', false], ['rajesh', false]]) {
    const r = await call(await login(user), 'POST', '/api/godown-ops', po(ref('PO')));
    check(`${user}: create chemical PO ${want ? 'allowed' : 'refused'}`, want ? ok(r) : r.status === 403, `status ${r.status}`);
  }
}

// Stock entries must name a real item in a real register
{
  const t = await login('rajesh');
  const noItem = await call(t, 'POST', '/api/godown-ops', { k: 'tx', m: 'ch', n: 5, o: 0, r: ref('X'), d: today });
  check('entry without an item is refused', noItem.status === 400 && noItem.json.code === 'ITEM_REQUIRED', `status ${noItem.status}`);
  const fake = await call(t, 'POST', '/api/godown-ops', { k: 'tx', m: 'ch', i: 'No Such Chemical ZZZ', n: 5, o: 0, r: ref('X'), d: today });
  check('entry for an item not in the catalog is refused', fake.status === 400 && fake.json.code === 'UNKNOWN_ITEM', `status ${fake.status}`);
  const noReg = await call(t, 'POST', '/api/godown-ops', { k: 'tx', i: ITEM.ch, n: 5, o: 0, r: ref('X'), d: today });
  check('entry without a register is refused', noReg.status === 400 && noReg.json.code === 'REGISTER_REQUIRED', `status ${noReg.status}`);
  const caseInsensitive = await call(t, 'POST', '/api/godown-ops', { k: 'tx', m: 'ch', i: ITEM.ch.toUpperCase(), n: 1, o: 0, r: ref('X'), d: today });
  check('catalog match ignores letter case', ok(caseInsensitive), `status ${caseInsensitive.status}`);
}

// Department masters: only the owning team (plus Admin / Super Admin)
{
  const tries = [
    ['chemical catalog', 'POST', '/api/chemicals', { name: `ZZ Chem ${Date.now()}`, category: 'Test', uom: 'KG' }, ['rajesh', 'anandakrishnan', 'jackson'], ['suresh', 'manoj', 'productionplanner', 'nikhil']],
    ['packing catalog', 'POST', '/api/packing-catalog', { name: `ZZ Pack ${Date.now()}`, category: 'Stickers', uom: 'NOS' }, ['suresh', 'riyas'], ['rajesh', 'manoj', 'productionplanner', 'nikhil']],
    ['FG channel option', 'POST', '/api/fg-channel-options', { name: `ZZ CH ${Date.now()}` }, ['manoj'], ['rajesh', 'suresh', 'productionplanner', 'nikhil']],
    ['production formula', 'POST', '/api/production-formulas', { formula_name: `ZZ F ${Date.now()}`, product_name: 'ZZ Product', bom_code: `ZZ-${Date.now()}` }, ['productionplanner'], ['rajesh', 'suresh', 'manoj', 'nikhil']],
    ['formula/master re-sync', 'POST', '/api/erp/reconcile-sync', {}, ['jackson'], ['productionplanner', 'manoj', 'nikhil']]
  ];
  for (const [label, method, path, body, allowed, refusedUsers] of tries) {
    for (const u of allowed) {
      const r = await call(await login(u), method, path, { ...body, name: body.name ? `${body.name} ${u}` : undefined, formula_name: body.formula_name ? `${body.formula_name} ${u}` : undefined, bom_code: body.bom_code ? `${body.bom_code}-${u}` : undefined });
      check(`${u}: ${label} allowed`, r.status !== 403 && r.status < 500, `status ${r.status} ${r.json.error || ''}`);
    }
    for (const u of refusedUsers) {
      const r = await call(await login(u), method, path, body);
      check(`${u}: ${label} refused`, r.status === 403, `status ${r.status}`);
    }
  }
}

// Concurrent creates never collide on ids
{
  const t = await login('rajesh');
  const results = await Promise.all(
    Array.from({ length: 25 }, (_, i) => call(t, 'POST', '/api/chemicals', { name: `ZZ Burst ${Date.now()} ${i}`, category: 'Test', uom: 'KG' }))
  );
  check('25 simultaneous catalog creates all succeed', results.every(ok), results.map((r) => r.status).join(','));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
