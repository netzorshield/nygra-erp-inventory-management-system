// =============================================================================
// NYGRA ERP — Enterprise Configuration Studio (Unified Super Admin Workspace)
// Merges Global System Customizer (Branding, Theme, Navigation, Terminology,
// Forms, Dropdowns) + Per-Role Dashboard Visual Canvas (Wix Studio Grid Builder)
// + Live Branding-on-Role Preview + Transactional Draft/Publish + 1-Click Atomic Rollback.
// =============================================================================

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  SlidersHorizontal,
  Palette,
  LayoutGrid,
  Eye,
  History,
  UploadCloud,
  RotateCcw,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Sparkles,
  RefreshCw,
  X
} from 'lucide-react';
import { isSuperAdminUser } from '../SystemLogsView.jsx';
import SystemCustomizerView from '../SystemCustomizerView.jsx';
import RoleDashboardLayoutEditorView from '../RoleDashboardLayoutEditorView.jsx';
import { StudioLivePreview } from '../layout-studio/StudioLivePreview.jsx';
import { useEnterpriseStudioStore } from './useEnterpriseStudioStore.js';
import { UnifiedVersionHistoryDrawer } from './UnifiedVersionHistoryDrawer.jsx';

export default function EnterpriseConfigurationStudioView({
  currentUser,
  users = [],
  userPermissions = [],
  roleDashboardLayouts = {},
  erpData = {},
  getUserScope,
  onNavigateNav,
  onStudioPublished,
  initialContext = 'global'
}) {
  const isSuperAdmin = isSuperAdminUser(currentUser);

  // All hooks unconditionally at top-level before any early return (ESLint rules-of-hooks)
  const [activeContext, setActiveContext] = useState(initialContext || 'global'); // 'global' | 'role_canvas' | 'live_preview'
  const [previewBreakpoint, setPreviewBreakpoint] = useState('desktop');
  const [previewSimMode, setPreviewSimMode] = useState('live');
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [changeSummaryInput, setChangeSummaryInput] = useState('');
  const [banner, setBanner] = useState(null);

  const store = useEnterpriseStudioStore({
    enabled: isSuperAdmin,
    initialRoleKey: 'packing_materials',
    initialLayoutsMap: roleDashboardLayouts,
    onStudioPublished
  });

  const {
    loading,
    studioError,
    legacyFallbackMode,
    activeVersion,
    snapshots,
    auditLogs,
    studioConflict,
    setStudioConflict,
    systemDraft,
    updateSystemDraft,
    isSystemDirty,
    dirtyRoleKeys,
    hasAnyUnsavedChanges,
    dirtySummary,
    publishingUnified,
    rollingBackUnified,
    resettingUnified,
    publishUnified,
    rollbackUnified,
    resetUnified,
    discardAllDrafts,
    refreshUnifiedState,
    selectedRoleKey,
    setSelectedRoleKey,
    setSelectedItem,
    currentDraft,
    hasUnpublishedChanges
  } = store;

  // Sync context when navigated via legacy shortcut (e.g. Role Dashboard Layout Editor -> 'role_canvas')
  useEffect(() => {
    if (initialContext === 'role_canvas' || initialContext === 'global' || initialContext === 'live_preview') {
      setActiveContext(initialContext);
    }
  }, [initialContext]);

  const showNotice = useCallback((type, text) => {
    setBanner({ type, text });
  }, []);

  useEffect(() => {
    if (!banner) return undefined;
    const timer = setTimeout(() => setBanner(null), 6000);
    return () => clearTimeout(timer);
  }, [banner]);

  // Warn browser before discarding unsaved edits on tab close/reload
  useEffect(() => {
    if (!isSuperAdmin || !hasAnyUnsavedChanges) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = 'You have unsaved Enterprise Configuration Studio edits.';
      return e.returnValue;
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isSuperAdmin, hasAnyUnsavedChanges]);

  const liveBrandingConfig = useMemo(
    () => ({
      branding: systemDraft?.branding || {},
      theme: systemDraft?.theme || {},
      terminology: systemDraft?.terminology || {}
    }),
    [systemDraft]
  );

  const handlePublishUnified = useCallback(
    async (explicitSummary = '', { forceOverwrite = false } = {}) => {
      // Publishing with nothing changed used to mint an empty "Snapshot refresh" version
      // that cluttered the rollback history.
      if (!forceOverwrite && !hasAnyUnsavedChanges) {
        const err = new Error('Nothing to publish: there are no unsaved changes.');
        showNotice('warn', err.message);
        throw err;
      }
      try {
        const note = String(explicitSummary || changeSummaryInput || '').trim();
        const res = await publishUnified(note, { forceOverwrite });
        setChangeSummaryInput('');
        showNotice(
          'ok',
          `Published Unified Enterprise Snapshot v${res?.activeVersion || activeVersion + 1}. Global branding and role layouts are now live across all terminals.`
        );
        return res;
      } catch (err) {
        showNotice('err', err?.message || 'Failed to publish Enterprise Studio snapshot.');
        throw err;
      }
    },
    [changeSummaryInput, publishUnified, activeVersion, showNotice, hasAnyUnsavedChanges]
  );

  const handleExecuteRollback = useCallback(
    async (targetVersion) => {
      try {
        const res = await rollbackUnified(targetVersion);
        setHistoryDrawerOpen(false);
        showNotice(
          'ok',
          `1-Click Rollback complete: atomically restored Branding & all 7 Role Layouts to v${targetVersion} (now active as v${res?.activeVersion || ''}).`
        );
      } catch (err) {
        showNotice('err', err?.message || `Failed to roll back to v${targetVersion}.`);
      }
    },
    [rollbackUnified, showNotice]
  );

  const handleConfirmDiscard = useCallback(async () => {
    try {
      await discardAllDrafts();
      setConfirmDiscardOpen(false);
      showNotice('ok', `Discarded all unsaved drafts and reverted workspace to published snapshot v${activeVersion}.`);
    } catch (err) {
      showNotice('err', err?.message || 'Failed to discard unsaved drafts.');
    }
  }, [discardAllDrafts, activeVersion, showNotice]);

  const handleConfirmReset = useCallback(async () => {
    try {
      const res = await resetUnified();
      setConfirmResetOpen(false);
      showNotice(
        'ok',
        `Factory defaults restored across Branding & all Role Layouts (v${res?.activeVersion || ''}). Previous snapshots remain available in Version History.`
      );
    } catch (err) {
      showNotice('err', err?.message || 'Failed to reset Enterprise Configuration Studio.');
    }
  }, [resetUnified, showNotice]);

  // Strict UI Guard (after all hooks)
  if (!isSuperAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center space-y-3 shadow-sm max-w-xl mx-auto mt-10">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-black text-slate-900">Super Admin Access Required</h2>
        <p className="text-xs text-slate-500">
          The Enterprise Configuration Studio (Global White-Labeling &amp; Per-Role Dashboard Layouts) is strictly restricted to Super Admin accounts.
        </p>
      </div>
    );
  }

  const primaryColor = systemDraft?.theme?.primaryColor || '#0F3460';

  return (
    <div data-testid="enterprise-config-studio" className="space-y-4 pb-12">
      {/* Live Feedback Banner */}
      {banner && (
        <div
          data-testid="studio-feedback-banner"
          className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 shadow-xs ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : banner.type === 'warn'
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-rose-50 border-rose-300 text-rose-950'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle
                className={`w-4 h-4 shrink-0 ${banner.type === 'warn' ? 'text-amber-600' : 'text-rose-600'}`}
              />
            )}
            <span>{banner.text}</span>
          </span>
          <button type="button" onClick={() => setBanner(null)} className="font-black cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Backend Restart Info Notice (when running against a pre-restart Node server) */}
      {legacyFallbackMode && !studioError && (
        <div className="px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-xs font-semibold flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Compatibility Mode Active:</strong> Your running backend process (<code className="font-mono">node server.js</code>) was started before the latest update, so it is syncing via legacy endpoints. Restart the backend (<code className="font-mono">npm run dev</code>) to activate unified atomic snapshots &amp; 1-click multi-domain rollback.
            </span>
          </span>
          <button
            type="button"
            onClick={() => refreshUnifiedState({ preserveDirtyDrafts: true })}
            className="px-3 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-black cursor-pointer shrink-0"
          >
            Re-check Server
          </button>
        </div>
      )}

      {/* Load / API Error Banner */}
      {studioError && (
        <div className="px-4 py-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-900 text-xs font-bold flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{studioError}</span>
          </span>
          <button
            type="button"
            onClick={() => refreshUnifiedState({ preserveDirtyDrafts: true })}
            className="px-3 py-1 rounded-lg bg-white border border-rose-300 text-rose-800 font-black cursor-pointer"
          >
            Retry Sync
          </button>
        </div>
      )}

      {/* Unified Snapshot Version Conflict Banner (HTTP 409 OCC) */}
      {studioConflict && (
        <div className="bg-rose-50 border border-rose-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <div className="font-black text-rose-950">Enterprise Studio Version Conflict (409 OCC)</div>
              <div className="text-rose-800">{studioConflict}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                setStudioConflict(null);
                await refreshUnifiedState({ preserveDirtyDrafts: false });
              }}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-rose-300 text-rose-800 text-xs font-black cursor-pointer"
            >
              Reload Server Snapshot
            </button>
            <button
              type="button"
              onClick={() => handlePublishUnified('', { forceOverwrite: true }).catch(() => {})}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
            >
              Force Publish My Draft
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          UNIFIED ENTERPRISE CONFIGURATION STUDIO TOP COMMAND BAR
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-xs transition-colors"
              style={{ backgroundColor: primaryColor }}
            >
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-black uppercase tracking-wider">
                  ENTERPRISE CONFIGURATION STUDIO · SUPER ADMIN
                </span>
                <span
                  data-testid="studio-active-version-badge"
                  className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-mono text-[10px] font-black"
                >
                  Snapshot v{activeVersion}
                </span>
                {hasAnyUnsavedChanges ? (
                  <span
                    data-testid="studio-dirty-badge"
                    className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-300 text-[10px] font-black inline-flex items-center gap-1.5"
                  >
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    <span>Unsaved: {dirtySummary}</span>
                  </span>
                ) : (
                  <span
                    data-testid="studio-synced-badge"
                    className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold inline-flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Published &amp; Synced</span>
                  </span>
                )}
              </div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                Enterprise Configuration Studio
              </h1>
              <p className="text-xs text-slate-500 max-w-3xl">
                Unified control plane for White-Label Branding, CSS Theme Tokens, Terminology, Dynamic Forms, and Per-Role Responsive Dashboard Layouts with transactional drafts and 1-click atomic rollback.
              </p>
            </div>
          </div>

          {/* Right Global Transaction Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="studio-open-history-btn"
              onClick={() => setHistoryDrawerOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>History &amp; Rollback ({snapshots.length})</span>
            </button>

            {hasAnyUnsavedChanges && (
              <button
                type="button"
                data-testid="studio-discard-btn"
                onClick={() => setConfirmDiscardOpen(true)}
                className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Discard Edits</span>
              </button>
            )}

            <button
              type="button"
              disabled={resettingUnified}
              onClick={() => setConfirmResetOpen(true)}
              className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Factory Reset</span>
            </button>

            <button
              type="button"
              data-testid="studio-publish-btn"
              disabled={publishingUnified || !hasAnyUnsavedChanges}
              title={hasAnyUnsavedChanges ? undefined : 'No unsaved changes to publish'}
              onClick={() => handlePublishUnified().catch(() => {})}
              style={hasAnyUnsavedChanges ? { backgroundColor: primaryColor } : undefined}
              className={`px-4 py-2 rounded-xl text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition disabled:opacity-50 ${
                hasAnyUnsavedChanges ? 'hover:opacity-95 ring-2 ring-indigo-300/60' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {publishingUnified ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <UploadCloud className="w-4 h-4" />
              )}
              <span>
                {publishingUnified
                  ? 'Publishing…'
                  : hasAnyUnsavedChanges
                    ? `Publish Snapshot (v${activeVersion + 1})`
                    : 'Publish Snapshot'}
              </span>
            </button>
          </div>
        </div>

        {/* Context Switcher + Optional Snapshot Release Note */}
        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200/80">
            <button
              type="button"
              data-studio-context="global"
              onClick={() => setActiveContext('global')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-2 cursor-pointer transition ${
                activeContext === 'global'
                  ? 'bg-[#0F3460] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Global Branding &amp; Settings</span>
              {isSystemDirty && (
                <span className="w-2 h-2 rounded-full bg-amber-400" title="Unsaved branding/system changes" />
              )}
            </button>

            <button
              type="button"
              data-studio-context="role_canvas"
              onClick={() => setActiveContext('role_canvas')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-2 cursor-pointer transition ${
                activeContext === 'role_canvas'
                  ? 'bg-[#0F3460] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Role Dashboard Canvas</span>
              {dirtyRoleKeys.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-mono text-[9px] font-black">
                  {dirtyRoleKeys.length}
                </span>
              )}
            </button>

            <button
              type="button"
              data-studio-context="live_preview"
              onClick={() => setActiveContext('live_preview')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-2 cursor-pointer transition ${
                activeContext === 'live_preview'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Unified Live Preview</span>
              <Sparkles className="w-3 h-3 opacity-80" />
            </button>
          </div>

          {hasAnyUnsavedChanges && (
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <input
                type="text"
                data-testid="studio-change-summary-input"
                value={changeSummaryInput}
                onChange={(e) => setChangeSummaryInput(e.target.value)}
                placeholder="Optional snapshot note (e.g. Q4 Rebrand + Packing Layout)..."
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-indigo-500 focus:outline-none text-xs font-semibold text-slate-800"
              />
            </div>
          )}
        </div>
      </div>

      {/* =====================================================================
          WORKSPACE BODY BY ACTIVE CONTEXT (STATE PRESERVED ACROSS SWITCHES)
         ===================================================================== */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
          <RefreshCw className="w-6 h-6 text-indigo-600 animate-spin mx-auto" />
          <div className="text-sm font-black text-slate-800">Hydrating Enterprise Configuration Studio…</div>
          <p className="text-xs text-slate-500">Loading active branding tokens, terminology, and per-role grid layouts.</p>
        </div>
      ) : activeContext === 'global' ? (
        <SystemCustomizerView
          currentUser={currentUser}
          onNavigateNav={onNavigateNav}
          embeddedInUnifiedStudio
          controlledConfig={systemDraft}
          onChangeControlledConfig={updateSystemDraft}
          onOpenRoleCanvas={() => setActiveContext('role_canvas')}
          onPublishUnified={(summary) => handlePublishUnified(summary)}
          roleStore={store}
          unifiedSaving={publishingUnified}
        />
      ) : activeContext === 'role_canvas' ? (
        <RoleDashboardLayoutEditorView
          currentUser={currentUser}
          users={users}
          userPermissions={userPermissions}
          roleDashboardLayouts={roleDashboardLayouts}
          erpData={erpData}
          getUserScope={getUserScope}
          onNavigateNav={onNavigateNav}
          externalStore={store}
          embeddedInUnifiedStudio
          liveBrandingConfig={liveBrandingConfig}
          onOpenUnifiedPreview={() => setActiveContext('live_preview')}
        />
      ) : (
        <StudioLivePreview
          selectedRoleKey={selectedRoleKey}
          onSelectRoleKey={(rk) => {
            setSelectedRoleKey(rk);
            setSelectedItem(null);
          }}
          breakpoint={previewBreakpoint}
          onSelectBreakpoint={setPreviewBreakpoint}
          draft={currentDraft}
          hasUnpublishedChanges={hasUnpublishedChanges || isSystemDirty}
          erpData={erpData}
          simulationMode={previewSimMode}
          onChangeSimulationMode={setPreviewSimMode}
          liveBrandingConfig={liveBrandingConfig}
        />
      )}

      {/* =====================================================================
          1-CLICK ATOMIC ROLLBACK & AUDIT HISTORY DRAWER
         ===================================================================== */}
      <UnifiedVersionHistoryDrawer
        open={historyDrawerOpen}
        onClose={() => setHistoryDrawerOpen(false)}
        activeVersion={activeVersion}
        snapshots={snapshots}
        auditLogs={auditLogs}
        rollingBack={rollingBackUnified}
        hasUnsavedChanges={hasAnyUnsavedChanges}
        onExecuteRollback={handleExecuteRollback}
      />

      {/* =====================================================================
          MODAL: CONFIRM DISCARDING UNSAVED STUDIO EDITS
         ===================================================================== */}
      {confirmDiscardOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-amber-300 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <h3 className="text-sm font-black text-slate-900">Discard All Unsaved Studio Edits?</h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-amber-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-600">
              <p>
                You currently have unsaved edits in <strong className="text-slate-900">{dirtySummary}</strong>.
                Discarding will revert both your global branding draft and unpublished role layouts back to live snapshot{' '}
                <strong>v{activeVersion}</strong>.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmDiscardOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  data-testid="confirm-discard-btn"
                  onClick={handleConfirmDiscard}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black cursor-pointer"
                >
                  Yes, Discard Unsaved Edits
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: CONFIRM FACTORY RESET (SNAPSHOT HISTORY PRESERVED)
         ===================================================================== */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-rose-50 border-b border-rose-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <RotateCcw className="w-5 h-5 text-rose-600" />
                <h3 className="text-sm font-black text-slate-900">Factory Reset Entire Studio?</h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-rose-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-600">
              <p>
                Restores NYGRA factory default branding, theme colors, terminology, forms, and all 7 per-role dashboard layouts. A new version snapshot is created automatically so you can still roll back anytime with 1 click.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={resettingUnified}
                  onClick={handleConfirmReset}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black cursor-pointer disabled:opacity-50"
                >
                  {resettingUnified ? 'Resetting…' : 'Yes, Restore Factory Defaults'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
