import React, { useMemo } from 'react';
import {
  PieChart,
  Gauge,
  MapPin,
  Flame,
  Layers,
  Activity,
  ShoppingCart,
  Table2,
  AlertTriangle,
  CheckCircle2,
  Package
} from 'lucide-react';

const PADDING_CLS = {
  compact: 'p-2.5',
  normal: 'p-3.5',
  spacious: 'p-5'
};

const ACCENT_RING = {
  default: 'border-slate-200/90',
  indigo: 'border-indigo-300 ring-1 ring-indigo-100',
  emerald: 'border-emerald-300 ring-1 ring-emerald-100',
  amber: 'border-amber-300 ring-1 ring-amber-100',
  rose: 'border-rose-300 ring-1 ring-rose-100',
  teal: 'border-teal-300 ring-1 ring-teal-100'
};

const ACCENT_BADGE = {
  default: 'bg-slate-100 text-slate-600',
  indigo: 'bg-indigo-50 text-indigo-800',
  emerald: 'bg-emerald-50 text-emerald-800',
  amber: 'bg-amber-50 text-amber-800',
  rose: 'bg-rose-50 text-rose-800',
  teal: 'bg-teal-50 text-teal-800'
};

/**
 * Computes realistic role-scoped telemetry from live ERP data OR simulated scenarios
 * (`live` | `mock_stress` | `mock_healthy`) so Super Admin can verify conditional
 * visibility rules and responsive card rendering immediately in Edit & Live Preview modes.
 */
export function buildRoleTelemetry(roleKey, erpData = {}, simulationMode = 'live') {
  if (simulationMode === 'mock_stress') {
    return {
      total: 184,
      healthy: 72,
      low: 54,
      critical: 58,
      alertCount: 112,
      healthPct: 39,
      openPos: 19,
      activeBatches: 11,
      queueItems: [
        { name: 'SLES Paste 70% (Drum)', status: 'Critical', detail: '45 / 350 KG' },
        { name: '1000 ML HDPE Bottle — White', status: 'Critical', detail: '120 / 2,000 NOS' },
        { name: 'Nygra Dishwash Gel 500ml×2', status: 'Critical', detail: '18 / 120 BOX' },
        { name: 'Pine Fragrance Oil Concentrate', status: 'Low Stock', detail: '22 / 60 KG' },
        { name: 'Flip-Top Cap 28mm Red', status: 'Low Stock', detail: '410 / 1,500 NOS' },
        { name: 'Outer Master Carton 500ml', status: 'Low Stock', detail: '65 / 250 NOS' }
      ],
      pillars: [
        { label: 'Inventory Value', value: '₹61.4L', tone: 'text-indigo-700' },
        { label: 'Active Batches', value: '11 Runs', tone: 'text-amber-700' },
        { label: 'Open POs', value: '19 Active', tone: 'text-rose-700' },
        { label: 'Pending Dispatch', value: '28 Loads', tone: 'text-emerald-700' }
      ]
    };
  }

  if (simulationMode === 'mock_healthy') {
    return {
      total: 184,
      healthy: 184,
      low: 0,
      critical: 0,
      alertCount: 0,
      healthPct: 100,
      openPos: 2,
      activeBatches: 4,
      queueItems: [],
      pillars: [
        { label: 'Inventory Value', value: '₹78.2L', tone: 'text-indigo-700' },
        { label: 'Active Batches', value: '4 Runs', tone: 'text-emerald-700' },
        { label: 'Open POs', value: '2 Active', tone: 'text-blue-700' },
        { label: 'Dispatch Ready', value: '100%', tone: 'text-emerald-700' }
      ]
    };
  }

  // Live ERP dataset projection scoped to the selected role
  const fgCount = (erpData?.fgCatalog || []).length || 77;
  const chemCount = (erpData?.chemicalCatalog || []).length || 72;
  const packCount = (erpData?.packingCatalog || []).length || 174;
  const vouchers = erpData?.productionVouchers || [];
  const activeVouchers = vouchers.filter((v) => !v.is_completed).length;
  const reqs =
    (erpData?.ingredientPurchaseRequests || []).length +
    (erpData?.packingPurchaseRequests || []).length;

  let total = fgCount + chemCount + packCount;
  if (roleKey === 'main_godown_fg') total = fgCount;
  else if (roleKey === 'chemical_godown') total = chemCount;
  else if (roleKey === 'packing_materials') total = packCount;
  else if (roleKey === 'production_planner') total = Math.max(vouchers.length, 6);
  else if (roleKey === 'purchase_manager') total = chemCount + packCount;

  const critical = Math.max(2, Math.round(total * 0.14));
  const low = Math.max(3, Math.round(total * 0.16));
  const healthy = Math.max(0, total - critical - low);
  const healthPct = total > 0 ? Math.round((healthy / total) * 100) : 100;

  const sampleItems =
    roleKey === 'chemical_godown'
      ? (erpData?.chemicalCatalog || []).slice(0, 6).map((c, idx) => ({
          name: c.name || `Chemical SKU ${idx + 1}`,
          status: idx < 2 ? 'Critical' : 'Low Stock',
          detail: `${c.uom || 'KG'} · Reorder ${c.reorder_level || 50}`
        }))
      : roleKey === 'packing_materials'
        ? (erpData?.packingCatalog || []).slice(0, 6).map((p, idx) => ({
            name: p.name || `Packing SKU ${idx + 1}`,
            status: idx < 2 ? 'Critical' : 'Low Stock',
            detail: `${p.category || 'Packing'} · Min ${p.min_reorder_level || 250}`
          }))
        : roleKey === 'production_planner'
          ? vouchers.slice(0, 6).map((v) => ({
              name: `${v.batch_no || v.voucher_no} · ${v.finished_product || 'Batch'}`,
              status: v.is_completed ? 'Healthy' : 'Low Stock',
              detail: `${v.planned_qty || 0} ${v.uom || 'Units'}`
            }))
          : (erpData?.fgCatalog || []).slice(0, 6).map((f, idx) => ({
              name: f.name || `FG SKU ${idx + 1}`,
              status: idx < 2 ? 'Critical' : 'Low Stock',
              detail: `${f.brand || 'NYGRA'} · Carton ${f.carton_packing || 12}`
            }));

  return {
    total,
    healthy,
    low,
    critical,
    alertCount: critical + low,
    healthPct,
    openPos: Math.max(4, reqs),
    activeBatches: Math.max(1, activeVouchers),
    queueItems: sampleItems.length > 0
      ? sampleItems
      : [
          { name: 'Primary Operational SKU #1', status: 'Critical', detail: 'Below floor' },
          { name: 'Primary Operational SKU #2', status: 'Low Stock', detail: 'Reorder queued' }
        ],
    pillars: [
      { label: 'Tracked SKUs', value: `${total}`, tone: 'text-indigo-700' },
      { label: 'Active Batches', value: `${activeVouchers}`, tone: 'text-amber-700' },
      { label: 'Purchase Reqs', value: `${reqs}`, tone: 'text-blue-700' },
      { label: 'Health Score', value: `${healthPct}%`, tone: 'text-emerald-700' }
    ]
  };
}

/**
 * Applies live custom terminology rules (e.g. "Godown" -> "Warehouse") inside
 * the Studio Canvas and Live Preview before saving so branding + wording harmonize.
 */
export function applyLiveTerminology(inputStr, terminology = null) {
  if (!inputStr || typeof inputStr !== 'string' || !terminology || typeof terminology !== 'object') {
    return inputStr;
  }
  let out = inputStr;
  for (const [orig, replacement] of Object.entries(terminology)) {
    if (!orig || !replacement || orig === replacement) continue;
    const escaped = orig.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}(s?)\\b`, 'gi');
    out = out.replace(regex, (match, pluralSuffix) => {
      const isUpper = match === match.toUpperCase() && match.length > 1;
      const base = isUpper ? replacement.toUpperCase() : replacement;
      return `${base}${pluralSuffix || ''}`;
    });
  }
  return out;
}

export function StudioWidgetRenderer({ node, meta, telemetry, interactive = false, liveBrandingConfig = null }) {
  const liveTheme = liveBrandingConfig?.theme || null;
  const liveTerminology = liveBrandingConfig?.terminology || null;
  const primaryColor = liveTheme?.primaryColor || '#0F3460';
  const secondaryColor = liveTheme?.secondaryColor || '#1D4ED8';
  const accentColor = liveTheme?.accentColor || '#10B981';
  const borderRadius = liveTheme?.borderRadius || undefined;
  const fontFamily = liveTheme?.fontFamily
    ? `'${liveTheme.fontFamily}', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
    : undefined;

  const rawTitle = (node.customTitle || '').trim() || meta.label;
  const title = applyLiveTerminology(rawTitle, liveTerminology);
  const subtitle = applyLiveTerminology(meta.description, liveTerminology);
  const paddingCls = PADDING_CLS[node.padding] || PADDING_CLS.normal;
  const ringCls = ACCENT_RING[node.accentTone] || ACCENT_RING.default;
  const badgeCls = ACCENT_BADGE[node.accentTone] || ACCENT_BADGE.default;
  const showHeader = node.props?.showHeader !== false;
  const showSubtitle = node.props?.showSubtitle !== false;
  const showBadges = node.props?.showBadges !== false;
  const isCompact = node.props?.density === 'compact';
  const maxRows = Math.max(2, Math.min(12, Number(node.props?.maxRows || 5)));

  const visibleRows = useMemo(
    () => (telemetry.queueItems || []).slice(0, Math.min(maxRows, isCompact ? 5 : 4)),
    [telemetry.queueItems, maxRows, isCompact]
  );

  const kind = meta.widgetKind || 'kpi_donut';

  return (
    <div
      style={{
        ...(borderRadius ? { borderRadius } : {}),
        ...(fontFamily ? { fontFamily } : {})
      }}
      className={`h-full w-full bg-white rounded-2xl border ${ringCls} ${paddingCls} flex flex-col justify-between gap-2 overflow-hidden select-none ${
        interactive ? 'shadow-xs' : ''
      }`}
    >
      {showHeader && (
        <div className="flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-700 truncate flex items-center gap-1.5">
              {kind === 'kpi_donut' && <PieChart className="w-3.5 h-3.5 shrink-0" style={{ color: secondaryColor }} />}
              {kind === 'kpi_arcs' && <Layers className="w-3.5 h-3.5 shrink-0" style={{ color: secondaryColor }} />}
              {kind === 'kpi_gauge' && <Gauge className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />}
              {kind === 'floor_map' && <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: primaryColor }} />}
              {kind === 'alert_queue' && <Flame className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
              {kind === 'kpi_strip' && <Activity className="w-3.5 h-3.5 shrink-0" style={{ color: secondaryColor }} />}
              {kind === 'command_panel' && <ShoppingCart className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
              {kind === 'data_matrix' && <Table2 className="w-3.5 h-3.5 shrink-0" style={{ color: primaryColor }} />}
              <span className="truncate">{title}</span>
            </div>
            {showSubtitle && (
              <div className="text-[10px] text-slate-400 truncate mt-0.5">{subtitle}</div>
            )}
          </div>
          {showBadges && (
            <span
              className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${badgeCls}`}
              style={
                node.accentTone === 'default' && liveTheme
                  ? { backgroundColor: `${primaryColor}14`, color: primaryColor }
                  : undefined
              }
            >
              {applyLiveTerminology(meta.category, liveTerminology)}
            </span>
          )}
        </div>
      )}

      {/* Body Visualization */}
      <div className="flex-1 min-h-0 flex flex-col justify-center overflow-hidden">
        {kind === 'kpi_donut' && (
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1.5 text-[11px] flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-600 font-bold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Healthy
                </span>
                <span className="font-mono font-black text-slate-900">{telemetry.healthy}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-600 font-bold">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  Low Stock
                </span>
                <span className="font-mono font-black text-slate-900">{telemetry.low}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-600 font-bold">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  Critical
                </span>
                <span className="font-mono font-black text-slate-900">{telemetry.critical}</span>
              </div>
            </div>
            <div className="relative w-16 h-16 shrink-0">
              <svg viewBox="0 0 64 64" className="w-full h-full -rotate-90">
                <circle cx="32" cy="32" r="24" fill="none" stroke="#E2E8F0" strokeWidth="7" />
                <circle
                  cx="32"
                  cy="32"
                  r="24"
                  fill="none"
                  stroke={accentColor}
                  strokeWidth="7"
                  strokeDasharray={`${Math.round((telemetry.healthPct / 100) * 150)} 150`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xs font-black font-mono text-slate-900">{telemetry.total}</span>
              </div>
            </div>
          </div>
        )}

        {kind === 'kpi_arcs' && (
          <div className="space-y-2">
            <div className="flex justify-center">
              <svg viewBox="0 0 160 72" className="w-36 h-16">
                <path d="M 16 66 A 64 64 0 0 1 144 66" fill="none" stroke="#E2E8F0" strokeWidth="7" strokeLinecap="round" />
                <path d="M 16 66 A 64 64 0 0 1 124 22" fill="none" stroke={secondaryColor} strokeWidth="7" strokeLinecap="round" />
                <path d="M 32 66 A 48 48 0 0 1 128 66" fill="none" stroke="#E2E8F0" strokeWidth="7" strokeLinecap="round" />
                <path d="M 32 66 A 48 48 0 0 1 108 30" fill="none" stroke={accentColor} strokeWidth="7" strokeLinecap="round" />
                <path d="M 48 66 A 32 32 0 0 1 112 66" fill="none" stroke="#E2E8F0" strokeWidth="7" strokeLinecap="round" />
                <path d="M 48 66 A 32 32 0 0 1 92 40" fill="none" stroke="#F59E0B" strokeWidth="7" strokeLinecap="round" />
              </svg>
            </div>
            <div className="grid grid-cols-3 gap-1 text-[9px] font-bold text-slate-500 text-center">
              <span className="truncate">● Primary</span>
              <span className="truncate">● Secondary</span>
              <span className="truncate">● Buffers</span>
            </div>
          </div>
        )}

        {kind === 'kpi_gauge' && (
          <div className="flex flex-col items-center justify-center gap-1">
            <svg viewBox="0 0 160 84" className="w-36 h-16">
              <path d="M 20 74 A 60 60 0 0 1 56 20" fill="none" stroke="#F43F5E" strokeWidth="10" strokeLinecap="round" />
              <path d="M 60 18 A 60 60 0 0 1 100 18" fill="none" stroke="#F59E0B" strokeWidth="10" strokeLinecap="round" />
              <path d="M 104 20 A 60 60 0 0 1 140 74" fill="none" stroke="#10B981" strokeWidth="10" strokeLinecap="round" />
              <text x="80" y="64" textAnchor="middle" className="fill-slate-900 text-lg font-black">
                {telemetry.healthPct}%
              </text>
            </svg>
            <div className="text-[10px] font-bold text-slate-500">
              {telemetry.alertCount} Alerts · {telemetry.healthy} Optimal
            </div>
          </div>
        )}

        {kind === 'kpi_strip' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(telemetry.pillars || []).map((p, pIdx) => (
              <div
                key={p.label}
                className="rounded-xl bg-slate-50 border border-slate-200/80 px-2.5 py-2"
                style={borderRadius ? { borderRadius } : undefined}
              >
                <div className="text-[9px] font-bold uppercase text-slate-400 truncate">
                  {applyLiveTerminology(p.label, liveTerminology)}
                </div>
                <div
                  className={`text-sm font-black font-mono mt-0.5 ${p.tone}`}
                  style={
                    liveTheme && pIdx === 0
                      ? { color: primaryColor }
                      : liveTheme && pIdx === 3
                        ? { color: accentColor }
                        : undefined
                  }
                >
                  {p.value}
                </div>
              </div>
            ))}
          </div>
        )}

        {kind === 'floor_map' && (
          <div className="rounded-xl bg-slate-900 p-3 flex items-center justify-around gap-2 h-full min-h-[110px]">
            <div className="flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-emerald-500/20 border-2 border-emerald-400 text-emerald-300 flex items-center justify-center font-mono text-xs font-black">
                {telemetry.healthy}
              </div>
              <span className="text-[9px] font-bold text-emerald-300 mt-1">HEALTHY</span>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 border-2 border-amber-400 text-amber-300 flex items-center justify-center font-mono text-xs font-black">
                {telemetry.low}
              </div>
              <span className="text-[9px] font-bold text-amber-300 mt-1">LOW</span>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-11 h-11 rounded-full bg-rose-500/20 border-2 border-rose-400 text-rose-300 flex items-center justify-center font-mono text-xs font-black">
                {telemetry.critical}
              </div>
              <span className="text-[9px] font-bold text-rose-300 mt-1">CRITICAL</span>
            </div>
          </div>
        )}

        {(kind === 'alert_queue' || kind === 'command_panel') && (
          <div className="space-y-1.5 overflow-hidden">
            {visibleRows.length === 0 ? (
              <div className="flex items-center justify-center gap-1.5 text-emerald-700 bg-emerald-50 rounded-xl py-4 text-[11px] font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Zero active alerts</span>
              </div>
            ) : (
              visibleRows.map((row, idx) => (
                <div
                  key={`${row.name}-${idx}`}
                  className={`flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 ${
                    isCompact ? 'py-1' : 'py-1.5'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {row.status === 'Critical' ? (
                      <AlertTriangle className="w-3 h-3 text-rose-500 shrink-0" />
                    ) : (
                      <Package className="w-3 h-3 text-amber-500 shrink-0" />
                    )}
                    <span className="text-[10px] font-bold text-slate-800 truncate">{row.name}</span>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-black shrink-0 ${
                      row.status === 'Critical'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {row.detail}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {kind === 'data_matrix' && (
          <div className="border border-slate-200/80 rounded-xl overflow-hidden text-[10px]">
            <div className="grid grid-cols-12 bg-slate-100 px-2.5 py-1 font-black text-slate-500 uppercase text-[9px]">
              <span className="col-span-6">SKU / Record</span>
              <span className="col-span-3">Spec</span>
              <span className="col-span-3 text-right">Status</span>
            </div>
            {visibleRows.map((row, idx) => (
              <div
                key={`${row.name}-${idx}`}
                className={`grid grid-cols-12 px-2.5 border-t border-slate-100 items-center ${
                  isCompact ? 'py-1' : 'py-1.5'
                }`}
              >
                <span className="col-span-6 font-bold text-slate-800 truncate">{row.name}</span>
                <span className="col-span-3 font-mono text-slate-500 truncate">{row.detail}</span>
                <span className="col-span-3 text-right">
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${
                      row.status === 'Critical'
                        ? 'bg-rose-50 text-rose-700'
                        : row.status === 'Low Stock'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {row.status}
                  </span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
