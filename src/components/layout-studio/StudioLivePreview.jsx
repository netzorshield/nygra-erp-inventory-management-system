import React, { useState, useMemo } from 'react';
import {
  Monitor,
  Tablet,
  Smartphone,
  Sidebar,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Database,
  Flame,
  ShieldCheck
} from 'lucide-react';
import {
  ROLE_DASHBOARD_DEFINITIONS,
  ROLE_LAYOUT_KEYS,
  BREAKPOINT_SPECS,
  evaluateWidgetVisibility
} from '../../utils/roleDashboardLayouts.js';
import {
  StudioWidgetRenderer,
  buildRoleTelemetry,
  applyLiveTerminology
} from './StudioWidgetRenderer.jsx';

/**
 * Zero-Latency Role-Based Live Preview
 * - Switch preview role, responsive viewport (Desktop / Tablet / Mobile), and dataset simulation
 *   (Live ERP Data vs High-Alert Stress Test vs Zero-Alert Clean State) with zero reload.
 * - Evaluates conditional visibility rules (`when_alerts_present`, `desktop_and_tablet_only`) live.
 */
export function StudioLivePreview({
  selectedRoleKey,
  onSelectRoleKey,
  breakpoint,
  onSelectBreakpoint,
  draft,
  hasUnpublishedChanges,
  erpData = {},
  simulationMode,
  onChangeSimulationMode,
  liveBrandingConfig = null
}) {
  const [activePreviewModuleId, setActivePreviewModuleId] = useState(null);

  const liveBranding = liveBrandingConfig?.branding || null;
  const liveTheme = liveBrandingConfig?.theme || null;
  const liveTerminology = liveBrandingConfig?.terminology || null;
  const primaryColor = liveTheme?.primaryColor || '#0F3460';
  const secondaryColor = liveTheme?.secondaryColor || '#1D4ED8';
  const accentColor = liveTheme?.accentColor || '#10B981';
  const borderRadius = liveTheme?.borderRadius || '1rem';
  const fontFamily = liveTheme?.fontFamily || 'Inter';
  const cssFontFamily = `'${fontFamily}', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`;
  const appName = liveBranding?.appName || 'NYGRA';
  const appTagline = liveBranding?.appTagline || '';
  const monogram = liveBranding?.monogram || 'NY';
  const logoLightUrl = liveBranding?.logoLightUrl || '';
  const footerText = liveBranding?.footerText || '';
  const companyLegalName = liveBranding?.companyLegalName || '';

  const roleDef = ROLE_DASHBOARD_DEFINITIONS[selectedRoleKey] || ROLE_DASHBOARD_DEFINITIONS.admin;
  const spec = BREAKPOINT_SPECS[breakpoint] || BREAKPOINT_SPECS.desktop;
  const cols = spec.cols;

  const telemetry = useMemo(
    () => buildRoleTelemetry(selectedRoleKey, erpData, simulationMode),
    [selectedRoleKey, erpData, simulationMode]
  );

  const cardDefById = useMemo(
    () => new Map(roleDef.cards.map((c) => [c.id, c])),
    [roleDef]
  );

  const visibleModules = useMemo(() => {
    const modDefById = new Map(roleDef.modules.map((m) => [m.id, m]));
    return (draft?.modules || [])
      .filter((m) => m.visible !== false && modDefById.has(m.id))
      .map((m) => ({ ...modDefById.get(m.id), order: m.order }));
  }, [roleDef, draft]);

  const activeModId =
    visibleModules.some((m) => m.id === activePreviewModuleId)
      ? activePreviewModuleId
      : visibleModules[0]?.id || null;

  const bpNodes = useMemo(
    () =>
      [...(draft?.breakpoints?.[breakpoint] || [])]
        .filter((n) => cardDefById.has(n.id))
        .sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x)),
    [draft, breakpoint, cardDefById]
  );

  const renderedNodes = useMemo(
    () =>
      bpNodes.filter((node) =>
        evaluateWidgetVisibility(node, {
          breakpoint,
          alertCount: telemetry.alertCount
        })
      ),
    [bpNodes, breakpoint, telemetry.alertCount]
  );

  const conditionallyHiddenCount = useMemo(
    () => bpNodes.filter((n) => n.visible !== false).length - renderedNodes.length,
    [bpNodes, renderedNodes]
  );

  return (
    <div className="space-y-4">
      {/* Live Preview Control Ribbon */}
      <div className="bg-white rounded-2xl border border-indigo-200 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="px-2.5 py-1 rounded-full bg-indigo-600 text-white text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            <span>Live Preview Mode</span>
          </span>

          {/* Instant Role Switcher */}
          <select
            value={selectedRoleKey}
            onChange={(e) => onSelectRoleKey(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-black text-slate-900"
          >
            {ROLE_LAYOUT_KEYS.map((k) => (
              <option key={k} value={k}>
                Role: {ROLE_DASHBOARD_DEFINITIONS[k].label}
              </option>
            ))}
          </select>

          {/* Dataset Simulation Switcher */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1">
            {[
              { id: 'live', label: 'Live ERP Data', icon: Database },
              { id: 'mock_stress', label: 'High-Alert Mock', icon: Flame },
              { id: 'mock_healthy', label: 'Zero-Alert Mock', icon: ShieldCheck }
            ].map((sim) => {
              const Icon = sim.icon;
              const active = simulationMode === sim.id;
              return (
                <button
                  key={sim.id}
                  type="button"
                  onClick={() => onChangeSimulationMode(sim.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition ${
                    active ? 'bg-[#0F3460] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{sim.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Viewport Switcher */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1">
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
                  onClick={() => onSelectBreakpoint(bp.key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black inline-flex items-center gap-1 cursor-pointer ${
                    active ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{bp.label}</span>
                </button>
              );
            })}
          </div>
          {conditionallyHiddenCount > 0 && (
            <span className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
              {conditionallyHiddenCount} hidden by rule
            </span>
          )}
        </div>
      </div>

      {/* Active Branding Token Strip (Real-Time White-Label -> Role Dashboard Binding) */}
      {liveBrandingConfig && (
        <div
          data-testid="live-preview-branding-tokens"
          className="bg-white rounded-2xl border border-slate-200 px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2 text-[11px]"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-black uppercase tracking-wider text-[10px] text-slate-500">
              Live Branding Tokens Applied:
            </span>
            <span className="inline-flex items-center gap-1.5 font-black text-slate-900">
              <span className="w-3 h-3 rounded-full border border-slate-300" style={{ backgroundColor: primaryColor }} />
              <span>{appName}</span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-600">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: primaryColor }} />
              {primaryColor}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-600">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: secondaryColor }} />
              {secondaryColor}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-600">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: accentColor }} />
              {accentColor}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px]">
              Font: {fontFamily}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px]">
              Radius: {borderRadius}
            </span>
          </div>
          {liveTerminology && Object.keys(liveTerminology).length > 0 && (
            <span className="text-[10px] font-bold text-indigo-700">
              {Object.entries(liveTerminology).filter(([k, v]) => k !== v).length} custom terminology overrides active
            </span>
          )}
        </div>
      )}

      {/* Responsive Simulated Viewport Frame */}
      <div className="rounded-2xl border border-slate-200 bg-slate-100/80 p-4 overflow-x-auto">
        <div
          data-testid="studio-live-preview-shell"
          className="mx-auto border border-slate-300 bg-slate-50 shadow-md overflow-hidden transition-all duration-200"
          style={{
            width: breakpoint === 'desktop' ? '100%' : `${spec.viewportWidth}px`,
            maxWidth: '100%',
            borderRadius,
            fontFamily: cssFontFamily
          }}
        >
          {/* Simulated ERP App Bar — Painted Directly with Unsaved Live Branding & Theme Tokens */}
          <div
            data-testid="studio-live-preview-appbar"
            className="px-4 py-3 text-white flex items-center justify-between gap-2 text-xs"
            style={{ backgroundColor: primaryColor }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {logoLightUrl ? (
                <img
                  src={logoLightUrl}
                  alt={appName}
                  className="w-7 h-7 rounded-lg object-contain bg-white p-0.5 shrink-0"
                />
              ) : (
                <span
                  className="w-7 h-7 rounded-lg text-white font-black text-[10px] flex items-center justify-center shrink-0 border border-white/25"
                  style={{ backgroundColor: secondaryColor }}
                >
                  {monogram}
                </span>
              )}
              <div className="min-w-0">
                <div className="font-black truncate flex items-center gap-1.5">
                  <span>{appName}</span>
                  <span className="opacity-50">·</span>
                  <span>{applyLiveTerminology(roleDef.dashboardTitle, liveTerminology)}</span>
                </div>
                <div className="text-[10px] text-white/75 truncate">
                  {appTagline ? `${appTagline} · ` : ''}
                  {applyLiveTerminology(roleDef.label, liveTerminology)} · {spec.label} ({cols} cols) ·{' '}
                  {simulationMode === 'live'
                    ? 'Live ERP Dataset'
                    : simulationMode === 'mock_stress'
                      ? 'Simulated High-Alert Stress'
                      : 'Simulated Zero-Alert State'}
                </div>
              </div>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                hasUnpublishedChanges
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/15 text-white border border-white/25'
              }`}
            >
              {hasUnpublishedChanges ? 'Previewing Unpublished Draft' : 'Matches Published Live'}
            </span>
          </div>

          {/* Shell Split: Sidebar + Responsive Grid Canvas */}
          <div className={`grid ${breakpoint === 'mobile' ? 'grid-cols-1' : 'grid-cols-12'} min-h-[540px]`}>
            {/* Simulated Role Sidebar */}
            <div
              className={`${
                breakpoint === 'mobile'
                  ? 'border-b border-slate-200 p-3'
                  : breakpoint === 'tablet'
                    ? 'col-span-4 border-r border-slate-200 p-3'
                    : 'col-span-3 xl:col-span-2 border-r border-slate-200 p-3'
              } bg-white space-y-2`}
            >
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 px-1">
                <Sidebar className="w-3 h-3" />
                <span>Role Modules ({visibleModules.length})</span>
              </div>
              <div className={breakpoint === 'mobile' ? 'flex gap-1.5 overflow-x-auto pb-1' : 'space-y-1'}>
                {visibleModules.map((mod, idx) => {
                  const active = mod.id === activeModId;
                  return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => setActivePreviewModuleId(mod.id)}
                        style={{
                          ...(active ? { backgroundColor: primaryColor } : {}),
                          borderRadius
                        }}
                        className={`px-2.5 py-2 text-[11px] font-bold flex items-center justify-between gap-2 text-left cursor-pointer shrink-0 transition ${
                          breakpoint === 'mobile' ? '' : 'w-full'
                        } ${
                          active
                            ? 'text-white shadow-2xs'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/70'
                        }`}
                      >
                        <span className="truncate flex items-center gap-1.5">
                          <span
                            className={`font-mono text-[9px] px-1 rounded ${
                              active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <span className="truncate">{applyLiveTerminology(mod.label, liveTerminology)}</span>
                        </span>
                      </button>
                  );
                })}
              </div>
            </div>

            {/* Simulated Dashboard Content Grid */}
            <div
              className={`${
                breakpoint === 'mobile'
                  ? 'p-3'
                  : breakpoint === 'tablet'
                    ? 'col-span-8 p-4'
                    : 'col-span-9 xl:col-span-10 p-5'
              } space-y-4`}
            >
              {renderedNodes.length === 0 ? (
                <div className="p-10 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/50 text-center space-y-2">
                  <AlertTriangle className="w-7 h-7 text-amber-600 mx-auto" />
                  <div className="text-sm font-black text-amber-950">No Widgets Visible in This Scenario</div>
                  <p className="text-xs text-amber-800">
                    Either all cards are hidden or conditional visibility rules filtered them out for this viewport/dataset.
                  </p>
                </div>
              ) : (
                <div
                  className="grid gap-3"
                  style={{
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                    gridAutoRows: `${spec.rowHeight}px`
                  }}
                >
                  {renderedNodes.map((node) => {
                    const meta = cardDefById.get(node.id);
                    if (!meta) return null;
                    return (
                      <div
                        key={node.id}
                        style={{
                          gridColumn: `${node.x + 1} / span ${Math.min(cols - node.x, node.w)}`,
                          gridRow: `${node.y + 1} / span ${node.h}`
                        }}
                      >
                        <StudioWidgetRenderer
                          node={node}
                          meta={meta}
                          telemetry={telemetry}
                          interactive
                          liveBrandingConfig={liveBrandingConfig}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                <span className="inline-flex items-center gap-1 font-bold" style={{ color: accentColor }}>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>RBAC Scope Enforced · {renderedNodes.length} active widgets rendered</span>
                </span>
                <span className="truncate">
                  {footerText || (companyLegalName ? `${companyLegalName} · Active Tab: ${activeModId || '—'}` : `Active Tab: ${activeModId || '—'}`)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
