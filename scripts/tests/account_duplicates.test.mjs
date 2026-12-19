// One account per person: duplicate phone numbers are refused on create (Admin and Sub-Godown)
// and on edit, double submits never create two accounts, and sign-in by phone still works when
// older data already holds two accounts on one number.
//
// Usage: node scripts/tests/account_duplicates.test.mjs <baseUrl> <password> <dbPath>
import { DatabaseSync } from 'node:sqlite';
import { registerAuditFunctions } from '../../server/auditTrail.js';

const BASE = process.argv[2] || 'http://127.0.0.1:3001';
const PW = process.argv[3];
const DB_PATH = process.argv[4];
if (!PW || !DB_PATH) { console.error('usage: account_duplicates.test.mjs <baseUrl> <password> <dbPath>'); process.exit(2); }
let passed = 0; let failed = 0;
const check = (name, cond, extra = '') => { if (cond) passed += 1; else failed += 1; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra && !cond ? ` — ${extra}` : ''}`); };
const H = { 'content-type': 'application/json', 'x-requested-with': 'nygra-erp' };
const login = async (identifier, password = PW) => {
  const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: H, body: JSON.stringify({ identifier, password }) });
  const j = await r.json().catch(() => ({})); return { status: r.status, token: j.accessToken, user: j.user };
};
const call = async (t, method, path, body) => {
  const r = await fetch(BASE + path, { method, headers: { ...H, authorization: `Bearer ${t}` }, body: body !== undefined ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const db = new DatabaseSync(DB_PATH); registerAuditFunctions(db);
const countPhone = (last10) => db.prepare('SELECT phone FROM users WHERE deleted_at IS NULL').all().filter((u) => String(u.phone).replace(/\D/g, '').slice(-10) === last10).length;

const sa = (await login('absalomkaliyas')).token;
check('Super Admin signs in', Boolean(sa));
const base = { role_title: 'Main Godown FG In-Charge', role_category: 'In-Charge', unit_id: 'U-GODOWN-FG', unit_name: 'Main Godown — Finished Goods (FG)' };

// 1. create, then the same phone again
const a = await call(sa, 'POST', '/api/users', { ...base, full_name: 'Dup Tester', phone: '9123400001', username: 'duptester', password: 'Dup-Tester-Pw-2026!' });
check('first account created', a.status === 200 && a.json.id, JSON.stringify(a.json));
const b = await call(sa, 'POST', '/api/users', { ...base, full_name: 'Dup Tester', phone: '9123400001', username: 'duptester2', password: 'Dup-Tester-Pw-2026!' });
check('same phone again (different username) -> 409 DUPLICATE_PHONE naming the existing account', b.status === 409 && b.json.code === 'DUPLICATE_PHONE' && /Dup Tester/.test(b.json.error) && b.json.existing_user_id === a.json.id, JSON.stringify(b.json));
const c = await call(sa, 'POST', '/api/users', { ...base, full_name: 'Other Person', phone: '+91 91234 00001', username: 'otherperson', password: 'Dup-Tester-Pw-2026!' });
check('same number written with +91 and spaces -> also refused', c.status === 409 && c.json.code === 'DUPLICATE_PHONE');
check('database holds exactly one account on that number', countPhone('9123400001') === 1);

// 2. double submit (two identical requests at once) -> one account
const burst = await Promise.all([1, 2, 3].map(() => call(sa, 'POST', '/api/users', { ...base, full_name: 'Burst Person', phone: '9123400002', username: 'burstperson', password: 'Burst-Person-Pw-2026!' })));
check('3 simultaneous identical creates -> exactly one account in the database', countPhone('9123400002') === 1, burst.map((r) => r.status).join(','));
const ids = new Set(burst.filter((r) => r.status === 200).map((r) => r.json.id));
check('every successful reply names that same one account', ids.size === 1, [...ids].join(','));

// 3. edit: moving a phone onto another member's number is refused; unchanged phone still saves
const edit = await call(sa, 'PUT', `/api/users/${a.json.id}`, { phone: '9123400002' });
check('changing a phone to one already in use -> 409 DUPLICATE_PHONE', edit.status === 409 && edit.json.code === 'DUPLICATE_PHONE', JSON.stringify(edit.json));
const same = await call(sa, 'PUT', `/api/users/${a.json.id}`, { phone: '9123400001', place: 'Kochi' });
check('re-saving with its own phone works', same.status === 200, JSON.stringify(same.json));
const fmt = await call(sa, 'PUT', `/api/users/${a.json.id}`, { phone: '+91 91234-00001' });
check('re-formatting its own number is not a duplicate', fmt.status === 200, JSON.stringify(fmt.json));
const clear = await call(sa, 'PUT', `/api/users/${a.json.id}`, { phone: '' });
check('clearing the phone number is refused (required)', clear.status === 400);

// 4. sub-godown create path
const sg = await call(sa, 'POST', '/api/sub-godowns', { name: 'Dup Godown', code: 'DUPG', manager: { mode: 'create', full_name: 'Dup Sg', phone: '9123400001', username: 'dupsg', password: 'Dup-Sg-Pw-2026!' } });
check('Sub-Godown staff with an existing phone -> refused, nothing created', sg.status >= 400 && /already registered/.test(sg.json.error || '') && !db.prepare("SELECT id FROM sub_godowns WHERE code = 'DUPG'").get(), JSON.stringify(sg.json));

// 5. after deleting the account, the number is free again
const del = await call(sa, 'DELETE', `/api/users/${a.json.id}`);
const re = await call(sa, 'POST', '/api/users', { ...base, full_name: 'Dup Tester New', phone: '9123400001', username: 'duptester3', password: 'Dup-Tester-Pw-2026!' });
check('a deleted account\'s number can be reused', del.status === 200 && re.status === 200, `${del.status} ${re.status} ${JSON.stringify(re.json)}`);

// 6. legacy data with two accounts on one number: phone sign-in opens the account whose password matches
const legacyPw = 'Legacy-Two-Pw-2026!';
const leg = await call(sa, 'POST', '/api/users', { ...base, full_name: 'Legacy Two', phone: '9123400099', username: 'legacytwo', password: legacyPw });
// Simulate old data: give a second, OLDER-id account the same phone (bypassing the new rule)
db.prepare("UPDATE users SET phone = '9123400099' WHERE id = 'USR-11'").run();
const byPhone = await login('9123400099', legacyPw);
check('sign-in by a shared phone uses the account the password opens (not just the first one)', byPhone.status === 200 && byPhone.user?.id === leg.json.id, JSON.stringify({ s: byPhone.status, id: byPhone.user?.id }));
const byPhoneOld = await login('9123400099', PW);
check('... and the other account on that phone also signs in with its own password', byPhoneOld.status === 200 && byPhoneOld.user?.id === 'USR-11', JSON.stringify({ s: byPhoneOld.status, id: byPhoneOld.user?.id }));
const wrong = await login('9123400099', 'definitely-wrong-1');
check('wrong password on a shared phone is still refused', wrong.status === 401);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
