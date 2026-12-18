// Two people editing the same record from different computers: the second save, made from
// the copy loaded before the first one landed, must be refused (409 STALE_RECORD) instead
// of silently overwriting it. Saves that send no version keep the old behaviour.
//
// Usage: node scripts/tests/stale_edits.test.mjs <baseUrl> <superAdminPassword>
// Run against a scratch server with a fresh database; it edits seed records.

const BASE = process.argv[2] || 'http://127.0.0.1:3001';
const ADMIN_PW = process.argv[3];
if (!ADMIN_PW) {
  console.error('usage: stale_edits.test.mjs <baseUrl> <superAdminPassword>');
  process.exit(2);
}
const CSRF = { 'x-requested-with': 'nygra-erp' };
let passed = 0;
let failed = 0;
const check = (name, cond, extra = '') => {
  if (cond) passed += 1;
  else failed += 1;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(identifier, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...CSRF },
    body: JSON.stringify({ identifier, password })
  });
  const json = await res.json().catch(() => ({}));
  return json.accessToken ? { token: json.accessToken, user: json.user } : null;
}

async function call(session, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...CSRF, authorization: `Bearer ${session.token}` },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

const admin = await login('absalomkaliyas', ADMIN_PW);
check('Super Admin signs in', !!admin);
if (!admin) process.exit(1);

const boot = async () => (await call(admin, 'GET', '/api/bootstrap')).json;

// Generic scenario: A and B both load version v0. A saves (ok, gets v1). B saves with v0 (409).
// B reloads (v1) and saves again (ok). A save without any version still works.
async function scenario(label, { load, save, readBack }) {
  const v0 = await load();
  check(`${label}: list exposes updated_at`, !!v0, `got ${JSON.stringify(v0)}`);
  if (!v0) return;
  await sleep(5); // timestamps have millisecond resolution
  const a = await save('A', v0);
  check(`${label}: first save with current version succeeds`, a.status === 200, `status ${a.status} ${a.json.error || ''}`);
  const b = await save('B', v0);
  check(`${label}: second save from stale copy is refused`, b.status === 409 && b.json.code === 'STALE_RECORD', `status ${b.status} ${b.json.code || b.json.error || ''}`);
  if (readBack) {
    const kept = await readBack();
    check(`${label}: first user's change was kept`, kept === 'A', `value ${kept}`);
  }
  const v1 = await load();
  check(`${label}: version moved after save`, v1 && v1 !== v0, `${v0} -> ${v1}`);
  await sleep(5);
  const b2 = await save('B', v1);
  check(`${label}: save after reload succeeds`, b2.status === 200, `status ${b2.status} ${b2.json.error || ''}`);
  const legacy = await save('C', null);
  check(`${label}: save without version still accepted`, legacy.status === 200, `status ${legacy.status} ${legacy.json.error || ''}`);
}
const ver = (v) => (v ? { expected_updated_at: v } : {});

// ---- Chemical vendor ------------------------------------------------------------------
{
  const b0 = await boot();
  const vendor = b0.chemicalVendors?.[0];
  await scenario('Chemical vendor', {
    load: async () => (await boot()).chemicalVendors.find((v) => v.id === vendor.id)?.updated_at,
    save: (who, v) => call(admin, 'PUT', `/api/chemical-vendors/${vendor.id}`, { vendor: vendor.vendor, contact: `Contact ${who}`, phone: vendor.phone || '9000000000', address: vendor.address || 'Kochi', ...ver(v) }),
    readBack: async () => {
      const r = (await call(admin, 'GET', '/api/chemical-vendors')).json.vendors.find((v) => v.id === vendor.id);
      return String(r?.contact || '').replace('Contact ', '');
    }
  });
}

// ---- Packing vendor -------------------------------------------------------------------
{
  const vendor = (await boot()).packingVendors?.[0];
  await scenario('Packing vendor', {
    load: async () => (await boot()).packingVendors.find((v) => v.id === vendor.id)?.updated_at,
    save: (who, v) => call(admin, 'PUT', `/api/packing-vendors/${vendor.id}`, { vendor: vendor.vendor, contact: `Contact ${who}`, phone: vendor.phone || '9000000000', address: vendor.address || 'Kochi', ...ver(v) })
  });
}

// ---- Production formula ---------------------------------------------------------------
{
  const formula = (await boot()).productionFormulas?.[0];
  await scenario('Production formula', {
    load: async () => (await boot()).productionFormulas.find((f) => f.id === formula.id)?.updated_at,
    save: (who, v) => call(admin, 'PUT', `/api/production-formulas/${formula.id}`, { notes: `Notes ${who}`, ...ver(v) }),
    readBack: async () => String((await boot()).productionFormulas.find((f) => f.id === formula.id)?.notes || '').replace('Notes ', '')
  });
}

// ---- FG channel option ----------------------------------------------------------------
{
  const opt = (await boot()).fgChannelOptions?.[0];
  await scenario('FG channel option', {
    load: async () => (await boot()).fgChannelOptions.find((o) => o.id === opt.id)?.updated_at,
    save: (who, v) => call(admin, 'PUT', `/api/fg-channel-options/${opt.id}`, { notes: `Notes ${who}`, ...ver(v) }),
    readBack: async () => String((await boot()).fgChannelOptions.find((o) => o.id === opt.id)?.notes || '').replace('Notes ', '')
  });
}

// ---- Van ------------------------------------------------------------------------------
{
  const van = (await boot()).vans?.[0];
  await scenario('Van', {
    load: async () => (await boot()).vans.find((x) => x.id === van.id)?.updated_at,
    save: (who, v) => call(admin, 'PUT', `/api/vans/${van.id}`, { driver_name: `Driver ${who}`, ...ver(v) }),
    readBack: async () => String((await boot()).vans.find((x) => x.id === van.id)?.driver_name || '').replace('Driver ', '')
  });
}

// ---- Brand & Product Master profile ---------------------------------------------------
{
  const list = async () => (await call(admin, 'GET', '/api/product-master')).json;
  const pick = (j) => (j.profiles || j.productMasterProfiles || j.data || [])[0];
  const profile = pick(await list());
  const full = { ...profile };
  await scenario('Product master profile', {
    load: async () => ((await list()).profiles || []).find((p) => p.id === profile.id)?.updated_at,
    save: (who, v) => call(admin, 'PUT', `/api/product-master/${profile.id}`, { ...full, notes: `Notes ${who}`, ...ver(v) })
  });
}

// ---- Sub-Godown -----------------------------------------------------------------------
{
  const list = async () => (await call(admin, 'GET', '/api/sub-godowns')).json;
  const arr = (j) => j.subGodowns || j.godowns || [];
  const g = arr(await list())[0];
  await scenario('Sub-Godown', {
    load: async () => arr(await list()).find((x) => x.id === g?.id)?.updated_at,
    save: (who, v) => call(admin, 'PUT', `/api/sub-godowns/${g.id}`, { notes: `Notes ${who}`, ...ver(v) })
  });
}

// ---- Purchase requests (edit + review) ------------------------------------------------
for (const [label, base, listKey] of [
  ['Ingredient purchase request', '/api/ingredient-purchase-requests', 'ingredientPurchaseRequests'],
  ['Packing purchase request', '/api/packing-purchase-requests', 'packingPurchaseRequests']
]) {
  const created = await call(admin, 'POST', base, { item_name: `Stale test ${Date.now()}`, current_qty: 1, requested_qty: 10, uom: 'KG', category: 'Bottles' });
  check(`${label}: created for test`, created.status === 200 || created.status === 201, `status ${created.status} ${created.json.error || ''}`);
  const id = created.json.request?.id || created.json.id;
  const load = async () => (await boot())[listKey].find((r) => r.id === id)?.updated_at;
  await scenario(`${label} edit`, {
    load,
    save: (who, v) => call(admin, 'PUT', `${base}/${id}`, { requested_qty: who === 'A' ? 20 : who === 'B' ? 30 : 40, notes: `Notes ${who}`, ...ver(v) })
  });
  // Review: a manager approving a copy that the requester has since changed is refused
  const v0 = await load();
  await sleep(5);
  const edit = await call(admin, 'PUT', `${base}/${id}`, { requested_qty: 55, ...ver(v0) });
  check(`${label}: requester edit ok`, edit.status === 200, `status ${edit.status}`);
  const review = await call(admin, 'PATCH', `${base}/${id}/status`, { status: 'Approved', ...ver(v0) });
  check(`${label}: approval of outdated copy refused`, review.status === 409 && review.json.code === 'STALE_RECORD', `status ${review.status} ${review.json.error || ''}`);
  const review2 = await call(admin, 'PATCH', `${base}/${id}/status`, { status: 'Approved', ...ver(await load()) });
  check(`${label}: approval of current copy ok`, review2.status === 200, `status ${review2.status} ${review2.json.error || ''}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
