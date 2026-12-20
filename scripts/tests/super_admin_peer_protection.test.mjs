// Super Admin role immutability & peer protection.
//
// Usage: node scripts/tests/super_admin_peer_protection.test.mjs <baseUrl> <password> <dbPath>
// Run against a scratch server with a FRESH database (seed accounts share <password>).
// <dbPath> is that server's SQLite file: used to read the protection log and to prove the
// database-level guard holds even for writes that bypass the API.

import { DatabaseSync } from 'node:sqlite';
import { registerAuditFunctions, verifyAuditChain } from '../../server/auditTrail.js';

const BASE = process.argv[2] || 'http://127.0.0.1:3001';
const PW = process.argv[3];
const DB_PATH = process.argv[4];
if (!PW || !DB_PATH) {
  console.error('usage: super_admin_peer_protection.test.mjs <baseUrl> <password> <dbPath>');
  process.exit(2);
}
const DENIED = "Action denied: You cannot modify or demote another Super Admin's role or permissions.";
let passed = 0;
let failed = 0;
const check = (name, cond, extra = '') => {
  if (cond) passed += 1;
  else failed += 1;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra && !cond ? ` — ${extra}` : ''}`);
};
const H = { 'content-type': 'application/json', 'x-requested-with': 'nygra-erp' };
async function login(identifier, password = PW) {
  const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: H, body: JSON.stringify({ identifier, password }) });
  const json = await r.json().catch(() => ({}));
  return json.accessToken;
}
async function call(t, method, path, body, extra = {}) {
  const r = await fetch(BASE + path, {
    method,
    headers: { ...H, ...extra, ...(t ? { authorization: `Bearer ${t}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}
const db = new DatabaseSync(DB_PATH);
registerAuditFunctions(db);
const userRow = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
const logCount = (target) => db.prepare('SELECT COUNT(*) c FROM super_admin_protection_log WHERE target_admin_id = ?').get(target).c;
const lastLog = (target) => db.prepare('SELECT * FROM super_admin_protection_log WHERE target_admin_id = ? ORDER BY id DESC LIMIT 1').get(target);
const permRow = (id) => db.prepare('SELECT * FROM user_granular_permissions WHERE user_id = ?').get(id);
const denied = (r) => r.status === 403 && r.json.error === DENIED && r.json.code === 'SUPER_ADMIN_PROTECTED';

let sa1 = await login('absalomkaliyas');
check('SA1 signs in', Boolean(sa1));
const mk = async (n, role, cat) => {
  const username = `peeradmin${n}`;
  const pw = `Peer-Admin-${n}-Pw-2026!`;
  const r = await call(sa1, 'POST', '/api/users', {
    full_name: `Peer Admin ${n}`, phone: `90000022${String(n).padStart(2, '0')}`, username, password: pw,
    role_title: role, role_category: cat, unit_id: 'U-EXEC', unit_name: 'Corporate Executive HQ'
  });
  return { id: r.json.id, username, pw, status: r.status };
};
const B = await mk(2, 'Super Admin', 'Super Admin');
const C = await mk(3, 'Super Admin', 'Super Admin');
check('two more Super Admins created', B.status === 200 && C.status === 200 && B.id && C.id);
sa1 = await login('absalomkaliyas');
const tB = await login(B.username, B.pw);
const tC = await login(C.username, C.pw);
const staff = await login('manoj');
check('peers and a staff account sign in', Boolean(tB && tC && staff));

// ---------------------------------------------------------------- 1. peer role change via PUT /api/users/:id
const before = userRow(B.id);
const demote = await call(sa1, 'PUT', `/api/users/${B.id}`, { role_title: 'Store Assistant', role_category: 'Production Team' });
check('SA1 demoting peer B -> 403 with the exact message', denied(demote), JSON.stringify(demote.json));
check("... B's role is unchanged in the database", userRow(B.id).role_title === before.role_title && userRow(B.id).role_category === before.role_category);
const l1 = lastLog(B.id);
check('... blocked attempt logged: actor, target, attempted role, IP, status blocked',
  l1 && l1.actor_id === 'USR-01' && l1.target_admin_id === B.id && /Store Assistant/.test(l1.attempted_role) && l1.ip_address && l1.status === 'blocked' && l1.attempted_change === 'ROLE' && l1.created_at,
  JSON.stringify(l1));
check('... mirrored to the security audit (outcome BLOCKED)',
  db.prepare("SELECT COUNT(*) c FROM auth_security_audit WHERE event_type = 'SUPER_ADMIN_CHANGE_BLOCKED' AND identifier = ? AND outcome = 'BLOCKED'").get(B.id).c >= 1);

const titleOnly = await call(sa1, 'PUT', `/api/users/${B.id}`, { role_title: 'Super Admin (Read Only)' });
check('changing only the role title of a peer (still a Super Admin title) -> 403', denied(titleOnly));
const catOnly = await call(tC, 'PUT', `/api/users/${B.id}`, { role_category: 'Admin' });
check('changing only the role category of a peer -> 403', denied(catOnly));
const unit = await call(sa1, 'PUT', `/api/users/${B.id}`, { unit_id: 'U-GODOWN-CHEM', unit_name: 'Chemical Godown' });
check('moving a peer to another unit -> 403', denied(unit), JSON.stringify(unit.json));
check('... logged as UNIT', lastLog(B.id)?.attempted_change === 'UNIT');
const thr = await call(sa1, 'PUT', `/api/users/${B.id}`, { threshold_scope: 'ch', can_edit_thresholds: false });
check('reducing a peer\'s threshold permissions -> 403', denied(thr), JSON.stringify(thr.json));
check('... logged as PERMISSIONS', lastLog(B.id)?.attempted_change === 'PERMISSIONS');

// A peer Super Admin's account is read-only as a whole: even non-privileged fields are refused...
const same = await call(sa1, 'PUT', `/api/users/${B.id}`, {
  full_name: before.full_name, role_title: before.role_title, role_category: before.role_category,
  unit_id: before.unit_id, unit_name: before.unit_name, place: 'Kochi'
});
check('editing a peer\'s non-privileged fields -> 403 (peer accounts are read-only)', same.status === 403 && same.json.code === 'SUPER_ADMIN_PROTECTED', JSON.stringify(same.json));
check('... logged as PROFILE', lastLog(B.id)?.attempted_change === 'PROFILE');
check('sanity: place unchanged', userRow(B.id).place !== 'Kochi');
// ...but re-saving an untouched form is not a "change".
const untouched = await call(sa1, 'PUT', `/api/users/${B.id}`, {
  full_name: before.full_name, role_title: before.role_title, role_category: before.role_category,
  unit_id: before.unit_id, unit_name: before.unit_name, place: before.place
});
check('re-saving a peer\'s untouched profile is not a change (200)', untouched.status === 200, JSON.stringify(untouched.json));

// ---------------------------------------------------------------- 2. Hyper Jump does not count as "self"
const asB = await call(sa1, 'PUT', `/api/users/${B.id}`, { role_title: 'Store Assistant', role_category: 'Production Team', current_password: B.pw }, { 'x-actor-user-id': B.id });
check('SA1 acting as B via Hyper Jump cannot demote B -> 403', denied(asB), JSON.stringify(asB.json));
check('... logged with actor = SA1 and acting_as_id = B', lastLog(B.id)?.acting_as_id === B.id && lastLog(B.id)?.actor_id === 'USR-01', JSON.stringify(lastLog(B.id)));
const asBperm = await call(sa1, 'PUT', `/api/permissions/${B.id}`, { override_enabled: true, permissions: {} }, { 'x-actor-user-id': B.id });
check('SA1 acting as B via Hyper Jump cannot edit B\'s permissions -> 403', denied(asBperm), JSON.stringify(asBperm.json));
sa1 = await login('absalomkaliyas');
// The harmless edit above normalised B's threshold scope, which rotates B's tokens: sign in again.
let tB2 = await login(B.username, B.pw);

// ---------------------------------------------------------------- 3. granular permissions
const n0 = logCount(B.id);
const pPut = await call(sa1, 'PUT', `/api/permissions/${B.id}`, { override_enabled: true, permissions: { chemicals: { can_write: false } } });
check('SA1 editing peer B\'s granular permissions -> 403 with the exact message', denied(pPut), JSON.stringify(pPut.json));
check('... no permission row written for B', !permRow(B.id));
check('... logged as PERMISSIONS', logCount(B.id) === n0 + 1 && lastLog(B.id)?.attempted_change === 'PERMISSIONS');
const pDel = await call(tC, 'DELETE', `/api/permissions/${B.id}`);
check('peer C resetting B\'s granular permissions -> 403', denied(pDel));
const pStaff = await call(staff, 'PUT', `/api/permissions/${B.id}`, { override_enabled: true, permissions: {} });
check('a staff account trying to edit a Super Admin\'s permissions -> 403', pStaff.status === 403);
check('... and that attempt is logged too (attempts by ANY user)', lastLog(B.id)?.actor_id !== 'USR-01' && lastLog(B.id)?.attempted_change === 'PERMISSIONS' && lastLog(B.id)?.status === 'blocked', JSON.stringify(lastLog(B.id)));
const pSelf = await call(tB2, 'PUT', `/api/permissions/${B.id}`, { override_enabled: false, permissions: {} });
check('B editing their OWN granular permissions -> allowed', pSelf.status === 200, JSON.stringify(pSelf.json));
tB2 = await login(B.username, B.pw); // a permission change rotates that user's tokens
const pSelfDel = await call(tB2, 'DELETE', `/api/permissions/${B.id}`);
check('B resetting their OWN granular permissions -> allowed', pSelfDel.status === 200);
const staffRow = db.prepare("SELECT id FROM users WHERE lower(username) = 'manoj'").get();
const pNormal = await call(sa1, 'PUT', `/api/permissions/${staffRow.id}`, { override_enabled: true, permissions: { chemicals: { can_write: true } } });
check('a Super Admin editing a normal user\'s permissions still works', pNormal.status === 200);
await call(sa1, 'DELETE', `/api/permissions/${staffRow.id}`);
const pGhost = await call(sa1, 'PUT', '/api/permissions/USR-DOES-NOT-EXIST', { override_enabled: true, permissions: {} });
check('permissions for a non-existent user -> 404 (no orphan row)', pGhost.status === 404 && !permRow('USR-DOES-NOT-EXIST'));

// ---------------------------------------------------------------- 4. other paths: status, sub-godown staff
const n1 = logCount(B.id);
const st = await call(sa1, 'PATCH', `/api/users/${B.id}/status`, { is_active: false });
check('deactivating a Super Admin -> 403 and logged', st.status === 403 && logCount(B.id) === n1 + 1 && lastLog(B.id)?.attempted_change === 'ACCOUNT_STATUS');
check('... B still active', Number(userRow(B.id).is_active) === 1);
const sg = await call(sa1, 'POST', '/api/sub-godowns', { name: 'Peer Test Godown', code: 'PTG1' });
const gid = sg.json?.godown?.id || sg.json?.subGodown?.id || (sg.json?.subGodowns || []).find((g) => g.code === 'PTG1')?.id;
check('setup: sub-godown created', sg.status === 201 && gid, JSON.stringify(sg.json).slice(0, 200));
const asg = await call(sa1, 'POST', `/api/sub-godowns/${gid}/assign-staff`, { action: 'assign', roleType: 'manager', userId: B.id });
check('assigning a Super Admin as Sub-Godown staff (would rewrite their role) -> 403 exact message', denied(asg), JSON.stringify(asg.json));
check('... B\'s role unchanged', userRow(B.id).role_title === before.role_title);
const sg2 = await call(sa1, 'POST', '/api/sub-godowns', { name: 'Peer Test Godown 2', code: 'PTG2', manager: { mode: 'assign', existingUserId: C.id } });
check('creating a sub-godown with a Super Admin as initial manager -> 403, nothing created', denied(sg2) && !db.prepare("SELECT id FROM sub_godowns WHERE code = 'PTG2'").get());

// ---------------------------------------------------------------- 5. self-demotion rules
tB2 = await login(B.username, B.pw);
const selfNoPw = await call(tB2, 'PUT', `/api/users/${B.id}`, { role_title: 'Store Assistant', role_category: 'Production Team' });
check('B removing their own Super Admin role without the password -> 400 and logged', selfNoPw.status === 400 && selfNoPw.json.code === 'CURRENT_PASSWORD_REQUIRED' && lastLog(B.id)?.attempted_change === 'SELF_DEMOTION', JSON.stringify(selfNoPw.json));
const selfRename = await call(tC, 'PUT', `/api/users/${C.id}`, { role_title: 'Super Admin & Director' });
check('C changing their OWN role title (stays Super Admin) -> allowed', selfRename.status === 200 && userRow(C.id).role_title === 'Super Admin & Director', JSON.stringify(selfRename.json));
check('... the one-shot database grant was removed afterwards', db.prepare('SELECT COUNT(*) c FROM sa_role_change_grants').get().c === 0);
tB2 = await login(B.username, B.pw);
const selfOk = await call(tB2, 'PUT', `/api/users/${B.id}`, { role_title: 'Store Assistant', role_category: 'Production Team', current_password: B.pw });
check('B removing their own Super Admin role WITH the password -> allowed', selfOk.status === 200 && userRow(B.id).role_title === 'Store Assistant', JSON.stringify(selfOk.json));

// Leave C as the ONLY active Super Admin: C asks to delete USR-01 and USR-01 approves (two-step workflow intact).
const tC2 = await login(C.username, C.pw);
sa1 = await login('absalomkaliyas');
const dr = await call(tC2, 'POST', '/api/admin-deletion-requests', { target_admin_id: 'USR-01', reason: 'peer protection test' });
const ap = await call(sa1, 'POST', `/api/admin-deletion-requests/${dr.json.request?.id}/approve`, { password: PW });
check('setup: two-step deletion still works (C requests, USR-01 approves)', dr.status === 202 && ap.status === 200 && Boolean(userRow('USR-01').deleted_at), `${dr.status} ${ap.status} ${JSON.stringify(ap.json).slice(0, 200)}`);
const lastOne = await call(tC2, 'PUT', `/api/users/${C.id}`, { role_title: 'Store Assistant', role_category: 'Production Team', current_password: C.pw });
check('the last active Super Admin removing their own role -> 403 LAST_SUPER_ADMIN', lastOne.status === 403 && lastOne.json.code === 'LAST_SUPER_ADMIN', JSON.stringify(lastOne.json));
check('... logged as SELF_DEMOTION, C still a Super Admin', lastLog(C.id)?.attempted_change === 'SELF_DEMOTION' && lastLog(C.id)?.status === 'blocked' && /super admin/i.test(userRow(C.id).role_title));

// ---------------------------------------------------------------- 6. database-level guard (bypasses the API)
let dbErr = '';
try {
  db.prepare("UPDATE users SET role_title = 'Store Assistant', role_category = 'Production Team' WHERE id = ?").run(C.id);
} catch (err) {
  dbErr = String(err.message);
}
check('a direct SQL UPDATE demoting a Super Admin is refused by the database', /SUPER_ADMIN_ROLE_IMMUTABLE/.test(dbErr), dbErr);
check('... C still a Super Admin', /super admin/i.test(userRow(C.id).role_title));
let delErr = '';
try {
  db.prepare('DELETE FROM users WHERE id = ?').run(C.id);
} catch (err) {
  delErr = String(err.message);
}
check('a direct SQL hard DELETE of an active Super Admin is refused', /SUPER_ADMIN_ROLE_IMMUTABLE/.test(delErr) && Boolean(userRow(C.id)), delErr);
let okErr = '';
try {
  db.prepare("UPDATE users SET place = 'Thrissur' WHERE id = ?").run(C.id);
} catch (err) {
  okErr = String(err.message);
}
check('non-role updates to a Super Admin row still work at the database level', !okErr && userRow(C.id).place === 'Thrissur', okErr);
check('demoted B (no longer a Super Admin) can be updated normally', (() => {
  try { db.prepare("UPDATE users SET role_title = 'Store Assistant II' WHERE id = ?").run(B.id); return true; } catch { return false; }
})());

// ---------------------------------------------------------------- 7. the log is append-only
let updErr = '';
try { db.prepare("UPDATE super_admin_protection_log SET status = 'allowed'").run(); } catch (err) { updErr = String(err.message); }
let rmErr = '';
try { db.prepare('DELETE FROM super_admin_protection_log').run(); } catch (err) { rmErr = String(err.message); }
check('protection log rows cannot be modified', /append-only/.test(updErr));
check('protection log rows cannot be deleted', /append-only/.test(rmErr) && db.prepare('SELECT COUNT(*) c FROM super_admin_protection_log').get().c > 0);
const bulk = await call(await login(C.username, C.pw), 'POST', '/api/logs/bulk-delete', { log_type: 'ACTIVITY_EDIT' });
check('bulk log cleanup does not touch the protection log', db.prepare('SELECT COUNT(*) c FROM super_admin_protection_log').get().c > 0 && bulk.status < 500);
const chain = verifyAuditChain(db);
check('hash-chained audit trail still verifies', chain.ok, JSON.stringify(chain).slice(0, 300));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
