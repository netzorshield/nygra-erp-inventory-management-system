import React from 'react';
import { Lock } from 'lucide-react';

// Shown wherever one Super Admin looks at another Super Admin's role or permissions. The server
// enforces the same rule (403 SUPER_ADMIN_PROTECTED) and logs every blocked attempt.
export const SA_ROLE_PROTECTED_TOOLTIP = 'Super Admin role is protected and cannot be modified by other Super Admins.';
export const SA_PEER_ACCOUNT_PROTECTED = 'Protected: Peer Super Admin accounts cannot be edited.';
export const SA_PEER_PROTECTION_DENIED = "Action denied: You cannot modify or demote another Super Admin's role or permissions.";

export function SuperAdminRoleLockNotice({ className = '', compact = false }) {
  return (
    <div
      role="note"
      title={SA_ROLE_PROTECTED_TOOLTIP}
      data-sa-role-locked
      className={`flex items-start gap-2 rounded-xl border border-indigo-200 bg-indigo-50/80 text-indigo-900 ${
        compact ? 'px-2.5 py-1.5 text-[10px]' : 'px-3 py-2.5 text-[11px]'
      } ${className}`}
    >
      <Lock className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} mt-0.5 shrink-0 text-indigo-700`} aria-hidden="true" />
      <div>
        <div className="font-bold">Protected Super Admin · read-only</div>
        <div className="text-indigo-800/90">
          {SA_PEER_ACCOUNT_PROTECTED} Their profile, role, permissions, status and password can only be changed by them,
          from their own account. To remove them, use Request Deletion — they must approve it.
        </div>
      </div>
    </div>
  );
}

export default SuperAdminRoleLockNotice;
