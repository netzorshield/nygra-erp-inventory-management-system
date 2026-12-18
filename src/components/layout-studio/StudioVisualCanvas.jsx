import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  GripHorizontal,
  EyeOff,
  Maximize2,
  Move,
  AlertTriangle,
  Plus
} from 'lucide-react';
import {
  BREAKPOINT_SPECS,
  clampWidgetToBreakpoint,
  resolveGridCollisions,
  computeMagneticSnapGuides
} from '../../utils/roleDashboardLayouts.js';
import { StudioWidgetRenderer, applyLiveTerminology } from './StudioWidgetRenderer.jsx';

const GRID_GAP = 12;

const RESIZE_HANDLES = [
  { dir: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2 w-8 h-2.5 cursor-ns-resize rounded-full' },
  { dir: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 w-8 h-2.5 cursor-ns-resize rounded-full' },
  { dir: 'e', cls: 'top-1/2 -right-1.5 -translate-y-1/2 w-2.5 h-8 cursor-ew-resize rounded-full' },
  { dir: 'w', cls: 'top-1/2 -left-1.5 -translate-y-1/2 w-2.5 h-8 cursor-ew-resize rounded-full' },
  { dir: 'nw', cls: '-top-1.5 -left-1.5 w-3.5 h-3.5 cursor-nwse-resize rounded-sm' },
  { dir: 'ne', cls: '-top-1.5 -right-1.5 w-3.5 h-3.5 cursor-nesw-resize rounded-sm' },
  { dir: 'sw', cls: '-bottom-1.5 -left-1.5 w-3.5 h-3.5 cursor-nesw-resize rounded-sm' },
  { dir: 'se', cls: '-bottom-1.5 -right-1.5 w-3.5 h-3.5 cursor-nwse-resize rounded-sm' }
];

/**
 * Wix Studio-Inspired 60fps Precision Visual Grid Canvas
 * - 12 / 8 / 4-column snap-to-grid responsive viewport
 * - Pointer + RAF direct drag reordering & 8-direction multi-edge/corner resizing
 * - Live magnetic alignment guides + deterministic collision auto-reflow preview
 * - Zoom & Pan viewport + toggleable grid overlay + drag-from-library drop zone
 */
export function StudioVisualCanvas({
  roleDef,
  breakpoint,
  nodes = [],
  telemetry,
  selectedItem,
  onSelectItem,
  onCommitGridNodes,
  onRequestHideCard,
  zoom = 1,
  panOffset = { x: 0, y: 0 },
  panMode = false,
  onPanOffsetChange,
  showGridOverlay = true,
  liveBrandingConfig = null
}) {
  const liveBranding = liveBrandingConfig?.branding || null;
  const liveTheme = liveBrandingConfig?.theme || null;
  const liveTerminology = liveBrandingConfig?.terminology || null;
  const primaryColor = liveTheme?.primaryColor || '#0F3460';
  const accentColor = liveTheme?.accentColor || '#10B981';
  const liveFontFamily = liveTheme?.fontFamily
    ? `'${liveTheme.fontFamily}', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
    : undefined;
  const spec = BREAKPOINT_SPECS[breakpoint] || BREAKPOINT_SPECS.desktop;
  const cols = spec.cols;
  const rowHeight = spec.rowHeight;
  const canvasRef = useRef(null);
  const rafRef = useRef(null);

  const [interaction, setInteraction] = useState(null);
  // interaction: { type: 'move' | 'resize', widgetId, dir?, previewNodes, guides, ghostRect }
  const [panDrag, setPanDrag] = useState(null);
  const [libraryDropPreview, setLibraryDropPreview] = useState(null);

  const cardDefById = useMemo(
    () => new Map((roleDef?.cards || []).map((c) => [c.id, c])),
    [roleDef]
  );

  // Measure active canvas inner width (unscaled logical px)
  const getCanvasMetrics = useCallback(() => {
    const el = canvasRef.current;
    if (!el) {
      const width = spec.viewportWidth - 32;
      return {
        rect: { left: 0, top: 0, width, height: 600 },
        colWidth: (width - GRID_GAP * (cols - 1)) / cols,
        colStep: (width + GRID_GAP) / cols,
        rowStep: rowHeight + GRID_GAP
      };
    }
    const rect = el.getBoundingClientRect();
    const logicalWidth = el.clientWidth || rect.width / zoom;
    const colWidth = (logicalWidth - GRID_GAP * (cols - 1)) / cols;
    return {
      rect,
      colWidth,
      colStep: colWidth + GRID_GAP,
      rowStep: rowHeight + GRID_GAP
    };
  }, [cols, rowHeight, spec.viewportWidth, zoom]);

  const activeNodes = interaction?.previewNodes || nodes;
  const visibleNodes = useMemo(
    () => activeNodes.filter((n) => n.visible !== false),
    [activeNodes]
  );

  const totalRows = useMemo(() => {
    const maxBottom = visibleNodes.reduce((acc, n) => Math.max(acc, Number(n.y || 0) + Number(n.h || 2)), 0);
    return Math.max(8, maxBottom + 2);
  }, [visibleNodes]);

  const canvasHeightPx = totalRows * rowHeight + Math.max(0, totalRows - 1) * GRID_GAP;

  // Start Move or 8-Dir Resize pointer gesture
  const startWidgetGesture = useCallback(
    (e, type, node, dir = null) => {
      if (panMode || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      onSelectItem({ kind: 'card', id: node.id });
      const metrics = getCanvasMetrics();
      const startX = e.clientX;
      const startY = e.clientY;
      const origin = { x: node.x, y: node.y, w: node.w, h: node.h };
      const meta = cardDefById.get(node.id);
      const minW = Math.min(cols, Math.max(1, meta?.minW ? Math.min(meta.minW, cols) : spec.minW));
      const minH = Math.max(2, meta?.minH || 2);

      let latestPreviewNodes = nodes;

      const handlePointerMove = (moveEvt) => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
          const dxPx = (moveEvt.clientX - startX) / zoom;
          const dyPx = (moveEvt.clientY - startY) / zoom;
          const dCols = dxPx / metrics.colStep;
          const dRows = dyPx / metrics.rowStep;

          let rawRect = { id: node.id, ...origin };

          if (type === 'move') {
            rawRect.x = Math.max(0, Math.min(cols - origin.w, origin.x + dCols));
            rawRect.y = Math.max(0, origin.y + dRows);
          } else {
            // Multi-directional edge & corner resize
            let nextX = origin.x;
            let nextY = origin.y;
            let nextW = origin.w;
            let nextH = origin.h;

            if (dir.includes('e')) {
              nextW = Math.max(minW, Math.min(cols - origin.x, origin.w + dCols));
            }
            if (dir.includes('w')) {
              const clampedDx = Math.max(-origin.x, Math.min(origin.w - minW, dCols));
              nextX = origin.x + clampedDx;
              nextW = origin.w - clampedDx;
            }
            if (dir.includes('s')) {
              nextH = Math.max(minH, Math.min(12, origin.h + dRows));
            }
            if (dir.includes('n')) {
              const clampedDy = Math.max(-origin.y, Math.min(origin.h - minH, dRows));
              nextY = origin.y + clampedDy;
              nextH = origin.h - clampedDy;
            }
            rawRect = { id: node.id, x: nextX, y: nextY, w: nextW, h: nextH };
          }

          const { rect: snapped, guides } = computeMagneticSnapGuides(rawRect, nodes, breakpoint);
          const clamped = clampWidgetToBreakpoint(
            { ...node, x: snapped.x, y: snapped.y, w: snapped.w, h: snapped.h },
            breakpoint,
            meta
          );

          const updatedList = nodes.map((n) => (n.id === node.id ? clamped : n));
          const resolved = resolveGridCollisions(updatedList, breakpoint, node.id, true);
          latestPreviewNodes = resolved;

          setInteraction({
            type,
            widgetId: node.id,
            dir,
            previewNodes: resolved,
            guides,
            activeRect: { x: clamped.x, y: clamped.y, w: clamped.w, h: clamped.h }
          });
        });
      };

      const handlePointerUp = () => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        if (rafRef.current) cancelAnimationFrame(rafRef.current);

        setInteraction(null);
        if (latestPreviewNodes !== nodes) {
          onCommitGridNodes(
            latestPreviewNodes,
            type === 'move' ? `Move "${meta?.label || node.id}"` : `Resize "${meta?.label || node.id}"`
          );
        }
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
    },
    [panMode, onSelectItem, getCanvasMetrics, cardDefById, cols, spec.minW, nodes, zoom, breakpoint, onCommitGridNodes]
  );

  // Viewport Pan gesture (Pan tool OR Middle-click drag)
  const handleArtboardPointerDown = (e) => {
    if (e.target === e.currentTarget) {
      onSelectItem(null);
    }
    if (!panMode && e.button !== 1) return;
    e.preventDefault();
    setPanDrag({ startX: e.clientX, startY: e.clientY, origX: panOffset.x, origY: panOffset.y });
  };

  useEffect(() => {
    if (!panDrag) return undefined;
    const onMove = (ev) => {
      onPanOffsetChange({
        x: Math.round(panDrag.origX + (ev.clientX - panDrag.startX)),
        y: Math.round(panDrag.origY + (ev.clientY - panDrag.startY))
      });
    };
    const onUp = () => setPanDrag(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [panDrag, onPanOffsetChange]);

  // HTML5 Drag-and-Drop from Left Widget Library onto Canvas
  const computeDropCell = (e, widgetId) => {
    const metrics = getCanvasMetrics();
    const meta = cardDefById.get(widgetId);
    const existing = nodes.find((n) => n.id === widgetId);
    const w = existing?.w || Math.min(cols, meta?.span || cols);
    const h = existing?.h || meta?.defaultH || 3;
    const relX = (e.clientX - metrics.rect.left) / zoom;
    const relY = (e.clientY - metrics.rect.top) / zoom;
    const x = Math.max(0, Math.min(cols - w, Math.floor(relX / metrics.colStep)));
    const y = Math.max(0, Math.floor(relY / metrics.rowStep));
    return { x, y, w, h };
  };

  const handleCanvasDragOver = (e) => {
    const widgetId = e.dataTransfer?.types?.includes('application/x-nygra-widget')
      ? e.dataTransfer.getData('application/x-nygra-widget')
      : null;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    const cell = computeDropCell(e, widgetId || '');
    setLibraryDropPreview(cell);
  };

  const handleCanvasDrop = (e) => {
    e.preventDefault();
    const widgetId = e.dataTransfer?.getData('application/x-nygra-widget');
    setLibraryDropPreview(null);
    if (!widgetId) return;
    const targetNode = nodes.find((n) => n.id === widgetId);
    const meta = cardDefById.get(widgetId);
    if (!targetNode || !meta) return;

    const cell = computeDropCell(e, widgetId);
    const placed = clampWidgetToBreakpoint(
      { ...targetNode, x: cell.x, y: cell.y, w: cell.w, h: cell.h, visible: true },
      breakpoint,
      meta
    );
    const nextList = resolveGridCollisions(
      nodes.map((n) => (n.id === widgetId ? placed : n)),
      breakpoint,
      widgetId,
      true
    );
    onCommitGridNodes(nextList, `Place "${meta.label}" on ${breakpoint}`);
    onSelectItem({ kind: 'card', id: widgetId });
  };

  const handleQuickFullWidth = (node) => {
    const meta = cardDefById.get(node.id);
    const nextW = node.w === cols ? Math.min(cols, meta?.span || Math.ceil(cols / 2)) : cols;
    const nextNode = clampWidgetToBreakpoint({ ...node, x: 0, w: nextW }, breakpoint, meta);
    const resolved = resolveGridCollisions(
      nodes.map((n) => (n.id === node.id ? nextNode : n)),
      breakpoint,
      node.id,
      true
    );
    onCommitGridNodes(resolved, `Resize "${meta?.label || node.id}" to ${nextW} cols`);
  };

  return (
    <div
      onPointerDown={handleArtboardPointerDown}
      className={`relative flex-1 min-h-[580px] overflow-auto rounded-2xl border border-slate-200/90 bg-slate-100/80 p-5 ${
        panMode ? (panDrag ? 'cursor-grabbing' : 'cursor-grab') : ''
      }`}
    >
      {/* Zoom + Pan Transform Stage */}
      <div
        className="mx-auto transition-transform duration-75 origin-top"
        style={{
          width: breakpoint === 'desktop' ? '100%' : `${spec.viewportWidth}px`,
          maxWidth: `${spec.viewportWidth}px`,
          transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoom})`
        }}
      >
        {/* Viewport Chrome Header (Wix Studio Artboard Ruler + Live Branding Token Preview) */}
        <div
          className="rounded-t-2xl text-white px-4 py-2 flex items-center justify-between text-[11px] border border-b-0 border-slate-800"
          style={{
            backgroundColor: primaryColor,
            ...(liveFontFamily ? { fontFamily: liveFontFamily } : {})
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: accentColor }} />
            {liveBranding?.appName && (
              <span className="px-1.5 py-0.5 rounded bg-white/15 font-black text-[10px] tracking-wide shrink-0">
                {liveBranding.appName}
              </span>
            )}
            <span className="font-black truncate">
              {applyLiveTerminology(roleDef?.dashboardTitle, liveTerminology)}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-black/20 font-mono text-[10px] text-white/80 shrink-0">
              {spec.label} · {cols} cols · {spec.viewportWidth}px
            </span>
          </div>
          <div className="flex items-center gap-2 text-[10px] text-slate-300 shrink-0">
            {interaction && (
              <span className="px-2 py-0.5 rounded bg-indigo-500 text-white font-mono font-black">
                x:{interaction.activeRect.x} y:{interaction.activeRect.y} · {interaction.activeRect.w}×{interaction.activeRect.h}
              </span>
            )}
            <span className="font-mono">{Math.round(zoom * 100)}%</span>
          </div>
        </div>

        {/* Column Number Ruler */}
        {showGridOverlay && (
          <div
            className="grid bg-slate-50 border-x border-b border-slate-200 px-4 py-1 text-[9px] font-mono font-bold text-slate-400 select-none"
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              gap: `${GRID_GAP}px`
            }}
          >
            {Array.from({ length: cols }).map((_, idx) => (
              <div key={idx} className="text-center">
                C{idx + 1}
              </div>
            ))}
          </div>
        )}

        {/* Interactive Snap-to-Grid Canvas Surface */}
        <div className="bg-white rounded-b-2xl border border-t-0 border-slate-200 p-4 shadow-sm">
          <div
            ref={canvasRef}
            onDragOver={handleCanvasDragOver}
            onDragLeave={() => setLibraryDropPreview(null)}
            onDrop={handleCanvasDrop}
            onClick={(e) => {
              if (e.target === e.currentTarget) onSelectItem(null);
            }}
            className="relative w-full"
            style={{ height: `${canvasHeightPx}px` }}
          >
            {/* Precision 12/8/4-Column Grid Overlay */}
            {showGridOverlay && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 grid"
                style={{
                  gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                  gap: `${GRID_GAP}px`
                }}
              >
                {Array.from({ length: cols }).map((_, i) => (
                  <div
                    key={i}
                    className="h-full rounded-lg bg-indigo-50/35 border border-dashed border-indigo-200/60"
                  />
                ))}
              </div>
            )}

            {/* Library Drag-Drop Landing Indicator */}
            {libraryDropPreview && (
              <div
                className="pointer-events-none absolute rounded-2xl border-2 border-dashed border-indigo-500 bg-indigo-500/10 z-20 flex items-center justify-center"
                style={{
                  left: `calc(${(libraryDropPreview.x / cols) * 100}% + ${libraryDropPreview.x > 0 ? GRID_GAP / 2 : 0}px)`,
                  width: `calc(${(libraryDropPreview.w / cols) * 100}% - ${GRID_GAP}px)`,
                  top: `${libraryDropPreview.y * (rowHeight + GRID_GAP)}px`,
                  height: `${libraryDropPreview.h * rowHeight + (libraryDropPreview.h - 1) * GRID_GAP}px`
                }}
              >
                <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[10px] font-black inline-flex items-center gap-1 shadow-sm">
                  <Plus className="w-3 h-3" />
                  <span>Drop Here ({libraryDropPreview.w}×{libraryDropPreview.h})</span>
                </span>
              </div>
            )}

            {/* Magnetic Alignment Guides (Wix Studio Magenta/Indigo Smart Guides) */}
            {interaction?.guides?.map((g, idx) => {
              if (g.orientation === 'vertical') {
                const leftPct = (g.position / cols) * 100;
                return (
                  <div
                    key={`v-${idx}`}
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-0 bottom-0 z-30 ${
                      g.kind === 'canvas_center'
                        ? 'border-l-2 border-dashed border-fuchsia-500'
                        : 'border-l-2 border-fuchsia-500'
                    }`}
                    style={{ left: `${leftPct}%` }}
                  />
                );
              }
              const topPx = g.position * (rowHeight + GRID_GAP) - GRID_GAP / 2;
              return (
                <div
                  key={`h-${idx}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 right-0 z-30 border-t-2 border-fuchsia-500"
                  style={{ top: `${Math.max(0, topPx)}px` }}
                />
              );
            })}

            {/* Empty Canvas State */}
            {visibleNodes.length === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/50 p-6 text-center space-y-2">
                <AlertTriangle className="w-7 h-7 text-amber-600" />
                <div className="text-sm font-black text-amber-950">No Visible Widgets on {spec.label} Canvas</div>
                <p className="text-xs text-amber-800 max-w-md">
                  Drag any widget from the left-hand Module &amp; Widget Library onto this canvas, or toggle visibility back on.
                </p>
              </div>
            )}

            {/* Positioned Interactive Widgets */}
            {visibleNodes.map((node) => {
              const meta = cardDefById.get(node.id);
              if (!meta) return null;
              const isSelected = selectedItem?.kind === 'card' && selectedItem?.id === node.id;
              const isActiveDrag = interaction?.widgetId === node.id;

              const leftCalc =
                node.x === 0
                  ? '0px'
                  : `calc(${(node.x / cols) * 100}% + ${(GRID_GAP * node.x) / cols}px)`;
              const widthCalc = `calc(${(node.w / cols) * 100}% - ${(GRID_GAP * (cols - node.w)) / cols}px)`;
              const topPx = node.y * (rowHeight + GRID_GAP);
              const heightPx = node.h * rowHeight + (node.h - 1) * GRID_GAP;

              return (
                <div
                  key={node.id}
                  data-studio-widget={node.id}
                  onPointerDown={(e) => {
                    if (panMode) return;
                    onSelectItem({ kind: 'card', id: node.id });
                  }}
                  style={{
                    position: 'absolute',
                    left: leftCalc,
                    width: widthCalc,
                    top: `${topPx}px`,
                    height: `${heightPx}px`,
                    willChange: isActiveDrag ? 'transform, left, top, width, height' : 'auto'
                  }}
                  className={`group rounded-2xl transition-[left,top,width,height,box-shadow] ${
                    isActiveDrag ? 'duration-0 z-30 shadow-xl' : 'duration-150 z-10'
                  } ${
                    isSelected
                      ? 'ring-2 ring-indigo-600 ring-offset-2 z-20'
                      : 'hover:ring-2 hover:ring-indigo-300/80'
                  }`}
                >
                  {/* Top Drag & Floating Quick-Action Strip */}
                  <div
                    onPointerDown={(e) => startWidgetGesture(e, 'move', node)}
                    className={`absolute -top-3 left-3 right-3 z-30 flex items-center justify-between gap-1.5 px-2 py-0.5 rounded-lg text-[10px] font-black shadow-xs transition cursor-grab active:cursor-grabbing ${
                      isSelected
                        ? 'bg-indigo-600 text-white opacity-100'
                        : 'bg-slate-800/90 text-white opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 truncate">
                      <GripHorizontal className="w-3 h-3 shrink-0" />
                      <span className="truncate">{meta.label}</span>
                      <span className="font-mono text-[9px] opacity-80 shrink-0">
                        {node.w}×{node.h}
                      </span>
                    </span>
                    <div
                      className="flex items-center gap-0.5 shrink-0"
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        title={node.w === cols ? 'Restore default width' : 'Expand full width'}
                        onClick={() => handleQuickFullWidth(node)}
                        className="p-0.5 rounded hover:bg-white/20 cursor-pointer"
                      >
                        <Maximize2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="Hide widget from dashboard"
                        onClick={() => onRequestHideCard(node, meta)}
                        className="p-0.5 rounded hover:bg-rose-500 cursor-pointer"
                      >
                        <EyeOff className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Main Draggable Widget Body */}
                  <div
                    onPointerDown={(e) => startWidgetGesture(e, 'move', node)}
                    className={`h-full w-full rounded-2xl overflow-hidden ${
                      panMode ? 'pointer-events-none' : 'cursor-move'
                    }`}
                  >
                    <StudioWidgetRenderer
                      node={node}
                      meta={meta}
                      telemetry={telemetry}
                      liveBrandingConfig={liveBrandingConfig}
                    />
                  </div>

                  {/* Wix Studio 8-Direction Multi-Edge & Corner Resize Handles (when selected) */}
                  {isSelected && !panMode && (
                    <>
                      {RESIZE_HANDLES.map((h) => (
                        <div
                          key={h.dir}
                          data-resize-handle={h.dir}
                          onPointerDown={(e) => startWidgetGesture(e, 'resize', node, h.dir)}
                          title={`Resize (${h.dir.toUpperCase()})`}
                          className={`absolute z-40 bg-white border-2 border-indigo-600 shadow-sm hover:bg-indigo-600 transition-colors ${h.cls}`}
                        />
                      ))}
                      <div className="pointer-events-none absolute bottom-1.5 right-2 z-30 px-1.5 py-0.5 rounded bg-slate-900/85 text-white font-mono text-[9px] font-bold flex items-center gap-1">
                        <Move className="w-2.5 h-2.5 text-indigo-300" />
                        <span>
                          C{node.x + 1}·R{node.y + 1} · {node.w}/{cols} cols · {node.h}r
                        </span>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
