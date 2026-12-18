import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  LayoutGrid,
  Layers,
  Monitor,
  Tablet,
  Smartphone,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Hand,
  Grid3X3,
  Eye,
  EyeOff,
  Pencil,
  UploadCloud,
  RotateCcw,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Lock,
  ArrowLeft,
  GripVertical,
  Search,
  RefreshCw,
  Users,
  Plus,
  X,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import { isSuperAdminUser } from './SystemLogsView.jsx';
import {
  ROLE_DASHBOARD_DEFINITIONS,
  ROLE_LAYOUT_KEYS,
  BREAKPOINT_SPECS,
  resolveDashboardRoleKey,
  getHiddenRequiredItems,
  clampWidgetToBreakpoint,
  resolveGridCollisions
} from '../utils/roleDashboardLayouts.js';
import { useRoleLayoutStudioStore } from './layout-studio/useRoleLayoutStudioStore.js';
import { StudioVisualCanvas } from './layout-studio/StudioVisualCanvas.jsx';
import { StudioPropertyInspector } from './layout-studio/StudioPropertyInspector.jsx';
import { StudioLivePreview } from './layout-studio/StudioLivePreview.jsx';
import { buildRoleTelemetry } from './layout-studio/StudioWidgetRenderer.jsx';

export default function RoleDashboardLayoutEditorView({
  currentUser,
  users = [],
  userPermissions = [],
  roleDashboardLayouts = {},
  erpData = {},
  getUserScope,
  onNavigateNav,
  onLayoutsUpdated,
  externalStore = null,
  embeddedInUnifiedStudio = false,
  liveBrandingConfig = null,
  onOpenUnifiedPreview = null
}) {
  const isSuperAdmin = isSuperAdminUser(currentUser);

  // Studio UI Mode & Viewport Controls (all hooks strictly top-level before any early return)
  const [workspaceMode, setWorkspaceMode] = useState('edit'); // 'edit' | 'preview'
  const [breakpoint, setBreakpoint] = useState('desktop'); // 'desktop' | 'tablet' | 'mobile'
  const [leftTab, setLeftTab] = useState('widgets'); // 'widgets' | 'modules'
  const [libraryQuery, setLibraryQuery] = useState('');
  const [zoom, setZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [panMode, setPanMode] = useState(false);
  const [showGridOverlay, setShowGridOverlay] = useState(true);
  const [simulationMode, setSimulationMode] = useState('live'); // 'live' | 'mock_stress' | 'mock_healthy'
  const [banner, setBanner] = useState(null);
  const [pendingHideWarning, setPendingHideWarning] = useState(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [dragModIdx, setDragModIdx] = useState(null);

  // Unconditional hook call (disabled with zero network traffic when externalStore is provided)
  const internalStore = useRoleLayoutStudioStore({
    enabled: isSuperAdmin && !externalStore,
    initialRoleKey: 'packing_materials',
    initialLayoutsMap: roleDashboardLayouts,
    onPublishedOrReset: onLayoutsUpdated
  });

  const store = externalStore || internalStore;

  const {
    selectedRoleKey,
    setSelectedRoleKey,
    selectedItem,
    setSelectedItem,
    currentServerEntry,
    currentDraft,
    currentSyncState,
    currentVersions,
    hasUnpublishedChanges,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
    publishing,
    rollingBack,
    resetting,
    getServerEntry,
    getActiveDraft,
    commitDraftChange,
    undo,
    redo,
    publishRole,
    discardDraftToPublished,
    rollbackRole,
    resetRoleToDefault,
    resolveConflictReload,
    resolveConflictForceOverwrite
  } = store;

  const showNotice = useCallback((type, text) => {
    setBanner({ type, text });
  }, []);

  useEffect(() => {
    if (!banner) return undefined;
    const t = setTimeout(() => setBanner(null), 5500);
    return () => clearTimeout(t);
  }, [banner]);

  const roleDef = ROLE_DASHBOARD_DEFINITIONS[selectedRoleKey] || ROLE_DASHBOARD_DEFINITIONS.admin;
  const bpSpec = BREAKPOINT_SPECS[breakpoint] || BREAKPOINT_SPECS.desktop;

  const usersByRole = useMemo(() => {
    const grouped = {};
    for (const k of ROLE_LAYOUT_KEYS) grouped[k] = [];
    (users || []).forEach((u) => {
      if (Number(u?.is_active) === 0) return;
      const scope = typeof getUserScope === 'function' ? getUserScope(u, userPermissions) : null;
      const key = resolveDashboardRoleKey(u, scope, isSuperAdminUser(u));
      if (grouped[key]) grouped[key].push(u);
    });
    return grouped;
  }, [users, userPermissions, getUserScope]);

  const telemetry = useMemo(
    () => buildRoleTelemetry(selectedRoleKey, erpData, simulationMode),
    [selectedRoleKey, erpData, simulationMode]
  );

  const bpNodes = useMemo(
    () => currentDraft?.breakpoints?.[breakpoint] || [],
    [currentDraft, breakpoint]
  );

  const hiddenRequiredInDraft = useMemo(
    () => getHiddenRequiredItems(selectedRoleKey, currentDraft),
    [selectedRoleKey, currentDraft]
  );

  const commitBreakpointNodes = useCallback(
    (nextBpNodes, label) => {
      commitDraftChange(selectedRoleKey, label, (curr) => ({
        ...curr,
        breakpoints: {
          ...curr.breakpoints,
          [breakpoint]: nextBpNodes
        }
      }));
    },
    [commitDraftChange, selectedRoleKey, breakpoint]
  );

  // Toggle card visibility across ALL breakpoints (keeping consistent role card visibility)
  const applyCardVisibility = useCallback(
    (cardId, nextVisible, label) => {
      commitDraftChange(selectedRoleKey, label, (curr) => {
        const nextBps = {};
        for (const bp of ['desktop', 'tablet', 'mobile']) {
          const list = curr.breakpoints[bp] || [];
          const updated = list.map((n) => (n.id === cardId ? { ...n, visible: nextVisible } : n));
          nextBps[bp] = resolveGridCollisions(updated, bp, nextVisible ? cardId : null, true);
        }
        return { ...curr, breakpoints: nextBps };
      });
    },
    [commitDraftChange, selectedRoleKey]
  );

  const applyModuleVisibility = useCallback(
    (modId, nextVisible, label) => {
      commitDraftChange(selectedRoleKey, label, (curr) => ({
        ...curr,
        modules: (curr.modules || []).map((m) => (m.id === modId ? { ...m, visible: nextVisible } : m))
      }));
    },
    [commitDraftChange, selectedRoleKey]
  );

  const handleRequestToggleCardVisibility = useCallback(
    (node, meta) => {
      if (!node || !meta) return;
      const nextVisible = !node.visible;
      if (!nextVisible && meta.required) {
        setPendingHideWarning({
          section: 'cards',
          itemId: node.id,
          meta,
          roleDef,
          affectedUsers: usersByRole[selectedRoleKey] || []
        });
        return;
      }
      applyCardVisibility(node.id, nextVisible, `${nextVisible ? 'Show' : 'Hide'} "${meta.label}"`);
      if (nextVisible) setSelectedItem({ kind: 'card', id: node.id });
    },
    [roleDef, usersByRole, selectedRoleKey, applyCardVisibility, setSelectedItem]
  );

  const handleRequestToggleModuleVisibility = useCallback(
    (entry, meta) => {
      if (!entry || !meta) return;
      if (meta.locked) {
        showNotice('err', `"${meta.label}" is safety-locked so Super Admin cannot lock themselves out.`);
        return;
      }
      const nextVisible = !entry.visible;
      if (!nextVisible) {
        const visibleCount = (currentDraft.modules || []).filter((m) => m.visible !== false).length;
        if (visibleCount <= 1) {
          showNotice('err', `At least one module must remain visible for ${roleDef.label}.`);
          return;
        }
        if (meta.required) {
          setPendingHideWarning({
            section: 'modules',
            itemId: entry.id,
            meta,
            roleDef,
            affectedUsers: usersByRole[selectedRoleKey] || []
          });
          return;
        }
      }
      applyModuleVisibility(entry.id, nextVisible, `${nextVisible ? 'Show' : 'Hide'} module "${meta.label}"`);
    },
    [currentDraft.modules, roleDef, usersByRole, selectedRoleKey, applyModuleVisibility, showNotice]
  );

  const handleMoveModule = useCallback(
    (fromIdx, toIdx) => {
      commitDraftChange(selectedRoleKey, 'Reorder sidebar modules', (curr) => {
        const list = [...(curr.modules || [])];
        if (fromIdx < 0 || toIdx < 0 || fromIdx >= list.length || toIdx >= list.length || fromIdx === toIdx) {
          return curr;
        }
        const [moved] = list.splice(fromIdx, 1);
        list.splice(toIdx, 0, moved);
        return {
          ...curr,
          modules: list.map((m, idx) => ({ ...m, order: idx + 1 }))
        };
      });
    },
    [commitDraftChange, selectedRoleKey]
  );

  // Studio Keyboard Shortcuts (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z / Ctrl+Y, Arrow Nudge, Shift+Arrow Resize, Delete, Escape)
  useEffect(() => {
    if (!isSuperAdmin || workspaceMode !== 'edit') return undefined;

    const onKeyDown = (e) => {
      const tag = String(e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
        return;
      }
      if (pendingHideWarning || confirmResetOpen) return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo(selectedRoleKey);
        return;
      }
      if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        redo(selectedRoleKey);
        return;
      }
      if (e.key === 'Escape') {
        setSelectedItem(null);
        return;
      }

      if (selectedItem?.kind !== 'card') return;
      const node = bpNodes.find((n) => n.id === selectedItem.id);
      const meta = roleDef.cards.find((c) => c.id === selectedItem.id);
      if (!node || !meta || node.visible === false) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleRequestToggleCardVisibility(node, meta);
        return;
      }

      const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
      if (!arrows.includes(e.key)) return;
      e.preventDefault();

      const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      const dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;

      const updatedNode = clampWidgetToBreakpoint(
        e.shiftKey
          ? { ...node, w: node.w + dx, h: node.h + dy }
          : { ...node, x: node.x + dx, y: node.y + dy },
        breakpoint,
        meta
      );
      const nextList = resolveGridCollisions(
        bpNodes.map((n) => (n.id === node.id ? updatedNode : n)),
        breakpoint,
        node.id,
        true
      );
      commitBreakpointNodes(
        nextList,
        e.shiftKey ? `Resize "${meta.label}" via keyboard` : `Nudge "${meta.label}" via keyboard`
      );
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isSuperAdmin,
    workspaceMode,
    pendingHideWarning,
    confirmResetOpen,
    undo,
    redo,
    selectedRoleKey,
    selectedItem,
    setSelectedItem,
    bpNodes,
    roleDef.cards,
    breakpoint,
    handleRequestToggleCardVisibility,
    commitBreakpointNodes
  ]);

  const handleConfirmHideRequired = () => {
    if (!pendingHideWarning) return;
    if (pendingHideWarning.section === 'cards') {
      applyCardVisibility(
        pendingHideWarning.itemId,
        false,
        `Hide required card "${pendingHideWarning.meta.label}"`
      );
    } else {
      applyModuleVisibility(
        pendingHideWarning.itemId,
        false,
        `Hide required module "${pendingHideWarning.meta.label}"`
      );
    }
    showNotice(
      'warn',
      `Hidden required ${pendingHideWarning.section === 'modules' ? 'module' : 'widget'} "${pendingHideWarning.meta.label}" in draft. Preview before publishing live.`
    );
    setPendingHideWarning(null);
  };

  const handleRestoreAllRequired = () => {
    const reqCardIds = new Set(roleDef.cards.filter((c) => c.required).map((c) => c.id));
    const reqModIds = new Set(roleDef.modules.filter((m) => m.required).map((m) => m.id));
    commitDraftChange(selectedRoleKey, 'Restore all required items', (curr) => {
      const nextBps = {};
      for (const bp of ['desktop', 'tablet', 'mobile']) {
        const updated = (curr.breakpoints[bp] || []).map((n) =>
          reqCardIds.has(n.id) ? { ...n, visible: true } : n
        );
        nextBps[bp] = resolveGridCollisions(updated, bp, null, true);
      }
      return {
        ...curr,
        breakpoints: nextBps,
        modules: (curr.modules || []).map((m) => (reqModIds.has(m.id) ? { ...m, visible: true } : m))
      };
    });
    showNotice('ok', `Restored all required cards and modules in ${roleDef.label} draft.`);
  };

  const handlePublishLive = async () => {
    try {
      const res = await publishRole(
        selectedRoleKey,
        '',
        hiddenRequiredInDraft.map((i) => i.id)
      );
      showNotice(
        'ok',
        `Published v${res?.publishedVersion || currentServerEntry.publishedVersion + 1} for ${roleDef.label}. Live role dashboards synced immediately.`
      );
    } catch (err) {
      showNotice('err', err?.message || 'Failed to publish role layout.');
    }
  };

  const handleDiscardDraft = async () => {
    try {
      await discardDraftToPublished(selectedRoleKey);
      showNotice('ok', `Reverted ${roleDef.label} draft back to published v${currentServerEntry.publishedVersion}.`);
    } catch (err) {
      showNotice('err', err?.message || 'Failed to discard draft.');
    }
  };

  const handleRollbackVersion = async (targetVersion, publishImmediately) => {
    try {
      await rollbackRole(selectedRoleKey, targetVersion, publishImmediately);
      showNotice(
        'ok',
        publishImmediately
          ? `Rolled back and published ${roleDef.label} from snapshot v${targetVersion}.`
          : `Loaded snapshot v${targetVersion} into ${roleDef.label} draft (not yet published).`
      );
    } catch (err) {
      showNotice('err', err?.message || 'Rollback failed.');
    }
  };

  const handleConfirmReset = async () => {
    try {
      await resetRoleToDefault(selectedRoleKey);
      setConfirmResetOpen(false);
      setSelectedItem(null);
      showNotice('ok', `Reset ${roleDef.label} back to built-in default layout.`);
    } catch (err) {
      showNotice('err', err?.message || 'Failed to reset role layout.');
    }
  };

  // Strict UI Guard (after all hooks so Rules of Hooks is 100% honored)
  if (!isSuperAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center space-y-3 shadow-sm max-w-xl mx-auto mt-10">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-black text-slate-900">Super Admin Access Required</h2>
        <p className="text-xs text-slate-500">
          The Per-Role Dashboard &amp; Module Visual Layout Studio is strictly restricted to Super Admin accounts.
        </p>
      </div>
    );
  }

  const queryLower = libraryQuery.trim().toLowerCase();
  const filteredLibraryCards = (roleDef.cards || []).filter((c) => {
    if (!queryLower) return true;
    return `${c.label} ${c.category} ${c.id}`.toLowerCase().includes(queryLower);
  });
  const filteredModules = (currentDraft.modules || []).filter((entry) => {
    const meta = roleDef.modules.find((m) => m.id === entry.id);
    if (!meta) return false;
    if (!queryLower) return true;
    return `${meta.label} ${meta.category} ${meta.id}`.toLowerCase().includes(queryLower);
  });

  const selectedRoleUsers = usersByRole[selectedRoleKey] || [];

  return (
    <div className="space-y-4 pb-10">
      {/* Feedback Toast Banner */}
      {banner && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 shadow-xs ${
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

      {/* Optimistic Concurrency Conflict Resolution Banner (HTTP 409) */}
      {currentSyncState.status === 'conflict' && (
        <div className="bg-rose-50 border border-rose-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <div className="font-black text-rose-950">Draft Version Conflict Detected (409 OCC)</div>
              <div className="text-rose-800">{currentSyncState.error}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => resolveConflictReload(selectedRoleKey)}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-rose-300 text-rose-800 text-xs font-black cursor-pointer"
            >
              Reload Server Draft
            </button>
            <button
              type="button"
              onClick={() => resolveConflictForceOverwrite(selectedRoleKey)}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
            >
              Force Overwrite
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          TOP WIX STUDIO COMMAND BAR
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs space-y-3">
        {/* Row 1: Branding, Mode Switcher, Lifecycle & Publish */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {!embeddedInUnifiedStudio && onNavigateNav && (
              <button
                type="button"
                onClick={() => onNavigateNav('System Customizer')}
                title="Back to White-Label Studio"
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div
              className="w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0"
              style={{ backgroundColor: liveBrandingConfig?.theme?.primaryColor || '#0F3460' }}
            >
              <LayoutGrid className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm sm:text-base font-black text-slate-900 tracking-tight truncate">
                  {embeddedInUnifiedStudio ? 'Role-Specific Visual Canvas' : 'Per-Role Visual Layout Studio'}
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-[9px] font-black uppercase">
                  SUPER ADMIN · v2 GRID
                </span>
                {/* Live RFC 6902 Sync Badge */}
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 border ${
                    currentSyncState.status === 'saving' || currentSyncState.status === 'pending'
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : currentSyncState.status === 'error' || currentSyncState.status === 'conflict'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : hasUnpublishedChanges
                          ? 'bg-amber-50 text-amber-800 border-amber-300'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  }`}
                >
                  {currentSyncState.status === 'saving' ? (
                    <>
                      <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                      <span>Auto-saving RFC 6902 Patch…</span>
                    </>
                  ) : currentSyncState.status === 'pending' ? (
                    <span>Draft pending sync…</span>
                  ) : hasUnpublishedChanges ? (
                    <span>Draft Saved (Unpublished · d{currentServerEntry.draftVersion})</span>
                  ) : (
                    <span>Published Live (v{currentServerEntry.publishedVersion})</span>
                  )}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3 text-slate-400" />
                  <strong>{roleDef.label}:</strong>{' '}
                  {selectedRoleUsers.length > 0
                    ? selectedRoleUsers.map((u) => u.full_name || u.username).join(', ')
                    : 'No active users assigned'}
                </span>
              </div>
            </div>
          </div>

          {/* Right Controls: Mode Switcher + Draft/Publish/Reset */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Zero-Latency Edit <-> Live Preview Toggle */}
            <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1 border border-slate-200">
              <button
                type="button"
                onClick={() => setWorkspaceMode('edit')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                  workspaceMode === 'edit' ? 'bg-[#0F3460] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Canvas</span>
              </button>
              <button
                type="button"
                onClick={() => (onOpenUnifiedPreview ? onOpenUnifiedPreview() : setWorkspaceMode('preview'))}
                className={`px-3 py-1.5 rounded-lg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                  workspaceMode === 'preview' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Live Preview</span>
              </button>
            </div>

            {hasUnpublishedChanges && (
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Discard Draft
              </button>
            )}

            <button
              type="button"
              disabled={resetting}
              onClick={() => setConfirmResetOpen(true)}
              className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Default</span>
            </button>

            <button
              type="button"
              disabled={publishing || (!hasUnpublishedChanges && currentServerEntry.publishedVersion > 0)}
              onClick={handlePublishLive}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <UploadCloud className="w-4 h-4" />
              <span>{publishing ? 'Publishing…' : `Publish ${roleDef.shortLabel}`}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Role Selector Pills + Breakpoint & Canvas Viewport Toolbar */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          {/* Role Selector Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {ROLE_LAYOUT_KEYS.map((rKey) => {
              const def = ROLE_DASHBOARD_DEFINITIONS[rKey];
              const isSelected = selectedRoleKey === rKey;
              const entry = getServerEntry(rKey);
              const rDraft = getActiveDraft(rKey);
              const dirty = JSON.stringify(rDraft) !== JSON.stringify(entry.published);
              const reqHidden = getHiddenRequiredItems(rKey, rDraft).length;

              return (
                <button
                  key={rKey}
                  type="button"
                  onClick={() => {
                    setSelectedRoleKey(rKey);
                    setSelectedItem(null);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black border inline-flex items-center gap-1.5 cursor-pointer transition ${
                    isSelected
                      ? 'bg-[#0F3460] text-white border-[#0F3460] shadow-2xs'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  <span>{def.shortLabel}</span>
                  {dirty ? (
                    <span className="w-2 h-2 rounded-full bg-amber-400" title="Unpublished draft changes" />
                  ) : entry.isCustomized ? (
                    <span className="w-2 h-2 rounded-full bg-emerald-400" title="Published custom layout" />
                  ) : null}
                  {reqHidden > 0 && <AlertTriangle className="w-3 h-3 text-amber-400" />}
                </button>
              );
            })}
          </div>

          {/* Canvas Precision Controls (only shown in Edit Mode) */}
          {workspaceMode === 'edit' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Breakpoint Switcher */}
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 gap-0.5 border border-slate-200">
                {[
                  { key: 'desktop', label: 'Desktop', icon: Monitor },
                  { key: 'tablet', label: 'Tablet', icon: Tablet },
                  { key: 'mobile', label: 'Mobile', icon: Smartphone }
                ].map((bp) => {
                  const Icon = bp.icon;
                  const active = breakpoint === bp.key;
                  return (
                    <button
                      key={bp.key}
                      type="button"
                      onClick={() => setBreakpoint(bp.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black inline-flex items-center gap-1 cursor-pointer ${
                        active ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{bp.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Undo / Redo */}
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 gap-0.5 border border-slate-200">
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={() => undo(selectedRoleKey)}
                  title={canUndo ? `Undo: ${undoLabel} (Ctrl+Z)` : 'Nothing to undo'}
                  className="p-1.5 rounded-lg text-slate-700 hover:bg-white disabled:opacity-35 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!canRedo}
                  onClick={() => redo(selectedRoleKey)}
                  title={canRedo ? `Redo: ${redoLabel} (Ctrl+Y)` : 'Nothing to redo'}
                  className="p-1.5 rounded-lg text-slate-700 hover:bg-white disabled:opacity-35 cursor-pointer"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Zoom & Pan & Grid Overlay */}
              <div className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 gap-0.5 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(2)))}
                  title="Zoom out"
                  className="p-1.5 rounded-lg text-slate-700 hover:bg-white cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPanOffset({ x: 0, y: 0 });
                  }}
                  title="Reset zoom & pan to 100%"
                  className="px-1.5 py-1 rounded-lg font-mono text-[10px] font-black text-slate-700 hover:bg-white cursor-pointer"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.1).toFixed(2)))}
                  title="Zoom in"
                  className="p-1.5 rounded-lg text-slate-700 hover:bg-white cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPanMode((p) => !p)}
                  title="Toggle canvas pan tool"
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    panMode ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowGridOverlay((g) => !g)}
                  title="Toggle snap-to-grid overlay"
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    showGridOverlay ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Persistent Required-Item Warning Banner */}
      {hiddenRequiredInDraft.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs">
              <span className="font-black text-amber-950">
                Warning: {hiddenRequiredInDraft.length} required {hiddenRequiredInDraft.length === 1 ? 'item is' : 'items are'} hidden in {roleDef.label} draft —{' '}
              </span>
              <span className="text-amber-900">
                {hiddenRequiredInDraft.map((i) => `${i.label} (${i.kind})`).join(', ')}.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRestoreAllRequired}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shrink-0 cursor-pointer"
          >
            Restore All Required
          </button>
        </div>
      )}

      {/* =====================================================================
          WORKSPACE BODY: 3-PANE WIX STUDIO EDITOR OR ZERO-LATENCY LIVE PREVIEW
         ===================================================================== */}
      {workspaceMode === 'preview' ? (
        <StudioLivePreview
          selectedRoleKey={selectedRoleKey}
          onSelectRoleKey={(k) => {
            setSelectedRoleKey(k);
            setSelectedItem(null);
          }}
          breakpoint={breakpoint}
          onSelectBreakpoint={setBreakpoint}
          draft={currentDraft}
          hasUnpublishedChanges={hasUnpublishedChanges}
          erpData={erpData}
          simulationMode={simulationMode}
          onChangeSimulationMode={setSimulationMode}
          liveBrandingConfig={liveBrandingConfig}
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch min-h-[640px]">
          {/* LEFT PANE (3 cols): MODULE & WIDGET LIBRARY */}
          <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200/90 shadow-xs flex flex-col overflow-hidden">
            <div className="p-2 border-b border-slate-100 grid grid-cols-2 gap-1 bg-slate-50/70">
              <button
                type="button"
                onClick={() => setLeftTab('widgets')}
                className={`py-1.5 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer ${
                  leftTab === 'widgets' ? 'bg-[#0F3460] text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-200/60'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Widgets ({bpNodes.filter((n) => n.visible !== false).length}/{bpNodes.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('modules')}
                className={`py-1.5 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer ${
                  leftTab === 'modules' ? 'bg-[#0F3460] text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-200/60'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Modules ({(currentDraft.modules || []).filter((m) => m.visible !== false).length}/{(currentDraft.modules || []).length})</span>
              </button>
            </div>

            <div className="p-3 border-b border-slate-100">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={libraryQuery}
                  onChange={(e) => setLibraryQuery(e.target.value)}
                  placeholder={leftTab === 'widgets' ? 'Search widgets to drag…' : 'Search role modules…'}
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="p-3 space-y-2 overflow-y-auto flex-1 max-h-[600px]">
              {leftTab === 'widgets' ? (
                filteredLibraryCards.map((meta) => {
                  const node = bpNodes.find((n) => n.id === meta.id);
                  if (!node) return null;
                  const isSelected = selectedItem?.kind === 'card' && selectedItem?.id === meta.id;
                  const isReqHidden = meta.required && !node.visible;

                  return (
                    <div
                      key={meta.id}
                      draggable
                      onDragStart={(e) => {
                        if (e.dataTransfer) {
                          e.dataTransfer.setData('application/x-nygra-widget', meta.id);
                          e.dataTransfer.effectAllowed = 'copy';
                        }
                      }}
                      onClick={() => setSelectedItem({ kind: 'card', id: meta.id })}
                      className={`p-2.5 rounded-xl border transition cursor-pointer space-y-1.5 ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-300'
                          : isReqHidden
                            ? 'border-amber-300 bg-amber-50/70'
                            : node.visible
                              ? 'border-slate-200 bg-white hover:border-indigo-300'
                              : 'border-dashed border-slate-300 bg-slate-50 opacity-75'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-1.5 min-w-0">
                          <GripVertical className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0 cursor-grab" />
                          <div className="min-w-0">
                            <div className="text-[11px] font-black text-slate-900 leading-tight truncate">
                              {node.customTitle || meta.label}
                            </div>
                            <div className="text-[9px] font-mono text-slate-400">
                              {meta.category} · {node.w}/{bpSpec.cols}c × {node.h}r
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRequestToggleCardVisibility(node, meta);
                          }}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-black inline-flex items-center gap-0.5 border shrink-0 cursor-pointer ${
                            node.visible
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-indigo-600 text-white border-indigo-600'
                          }`}
                        >
                          {node.visible ? <Eye className="w-2.5 h-2.5" /> : <Plus className="w-2.5 h-2.5" />}
                          <span>{node.visible ? 'On' : 'Add'}</span>
                        </button>
                      </div>
                      {meta.required && (
                        <div className="flex items-center gap-1 text-[9px] font-black">
                          {node.visible ? (
                            <span className="text-emerald-700 inline-flex items-center gap-0.5">
                              <ShieldCheck className="w-2.5 h-2.5" />
                              Required Widget
                            </span>
                          ) : (
                            <span className="text-amber-800 inline-flex items-center gap-0.5">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              Required — Hidden!
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                filteredModules.map((entry) => {
                  const idx = (currentDraft.modules || []).findIndex((m) => m.id === entry.id);
                  const meta = roleDef.modules.find((m) => m.id === entry.id);
                  if (!meta) return null;
                  const isSelected = selectedItem?.kind === 'module' && selectedItem?.id === entry.id;
                  const isReqHidden = meta.required && !entry.visible;

                  return (
                    <div
                      key={entry.id}
                      draggable
                      onDragStart={() => setDragModIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragModIdx !== null && dragModIdx !== idx) handleMoveModule(dragModIdx, idx);
                        setDragModIdx(null);
                      }}
                      onDragEnd={() => setDragModIdx(null)}
                      onClick={() => setSelectedItem({ kind: 'module', id: entry.id })}
                      className={`p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-300'
                          : isReqHidden
                            ? 'border-amber-300 bg-amber-50/70'
                            : entry.visible
                              ? 'border-slate-200 bg-white hover:border-indigo-300'
                              : 'border-slate-200 bg-slate-50 opacity-70'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0 cursor-grab" />
                        <span className="w-5 h-5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className={`text-[11px] font-black truncate ${entry.visible ? 'text-slate-900' : 'line-through text-slate-500'}`}>
                            {meta.label}
                          </div>
                          <div className="text-[9px] text-slate-400 flex items-center gap-1">
                            <span>{meta.category}</span>
                            {meta.locked && <Lock className="w-2.5 h-2.5 text-slate-500" />}
                            {!meta.locked && meta.required && (
                              <span className={entry.visible ? 'text-emerald-700 font-bold' : 'text-amber-700 font-black'}>
                                · Required
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled={idx <= 0}
                          onClick={() => handleMoveModule(idx, idx - 1)}
                          className="p-1 rounded hover:bg-slate-100 text-slate-500 disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx >= (currentDraft.modules || []).length - 1}
                          onClick={() => handleMoveModule(idx, idx + 1)}
                          className="p-1 rounded hover:bg-slate-100 text-slate-500 disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(meta.locked)}
                          onClick={() => handleRequestToggleModuleVisibility(entry, meta)}
                          className={`p-1 rounded cursor-pointer ${
                            meta.locked
                              ? 'text-slate-300 cursor-not-allowed'
                              : entry.visible
                                ? 'text-emerald-700 hover:bg-emerald-50'
                                : 'text-slate-400 hover:bg-slate-200'
                          }`}
                        >
                          {entry.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* CENTER STAGE (6 cols): WIX STUDIO PRECISION VISUAL CANVAS */}
          <div className="xl:col-span-6 flex flex-col min-w-0">
            <StudioVisualCanvas
              roleDef={roleDef}
              breakpoint={breakpoint}
              nodes={bpNodes}
              telemetry={telemetry}
              selectedItem={selectedItem}
              onSelectItem={setSelectedItem}
              onCommitGridNodes={commitBreakpointNodes}
              onRequestHideCard={handleRequestToggleCardVisibility}
              zoom={zoom}
              panOffset={panOffset}
              panMode={panMode}
              onPanOffsetChange={setPanOffset}
              showGridOverlay={showGridOverlay}
              liveBrandingConfig={liveBrandingConfig}
            />
          </div>

          {/* RIGHT PANE (3 cols): CONTEXTUAL PROPERTY INSPECTOR + JSON + HISTORY */}
          <div className="xl:col-span-3 min-w-0">
            <StudioPropertyInspector
              roleDef={roleDef}
              breakpoint={breakpoint}
              draft={currentDraft}
              publishedVersion={currentServerEntry.publishedVersion}
              draftVersion={currentServerEntry.draftVersion}
              etag={currentServerEntry.etag}
              versions={currentVersions}
              selectedItem={selectedItem}
              onSelectItem={setSelectedItem}
              onCommitDraftChange={(label, updater) => commitDraftChange(selectedRoleKey, label, updater)}
              onRequestToggleCardVisibility={handleRequestToggleCardVisibility}
              onRequestToggleModuleVisibility={handleRequestToggleModuleVisibility}
              onMoveModule={handleMoveModule}
              onRollbackVersion={handleRollbackVersion}
              rollingBack={rollingBack}
            />
          </div>
        </div>
      )}

      {/* =====================================================================
          WARNING MODAL: CONFIRM HIDING A REQUIRED MODULE OR CORE WIDGET
         ===================================================================== */}
      {pendingHideWarning && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-amber-300 shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 bg-amber-50 border-b border-amber-200 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                    REQUIRED WORKFLOW WARNING
                  </div>
                  <h3 className="text-base font-black text-slate-900 leading-snug">
                    Hide required {pendingHideWarning.section === 'modules' ? 'module' : 'dashboard widget'} from{' '}
                    {pendingHideWarning.roleDef.label}?
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingHideWarning(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-amber-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-black text-slate-900">
                  {pendingHideWarning.meta.label}{' '}
                  <span className="font-mono text-[10px] text-slate-500">({pendingHideWarning.meta.id})</span>
                </div>
                <p className="text-slate-600 leading-relaxed">{pendingHideWarning.meta.requiredReason}</p>
              </div>

              {pendingHideWarning.affectedUsers.length > 0 && (
                <div className="text-[11px] text-slate-600">
                  Affected active accounts:{' '}
                  <strong className="text-slate-900">
                    {pendingHideWarning.affectedUsers.map((u) => u.full_name || u.username).join(', ')}
                  </strong>
                </div>
              )}

              <p className="text-[11px] text-amber-900 bg-amber-50/80 border border-amber-200 rounded-xl px-3 py-2 font-semibold">
                Changes auto-save to <strong>Draft</strong> only. Live users will not see this change until you click{' '}
                <strong>Publish</strong>.
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPendingHideWarning(null)}
                  className="px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-black cursor-pointer"
                >
                  Keep Visible (Recommended)
                </button>
                <button
                  type="button"
                  onClick={handleConfirmHideRequired}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black cursor-pointer"
                >
                  Hide in Draft Anyway
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          CONFIRMATION MODAL: RESET ROLE TO BUILT-IN DEFAULT LAYOUT
         ===================================================================== */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-rose-50 border-b border-rose-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <RotateCcw className="w-5 h-5 text-rose-600" />
                <h3 className="text-sm font-black text-slate-900">
                  Reset {roleDef.label} to Built-In Defaults?
                </h3>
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
                Restores all <strong>{roleDef.cards.length} widgets</strong> (across Desktop, Tablet, and Mobile) and{' '}
                <strong>{roleDef.modules.length} modules</strong> for <strong>{roleDef.label}</strong> back to factory defaults. Version history is preserved for rollback.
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
                  disabled={resetting}
                  onClick={handleConfirmReset}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black cursor-pointer disabled:opacity-50"
                >
                  {resetting ? 'Resetting…' : 'Yes, Reset Role to Default'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
