import React from 'react';
import { History, ChevronDown, ChevronRight } from 'lucide-react';
import { apiUrl } from '../utils/apiClient.js';

// Change history of one account, from the append-only user_management_audit_log: who changed
// what (before → after), refused attempts included. Super Admin only (the API refuses others).

const ACTION_LABELS = {
  USER_CREATED: 'Account created',
  SUPER_ADMIN_CREATED: 'Super Admin account created',
  USER_UPDATED: 'Profile edited',
  ROLE_CHANGED: 'Role / access changed',
  PROMOTED_TO_SUPER_ADMIN: 'Promoted to Super Admin',
  SUPER_ADMIN_ROLE_REMOVED: 'Super Admin role removed',
  PASSWORD_RESET: 'Password reset by Super Admin',
  PASSWORD_CHANGED: 'Password changed by owner',
  STATUS_CHANGED: 'Account status changed',
  PERMISSIONS_CHANGED: 'Permission matrix changed',
  PERMISSIONS_RESET: 'Permission overrides removed',
  CREDENTIAL_COPY_REMOVED: 'Stored password copy removed',
  USER_DELETED: 'Account deleted'
};

const FIELD_LABELS = {
  full_name: 'Full Name',
  email: 'Email',
  employee_id: 'Employee ID',
  phone: 'Phone',
  role_title: 'Role / Title',
  role_category: 'Role Category',
  unit_id: 'Unit ID',
  unit_name: 'Unit',
  reports_to_role: 'Reports To',
  threshold_scope: 'Threshold Scope',
  can_edit_thresholds: 'Can Edit Thresholds',
  account_status: 'Status',
  is_active: 'Active',
  status_reason: 'Status Reason',
  must_change_password: 'Must Change Password',
  password: 'Password',
  username: 'Username',
  country_code: 'Country Code',
  place: 'Place',
  language: 'Language',
  dob: 'Date of Birth',
  marital_status: 'Marital Status',
  spouse_name: 'Spouse Name',
  children_count: 'Children',
  address: 'Address',
  secular_edu: 'Education',
  other_edu: 'Other Education',
  independence_badge: 'Independence Badge',
  is_special_coordinator: 'Special Coordinator',
  special_program: 'Special Program',
  bank_account_name: 'Bank Account Holder',
  bank_account_no: 'Bank Account No',
  bank_ifsc: 'IFSC',
  bank_name: 'Bank',
  id_type: 'ID Card Type',
  id_number: 'ID Number',
  id_document_url: 'ID Document',
  profile_photo: 'Profile Photo',
  custom_fields: 'Custom Fields',
  override_enabled: 'Granular Override'
};

const fmtValue = (v) => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'object') return JSON.stringify(v);
  const s = String(v);
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
};

const labelFor = (action) =>
  ACTION_LABELS[action] || (/_DENIED$/.test(action) ? 'Refused attempt' : action.replace(/_/g, ' ').toLowerCase());

export default function UserChangeHistory({ userId }) {
  const [open, setOpen] = React.useState(false);
  const [state, setState] = React.useState({ loading: false, error: '', entries: null });

  React.useEffect(() => {
    setOpen(false);
    setState({ loading: false, error: '', entries: null });
  }, [userId]);

  const load = React.useCallback(async () => {
    setState((p) => ({ ...p, loading: true, error: '' }));
    try {
      const res = await fetch(apiUrl(`/api/user-management-audit?target_user_id=${encodeURIComponent(userId)}&limit=50`), { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not load the change history.');
      setState({ loading: false, error: '', entries: (json.entries || []).filter((e) => e.target_user_id === userId) });
    } catch (err) {
      setState({ loading: false, error: err?.message || 'Could not load the change history.', entries: null });
    }
  }, [userId]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white" data-user-change-history>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next && !state.entries) load();
        }}
        className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-bold text-slate-800 cursor-pointer"
        aria-expanded={open}
      >
        <span className="inline-flex items-center gap-1.5">
          <History className="w-3.5 h-3.5 text-[#0F3460]" />
          Change History
        </span>
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
      </button>
      {open && (
        <div className="px-3.5 pb-3 space-y-2 max-h-72 overflow-y-auto">
          {state.loading && <p className="text-[11px] text-slate-500">Loading…</p>}
          {state.error && <p className="text-[11px] font-semibold text-rose-700">{state.error}</p>}
          {state.entries && state.entries.length === 0 && <p className="text-[11px] text-slate-500">No recorded changes yet.</p>}
          {(state.entries || []).map((e) => {
            const fields = Object.entries(e.changed_fields || {});
            const denied = e.outcome === 'DENIED';
            return (
              <div
                key={e.id}
                data-history-entry={e.action}
                className={`rounded-lg border px-2.5 py-2 text-[11px] ${denied ? 'border-rose-200 bg-rose-50/60' : 'border-slate-200 bg-slate-50/60'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-bold ${denied ? 'text-rose-800' : 'text-slate-800'}`}>{labelFor(e.action)}</span>
                  <span className="text-[10px] text-slate-500 whitespace-nowrap">{new Date(e.created_at).toLocaleString('en-IN')}</span>
                </div>
                <div className="text-[10px] text-slate-500">
                  by {e.actor_name || e.actor_id} ({e.actor_role || 'unknown role'}){e.impersonating ? ' via Hyper Jump' : ''} · target role{' '}
                  {e.target_role || '—'}
                </div>
                {e.reason && <div className="text-[10px] text-slate-600 mt-0.5">{e.reason}</div>}
                {fields.length > 0 && !/CREATED$|DELETED$/.test(e.action) && (
                  <ul className="mt-1 space-y-0.5">
                    {fields.slice(0, 12).map(([k, v]) => (
                      <li key={k} className="text-[10px] text-slate-700">
                        <span className="font-semibold">{FIELD_LABELS[k] || k}:</span> {fmtValue(v?.before)} → {fmtValue(v?.after)}
                      </li>
                    ))}
                    {fields.length > 12 && <li className="text-[10px] text-slate-400">+{fields.length - 12} more</li>}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
