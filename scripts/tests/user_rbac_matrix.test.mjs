// User Management & RBAC matrix:
//  - Super Admin -> non-Super Admin: every Create User field is editable and saved.
//  - Super Admin -> another Super Admin: every mutation refused (403) and audited.
//  - Super Admin -> self: profile edits allowed; status change refused.
//  - Non-Super Admin: own non-privileged fields only.
//  - Promotion to Super Admin applies peer protection at once.
//  - Account status Active / Inactive / Suspended; forced password change at next sign-in.
//  - Unique email / employee ID; user_management_audit_log rows (and no secrets in them).
//
// Usage: node scripts/tests/user_rbac_matrix.test.mjs <baseUrl> <password> <dbPath>
import { DatabaseSync } from 'node:sqlite';
import { registerAuditFunctions } from '../../server/auditTrail.js';

const BASE = process.argv[2] || 'http://127.0.0.1:3001';
const PW = process.argv[3];
const DB_PATH = process.argv[4];
if (!PW || !DB_PATH) { console.error('usage: user_rbac_matrix.test.mjs <baseUrl> <password> <dbPath>'); process.exit(2); }
let passed = 0; let failed = 0;
const check = (name, cond, extra = '') => { if (cond) passed += 1; else failed += 1; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra && !cond ? ` — ${extra}` : ''}`); };
const H = { 'content-type': 'application/json', 'x-requested-with': 'nygra-erp' };
const login = async (identifier, password = PW) => {
  const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: H, body: JSON.stringify({ identifier, password }) });
  const j = await r.json().catch(() => ({})); return { status: r.status, token: j.accessToken, user: j.user, json: j };
};
const call = async (t, method, path, body) => {
  const r = await fetch(BASE + path, { method, headers: { ...H, authorization: `Bearer ${t}` }, body: body !== undefined ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const db = new DatabaseSync(DB_PATH); registerAuditFunctions(db);
const row = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
const audits = (target) => db.prepare('SELECT * FROM user_management_audit_log WHERE target_user_id = ? ORDER BY id ASC').all(target);
const lastAudit = (target) => db.prepare('SELECT * FROM user_management_audit_log WHERE target_user_id = ? ORDER BY id DESC LIMIT 1').get(target);
let n = 0;
const phone = () => `98765${String(43000 + (n += 1)).padStart(5, '0')}`;
const base = { role_title: 'Main Godown FG In-Charge', role_category: 'In-Charge', unit_id: 'U-GODOWN-FG', unit_name: 'Main Godown — Finished Goods (FG)' };
const STAFF_PW = 'Matrix-Staff-Pw-2026!';

let sa = (await login('absalomkaliyas')).token;
check('Super Admin signs in', Boolean(sa));

// ------------------------------------------------------------------ 1. create with every field
const createBody = {
  ...base,
  full_name: 'Matrix Staff', phone: phone(), username: 'matrixstaff', password: STAFF_PW,
  email: 'Matrix.Staff@Example.com', employee_id: 'emp 1001', dob: '1990-05-01', country_code: 'IN +91',
  place: 'Calicut', language: 'Malayalam', marital_status: 'Married', spouse_name: 'Partner', children_count: 2,
  address: '1 Test Road', secular_edu: 'B.Com', other_edu: 'Diploma', reports_to_role: 'Godown Manager',
  independence_badge: 'Role Verified', is_special_coordinator: true, special_program: 'Audit Drive',
  bank_account_name: 'Matrix Staff', bank_account_no: '1234567890', bank_ifsc: 'SBIN0000001', bank_name: 'SBI',
  threshold_scope: 'fg', can_edit_thresholds: true
};
const created = await call(sa, 'POST', '/api/users', createBody);
check('create user with every field -> 200', created.status === 200, JSON.stringify(created.json));
const S = created.json.id;
let r0 = row(S);
check('email stored normalised (lower-case)', r0.email === 'matrix.staff@example.com', r0.email);
check('employee ID stored normalised', r0.employee_id === 'EMP1001', r0.employee_id);
check('threshold scope from the create form is kept', r0.threshold_scope === 'fg' && r0.can_edit_thresholds === 1, `${r0.threshold_scope}/${r0.can_edit_thresholds}`);
check('new account is active', r0.account_status === 'active' && r0.is_active === 1);
const createAudit = lastAudit(S);
check('creation audited (USER_CREATED, actor USR-01)', createAudit?.action === 'USER_CREATED' && createAudit.actor_id === 'USR-01' && createAudit.outcome === 'ALLOWED');
check('creation audit lists the new values, never the password', /matrix\.staff@example\.com/.test(createAudit?.changed_fields_json) && !createAudit.changed_fields_json.includes(STAFF_PW) && !/password_hash/.test(createAudit.changed_fields_json));

// validation shared with create
const badEmail = await call(sa, 'POST', '/api/users', { ...base, full_name: 'Bad Email', phone: phone(), username: 'bademail', password: STAFF_PW, email: 'not-an-email' });
check('invalid email on create -> 400', badEmail.status === 400 && /email/i.test(badEmail.json.error || ''), JSON.stringify(badEmail.json));
const dupEmail = await call(sa, 'POST', '/api/users', { ...base, full_name: 'Dup Email', phone: phone(), username: 'dupemail', password: STAFF_PW, email: 'MATRIX.staff@example.com' });
check('duplicate email (any case) on create -> 409 DUPLICATE_EMAIL', dupEmail.status === 409 && dupEmail.json.code === 'DUPLICATE_EMAIL', JSON.stringify(dupEmail.json));
const dupEmp = await call(sa, 'POST', '/api/users', { ...base, full_name: 'Dup Emp', phone: phone(), username: 'dupemp', password: STAFF_PW, employee_id: 'EMP1001' });
check('duplicate employee ID on create -> 409 DUPLICATE_EMPLOYEE_ID', dupEmp.status === 409 && dupEmp.json.code === 'DUPLICATE_EMPLOYEE_ID', JSON.stringify(dupEmp.json));

// ------------------------------------------------------------------ 2. Super Admin edits EVERY field of a non-Super Admin
const editBody = {
  full_name: 'Matrix Staff Edited', email: 'matrix.edited@example.com', phone: phone(), country_code: 'AE +971',
  place: 'Kochi', language: 'English', dob: '1991-06-02', marital_status: 'Single', spouse_name: 'N/A', children_count: 0,
  address: '2 New Road', secular_edu: 'MBA', other_edu: 'None', bank_account_name: 'M S Edited', bank_account_no: '999888777',
  bank_ifsc: 'HDFC0000002', bank_name: 'HDFC', role_title: 'Chemical Stock In-Charge', role_category: 'In-Charge',
  unit_id: 'U-GODOWN-CHEM', unit_name: 'Raw Material & Chemicals Godown', reports_to_role: 'Chemicals Stock Manager',
  independence_badge: 'Segregated Role', is_special_coordinator: false, special_program: '', employee_id: 'EMP-2002',
  threshold_scope: 'ch', can_edit_thresholds: false, username: 'matrixedited'
};
const edit = await call(sa, 'PUT', `/api/users/${S}`, editBody);
check('Super Admin edits every field of a non-Super Admin -> 200', edit.status === 200, JSON.stringify(edit.json));
const r1 = row(S);
const expect = { ...editBody, is_special_coordinator: 0, special_program: null, can_edit_thresholds: 0, employee_id: 'EMP-2002' };
const notSaved = Object.entries(expect).filter(([k, v]) => String(r1[k] ?? '') !== String(v ?? ''));
check('every edited field was saved (create = edit parity)', notSaved.length === 0, JSON.stringify(notSaved.map(([k, v]) => `${k}: ${r1[k]} != ${v}`)));
const editAudit = lastAudit(S);
const changedKeys = Object.keys(JSON.parse(editAudit?.changed_fields_json || '{}'));
check('edit audited as ROLE_CHANGED with before/after for each field', editAudit?.action === 'ROLE_CHANGED' && ['role_title', 'unit_id', 'email', 'employee_id', 'reports_to_role', 'address'].every((k) => changedKeys.includes(k)), changedKeys.join(','));
check('audit names the target role at the time of the edit', editAudit?.target_role === 'Main Godown FG In-Charge', editAudit?.target_role);
const before1 = JSON.parse(editAudit.changed_fields_json).role_title;
check('audit before/after values are right', before1?.before === 'Main Godown FG In-Charge' && before1?.after === 'Chemical Stock In-Charge');
const resave = await call(sa, 'PUT', `/api/users/${S}`, editBody);
check('re-saving an unchanged form writes no audit row', resave.status === 200 && lastAudit(S).id === editAudit.id);

// email / employee ID uniqueness on edit
const other = await call(sa, 'POST', '/api/users', { ...base, full_name: 'Other Staff', phone: phone(), username: 'otherstaff', password: STAFF_PW, email: 'other@example.com', employee_id: 'EMP-3003' });
const O = other.json.id;
const e1 = await call(sa, 'PUT', `/api/users/${O}`, { email: 'MATRIX.EDITED@example.com' });
check('editing to an email another account uses -> 409', e1.status === 409 && e1.json.code === 'DUPLICATE_EMAIL', JSON.stringify(e1.json));
const e2 = await call(sa, 'PUT', `/api/users/${O}`, { employee_id: 'emp-2002' });
check('editing to an employee ID another account uses -> 409', e2.status === 409 && e2.json.code === 'DUPLICATE_EMPLOYEE_ID', JSON.stringify(e2.json));
const e3 = await call(sa, 'PUT', `/api/users/${O}`, { children_count: -1 });
check('invalid value (negative children) on edit -> 400 (same rules as create)', e3.status === 400, JSON.stringify(e3.json));
const e4 = await call(sa, 'PUT', `/api/users/${O}`, { full_name: '   ' });
check('blank Full Name on edit -> 400', e4.status === 400, JSON.stringify(e4.json));

// ------------------------------------------------------------------ 3. Peer Super Admin protection
const PEER_PW = 'Peer-Admin-Pw-2026!';
const peerCreate = await call(sa, 'POST', '/api/users', { full_name: 'Peer Admin', phone: phone(), username: 'peeradmin', password: PEER_PW, role_title: 'Super Admin', role_category: 'Super Admin', unit_id: 'U-HQ-EXEC', unit_name: 'Headquarters & Executive Office', email: 'peer@example.com' });
check('a Super Admin can create another Super Admin', peerCreate.status === 200, JSON.stringify(peerCreate.json));
const P = peerCreate.json.id;
check('... audited as SUPER_ADMIN_CREATED', lastAudit(P)?.action === 'SUPER_ADMIN_CREATED');
check('... new Super Admin gets GLOBAL threshold scope', row(P).threshold_scope === 'GLOBAL' && row(P).can_edit_thresholds === 1);
const peerBefore = row(P);
const attempts = [
  ['edit name', 'PUT', `/api/users/${P}`, { full_name: 'Renamed Peer' }],
  ['edit phone', 'PUT', `/api/users/${P}`, { phone: phone() }],
  ['edit email', 'PUT', `/api/users/${P}`, { email: 'x@example.com' }],
  ['edit avatar', 'PUT', `/api/users/${P}`, { profile_photo: 'data:image/png;base64,AAAA' }],
  ['demote', 'PUT', `/api/users/${P}`, { role_title: 'Sales Executive', role_category: 'Sales' }],
  ['move unit', 'PUT', `/api/users/${P}`, { unit_id: 'U-GODOWN-FG', unit_name: 'FG' }],
  ['reports-to', 'PUT', `/api/users/${P}`, { reports_to_role: 'Board' }],
  ['reset password (profile)', 'PUT', `/api/users/${P}`, { new_password: 'Takeover-Pw-2026!' }],
  ['force password change', 'PUT', `/api/users/${P}`, { must_change_password: true }],
  ['reset password (route)', 'POST', `/api/users/${P}/password`, { new_password: 'Takeover-Pw-2026!' }],
  ['deactivate', 'PATCH', `/api/users/${P}/status`, { status: 'inactive' }],
  ['suspend', 'PATCH', `/api/users/${P}/status`, { status: 'suspended', reason: 'test' }],
  ['permission matrix', 'PUT', `/api/permissions/${P}`, { override_enabled: true, permissions: { operations: { export_erp_csv: false } } }],
  ['permission reset', 'DELETE', `/api/permissions/${P}`, undefined],
  ['remove stored credential', 'DELETE', `/api/users/${P}/credential`, undefined]
];
for (const [label, method, path, body] of attempts) {
  const before = db.prepare('SELECT COUNT(*) AS c FROM user_management_audit_log WHERE target_user_id = ? AND outcome = ?').get(P, 'DENIED').c;
  const res = await call(sa, method, path, body);
  const after = db.prepare('SELECT COUNT(*) AS c FROM user_management_audit_log WHERE target_user_id = ? AND outcome = ?').get(P, 'DENIED').c;
  check(`peer Super Admin: ${label} -> 403 and a DENIED audit row`, res.status === 403 && after === before + 1, `${res.status} ${JSON.stringify(res.json)} audit ${before}->${after}`);
}
const peerAfter = row(P);
const peerChanged = Object.keys(peerBefore).filter((k) => !['token_version'].includes(k) && String(peerBefore[k] ?? '') !== String(peerAfter[k] ?? ''));
check('peer Super Admin row is completely unchanged', peerChanged.length === 0, peerChanged.join(','));
const denyRow = lastAudit(P);
check('DENIED row names actor, actor role, target and target role', denyRow.actor_id === 'USR-01' && /Super Admin/.test(denyRow.actor_role) && denyRow.target_user_id === P && /Super Admin/.test(denyRow.target_role) && denyRow.ip_address !== undefined);
const delReq = await call(sa, 'DELETE', `/api/users/${P}`, { reason: 'matrix test' });
check('deleting a peer only raises a deletion request the peer must approve (account kept)', [200, 201, 202].includes(delReq.status) && row(P) && !row(P).deleted_at, `${delReq.status} ${JSON.stringify(delReq.json)}`);

// ------------------------------------------------------------------ 4. Super Admin -> self
let peer = (await login('peeradmin', PEER_PW)).token;
check('peer Super Admin signs in', Boolean(peer));
const own = await call(peer, 'PUT', `/api/users/${P}`, { full_name: 'Peer Admin Self', phone: phone(), email: 'peer.self@example.com', place: 'Kozhikode' });
check('a Super Admin edits their own profile fields -> 200', own.status === 200 && row(P).full_name === 'Peer Admin Self', JSON.stringify(own.json));
check('... audited as USER_UPDATED by themselves', lastAudit(P)?.action === 'USER_UPDATED' && lastAudit(P)?.actor_id === P);
const selfStatus = await call(peer, 'PATCH', `/api/users/${P}/status`, { status: 'inactive' });
check('a Super Admin cannot deactivate themselves', selfStatus.status === 403 && row(P).is_active === 1);
const selfDemoteNoPw = await call(peer, 'PUT', `/api/users/${P}`, { role_title: 'Sales Executive', role_category: 'Sales' });
check('self-demotion without the current password is refused', selfDemoteNoPw.status === 400 && selfDemoteNoPw.json.code === 'CURRENT_PASSWORD_REQUIRED');
const peerOnSa = await call(peer, 'PUT', '/api/users/USR-01', { place: 'Elsewhere' });
check('peer protection is symmetric (peer cannot edit USR-01 either)', peerOnSa.status === 403);

// ------------------------------------------------------------------ 5. Non-Super Admin
const staffPw = 'Matrix-Edited-Pw-2026!';
await call(sa, 'PUT', `/api/users/${S}`, { new_password: staffPw });
let staff = (await login('matrixedited', staffPw)).token;
check('staff signs in', Boolean(staff));
const s1 = await call(staff, 'PUT', `/api/users/${O}`, { place: 'Hacked' });
check('staff cannot edit another user -> 403 + DENIED audit', s1.status === 403 && lastAudit(O)?.outcome === 'DENIED' && lastAudit(O)?.actor_id === S, JSON.stringify(s1.json));
const s2 = await call(staff, 'PUT', `/api/users/${S}`, { role_title: 'Super Admin', role_category: 'Super Admin' });
check('staff cannot change their own role -> 403', s2.status === 403 && row(S).role_title === 'Chemical Stock In-Charge');
const s3 = await call(staff, 'PUT', `/api/users/${S}`, { employee_id: 'EMP-9999' });
check('staff cannot change their own employee ID -> 403', s3.status === 403);
const s4 = await call(staff, 'PUT', `/api/users/${S}`, { place: 'Thrissur', email: 'staff.self@example.com' });
check('staff edits own contact fields -> 200', s4.status === 200 && row(S).place === 'Thrissur', JSON.stringify(s4.json));
const s5 = await call(staff, 'PUT', '/api/users/USR-01', { place: 'X' });
check('staff cannot edit a Super Admin -> 403', s5.status === 403);
const s6 = await call(staff, 'POST', '/api/users', { ...base, full_name: 'Sneaky', phone: phone(), password: STAFF_PW });
const policyRow = db.prepare("SELECT * FROM user_management_audit_log WHERE action = 'POST_USER_DENIED' ORDER BY id DESC LIMIT 1").get();
check('staff cannot create users -> 403, refusal audited', s6.status === 403 && policyRow?.actor_id === S, JSON.stringify(s6.json));
const s7 = await call(staff, 'PUT', `/api/permissions/${O}`, { override_enabled: true, permissions: {} });
check('staff cannot change permission matrices -> 403', s7.status === 403);
const s8 = await call(staff, 'GET', '/api/user-management-audit');
check('staff cannot read the user management audit log', s8.status === 403);

// ------------------------------------------------------------------ 6. Promotion -> peer protection applies at once
const promote = await call(sa, 'PUT', `/api/users/${O}`, { role_title: 'Super Admin', role_category: 'Super Admin' });
check('Super Admin promotes a user to Super Admin -> 200', promote.status === 200, JSON.stringify(promote.json));
check('... audited as PROMOTED_TO_SUPER_ADMIN', lastAudit(O)?.action === 'PROMOTED_TO_SUPER_ADMIN');
check('... threshold scope becomes GLOBAL', row(O).threshold_scope === 'GLOBAL' && row(O).can_edit_thresholds === 1);
const afterPromote = await call(sa, 'PUT', `/api/users/${O}`, { place: 'Changed' });
check('... and the promoted account is immediately protected from peers', afterPromote.status === 403);

// ------------------------------------------------------------------ 7. Account status
const T = (await call(sa, 'POST', '/api/users', { ...base, full_name: 'Status Staff', phone: phone(), username: 'statusstaff', password: STAFF_PW })).json.id;
const st1 = await call(sa, 'PATCH', `/api/users/${T}/status`, { status: 'suspended' });
check('suspending without a reason -> 400', st1.status === 400);
const st2 = await call(sa, 'PATCH', `/api/users/${T}/status`, { status: 'suspended', reason: 'Stock audit pending' });
check('suspend with reason -> 200', st2.status === 200 && row(T).account_status === 'suspended' && row(T).is_active === 0 && row(T).status_reason === 'Stock audit pending', JSON.stringify(st2.json));
check('... audited as STATUS_CHANGED with the reason', lastAudit(T)?.action === 'STATUS_CHANGED' && lastAudit(T)?.reason === 'Stock audit pending');
check('a suspended account cannot sign in', (await login('statusstaff', STAFF_PW)).status === 403);
const st3 = await call(sa, 'PATCH', `/api/users/${T}/status`, { status: 'inactive' });
check('set inactive -> 200', st3.status === 200 && row(T).account_status === 'inactive');
const st4 = await call(sa, 'PATCH', `/api/users/${T}/status`, { status: 'active' });
check('reactivate -> 200 and sign-in works again', st4.status === 200 && row(T).account_status === 'active' && row(T).status_reason === null && (await login('statusstaff', STAFF_PW)).status === 200);
const st5 = await call(sa, 'PATCH', `/api/users/${T}/status`, { is_active: false });
check('older is_active:false request still works', st5.status === 200 && row(T).account_status === 'inactive');

// ------------------------------------------------------------------ 8. Forced password change at next sign-in
const TEMP = 'Temp-Once-Pw-2026!';
const fr = await call(sa, 'PUT', `/api/users/${S}`, { new_password: TEMP, must_change_password: true });
check('Super Admin sets a temporary password that must be changed', fr.status === 200 && row(S).must_change_password === 1, JSON.stringify(fr.json));
check('... audited as PASSWORD_RESET, password never in the log', lastAudit(S)?.action === 'PASSWORD_RESET' && !lastAudit(S).changed_fields_json.includes(TEMP));
const tl = await login('matrixedited', TEMP);
check('temporary password signs in, and the session says a change is required', tl.status === 200 && tl.user?.must_change_password === 1, JSON.stringify(tl.json).slice(0, 200));
staff = tl.token;
const blocked = await call(staff, 'PUT', `/api/users/${S}`, { place: 'Before change' });
check('until changed, other writes are refused (PASSWORD_CHANGE_REQUIRED)', blocked.status === 403 && blocked.json.code === 'PASSWORD_CHANGE_REQUIRED', JSON.stringify(blocked.json));
const sameAgain = await call(staff, 'POST', `/api/users/${S}/password`, { current_password: TEMP, new_password: TEMP });
check('re-using the temporary password as the new one is refused', sameAgain.status === 400);
const changed = await call(staff, 'POST', `/api/users/${S}/password`, { current_password: TEMP, new_password: 'Own-New-Pw-2026!' });
check('own password change -> 200 and the flag clears', changed.status === 200 && row(S).must_change_password === 0, JSON.stringify(changed.json));
staff = (await login('matrixedited', 'Own-New-Pw-2026!')).token; // a password change rotates the session's tokens
const unblocked = await call(staff, 'PUT', `/api/users/${S}`, { place: 'After change' });
check('afterwards normal writes work again', unblocked.status === 200, JSON.stringify(unblocked.json));
const fr2 = await call(sa, 'POST', `/api/users/${S}/password`, { new_password: 'Another-Temp-2026!', force_change: true });
check('password route with force_change sets the flag', fr2.status === 200 && row(S).must_change_password === 1);

// ------------------------------------------------------------------ 9. Audit log API and secrecy
const list = await call(sa, 'GET', `/api/user-management-audit?target_user_id=${P}&outcome=DENIED`);
check('Super Admin reads DENIED attempts for an account', list.status === 200 && list.json.entries.length >= attempts.length && list.json.entries.every((e) => e.outcome === 'DENIED'), String(list.json.entries?.length));
const allJson = db.prepare("SELECT group_concat(changed_fields_json, ' ') AS j FROM user_management_audit_log").get().j || '';
check('no plain password appears anywhere in the audit log', ![STAFF_PW, PEER_PW, TEMP, staffPw, 'Own-New-Pw-2026!', 'Takeover-Pw-2026!', 'Another-Temp-2026!'].some((p) => allJson.includes(p)));
let appendOnly = false;
try { db.prepare('DELETE FROM user_management_audit_log').run(); } catch { appendOnly = true; }
check('user_management_audit_log is append-only', appendOnly);
check('every audit row has a timestamp and endpoint', db.prepare("SELECT COUNT(*) AS c FROM user_management_audit_log WHERE created_at = '' OR endpoint = ''").get().c === 0);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
