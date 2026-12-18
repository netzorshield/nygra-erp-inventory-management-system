#!/usr/bin/env bash
# =============================================================================
# NYGRA ERP — restore the database from a backup
#
#     sudo bash deploy/restore.sh /var/backups/nygra-erp/nygra_erp-20261215-090528.sqlite.gz
#
# The ERP is stopped first (a restore under a live writer would corrupt the file),
# the CURRENT database is set aside rather than deleted, the backup is verified
# BEFORE it is put in place, and the service is started again.
#
# Tested path: back up -> gunzip -> boot -> sign in -> stock figures intact.
# =============================================================================
set -euo pipefail

BACKUP_FILE="${1:-}"
DB_PATH="${DATABASE_PATH:-/var/lib/nygra-erp/nygra_erp.sqlite}"
NODE_BIN="${NODE_BIN:-$(command -v node || echo /usr/bin/node)}"

if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "Usage: sudo bash deploy/restore.sh <backup.sqlite.gz|backup.sqlite>" >&2
  echo "Available:" >&2
  ls -1t /var/backups/nygra-erp/nygra_erp-*.gz 2>/dev/null | head -10 >&2 || echo "  (none found)" >&2
  exit 1
fi
if [ "$(id -u)" -ne 0 ]; then
  echo "Run with sudo." >&2
  exit 1
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
STAGED="${TMP}/restore.sqlite"

echo "==> Unpacking the backup"
case "$BACKUP_FILE" in
  *.gz) gunzip -c "$BACKUP_FILE" > "$STAGED" ;;
  *)    cp "$BACKUP_FILE" "$STAGED" ;;
esac

echo "==> Verifying it BEFORE touching the live database"
"$NODE_BIN" -e '
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(process.argv[1], { readOnly: true });
const verdict = String(Object.values(db.prepare("PRAGMA integrity_check").get())[0]).toLowerCase();
if (verdict !== "ok") { console.error("  integrity_check: " + verdict); process.exit(1); }
const users = db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
const ops = db.prepare("SELECT COUNT(*) AS c FROM godown_ops").get().c;
if (users === 0) { console.error("  backup has no user accounts — refusing"); process.exit(1); }
console.log(`  ok — ${users} users, ${ops} ledger rows`);
' "$STAGED"

echo "==> Stopping the ERP"
systemctl stop nygra-erp || true

# Keep the database that is being replaced. If the restore turns out to be the wrong
# file, the current state is still right here.
if [ -f "$DB_PATH" ]; then
  ASIDE="${DB_PATH}.replaced-$(date +%Y%m%d-%H%M%S)"
  echo "==> Setting the current database aside at ${ASIDE}"
  mv "$DB_PATH" "$ASIDE"
  rm -f "${DB_PATH}-wal" "${DB_PATH}-shm"
fi

echo "==> Putting the backup in place"
install -o nygra -g nygra -m 640 "$STAGED" "$DB_PATH"

echo "==> Starting the ERP"
systemctl start nygra-erp
sleep 4
if curl -fsS --max-time 10 http://127.0.0.1:3001/api/health >/dev/null 2>&1; then
  echo "==> Restore complete — the ERP is answering."
else
  echo "==> Restore placed the file, but the ERP is not answering yet. Check:" >&2
  echo "    sudo journalctl -u nygra-erp -n 50" >&2
  exit 1
fi
