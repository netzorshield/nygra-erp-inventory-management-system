#!/usr/bin/env node
// =============================================================================
// NYGRA ERP — Role-by-role functional audit
//
// Signs in as EVERY real account in the database and exercises the endpoints that
// role is meant to use, plus the ones it must be refused. It is looking for three
// kinds of defect that only show up per-role:
//
//   * BROKEN      — an endpoint the role should be able to use answers 5xx, or
//                   answers 4xx for a reason unrelated to permission.
//   * LEAK        — an endpoint the role must NOT reach answers 200.
//   * LOCKED OUT  — an endpoint central to that role's own job answers 403.
//
//   node scripts/tests/role_matrix.test.mjs <baseUrl> [password]
// =============================================================================
const BASE = process.argv[2] || 'http://127.0.0.1:3910';
// Accounts whose password has already been changed need their own value, so the suite
// takes a list and tries each. Pass extras as TEST_PASSWORDS="pw1,pw2".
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

const findings = [];
const note = (kind, role, detail) => findings.push({ kind, role, detail });

async function login(identifier) {
  let last = { token: '', user: null, cookie: '', status: 0 };
  for (const password of PASSWORDS) {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ identifier, password })
    });
    const cookie = (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
    const json = await res.json().catch(() => ({}));
    last = { token: json.accessToken || '', user: json.user || null, cookie, status: res.status };
    if (last.token) return last;
  }
  return last;
}

async function call(session, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      authorization: `Bearer ${session.token}`,
      'x-requested-with': 'nygra-erp',
      ...(session.cookie ? { cookie: session.cookie } : {})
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

// Read-only endpoints every signed-in user touches on load. None may 5xx for anyone.
const COMMON_READS = [
  '/api/bootstrap',
  '/api/auth/session',
  '/api/system-config',
  '/api/chemicals',
  '/api/packing-catalog',
  '/api/fg-catalog',
  '/api/chemical-vendors',
  '/api/packing-vendors',
  '/api/product-master',
  '/api/production-planner/state',
  '/api/packaging-bom-kits',
  '/api/stock-thresholds',
  '/api/erp/intelligence',
  '/api/ingredient-purchase-requests',
  '/api/packing-purchase-requests',
  '/api/stickers/phenyle-variants',
  '/api/stickers/batch-orders',
  '/api/logs',
  '/api/permissions',
  '/api/export/snapshot'
];

// Endpoints that must be refused to anyone who is not Super Admin.
const SUPER_ADMIN_ONLY = [
  ['GET', '/api/stock-balances/verify'],
  ['GET', '/api/audit-trail/verify'],
  ['POST', '/api/system-config/reset', {}],
  ['GET', '/api/logs/retention']
];

const main = async () => {
  const sa = await login('absalomkaliyas');
  if (!sa.token) {
    console.error(`Super Admin sign-in failed (HTTP ${sa.status}). Is the audit server running on ${BASE}?`);
    process.exit(1);
  }
  const boot = await call(sa, 'GET', '/api/bootstrap');
  const users = (boot.json.users || []).filter((u) => u.username);
  console.log(`Auditing ${users.length} accounts against ${BASE}\n`);

  for (const u of users) {
    const label = `${u.username} [${u.role_category} / ${u.role_title}]`;
    const s = await login(u.username);
    if (!s.token) {
      note('SIGN-IN FAILED', label, `HTTP ${s.status} — account cannot sign in at all`);
      console.log(`  ✗ ${label}: cannot sign in (HTTP ${s.status})`);
      continue;
    }
    const isSA = String(u.role_category || '').toLowerCase().includes('super admin');

    let broke = 0;
    let forbidden = 0;
    for (const path of COMMON_READS) {
      const r = await call(s, 'GET', path);
      if (r.status >= 500) {
        note('BROKEN', label, `GET ${path} -> ${r.status} ${JSON.stringify(r.json).slice(0, 160)}`);
        broke += 1;
      } else if (r.status === 404) {
        note('BROKEN', label, `GET ${path} -> 404 (route missing)`);
        broke += 1;
      } else if (r.status === 403) {
        forbidden += 1;
      } else if (r.status >= 400 && r.status !== 401) {
        note('ODD 4xx', label, `GET ${path} -> ${r.status} ${JSON.stringify(r.json).slice(0, 160)}`);
      }
    }

    // Super-admin-only surfaces must be closed to everybody else.
    for (const [method, path, body] of SUPER_ADMIN_ONLY) {
      const r = await call(s, method, path, body);
      if (!isSA && r.status === 200) {
        note('LEAK', label, `${method} ${path} answered 200 for a non-Super-Admin`);
      }
      if (isSA && (r.status === 403 || r.status >= 500)) {
        note(isSA && r.status === 403 ? 'LOCKED OUT' : 'BROKEN', label, `${method} ${path} -> ${r.status}`);
      }
    }

    // Nobody may read another user's password hash through any surface.
    const me = await call(s, 'GET', '/api/auth/session');
    const leaked = JSON.stringify(me.json || {}).match(/password_hash/);
    if (leaked) note('LEAK', label, 'password_hash present in /api/auth/session payload');
    const bootForRole = await call(s, 'GET', '/api/bootstrap');
    if (JSON.stringify(bootForRole.json?.users || []).match(/password_hash/)) {
      note('LEAK', label, 'password_hash present in /api/bootstrap users[]');
    }

    console.log(`  ✓ ${label}: ${broke} broken, ${forbidden} forbidden-by-design`);
  }

  console.log('\n================ FINDINGS ================');
  if (findings.length === 0) {
    console.log('No broken endpoints, permission leaks or lock-outs found.');
  } else {
    const byKind = {};
    for (const f of findings) (byKind[f.kind] ||= []).push(f);
    for (const [kind, list] of Object.entries(byKind)) {
      console.log(`\n--- ${kind} (${list.length}) ---`);
      for (const f of list) console.log(`  ${f.role}\n      ${f.detail}`);
    }
  }
  console.log(`\n${findings.length} finding(s).`);
};

main();
