#!/usr/bin/env bash
# =============================================================================
# NYGRA ERP — automatic database backup
#
# Calls scripts/backup_sqlite.mjs, which uses SQLite's own VACUUM INTO. That matters:
# the ERP runs in WAL mode, so plain `cp` of the .sqlite file can miss the newest
# committed work or catch the file mid-checkpoint. VACUUM INTO writes a complete,
# consistent, self-contained copy WHILE the ERP keeps serving — no downtime, and no
# need to keep the -wal and -shm files beside it.
#
# Each backup is verified (integrity_check plus a real row count) before it replaces
# anything, then gzipped, then rotated. A backup that cannot be opened is deleted
# rather than kept, so what remains in the folder is always restorable.
#
# OFF-MACHINE COPIES
# ------------------
# A backup that only exists on the VM is not a backup: Oracle reclaiming the instance
# would take it along with the database. Set BACKUP_REMOTE_DIR to somewhere off the
# machine — an Oracle Object Storage bucket (20 GB is Always Free), a second VM, or a
# folder synced to your own computer — and the newest file is copied there too.
# =============================================================================
set -uo pipefail

# A backup is a complete copy of the ERP: every user row and the whole AES-GCM
# credential vault. Written with the default umask it would land group- and
# world-readable, so anyone with a shell on the VM could carry the database away.
# 077 makes each new backup readable only by the account that runs this script.
umask 077

APP_DIR="${APP_DIR:-/opt/nygra-erp}"
# Resolve node rather than hardcoding a path: NodeSource installs to /usr/bin/node, but a
# manual or nvm install lands elsewhere, and a wrong path fails the backup silently at 3am.
NODE_BIN="${NODE_BIN:-$(command -v node || echo /usr/bin/node)}"
DB_PATH="${DATABASE_PATH:-/var/lib/nygra-erp/nygra_erp.sqlite}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/nygra-erp}"
KEEP="${BACKUP_KEEP:-30}"
REMOTE_DIR="${BACKUP_REMOTE_DIR:-}"

if [ ! -f "$DB_PATH" ]; then
  echo "[backup] FAILED — no database at $DB_PATH"
  exit 1
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR" 2>/dev/null || true

if ! "$NODE_BIN" "${APP_DIR}/scripts/backup_sqlite.mjs" "$DB_PATH" "$BACKUP_DIR" --keep "$KEEP"; then
  echo "[backup] FAILED — scripts/backup_sqlite.mjs reported an error; nothing was rotated."
  exit 1
fi

# --- Copy the newest backup off the machine -----------------------------------
if [ -n "$REMOTE_DIR" ]; then
  newest="$(ls -1t "$BACKUP_DIR"/nygra_erp-*.sqlite.gz 2>/dev/null | head -n 1 || true)"
  if [ -n "$newest" ]; then
    if [ -d "$REMOTE_DIR" ] || mkdir -p "$REMOTE_DIR" 2>/dev/null; then
      cp -f "$newest" "$REMOTE_DIR"/ && echo "[backup] copied $(basename "$newest") to $REMOTE_DIR"
    else
      echo "[backup] WARNING: BACKUP_REMOTE_DIR=$REMOTE_DIR is not writable; the only copy is on this VM."
    fi
  fi
else
  echo "[backup] NOTE: BACKUP_REMOTE_DIR is not set — backups exist only on this VM."
fi

# --- Guard the disk -----------------------------------------------------------
# An Always Free boot volume is ~47-50 GB. A full disk stops the ERP writing, so warn early.
used_pct="$(df --output=pcent "$BACKUP_DIR" 2>/dev/null | tail -1 | tr -dc '0-9')"
if [ -n "${used_pct:-}" ] && [ "$used_pct" -ge 85 ]; then
  echo "[backup] WARNING: disk is ${used_pct}% full. Lower BACKUP_KEEP or move older backups off the VM."
fi

echo "[backup] complete"
