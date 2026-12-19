// Super Admin deletion workflow: adversarial / concurrency / integrity checks.
//
// Usage: node scripts/tests/admin_deletion_hardening.test.mjs <baseUrl> <password> <dbPath>
// Run against a scratch server with a FRESH database (seed accounts share <password>).
// <dbPath> is that server's SQLite file: used to fast-forward one expiry and to prove the
// audit log cannot be rewritten even with direct database access.

import { DatabaseSync } from 'node:sqlite';
import { registerAuditFunctions, verifyAuditChain } from '../../server/auditTrail.js';

const BASE = process.argv[2] || 'http://127.0.0.1:3001';
const PW = process.argv[3];
const DB_PATH = process.argv[4];
if (!PW || !DB_PATH) {
  console.error('usage: admin_deletion_hardening.test.mjs <baseUrl> <password> <dbPath>');
  process.exit(2);
}
let passed = 0;
let failed = 0;
const check = (name, cond, extra = '') => {
  if (cond) passed += 1;
  else failed += 1;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra && !cond ? ` — ${extra}` : ''}`);
};
const H = { 'content-type': 'application/json', 'x-requested-with': 'nygra-erp' };
async function loginFull(identifier, password) {
  const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: H, body: JSON.stringify({ identifier, password }) });
  const json = await r.json().catch(() => ({}));
  const cookie = (r.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).find((c) => c.startsWith('nygra_rt=')) || '';
  return { status: r.status, token: json.accessToken, cookie };
}
const login = async (u, pw = PW) => (await loginFull(u, pw)).token;
async function call(t, method, path, body, extraHeaders = {}) {
  const r = await fetch(BASE + path, {
    method,
    headers: { ...H, ...extraHeaders, ...(t ? { authorization: `Bearer ${t}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}
const db = new DatabaseSync(DB_PATH);
registerAuditFunctions(db);
const reqRow = (id) => db.prepare('SELECT * FROM admin_deletion_requests WHERE id = ?').get(id);
const userRow = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
const activeSuperAdmins = async (t) => {
  const b = await call(t, 'GET', '/api/bootstrap');
  return (b.json.users || []).filter((u) => u.id === 'USR-01' || /super admin|managing director/i.test(`${u.role_title} ${u.role_category}`));
};

let sa1 = await login('absalomkaliyas');
check('SA1 signs in', Boolean(sa1));
const pwOf = {};
async function mkSA(n) {
  const username = `hardadmin${n}`;
  const pw = `Hard-Admin-${n}-Pw-2026!`;
  const r = await call(sa1, 'POST', '/api/users', {
    full_name: `Hard Admin ${n}`, phone: `90000011${String(n).padStart(2, '0')}`, username, password: pw,
    role_title: 'Super Admin', role_category: 'Super Admin', unit_id: 'U-EXEC', unit_name: 'Corporate Executive HQ'
  });
  pwOf[r.json.id] = pw;
  return { id: r.json.id, username, pw, status: r.status };
}
const A2 = await mkSA(2);
const A3 = await mkSA(3);
const A4 = await mkSA(4);
const A5 = await mkSA(5);
const A6 = await mkSA(6);
check('five extra Super Admins created', [A2, A3, A4, A5, A6].every((a) => a.status === 200 && a.id));
sa1 = await login('absalomkaliyas'); // creating users may bump SA1's token version
const tok = {};
for (const a of [A2, A3, A4, A5, A6]) tok[a.id] = await login(a.username, a.pw);

// ---------------------------------------------------------------- 1. concurrency on create
const burst = await Promise.all(
  Array.from({ length: 12 }, (_, i) => call(sa1, 'POST', '/api/admin-deletion-requests', { target_admin_id: A2.id, reason: `burst ${i}` }))
);
const created = burst.filter((r) => r.status === 202);
check('12 simultaneous requests for one target -> exactly one created', created.length === 1, burst.map((r) => r.status).join(','));
check('the other 11 get 409 REQUEST_ALREADY_PENDING', burst.filter((r) => r.status === 409 && r.json.code === 'REQUEST_ALREADY_PENDING').length === 11);
check('database holds exactly one pending request for the target', db.prepare("SELECT COUNT(*) c FROM admin_deletion_requests WHERE target_admin_id = ? AND status = 'pending'").get(A2.id).c === 1);
await call(sa1, 'POST', `/api/admin-deletion-requests/${created[0].json.request.id}/cancel`, {});

// ---------------------------------------------------------------- 2. no stale replay after withdraw
const same = { target_admin_id: A2.id, reason: 'same body' };
const s1 = await call(sa1, 'POST', '/api/admin-deletion-requests', same);
const sc = await call(sa1, 'POST', `/api/admin-deletion-requests/${s1.json.request?.id}/cancel`, {});
const s2 = await call(sa1, 'POST', '/api/admin-deletion-requests', same);
check('withdraw then re-send the same request at once -> a NEW pending request (no stale replay)',
  s1.status === 202 && sc.status === 200 && s2.status === 202 && s2.json.request?.id !== s1.json.request?.id && reqRow(s2.json.request?.id)?.status === 'pending',
  `${s1.status} ${sc.status} ${s2.status}`);

// ---------------------------------------------------------------- 3. parallel wrong passwords
const pid = s2.json.request.id;
const wrong = await Promise.all(Array.from({ length: 5 }, () => call(tok[A2.id], 'POST', `/api/admin-deletion-requests/${pid}/approve`, { password: 'nope-nope' })));
check('5 parallel wrong passwords are all counted (no lost increments)', reqRow(pid).failed_attempts === 5, `failed_attempts=${reqRow(pid).failed_attempts}`);
check('... and the request is cancelled after the 5th', reqRow(pid).status === 'cancelled' && wrong.some((r) => r.json.code === 'TOO_MANY_ATTEMPTS'));
check('the target account was NOT deleted', !userRow(A2.id).deleted_at);

// ---------------------------------------------------------------- 4. account-wide lockout across requests
const l1 = await call(sa1, 'POST', '/api/admin-deletion-requests', { target_admin_id: A2.id, reason: 'round 2' });
for (let i = 0; i < 5; i += 1) await call(tok[A2.id], 'POST', `/api/admin-deletion-requests/${l1.json.request.id}/approve`, { password: `wrong-${i}` });
const l2 = await call(sa1, 'POST', '/api/admin-deletion-requests', { target_admin_id: A2.id, reason: 'round 3' });
const locked = await call(tok[A2.id], 'POST', `/api/admin-deletion-requests/${l2.json.request.id}/approve`, { password: A2.pw });
check('after 10 failures in 24h, even the CORRECT password is refused (no endless guessing via new requests)', locked.status === 429 && locked.json.code === 'APPROVAL_LOCKED', JSON.stringify(locked.json));
check('... and the account still exists', !userRow(A2.id).deleted_at);
await call(sa1, 'POST', `/api/admin-deletion-requests/${l2.json.request.id}/cancel`, {});

// ---------------------------------------------------------------- 5. only the target decides
const t3 = await call(sa1, 'POST', '/api/admin-deletion-requests', { target_admin_id: A3.id, reason: 'authz' });
const t3id = t3.json.request.id;
const byRequester = await call(sa1, 'POST', `/api/admin-deletion-requests/${t3id}/approve`, { password: PW });
check('requester approving -> 403 NOT_TARGET (even with their own valid password)', byRequester.status === 403 && byRequester.json.code === 'NOT_TARGET');
const byOther = await call(tok[A4.id], 'POST', `/api/admin-deletion-requests/${t3id}/approve`, { password: A4.pw });
check('another Super Admin approving -> 403', byOther.status === 403);
const rejOther = await call(tok[A4.id], 'POST', `/api/admin-deletion-requests/${t3id}/reject`, {});
check('another Super Admin rejecting -> 403', rejOther.status === 403);
const canOther = await call(tok[A4.id], 'POST', `/api/admin-deletion-requests/${t3id}/cancel`, {});
check('another Super Admin withdrawing -> 403', canOther.status === 403);
const canTarget = await call(tok[A3.id], 'POST', `/api/admin-deletion-requests/${t3id}/cancel`, {});
check('the target cannot "withdraw" (only reject) -> 403', canTarget.status === 403);
const noPw = await call(tok[A3.id], 'POST', `/api/admin-deletion-requests/${t3id}/approve`, {});
check('approval without a password is refused by the server', noPw.status === 400 && reqRow(t3id).status === 'pending');
const staff = await login('manoj');
const staffTry = await call(staff, 'POST', `/api/admin-deletion-requests/${t3id}/approve`, { password: PW });
check('a non-Super-Admin hitting approve -> 403', staffTry.status === 403);
const staffDel = await call(staff, 'DELETE', `/api/users/${A3.id}`);
check('a non-Super-Admin cannot DELETE a Super Admin', staffDel.status === 403 && !userRow(A3.id).deleted_at);

// ---------------------------------------------------------------- 6. expiry
db.prepare("UPDATE admin_deletion_requests SET expires_at = '2000-01-01T00:00:00.000Z' WHERE id = ?").run(t3id);
const exp = await call(tok[A3.id], 'POST', `/api/admin-deletion-requests/${t3id}/approve`, { password: A3.pw });
check('approving an expired request -> 409 REQUEST_EXPIRED with a clear message', exp.status === 409 && exp.json.code === 'REQUEST_EXPIRED' && /expired/i.test(exp.json.error), JSON.stringify(exp.json));
check('... status is now "expired" and nothing was deleted', reqRow(t3id).status === 'expired' && !userRow(A3.id).deleted_at);

// ---------------------------------------------------------------- 7. demotion bypass
const pend = await call(sa1, 'POST', '/api/admin-deletion-requests', { target_admin_id: A3.id, reason: 'before demotion' });
const demoteOther = await call(sa1, 'PUT', `/api/users/${A3.id}`, { role_title: 'Store Assistant', role_category: 'Production Team' });
check('demoting ANOTHER Super Admin is refused', demoteOther.status === 403);
const demoteNoPw = await call(tok[A3.id], 'PUT', `/api/users/${A3.id}`, { role_title: 'Store Assistant', role_category: 'Production Team' });
check('removing your OWN Super Admin role needs your password (stolen-session demote-then-delete)', demoteNoPw.status === 400 && demoteNoPw.json.code === 'CURRENT_PASSWORD_REQUIRED', JSON.stringify(demoteNoPw.json));
const demoteOk = await call(tok[A3.id], 'PUT', `/api/users/${A3.id}`, { role_title: 'Store Assistant', role_category: 'Production Team', current_password: A3.pw });
check('... with the password it works', demoteOk.status === 200);
check('... and the pending request involving them is cancelled automatically', reqRow(pend.json.request.id).status === 'cancelled');

// ---------------------------------------------------------------- 8. deletion revokes EVERYTHING
const a5before = await loginFull(A5.username, A5.pw); // fresh session: access token + refresh cookie
const r5 = await fetch(`${BASE}/api/auth/refresh`, { method: 'POST', headers: { ...H, cookie: a5before.cookie } });
const r5json = await r5.json().catch(() => ({}));
const a5cookie2 = (r5.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).find((c) => c.startsWith('nygra_rt=')) || '';
check('sanity: refresh works before deletion', r5.status === 200 && Boolean(a5cookie2));
const a5token = r5json.accessToken || a5before.token;
const ticketBefore = await call(a5token, 'POST', '/api/events/ticket', {});
check('sanity: live-sync ticket works before deletion', ticketBefore.status === 200);
// A5 also has an outgoing request of its own, and SA1 created a record we can find afterwards
const a5out = await call(a5token, 'POST', '/api/admin-deletion-requests', { target_admin_id: A4.id, reason: 'from A5' });
const grn = await call(a5token, 'POST', '/api/grns', { item_name: 'Hardening Test Chemical', received_qty: 5, material_category: 'Chemical Raw Material', uom: 'Kg' });
const del5 = await call(sa1, 'POST', '/api/admin-deletion-requests', { target_admin_id: A5.id, reason: 'revoke test' });
const ok5 = await call(a5token, 'POST', `/api/admin-deletion-requests/${del5.json.request.id}/approve`, { password: A5.pw });
check('A5 approves own deletion', ok5.status === 200 && ok5.json.deleted === true, JSON.stringify(ok5.json));
const after5 = await call(a5token, 'GET', '/api/bootstrap');
check('old access token rejected immediately', after5.status === 401);
const ref5 = await fetch(`${BASE}/api/auth/refresh`, { method: 'POST', headers: { ...H, cookie: a5cookie2 } });
check('refresh token rejected (cannot mint new access tokens)', ref5.status === 401, String(ref5.status));
const tick5 = await call(a5token, 'POST', '/api/events/ticket', {});
check('live-sync ticket refused', tick5.status === 401);
const log5 = await loginFull(A5.username, A5.pw);
check('cannot sign in again', log5.status === 401 && !log5.token);
const hj5 = await call(sa1, 'POST', '/api/hyper-jump/switch', { target_user_id: A5.id });
check('Hyper Jump into the deleted account -> 404', hj5.status === 404, String(hj5.status));
check("A5's own outgoing request was cancelled automatically", reqRow(a5out.json.request?.id)?.status === 'cancelled');
const boot = await call(sa1, 'GET', '/api/bootstrap');
check('records created by the deleted admin are intact and bootstrap still loads', boot.status === 200 && grn.status === 200 && Boolean(db.prepare('SELECT id FROM purchase_grns WHERE id = ?').get(grn.json.id)));
check('soft delete keeps the row (FK-safe) with deleted_at / deleted_by', Boolean(userRow(A5.id)?.deleted_at) && userRow(A5.id)?.deleted_by === 'USR-01');

// ---------------------------------------------------------------- 9. double-click approve
const d6 = await call(sa1, 'POST', '/api/admin-deletion-requests', { target_admin_id: A6.id, reason: 'double click' });
const dbl = await Promise.all([1, 2, 3].map(() => call(tok[A6.id], 'POST', `/api/admin-deletion-requests/${d6.json.request.id}/approve`, { password: A6.pw })));
check('3 simultaneous approvals -> exactly one succeeds', dbl.filter((r) => r.status === 200).length === 1, dbl.map((r) => r.status).join(','));
check('... exactly one ACCOUNT_DELETED audit row', db.prepare("SELECT COUNT(*) c FROM admin_deletion_audit_log WHERE event = 'ACCOUNT_DELETED' AND request_id = ?").get(d6.json.request.id).c === 1);

// ---------------------------------------------------------------- 10. mutual deletion, exactly two admins left
sa1 = await login('absalomkaliyas');
await call(tok[A2.id], 'PUT', `/api/users/${A2.id}`, { role_title: 'Store Assistant', role_category: 'Production Team', current_password: A2.pw });
let sas = await activeSuperAdmins(sa1);
check('setup: exactly two active Super Admins (SA1, A4)', sas.length === 2 && sas.some((u) => u.id === A4.id), sas.map((u) => u.id).join(','));
tok[A4.id] = await login(A4.username, A4.pw);
const m1 = await call(sa1, 'POST', '/api/admin-deletion-requests', { target_admin_id: A4.id, reason: 'mutual' });
const m2 = await call(tok[A4.id], 'POST', '/api/admin-deletion-requests', { target_admin_id: 'USR-01', reason: 'mutual' });
check('two cross requests (A->B and B->A) are both allowed to exist', m1.status === 202 && m2.status === 202);
const both = await Promise.all([
  call(tok[A4.id], 'POST', `/api/admin-deletion-requests/${m1.json.request.id}/approve`, { password: A4.pw }),
  call(sa1, 'POST', `/api/admin-deletion-requests/${m2.json.request.id}/approve`, { password: PW })
]);
check('simultaneous mutual approvals -> exactly one deletion', both.filter((r) => r.status === 200).length === 1, both.map((r) => `${r.status}:${r.json.code || ''}`).join(' '));
const remaining = db.prepare('SELECT * FROM users WHERE deleted_at IS NULL').all().filter((u) => u.id === 'USR-01' || /super admin/i.test(`${u.role_title} ${u.role_category}`));
check('the ERP is never left without a Super Admin', remaining.length === 1, remaining.map((u) => u.id).join(','));

// ---------------------------------------------------------------- 11. the last Super Admin
let last = remaining[0];
if (last.id === 'USR-01') {
  // make USR-01 removable so the last-admin guard can be exercised on an ordinary account
  sa1 = await login('absalomkaliyas');
  const A7 = await mkSA(7);
  sa1 = await login('absalomkaliyas');
  const t7 = await login(A7.username, A7.pw);
  const q = await call(t7, 'POST', '/api/admin-deletion-requests', { target_admin_id: 'USR-01', reason: 'hand over' });
  await call(sa1, 'POST', `/api/admin-deletion-requests/${q.json.request.id}/approve`, { password: PW });
  last = userRow(A7.id);
}
const lastTok = await login(last.username, pwOf[last.id]);
const lastDemote = await call(lastTok, 'PUT', `/api/users/${last.id}`, { role_title: 'Store Assistant', role_category: 'Production Team', current_password: pwOf[last.id] });
check('the last Super Admin cannot remove their own Super Admin role', lastDemote.status === 409 && lastDemote.json.code === 'LAST_SUPER_ADMIN', JSON.stringify(lastDemote.json));
const lastSelf = await call(lastTok, 'POST', '/api/admin-deletion-requests', { target_admin_id: last.id });
check('... and cannot be targeted by a deletion request', lastSelf.status === 400 || lastSelf.status === 409);

// ---------------------------------------------------------------- 12. audit integrity
let tamperUpd = false;
let tamperDel = false;
try { db.prepare("UPDATE admin_deletion_audit_log SET detail = 'tampered'").run(); } catch { tamperUpd = true; }
try { db.prepare('DELETE FROM admin_deletion_audit_log').run(); } catch { tamperDel = true; }
check('audit log cannot be modified, even directly in the database', tamperUpd);
check('audit log cannot be deleted, even directly in the database', tamperDel);
const chain = verifyAuditChain(db);
check('hash-chained audit trail verifies end to end', chain?.ok === true && chain.checked > 0, JSON.stringify(chain).slice(0, 200));
check('every request status change is in the hash-chained trail', db.prepare("SELECT COUNT(*) c FROM audit_trail WHERE table_name = 'admin_deletion_requests' AND operation = 'UPDATE'").get().c > 10);
const events = new Set(db.prepare('SELECT DISTINCT event FROM admin_deletion_audit_log').all().map((r) => r.event));
for (const ev of ['REQUEST_CREATED', 'REQUEST_REFUSED', 'REQUEST_CANCELLED', 'REQUEST_EXPIRED', 'APPROVAL_PASSWORD_FAILED', 'REQUEST_CANCELLED_PASSWORD_LIMIT', 'APPROVAL_LOCKED', 'APPROVAL_FORBIDDEN', 'REJECT_FORBIDDEN', 'CANCEL_FORBIDDEN', 'ACCESS_DENIED', 'REQUEST_APPROVED', 'ACCOUNT_DELETED', 'SUPER_ADMIN_ROLE_REMOVED']) {
  check(`audit event recorded: ${ev}`, events.has(ev));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
