#!/usr/bin/env node
// =============================================================================
// NYGRA ERP — Sub-Godown end-to-end test.   RUN ONLY AGAINST A DATABASE COPY.
//
//   node scripts/tests/sub_godowns.test.mjs <baseUrl> <password> <dbCopyPath>
//
// Every account on the copy must share <password> (reset it on the copy only).
// <dbCopyPath> is opened read-only to prove the Main Godown is never touched.
// Creates test godowns, staff and ledger entries. Never point it at the live server.
//
// Covers Absalom's 17-Dec-2026 brief:
//   1. finished goods only, items/brands only from the Super Admin FG master
//   2. Manager + In-Charge get real log-in accounts with the same entry access
//   3. receipts from Main Godown, then dispatch to vans (van, driver, crew, destination)
//   4. every ledger row records who entered it (person, username, role, godown, time)
//   5. new accounts appear at once in the user list (Hyper Jump / User Management)
//   +  Super Admin can open any sub-godown directly, also while in Hyper Jump
// =============================================================================
import { DatabaseSync } from 'node:sqlite';

const BASE = process.argv[2] || 'http://127.0.0.1:3918';
const PW = process.argv[3] || process.env.TEST_SA_PASSWORD || process.env.SEED_SUPERADMIN_PASSWORD || '';
const DB_PATH = process.argv[4] || '';
if (!PW) {
  console.error('Provide a scratch-DB test password via argv[3], TEST_SA_PASSWORD, or SEED_SUPERADMIN_PASSWORD.');
  process.exit(1);
}
if (/:3001\b|:3951\b/.test(BASE)) throw new Error('Refusing to run against a live port.');
if (/nygra-erp inventory management system/i.test(DB_PATH)) throw new Error('Refusing to read the live database.');

let pass = 0;
let fail = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) pass++;
  else {
    fail++;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
  }
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && detail ? `  [${detail}]` : ''}`);
}
const short = (j) => String(JSON.stringify(j)).slice(0, 220);

async function login(identifier, password = PW) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-requested-with': 'nygra-erp' },
    body: JSON.stringify({ identifier, password })
  });
  const cookie = (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  const json = await res.json().catch(() => ({}));
  return { token: json.accessToken || '', user: json.user, cookie, status: res.status, json };
}

async function call(s, method, path, body, extraHeaders = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(s?.token ? { authorization: `Bearer ${s.token}` } : {}),
      'x-requested-with': 'nygra-erp',
      ...(s?.cookie ? { cookie: s.cookie } : {}),
      ...extraHeaders
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text.slice(0, 200) };
  }
  return { status: res.status, json };
}

const ro = DB_PATH ? new DatabaseSync(DB_PATH, { readOnly: true }) : null;
const mainFgFingerprint = () =>
  ro
    ? JSON.stringify([
        ro.prepare("SELECT COUNT(*) c, COALESCE(SUM(qty_milli),0) s FROM stock_balances").get(),
        ro.prepare('SELECT COUNT(*) c FROM godown_ops').get(),
        ro.prepare('SELECT COUNT(*) c FROM fg_catalog').get(),
        ro.prepare('SELECT COUNT(*) c FROM fg_brands').get()
      ])
    : '';

const tag = Date.now().toString(36).slice(-5);
const mainBefore = mainFgFingerprint();

// ---------------------------------------------------------------- sign-ins & listing
const sa = await login('absalomkaliyas');
check('Super Admin signs in', !!sa.token, `status ${sa.status} ${short(sa.json)}`);
const fgMgr = await login('manoj');
check('Main FG Manager signs in', !!fgMgr.token, `status ${fgMgr.status}`);

let r = await call(sa, 'GET', '/api/sub-godowns');
const seeded = r.json.subGodowns || [];
check('SA lists sub-godowns', r.status === 200 && seeded.length >= 4, `status ${r.status} n=${seeded.length}`);
const names = seeded.map((g) => g.name.toLowerCase()).join('|');
check('Calicut, Nadapuram, Nilambur, Malappuram exist', ['calicut', 'nadapuram', 'nilambur', 'malappuram'].every((n) => names.includes(n)), names);
r = await call(fgMgr, 'GET', '/api/sub-godowns');
check('Main FG Manager is refused the sub-godown list', r.status === 403, `status ${r.status}`);
r = await call(null, 'GET', '/api/sub-godowns');
check('Anonymous is refused', r.status === 401, `status ${r.status}`);

// ---------------------------------------------------------------- 2. create godown + staff accounts
const code = `SG-T${tag}`.toUpperCase();
const mgrUsername = `tmgr${tag}`;
const incUsername = `tinc${tag}`;
r = await call(sa, 'POST', '/api/sub-godowns', {
  name: `Kannur Test ${tag}`,
  code,
  location: 'Kannur, Kerala',
  manager: { mode: 'create', full_name: `Test Manager ${tag}`, phone: '9000000001', username: mgrUsername, password: PW },
  inCharge: { mode: 'create', full_name: `Test Incharge ${tag}`, phone: '9000000002', username: incUsername, password: PW }
});
check('SA adds a new sub-godown with a Manager and an In-Charge', r.status === 201, `status ${r.status} ${short(r.json)}`);
const gid = r.json.godown?.id;
check('new godown lists 1 manager + 1 in-charge', r.json.godown?.managers?.length === 1 && r.json.godown?.inCharges?.length === 1, short(r.json.godown));

r = await call(sa, 'POST', '/api/sub-godowns', { name: 'Dup', code });
check('Duplicate godown code refused', r.status === 400, `status ${r.status}`);
r = await call(fgMgr, 'POST', '/api/sub-godowns', { name: 'Hack', code: `SG-H${tag}` });
check('Non-SA cannot add a sub-godown', r.status === 403, `status ${r.status}`);
r = await call(sa, 'POST', '/api/sub-godowns', { name: 'Bad user', code: `SG-B${tag}`, manager: { mode: 'create', full_name: 'Bad', phone: '9', username: 'bad user<x>', password: PW } });
check('Username with illegal characters refused, godown not half-created', r.status === 400, `status ${r.status}`);
r = await call(sa, 'GET', '/api/sub-godowns');
check('...and the half-made godown was rolled back', !(r.json.subGodowns || []).some((g) => g.code === `SG-B${tag}`.toUpperCase()));

// 5. accounts show at once in the user list that Hyper Jump and User Management read
r = await call(sa, 'GET', '/api/bootstrap');
const bUsers = r.json.users || [];
const bMgr = bUsers.find((u) => u.username === mgrUsername);
const bInc = bUsers.find((u) => u.username === incUsername);
check('Manager account is in the user list right away, under its sub-godown', bMgr?.unit_id === gid && /sub-godown manager/i.test(bMgr?.role_title || ''), short(bMgr));
check('In-Charge account is in the user list right away, under its sub-godown', bInc?.unit_id === gid && /sub-godown in-charge/i.test(bInc?.role_title || ''), short(bInc));
const bGodown = (r.json.subGodowns || []).find((g) => g.id === gid);
check('bootstrap sub-godown carries its staff for grouping', bGodown?.staffCount === 2, short(bGodown));

const mgr = await login(mgrUsername);
const inc = await login(incUsername);
check('Sub-godown Manager can log in', !!mgr.token, `status ${mgr.status}`);
check('Sub-godown In-Charge can log in', !!inc.token, `status ${inc.status}`);

r = await call(mgr, 'GET', '/api/sub-godowns');
check('Manager sees only their own godown', r.status === 200 && r.json.subGodowns?.length === 1 && r.json.subGodowns[0].id === gid, `n=${r.json.subGodowns?.length}`);
r = await call(inc, 'GET', `/api/sub-godowns/${seeded[0].id}/workspace`);
check('In-Charge cannot open another godown', r.status === 403, `status ${r.status}`);
r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/assign-staff`, { action: 'create', roleType: 'incharge', full_name: 'X', phone: '1', username: `x${tag}`, password: PW });
check('Manager cannot create accounts', r.status === 403, `status ${r.status}`);

// ---------------------------------------------------------------- 1. FG-only, master-only
r = await call(mgr, 'GET', `/api/sub-godowns/${gid}/workspace`);
check('Manager opens own workspace', r.status === 200, `status ${r.status}`);
const ws = r.json;
const fg = ws.fgMaster || [];
check('workspace offers the Super Admin FG master', fg.length > 2, `n=${fg.length}`);
check('workspace offers vans to dispatch to', Array.isArray(ws.vans) && ws.vans.length > 0, `n=${ws.vans?.length}`);

r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/inventory`, { product_name: 'Homemade Soap', brand: 'MYBRAND', opening_qty: 5 });
check('Staff cannot create a new item / brand', r.status === 403 && r.json.code === 'SUB_GODOWN_ITEMS_FROM_MASTER_ONLY', `status ${r.status}`);
r = await call(sa, 'POST', `/api/sub-godowns/${gid}/inventory`, { product_name: 'Homemade Soap', brand: 'MYBRAND' });
check('Not even Super Admin creates items inside a sub-godown', r.status === 403, `status ${r.status}`);

const chem = ro?.prepare('SELECT id FROM chemical_catalog LIMIT 1').get();
const pack = ro?.prepare('SELECT id FROM packing_catalog LIMIT 1').get();
if (chem) {
  r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'INWARD', lines: [{ fg_catalog_id: chem.id, qty: 5 }] });
  check('A chemical cannot be received into a sub-godown', r.status === 400, `status ${r.status}`);
}
if (pack) {
  r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'INWARD', lines: [{ fg_catalog_id: pack.id, qty: 5 }] });
  check('A packing material cannot be received into a sub-godown', r.status === 400, `status ${r.status}`);
}
r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'INWARD', lines: [{ fg_catalog_id: 'NOT-A-REAL-ITEM', qty: 5 }] });
check('An unknown item is refused', r.status === 400, `status ${r.status}`);

// ---------------------------------------------------------------- 3 + 4. receive from Main Godown
const [a, b2, c3] = fg;
r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, {
  movement_type: 'INWARD',
  reference_no: `IGDF-TEST-${tag}`,
  remarks: 'Received from main godown lorry',
  lines: [
    { fg_catalog_id: a.id, qty: 100 },
    { fg_catalog_id: b2.id, qty: 40 }
  ]
});
check('Manager posts a 2-item receipt from Main Godown', r.status === 201 && r.json.entries?.length === 2, `status ${r.status} ${short(r.json)}`);
const rec = r.json.entries || [];
check('receipt rows share one voucher number', rec.length === 2 && rec[0].voucher_no && rec[0].voucher_no === rec[1].voucher_no, short(rec.map((e) => e.voucher_no)));
check('receipt rows have distinct sequential entry numbers', rec.length === 2 && rec[0].entry_no !== rec[1].entry_no && /-\d{4}$/.test(rec[0].entry_no), short(rec.map((e) => e.entry_no)));
check('receipt records WHO: manager name, username, role, godown', rec[0]?.actor_username === mgrUsername && rec[0]?.actor_role === 'Sub-Godown Manager' && rec[0]?.actor_unit_id === gid && rec[0]?.actor_name === `Test Manager ${tag}`, short(rec[0]));
check('receipt records WHEN (timestamp)', !!rec[0]?.created_at && Number(rec[0]?.ts) > 0);
check('receipt source defaults to Main Godown', rec[0]?.party_or_source === 'Main Godown', rec[0]?.party_or_source);
check('item name/brand come from the master', rec[0]?.product_name === a.name && rec[0]?.brand === a.brand, `${rec[0]?.product_name}/${rec[0]?.brand}`);

r = await call(inc, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'INWARD', lines: [{ fg_catalog_id: c3.id, qty: 12 }] });
check('In-Charge has the same receipt access', r.status === 201, `status ${r.status} ${short(r.json)}`);
check('In-Charge row records the In-Charge', r.json.entry?.actor_username === incUsername && r.json.entry?.actor_role === 'Sub-Godown In-Charge', short(r.json.entry));

r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'INWARD', lines: [{ fg_catalog_id: a.id, qty: 1 }, { fg_catalog_id: a.id, qty: 2 }] });
check('Same item twice on one voucher refused', r.status === 400, `status ${r.status}`);
r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'INWARD', entry_date: '2099-01-01', lines: [{ fg_catalog_id: a.id, qty: 1 }] });
check('Post-dated entry refused', r.status === 400, `status ${r.status}`);
r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'TELEPORT', lines: [{ fg_catalog_id: a.id, qty: 1 }] });
check('Unknown movement type refused', r.status === 400, `status ${r.status}`);
r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'ADJUSTMENT_OUT', lines: [{ fg_catalog_id: a.id, qty: 1 }] });
check('Stock correction without a reason refused', r.status === 400, `status ${r.status}`);

// ---------------------------------------------------------------- 3. dispatch to van
const van = ws.vans[0];
r = await call(inc, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'VAN_DISPATCH', van_id: van.id, lines: [{ fg_catalog_id: a.id, qty: 10 }] });
check('Van dispatch without driver / destination refused', r.status === 400 && /driver/.test(r.json.error || '') && /destination/.test(r.json.error || ''), `status ${r.status} ${r.json.error}`);

r = await call(inc, 'POST', `/api/sub-godowns/${gid}/ledger`, {
  movement_type: 'VAN_DISPATCH',
  van_id: van.id,
  driver_name: 'Basheer K.',
  crew_names: 'Ajmal, Rafeeq',
  destination: 'Thalassery market route',
  lines: [
    { fg_catalog_id: a.id, qty: 30 },
    { fg_catalog_id: b2.id, qty: 15 }
  ]
});
check('In-Charge dispatches 2 items to a van', r.status === 201 && r.json.entries?.length === 2, `status ${r.status} ${short(r.json)}`);
const d0 = r.json.entries?.[0] || {};
check('dispatch row records van, driver, crew and destination', d0.van_id === van.id && d0.vehicle_no === String(van.vehicle_no).toUpperCase() && d0.driver_name === 'Basheer K.' && d0.crew_names === 'Ajmal, Rafeeq' && d0.destination === 'Thalassery market route', short(d0));
check('dispatch row records the In-Charge as entered-by', d0.actor_username === incUsername, d0.actor_username);
check('dispatch balance 100 -> 70', d0.balance_before === 100 && d0.balance_after === 70, `${d0.balance_before}->${d0.balance_after}`);

r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, {
  movement_type: 'VAN_DISPATCH', vehicle_no: 'kl-11-hire-1', driver_name: 'Hired driver', destination: 'Iritty',
  lines: [{ fg_catalog_id: a.id, qty: 5 }, { fg_catalog_id: b2.id, qty: 999 }]
});
check('Over-dispatch refused with INSUFFICIENT_STOCK', r.status === 400 && r.json.code === 'INSUFFICIENT_STOCK', `status ${r.status} ${short(r.json)}`);
r = await call(mgr, 'GET', `/api/sub-godowns/${gid}/workspace`);
const rowA = (r.json.inventory || []).find((i) => i.fg_catalog_id === a.id);
check('...and nothing on that voucher was posted (all-or-nothing)', rowA?.current_qty === 70, `qty ${rowA?.current_qty}`);
r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, {
  movement_type: 'VAN_DISPATCH', vehicle_no: 'kl-11-hire-1', driver_name: 'Hired driver', destination: 'Iritty', lines: [{ fg_catalog_id: a.id, qty: 5 }]
});
check('Dispatch to a hired vehicle typed by hand works', r.status === 201 && r.json.entry?.vehicle_no === 'KL-11-HIRE-1' && !r.json.entry?.van_id, short(r.json.entry));

// ---------------------------------------------------------------- 3b. return from van (unsold goods back)
const vanNo = String(van.vehicle_no).toUpperCase();
r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'VAN_RETURN', van_id: van.id, lines: [{ fg_catalog_id: a.id, qty: 8 }] });
check('Van return without a driver refused', r.status === 400 && /driver/.test(r.json.error || ''), `status ${r.status} ${r.json.error}`);
r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'VAN_RETURN', van_id: van.id, driver_name: 'Basheer K.', lines: [{ fg_catalog_id: a.id, qty: 31 }] });
check('Return of more than was sent on that van refused', r.status === 400 && r.json.code === 'RETURN_EXCEEDS_DISPATCH' && r.json.returnable === 30, `status ${r.status} ${short(r.json)}`);
r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'VAN_RETURN', van_id: van.id, driver_name: 'Basheer K.', lines: [{ fg_catalog_id: c3.id, qty: 1 }] });
check('Return of an item never sent on that van refused', r.status === 400 && r.json.code === 'RETURN_EXCEEDS_DISPATCH', `status ${r.status} ${short(r.json)}`);
r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, {
  movement_type: 'VAN_RETURN', van_id: van.id, driver_name: 'Basheer K.', destination: 'Thalassery market route', remarks: 'Unsold',
  lines: [{ fg_catalog_id: a.id, qty: 8 }, { fg_catalog_id: b2.id, qty: 3 }]
});
check('Manager posts a 2-item return from the van', r.status === 201 && r.json.entries?.length === 2, `status ${r.status} ${short(r.json)}`);
const rv0 = r.json.entries?.[0] || {};
check('return row records van, driver and the Manager', rv0.vehicle_no === vanNo && rv0.driver_name === 'Basheer K.' && rv0.actor_username === mgrUsername, short(rv0));
check('return adds stock back: 65 -> 73', rv0.balance_before === 65 && rv0.balance_after === 73, `${rv0.balance_before}->${rv0.balance_after}`);
r = await call(mgr, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'VAN_RETURN', van_id: van.id, driver_name: 'Basheer K.', lines: [{ fg_catalog_id: a.id, qty: 23 }] });
check('Second return capped at what is still out on that van (22)', r.status === 400 && r.json.returnable === 22, `status ${r.status} ${short(r.json)}`);
r = await call(mgr, 'GET', `/api/sub-godowns/${gid}/workspace`);
const rowA2 = (r.json.inventory || []).find((i) => i.fg_catalog_id === a.id);
check('net dispatched for that item is 35 - 8 = 27', rowA2?.outward_qty === 27 && rowA2?.current_qty === 73, short(rowA2));

// ---------------------------------------------------------------- 4. the godown's own ledger shows who
r = await call(mgr, 'GET', `/api/sub-godowns/${gid}/workspace`);
const ledger = r.json.ledger || [];
check('godown ledger holds all 8 rows', ledger.length === 8 && r.json.stats?.ledgerCount === 8, `n=${ledger.length}`);
check('every ledger row has person, username, role and time', ledger.every((e) => e.actor_name && e.actor_username && e.actor_role && e.created_at), short(ledger.find((e) => !e.actor_username)));
check('stock rows are linked to the FG master', (r.json.inventory || []).every((i) => i.fg_catalog_id), short(r.json.inventory));
r = await call(sa, 'GET', `/api/sub-godowns/${seeded[0].id}/workspace`);
check("another godown's ledger is untouched", !(r.json.ledger || []).some((e) => e.godown_id === gid));

// item settings: Super Admin only, and never name/brand
const invId = rowA?.id;
r = await call(mgr, 'PUT', `/api/sub-godowns/${gid}/inventory/${invId}`, { reorder_level: 5, brand: 'HACKED' });
check('Staff cannot edit item settings', r.status === 403, `status ${r.status}`);
r = await call(sa, 'PUT', `/api/sub-godowns/${gid}/inventory/${invId}`, { reorder_level: 20, unit_price: 150, brand: 'HACKED', product_name: 'HACKED' });
check('SA sets reorder level and price', r.status === 200 && r.json.item?.reorder_level === 20 && r.json.item?.unit_price === 150, `status ${r.status} ${short(r.json)}`);
check('...but brand / name stay as in the master', r.json.item?.brand === a.brand && r.json.item?.product_name === a.name, short(r.json.item));

// ---------------------------------------------------------------- Super Admin direct entry & Hyper Jump
r = await call(sa, 'GET', `/api/sub-godowns/${gid}/workspace`);
check('Super Admin opens any sub-godown directly', r.status === 200, `status ${r.status}`);
r = await call(sa, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'ADJUSTMENT_IN', remarks: 'Count correction', lines: [{ fg_catalog_id: c3.id, qty: 1 }] });
check('SA entry records the Super Admin, no Hyper Jump', r.status === 201 && r.json.entry?.actor_id === 'USR-01' && !r.json.entry?.acting_as_user_id, short(r.json.entry));
const mgrId = bMgr?.id;
r = await call(sa, 'POST', `/api/sub-godowns/${gid}/ledger`, { movement_type: 'INWARD', lines: [{ fg_catalog_id: c3.id, qty: 1 }] }, { 'x-actor-user-id': mgrId });
check('SA in Hyper Jump as the Manager: row names the Super Admin as the person', r.status === 201 && r.json.entry?.actor_id === 'USR-01', short(r.json.entry));
check('...and records whose view it was', r.json.entry?.acting_as_user_id === mgrId && r.json.entry?.acting_as_name === `Test Manager ${tag}`, short(r.json.entry));
r = await call(sa, 'GET', `/api/sub-godowns/${seeded[1].id}/workspace`, undefined, { 'x-actor-user-id': mgrId });
check('SA in Hyper Jump can still open any sub-godown', r.status === 200, `status ${r.status}`);

// ---------------------------------------------------------------- staff changes (were broken on live)
const g2 = await call(sa, 'POST', '/api/sub-godowns', { name: `Kasargod Test ${tag}`, code: `SG-K${tag}`.toUpperCase() });
const gid2 = g2.json.godown?.id;
r = await call(sa, 'POST', `/api/sub-godowns/${gid2}/assign-staff`, { action: 'assign', roleType: 'manager', userId: bInc.id });
check('SA moves an existing account to another sub-godown', r.status === 200 && r.json.user?.unit_id === gid2 && r.json.user?.role_title === 'Sub-Godown Manager', `status ${r.status} ${short(r.json)}`);
r = await call(inc, 'GET', `/api/sub-godowns/${gid}/workspace`);
check("...the moved user's old session stops working", r.status === 401 || r.status === 403, `status ${r.status}`);
r = await call(sa, 'POST', `/api/sub-godowns/${gid}/assign-staff`, { action: 'unassign', userId: mgrId });
check('SA removes a staff member', r.status === 200 && Number(r.json.user?.is_active) === 0, `status ${r.status} ${short(r.json)}`);
r = await call(mgr, 'GET', `/api/sub-godowns/${gid}/workspace`);
check("...the removed user's session stops working", r.status === 401 || r.status === 403, `status ${r.status}`);
const relog = await login(mgrUsername);
check('...and they can no longer log in', !relog.token, `status ${relog.status}`);

// inactive godown
const inc2 = await login(incUsername);
r = await call(sa, 'PUT', `/api/sub-godowns/${gid2}`, { status: 'Inactive' });
check('SA marks a godown Inactive', r.status === 200, `status ${r.status}`);
r = await call(inc2, 'GET', `/api/sub-godowns/${gid2}/workspace`);
check('Staff of an Inactive godown are blocked', r.status === 403, `status ${r.status}`);
r = await call(sa, 'GET', `/api/sub-godowns/${gid2}/workspace`);
check('Super Admin can still open an Inactive godown', r.status === 200, `status ${r.status}`);

// ---------------------------------------------------------------- Main Godown untouched
check('Main Godown FG stock, ledger, FG master and brands untouched', !ro || mainFgFingerprint() === mainBefore, `${mainBefore} vs ${mainFgFingerprint()}`);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.log(failures.map((f) => ` - ${f}`).join('\n'));
  process.exit(1);
}
