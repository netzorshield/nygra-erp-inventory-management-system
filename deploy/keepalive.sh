#!/usr/bin/env bash
# =============================================================================
# NYGRA ERP — Oracle Always Free idle-reclamation guard
#
# THE RULE THIS DEFENDS AGAINST (Oracle's own, from their Always Free docs)
# ------------------------------------------------------------------------
# "Idle Always Free compute instances may be reclaimed by Oracle." An instance counts
# as idle when, during a 7-DAY period, ALL of the following are true:
#
#     * CPU utilization for the 95th percentile is less than 20%
#     * Network utilization is less than 20%
#     * Memory utilization is less than 20%   (Ampere/A1 shapes only)
#
# Because EVERY condition must hold, defeating ANY ONE of them protects the VM.
# CPU is the cheapest to move, so this script raises the 95th-percentile CPU figure.
#
# WHY A SHORT BURST, AND WHY THAT IS ENOUGH
# -----------------------------------------
# "95th percentile under 20%" means that more than 5% of samples must sit at or above
# 20% for the VM to count as busy. Running a brief, genuine burn on a timer puts well
# over 5% of samples above the line, while leaving the machine idle the rest of the
# time for the ERP itself. The default below (50 seconds every 10 minutes, one core)
# is roughly 8% of wall-clock at full tilt on that core — comfortably past the 5%
# threshold with margin, and small enough that it never competes with real users.
#
# This is a mitigation for a published rule, not a guarantee: Oracle does not publish
# how it samples. Check the instance is still running now and then, and keep backups
# off the VM (deploy/backup.sh does this).
#
# Tunables (set in /etc/nygra-erp/nygra-erp.env):
#   KEEPALIVE_SECONDS   seconds of CPU burn per run   (default 50)
#   KEEPALIVE_URL       health endpoint to poll       (default http://127.0.0.1:3001/api/health)
# =============================================================================
set -uo pipefail

BURN_SECONDS="${KEEPALIVE_SECONDS:-50}"
HEALTH_URL="${KEEPALIVE_URL:-http://127.0.0.1:3001/api/health}"

# --- 1. Confirm the ERP is actually answering ---------------------------------
# A keep-alive that holds a VM alive while the ERP is dead helps nobody, so the
# health check runs first and its result is logged for the journal.
if command -v curl >/dev/null 2>&1; then
  if curl -fsS --max-time 10 "$HEALTH_URL" >/dev/null 2>&1; then
    echo "[keepalive] ERP healthy at ${HEALTH_URL}"
  else
    echo "[keepalive] WARNING: ERP did not answer at ${HEALTH_URL} — check: systemctl status nygra-erp"
  fi
fi

# --- 2. Raise the 95th-percentile CPU above Oracle's 20% idle line -------------
# Deliberately ONE core only: on a 1-OCPU shape this is the whole machine for a
# moment, but the work is trivial and nice'd, so the ERP still answers immediately.
echo "[keepalive] generating ${BURN_SECONDS}s of CPU activity to stay above the idle threshold"
end=$(( $(date +%s) + BURN_SECONDS ))
# A pure-shell arithmetic loop: no dependency on stress-ng, python or openssl.
while [ "$(date +%s)" -lt "$end" ]; do
  : $(( 7919 * 7907 % 104729 ))
done

# --- 3. A little network traffic, for the network side of the rule -------------
# Cheap and bounded. Also proves the VM still has working egress.
if command -v curl >/dev/null 2>&1; then
  curl -fsS --max-time 15 -o /dev/null https://checkip.amazonaws.com 2>/dev/null \
    && echo "[keepalive] outbound network ok" \
    || echo "[keepalive] outbound network check skipped"
fi

echo "[keepalive] done"
