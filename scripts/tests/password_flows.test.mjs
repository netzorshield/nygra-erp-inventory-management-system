// End-to-end checks for every way a password is set, and that sign-in agrees with each one.
//
// Usage: node scripts/tests/password_flows.test.mjs <baseUrl> <superAdminPassword>
// Run against a scratch server started with CREDENTIAL_VAULT_KEY set (fresh database).
// It changes the Super Admin's password, so never point it at a live system.

const BASE = process.argv[2] || 'http://127.0.0.1:3001';
const ADMIN_PW = process.argv[3];
if (!ADMIN_PW) {
  console.error('usage: password_flows.test.mjs <baseUrl> <superAdminPassword>');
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

async function login(identifier, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...CSRF },
    body: JSON.stringify({ identifier, password })
  });
  const cookie = (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  const json = await res.json().catch(() => ({}));
  return json.accessToken ? { token: json.accessToken, user: json.user, cookie } : null;
}

async function call(session, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...CSRF, authorization: `Bearer ${session.token}` },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

async function refresh(session) {
  const res = await fetch(`${BASE}/api/auth/refresh`, {
    method: 'POST',
    headers: { cookie: session.cookie, 'content-type': 'application/json', ...CSRF }
  });
  // The refresh cookie rotates on every use, exactly as in a browser; keep the new one,
  // because presenting a used one again is treated as token theft.
  const rotated = (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  const json = await res.json().catch(() => ({}));
  return json.accessToken ? { ...session, token: json.accessToken, cookie: rotated || session.cookie } : null;
}

const shown = async (session, id) => (await call(session, 'GET', `/api/users/${id}/credential`)).json.password;

let admin = await login('absalomkaliyas', ADMIN_PW);
check('Super Admin signs in', !!admin);
if (!admin) process.exit(1);
const ADMIN_ID = admin.user.id;

// --- Add User ------------------------------------------------------------------
const base = { phone: '9000000077', role_title: 'Godown In-Charge', role_category: 'In-Charge' };
let r = await call(admin, 'POST', '/api/users', { ...base, full_name: 'Pw Space', username: 'pwspace', password: 'Has-Space-1 ' });
check('Add User refuses a trailing space', r.status === 400 && /space/i.test(r.json.error || ''), r.json.error);
r = await call(admin, 'POST', '/api/users', { ...base, full_name: 'Pw Short', username: 'pwshort', password: 'abc' });
check('Add User refuses a short password', r.status === 400, r.json.error);
r = await call(admin, 'POST', '/api/users', { ...base, full_name: 'Pw Long', username: 'pwlong', password: 'x'.repeat(129) });
check('Add User refuses an over-long password', r.status === 400, r.json.error);
r = await call(admin, 'POST', '/api/users', { ...base, full_name: 'Pw Tester', username: 'pwtester', password: 'Init-Pass-111' });
check('Add User creates the account', r.status < 300, r.json.error);
const uid = r.json.id || r.json.user?.id;
check('new user signs in with the created password', !!(await login('pwtester', 'Init-Pass-111')));
check('Show current password returns the created password', (await shown(admin, uid)) === 'Init-Pass-111');

// --- Super Admin resets someone else (Set password panel) ------------------------
r = await call(admin, 'POST', `/api/users/${uid}/password`, { new_password: ' Lead-Space-2' });
check('Set password refuses a leading space', r.status === 400 && /space/i.test(r.json.error || ''), r.json.error);
r = await call(admin, 'POST', `/api/users/${uid}/password`, { new_password: 'Reset-Pass-222' });
check('Set password resets another user', r.status === 200, r.json.error);
check('reset password signs in', !!(await login('pwtester', 'Reset-Pass-222')));
check('old password is refused after reset', !(await login('pwtester', 'Init-Pass-111')));
check('Show current password returns the reset password', (await shown(admin, uid)) === 'Reset-Pass-222');
check('a stray space typed at sign-in is forgiven', !!(await login('pwtester', 'Reset-Pass-222 ')));
check('a wrong password is still refused', !(await login('pwtester', 'Reset-Pass-22')));

// --- Super Admin resets someone else (Edit Profile form) --------------------------
const users = (await call(admin, 'GET', '/api/bootstrap')).json.users || [];
const target = users.find((u) => u.id === uid);
r = await call(admin, 'PUT', `/api/users/${uid}`, { ...target, new_password: 'Edit-Pass-333' });
check('Edit Profile resets another user', r.status === 200, r.json.error);
check('Edit Profile password signs in', !!(await login('pwtester', 'Edit-Pass-333')));
check('Show current password returns the Edit Profile password', (await shown(admin, uid)) === 'Edit-Pass-333');

// --- Super Admin changes their OWN password ------------------------------------
r = await call(admin, 'POST', `/api/users/${ADMIN_ID}/password`, { new_password: 'Admin-New-444' });
check('own change without the current password is refused', r.status === 400, r.json.error);
r = await call(admin, 'POST', `/api/users/${ADMIN_ID}/password`, { current_password: 'wrong-one', new_password: 'Admin-New-444' });
check('own change with a wrong current password is refused', r.status === 400, r.json.error);
r = await call(admin, 'POST', `/api/users/${ADMIN_ID}/password`, { current_password: ADMIN_PW, new_password: 'Admin-New-444' });
check('own change with the current password succeeds', r.status === 200, r.json.error);
admin = await refresh(admin);
check('this device stays signed in after changing its own password', !!admin);
check('Show current password returns the new own password', admin && (await shown(admin, ADMIN_ID)) === 'Admin-New-444');
check('new own password signs in', !!(await login('absalomkaliyas', 'Admin-New-444')));
check('previous own password is refused', !(await login('absalomkaliyas', ADMIN_PW)));

// --- Own change through Edit Profile / My Profile (PUT) ---------------------------
const me = ((await call(admin, 'GET', '/api/bootstrap')).json.users || []).find((u) => u.id === ADMIN_ID);
r = await call(admin, 'PUT', `/api/users/${ADMIN_ID}`, { ...me, new_password: 'Admin-Put-555' });
check('own Edit Profile change without the current password is refused', r.status === 400, r.json.error);
r = await call(admin, 'PUT', `/api/users/${ADMIN_ID}`, {
  ...me,
  new_password: 'Admin-Put-555',
  current_password: 'Admin-New-444',
  require_current_password: true
});
check('own Edit Profile change with the current password succeeds', r.status === 200, r.json.error);
admin = await refresh(admin);
check('this device stays signed in after the Edit Profile change', !!admin);
check('Edit Profile own password signs in', !!(await login('absalomkaliyas', 'Admin-Put-555')));
check('Show current password returns the Edit Profile own password', admin && (await shown(admin, ADMIN_ID)) === 'Admin-Put-555');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
