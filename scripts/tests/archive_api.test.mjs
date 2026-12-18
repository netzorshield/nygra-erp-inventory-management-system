// Archive API end-to-end test. Run against a SCRATCH database only.
//   node scripts/tests/archive_api.test.mjs <baseUrl> <dbPath>
import { DatabaseSync } from 'node:sqlite';

const BASE = process.argv[2] || 'http://127.0.0.1:3951';
const DB   = process.argv[3];
const SA_PW = process.env.TEST_SA_PASSWORD || process.env.SEED_SUPERADMIN_PASSWORD || '';
if (!SA_PW) {
  console.error('Set TEST_SA_PASSWORD or SEED_SUPERADMIN_PASSWORD before running archive_api.test.mjs');
  process.exit(1);
}

let pass=0, fail=0;
const check=(n,c,d='')=>{ c?pass++:fail++; console.log((c?'PASS  ':'FAIL  ')+n+(d?'  ('+d+')':'')); };

function client(){
  const jar=new Map(); let token=null;
  return {
    get token(){return token;},
    set token(t){token=t;},
    async api(method,pathname,body){
      const h={'Content-Type':'application/json','X-Requested-With':'nygra-erp'};
      if(token)h.Authorization='Bearer '+token;
      if(jar.size)h.Cookie=[...jar.entries()].map(([k,v])=>k+'='+v).join('; ');
      const r=await fetch(BASE+pathname,{method,headers:h,body:body?JSON.stringify(body):undefined});
      for(const c of (r.headers.getSetCookie?.()||[])){const [kv]=c.split(';');const i=kv.indexOf('=');jar.set(kv.slice(0,i).trim(),kv.slice(i+1));}
      const ct=r.headers.get('content-type')||'';
      const payload = ct.includes('application/json') ? await r.json().catch(()=>null) : await r.text();
      return {status:r.status, body:payload};
    },
    async login(id,pw){ const r=await this.api('POST','/api/auth/login',{identifier:id,password:pw});
      token=r.body?.accessToken||null; return r; }
  };
}

const sa=client();
const l=await sa.login('superadmin',SA_PW);
if(!sa.token){ console.log('Super Admin sign-in failed (HTTP '+l.status+')'); process.exit(1); }
console.log('signed in as Super Admin\n');

// This suite used to rely on the scratch database already holding 24 ledger rows dated before the
// cutoff. That made it non-idempotent (the first run archived them, so later runs found none) and
// dependent on live data, so clearing the ledger broke it outright. It now seeds its own rows.
const SEED_CUTOFF = '2026-12-05';
const SEEDED_PRE = 24;
if (DB) {
  const { registerAuditFunctions } = await import('../../server/auditTrail.js');
  const d = new DatabaseSync(DB);
  registerAuditFunctions(d);
  d.exec('PRAGMA foreign_keys=ON');
  d.exec("DELETE FROM godown_ops WHERE id LIKE 'APISEED-%'");
  const chem = d.prepare('SELECT name FROM chemical_catalog ORDER BY name LIMIT 1').get()?.name;
  const pack = d.prepare('SELECT name FROM packing_catalog ORDER BY name LIMIT 1').get()?.name;
  const ins = d.prepare(`INSERT INTO godown_ops (id,k,m,d,i,o,n,p,r,notes,by_role,by_user,ts)
                         VALUES (?,'tx',?,?,?,0,?,?,?,?,'Test Seeder','Archive API Suite',?)`);
  const base = Date.parse('2026-11-01T00:00:00Z');
  for (let i = 0; i < SEEDED_PRE; i += 1) {
    const day = 1 + (i % 28);
    const mod = i % 2 === 0 ? 'ch' : 'pk';
    ins.run(`APISEED-PRE-${i}`, mod, `2026-11-${String(day).padStart(2, '0')}`,
            mod === 'ch' ? chem : pack, 100 + i, 'Seeded opening receipt', `APISEED-${i}`,
            'archive api fixture (pre-cutoff)', base + i * 1000);
  }
  d.close();
  console.log(`seeded ${SEEDED_PRE} pre-cutoff ledger rows into the scratch database\n`);
}

const balances=()=>{ const d=new DatabaseSync(DB,{readOnly:true});
  const m={}; for(const r of d.prepare('SELECT module,item_key,qty_milli FROM stock_balances').all())m[r.module+'|'+r.item_key]=r.qty_milli;
  d.close(); return m; };
const count=(t)=>{ const d=new DatabaseSync(DB,{readOnly:true}); let n=0; try{n=d.prepare('SELECT COUNT(*) c FROM "'+t+'"').get().c}catch{} d.close(); return n; };

// ---- overview ----
const ov=await sa.api('GET','/api/archive/overview');
check('overview returns the database size', ov.status===200 && ov.body?.size?.totalMb>0, `HTTP ${ov.status} size=${ov.body?.size?.totalMb}MB`);
check('overview reports a threshold level', ['ok','warning','critical'].includes(ov.body?.size?.level), `level=${ov.body?.size?.level}`);
{
  // DB_WARN_MB is an environment setting, so assert the RULE (level agrees with the size against
  // the configured warning threshold) rather than assuming the scratch database is over it.
  const sz = ov.body?.size || {};
  const warnMb = Number(sz.warnMb ?? sz.warn_mb ?? 0);
  const totalMb = Number(sz.totalMb ?? 0);
  const consistent = warnMb > 0 ? (totalMb >= warnMb ? sz.level !== 'ok' : sz.level === 'ok') : true;
  check('threshold level agrees with the reported size', consistent,
    `size=${totalMb}MB warn=${warnMb || 'n/a'}MB level=${sz.level}`);
}
check('overview lists the biggest tables', (ov.body?.size?.biggestObjects||[]).length>0, (ov.body?.size?.biggestObjects||[]).slice(0,3).map(o=>o.name).join(', '));
const archivesBefore = Array.isArray(ov.body?.archives) ? ov.body.archives.length : 0;
check('overview lists the archive files on disk', Array.isArray(ov.body?.archives), `files=${archivesBefore}`);

// ---- preview ----
const pv=await sa.api('POST','/api/archive/preview',{cutoff:'2026-12-05'});
const led=pv.body?.plan?.tables?.find(t=>t.table==='godown_ops');
check('preview reports ledger rows that would move', pv.status===200 && led?.rows===SEEDED_PRE, `HTTP ${pv.status} rows=${led?.rows} expected=${SEEDED_PRE}`);
check('preview rejects a bad date', (await sa.api('POST','/api/archive/preview',{cutoff:'05-12-2026'})).status===400);

// ---- confirmation guard ----
const noConfirm=await sa.api('POST','/api/archive/run',{cutoff:'2026-12-05',label:'test'});
check('run refuses without the typed confirmation', noConfirm.status===400 && noConfirm.body?.code==='CONFIRM_REQUIRED', `HTTP ${noConfirm.status}`);
check('path traversal in the name is rejected',
  (await sa.api('POST','/api/archive/run',{cutoff:'2026-12-05',label:'../evil',confirm:'ARCHIVE'})).status===400);

const balBefore=balances();
const opsBefore=count('godown_ops');

// ---- dry run via API ----
const dry=await sa.api('POST','/api/archive/run',{cutoff:'2026-12-05',label:'dry-run',dryRun:true});
check('API dry run verifies clean and rolls back', dry.status===200 && dry.body?.success===true && dry.body?.rolledBack===true, `drift=${dry.body?.balanceDrift}`);
check('dry run left the live ledger untouched', count('godown_ops')===opsBefore, `ops=${count('godown_ops')}`);

// ---- real run ----
// A fixed label collided with the file left by the previous run, so the close had nothing to move
// and the overview's first entry could be an older archive. The label is unique per run now.
const RUN_LABEL = 'fy2026-pre-dec-' + Date.now().toString(36);
const run=await sa.api('POST','/api/archive/run',{cutoff:'2026-12-05',label:RUN_LABEL,confirm:'ARCHIVE'});
console.log('\n--- run result ---');
console.log('   moved:',run.body?.totalRowsMoved,' openingAdj:',run.body?.openingStockAdjustments,
            ' drift:',run.body?.balanceDrift,' triggers:',run.body?.triggersRestored);
console.log('   backup:',run.body?.backupFile,'\n');
check('year-end close succeeds', run.status===200 && run.body?.success===true, run.body?.error||`HTTP ${run.status}`);
check('an automatic verified backup was taken first', Boolean(run.body?.backupFile));
check('stock drift is zero after the close', run.body?.balanceDrift===0, `drift=${run.body?.balanceDrift}`);
check('projection triggers restored', run.body?.triggersRestored==='24/24', run.body?.triggersRestored);
check('old ledger rows left the live database', count('godown_ops')===opsBefore-SEEDED_PRE, `before=${opsBefore} after=${count('godown_ops')} moved=${opsBefore-count('godown_ops')}`);

const balAfter=balances();
let drifted=0, sample='';
for(const k of Object.keys(balBefore)) if(balBefore[k]!==balAfter[k]){drifted++; if(!sample)sample=k+': '+balBefore[k]+'->'+balAfter[k];}
check('every on-hand figure is unchanged (read straight from the db)', drifted===0, sample||`items=${Object.keys(balBefore).length}`);

// ---- archive visible & queryable ----
const ov2=await sa.api('GET','/api/archive/overview');
const mine=(ov2.body?.archives||[]).find(a=>String(a.file||'').includes(RUN_LABEL));
const file=mine?.file;
check('the new archive file is listed', Boolean(file), `file=${file} of ${(ov2.body?.archives||[]).length}`);
check('archive manifest records the cut-off', mine?.meta?.cutoff_date==='2026-12-05', `cutoff=${mine?.meta?.cutoff_date}`);

const q=await sa.api('GET',`/api/archive/${encodeURIComponent(file)}/query?table=godown_ops&limit=500`);
check('archived ledger is viewable', q.status===200 && q.body?.total===SEEDED_PRE, `HTTP ${q.status} total=${q.body?.total} expected=${SEEDED_PRE}`);
const qd=await sa.api('GET',`/api/archive/${encodeURIComponent(file)}/query?table=godown_ops&from=2026-11-20&to=2026-11-30`);
// Derived from the archive's own rows instead of a hardcoded count, so the assertion stays
// meaningful if the fixture changes: nothing outside the window, nothing inside it missed.
const inWindow=(q.body?.rows||[]).filter(r=>{const d=String(r.d||'');return d>='2026-11-20'&&d<='2026-11-30';}).length;
check('date filter works', qd.body?.total===inWindow && (qd.body?.rows||[]).every(r=>String(r.d)>='2026-11-20'&&String(r.d)<='2026-11-30'),
  `filtered=${qd.body?.total} expected=${inWindow}`);
const qm=await sa.api('GET',`/api/archive/${encodeURIComponent(file)}/query?table=godown_ops&module=pk`);
check('module filter works', qm.body?.total>0 && qm.body.rows.every(r=>r.m==='pk'), `total=${qm.body?.total}`);
const qi=await sa.api('GET',`/api/archive/${encodeURIComponent(file)}/query?table=godown_ops&item=a`);
check('item filter works', qi.status===200, `total=${qi.body?.total}`);

const ex=await sa.api('GET',`/api/archive/${encodeURIComponent(file)}/export?table=godown_ops`);
check('CSV export returns rows', ex.status===200 && typeof ex.body==='string' && ex.body.split('\r\n').length>=SEEDED_PRE+1, `lines=${typeof ex.body==='string'?ex.body.split('\r\n').length:'n/a'} expected>=${SEEDED_PRE+1}`);

check('traversal is blocked on query', (await sa.api('GET','/api/archive/..%2F..%2Fnygra_erp.sqlite/query?table=users')).status===404);
check('a non-sqlite name is rejected', (await sa.api('GET','/api/archive/server.js/query?table=users')).status===404);

// ---- RBAC ----
const staff=client();
const sl=await staff.login('nikhil', process.env.TEST_STAFF_PASSWORD || SA_PW);
if(staff.token){
  check('non-Super-Admin cannot read the overview', (await staff.api('GET','/api/archive/overview')).status===403);
  check('non-Super-Admin cannot run a close', (await staff.api('POST','/api/archive/run',{cutoff:'2026-12-05',label:'x',confirm:'ARCHIVE'})).status===403);
  check('non-Super-Admin cannot read an archive', (await staff.api('GET',`/api/archive/${encodeURIComponent(file)}/query?table=godown_ops`)).status===403);
} else {
  console.log('SKIP  staff RBAC checks (could not sign in as nikhil, HTTP '+sl.status+')');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
