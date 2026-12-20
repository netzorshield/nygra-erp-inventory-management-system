import React from 'react';
import { Lock } from 'lucide-react';
import { readProfileImageFile } from './UserAvatar.jsx';

// The Create User fields that the Edit User form did not show before: contact & identity,
// personal details, reporting line and coordinator flags. Every field here is saved by
// PUT /api/users/:id (see src/utils/userAccountRules.js for the shared field list).
// `canEditPrivileged` is false for anyone but a Super Admin: reporting line, employee ID and
// coordinator flags are then shown read-only (the server refuses those changes as well).

const inputCls =
  'w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed';
const labelCls = 'block text-xs font-semibold text-slate-700 mb-1';

const COUNTRY_CODES = ['IN +91', 'AE +971', 'SA +966', 'QA +974', 'OM +968', 'KW +965', 'BH +973', 'US +1', 'UK +44'];
const LANGUAGES = ['English', 'Malayalam', 'Hindi', 'Tamil', 'Kannada', 'Arabic'];
const MARITAL = ['Single', 'Married', 'Divorced', 'Widowed'];
const REPORTS_TO = [
  'Managing Director',
  'Head of Sales & Marketing (Functional)',
  'Head of Sales & Marketing',
  'Godown Manager',
  'Chemicals Stock Manager',
  'Packing Materials Manager',
  'Main Godown FG Manager',
  'Purchase Manager',
  'Production Planner'
];
const BADGES = ['Role Verified', 'Segregated Role', 'Independent Auditor', 'Dual Control'];

function PrivilegedNote({ show }) {
  if (!show) return null;
  return (
    <span className="ml-1 inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-400" title="Only a Super Admin can change this field">
      <Lock className="w-3 h-3" /> Super Admin only
    </span>
  );
}

export default function UserProfileParityFields({ form, setForm, canEditPrivileged, onError }) {
  const set = (key) => (e) => {
    const value = e?.target?.type === 'checkbox' ? e.target.checked : e?.target ? e.target.value : e;
    setForm((prev) => ({ ...prev, [key]: value }));
  };
  const docRef = React.useRef(null);
  const locked = !canEditPrivileged;

  const handleDoc = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readProfileImageFile(file);
      setForm((prev) => ({ ...prev, id_document_url: dataUrl }));
    } catch (err) {
      onError?.(err?.message || 'Could not read that file.');
    }
  };

  return (
    <div className="space-y-3" data-user-parity-fields>
      {/* Contact & identity */}
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className={labelCls}>Email</label>
          <input
            type="email"
            data-field="email"
            autoComplete="off"
            placeholder="name@company.com"
            value={form.email || ''}
            onChange={set('email')}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>
            Employee ID
            <PrivilegedNote show={locked} />
          </label>
          <input
            type="text"
            data-field="employee_id"
            placeholder="e.g. EMP-1024"
            disabled={locked}
            value={form.employee_id || ''}
            onChange={(e) => setForm((prev) => ({ ...prev, employee_id: e.target.value.toUpperCase() }))}
            className={`${inputCls} font-mono`}
          />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className={labelCls}>Country Code</label>
          <select data-field="country_code" value={form.country_code || 'IN +91'} onChange={set('country_code')} className={inputCls}>
            {[...new Set([form.country_code || 'IN +91', ...COUNTRY_CODES])].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Date of Birth</label>
          <input type="date" data-field="dob" value={form.dob || ''} onChange={set('dob')} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Language</label>
          <select data-field="language" value={form.language || 'English'} onChange={set('language')} className={inputCls}>
            {[...new Set([form.language || 'English', ...LANGUAGES])].map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Reporting line & role flags */}
      <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 space-y-2.5">
        <div className="text-xs font-bold text-slate-800">
          Reporting &amp; Role Settings
          <PrivilegedNote show={locked} />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className={labelCls}>Reports To</label>
            <input
              type="text"
              list="nygra-reports-to-presets"
              data-field="reports_to_role"
              disabled={locked}
              value={form.reports_to_role || ''}
              onChange={set('reports_to_role')}
              className={inputCls}
            />
            <datalist id="nygra-reports-to-presets">
              {REPORTS_TO.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>
          <div>
            <label className={labelCls}>Independence Badge</label>
            <select
              data-field="independence_badge"
              disabled={locked}
              value={form.independence_badge || 'Role Verified'}
              onChange={set('independence_badge')}
              className={inputCls}
            >
              {[...new Set([form.independence_badge || 'Role Verified', ...BADGES])].map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 items-end">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              data-field="is_special_coordinator"
              disabled={locked}
              checked={Boolean(Number(form.is_special_coordinator) || form.is_special_coordinator === true)}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  is_special_coordinator: e.target.checked,
                  special_program: e.target.checked ? prev.special_program || '' : ''
                }))
              }
            />
            Special Program Coordinator
          </label>
          <div>
            <label className={labelCls}>Special Program</label>
            <input
              type="text"
              data-field="special_program"
              disabled={locked || !(Number(form.is_special_coordinator) || form.is_special_coordinator === true)}
              value={form.special_program || ''}
              onChange={set('special_program')}
              className={inputCls}
            />
          </div>
        </div>
      </div>

      {/* Personal details */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className={labelCls}>Marital Status</label>
          <select
            data-field="marital_status"
            value={form.marital_status || 'Single'}
            onChange={(e) => {
              const v = e.target.value;
              setForm((prev) => ({ ...prev, marital_status: v, spouse_name: v === 'Single' ? 'N/A' : prev.spouse_name === 'N/A' ? '' : prev.spouse_name }));
            }}
            className={inputCls}
          >
            {[...new Set([form.marital_status || 'Single', ...MARITAL])].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Spouse Name</label>
          <input
            type="text"
            data-field="spouse_name"
            disabled={(form.marital_status || 'Single') === 'Single'}
            value={form.spouse_name || ''}
            onChange={set('spouse_name')}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Children</label>
          <input
            type="number"
            min="0"
            max="30"
            step="1"
            data-field="children_count"
            value={form.children_count ?? 0}
            onChange={set('children_count')}
            className={inputCls}
          />
        </div>
      </div>
      <div>
        <label className={labelCls}>Address</label>
        <textarea data-field="address" rows={2} value={form.address || ''} onChange={set('address')} className={inputCls} />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className={labelCls}>Other Education</label>
          <input type="text" data-field="other_edu" value={form.other_edu || ''} onChange={set('other_edu')} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Bank Account Holder Name</label>
          <input
            type="text"
            data-field="bank_account_name"
            value={form.bank_account_name || ''}
            onChange={set('bank_account_name')}
            className={inputCls}
          />
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-2">
        <span className="text-xs text-slate-600">
          ID document copy: <strong className="text-slate-800">{form.id_document_url ? 'Uploaded' : 'None'}</strong>
        </span>
        <input ref={docRef} type="file" accept="image/*" className="hidden" onChange={handleDoc} />
        <div className="flex gap-2">
          <button
            type="button"
            data-field="id_document_url"
            onClick={() => docRef.current?.click()}
            className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
          >
            {form.id_document_url ? 'Replace' : 'Upload'}
          </button>
          {form.id_document_url && (
            <button
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, id_document_url: '' }))}
              className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
            >
              Remove
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
