# NYGRA ERP — Deploying on Oracle Cloud Always Free

Everything here stays inside Oracle's **Always Free** allowances. Nothing in this guide
costs money, and no step requires upgrading to a paid plan.

> **Why this host.** The ERP is one resident Node process that owns one SQLite file and
> holds live-sync streams open to every computer. That needs a real VM with a real disk.
> Render's free tier has no persistent disk and its free Postgres expires 30 days after
> creation; Supabase pauses a free project after a week idle; Vercel and Netlify are
> built around per-request functions. Oracle Always Free gives a permanent VM with a
> persistent volume, which is the only free shape that fits without rewriting the app.

---

## 1. What you get, and what it costs you (nothing)

| Always Free resource | Allowance | What it means here |
|---|---|---|
| Compute | 2 × `VM.Standard.E2.1.Micro` (1 GB RAM each), **or** Ampere A1 at 1,500 OCPU-hours + 9,000 GB-hours/month (≈ 2 OCPU + 12 GB running continuously) | One VM runs the whole ERP |
| Block storage | **200 GB** total | Database + 30 backups use well under 1 GB |
| Outbound data | **10 TB/month** | The front-end is ~720 KB compressed; nowhere near the limit |
| Object Storage | 20 GB + 50,000 requests/month | Optional home for off-VM backups |

**Recommended shape:** Ampere A1 Flex, 1 OCPU / 6 GB — comfortably inside the monthly
allowance and far more headroom than the micro. If A1 capacity is unavailable in your
region (a common Oracle error), use `VM.Standard.E2.1.Micro`; the setup script adds swap
so the front-end build still succeeds on 1 GB.

**Region matters:** Always Free block volumes must be in your tenancy's **home region**.
Pick the region closest to Kozhikode when you create the account — it cannot be changed later.

---

## 2. The one rule that must never be broken

**This ERP runs as exactly ONE instance.**

The entire system lives in a single SQLite file and one process owns the write lock.
Two instances behind a load balancer would each open their own connection, and the
branches' stock figures would silently drift apart — the exact failure this deployment
exists to prevent. The server enforces it: with `NODE_ENV=production` it refuses to
start if `WEB_CONCURRENCY` or `INSTANCE_COUNT` is above 1.

Do not add a second service, and do not run it under `pm2` cluster mode or `node --cluster`.

---

## 3. Deployment

### 3.1 Create the VM (in the Oracle console)

1. **Compute → Instances → Create instance**
2. Image: **Canonical Ubuntu 24.04** (or 22.04)
3. Shape: `VM.Standard.A1.Flex`, 1 OCPU / 6 GB — or `VM.Standard.E2.1.Micro`
4. Save the SSH **private key** when prompted; it is shown only once
5. Assign a **public IPv4 address**
6. After it boots, note the public IP

### 3.2 Open the ports (two places — both are required)

`ufw` on the VM is only half the job; Oracle filters at the network level too.

**Oracle console:** Networking → Virtual Cloud Networks → your VCN → Security Lists →
Default Security List → **Add Ingress Rules**:

| Source | Protocol | Destination port |
|---|---|---|
| `0.0.0.0/0` | TCP | `80` |
| `0.0.0.0/0` | TCP | `443` |

### 3.3 Point a domain at it

Caddy needs a hostname to get a free Let's Encrypt certificate. Any of these work:

- A domain you own → add an **A record** to the VM's public IP
- A free **DuckDNS** or **No-IP** hostname → also to the public IP

Without HTTPS, sign-in cookies are not `Secure` and passwords cross the internet in the
clear. Do not run the ERP on plain HTTP.

### 3.4 Install

```bash
ssh -i /path/to/your-key.key ubuntu@YOUR_PUBLIC_IP

sudo apt-get update && sudo apt-get install -y git
git clone YOUR_REPO_URL nygra-erp
cd nygra-erp
sudo bash deploy/setup-server.sh
```

The script installs Node 22 and Caddy, creates the `nygra` service account, lays out
`/opt/nygra-erp` (code), `/var/lib/nygra-erp` (database) and `/var/backups/nygra-erp`,
**generates your secrets**, installs the systemd units, and enables the backup and
keep-alive timers. It is safe to re-run.

### 3.5 Finish the three manual steps

```bash
# 1. Your domain in the proxy config
sudo cp /opt/nygra-erp/deploy/Caddyfile /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile          # replace erp.example.com
sudo systemctl reload caddy

# 2. Check the generated secrets (and keep them private)
sudo cat /etc/nygra-erp/nygra-erp.env

# 3. Start it
sudo systemctl start nygra-erp
sudo journalctl -u nygra-erp -f
```

A healthy start looks like:

```
[stock] balance projection built — ch:74 pk:175 fg:77
[stock] zero-stock floor active on chemical, packing & FG balances
[audit] immutable audit triggers active on 30 tables
[vault] Super Admin credential vault ACTIVE (AES-256-GCM...)
NYGRA ERP Smart Unified Backend API running on port 3001 (production)
```

Then open `https://your-domain/` from any computer.

---

## 4. Moving your existing data to the server

The database is **not** in the repository. Copy it up explicitly:

```bash
# From your Windows machine (PowerShell), with the ERP stopped on BOTH ends:
scp -i your-key.key "H:\nygra-erp inventory management system\nygra_erp.sqlite" ubuntu@YOUR_IP:/tmp/

# Then on the VM:
sudo systemctl stop nygra-erp
sudo install -o nygra -g nygra -m 640 /tmp/nygra_erp.sqlite /var/lib/nygra-erp/nygra_erp.sqlite
sudo rm -f /var/lib/nygra-erp/nygra_erp.sqlite-wal /var/lib/nygra-erp/nygra_erp.sqlite-shm
sudo rm /tmp/nygra_erp.sqlite
sudo systemctl start nygra-erp
```

**Stop the local ERP before copying.** Its graceful shutdown folds the write-ahead log
back into the `.sqlite` file, which is what makes the single file complete. Copying while
it runs can leave the newest vouchers behind in the `-wal` file.

**If you use the credential vault:** carry `CREDENTIAL_VAULT_KEY` over from your local
setup into `/etc/nygra-erp/nygra-erp.env`, or the stored passwords in the copied database
will not decrypt. Sign-in is unaffected either way — only the Super Admin's *view* breaks.

---

## 5. Backups

Running automatically every 6 hours, plus 10 minutes after boot.

```bash
systemctl list-timers nygra-erp-backup.timer   # when it next runs
sudo systemctl start nygra-erp-backup.service  # run one now
ls -lh /var/backups/nygra-erp/
journalctl -u nygra-erp-backup -n 30           # what happened last time
```

Each backup uses SQLite's `VACUUM INTO`, so it is taken **while the ERP keeps serving**
and is a complete, self-contained file — no `-wal` needed beside it. Every backup is
verified (`integrity_check` plus a real row count) and deleted if it fails, so whatever
is in the folder is restorable. 30 are kept; each is well under a megabyte compressed.

**Get them off the VM.** A backup that only exists on the instance disappears with the
instance. Set `BACKUP_REMOTE_DIR` in the environment file, or pull them down on a
schedule from your own machine:

```bash
scp -i your-key.key ubuntu@YOUR_IP:/var/backups/nygra-erp/*.gz "D:\nygra-backups\"
```

### Restoring

```bash
sudo bash /opt/nygra-erp/deploy/restore.sh /var/backups/nygra-erp/nygra_erp-YYYYMMDD-HHMMSS.sqlite.gz
```

It verifies the backup **before** replacing anything and sets the current database aside
as `nygra_erp.sqlite.replaced-<timestamp>` rather than deleting it.

---

## 6. The keep-alive (do not remove it)

Oracle's Always Free terms state that **idle instances may be reclaimed**. An instance
counts as idle when, across a **7-day window**, *all* of these hold:

- CPU utilization at the 95th percentile is **under 20%**
- Network utilization is **under 20%**
- Memory utilization is **under 20%** *(Ampere/A1 shapes only)*

Because every condition must be true, defeating any one protects the VM.
`deploy/keepalive.sh` runs every 10 minutes and generates a short burst of real CPU work,
which lifts the 95th-percentile CPU figure above the line. It runs at `Nice=19` with idle
I/O priority, so real ERP requests always take precedence.

It matters most at **nights and weekends** — precisely when a factory system looks idle.

```bash
systemctl list-timers nygra-erp-keepalive.timer
journalctl -u nygra-erp-keepalive -n 20
```

The keep-alive also pings `/api/health` each run, so the journal doubles as an uptime log.

> This mitigates a published rule; Oracle does not document how it samples. Keep backups
> off the VM regardless, and glance at the instance in the console occasionally.

---

## 7. Updating the ERP

```bash
cd ~/nygra-erp && git pull
sudo bash deploy/setup-server.sh     # idempotent; re-syncs code and deps
sudo systemctl restart nygra-erp
```

`setup-server.sh` never touches `/var/lib/nygra-erp` (the database) or an existing
`/etc/nygra-erp/nygra-erp.env` (the secrets), so updating cannot lose data or credentials.

---

## 8. Day-to-day commands

```bash
sudo systemctl status nygra-erp          # is it running
sudo journalctl -u nygra-erp -f          # live log
sudo systemctl restart nygra-erp         # restart (graceful: closes streams, checkpoints WAL)
sudo systemctl reload caddy              # after a Caddyfile change
curl -s localhost:3001/api/health        # quick check from on the VM
df -h /                                  # disk headroom
free -m                                  # memory headroom
```

**Health checks inside the app** (sign in as Super Admin):
- `/api/stock-balances/verify` — ledger vs. balances; `drift` must be empty
- `/api/audit-trail/verify` — the audit chain is unbroken

---

## 9. Security checklist before you let staff in

- [ ] **Change the Super Admin password.** It ships on a shared default.
- [ ] Every staff account has its own password (Admin → Team Member → Sign-in Password)
- [ ] `JWT_SECRET` is set and at least 32 characters — the server refuses to start otherwise
- [ ] `/etc/nygra-erp/nygra-erp.env` is `chmod 600`, owned by `root`
- [ ] HTTPS works and HTTP redirects to it
- [ ] `TRUST_PROXY=1` is set, so audit rows record real client IPs
- [ ] At least one backup has been copied off the VM
- [ ] A restore has been tried once, before you need it
- [ ] `CREDENTIAL_VAULT_KEY` is **not** stored in the backup folder
- [ ] Staff have been told their password is visible to the MD, so nobody reuses a personal one

---

## 10. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `[FATAL] ... JWT_SECRET is missing` | Set a 32+ character `JWT_SECRET` in the environment file |
| `[FATAL] ... must run as exactly ONE instance` | `WEB_CONCURRENCY`/`INSTANCE_COUNT` is above 1 — remove it |
| Site unreachable, Caddy running | Ingress rules missing in the **Oracle console** (§3.2) |
| Certificate not issued | DNS A record not pointing at the VM yet; `journalctl -u caddy -n 50` |
| Live sync not updating other computers | `flush_interval -1` missing from the Caddyfile |
| Instance vanished | Idle reclamation — restore from an **off-VM** backup (§5) |
| `no space left on device` | `df -h`; lower `BACKUP_KEEP` or move backups off the VM |
| Out of memory on the micro shape | Swap (the setup script adds 2 GB) and `--max-old-space-size=512` in the service unit |
| Super Admin cannot view a password | That account has not been reset since the vault was enabled, or `CREDENTIAL_VAULT_KEY` differs from the one used to store it |
