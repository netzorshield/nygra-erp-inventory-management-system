// =============================================================================
// NYGRA ERP — Enterprise Configuration Studio: "Executive Widgets" tab
// The Super Admin Monitoring Dashboard is rendered from the super_admin role layout
// (the same document the Role Dashboard Canvas edits). This panel is a simple list
// editor over that document: show/hide each widget and move whole rows up or down.
// It writes through the shared studio store, so edits show in the canvas, count as
// unsaved changes, and go live with the unified Publish.
// =============================================================================

import React, { useMemo } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, LayoutGrid, Save, ShieldCheck } from 'lucide-react';
import {
  BREAKPOINT_KEYS,
  getRoleDefinition,
  resolveGridCollisions
} from '../../utils/roleDashboardLayouts.js';

const ROLE_KEY = 'super_admin';

// Group visible grid nodes into rows (nodes sharing a y start), top to bottom.
function groupIntoRows(nodes) {
  const visible = (nodes || []).filter((n) => n.visible !== false);
  const byY = new Map();
  for (const n of visible) {
    if (!byY.has(n.y)) byY.set(n.y, []);
    byY.get(n.y).push(n);
  }
  return [...byY.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, row]) => row.sort((a, b) => a.x - b.x));
}

// Move the row holding cardId one step up (-1) or down (+1) and restack rows.
export function moveWidgetRow(nodes, cardId, direction, breakpointKey) {
  const rows = groupIntoRows(nodes);
  const idx = rows.findIndex((row) => row.some((n) => n.id === cardId));
  const target = idx + direction;
  if (idx < 0 || target < 0 || target >= rows.length) return nodes;
  const reordered = [...rows];
  [reordered[idx], reordered[target]] = [reordered[target], reordered[idx]];
  let cursor = 0;
  const newY = new Map();
  for (const row of reordered) {
    for (const n of row) newY.set(n.id, cursor);
    cursor += Math.max(...row.map((n) => n.h));
  }
  const next = nodes.map((n) => (newY.has(n.id) ? { ...n, y: newY.get(n.id) } : n));
  return resolveGridCollisions(next, breakpointKey, null, true);
}

export default function SuperAdminDashboardWidgetsPanel({ roleStore, onOpenRoleCanvas, onPublish, saving = false }) {
  const def = getRoleDefinition(ROLE_KEY);
  const draft = roleStore ? roleStore.getActiveDraft(ROLE_KEY) : null;
  const metaById = useMemo(() => new Map((def?.cards || []).map((c) => [c.id, c])), [def]);

  if (!roleStore || !draft || !def) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-xs text-slate-500">
        The Super Admin dashboard layout is still loading.
      </div>
    );
  }

  const desktop = draft.breakpoints?.desktop || [];
  const rows = groupIntoRows(desktop);
  const hidden = desktop.filter((n) => n.visible === false);

  const commit = (label, updater) => roleStore.commitDraftChange(ROLE_KEY, label, updater);

  const toggleVisibility = (node) => {
    const meta = metaById.get(node.id);
    const nextVisible = node.visible === false;
    if (!nextVisible && meta?.required) {
      const ok = window.confirm(
        `"${meta.label}" is marked as a required widget.\n\n${meta.requiredReason || ''}\n\nHide it from the Super Admin dashboard anyway?`
      );
      if (!ok) return;
    }
    commit(`${nextVisible ? 'Show' : 'Hide'} "${meta?.label || node.id}"`, (curr) => {
      const nextBps = {};
      for (const bp of BREAKPOINT_KEYS) {
        const list = (curr.breakpoints[bp] || []).map((n) => (n.id === node.id ? { ...n, visible: nextVisible } : n));
        nextBps[bp] = resolveGridCollisions(list, bp, nextVisible ? node.id : null, true);
      }
      return { ...curr, breakpoints: nextBps };
    });
  };

  const moveRow = (cardId, direction) => {
    const meta = metaById.get(cardId);
    commit(`Move "${meta?.label || cardId}" ${direction < 0 ? 'up' : 'down'}`, (curr) => {
      const nextBps = {};
      for (const bp of BREAKPOINT_KEYS) {
        nextBps[bp] = moveWidgetRow(curr.breakpoints[bp] || [], cardId, direction, bp);
      }
      return { ...curr, breakpoints: nextBps };
    });
  };

  const renderNode = (node, { rowIdx = -1, rowCount = 0 } = {}) => {
    const meta = metaById.get(node.id);
    const visible = node.visible !== false;
    return (
      <div
        key={node.id}
        data-sa-widget={node.id}
        className={`flex-1 min-w-[220px] p-3 rounded-xl border flex items-center justify-between gap-3 ${
          visible ? 'bg-white border-slate-200' : 'bg-slate-50 border-dashed border-slate-300 opacity-70'
        }`}
      >
        <div className="min-w-0">
          <div className={`text-xs font-black truncate ${visible ? 'text-slate-900' : 'text-slate-500 line-through'}`}>
            {node.customTitle || meta?.label || node.id}
          </div>
          <div className="text-[10px] font-mono text-slate-400">
            {meta?.category || 'Widget'} · {node.w}/12 cols
            {meta?.required && (
              <span className="ml-1.5 inline-flex items-center gap-0.5 text-emerald-700 font-bold">
                <ShieldCheck className="w-2.5 h-2.5" /> Required
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {visible && (
            <>
              <button
                type="button"
                aria-label="Move row up"
                disabled={rowIdx <= 0}
                onClick={() => moveRow(node.id, -1)}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Move row down"
                disabled={rowIdx >= rowCount - 1}
                onClick={() => moveRow(node.id, 1)}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            data-sa-widget-toggle={node.id}
            onClick={() => toggleVisibility(node)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black inline-flex items-center gap-1 cursor-pointer ${
              visible ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-indigo-600 text-white'
            }`}
          >
            {visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{visible ? 'Shown' : 'Hidden'}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-slate-900">Super Admin Dashboard Widgets</h2>
          <p className="text-xs text-slate-500 max-w-2xl">
            Show, hide and reorder the blocks on the Super Admin Monitoring Dashboard. Widgets placed side by side move
            together as one row. For sizes and exact positions, use the Role Dashboard Canvas — both edit the same layout.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenRoleCanvas && (
            <button
              type="button"
              onClick={() => {
                roleStore.setSelectedRoleKey(ROLE_KEY);
                onOpenRoleCanvas();
              }}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4" />
              <span>Open in Role Canvas</span>
            </button>
          )}
          {onPublish && (
            <button
              type="button"
              disabled={saving}
              onClick={() => onPublish('Updated Super Admin dashboard widgets').catch(() => {})}
              className="px-5 py-2.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Publishing...' : 'Publish Dashboard Widgets'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2.5">
        {rows.map((row, rowIdx) => (
          <div key={row.map((n) => n.id).join('|')} className="flex flex-wrap items-stretch gap-2">
            <span className="w-6 h-6 mt-3 rounded-lg bg-indigo-50 text-indigo-800 font-mono text-xs font-black flex items-center justify-center shrink-0">
              {rowIdx + 1}
            </span>
            {row.map((node) => renderNode(node, { rowIdx, rowCount: rows.length }))}
          </div>
        ))}
      </div>

      {hidden.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">Hidden widgets</div>
          <div className="flex flex-wrap gap-2">{hidden.map((node) => renderNode(node))}</div>
        </div>
      )}
    </div>
  );
}
