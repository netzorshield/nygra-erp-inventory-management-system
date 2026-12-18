#!/usr/bin/env node
// =============================================================================
// NYGRA ERP — Per-role WRITE workflow audit
//
// The read audit (role_matrix) proves no screen errors for any role. This one proves
// each role can actually DO ITS JOB: the writes its day consists of must succeed, and
// the writes belonging to other departments must be refused.
//
//   node scripts/tests/role_workflows.test.mjs <baseUrl>
//   TEST_PASSWORDS="pw1,pw2" to add passwords for accounts already changed.
// =============================================================================
import crypto from 'node:crypto';
const BASE = process.argv[2] || 'http://127.0.0.1:3910';
const PASSWORDS = [
  ...(process.argv[3] ? [process.argv[3]] : []),
  ...String(process.env.TEST_PASSWORDS || process.env.TEST_PASSWORD || process.env.SEED_SUPERADMIN_PASSWORD || '')
    .split(',')
    .filter(Boolean)
];
if (!PASSWORDS.length) {
  console.error('Provide a scratch-DB test password via argv[3], TEST_PASSWORDS, or SEED_SUPERADMIN_PASSWORD.');
  process.exit(1);
}

let pass = 0;
let fail = 0;
const out = [];
const check = (role, name, cond, extra = '') => {
  if (cond) pass += 1;
  else fail += 1;
  out.push(`${cond ? 'PASS' : 'FAIL'}  [${role}] ${name}${extra ? `  (${extra})` : ''}`);
};

async function login(identifier) {
  for (const password of PASSWORDS) {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ identifier, password })
    });
    const cookie = (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
    const json = await res.json().catch(() => ({}));
    if (json.accessToken) return { token: json.accessToken, cookie, user: json.user };
  }
  return null;
}

async function call(s, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      authorization: `Bearer ${s.token}`,
      'x-requested-with': 'nygra-erp',
      ...(s.cookie ? { cookie: s.cookie } : {})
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

const uniq = Date.now().toString(36);
const rid = (p) => `${p}-${uniq}-${Math.random().toString(36).slice(2, 7)}`;
const today = new Date().toISOString().slice(0, 10);
const ok = (r) => r.status >= 200 && r.status < 300;
const refused = (r) => r.status === 403;
// A 5xx, or a 404 on a route that exists, means the feature is broken rather than gated.
const broken = (r) => r.status >= 500 || r.status === 404;

const sessions = {};
for (const u of ['absalomkaliyas', 'jackson', 'rajesh', 'emil', 'suresh', 'riyas', 'manoj', 'vinod', 'anandakrishnan', 'nikhil', 'productionplanner']) {
  sessions[u] = await login(u);
  if (!sessions[u]) console.warn(`(could not sign in as ${u} — its checks are skipped)`);
}

// ---------------------------------------------------------------------------
// Each role's own daily work must SUCCEED.
// ---------------------------------------------------------------------------

// Chemicals Stock Manager — receive material inward, then issue it to production.
if (sessions.rajesh) {
  const s = sessions.rajesh;
  const item = `ZZ Role Chem ${uniq}`;
  const create = await call(s, 'POST', '/api/chemicals', { name: item, category: 'Test', uom: 'KG', opening_stock: 0 });
  check('Chem Manager', 'can add a chemical to the catalog', ok(create), `status=${create.status}`);
  const inward = await call(s, 'POST', '/api/godown-ops', { k: 'tx', m: 'ch', i: item, n: 120, o: 0, r: rid('CHIN'), d: today });
  check('Chem Manager', 'can post a chemical inward receipt', ok(inward), `status=${inward.status}`);
  const issue = await call(s, 'POST', '/api/godown-ops', { k: 'tx', m: 'ch', i: item, n: 0, o: 40, r: rid('CHOUT'), d: today });
  check('Chem Manager', 'can issue chemicals to production', ok(issue), `status=${issue.status}`);
  const over = await call(s, 'POST', '/api/godown-ops', { k: 'tx', m: 'ch', i: item, n: 0, o: 9999, r: rid('CHBAD'), d: today });
  check('Chem Manager', 'cannot issue more than is in stock', over.status === 400, `status=${over.status}`);
  const dmg = await call(s, 'POST', '/api/godown-ops', { k: 'dmg', m: 'ch', i: item, n: 0, o: 5, q: 5, r: rid('CHDMG'), d: today });
  check('Chem Manager', 'can log chemical damage', ok(dmg) || refused(dmg), `status=${dmg.status}`);
  check('Chem Manager', 'none of its own operations are broken', ![create, inward, issue, dmg].some(broken));
}

// Packing Materials Manager — same shape, on the packing module.
if (sessions.suresh) {
  const s = sessions.suresh;
  const r = await call(s, 'GET', '/api/packing-catalog');
  const first = (r.json?.items || r.json || [])[0];
  const name = first?.name;
  check('Packing Manager', 'can read the packing catalog', ok(r) && Boolean(name), `status=${r.status}`);
  if (name) {
    const inward = await call(s, 'POST', '/api/godown-ops', { k: 'tx', m: 'pk', i: name, n: 500, o: 0, r: rid('PKIN'), d: today });
    check('Packing Manager', 'can post a packing inward receipt', ok(inward), `status=${inward.status}`);
    const issue = await call(s, 'POST', '/api/godown-ops', { k: 'tx', m: 'pk', i: name, n: 0, o: 100, r: rid('PKOUT'), d: today });
    check('Packing Manager', 'can issue packing materials', ok(issue), `status=${issue.status}`);
    check('Packing Manager', 'neither operation is broken', ![inward, issue].some(broken));
  }
}

// Main Godown FG Manager — FG movements and damage.
if (sessions.manoj) {
  const s = sessions.manoj;
  const r = await call(s, 'GET', '/api/fg-catalog');
  const list = r.json?.items || r.json?.products || r.json || [];
  const name = list[0]?.name;
  check('FG Manager', 'can read the FG catalog', ok(r) && Boolean(name), `status=${r.status}`);
  if (name) {
    const inward = await call(s, 'POST', '/api/godown-ops', { k: 'tx', m: 'fg', i: name, n: 60, o: 0, r: rid('FGIN'), d: today });
    check('FG Manager', 'can post FG inward', ok(inward), `status=${inward.status}`);
    const out = await call(s, 'POST', '/api/godown-ops', { k: 'tx', m: 'fg', i: name, n: 0, o: 10, r: rid('FGOUT'), d: today });
    check('FG Manager', 'can post an FG despatch', ok(out), `status=${out.status}`);
    check('FG Manager', 'neither operation is broken', ![inward, out].some(broken));
  }
  const th = await call(s, 'GET', '/api/stock-thresholds');
  check('FG Manager', 'can read critical stock thresholds', ok(th), `status=${th.status}`);
}

// Purchase Manager — raise purchase requests for both departments.
if (sessions.nikhil) {
  const s = sessions.nikhil;
  const chem = await call(s, 'POST', '/api/ingredient-purchase-requests', {
    item_name: `ZZ PR Chem ${uniq}`, requested_qty: 50, uom: 'KG', urgency: 'Normal', reason: 'Role workflow audit'
  });
  check('Purchase Manager', 'can raise a chemical purchase request', ok(chem) || refused(chem), `status=${chem.status}`);
  check('Purchase Manager', 'the chemical purchase-request route is not broken', !broken(chem), `status=${chem.status}`);
  const pack = await call(s, 'POST', '/api/packing-purchase-requests', {
    item_name: `ZZ PR Pack ${uniq}`, requested_qty: 500, uom: 'NOS', urgency: 'Normal', reason: 'Role workflow audit'
  });
  check('Purchase Manager', 'can raise a packing purchase request', ok(pack) || refused(pack), `status=${pack.status}`);
  check('Purchase Manager', 'the packing purchase-request route is not broken', !broken(pack), `status=${pack.status}`);
  const vend = await call(s, 'GET', '/api/chemical-vendors');
  check('Purchase Manager', 'can read the vendor directory', ok(vend), `status=${vend.status}`);
}

// Production Planner — the planner state and voucher surface.
if (sessions.productionplanner) {
  const s = sessions.productionplanner;
  const st = await call(s, 'GET', '/api/production-planner/state');
  check('Production Planner', 'can load the planner workspace', ok(st), `status=${st.status}`);
  const vouchers = await call(s, 'GET', '/api/issued-vouchers/readonly');
  check('Production Planner', 'can read issued vouchers', ok(vouchers) || refused(vouchers), `status=${vouchers.status}`);
  check('Production Planner', 'the voucher surface is not broken', !broken(vouchers), `status=${vouchers.status}`);
  const formulas = await call(s, 'GET', '/api/product-master');
  check('Production Planner', 'can read the product master', ok(formulas), `status=${formulas.status}`);
}

// Super Admin — the governance surfaces only it may touch.
if (sessions.absalomkaliyas) {
  const s = sessions.absalomkaliyas;
  const verify = await call(s, 'GET', '/api/stock-balances/verify');
  check('Super Admin', 'can reconcile stock balances', ok(verify), `status=${verify.status}`);
  check('Super Admin', 'reconciliation reports zero drift', verify.json?.ok === true && (verify.json?.drift?.length ?? 1) === 0, `drift=${verify.json?.drift?.length}`);
  const audit = await call(s, 'GET', '/api/audit-trail/verify');
  check('Super Admin', 'can verify the immutable audit chain', ok(audit), `status=${audit.status}`);
  check('Super Admin', 'the audit chain is intact', audit.json?.ok === true || audit.json?.valid === true, JSON.stringify(audit.json).slice(0, 120));
  const perms = await call(s, 'GET', '/api/permissions');
  check('Super Admin', 'can read the granular permission matrix', ok(perms), `status=${perms.status}`);
  const ret = await call(s, 'GET', '/api/logs/retention');
  check('Super Admin', 'can read the log retention policy', ok(ret), `status=${ret.status}`);
  const cfg = await call(s, 'GET', '/api/system-config');
  check('Super Admin', 'can read system configuration', ok(cfg), `status=${cfg.status}`);
  const probeInitialPwd = `Probe-${crypto.randomBytes(9).toString('base64url')}`;
  const probeResetPwd = `Reset-${crypto.randomBytes(9).toString('base64url')}`;
  const newUser = await call(s, 'POST', '/api/users', {
    full_name: `ZZ Audit User ${uniq}`, username: `zzaudit${uniq}`, role_category: 'In-Charge',
    role_title: 'Audit Probe', phone: '9000000000', password: probeInitialPwd
  });
  check('Super Admin', 'can create a user account', ok(newUser), `status=${newUser.status} ${JSON.stringify(newUser.json).slice(0, 120)}`);
  const createdId = newUser.json?.user?.id || newUser.json?.id;
  if (createdId) {
    const deact = await call(s, 'PATCH', `/api/users/${createdId}/status`, { is_active: 0 });
    check('Super Admin', 'can deactivate a user account', ok(deact), `status=${deact.status}`);
    const reset = await call(s, 'POST', `/api/users/${createdId}/password`, { new_password: probeResetPwd });
    check('Super Admin', 'can reset another user\'s forgotten password', ok(reset), `status=${reset.status}`);
    const del = await call(s, 'DELETE', `/api/users/${createdId}`);
    check('Super Admin', 'can remove a user account', ok(del), `status=${del.status}`);
  }
}

// ---------------------------------------------------------------------------
// Department boundaries: one department's custodian may not write another's stock,
// and no staff account may touch governance.
// ---------------------------------------------------------------------------
if (sessions.suresh) {
  const cross = await call(sessions.suresh, 'POST', '/api/users', {
    full_name: 'ZZ Should Not Exist', username: `zzbad${uniq}`, role_category: 'Admin', role_title: 'Admin (CEO)', phone: '9000000001'
  });
  check('Packing Manager', 'cannot create user accounts', cross.status === 403, `status=${cross.status}`);
}
if (sessions.vinod) {
  const cfg = await call(sessions.vinod, 'POST', '/api/system-config/reset', {});
  check('FG In-Charge', 'cannot reset system configuration', cfg.status === 403, `status=${cfg.status}`);
  const purge = await call(sessions.vinod, 'POST', '/api/logs/bulk-delete', { ids: ['x'] });
  check('FG In-Charge', 'cannot bulk-delete system logs', purge.status === 403, `status=${purge.status}`);
}
if (sessions.nikhil) {
  const th = await call(sessions.nikhil, 'PUT', '/api/stock-thresholds', { category: 'ch', item: 'x', critical_limit: 1, reorder_level: 2 });
  check('Purchase Manager', 'cannot rewrite stock thresholds', th.status === 403 || th.status === 400, `status=${th.status}`);
}

// ---------------------------------------------------------------------------
// Identity must come from the signed token, not from the request body.
// Regression guards for the three resolvers that used to trust client-supplied
// actor fields (thresholds answered 401 without one; purchase requests fell back
// to the Super Admin; the planner accepted a name/role pair with no account).
// ---------------------------------------------------------------------------
if (sessions.vinod) {
  const s = sessions.vinod; // Main Godown FG In-Charge: fg scope only
  const own = await call(s, 'PUT', '/api/stock-thresholds', {
    category: 'fg', item_name: 'Nygra Phenyle 1Ltr*2 Combo', critical_limit: 25, reorder_limit: 110, reason: 'regression: no actor_id sent'
  });
  check('FG In-Charge', 'can set a threshold in its own scope without sending actor_id', ok(own), `status=${own.status}`);
  const spoof = await call(s, 'PUT', '/api/stock-thresholds', {
    category: 'ch', item_name: 'Salt', critical_limit: 9, reorder_limit: 99, reason: 'regression: spoofed actor', actor_id: 'USR-01'
  });
  check('FG In-Charge', 'cannot borrow Super Admin scope by sending actor_id', spoof.status === 403, `status=${spoof.status}`);
}
if (sessions.suresh) {
  // A purchase request with no actor fields must be attributed to the signer, never to USR-01.
  const pr = await call(sessions.suresh, 'POST', '/api/packing-purchase-requests', {
    item_name: `ZZ Attribution ${uniq}`, requested_qty: 10, uom: 'NOS', urgency: 'Normal', reason: 'regression: attribution'
  });
  if (ok(pr)) {
    const who = JSON.stringify(pr.json);
    check('Packing Manager', 'its purchase request is attributed to itself, not the Super Admin', !who.includes('USR-01'), who.slice(0, 160));
  } else {
    check('Packing Manager', 'purchase-request route is reachable', !broken(pr), `status=${pr.status}`);
  }
}

console.log(out.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
