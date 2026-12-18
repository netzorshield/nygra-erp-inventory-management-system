#!/usr/bin/env node
// =============================================================================
// NYGRA ERP — Consistent online backup of the SQLite database
//
// WHY NOT `cp nygra_erp.sqlite backup.sqlite`
// ------------------------------------------
// The ERP runs in WAL mode, so at any moment some committed transactions live in
// nygra_erp.sqlite-wal and not yet in the main file. Copying the main file alone can
// therefore produce a backup that is missing the newest work, or — if a checkpoint is
// running mid-copy — one that is torn and will not open.
//
// VACUUM INTO asks SQLite itself to write a complete, consistent, already-compacted
// copy while the server keeps serving. The result is a single self-contained file that
// needs no -wal or -shm alongside it, so it can be copied, zipped or carried on a USB
// stick safely.
//
//   node scripts/backup_sqlite.mjs <dbPath> <backupDir> [--keep N] [--quiet]
//
// Exits non-zero on failure so a systemd timer / cron job registers the error.
// =============================================================================
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const positional = args.filter((a) => !a.startsWith('--'));
const keepIdx = args.indexOf('--keep');
const KEEP = keepIdx !== -1 ? Math.max(1, Number(args[keepIdx + 1]) || 14) : 14;
const QUIET = flags.has('--quiet');

const dbPath = positional[0];
const backupDir = positional[1];
if (!dbPath || !backupDir) {
  console.error('Usage: node scripts/backup_sqlite.mjs <dbPath> <backupDir> [--keep N] [--quiet]');
  process.exit(2);
}
const log = (...m) => {
  if (!QUIET) console.log(...m);
};

if (!fs.existsSync(dbPath)) {
  console.error(`[backup] FAILED — no database at ${dbPath}`);
  process.exit(1);
}
fs.mkdirSync(backupDir, { recursive: true });

// Local time, filename-safe: a backup is read by a person deciding what to restore.
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
const target = path.join(backupDir, `nygra_erp-${stamp}.sqlite`);

let db;
try {
  // Read-only: a backup must never be able to alter the live database.
  db = new DatabaseSync(dbPath, { readOnly: true });
  // Escape single quotes for the SQL string literal.
  db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  db.close();
} catch (err) {
  try {
    db?.close();
  } catch {}
  console.error(`[backup] FAILED — ${err?.message}`);
  try {
    if (fs.existsSync(target)) fs.unlinkSync(target);
  } catch {}
  process.exit(1);
}

// Verify the copy actually opens and carries the ERP's own tables before trusting it.
try {
  const check = new DatabaseSync(target, { readOnly: true });
  const integrity = check.prepare('PRAGMA integrity_check').get();
  const verdict = String(Object.values(integrity || {})[0] || '').toLowerCase();
  const users = check.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  const ops = check.prepare('SELECT COUNT(*) AS c FROM godown_ops').get().c;
  const balances = check.prepare('SELECT COUNT(*) AS c FROM stock_balances').get().c;
  check.close();
  if (verdict !== 'ok') throw new Error(`integrity_check returned "${verdict}"`);
  if (users === 0) throw new Error('backup contains no user accounts');
  log(`[backup] ${path.basename(target)} — ${users} users, ${ops} ledger rows, ${balances} balances, integrity ok`);
} catch (err) {
  console.error(`[backup] FAILED verification — ${err?.message}`);
  try {
    if (fs.existsSync(target)) fs.unlinkSync(target);
  } catch {}
  process.exit(1);
}

// Compress: an ERP database is mostly text and shrinks hard, which matters on a small disk.
try {
  const raw = fs.readFileSync(target);
  fs.writeFileSync(`${target}.gz`, zlib.gzipSync(raw, { level: 9 }));
  fs.unlinkSync(target);
  const mb = (n) => `${(n / 1024 / 1024).toFixed(2)} MB`;
  log(`[backup] compressed ${mb(raw.length)} -> ${mb(fs.statSync(`${target}.gz`).size)}`);
} catch (err) {
  log(`[backup] kept uncompressed (${err?.message})`);
}

// Rotate: keep the newest N, delete the rest. Prevents a full disk from stopping the ERP.
try {
  const kept = fs
    .readdirSync(backupDir)
    .filter((f) => /^nygra_erp-\d{8}-\d{6}\.sqlite(\.gz)?$/.test(f))
    .sort()
    .reverse();
  for (const stale of kept.slice(KEEP)) {
    fs.unlinkSync(path.join(backupDir, stale));
    log(`[backup] removed old backup ${stale}`);
  }
  log(`[backup] ${Math.min(kept.length, KEEP)} backup(s) retained in ${backupDir}`);
} catch (err) {
  log(`[backup] rotation skipped (${err?.message})`);
}
