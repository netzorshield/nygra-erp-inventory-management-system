import React, { useState, useEffect, useMemo } from 'react';
import {
  SlidersHorizontal,
  Code2,
  History,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  ShieldCheck,
  RotateCcw,
  Check,
  AlertTriangle,
  Copy,
  Layers,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import {
  BREAKPOINT_SPECS,
  BREAKPOINT_KEYS,
  clampWidgetToBreakpoint,
  resolveGridCollisions
} from '../../utils/roleDashboardLayouts.js';

/**
 * Right-Hand Contextual Property Inspector + Bi-Directional JSON Schema Editor + Version Rollback Timeline
 */
export function StudioPropertyInspector({
  roleDef,
  breakpoint,
  draft,
  publishedVersion,
  draftVersion,
  etag,
  versions = [],
  selectedItem,
  onSelectItem,
  onCommitDraftChange,
  onRequestToggleCardVisibility,
  onRequestToggleModuleVisibility,
  onMoveModule,
  onRollbackVersion,
  rollingBack = false
}) {
  const [tab, setTab] = useState('design'); // 'design' | 'json' | 'history'
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState('');
  const [jsonAppliedNotice, setJsonAppliedNotice] = useState('');

  const spec = BREAKPOINT_SPECS[breakpoint] || BREAKPOINT_SPECS.desktop;
  const cols = spec.cols;

  const bpNodes = useMemo(
    () => draft?.breakpoints?.[breakpoint] || [],
    [draft, breakpoint]
  );

  // Sync pretty JSON view whenever draft updates (preserving selection!)
  useEffect(() => {
    setJsonText(JSON.stringify(draft, null, 2));
    setJsonError('');
  }, [draft]);

  const selectedCardNode =
    selectedItem?.kind === 'card' ? bpNodes.find((n) => n.id === selectedItem.id) || null : null;
  const selectedCardMeta =
    selectedItem?.kind === 'card' ? (roleDef?.cards || []).find((c) => c.id === selectedItem.id) || null : null;

  const selectedModuleIdx =
    selectedItem?.kind === 'module'
      ? (draft?.modules || []).findIndex((m) => m.id === selectedItem.id)
      : -1;
  const selectedModuleEntry = selectedModuleIdx >= 0 ? draft.modules[selectedModuleIdx] : null;
  const selectedModuleMeta =
    selectedItem?.kind === 'module' ? (roleDef?.modules || []).find((m) => m.id === selectedItem.id) || null : null;

  const patchSelectedWidget = (label, patchFn, { reflow = false } = {}) => {
    if (!selectedCardNode || !selectedCardMeta) return;
    onCommitDraftChange(label, (curr) => {
      const list = curr.breakpoints[breakpoint] || [];
      const updated = list.map((n) => {
        if (n.id !== selectedCardNode.id) return n;
        const patched = patchFn(n);
        return clampWidgetToBreakpoint(patched, breakpoint, selectedCardMeta);
      });
      const finalBpList = reflow
        ? resolveGridCollisions(updated, breakpoint, selectedCardNode.id, true)
        : updated;
      return {
        ...curr,
        breakpoints: {
          ...curr.breakpoints,
          [breakpoint]: finalBpList
        }
      };
    });
  };

  const syncWidgetPropsAcrossAllBreakpoints = () => {
    if (!selectedCardNode || !selectedCardMeta) return;
    onCommitDraftChange(`Sync "${selectedCardMeta.label}" style across all breakpoints`, (curr) => {
      const nextBps = { ...curr.breakpoints };
      for (const bp of BREAKPOINT_KEYS) {
        nextBps[bp] = (curr.breakpoints[bp] || []).map((n) =>
          n.id === selectedCardNode.id
            ? {
                ...n,
                padding: selectedCardNode.padding,
                customTitle: selectedCardNode.customTitle,
                accentTone: selectedCardNode.accentTone,
                visibilityRules: { ...selectedCardNode.visibilityRules },
                props: { ...selectedCardNode.props }
              }
            : n
        );
      }
      return { ...curr, breakpoints: nextBps };
    });
  };

  const handleApplyExternalJson = () => {
    setJsonError('');
    setJsonAppliedNotice('');
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Root JSON value must be a layout object.');
      }
      onCommitDraftChange('Apply raw JSON layout edit', parsed);
      setJsonAppliedNotice('Applied to Visual Canvas (selection preserved)');
      setTimeout(() => setJsonAppliedNotice(''), 3000);
    } catch (err) {
      setJsonError(err?.message || 'Invalid JSON syntax');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs flex flex-col h-full overflow-hidden">
      {/* Inspector Mode Tabs */}
      <div className="p-2 border-b border-slate-100 grid grid-cols-3 gap-1 bg-slate-50/70">
        {[
          { id: 'design', label: 'Inspector', icon: SlidersHorizontal },
          { id: 'json', label: 'Live JSON', icon: Code2 },
          { id: 'history', label: `History (${versions.length})`, icon: History }
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer transition ${
                active
                  ? 'bg-[#0F3460] text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-200/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* =====================================================================
          TAB 1: CONTEXTUAL DESIGN & PROPERTY INSPECTOR
         ===================================================================== */}
      {tab === 'design' && (
        <div className="p-4 space-y-4 overflow-y-auto flex-1 text-xs">
          {selectedCardNode && selectedCardMeta ? (
            <>
              {/* Selected Widget Header */}
              <div className="pb-3 border-b border-slate-100 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-indigo-600">
                      Selected Widget · {spec.label}
                    </div>
                    <h3 className="text-sm font-black text-slate-900 leading-tight">
                      {selectedCardMeta.label}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRequestToggleCardVisibility(selectedCardNode, selectedCardMeta)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 cursor-pointer border shrink-0 ${
                      selectedCardNode.visible
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-slate-200 text-slate-700 border-slate-300'
                    }`}
                  >
                    {selectedCardNode.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    <span>{selectedCardNode.visible ? 'Visible' : 'Hidden'}</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-slate-400">
                  <span>ID: {selectedCardNode.id}</span>
                  <span>·</span>
                  <span>Kind: {selectedCardMeta.widgetKind}</span>
                </div>
                {selectedCardMeta.required && (
                  <div className="p-2 rounded-lg bg-emerald-50/70 border border-emerald-200 text-[10px] text-emerald-900 flex items-start gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{selectedCardMeta.requiredReason}</span>
                  </div>
                )}
              </div>

              {/* Grid Dimensions (Col-Span, Row-Span, X, Y) */}
              <div className="space-y-2.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Grid Layout ({cols}-Col {spec.label})
                </div>

                {/* Quick Width Presets */}
                <div className="grid grid-cols-4 gap-1">
                  {[
                    { label: '1/3', w: Math.max(1, Math.round(cols / 3)) },
                    { label: '1/2', w: Math.max(1, Math.round(cols / 2)) },
                    { label: '7/12', w: Math.max(1, Math.round((cols * 7) / 12)) },
                    { label: 'Full', w: cols }
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        patchSelectedWidget(
                          `Set "${selectedCardMeta.label}" col-span to ${preset.w}`,
                          (n) => ({ ...n, w: preset.w }),
                          { reflow: true }
                        )
                      }
                      className={`py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                        selectedCardNode.w === preset.w
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {preset.label} ({preset.w})
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Col Span (1–{cols})
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={cols}
                      value={selectedCardNode.w}
                      onChange={(e) =>
                        patchSelectedWidget(
                          `Change "${selectedCardMeta.label}" col-span`,
                          (n) => ({ ...n, w: Number(e.target.value || 1) }),
                          { reflow: true }
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs font-black text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Row Span (2–12)
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={12}
                      value={selectedCardNode.h}
                      onChange={(e) =>
                        patchSelectedWidget(
                          `Change "${selectedCardMeta.label}" row-span`,
                          (n) => ({ ...n, h: Number(e.target.value || 2) }),
                          { reflow: true }
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs font-black text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Column X (0–{Math.max(0, cols - selectedCardNode.w)})
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(0, cols - selectedCardNode.w)}
                      value={selectedCardNode.x}
                      onChange={(e) =>
                        patchSelectedWidget(
                          `Nudge "${selectedCardMeta.label}" X`,
                          (n) => ({ ...n, x: Number(e.target.value || 0) }),
                          { reflow: true }
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs font-bold text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Row Y (0+)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={selectedCardNode.y}
                      onChange={(e) =>
                        patchSelectedWidget(
                          `Nudge "${selectedCardMeta.label}" Y`,
                          (n) => ({ ...n, y: Number(e.target.value || 0) }),
                          { reflow: true }
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs font-bold text-slate-900 bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Appearance & Spacing */}
              <div className="space-y-2.5 pt-3 border-t border-slate-100">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Appearance &amp; Spacing
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Custom Widget Title
                  </label>
                  <input
                    type="text"
                    placeholder={selectedCardMeta.label}
                    value={selectedCardNode.customTitle || ''}
                    onChange={(e) =>
                      patchSelectedWidget(
                        `Rename widget "${selectedCardMeta.label}"`,
                        (n) => ({ ...n, customTitle: e.target.value })
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Internal Padding
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {['compact', 'normal', 'spacious'].map((pad) => (
                      <button
                        key={pad}
                        type="button"
                        onClick={() =>
                          patchSelectedWidget(`Set padding to ${pad}`, (n) => ({ ...n, padding: pad }))
                        }
                        className={`py-1.5 rounded-lg text-[10px] font-black capitalize border cursor-pointer ${
                          selectedCardNode.padding === pad
                            ? 'bg-[#0F3460] text-white border-[#0F3460]'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {pad}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Card Accent Tone
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { key: 'default', dot: 'bg-slate-400' },
                      { key: 'indigo', dot: 'bg-indigo-600' },
                      { key: 'emerald', dot: 'bg-emerald-600' },
                      { key: 'teal', dot: 'bg-teal-600' },
                      { key: 'amber', dot: 'bg-amber-500' },
                      { key: 'rose', dot: 'bg-rose-600' }
                    ].map((tone) => (
                      <button
                        key={tone.key}
                        type="button"
                        onClick={() =>
                          patchSelectedWidget(`Set accent tone to ${tone.key}`, (n) => ({
                            ...n,
                            accentTone: tone.key
                          }))
                        }
                        className={`px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 capitalize cursor-pointer ${
                          selectedCardNode.accentTone === tone.key
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${tone.dot}`} />
                        <span>{tone.key}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Conditional Visibility Rules */}
              <div className="space-y-2.5 pt-3 border-t border-slate-100">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Conditional Visibility Rules
                </div>
                <select
                  value={selectedCardNode.visibilityRules?.condition || 'always'}
                  onChange={(e) =>
                    patchSelectedWidget('Update visibility rule', (n) => ({
                      ...n,
                      visibilityRules: { ...n.visibilityRules, condition: e.target.value }
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-800 bg-slate-50"
                >
                  <option value="always">Always Visible (Default)</option>
                  <option value="when_alerts_present">Only When Stock Alerts &gt; 0</option>
                  <option value="desktop_and_tablet_only">Desktop &amp; Tablet Only (Hide on Mobile)</option>
                </select>
                <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 cursor-pointer">
                  <span>Hide widget when dataset is empty</span>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedCardNode.visibilityRules?.hideWhenEmpty)}
                    onChange={(e) =>
                      patchSelectedWidget('Toggle hideWhenEmpty rule', (n) => ({
                        ...n,
                        visibilityRules: { ...n.visibilityRules, hideWhenEmpty: e.target.checked }
                      }))
                    }
                    className="rounded accent-indigo-600"
                  />
                </label>
              </div>

              {/* Widget Props */}
              <div className="space-y-2 pt-3 border-t border-slate-100">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Widget Props
                </div>
                {[
                  ['showHeader', 'Show Widget Header'],
                  ['showSubtitle', 'Show Subtitle Description'],
                  ['showBadges', 'Show Category Pill Badge']
                ].map(([propKey, propLabel]) => (
                  <label
                    key={propKey}
                    className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 cursor-pointer"
                  >
                    <span>{propLabel}</span>
                    <input
                      type="checkbox"
                      checked={selectedCardNode.props?.[propKey] !== false}
                      onChange={(e) =>
                        patchSelectedWidget(`Toggle ${propKey}`, (n) => ({
                          ...n,
                          props: { ...n.props, [propKey]: e.target.checked }
                        }))
                      }
                      className="rounded accent-indigo-600"
                    />
                  </label>
                ))}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Row Density
                    </label>
                    <select
                      value={selectedCardNode.props?.density || 'comfortable'}
                      onChange={(e) =>
                        patchSelectedWidget('Update widget density', (n) => ({
                          ...n,
                          props: { ...n.props, density: e.target.value }
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-[11px] font-bold bg-white"
                    >
                      <option value="comfortable">Comfortable</option>
                      <option value="compact">Compact</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Max Rows
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={25}
                      value={selectedCardNode.props?.maxRows || 8}
                      onChange={(e) =>
                        patchSelectedWidget('Update widget maxRows', (n) => ({
                          ...n,
                          props: { ...n.props, maxRows: Number(e.target.value || 8) }
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-mono text-[11px] font-black bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={syncWidgetPropsAcrossAllBreakpoints}
                  className="w-full py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Sync Style &amp; Rules to All Breakpoints</span>
                </button>
              </div>
            </>
          ) : selectedModuleEntry && selectedModuleMeta ? (
            <>
              {/* Selected Sidebar Module Inspector */}
              <div className="pb-3 border-b border-slate-100 space-y-1.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-teal-600">
                  Selected Navigation Module
                </div>
                <h3 className="text-sm font-black text-slate-900">{selectedModuleMeta.label}</h3>
                <div className="text-[10px] font-mono text-slate-400">
                  Route ID: {selectedModuleMeta.id} · Category: {selectedModuleMeta.category}
                </div>
              </div>

              {selectedModuleMeta.locked ? (
                <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-[11px] text-slate-700 flex items-start gap-2">
                  <Lock className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Safety Locked:</strong> {selectedModuleMeta.requiredReason}
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => onRequestToggleModuleVisibility(selectedModuleEntry, selectedModuleMeta)}
                    className={`w-full py-2.5 rounded-xl text-xs font-black inline-flex items-center justify-center gap-2 border cursor-pointer ${
                      selectedModuleEntry.visible
                        ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                        : 'bg-slate-200 hover:bg-slate-300 text-slate-700 border-slate-300'
                    }`}
                  >
                    {selectedModuleEntry.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    <span>{selectedModuleEntry.visible ? 'Visible in Role Sidebar' : 'Hidden from Role Sidebar'}</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={selectedModuleIdx <= 0}
                      onClick={() => onMoveModule(selectedModuleIdx, selectedModuleIdx - 1)}
                      className="py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                      <span>Move Up</span>
                    </button>
                    <button
                      type="button"
                      disabled={selectedModuleIdx >= (draft?.modules?.length || 1) - 1}
                      onClick={() => onMoveModule(selectedModuleIdx, selectedModuleIdx + 1)}
                      className="py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                      <span>Move Down</span>
                    </button>
                  </div>

                  {selectedModuleMeta.required && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-black">Required Role Module</div>
                        <div className="mt-0.5 text-amber-900">{selectedModuleMeta.requiredReason}</div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            /* Empty Selection — Role & Shortcuts Overview */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-center space-y-2">
                <Layers className="w-7 h-7 text-indigo-500 mx-auto" />
                <div className="text-xs font-black text-slate-900">Click Any Widget or Module</div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Select a card on the canvas to adjust col-span, row-span, padding, visibility rules, and props—or drag edges/corners directly.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Studio Metadata &amp; Sync
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Schema</span>
                    <span className="font-mono font-black text-slate-800">v{draft?.schemaVersion || 2}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Draft Rev</span>
                    <span className="font-mono font-black text-indigo-700">d{draftVersion}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Published Rev</span>
                    <span className="font-mono font-black text-emerald-700">v{publishedVersion}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 shrink-0">ETag</span>
                    <span className="font-mono text-[10px] text-slate-600 truncate" title={etag}>
                      {etag || '—'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Keyboard Shortcuts
                </div>
                <div className="space-y-1 text-[11px] text-slate-600">
                  <div className="flex justify-between">
                    <span>Undo / Redo</span>
                    <span className="font-mono text-[10px] font-bold">Ctrl+Z / Ctrl+Y</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Nudge Widget</span>
                    <span className="font-mono text-[10px] font-bold">Arrow Keys</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Resize Widget</span>
                    <span className="font-mono text-[10px] font-bold">Shift + Arrows</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Hide Selected</span>
                    <span className="font-mono text-[10px] font-bold">Delete</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 2: BI-DIRECTIONAL LIVE JSON SCHEMA EDITOR
         ===================================================================== */}
      {tab === 'json' && (
        <div className="p-3.5 flex flex-col gap-2.5 flex-1 min-h-0">
          <div className="text-[11px] text-slate-500">
            Edit canonical v2 JSON directly. Applying changes re-hydrates the visual canvas immediately without losing your selected widget.
          </div>
          {jsonError && (
            <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{jsonError}</span>
            </div>
          )}
          {jsonAppliedNotice && (
            <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{jsonAppliedNotice}</span>
            </div>
          )}
          <textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            spellCheck={false}
            className="flex-1 min-h-[340px] w-full rounded-xl border border-slate-300 bg-slate-950 text-emerald-300 font-mono text-[10px] p-3 leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="button"
            onClick={handleApplyExternalJson}
            className="w-full py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-black cursor-pointer"
          >
            Apply JSON to Visual Canvas
          </button>
        </div>
      )}

      {/* =====================================================================
          TAB 3: PUBLISHED VERSION HISTORY & 1-CLICK ROLLBACK
         ===================================================================== */}
      {tab === 'history' && (
        <div className="p-3.5 space-y-2.5 overflow-y-auto flex-1 text-xs">
          <div className="text-[11px] text-slate-500">
            Every publish creates an immutable snapshot. Roll back to Draft for inspection or publish immediately.
          </div>
          {versions.length === 0 ? (
            <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-slate-400 text-[11px]">
              No published snapshots for {roleDef?.shortLabel} yet. Click <strong>Publish Live</strong> to create v1.
            </div>
          ) : (
            versions.map((v) => {
              const isLive = Number(v.version) === Number(publishedVersion);
              return (
                <div
                  key={v.id}
                  className={`p-3 rounded-xl border space-y-2 ${
                    isLive ? 'bg-emerald-50/50 border-emerald-300' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-black">
                        v{v.version}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[9px] font-black uppercase">
                        {v.status}
                      </span>
                      {isLive && (
                        <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black">
                          LIVE
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-slate-400">
                      {String(v.createdAt || '').replace('T', ' ').slice(0, 16)}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-slate-800 leading-snug">{v.changeSummary}</div>
                  <div className="text-[10px] text-slate-500">By {v.actorName}</div>
                  {!isLive && (
                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={rollingBack}
                        onClick={() => onRollbackVersion(v.version, false)}
                        className="py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[10px] font-black inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Load to Draft</span>
                      </button>
                      <button
                        type="button"
                        disabled={rollingBack}
                        onClick={() => onRollbackVersion(v.version, true)}
                        className="py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore Live</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
