// Super Admin deletion: mutual confirmation (two-step approval).
//
// Usage: node scripts/tests/admin_deletion.test.mjs <baseUrl> <password> <dbPath>
// Run against a scratch server with a fresh database (all seed accounts share <password>).
// <dbPath> is that server's SQLite file; it is used only to fast-forward one request's expiry.

import { DatabaseSync } from 'node:sqlite';
import { registerAuditFunctions } from '../../server/auditTrail.js';

const BASE = process.argv[2] || 'http://127.0.0.1:3001';
const PW = process.argv[3];
const DB_PATH = process.argv[4];
if (!PW || !DB_PATH) {
  console.error('usage: admin_deletion.test.mjs <baseUrl> <password> <dbPath>');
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
async function loginRaw(identifier, password) {
  const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: H, body: JSON.stringify({ identifier, password }) });
  return { status: r.status, token: (await r.json().catch(() => ({}))).accessToken };
}
const login = async (u, pw = PW) => (await loginRaw(u, pw)).token;
async function call(t, method, path, body, extraHeaders = {}) {
  const r = await fetch(BASE + path, {
    method,
    headers: { ...H, ...extraHeaders, authorization: `Bearer ${t}` },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}
const SA2_PW = 'Second-Admin-Pw-2026!';
const SA3_PW = 'Third-Admin-Pw-2026!';

const sa1 = await login('absalomkaliyas');
check('SA1 signs in', Boolean(sa1));

// Two more Super Admins
const mk = async (name, phone, username, password) =>
  call(sa1, 'POST', '/api/users', { full_name: name, phone, username, password, role_title: 'Super Admin', role_category: 'Super Admin', unit_id: 'U-EXEC', unit_name: 'Corporate Executive HQ' });
const c2 = await mk('Second Admin', '9000000201', 'secondadmin', SA2_PW);
const c3 = await mk('Third Admin', '9000000301', 'thirdadmin', SA3_PW);
check('create SA2 + SA3', c2.status === 200 && c3.status === 200, `${c2.status} ${c3.status} ${c2.json.error || ''}`);
const SA2 = c2.json.id;
const SA3 = c3.json.id;
let sa2 = await login('secondadmin', SA2_PW);
const sa3 = await login('thirdadmin', SA3_PW);
check('SA2 + SA3 sign in', Boolean(sa2 && sa3));

// --- Interception & invalid requests
const staff = await login('manoj');
const s1 = await call(staff, 'DELETE', `/api/users/${SA2}`);
check('non-Super-Admin cannot delete a Super Admin', s1.status === 403, String(s1.status));
const self = await call(sa1, 'DELETE', '/api/users/USR-01');
check('cannot request deletion of own account', self.status === 400 && self.json.code === 'SELF_DELETION', JSON.stringify(self.json));

const r1 = await call(sa1, 'DELETE', `/api/users/${SA2}`, { reason: 'Left the company' });
check('DELETE on a Super Admin creates a pending request (202)', r1.status === 202 && r1.json.pending === true && r1.json.request?.status === 'pending');
check(
  'requester sees the confirmation message',
  r1.json.message === 'A deletion confirmation request has been sent to Second Admin. The account will only be deleted once they approve it.',
  r1.json.message
);
const req1 = r1.json.request?.id;
// (signing in again revokes that account's older sessions, so keep the fresh token)
sa2 = await login('secondadmin', SA2_PW);
check('target is NOT deleted yet: SA2 can still sign in', Boolean(sa2));
check('expires about 48h after creation', Math.abs(new Date(r1.json.request.expires_at) - new Date(r1.json.request.created_at) - 48 * 3600e3) < 5000);

const dup1 = await call(sa1, 'DELETE', `/api/users/${SA2}`);
const dup3 = await call(sa3, 'POST', '/api/admin-deletion-requests', { target_admin_id: SA2 });
check('no duplicate pending request (same requester)', dup1.status === 409 && dup1.json.code === 'REQUEST_ALREADY_PENDING');
check('no duplicate pending request (other requester)', dup3.status === 409 && dup3.json.code === 'REQUEST_ALREADY_PENDING');

const own = await call(sa1, 'POST', `/api/admin-deletion-requests/${req1}/approve`, { password: PW });
check('requester cannot approve on behalf of the target', own.status === 403 && own.json.code === 'NOT_TARGET');
const own3 = await call(sa3, 'POST', `/api/admin-deletion-requests/${req1}/reject`, {});
check('a third Super Admin cannot reject it either', own3.status === 403);
const hj = await call(sa1, 'POST', `/api/admin-deletion-requests/${req1}/approve`, { password: SA2_PW }, { 'x-actor-user-id': SA2 });
check('Hyper Jump into the target cannot approve', hj.status === 403 && hj.json.code === 'FORBIDDEN_WHILE_IMPERSONATING', JSON.stringify(hj.json));

// --- Takeover bypasses are closed
const pw1 = await call(sa1, 'POST', `/api/users/${SA2}/password`, { new_password: 'Takeover-Pw-2026!' });
check("cannot reset another Super Admin's password (password route)", pw1.status === 403, String(pw1.status));
const pw2 = await call(sa1, 'PUT', `/api/users/${SA2}`, { full_name: 'Second Admin', new_password: 'Takeover-Pw-2026!' });
check("cannot reset another Super Admin's password (profile edit)", pw2.status === 403, String(pw2.status));
const demote = await call(sa1, 'PUT', `/api/users/${SA2}`, { full_name: 'Second Admin', role_title: 'Sales Executive', role_category: 'Sales' });
check('cannot demote another Super Admin (then delete directly)', demote.status === 403, String(demote.status));
const vault = await call(sa1, 'GET', `/api/users/${SA2}/credential`);
check("cannot read another Super Admin's stored password", vault.status === 403, String(vault.status));
const phone = await call(sa1, 'PUT', `/api/users/${SA2}`, { full_name: 'Second Admin', place: 'Calicut HQ' });
check('profile edits of another Super Admin are refused (peer accounts are read-only)', phone.status === 403, String(phone.status));
// An admin-side profile edit can end the target's current session; sign in afresh.
sa2 = await login('secondadmin', SA2_PW);
const ownPw = await call(sa2, 'POST', `/api/users/${SA2}/password`, { current_password: SA2_PW, new_password: SA2_PW + 'x' });
check('a Super Admin can still change their own password', ownPw.status === 200, String(ownPw.status));
sa2 = await login('secondadmin', SA2_PW + 'x');
const back = await call(sa2, 'POST', `/api/users/${SA2}/password`, { current_password: SA2_PW + 'x', new_password: SA2_PW });
sa2 = await login('secondadmin', SA2_PW);
check('password restored for the rest of the test', back.status === 200 && Boolean(sa2));

// --- Target view, wrong password, reject
const inbox = await call(sa2, 'GET', '/api/admin-deletion-requests');
const inc = inbox.json.incoming || [];
check('target sees the pending request with requester, time and reason', inc.length === 1 && inc[0].requester_name === 'Absalom K Aliyas' && inc[0].reason === 'Left the company' && inc[0].created_at);
const bad = await call(sa2, 'POST', `/api/admin-deletion-requests/${req1}/approve`, { password: 'wrong-password' });
check('approval needs the correct password (re-authentication)', bad.status === 400 && bad.json.code === 'BAD_PASSWORD', bad.json.error);
const nopw = await call(sa2, 'POST', `/api/admin-deletion-requests/${req1}/approve`, {});
check('approval without a password is refused', nopw.status === 400, String(nopw.status));
const rej = await call(sa2, 'POST', `/api/admin-deletion-requests/${req1}/reject`, { note: 'Still needed' });
check('target rejects the request', rej.status === 200 && rej.json.request?.status === 'rejected');
const out1 = await call(sa1, 'GET', '/api/admin-deletion-requests');
check('requester is notified (outgoing shows rejected + note)', out1.json.outgoing?.[0]?.status === 'rejected' && out1.json.outgoing?.[0]?.decision_note === 'Still needed');
const afterRej = await call(sa2, 'POST', `/api/admin-deletion-requests/${req1}/approve`, { password: SA2_PW });
check('a rejected request can no longer be approved', afterRej.status === 409 && afterRej.json.code === 'REQUEST_NOT_PENDING');

// --- Cancel by requester only
const r2 = await call(sa1, 'POST', '/api/admin-deletion-requests', { target_admin_id: SA2, reason: 'Retry' });
check('a new request is allowed once the previous one is closed', r2.status === 202);
const cx3 = await call(sa3, 'POST', `/api/admin-deletion-requests/${r2.json.request?.id}/cancel`, {});
check('only the requester can cancel', cx3.status === 403);
const cx1 = await call(sa1, 'POST', `/api/admin-deletion-requests/${r2.json.request?.id}/cancel`, {});
check('requester cancels', cx1.status === 200);

// --- Expiry
const r3 = await call(sa3, 'POST', '/api/admin-deletion-requests', { target_admin_id: SA2 });
const dbh = new DatabaseSync(DB_PATH);
registerAuditFunctions(dbh); // admin_deletion_requests is under the hash-chained audit trail
dbh.prepare('UPDATE admin_deletion_requests SET expires_at = ? WHERE id = ?').run(new Date(Date.now() - 1000).toISOString(), r3.json.request?.id);
dbh.close();
const exp = await call(sa2, 'POST', `/api/admin-deletion-requests/${r3.json.request?.id}/approve`, { password: SA2_PW });
check('an expired request cannot be approved', exp.status === 409, JSON.stringify(exp.json));
const out3 = await call(sa3, 'GET', '/api/admin-deletion-requests');
check('expired request shows status "expired"', out3.json.outgoing?.[0]?.status === 'expired');
sa2 = await login('secondadmin', SA2_PW);
check('SA2 still exists after expiry', Boolean(sa2));

// --- Approval
const r4 = await call(sa1, 'DELETE', `/api/users/${SA2}`, { reason: 'Final' });
const app4 = await call(sa2, 'POST', `/api/admin-deletion-requests/${r4.json.request?.id}/approve`, { password: SA2_PW });
check('target approves with password: account deleted + logged out', app4.status === 200 && app4.json.deleted === true && app4.json.logged_out === true, JSON.stringify(app4.json));
const oldToken = await call(sa2, 'GET', '/api/admin-deletion-requests');
check("deleted admin's existing session is revoked", oldToken.status === 401, String(oldToken.status));
const relog = await loginRaw('secondadmin', SA2_PW);
check('deleted admin can no longer sign in (same error as unknown user)', relog.status === 401 && !relog.token, String(relog.status));
const boot = await call(sa1, 'GET', '/api/bootstrap');
check('deleted admin no longer listed in users', !(boot.json.users || []).some((u) => u.id === SA2));
const again = await call(sa1, 'DELETE', `/api/users/${SA2}`);
check('deleted account cannot be targeted again', again.status === 404);
const hj2 = await call(sa1, 'GET', '/api/admin-deletion-requests', null, { 'x-actor-user-id': SA2 });
check('Hyper Jump into a deleted account does nothing', hj2.status === 200 && hj2.json.success === true);
const dbr = new DatabaseSync(DB_PATH, { readOnly: true });
const row = dbr.prepare('SELECT deleted_at, deleted_by, is_active FROM users WHERE id = ?').get(SA2);
check('soft delete: row kept with deleted_at / deleted_by', Boolean(row?.deleted_at) && row?.deleted_by === 'USR-01' && row?.is_active === 0);
const tomb = dbr.prepare('SELECT username FROM users WHERE id = ?').get(SA2);
check('username released (tombstone, never empty)', /^deleted-/.test(String(tomb?.username || '')), tomb?.username);
const auditDel = dbr.prepare("SELECT detail FROM admin_deletion_audit_log WHERE event = 'ACCOUNT_DELETED' AND target_admin_id = ?").get(SA2);
check('audit keeps the original username', /"secondadmin"/.test(String(auditDel?.detail || '')), auditDel?.detail);
const reuse = await call(sa1, 'POST', '/api/users', { full_name: 'Reuse Check', phone: '9000000209', username: 'secondadmin', password: SA2_PW, role_title: 'Store Assistant', role_category: 'Production Team', unit_id: 'U-EXEC', unit_name: 'Corporate Executive HQ' });
check("the deleted admin's username can be given to a new account", reuse.status === 200, `${reuse.status} ${JSON.stringify(reuse.json)}`);
if (reuse.json?.id) await call(sa1, 'DELETE', `/api/users/${reuse.json.id}`);

// --- Requester no longer valid
const r5 = await call(sa3, 'POST', '/api/admin-deletion-requests', { target_admin_id: 'USR-01' });
const r6 = await call(sa1, 'POST', '/api/admin-deletion-requests', { target_admin_id: SA3 });
check('two cross requests created', r5.status === 202 && r6.status === 202);
const a6 = await call(sa3, 'POST', `/api/admin-deletion-requests/${r6.json.request?.id}/approve`, { password: SA3_PW });
check('SA3 approves their own deletion', a6.status === 200);
const lastCheck = await call(sa1, 'GET', '/api/admin-deletion-requests');
const a5 = await call(sa1, 'POST', `/api/admin-deletion-requests/${r5.json.request?.id}/approve`, { password: PW });
// Cancelled eagerly when its requester was deleted (REQUEST_NOT_PENDING); REQUESTER_INVALID is the
// in-transaction fallback. Either way: cancelled, never executed.
check('request raised by a now-deleted admin is cancelled, not executed', a5.status === 409 && (a5.json.code === 'REQUESTER_INVALID' || (a5.json.code === 'REQUEST_NOT_PENDING' && a5.json.request?.status === 'cancelled')), JSON.stringify(a5.json));
check('remaining Super Admin is unaffected', lastCheck.status === 200);
const solo = await call(sa1, 'POST', '/api/admin-deletion-requests', { target_admin_id: SA3, reason: 'again' });
check('deleted admin cannot be targeted', solo.status === 404, `${solo.status} ${JSON.stringify(solo.json)}`);

// --- Brute force
const c4 = await mk('Fourth Admin', '9000000401', 'fourthadmin', SA2_PW);
const sa4 = await login('fourthadmin', SA2_PW);
const r7 = await call(sa1, 'POST', '/api/admin-deletion-requests', { target_admin_id: c4.json.id });
let last = null;
for (let i = 0; i < 5; i += 1) last = await call(sa4, 'POST', `/api/admin-deletion-requests/${r7.json.request?.id}/approve`, { password: `nope-${i}` });
check('5 wrong passwords cancel the request', last.status === 409 && last.json.code === 'TOO_MANY_ATTEMPTS', JSON.stringify(last.json));
check('fourth admin still exists after brute-force attempts', Boolean(await login('fourthadmin', SA2_PW)));

// --- Audit trail
const audit = await call(sa1, 'GET', '/api/admin-deletion-requests/audit');
const events = new Set((audit.json.events || []).map((e) => e.event));
for (const ev of ['REQUEST_CREATED', 'REQUEST_REJECTED', 'REQUEST_CANCELLED', 'REQUEST_EXPIRED', 'APPROVAL_PASSWORD_FAILED', 'REQUEST_APPROVED', 'ACCOUNT_DELETED', 'APPROVAL_FORBIDDEN', 'REQUEST_CANCELLED_PASSWORD_LIMIT']) {
  check(`audit trail records ${ev}`, events.has(ev));
}
const nonSaAudit = await call(staff, 'GET', '/api/admin-deletion-requests/audit');
check('audit trail is Super Admin only', nonSaAudit.status === 403);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
