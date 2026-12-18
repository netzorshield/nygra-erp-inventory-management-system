#!/usr/bin/env bash
# =============================================================================
# NYGRA ERP — one-shot provisioning for an Oracle Cloud Always Free VM
#
# Run ONCE on a fresh Ubuntu 22.04/24.04 instance, as a user with sudo:
#     sudo bash deploy/setup-server.sh
#
# It installs Node and Caddy, creates the service account and data directories,
# installs the systemd units, and opens the firewall. It does NOT start the ERP:
# you still have to fill in /etc/nygra-erp/nygra-erp.env (the secrets) and put your
# domain in /etc/caddy/Caddyfile. The script tells you exactly what is left at the end.
#
# Safe to re-run: every step is idempotent.
# =============================================================================
set -euo pipefail

APP_DIR="/opt/nygra-erp"
DATA_DIR="/var/lib/nygra-erp"
BACKUP_DIR="/var/backups/nygra-erp"
ENV_DIR="/etc/nygra-erp"
SERVICE_USER="nygra"
NODE_MAJOR="22"

say() { printf '\n\033[1;36m==> %s\033[0m\n' "$1"; }
warn() { printf '\033[1;33m    %s\033[0m\n' "$1"; }

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this with sudo: sudo bash deploy/setup-server.sh" >&2
  exit 1
fi

# The script must be run from inside the cloned repository.
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ ! -f "${SRC_DIR}/server.js" ]; then
  echo "Could not find server.js — run this from inside the cloned repository." >&2
  exit 1
fi

say "1/9  Base packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq curl ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https ufw >/dev/null

say "2/9  Node.js ${NODE_MAJOR}"
# node:sqlite (the ERP's database driver) is built into Node 22+; no native module to compile.
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | sed 's/v\([0-9]*\).*/\1/')" -lt "$NODE_MAJOR" ]; then
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
echo "    node $(node -v)"

say "3/9  Caddy (automatic HTTPS)"
if ! command -v caddy >/dev/null 2>&1; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  apt-get update -qq
  apt-get install -y -qq caddy >/dev/null
fi
echo "    $(caddy version | head -1)"

say "4/9  Service account and directories"
id -u "$SERVICE_USER" >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$SERVICE_USER"
mkdir -p "$APP_DIR" "$DATA_DIR" "$BACKUP_DIR" "$ENV_DIR" /var/log/caddy

say "5/9  Application files -> ${APP_DIR}"
# Copy the repo, leaving out the dev-only bulk and anything secret.
tar -C "$SRC_DIR" \
    --exclude='.git' --exclude='node_modules' --exclude='*.sqlite' \
    --exclude='*.sqlite-wal' --exclude='*.sqlite-shm' --exclude='.env' \
    -cf - . | tar -C "$APP_DIR" -xf -

say "6/9  Production dependencies"
cd "$APP_DIR"
if [ -f package-lock.json ]; then
  npm ci --omit=dev --no-audit --no-fund >/dev/null 2>&1 || npm install --omit=dev --no-audit --no-fund >/dev/null
else
  npm install --omit=dev --no-audit --no-fund >/dev/null
fi

# The front-end bundle is built here if it was not committed. `vite build` needs more
# memory than a 1 GB instance has spare, so add temporary swap if the build is needed.
if [ ! -f "${APP_DIR}/dist/index.html" ]; then
  say "6b/9  Building the front-end (no dist/ found)"
  total_mb="$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)"
  if [ "$total_mb" -lt 2048 ] && [ ! -f /swapfile ]; then
    warn "Only ${total_mb} MB RAM — adding a 2 GB swap file so the build can finish."
    fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
    grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
  npm install --no-audit --no-fund >/dev/null
  npm run build
fi

chown -R "$SERVICE_USER":"$SERVICE_USER" "$APP_DIR" "$DATA_DIR" "$BACKUP_DIR"
chmod +x "${APP_DIR}/deploy/"*.sh

say "7/9  Environment file"
if [ ! -f "${ENV_DIR}/nygra-erp.env" ]; then
  cp "${APP_DIR}/deploy/nygra-erp.env.template" "${ENV_DIR}/nygra-erp.env"
  # Pre-generate the two secrets so nobody is tempted to invent a weak one.
  JWT="$(node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))")"
  VAULT="$(node -e "console.log(require('crypto').randomBytes(32).toString('base64'))")"
  SEED="$(node -e "console.log(require('crypto').randomBytes(12).toString('base64url'))")"
  sed -i "s|^JWT_SECRET=.*|JWT_SECRET=${JWT}|" "${ENV_DIR}/nygra-erp.env"
  sed -i "s|^CREDENTIAL_VAULT_KEY=.*|CREDENTIAL_VAULT_KEY=${VAULT}|" "${ENV_DIR}/nygra-erp.env"
  sed -i "s|^SEED_SUPERADMIN_PASSWORD=.*|SEED_SUPERADMIN_PASSWORD=${SEED}|" "${ENV_DIR}/nygra-erp.env"
  echo "    Generated JWT_SECRET, CREDENTIAL_VAULT_KEY and SEED_SUPERADMIN_PASSWORD."
else
  echo "    ${ENV_DIR}/nygra-erp.env already exists — left untouched."
fi
chown root:root "${ENV_DIR}/nygra-erp.env"
chmod 600 "${ENV_DIR}/nygra-erp.env"

say "8/9  systemd units"
cp "${APP_DIR}/deploy/nygra-erp.service"            /etc/systemd/system/
cp "${APP_DIR}/deploy/nygra-erp-backup.service"     /etc/systemd/system/
cp "${APP_DIR}/deploy/nygra-erp-backup.timer"       /etc/systemd/system/
cp "${APP_DIR}/deploy/nygra-erp-keepalive.service"  /etc/systemd/system/
cp "${APP_DIR}/deploy/nygra-erp-keepalive.timer"    /etc/systemd/system/
systemctl daemon-reload
systemctl enable nygra-erp.service >/dev/null 2>&1 || true
systemctl enable --now nygra-erp-backup.timer >/dev/null
systemctl enable --now nygra-erp-keepalive.timer >/dev/null
echo "    backup timer and keep-alive timer are enabled and running."

say "9/9  Firewall"
# Oracle instances also have a cloud-level Security List / NSG — opening ufw is only
# half the job, which is why the checklist below mentions the console as well.
ufw allow OpenSSH >/dev/null 2>&1 || true
ufw allow 80/tcp  >/dev/null 2>&1 || true
ufw allow 443/tcp >/dev/null 2>&1 || true
ufw --force enable >/dev/null 2>&1 || true
# Oracle's Ubuntu images also filter with iptables; persist the same two ports there.
if command -v netfilter-persistent >/dev/null 2>&1; then
  iptables -I INPUT -p tcp --dport 80  -j ACCEPT 2>/dev/null || true
  iptables -I INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || true
  netfilter-persistent save >/dev/null 2>&1 || true
fi

cat <<'FINISH'

===============================================================================
  Provisioning finished. THREE THINGS ARE LEFT, and the ERP is not running yet.
===============================================================================

  1. Put your domain in the proxy config, then reload it:
         sudo cp /opt/nygra-erp/deploy/Caddyfile /etc/caddy/Caddyfile
         sudo nano /etc/caddy/Caddyfile          # replace erp.example.com
         sudo systemctl reload caddy

  2. Open ports 80 and 443 in the ORACLE CONSOLE too (ufw alone is not enough):
         Networking -> Virtual Cloud Networks -> your VCN -> Security Lists
         -> Add Ingress Rules for TCP 80 and 443 from 0.0.0.0/0

  3. Start the ERP and watch it come up:
         sudo systemctl start nygra-erp
         sudo journalctl -u nygra-erp -f

  Check the secrets that were generated for you (keep them off the internet):
         sudo cat /etc/nygra-erp/nygra-erp.env

  Restoring a backup, and the full runbook:
         /opt/nygra-erp/deploy/DEPLOY-ORACLE.md

FINISH
