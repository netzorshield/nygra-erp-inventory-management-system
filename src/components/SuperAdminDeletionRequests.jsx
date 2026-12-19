import React from 'react';
import { AlertTriangle, ShieldAlert, X, Clock, UserX, CheckCircle2, XCircle } from 'lucide-react';
import { apiUrl, subscribeErpEvents } from '../utils/apiClient.js';

// Two-step Super Admin deletion: the TARGET sees a banner and must approve (with their
// password) or reject; the REQUESTER sees the status of what they raised and can withdraw it.
// The server enforces every rule; this component only presents them.

const fmt = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString();
};

const STATUS_STYLE = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-rose-50 text-rose-800 border-rose-200',
  rejected: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  expired: 'bg-slate-100 text-slate-600 border-slate-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200'
};

const DISMISS_KEY = 'nygra_sa_deletion_dismissed';
const readDismissed = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISS_KEY) || '[]'));
  } catch {
    return new Set();
  }
};

export async function fetchAdminDeletionRequests() {
  const res = await fetch(apiUrl('/api/admin-deletion-requests'), { cache: 'no-store' });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Failed to load deletion requests.');
  return json;
}

export function useAdminDeletionRequests(enabled, refreshKey) {
  const [state, setState] = React.useState({ incoming: [], outgoing: [], loaded: false });
  const load = React.useCallback(async () => {
    if (!enabled) return;
    try {
      const json = await fetchAdminDeletionRequests();
      setState({ incoming: json.incoming || [], outgoing: json.outgoing || [], loaded: true });
    } catch {
      // 403 while in Hyper Jump, or offline: show nothing rather than an error banner.
      setState((s) => ({ ...s, loaded: true }));
    }
  }, [enabled]);
  React.useEffect(() => {
    load();
  }, [load, refreshKey]);
  React.useEffect(() => {
    if (!enabled) return undefined;
    const t = setInterval(load, 60000);
    // A request decided by the other admin does not change the shared bootstrap data, so
    // refreshKey alone would miss it: listen to the live stream for deletion/user events.
    let pending = null;
    const unsubscribe = subscribeErpEvents((evt) => {
      const path = String(evt?.path || '');
      if (!evt?.resync && !/\/api\/(admin-deletion-requests|users)\b/.test(path)) return;
      clearTimeout(pending);
      pending = setTimeout(load, 300);
    });
    return () => {
      clearInterval(t);
      clearTimeout(pending);
      unsubscribe();
    };
  }, [enabled, load]);
  return { ...state, reload: load };
}

function ReviewModal({ request, onClose, onDone, onAccountDeleted }) {
  const [password, setPassword] = React.useState('');
  const [understood, setUnderstood] = React.useState(false);
  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState('');
  const [error, setError] = React.useState('');

  const post = async (action, body) => {
    const res = await fetch(apiUrl(`/api/admin-deletion-requests/${encodeURIComponent(request.id)}/${action}`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, json };
  };

  const approve = async () => {
    setError('');
    if (!understood) {
      setError('Tick the box to confirm you understand your account will be deleted.');
      return;
    }
    if (!password) {
      setError('Enter your current password to confirm it is you.');
      return;
    }
    setBusy('approve');
    try {
      const { ok, json } = await post('approve', { password });
      if (!ok) {
        setPassword('');
        setError(json.error || 'Approval failed.');
        if (json.code === 'TOO_MANY_ATTEMPTS' || json.code === 'REQUEST_NOT_PENDING' || json.code === 'REQUEST_EXPIRED' || json.code === 'REQUESTER_INVALID') {
          onDone?.();
        }
        return;
      }
      onAccountDeleted?.(json.message || 'Your account has been deleted.');
    } finally {
      setBusy('');
    }
  };

  const reject = async () => {
    setError('');
    setBusy('reject');
    try {
      const { ok, json } = await post('reject', { note });
      if (!ok) {
        setError(json.error || 'Could not reject the request.');
        return;
      }
      onDone?.(json.message || 'Request rejected.');
      onClose();
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" data-sa-deletion-modal>
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-rose-200 overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-rose-50 border-b border-rose-200">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-700" />
            <h3 className="text-sm font-black text-rose-900">Request to delete your Super Admin account</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-rose-100 cursor-pointer" aria-label="Close">
            <X className="w-4 h-4 text-rose-800" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <dl className="grid grid-cols-3 gap-x-3 gap-y-2">
            <dt className="font-bold text-slate-500">Requested by</dt>
            <dd className="col-span-2 font-black text-slate-900" data-field="requester">{request.requester_name}</dd>
            <dt className="font-bold text-slate-500">Requested on</dt>
            <dd className="col-span-2 text-slate-800">{fmt(request.created_at)}</dd>
            <dt className="font-bold text-slate-500">Expires</dt>
            <dd className="col-span-2 text-slate-800">{fmt(request.expires_at)}</dd>
            <dt className="font-bold text-slate-500">Reason</dt>
            <dd className="col-span-2 text-slate-800 whitespace-pre-wrap" data-field="reason">{request.reason || '— none given —'}</dd>
          </dl>

          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-amber-900 leading-relaxed">
            Nothing happens unless you approve. If you approve, your account is deleted, you are signed out on every device, and you will not be able to sign in again. If you did not expect this, choose <strong>Reject Request</strong>.
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 font-bold text-rose-700" data-sa-deletion-error>
              {error}
            </div>
          )}

          <div className="rounded-xl border border-rose-200 p-3 space-y-2.5">
            <div className="text-[11px] font-black uppercase tracking-wider text-rose-800">Approve deletion</div>
            <label className="flex items-start gap-2 cursor-pointer">
              <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="mt-0.5 w-4 h-4 accent-rose-600" data-field="understood" />
              <span className="text-slate-700">I understand my Super Admin account will be permanently deleted.</span>
            </label>
            <input
              type="password"
              autoComplete="current-password"
              placeholder="Your current password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              data-field="approve-password"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none"
            />
            <p className="text-[10px] text-slate-500">
              {request.attempts_left != null ? `${request.attempts_left} password attempt(s) allowed before the request is cancelled automatically.` : ''}
            </p>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={approve}
              data-action="approve-deletion"
              className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-black cursor-pointer"
            >
              {busy === 'approve' ? 'Deleting…' : 'Approve Deletion'}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 p-3 space-y-2.5">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-700">Reject</div>
            <input
              type="text"
              maxLength={500}
              placeholder="Optional note to the requester"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              data-field="reject-note"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={reject}
              data-action="reject-deletion"
              className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-black cursor-pointer"
            >
              {busy === 'reject' ? 'Rejecting…' : 'Reject Request'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Banner (target) + status card (requester), shown at the top of every page for Super Admins.
export default function SuperAdminDeletionRequests({ enabled, refreshKey, onAccountDeleted }) {
  const { incoming, outgoing, reload } = useAdminDeletionRequests(enabled, refreshKey);
  const [reviewing, setReviewing] = React.useState(null);
  const [notice, setNotice] = React.useState('');
  const [dismissed, setDismissed] = React.useState(readDismissed);

  if (!enabled) return null;

  const weekAgo = Date.now() - 7 * 86400000;
  const visibleOutgoing = outgoing.filter(
    (r) => r.status === 'pending' || (!dismissed.has(r.id) && new Date(r.updated_at).getTime() > weekAgo)
  );

  const dismiss = (id) => {
    const next = new Set(dismissed);
    next.add(id);
    setDismissed(next);
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify([...next].slice(-100)));
    } catch {}
  };

  const cancel = async (id) => {
    const res = await fetch(apiUrl(`/api/admin-deletion-requests/${encodeURIComponent(id)}/cancel`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
    const json = await res.json().catch(() => ({}));
    setNotice(res.ok ? 'Deletion request withdrawn.' : json.error || 'Could not withdraw the request.');
    reload();
  };

  if (incoming.length === 0 && visibleOutgoing.length === 0 && !notice) return null;

  return (
    <div className="space-y-3" data-sa-deletion-center>
      {incoming.map((r) => (
        <div key={r.id} className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 flex flex-wrap items-center justify-between gap-3" data-sa-deletion-banner={r.id}>
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-black text-rose-900">
                {r.requester_name} has requested to delete your Super Admin account.
              </div>
              <div className="text-[11px] text-rose-800/80 mt-0.5">
                Requested {fmt(r.created_at)} · expires {fmt(r.expires_at)}. Nothing happens unless you approve it.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReviewing(r)}
            data-action="review-deletion"
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
          >
            Review Request
          </button>
        </div>
      ))}

      {visibleOutgoing.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2" data-sa-deletion-outgoing>
          <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-slate-600">
            <UserX className="w-4 h-4" /> Super Admin deletion requests you raised
          </div>
          {visibleOutgoing.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-slate-100 pt-2" data-sa-deletion-outgoing-row={r.status}>
              <div className="min-w-0">
                <span className="font-bold text-slate-900">{r.target_name}</span>
                <span className={`ml-2 px-2 py-0.5 rounded-full border text-[10px] font-black uppercase ${STATUS_STYLE[r.status] || ''}`}>{r.status}</span>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {r.status === 'pending' && (
                    <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> Waiting for {r.target_name} to approve · expires {fmt(r.expires_at)}</span>
                  )}
                  {r.status === 'rejected' && (
                    <span className="inline-flex items-center gap-1"><XCircle className="w-3 h-3" /> {r.target_name} declined on {fmt(r.decided_at)}{r.decision_note ? ` — “${r.decision_note}”` : ''}</span>
                  )}
                  {r.status === 'approved' && (
                    <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Approved and account deleted on {fmt(r.decided_at)}</span>
                  )}
                  {r.status === 'expired' && <span>Expired unanswered on {fmt(r.expires_at)}</span>}
                  {r.status === 'cancelled' && <span>Cancelled{r.decision_note ? ` — ${r.decision_note}` : ''}</span>}
                </div>
              </div>
              {r.status === 'pending' ? (
                <button type="button" onClick={() => cancel(r.id)} data-action="cancel-deletion" className="px-3 py-1.5 rounded-lg border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer">
                  Withdraw
                </button>
              ) : (
                <button type="button" onClick={() => dismiss(r.id)} className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer" aria-label="Dismiss">
                  <X className="w-3.5 h-3.5 text-slate-400" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 flex items-center justify-between gap-2" data-sa-deletion-notice>
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer" aria-label="Dismiss"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {reviewing && (
        <ReviewModal
          request={reviewing}
          onClose={() => setReviewing(null)}
          onDone={(msg) => {
            if (msg) setNotice(msg);
            reload();
          }}
          onAccountDeleted={onAccountDeleted}
        />
      )}
    </div>
  );
}
