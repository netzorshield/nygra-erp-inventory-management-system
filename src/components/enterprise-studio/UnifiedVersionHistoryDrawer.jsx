// =============================================================================
// NYGRA ERP — Unified Enterprise Configuration Studio Version History Drawer
// Inspect immutable multi-domain configuration snapshots (Branding + ALL 7 Role
// Layouts) and execute 1-click atomic rollbacks with instant UI re-hydration.
// =============================================================================

import React, { useState, useEffect } from 'react';
import {
  History,
  RotateCcw,
  X,
  CheckCircle2,
  ShieldCheck,
  LayoutGrid,
  Palette,
  AlertTriangle,
  Clock
} from 'lucide-react';
import { ROLE_DASHBOARD_DEFINITIONS } from '../../utils/roleDashboardLayouts.js';

export function UnifiedVersionHistoryDrawer({
  open,
  onClose,
  activeVersion,
  snapshots = [],
  auditLogs = [],
  rollingBack = false,
  hasUnsavedChanges = false,
  onExecuteRollback
}) {
  const [drawerTab, setDrawerTab] = useState('snapshots'); // 'snapshots' | 'audit'
  const [confirmTargetVersion, setConfirmTargetVersion] = useState(null);

  useEffect(() => {
    if (!open) {
      setConfirmTargetVersion(null);
      return undefined;
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleConfirmRollback = async (ver) => {
    await onExecuteRollback(ver);
    setConfirmTargetVersion(null);
  };

  return (
    <div
      data-testid="unified-rollback-drawer"
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !rollingBack) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black tracking-tight truncate">
                Unified Version History &amp; 1-Click Rollback
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Active Snapshot: v{activeVersion} · Atomic Branding + Per-Role Layouts
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={rollingBack}
            onClick={onClose}
            aria-label="Close Version History"
            className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Unsaved Warning Callout */}
        {hasUnsavedChanges && (
          <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-[11px] text-amber-900 font-semibold shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              You have unsaved draft edits. Executing a rollback will replace both branding and role drafts with the selected snapshot.
            </span>
          </div>
        )}

        {/* Drawer Sub-Tabs */}
        <div className="px-5 py-2.5 border-b border-slate-200 bg-slate-50 grid grid-cols-2 gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setDrawerTab('snapshots')}
            className={`py-2 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
              drawerTab === 'snapshots'
                ? 'bg-[#0F3460] text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Unified Snapshots ({snapshots.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab('audit')}
            className={`py-2 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
              drawerTab === 'audit'
                ? 'bg-[#0F3460] text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Governance Audit Trail ({auditLogs.length})</span>
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {drawerTab === 'snapshots' ? (
            snapshots.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No configuration snapshots recorded yet.
              </div>
            ) : (
              snapshots.map((snap) => {
                const isCurrent = Boolean(snap.isActive) || Number(snap.version) === Number(activeVersion);
                const isConfirming = confirmTargetVersion === snap.version;
                const roleLabels = (snap.customizedRoleKeys || []).map(
                  (rk) => ROLE_DASHBOARD_DEFINITIONS[rk]?.shortLabel || rk
                );

                return (
                  <div
                    key={snap.id}
                    data-snapshot-version={snap.version}
                    className={`p-4 rounded-2xl border space-y-3 transition ${
                      isCurrent
                        ? 'bg-emerald-50/60 border-emerald-300 ring-1 ring-emerald-200'
                        : 'bg-white border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-black">
                            v{snap.version}
                          </span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              ACTIVE LIVE
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                              snap.status === 'rollback'
                                ? 'bg-indigo-100 text-indigo-800'
                                : snap.status === 'reset'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {snap.status}
                          </span>
                        </div>
                        <div className="text-xs font-black text-slate-900 leading-snug">
                          {snap.changeSummary || `Unified Snapshot v${snap.version}`}
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                          <Clock className="w-3 h-3 text-slate-400" />
                          <span>
                            {String(snap.createdAt || '').replace('T', ' ').slice(0, 19)} · By{' '}
                            <strong className="text-slate-700">{snap.createdByName}</strong>
                          </span>
                        </div>
                      </div>

                      {!isCurrent && !isConfirming && (
                        <button
                          type="button"
                          disabled={rollingBack}
                          data-rollback-btn-version={snap.version}
                          onClick={() => setConfirmTargetVersion(snap.version)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-45 shadow-2xs"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore v{snap.version}</span>
                        </button>
                      )}
                    </div>

                    {/* Captured Snapshot Summary Chips (Branding + Role Layouts) */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-[10px]">
                      <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold text-slate-700">
                        <Palette className="w-3 h-3 text-slate-400" />
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-slate-300"
                          style={{ backgroundColor: snap.brandingSummary?.primaryColor || '#0F3460' }}
                        />
                        <span>{snap.brandingSummary?.appName || 'NYGRA'}</span>
                        <span className="font-mono text-slate-400">
                          ({snap.brandingSummary?.fontFamily || 'Inter'})
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold text-slate-700">
                        <LayoutGrid className="w-3 h-3 text-slate-400" />
                        <span>
                          {snap.customizedRolesCount > 0
                            ? `${snap.customizedRolesCount} custom role${snap.customizedRolesCount === 1 ? '' : 's'}: ${roleLabels.join(', ')}`
                            : 'All 7 roles on factory defaults'}
                        </span>
                      </span>
                    </div>

                    {/* Inline 1-Click Atomic Rollback Confirmation */}
                    {isConfirming && (
                      <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2.5">
                        <div className="text-[11px] font-bold text-indigo-950">
                          Atomically restore BOTH global branding ({snap.brandingSummary?.appName},{' '}
                          {snap.brandingSummary?.primaryColor}) and ALL 7 role dashboard layouts to{' '}
                          <strong>v{snap.version}</strong>?
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={rollingBack}
                            onClick={() => setConfirmTargetVersion(null)}
                            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={rollingBack}
                            data-confirm-rollback-version={snap.version}
                            onClick={() => handleConfirmRollback(snap.version)}
                            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{rollingBack ? 'Restoring…' : `Confirm 1-Click Rollback to v${snap.version}`}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )
          ) : auditLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No governance audit events recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-3.5 bg-white hover:bg-slate-50 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono text-[10px] font-black">
                      v{log.version} · {log.section} ({log.action})
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                      {String(log.created_at || '').replace('T', ' ').slice(0, 19)}
                    </span>
                  </div>
                  <div className="font-bold text-slate-900">{log.summary}</div>
                  <div className="text-[11px] text-slate-500">
                    Actor: <strong className="text-slate-700">{log.actor_name}</strong> ({log.actor_role})
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
