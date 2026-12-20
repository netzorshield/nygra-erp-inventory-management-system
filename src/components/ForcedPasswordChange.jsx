import React from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { apiUrl } from '../utils/apiClient.js';
import PasswordInput from './PasswordInput.jsx';

// Shown instead of the ERP when a Super Admin set this account's password and asked for it to be
// changed at next sign-in (users.must_change_password = 1). The server refuses every other write
// until the change is made (403 PASSWORD_CHANGE_REQUIRED), so this is the only way forward.
export default function ForcedPasswordChange({ user, onDone, onSignOut }) {
  const [current, setCurrent] = React.useState('');
  const [next, setNext] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [showNext, setShowNext] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (!current) return setError('Enter the temporary password you signed in with.');
    if (next.length < 6) return setError('Choose a new password of at least 6 characters.');
    if (next !== confirm) return setError('The new password and its confirmation do not match.');
    if (next === current) return setError('Choose a new password that is different from the temporary one.');
    setBusy(true);
    try {
      const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(user.id)}/password`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_password: current, new_password: next })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'Could not change the password.');
        setBusy(false);
        return;
      }
      setCurrent('');
      setNext('');
      setConfirm('');
      await onDone?.();
    } catch (err) {
      setError(err?.message || 'Could not change the password.');
      setBusy(false);
    }
  };

  const inputCls =
    'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 pr-9 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F3460]/30';

  return (
    <div className="min-h-dvh bg-[#F3F6FA] flex items-center justify-center p-4" data-forced-password-change>
      <form onSubmit={submit} className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0F3460]/10 text-[#0F3460] flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">Set your own password</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Hi {user?.full_name || 'there'}. Your password was set by the Super Admin and can be used only once. Choose a new
              password to continue.
            </p>
          </div>
        </div>
        {error && (
          <div role="alert" className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {error}
          </div>
        )}
        <div>
          <label htmlFor="fpc-current" className="block text-xs font-semibold text-slate-700 mb-1">
            Temporary password
          </label>
          <input
            id="fpc-current"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="fpc-new" className="block text-xs font-semibold text-slate-700 mb-1">
            New password
          </label>
          <div className="relative">
            <PasswordInput
              id="fpc-new"
              visible={showNext}
              onVisibleChange={setShowNext}
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              inputClassName={inputCls}
              buttonClassName="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            />
          </div>
        </div>
        <div>
          <label htmlFor="fpc-confirm" className="block text-xs font-semibold text-slate-700 mb-1">
            Confirm new password
          </label>
          <input
            id="fpc-confirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className={inputCls}
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 rounded-xl bg-[#0F3460] hover:bg-[#143d73] disabled:opacity-50 text-sm font-bold text-white cursor-pointer"
        >
          {busy ? 'Saving…' : 'Save new password'}
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign out
        </button>
      </form>
    </div>
  );
}
