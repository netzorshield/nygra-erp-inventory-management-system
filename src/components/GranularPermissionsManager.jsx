import React, { useState, useMemo, useEffect } from 'react';
import {
  Shield,
  ShieldAlert,
  Lock,
  Search,
  CheckCircle2,
  RotateCcw,
  Save,
  Droplets,
  Package,
  Boxes,
  Sliders,
  ShoppingCart
} from 'lucide-react';
import { UserAvatar } from './UserAvatar.jsx';
import { SA_ROLE_PROTECTED_TOOLTIP } from './SuperAdminRoleLock.jsx';
import { isSuperAdminUser } from './SystemLogsView.jsx';
import { apiUrl } from '../utils/apiClient.js';
import {
  PERMISSION_DEPARTMENTS,
  buildBaselinePermissionsForUser,
  buildPresetPermissions,
  canExportCsv
} from '../utils/granularPermissions.js';

const DEPT_ICONS = {
  chemicals: Droplets,
  finished_goods: Package,
  packing: Boxes,
  procurement: ShoppingCart,
  operations: Sliders
};

const RISK_BADGE = {
  low: 'bg-slate-100 text-slate-700 border-slate-200',
  medium: 'bg-blue-50 text-blue-700 border-blue-200',
  high: 'bg-amber-50 text-amber-800 border-amber-200',
  critical: 'bg-rose-50 text-rose-700 border-rose-200'
};

export default function GranularPermissionsManager({
  users = [],
  currentUser,
  userPermissions = [],
  onRefreshPermissions
}) {
  const viewerIsSuperAdmin = isSuperAdminUser(currentUser);

  // Exclude Super Admins from target override list (Super Admin always retains full authority)
  const targetUsers = useMemo(
    () => (users || []).filter((u) => !isSuperAdminUser(u)),
    [users]
  );

  const [userSearch, setUserSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState(() => targetUsers[0]?.id || '');
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [matrixDraft, setMatrixDraft] = useState({});
  const [policyNotes, setPolicyNotes] = useState('');
  const [activeDeptFilter, setActiveDeptFilter] = useState('ALL');
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [banner, setBanner] = useState(null); // { ok, text }

  const savedPermMap = useMemo(() => {
    const map = new Map();
    (userPermissions || []).forEach((rec) => {
      if (rec?.user_id) map.set(rec.user_id, rec);
    });
    return map;
  }, [userPermissions]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return targetUsers;
    return targetUsers.filter(
      (u) =>
        String(u.full_name || '').toLowerCase().includes(q) ||
        String(u.role_title || '').toLowerCase().includes(q) ||
        String(u.unit_name || '').toLowerCase().includes(q) ||
        String(u.id || '').toLowerCase().includes(q)
    );
  }, [targetUsers, userSearch]);

  const selectedUser = useMemo(
    () => targetUsers.find((u) => u.id === selectedUserId) || targetUsers[0] || null,
    [targetUsers, selectedUserId]
  );

  // Hydrate draft whenever selectedUser or savedPermMap changes
  useEffect(() => {
    if (!selectedUser) return;
    const saved = savedPermMap.get(selectedUser.id);
    const baseline = buildBaselinePermissionsForUser(selectedUser);
    if (saved && saved.permissions) {
      // Merge saved with baseline so any new keys always exist
      const merged = {};
      PERMISSION_DEPARTMENTS.forEach((d) => {
        merged[d.key] = {
          ...(baseline[d.key] || {}),
          ...(saved.permissions[d.key] || {})
        };
      });
      setOverrideEnabled(Boolean(saved.override_enabled));
      setMatrixDraft(merged);
      setPolicyNotes(saved.notes || '');
    } else {
      setOverrideEnabled(false);
      setMatrixDraft(baseline);
      setPolicyNotes('');
    }
  }, [selectedUser?.id, savedPermMap]);

  const showToast = (ok, text) => {
    setBanner({ ok, text });
    setTimeout(() => setBanner(null), 5000);
  };

  const togglePermission = (deptKey, permKey) => {
    if (!viewerIsSuperAdmin) return;
    if ((permKey === 'export_fg_reports' || permKey === 'export_erp_csv') && !canExportCsv(selectedUser)) {
      showToast(false, 'Export CSV permission is locked exclusively to Super Admin and Admin roles.');
      return;
    }
    setOverrideEnabled(true);
    setMatrixDraft((prev) => {
      const deptPrev = { ...(prev[deptKey] || {}) };
      const nextVal = !deptPrev[permKey];
      deptPrev[permKey] = nextVal;
      // If Read is turned OFF, cascade-disable Write, Edit, Delete for that department
      if (permKey === 'can_read' && !nextVal) {
        deptPrev.can_write = false;
        deptPrev.can_edit = false;
        deptPrev.can_delete = false;
      }
      // If Write/Edit/Delete is turned ON, ensure Read is ON
      if ((permKey === 'can_write' || permKey === 'can_edit' || permKey === 'can_delete') && nextVal) {
        deptPrev.can_read = true;
      }
      return { ...prev, [deptKey]: deptPrev };
    });
  };

  const setDepartmentAll = (deptKey, allowAll) => {
    if (!viewerIsSuperAdmin) return;
    const deptDef = PERMISSION_DEPARTMENTS.find((d) => d.key === deptKey);
    if (!deptDef) return;
    setOverrideEnabled(true);
    const nextDept = {
      can_read: allowAll,
      can_write: allowAll,
      can_edit: allowAll,
      can_delete: allowAll
    };
    deptDef.fieldsAndActions.forEach((fa) => {
      if (fa.key === 'export_fg_reports' || fa.key === 'export_erp_csv') {
        nextDept[fa.key] = allowAll && canExportCsv(selectedUser);
      } else {
        nextDept[fa.key] = allowAll;
      }
    });
    setMatrixDraft((prev) => ({ ...prev, [deptKey]: nextDept }));
  };

  const handleApplyPreset = (presetName) => {
    if (!viewerIsSuperAdmin) return;
    setOverrideEnabled(true);
    const presetMatrix = buildPresetPermissions(presetName);
    if (!canExportCsv(selectedUser)) {
      if (presetMatrix.finished_goods) presetMatrix.finished_goods.export_fg_reports = false;
      if (presetMatrix.operations) presetMatrix.operations.export_erp_csv = false;
    }
    setMatrixDraft(presetMatrix);
  };

  const handleSavePermissions = async () => {
    if (!viewerIsSuperAdmin || !selectedUser) return;
    setSaving(true);
    try {
      const res = await fetch(apiUrl(`/api/permissions/${encodeURIComponent(selectedUser.id)}`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-actor-user-id': currentUser?.id || '',
          'x-actor-name': currentUser?.full_name || '',
          'x-actor-role': currentUser?.role_title || ''
        },
        body: JSON.stringify({
          override_enabled: overrideEnabled,
          permissions: matrixDraft,
          notes: policyNotes
        })
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast(
          true,
          `Saved granular permissions for ${selectedUser.full_name} (${overrideEnabled ? 'Independent Override ACTIVE' : 'Role Baseline'}).`
        );
        if (onRefreshPermissions) await onRefreshPermissions();
      } else {
        showToast(false, json.error || 'Failed to save granular permissions.');
      }
    } catch (e) {
      showToast(false, `Save error: ${e.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleResetToRoleBaseline = async () => {
    if (!viewerIsSuperAdmin || !selectedUser) return;
    if (!window.confirm(`Reset all custom granular overrides for ${selectedUser.full_name} back to standard RBAC baseline?`)) {
      return;
    }
    setResetting(true);
    try {
      const res = await fetch(apiUrl(`/api/permissions/${encodeURIComponent(selectedUser.id)}`), {
        method: 'DELETE',
        headers: {
          'x-actor-user-id': currentUser?.id || '',
          'x-actor-name': currentUser?.full_name || '',
          'x-actor-role': currentUser?.role_title || ''
        }
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setOverrideEnabled(false);
        setMatrixDraft(buildBaselinePermissionsForUser(selectedUser));
        setPolicyNotes('');
        showToast(true, `Cleared custom overrides for ${selectedUser.full_name}.`);
        if (onRefreshPermissions) await onRefreshPermissions();
      } else {
        showToast(false, json.error || 'Failed to reset permissions.');
      }
    } catch (e) {
      showToast(false, `Reset error: ${e.message}`);
    } finally {
      setResetting(false);
    }
  };

  // Summary counts for selected user
  const permSummary = useMemo(() => {
    let allowed = 0;
    let restricted = 0;
    PERMISSION_DEPARTMENTS.forEach((d) => {
      const dState = matrixDraft[d.key] || {};
      ['can_read', 'can_write', 'can_edit', 'can_delete'].forEach((k) => {
        if (dState[k]) allowed++;
        else restricted++;
      });
      d.fieldsAndActions.forEach((fa) => {
        if (dState[fa.key]) allowed++;
        else restricted++;
      });
    });
    return { allowed, restricted, total: allowed + restricted };
  }, [matrixDraft]);

  const activeOverridesCount = useMemo(
    () => (userPermissions || []).filter((p) => p.override_enabled).length,
    [userPermissions]
  );

  const visibleDepartments = useMemo(() => {
    if (activeDeptFilter === 'ALL') return PERMISSION_DEPARTMENTS;
    return PERMISSION_DEPARTMENTS.filter((d) => d.key === activeDeptFilter);
  }, [activeDeptFilter]);

  return (
    <div className="space-y-4">
      {/* Top Governance Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-extrabold text-slate-900">
                Granular User Permissions Matrix (Independent of Standard RBAC)
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                {activeOverridesCount} Active Custom Override{activeOverridesCount === 1 ? '' : 's'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Define exact Read, Write, Edit, Delete, and Field/Action-level restrictions per individual user account across Chemicals, Finished Goods, Packing, and Operations — completely independent of role templates.
            </p>
          </div>
        </div>

        {!viewerIsSuperAdmin && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold shrink-0">
            <Lock className="w-3.5 h-3.5" />
            Super Admin Exclusive Controls
          </span>
        )}
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-bold ${
            banner.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {banner.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Split-Pane Workspace: Left User Selector + Right Granular Permission Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT PANE: User Account Selector */}
        <div className="xl:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-3.5 border-b border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                Select User Account ({filteredUsers.length})
              </span>
              <span
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 cursor-help"
                title={SA_ROLE_PROTECTED_TOOLTIP}
                data-sa-role-locked
              >
                <Lock className="w-3 h-3" aria-hidden="true" />
                Excl. Super Admin
              </span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search user, role, unit, or ID..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="max-h-[680px] overflow-y-auto divide-y divide-slate-100">
            {filteredUsers.map((u) => {
              const isSelected = selectedUser?.id === u.id;
              const saved = savedPermMap.get(u.id);
              const hasOverride = Boolean(saved?.override_enabled);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setSelectedUserId(u.id)}
                  className={`w-full p-3 text-left flex items-center justify-between gap-2.5 transition cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50/90 border-l-4 border-l-blue-600'
                      : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar
                      src={u.profile_photo}
                      name={u.full_name}
                      sizeClass="w-8 h-8"
                      textClass="text-[11px]"
                      fallbackClassName="bg-[#0F3460] text-white"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {u.full_name}{' '}
                        <span className="font-mono text-[10px] text-slate-400">({u.id})</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{u.role_title}</div>
                      <div className="text-[10px] text-slate-400 truncate">{u.unit_name}</div>
                    </div>
                  </div>
                  <div className="shrink-0 flex flex-col items-end gap-1">
                    {hasOverride ? (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                        CUSTOM
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                        RBAC
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT PANE: Granular Permission Controls for Selected User */}
        <div className="xl:col-span-8 space-y-4">
          {selectedUser ? (
            <>
              {/* Selected User Control Header & Quick Presets */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      src={selectedUser.profile_photo}
                      name={selectedUser.full_name}
                      sizeClass="w-11 h-11"
                      textClass="text-sm"
                      fallbackClassName="bg-[#0F3460] text-white"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-extrabold text-slate-900">
                          {selectedUser.full_name}
                        </h4>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          {selectedUser.id}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {selectedUser.role_title} · {selectedUser.unit_name}
                      </div>
                    </div>
                  </div>

                  {/* Independent Override Master Switch */}
                  <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!viewerIsSuperAdmin}
                      checked={overrideEnabled}
                      onChange={(e) => setOverrideEnabled(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                    />
                    <div className="text-xs">
                      <div className="font-extrabold text-indigo-900">
                        Independent Override {overrideEnabled ? 'ENABLED' : 'OFF'}
                      </div>
                      <div className="text-[10px] text-indigo-700">
                        {overrideEnabled
                          ? 'Overrides standard RBAC role defaults'
                          : 'Currently following standard RBAC baseline'}
                      </div>
                    </div>
                  </label>
                </div>

                {/* Quick Presets + Dept Filter + Live Allowed/Restricted Counter */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                      Quick Policy:
                    </span>
                    <button
                      type="button"
                      disabled={!viewerIsSuperAdmin}
                      onClick={() => handleApplyPreset('READ_ONLY')}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      Read-Only Auditor
                    </button>
                    <button
                      type="button"
                      disabled={!viewerIsSuperAdmin}
                      onClick={() => handleApplyPreset('OPERATOR_NO_EDIT')}
                      className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      Operator (No Edit/Del)
                    </button>
                    <button
                      type="button"
                      disabled={!viewerIsSuperAdmin}
                      onClick={() => handleApplyPreset('PURCHASE_MANAGER')}
                      className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      Purchase Manager
                    </button>
                    <button
                      type="button"
                      disabled={!viewerIsSuperAdmin}
                      onClick={() => handleApplyPreset('FULL_MANAGER')}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      Dept Manager
                    </button>
                    <button
                      type="button"
                      disabled={!viewerIsSuperAdmin}
                      onClick={() => handleApplyPreset('LOCK_ALL')}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      Strict Lock All
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {permSummary.allowed} Allowed
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                      {permSummary.restricted} Restricted
                    </span>
                  </div>
                </div>

                {/* Department Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveDeptFilter('ALL')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      activeDeptFilter === 'ALL'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    All Departments ({PERMISSION_DEPARTMENTS.length})
                  </button>
                  {PERMISSION_DEPARTMENTS.map((d) => (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => setActiveDeptFilter(d.key)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        activeDeptFilter === d.key
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {d.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              {/* Department Granular Cards */}
              {visibleDepartments.map((dept) => {
                const DeptIcon = DEPT_ICONS[dept.key] || Shield;
                const dState = matrixDraft[dept.key] || {};
                return (
                  <div
                    key={dept.key}
                    className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden"
                  >
                    <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-800 shrink-0">
                          <DeptIcon className="w-4 h-4" />
                        </div>
                        <div>
                          <h5 className="text-xs sm:text-sm font-extrabold text-slate-900">
                            {dept.label}
                          </h5>
                          <p className="text-[11px] text-slate-500">{dept.description}</p>
                        </div>
                      </div>

                      {viewerIsSuperAdmin && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDepartmentAll(dept.key, true)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold cursor-pointer"
                          >
                            Grant All
                          </button>
                          <button
                            type="button"
                            onClick={() => setDepartmentAll(dept.key, false)}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold cursor-pointer"
                          >
                            Restrict All
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="p-4 space-y-4">
                      {/* Core CRUD Matrix (Read / Write / Edit / Delete) */}
                      <div>
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                          Core Department Access (Read · Write · Edit · Delete)
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {dept.crud.map((c) => {
                            const enabled = Boolean(dState[c.key]);
                            return (
                              <button
                                key={c.key}
                                type="button"
                                disabled={!viewerIsSuperAdmin}
                                onClick={() => togglePermission(dept.key, c.key)}
                                className={`p-2.5 rounded-xl border text-left transition cursor-pointer disabled:cursor-not-allowed ${
                                  enabled
                                    ? 'bg-emerald-50/80 border-emerald-200'
                                    : 'bg-slate-50 border-slate-200 opacity-85'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-xs font-extrabold text-slate-900">
                                    {c.label}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                      enabled
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-rose-100 text-rose-700'
                                    }`}
                                  >
                                    {enabled ? 'ALLOW' : 'DENY'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-500 mt-1 leading-tight">
                                  {c.desc}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Field-Level & Action-Level Toggles */}
                      <div>
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                          Field-Level &amp; Action-Level Restrictions
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {dept.fieldsAndActions.map((fa) => {
                            const isCsvAdminLocked =
                              (fa.key === 'export_fg_reports' || fa.key === 'export_erp_csv') &&
                              !canExportCsv(selectedUser);
                            const allowed = isCsvAdminLocked ? false : Boolean(dState[fa.key]);
                            return (
                              <label
                                key={fa.key}
                                title={isCsvAdminLocked ? 'Restricted exclusively to Super Admin and Admin roles' : undefined}
                                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2.5 transition ${
                                  isCsvAdminLocked
                                    ? 'bg-slate-50 border-slate-200 opacity-75 cursor-not-allowed'
                                    : allowed
                                      ? 'bg-white border-slate-200 hover:border-blue-300 cursor-pointer'
                                      : 'bg-rose-50/40 border-rose-200/80 cursor-pointer'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    disabled={!viewerIsSuperAdmin || isCsvAdminLocked}
                                    checked={allowed}
                                    onChange={() => togglePermission(dept.key, fa.key)}
                                    className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer disabled:cursor-not-allowed shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-slate-900 truncate">
                                      {fa.label}
                                    </div>
                                    <div className="flex items-center gap-1.5 mt-0.5">
                                      <span className="text-[9px] font-mono uppercase text-slate-400">
                                        {fa.type}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.2 rounded text-[9px] font-bold border uppercase ${
                                          RISK_BADGE[fa.risk] || RISK_BADGE.medium
                                        }`}
                                      >
                                        {fa.risk}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[9px] font-black shrink-0 ${
                                    allowed
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                                  }`}
                                >
                                  {allowed ? 'ALLOWED' : 'RESTRICTED'}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Governance Justification & Sticky Save Action Bar */}
              {viewerIsSuperAdmin && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1">
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                      Super Admin Policy Note / Audit Reason
                    </label>
                    <input
                      type="text"
                      value={policyNotes}
                      onChange={(e) => setPolicyNotes(e.target.value)}
                      placeholder="e.g., Restricted cost/pricing edits & daybook deletions for Q4 audit period..."
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-600"
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0 sm:pt-4">
                    <button
                      type="button"
                      disabled={resetting}
                      onClick={handleResetToRoleBaseline}
                      className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{resetting ? 'Resetting...' : 'Reset to RBAC'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSavePermissions}
                      className="px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{saving ? 'Saving...' : `Save Permissions for ${selectedUser.full_name.split(' ')[0]}`}</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-400">
              Select a user account from the left panel to configure granular permissions.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
