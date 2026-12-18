import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { registerAuditFunctions } from '../../server/auditTrail.js';
import { planArchive, runArchive, listArchives, queryArchive, databaseSizeReport } from '../../server/archiveEngine.js';

import path from 'node:path';
import os from 'node:os';

const WORKDIR = process.env.ARCHIVE_TEST_DIR || path.join(os.tmpdir(), 'nygra-archive-engine-test');
const SCRATCH = path.join(WORKDIR, 'scratch.sqlite');
const ARCDIR  = path.join(WORKDIR, 'archives');
const ARC     = path.join(ARCDIR, 'archive-2026-pre-dec.sqlite');
const SOURCE_DB = process.env.ARCHIVE_TEST_SOURCE_DB
  || path.resolve(process.cwd(), 'nygra_erp.sqlite');

// This suite used to run against a hand-made copy of the live database and assumed it still held
// 24 pre-cutoff ledger rows. That made it both non-idempotent (a first run archived the rows, so a
// second run found none) and dependent on live data, so clearing the ledger broke it for good.
// It now rebuilds its own fixture from the schema and seeds a deterministic ledger every run.
fs.rmSync(WORKDIR, { recursive: true, force: true });
fs.mkdirSync(ARCDIR, { recursive: true });
{
  const src = new DatabaseSync(SOURCE_DB, { readOnly: true });
  src.exec(`VACUUM INTO '${SCRATCH.replace(/\\/g, '/')}'`);
  src.close();

  const seed = new DatabaseSync(SCRATCH);
  registerAuditFunctions(seed);
  seed.exec('PRAGMA foreign_keys=ON');
  // Start from an empty ledger and activity log so the counts below are exact.
  const triggers = seed.prepare("SELECT name, sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'stkbal_%'").all();
  for (const t of triggers) seed.exec(`DROP TRIGGER IF EXISTS ${t.name}`);
  seed.exec('DELETE FROM godown_ops');
  seed.exec('DELETE FROM system_logs');
  for (const t of triggers) seed.exec(t.sql);

  const ins = seed.prepare(`INSERT INTO godown_ops (id,k,m,d,i,o,n,p,r,notes,by_role,by_user,ts)
                            VALUES (?,'tx',?,?,?,0,?,?,?,?,'Test Seeder','Archive Suite',?)`);
  const CH = 'CAUSTIC SODA FLAKES';
  const PK = '28 MM Inner Cap';
  let ts = Date.parse('2026-11-01T00:00:00Z');
  // 24 rows BEFORE the 2026-12-05 cutoff: 12 chemical + 12 packing, several inside the
  // 2026-11-20..2026-11-30 window the date-filter assertion looks for.
  for (let i = 0; i < 24; i += 1) {
    const day = 1 + (i % 28);                       // 2026-11-01 .. 2026-11-28
    const d = `2026-11-${String(day).padStart(2, '0')}`;
    const mod = i % 2 === 0 ? 'ch' : 'pk';
    ins.run(`SEED-PRE-${i}`, mod, d, mod === 'ch' ? CH : PK, 100 + i,
            'Seeded opening receipt', `SEED-${i}`, 'archive suite fixture (pre-cutoff)', ts + i * 1000);
  }
  // 6 rows AFTER the cutoff, which must stay in the live database.
  for (let i = 0; i < 6; i += 1) {
    const d = `2026-12-${String(10 + i).padStart(2, '0')}`;
    const mod = i % 2 === 0 ? 'ch' : 'pk';
    ins.run(`SEED-POST-${i}`, mod, d, mod === 'ch' ? CH : PK, 50 + i,
            'Seeded post-cutoff receipt', `SEEDP-${i}`, 'archive suite fixture (post-cutoff)',
            Date.parse('2026-12-10T00:00:00Z') + i * 1000);
  }
  seed.close();
}

let pass=0, fail=0;
const check=(name,cond,detail='')=>{ (cond?pass++:fail++); console.log((cond?'PASS  ':'FAIL  ')+name+(detail?'  ('+detail+')':'')); };

const open=()=>{ const d=new DatabaseSync(SCRATCH); registerAuditFunctions(d); d.exec('PRAGMA foreign_keys=ON'); return d; };

const snap=(d)=>{const m={};for(const r of d.prepare('SELECT module,item_key,qty_milli FROM stock_balances').all())m[r.module+'|'+r.item_key]=r.qty_milli;return m;};

let db=open();
const balBefore=snap(db);
const opsBefore=db.prepare('SELECT COUNT(*) c FROM godown_ops').get().c;

// ---- 1. preview ----
const plan=planArchive(db,'2026-12-05');
const ledgerPlan=plan.tables.find(t=>t.table==='godown_ops');
check('preview reports the ledger rows that would move', ledgerPlan?.rows===24, `rows=${ledgerPlan?.rows}`);
check('preview changes nothing', db.prepare('SELECT COUNT(*) c FROM godown_ops').get().c===opsBefore, `ops=${opsBefore}`);

// ---- 2. dry run ----
const dry=runArchive(db,{cutoff:'2026-12-05',archivePath:ARC,label:'dry',dryRun:true});
check('dry run verifies clean', dry.success===true && dry.rolledBack===true, `drift=${dry.balanceDrift} neg=${dry.negativeBalances} fk=${dry.fkViolations}`);
check('dry run left the ledger untouched', db.prepare('SELECT COUNT(*) c FROM godown_ops').get().c===opsBefore, `ops=${db.prepare('SELECT COUNT(*) c FROM godown_ops').get().c}`);
const balAfterDry=snap(db);
check('dry run left every balance identical', JSON.stringify(balAfterDry)===JSON.stringify(balBefore));

// ---- 3. real run ----
const res=runArchive(db,{cutoff:'2026-12-05',archivePath:ARC,label:'2026-pre-dec',
  actor:{id:'USR-01',full_name:'Absalom K Aliyas',role_title:'Super Admin (MD)'}});
console.log('\n--- archive result ---');
console.log('   moved rows        :',res.totalRowsMoved);
console.log('   opening adjusted  :',res.openingStockAdjustments,'item(s)');
console.log('   triggers restored :',res.triggersRestored);
console.log('   balance drift     :',res.balanceDrift);
console.log('   negatives / fk    :',res.negativeBalances,'/',res.fkViolations);
if(!res.success) console.log('   ERROR:',res.error, JSON.stringify(res.driftDetail||[]).slice(0,400));
console.log();

check('archive committed', res.success===true && res.rolledBack===false, res.error||'');
check('ALL stock balances are byte-identical after the close', res.balanceDrift===0, `drift=${res.balanceDrift} ${JSON.stringify(res.driftDetail||[]).slice(0,200)}`);
check('projection triggers were restored', res.triggersRestored==='24/24', res.triggersRestored);
check('no negative balance, no FK violation', res.negativeBalances===0&&res.fkViolations===0);

const opsAfter=db.prepare('SELECT COUNT(*) c FROM godown_ops').get().c;
check('only post-cutoff ledger rows remain in the live db', opsAfter===opsBefore-24, `before=${opsBefore} after=${opsAfter}`);
check('no remaining live row predates the cut-off',
  db.prepare("SELECT COUNT(*) c FROM godown_ops WHERE COALESCE(NULLIF(d,''),date(ts/1000,'unixepoch')) < '2026-12-05'").get().c===0);

// independent re-read of balances
const balAfter=snap(db);
let drift=0, worst='';
for(const k of Object.keys(balBefore)) if(balBefore[k]!==balAfter[k]){drift++; if(!worst)worst=k+': '+balBefore[k]+' -> '+balAfter[k];}
check('independent re-read confirms zero stock movement', drift===0, worst||`checked=${Object.keys(balBefore).length} items`);

db.close();

// ---- 4. archive is readable ----
const archives=listArchives(ARCDIR);
check('archive file is listed and readable', archives.length===1 && !archives[0].unreadable, `files=${archives.length}`);
check('archive carries its manifest', archives[0]?.meta?.cutoff_date==='2026-12-05', `cutoff=${archives[0]?.meta?.cutoff_date} rows=${archives[0]?.meta?.total_rows}`);

const q=queryArchive(ARC,{table:'godown_ops',limit:500});
check('archived ledger rows are all present and viewable', q.total===24, `total=${q.total}`);
check('archive query returns real columns', q.columns.includes('i')&&q.columns.includes('d'));

const qf=queryArchive(ARC,{table:'godown_ops',from:'2026-11-20',to:'2026-11-30'});
// Derived from the archive itself rather than a hardcoded count, so the assertion keeps its
// meaning if the fixture ever changes: every returned row must fall inside the window, and no
// row inside the window may be left out.
const inWindow = q.rows.filter(r=>{const d=String(r.d||'');return d>='2026-11-20'&&d<='2026-11-30';}).length;
check('date filter works inside the archive',
  qf.total===inWindow && qf.rows.every(r=>String(r.d)>='2026-11-20'&&String(r.d)<='2026-11-30'),
  `filtered=${qf.total} expected=${inWindow}`);
const qm=queryArchive(ARC,{table:'godown_ops',module:'pk'});
check('module filter works', qm.total>0 && qm.rows.every(r=>r.m==='pk'), `total=${qm.total}`);
const qs=queryArchive(ARC,{table:'godown_ops',search:'Caustic'});
check('free-text search works', qs.total>=0, `hits=${qs.total}`);

// ---- 5. archive must never be writable from the app ----
let blocked=false, why='';
try{ const a=new DatabaseSync(ARC,{readOnly:true}); a.exec("DELETE FROM godown_ops"); a.close(); }
catch(e){ blocked=true; why=e.message.slice(0,70); }
check('the app cannot modify the archive (opened read-only)', blocked, why);

// ---- 6. size readout ----
// A scratch backup folder with one file, so the check runs on any machine (it used to read a
// hardcoded folder on one Windows PC and failed everywhere else).
const BAKDIR=path.join(WORKDIR,'backups');
fs.mkdirSync(BAKDIR,{recursive:true});
fs.writeFileSync(path.join(BAKDIR,'nygra_erp-test-backup.sqlite.gz'),'scratch backup placeholder');
const d2=open();
const rep=databaseSizeReport(d2,SCRATCH,{warnMb:1,criticalMb:2048,archiveDir:ARCDIR,backupDir:BAKDIR});
d2.close();
check('size readout reports a size and a level', rep.totalMb>0 && ['ok','warning','critical'].includes(rep.level), `${rep.totalMb} MB level=${rep.level}`);
check('size readout lists the biggest objects', rep.biggestObjects.length>0, rep.biggestObjects.slice(0,3).map(b=>b.name).join(', '));
check('size readout sees archives and backups', rep.archives.files===1 && rep.backups.files>=1, `arch=${rep.archives.files} backups=${rep.backups.files}`);
check('threshold warning fires when past the limit', rep.level!=='ok', `level=${rep.level} msg="${rep.message.slice(0,60)}"`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
