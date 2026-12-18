import React, { useMemo, useRef, useState } from 'react';
import { resolveOrderedDashboardCards } from '../utils/roleDashboardLayouts.js';
import {
  Package,
  Flame,
  Search,
  CheckCircle2,
  X,
  Gauge,
  PieChart,
  MapPin,
  Layers,
  Download,
  Eye,
  Sliders,
  Lock,
  ShieldCheck,
  Factory,
  Truck,
  RotateCcw,
  AlertTriangle,
  Activity,
  BarChart3,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  BookOpen
} from 'lucide-react';
import { MainGodownQuickActionMenu } from './MainGodownQuickActionMenu.jsx';
import { normalizeStatusKey } from './ChemicalGodownStockMap.jsx';
import { getStatusBadgeClasses } from './CriticalStockControlModal.jsx';
import { canExportCsv } from '../utils/granularPermissions.js';

const fmtNum = (v, dec = 2) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '0';
  const n = Number(v);
  if (Math.abs(n - Math.round(n)) < 0.001) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: dec });
};

const fmtCurrency = (v) => `₹${Math.round(Number(v || 0)).toLocaleString('en-IN')}`;

// Helper for crisp SVG circular / semi-circular arc paths (matches Chemical, Packing & Admin monitors)
function describeArc(cx, cy, radius, startAngleDeg, endAngleDeg) {
  const toRad = (deg) => ((deg - 90) * Math.PI) / 180;
  const start = {
    x: cx + radius * Math.cos(toRad(endAngleDeg)),
    y: cy + radius * Math.sin(toRad(endAngleDeg))
  };
  const end = {
    x: cx + radius * Math.cos(toRad(startAngleDeg)),
    y: cy + radius * Math.sin(toRad(startAngleDeg))
  };
  const largeArcFlag = endAngleDeg - startAngleDeg <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

const isProductionInwardTx = (tx) => {
  const pUpper = String(tx?.p || '').toUpperCase();
  const rUpper = String(tx?.r || '').toUpperCase();
  return (
    pUpper.includes('MAIN GODOWN') ||
    pUpper.includes('PRODUCTION') ||
    pUpper.includes('FACTORY') ||
    pUpper.includes('PLANT') ||
    rUpper.includes('PRODUCTION') ||
    rUpper.includes('BATCH') ||
    rUpper.includes('MFG')
  );
};

/**
 * Main Godown FG — Inventory Management and Monitoring System
 * Unified visual architecture matching Chemical, Packing & Admin Monitoring Dashboards:
 * 1. Streamlined Monitoring Command Header + 5-Option Quick Action Menu
 * 2. 3-Card Visual Telemetry Row (Donut Ring, Brand Concentric Arcs, 4-Band Health Gauge)
 * 3. 4-Card Operational FG Flow Telemetry Strip (Prod In, Dispatch Out, Return In, Net Closing & Damages)
 * 4. 7/5 Central Split: Interactive U-GODOWN-FG Warehouse Floor Map + Priority Shortage & Replenishment Queue
 * 5. Tabbed Live Monitoring Workspace (Live FG Inventory Matrix [Mobile Cards + Desktop Table],
 *    Live FG Movement Stream, Brand & Channel Dispatch Monitor)
 */
export function MainGodownFgMonitorDashboard({
  fgGodownData,
  currentUser,
  canEditFgLimits = false,
  thresholdPerms,
  onExportCsv,
  onProductionInward,
  onQuickDispatchOut,
  onInboundReturnIn,
  onChannelVanOptions,
  onLogFgDamage,
  onOpenLedgerModal,
  onOpenThresholdModal,
  onQuickRestockSku,
  onQuickDispatchSku,
  onNavigateSubTab,
  dashboardLayout = null
}) {
  const orderedCards = useMemo(
    () => resolveOrderedDashboardCards('main_godown_fg', dashboardLayout),
    [dashboardLayout]
  );
  const [selectedStatus, setSelectedStatus] = useState('All'); // 'All' | 'Healthy' | 'Low Stock' | 'Critical'
  const [selectedBrand, setSelectedBrand] = useState('All'); // 'All' | brandCode | '__OTHER__'
  const [queueFilter, setQueueFilter] = useState('all'); // 'all' | 'Critical' | 'Low Stock'
  const [searchQuery, setSearchQuery] = useState('');
  const [bottomTab, setBottomTab] = useState('matrix'); // 'matrix' | 'stream' | 'channels'
  const [streamTypeFilter, setStreamTypeFilter] = useState('all'); // 'all' | 'prod_in' | 'out' | 'return_in' | 'dmg'
  const matrixRef = useRef(null);

  const normalizedItems = useMemo(() => {
    return (fgGodownData?.items || []).map((it) => ({
      ...it,
      status: normalizeStatusKey(it.status)
    }));
  }, [fgGodownData?.items]);

  // Sorted brand summaries by SKU count descending
  const sortedBrands = useMemo(() => {
    return Object.values(fgGodownData?.byBrand || {})
      .filter((b) => b.skuCount > 0)
      .sort((a, b) => b.skuCount - a.skuCount || b.totClosing - a.totClosing);
  }, [fgGodownData?.byBrand]);

  // Top 2 brands + Other Brands (or top 3 brands if <= 3 total) for Concentric Arcs
  const brandArcGroups = useMemo(() => {
    const palette = [
      { color: '#2563EB', dotClass: 'bg-blue-600', r: 70 },
      { color: '#10B981', dotClass: 'bg-emerald-500', r: 55 },
      { color: '#F59E0B', dotClass: 'bg-amber-500', r: 40 }
    ];
    if (sortedBrands.length <= 3) {
      return sortedBrands.map((b, idx) => ({
        key: b.code,
        label: b.code,
        count: b.skuCount,
        closing: b.totClosing,
        ...palette[idx]
      }));
    }
    const top2 = sortedBrands.slice(0, 2);
    const others = sortedBrands.slice(2);
    const otherCodes = others.map((b) => b.code);
    return [
      {
        key: top2[0].code,
        label: top2[0].code,
        count: top2[0].skuCount,
        closing: top2[0].totClosing,
        ...palette[0]
      },
      {
        key: top2[1].code,
        label: top2[1].code,
        count: top2[1].skuCount,
        closing: top2[1].totClosing,
        ...palette[1]
      },
      {
        key: '__OTHER__',
        otherCodes,
        label: `Other Brands (${others.length})`,
        count: others.reduce((s, b) => s + b.skuCount, 0),
        closing: others.reduce((s, b) => s + b.totClosing, 0),
        ...palette[2]
      }
    ];
  }, [sortedBrands]);

  const otherBrandSet = useMemo(() => {
    const otherGroup = brandArcGroups.find((g) => g.key === '__OTHER__');
    return new Set(otherGroup?.otherCodes || []);
  }, [brandArcGroups]);

  // Brand-scoped items (drives Floor Map, Donut, Gauge, Shortage Queue & Matrix cohesively)
  const scopedItems = useMemo(() => {
    if (selectedBrand === 'All') return normalizedItems;
    if (selectedBrand === '__OTHER__') {
      return normalizedItems.filter((it) => otherBrandSet.has(it.c));
    }
    return normalizedItems.filter((it) => it.c === selectedBrand);
  }, [normalizedItems, selectedBrand, otherBrandSet]);

  // Core overview metrics for Donut Ring, Gauge & Floor Map
  const metrics = useMemo(() => {
    const total = scopedItems.length;
    let healthy = 0;
    let low = 0;
    let critical = 0;
    let totalClosing = 0;
    let totalBoxes = 0;
    let totalValue = 0;
    let totalDmg = 0;

    scopedItems.forEach((it) => {
      if (it.status === 'Critical') critical += 1;
      else if (it.status === 'Low Stock') low += 1;
      else healthy += 1;
      totalClosing += Math.max(0, Number(it.stock || 0));
      totalBoxes += Math.max(0, Number(it.boxes || 0));
      totalValue += Math.max(0, Number(it.stockValue || 0));
      totalDmg += Math.max(0, Number(it.dmg || 0));
    });

    const healthyPct = total ? Math.round((healthy / total) * 100) : 0;
    const lowPct = total ? Math.round((low / total) * 100) : 0;
    const criticalPct = total ? Math.round((critical / total) * 100) : 0;

    return {
      total,
      allCatalogTotal: normalizedItems.length,
      healthy,
      low,
      critical,
      alertTotal: critical + low,
      healthyPct,
      lowPct,
      criticalPct,
      totalClosing,
      totalBoxes,
      totalValue,
      totalDmg
    };
  }, [scopedItems, normalizedItems.length]);

  // Priority Shortage & Production Replenishment Queue (Critical first, then lowest fill ratio)
  const shortageQueue = useMemo(() => {
    return scopedItems
      .filter((it) => {
        if (it.status !== 'Critical' && it.status !== 'Low Stock') return false;
        if (queueFilter !== 'all' && it.status !== queueFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'Critical' ? -1 : 1;
        const aRatio = a.lvl > 0 ? a.stock / a.lvl : 1;
        const bRatio = b.lvl > 0 ? b.stock / b.lvl : 1;
        if (aRatio !== bRatio) return aRatio - bRatio;
        return Number(b.out || 0) - Number(a.out || 0);
      });
  }, [scopedItems, queueFilter]);

  // Live FG Inventory Matrix filtered by brand, status, and search
  const filteredMatrixItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedItems
      .filter((it) => {
        if (selectedStatus !== 'All' && it.status !== selectedStatus) return false;
        if (q && !`${it.n} ${it.c} ${it.u}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        const rank = (s) => (s === 'Critical' ? 0 : s === 'Low Stock' ? 1 : 2);
        const diff = rank(a.status) - rank(b.status);
        if (diff !== 0) return diff;
        return Number(b.stock || 0) - Number(a.stock || 0);
      });
  }, [scopedItems, selectedStatus, searchQuery]);

  // Live FG Movement Stream (merges inward, outward, return & damage logs chronologically)
  const movementStream = useMemo(() => {
    const txEvents = (fgGodownData?.tx || []).map((t, idx) => {
      const inQty = Number(t.n || 0);
      const outQty = Number(t.o || 0);
      let kind = 'out';
      let label = 'Dispatch Out';
      if (inQty > 0) {
        if (isProductionInwardTx(t)) {
          kind = 'prod_in';
          label = 'Prod Inward';
        } else {
          kind = 'return_in';
          label = 'Return In';
        }
      }
      return {
        id: t.id || `tx-${idx}`,
        date: String(t.d || ''),
        sku: t.i || 'Finished Good',
        party: t.p || 'MAIN GODOWN',
        ref: t.r || '—',
        qty: inQty > 0 ? inQty : outQty,
        kind,
        label,
        sortKey: `${t.d || '0000-00-00'}-${String(idx).padStart(5, '0')}`
      };
    });

    const dmgEvents = (fgGodownData?.damages || []).map((dm, idx) => ({
      id: dm.id || `dmg-${idx}`,
      date: String(dm.d || ''),
      sku: dm.i || 'Finished Good',
      party: dm.p || 'Main Wayanad Central Godown',
      ref: dm.r || dm.c || 'FG Damage',
      qty: Number(dm.q || 0),
      kind: 'dmg',
      label: 'FG Damage',
      sortKey: `${dm.d || '0000-00-00'}-9${String(idx).padStart(4, '0')}`
    }));

    return [...txEvents, ...dmgEvents]
      .filter((ev) => (streamTypeFilter === 'all' ? true : ev.kind === streamTypeFilter))
      .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
      .slice(0, 60);
  }, [fgGodownData?.tx, fgGodownData?.damages, streamTypeFilter]);

  const scrollToMatrixIfMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && matrixRef.current) {
      matrixRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleShowCompleteCatalog = () => {
    setSelectedStatus('All');
    setSelectedBrand('All');
    setSearchQuery('');
    setBottomTab('matrix');
    scrollToMatrixIfMobile();
  };

  const handleSelectStatus = (statusKey) => {
    setSelectedStatus(statusKey);
    setBottomTab('matrix');
    scrollToMatrixIfMobile();
  };

  const handleSelectBrand = (brandKey) => {
    setSelectedBrand((prev) => (prev === brandKey ? 'All' : brandKey));
    setBottomTab('matrix');
  };

  // SVG Donut Ring Math (Card A)
  const donutRadius = 42;
  const donutCirc = 2 * Math.PI * donutRadius;
  const safeTotal = Math.max(metrics.total, 1);
  const segHealthyLen = (metrics.healthy / safeTotal) * donutCirc;
  const segLowLen = (metrics.low / safeTotal) * donutCirc;
  const segCritLen = (metrics.critical / safeTotal) * donutCirc;

  // SVG Speedometer Gauge Needle (Card C)
  const gaugeNeedleDeg = -90 + (metrics.healthyPct / 100) * 180;

  // Interactive Warehouse Floor Map Glowing Status Circles
  const mapCircles = useMemo(() => {
    const scaleR = (count, minR, maxR) => {
      if (!metrics.total) return minR;
      return Math.round(minR + Math.sqrt(count / metrics.total) * (maxR - minR));
    };
    return [
      {
        key: 'Healthy',
        label: 'Healthy',
        count: metrics.healthy,
        pct: metrics.healthyPct,
        cx: 126,
        cy: 112,
        r: scaleR(metrics.healthy, 34, 54),
        fill: '#10B981',
        halo: '#34D399',
        stroke: '#059669',
        satellites: [
          { cx: 56, cy: 62, r: 10 },
          { cx: 68, cy: 162, r: 7 },
          { cx: 184, cy: 56, r: 9 },
          { cx: 174, cy: 170, r: 6 }
        ]
      },
      {
        key: 'Low Stock',
        label: 'Low Stock',
        count: metrics.low,
        pct: metrics.lowPct,
        cx: 266,
        cy: 78,
        r: scaleR(metrics.low, 27, 42),
        fill: '#F59E0B',
        halo: '#FBBF24',
        stroke: '#D97706',
        satellites: [
          { cx: 224, cy: 40, r: 6 },
          { cx: 318, cy: 44, r: 8 }
        ]
      },
      {
        key: 'Critical',
        label: 'Critical',
        count: metrics.critical,
        pct: metrics.criticalPct,
        cx: 374,
        cy: 126,
        r: scaleR(metrics.critical, 34, 52),
        fill: '#F43F5E',
        halo: '#FB7185',
        stroke: '#E11D48',
        satellites: [
          { cx: 304, cy: 166, r: 8 },
          { cx: 442, cy: 70, r: 10 },
          { cx: 452, cy: 158, r: 7 }
        ]
      }
    ];
  }, [metrics]);

  const statusBars = [
    {
      key: 'Healthy',
      label: 'Healthy',
      count: metrics.healthy,
      pct: metrics.healthyPct,
      badgeBg: 'bg-emerald-500 text-white',
      barBg: 'bg-emerald-500',
      trackBg: 'bg-emerald-50',
      activeRow: 'bg-emerald-50/90 border-emerald-400 ring-1 ring-emerald-300',
      idleRow: 'bg-slate-50/70 border-slate-200/80 hover:bg-emerald-50/50 hover:border-emerald-200',
      textColor: 'text-emerald-800'
    },
    {
      key: 'Low Stock',
      label: 'Low Stock',
      count: metrics.low,
      pct: metrics.lowPct,
      badgeBg: 'bg-amber-400 text-slate-950',
      barBg: 'bg-amber-400',
      trackBg: 'bg-amber-50',
      activeRow: 'bg-amber-50/90 border-amber-400 ring-1 ring-amber-300',
      idleRow: 'bg-slate-50/70 border-slate-200/80 hover:bg-amber-50/50 hover:border-amber-200',
      textColor: 'text-amber-900'
    },
    {
      key: 'Critical',
      label: 'Critical',
      count: metrics.critical,
      pct: metrics.criticalPct,
      badgeBg: 'bg-rose-500 text-white',
      barBg: 'bg-rose-500',
      trackBg: 'bg-rose-50',
      activeRow: 'bg-rose-50/90 border-rose-400 ring-1 ring-rose-300',
      idleRow: 'bg-slate-50/70 border-slate-200/80 hover:bg-rose-50/50 hover:border-rose-200',
      textColor: 'text-rose-800'
    }
  ];

  const activeBrandScopeLabel =
    selectedBrand === 'All'
      ? 'U-GODOWN-FG · All Brands'
      : selectedBrand === '__OTHER__'
        ? 'U-GODOWN-FG · Other Brands'
        : `U-GODOWN-FG · ${selectedBrand}`;

  const topOutboundChannels = useMemo(
    () => (fgGodownData?.outboundChannels || []).slice(0, 12),
    [fgGodownData?.outboundChannels]
  );
  const maxChannelOut = useMemo(
    () => Math.max(1, ...topOutboundChannels.map((c) => Number(c.totalOut || 0))),
    [topOutboundChannels]
  );

  return (
    <div className="space-y-4 sm:space-y-5 w-full">
      {/* =====================================================================
          1. STREAMLINED MONITORING COMMAND HEADER + 5-OPTION QUICK ACTION MENU
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-xl font-black tracking-tight text-slate-900 leading-tight">
                  Main Godown FG — Inventory Management and Monitoring System
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                    metrics.healthyPct >= 60
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                      metrics.healthyPct >= 60 ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  <span>FG Health {metrics.healthyPct}%</span>
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate">
                U-GODOWN-FG · Wayanad Central Warehouse · In-Charge: Vinod Kumar · {metrics.allCatalogTotal} FG SKUs across {sortedBrands.length} Brands
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="text-[11px] font-mono font-bold text-slate-700 bg-slate-100 border border-slate-200/80 px-3 py-1.5 rounded-full">
              {fmtNum(fgGodownData.totClosing, 0)} Units · {fmtNum(fgGodownData.totBoxes, 1)} Cartons
            </span>
            <span className="hidden sm:inline-flex text-[11px] font-mono font-bold text-indigo-800 bg-indigo-50 border border-indigo-200/80 px-3 py-1.5 rounded-full">
              {fmtCurrency(fgGodownData.totValue)}
            </span>
            {canExportCsv(currentUser) && (
              <button
                type="button"
                onClick={onExportCsv}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-slate-300 text-slate-700 hover:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* Embedded 5-Option Quick Action Menu */}
        <MainGodownQuickActionMenu
          onProductionInward={onProductionInward}
          onQuickDispatchOut={onQuickDispatchOut}
          onInboundReturnIn={onInboundReturnIn}
          onChannelVanOptions={onChannelVanOptions}
          onLogFgDamage={onLogFgDamage}
        />
      </div>

      {/* =====================================================================
          2. DYNAMIC PER-ROLE ORDERED DASHBOARD CARDS (12-COLUMN GRID)
         ===================================================================== */}
      {(() => {
        const cardMap = {
          fg_status_donut: (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <PieChart className="w-3.5 h-3.5 text-[#0F3460]" />
              <span>Quick FG Status Overview</span>
            </span>
            <span className="text-[10px] font-semibold text-slate-400">Tap to filter</span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="space-y-2 flex-1 min-w-0">
              {[
                { key: 'Healthy', label: 'Healthy', count: metrics.healthy, dot: 'bg-emerald-500 text-white', active: 'bg-emerald-50 border-emerald-300' },
                { key: 'Low Stock', label: 'Low Stock', count: metrics.low, dot: 'bg-amber-400 text-slate-950', active: 'bg-amber-50 border-amber-300' },
                { key: 'Critical', label: 'Critical', count: metrics.critical, dot: 'bg-rose-500 text-white', active: 'bg-rose-50 border-rose-300' }
              ].map((row) => {
                const isActive = selectedStatus === row.key;
                return (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => handleSelectStatus(isActive ? 'All' : row.key)}
                    className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl border transition cursor-pointer ${
                      isActive ? `${row.active} font-bold` : 'border-transparent hover:bg-slate-50'
                    }`}
                  >
                    <span className={`w-6 h-6 rounded-full text-[10px] font-mono font-black flex items-center justify-center shrink-0 ${row.dot}`}>
                      {row.count}
                    </span>
                    <span className="text-xs font-bold text-slate-700 truncate">{row.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleShowCompleteCatalog}
              title="Tap ring to view complete FG catalog"
              className="relative w-[108px] h-[108px] shrink-0 cursor-pointer group"
            >
              <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
                <circle cx="55" cy="55" r={donutRadius} fill="none" stroke="#F1F5F9" strokeWidth="11" />
                {metrics.healthy > 0 && (
                  <circle
                    cx="55"
                    cy="55"
                    r={donutRadius}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="11"
                    strokeDasharray={`${segHealthyLen} ${donutCirc}`}
                    strokeDashoffset={0}
                  />
                )}
                {metrics.low > 0 && (
                  <circle
                    cx="55"
                    cy="55"
                    r={donutRadius}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="11"
                    strokeDasharray={`${segLowLen} ${donutCirc}`}
                    strokeDashoffset={-segHealthyLen}
                  />
                )}
                {metrics.critical > 0 && (
                  <circle
                    cx="55"
                    cy="55"
                    r={donutRadius}
                    fill="none"
                    stroke="#F43F5E"
                    strokeWidth="11"
                    strokeDasharray={`${segCritLen} ${donutCirc}`}
                    strokeDashoffset={-(segHealthyLen + segLowLen)}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[10px] font-bold text-slate-400 leading-none">FG SKUs</span>
                <span className="text-xl font-black font-mono text-slate-900 leading-tight group-hover:text-[#0F3460]">
                  {metrics.total}
                </span>
              </div>
            </button>
          </div>
        </div>
          ),
          fg_brand_mix: (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
              Brand Portfolio Mix
            </span>
            <span className="text-[10px] font-semibold text-slate-400">
              {selectedBrand === 'All' ? `${sortedBrands.length} Brands` : 'Filtered'}
            </span>
          </div>

          <div className="flex flex-col items-center">
            <svg viewBox="0 0 180 102" className="w-full max-w-[196px] h-[96px]">
              {brandArcGroups.map((ring) => {
                const ratio = metrics.allCatalogTotal > 0 ? ring.count / metrics.allCatalogTotal : 0;
                const sweepEnd = -90 + Math.max(14, Math.min(180, ratio * 180));
                const isSelected = selectedBrand === ring.key;
                return (
                  <g
                    key={ring.key}
                    onClick={() => handleSelectBrand(ring.key)}
                    className="cursor-pointer"
                    opacity={selectedBrand === 'All' || isSelected ? 1 : 0.35}
                  >
                    <path
                      d={describeArc(90, 90, ring.r, -90, 90)}
                      fill="none"
                      stroke="#F1F5F9"
                      strokeWidth="9"
                      strokeLinecap="round"
                    />
                    {ring.count > 0 && (
                      <path
                        d={describeArc(90, 90, ring.r, -90, sweepEnd)}
                        fill="none"
                        stroke={ring.color}
                        strokeWidth={isSelected ? '10.5' : '9'}
                        strokeLinecap="round"
                      />
                    )}
                  </g>
                );
              })}
              <text
                x="90"
                y="88"
                textAnchor="middle"
                fill="#0F172A"
                fontSize="20"
                fontWeight="900"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {metrics.allCatalogTotal}
              </text>
            </svg>

            <div className="w-full space-y-1 pt-1.5 border-t border-slate-100">
              {brandArcGroups.map((ring) => {
                const active = selectedBrand === ring.key;
                return (
                  <button
                    key={ring.key}
                    type="button"
                    onClick={() => handleSelectBrand(ring.key)}
                    className={`w-full flex items-center justify-between text-[11px] px-1.5 py-0.5 rounded-lg transition cursor-pointer ${
                      active ? 'bg-blue-50/90 text-[#0F3460]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-slate-600 font-semibold truncate">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${ring.dotClass}`} />
                      <span className="truncate">{ring.label}</span>
                    </span>
                    <span className="font-mono font-extrabold text-slate-900 shrink-0 ml-2">
                      {ring.count} SKUs
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
          ),
          fg_health_gauge: (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-[#0F3460]" />
              <span>FG Stock Health Gauge</span>
            </span>
            <span className="text-[10px] font-bold text-emerald-700">{metrics.healthy} Optimal</span>
          </div>

          <div className="flex flex-col items-center">
            <svg viewBox="0 0 180 108" className="w-full max-w-[196px] h-[104px]">
              <path d={describeArc(90, 92, 66, -90, -47)} fill="none" stroke="#EF4444" strokeWidth="14" />
              <path d={describeArc(90, 92, 66, -43, -2)} fill="none" stroke="#F97316" strokeWidth="14" />
              <path d={describeArc(90, 92, 66, 2, 43)} fill="none" stroke="#F59E0B" strokeWidth="14" />
              <path d={describeArc(90, 92, 66, 47, 90)} fill="none" stroke="#10B981" strokeWidth="14" />

              <text x="16" y="102" fontSize="8" fontWeight="700" fill="#94A3B8">0%</text>
              <text x="84" y="18" fontSize="8" fontWeight="700" fill="#94A3B8">50%</text>
              <text x="150" y="102" fontSize="8" fontWeight="700" fill="#94A3B8">100%</text>

              <g transform={`rotate(${gaugeNeedleDeg} 90 92)`}>
                <polygon points="87,92 93,92 90,34" fill="#0F3460" />
                <circle cx="90" cy="92" r="6" fill="#0F3460" />
                <circle cx="90" cy="92" r="2.5" fill="#FFFFFF" />
              </g>
            </svg>

            <div className="text-center -mt-1">
              <div className="text-xl font-black font-mono text-slate-900">{metrics.healthyPct}%</div>
              <div className="text-[11px] font-semibold text-slate-500">
                {metrics.alertTotal} Alerts · {metrics.critical} Crit / {metrics.low} Low · {fmtNum(metrics.totalDmg, 0)} Dmg
              </div>
            </div>
          </div>
        </div>
          ),
          fg_kpi_strip: (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
              Production Inward
            </span>
            <span className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <Factory className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2">
            <div className="text-lg sm:text-2xl font-black font-mono text-emerald-700 leading-tight">
              +{fmtNum(fgGodownData.totProdIn, 0)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
              Received from Wayanad Factory
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-700">
              Dispatched Out
            </span>
            <span className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
              <Truck className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2">
            <div className="text-lg sm:text-2xl font-black font-mono text-amber-700 leading-tight">
              −{fmtNum(fgGodownData.totOut, 0)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
              Across {(fgGodownData.outboundChannels || []).length} Vans, Branches &amp; Channels
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-sky-700">
              Inbound Returns
            </span>
            <span className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
              <RotateCcw className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2">
            <div className="text-lg sm:text-2xl font-black font-mono text-sky-700 leading-tight">
              +{fmtNum(fgGodownData.totReturnIn, 0)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
              Returned from Branches &amp; Vans
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
              Net Closing &amp; Damage
            </span>
            <span className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
              <Package className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2">
            <div className="text-lg sm:text-2xl font-black font-mono text-slate-900 leading-tight">
              {fmtNum(fgGodownData.totClosing, 0)} <span className="text-xs font-bold text-slate-500">u</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
              <span className="font-semibold text-indigo-700">{fmtNum(fgGodownData.totBoxes, 1)} bx</span>
              <span className="text-slate-300">·</span>
              <span className="font-semibold text-rose-600">{fmtNum(fgGodownData.totDmg, 0)} Dmg</span>
            </div>
          </div>
        </div>
      </div>
          ),
          fg_floor_map: (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 sm:px-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-slate-800 truncate">
                  Interactive Main Godown FG Floor Map
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  Tap floor for complete FG catalog · Tap a circle or status bar to filter
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleShowCompleteCatalog}
              className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border shrink-0 transition cursor-pointer ${
                selectedStatus === 'All' && selectedBrand === 'All'
                  ? 'bg-[#0F3460] text-white border-[#0F3460]'
                  : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-[#0F3460] hover:text-white'
              }`}
            >
              {selectedStatus === 'All' && selectedBrand === 'All'
                ? `Catalog (${metrics.allCatalogTotal})`
                : 'Reset Filters'}
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-4 flex-1 flex flex-col justify-between">
            {/* Blueprint SVG Floor Map Canvas */}
            <div
              role="button"
              tabIndex={0}
              onClick={handleShowCompleteCatalog}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleShowCompleteCatalog();
                }
              }}
              aria-label="Tap Main Godown FG floor map to show complete catalog"
              className={`relative rounded-2xl border-2 overflow-hidden transition-all cursor-pointer select-none ${
                selectedStatus === 'All'
                  ? 'border-[#0F3460]/80 ring-2 ring-[#0F3460]/10 bg-gradient-to-br from-slate-50 via-white to-blue-50/40'
                  : 'border-slate-200 hover:border-[#0F3460]/60 bg-gradient-to-br from-slate-50/80 via-white to-slate-50'
              }`}
            >
              <div className="px-3.5 pt-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-200 bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700 px-2.5 py-0.5 rounded-full truncate">
                  <Layers className="w-3 h-3 text-[#0F3460] dark:text-blue-300 shrink-0" />
                  <span className="truncate">{activeBrandScopeLabel}</span>
                </span>
                <span className="text-[10px] font-bold text-[#0F3460] dark:text-blue-200 bg-blue-50/90 dark:bg-blue-500/20 border border-blue-200/70 dark:border-blue-400/40 px-2.5 py-0.5 rounded-full shrink-0">
                  Tap Floor → All {metrics.total} SKUs
                </span>
              </div>

              <div className="w-full px-2 pb-2">
                <svg
                  viewBox="0 0 500 210"
                  className="w-full h-[185px] sm:h-[210px] block"
                  role="img"
                  aria-label="Color-coded Main Godown FG warehouse stock status circles"
                >
                  <defs>
                    <pattern id="fgFloorGrid" width="25" height="25" patternUnits="userSpaceOnUse">
                      <path d="M 25 0 L 0 0 0 25" fill="none" stroke="#E2E8F0" strokeWidth="0.75" strokeDasharray="2 2" />
                    </pattern>
                  </defs>
                  <rect x="8" y="6" width="484" height="196" rx="14" fill="url(#fgFloorGrid)" stroke="#E2E8F0" strokeWidth="1" />
                  <line x1="126" y1="112" x2="266" y2="78" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="4 4" />
                  <line x1="266" y1="78" x2="374" y2="126" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="4 4" />
                  <line x1="126" y1="112" x2="374" y2="126" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="3 5" />

                  {mapCircles.map((node) => {
                    const isSelected = selectedStatus === node.key;
                    const isDimmed = selectedStatus !== 'All' && !isSelected;
                    return (
                      <g
                        key={node.key}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectStatus(isSelected ? 'All' : node.key);
                        }}
                        style={{ cursor: 'pointer', opacity: isDimmed ? 0.28 : 1, transition: 'opacity 200ms ease' }}
                      >
                        {node.satellites.map((sat, idx) => (
                          <g key={idx}>
                            <circle cx={sat.cx} cy={sat.cy} r={sat.r + 3} fill={node.halo} fillOpacity="0.16" />
                            <circle cx={sat.cx} cy={sat.cy} r={sat.r} fill={node.fill} fillOpacity="0.75" />
                          </g>
                        ))}
                        <circle
                          cx={node.cx}
                          cy={node.cy}
                          r={node.r + (isSelected ? 13 : 9)}
                          fill={node.halo}
                          fillOpacity={isSelected ? '0.28' : '0.16'}
                        />
                        <circle
                          cx={node.cx}
                          cy={node.cy}
                          r={node.r + (isSelected ? 6 : 4)}
                          fill="none"
                          stroke={node.fill}
                          strokeWidth={isSelected ? '2.5' : '1.25'}
                          strokeOpacity={isSelected ? '0.9' : '0.45'}
                          strokeDasharray={isSelected ? 'none' : '4 3'}
                        />
                        <circle
                          cx={node.cx}
                          cy={node.cy}
                          r={node.r}
                          fill={node.fill}
                          fillOpacity="0.93"
                          stroke={isSelected ? '#0F172A' : node.stroke}
                          strokeWidth={isSelected ? '3' : '1.5'}
                        />
                        <text
                          x={node.cx}
                          y={node.cy - 2}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="20"
                          fontWeight="900"
                          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        >
                          {node.count}
                        </text>
                        <text
                          x={node.cx}
                          y={node.cy + 14}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="9.5"
                          fontWeight="800"
                          letterSpacing="0.04em"
                        >
                          {node.label.toUpperCase()}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Interactive Horizontal Status Percentage Bars */}
            <div className="space-y-2">
              {statusBars.map((bar) => {
                const isSelected = selectedStatus === bar.key;
                const visualWidth = bar.count > 0 ? Math.max(bar.pct, 6) : 0;
                return (
                  <button
                    key={bar.key}
                    type="button"
                    onClick={() => handleSelectStatus(isSelected ? 'All' : bar.key)}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer flex items-center gap-3 ${
                      isSelected ? bar.activeRow : bar.idleRow
                    }`}
                  >
                    <span className={`w-8 h-8 rounded-full font-mono text-xs font-black flex items-center justify-center shrink-0 shadow-2xs ${bar.badgeBg}`}>
                      {bar.count}
                    </span>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className={`font-extrabold ${bar.textColor}`}>{bar.label}</span>
                        <span className="font-mono font-bold text-[11px] text-slate-600">
                          {bar.count} SKUs · {bar.pct}%
                        </span>
                      </div>
                      <div className={`h-2.5 w-full rounded-full overflow-hidden ${bar.trackBg} border border-black/5`}>
                        <div style={{ width: `${visualWidth}%` }} className={`h-full rounded-full transition-all duration-300 ${bar.barBg}`} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
          ),
          fg_shortage_queue: (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 sm:px-5 border-b border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                  <Flame className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-slate-800 truncate">
                    FG Shortage &amp; Replenishment Queue
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    Priority finished goods alerts · 1-tap factory restock
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 font-mono text-[11px] font-black shrink-0">
                {metrics.alertTotal}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
              {[
                { id: 'all', label: `All (${metrics.alertTotal})` },
                { id: 'Critical', label: `Critical (${metrics.critical})` },
                { id: 'Low Stock', label: `Low (${metrics.low})` }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setQueueFilter(opt.id)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    queueFilter === opt.id
                      ? 'bg-[#0F3460] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[410px] overflow-y-auto px-4 sm:px-5 flex-1">
            {shortageQueue.length === 0 ? (
              <div className="py-12 text-center space-y-1.5">
                <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
                <div className="text-xs font-bold text-slate-700">No Active FG Shortages</div>
                <div className="text-[11px] text-slate-400">
                  All finished goods in this scope are above healthy stock levels.
                </div>
              </div>
            ) : (
              shortageQueue.map((it) => {
                const isCrit = it.status === 'Critical';
                const pct =
                  it.lvl > 0
                    ? Math.min(100, Math.max(it.stock > 0 ? 6 : 0, Math.round((it.stock / it.lvl) * 100)))
                    : 0;
                return (
                  <div
                    key={it.n}
                    className="py-3 hover:bg-slate-50/70 transition-colors space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenLedgerModal?.(it.n)}
                        className="text-left min-w-0 flex-1 cursor-pointer group"
                        title="Click to inspect Running Balance Ledger"
                      >
                        <div className="text-xs font-extrabold text-slate-900 group-hover:text-[#1D4ED8] truncate">
                          {it.n}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-400">
                          {it.c} · {it.boxes} Cartons ({it.packSize}/bx)
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                            isCrit
                              ? 'bg-rose-100 text-rose-800 border-rose-200'
                              : 'bg-amber-100 text-amber-900 border-amber-200'
                          }`}
                        >
                          {isCrit ? 'Critical' : 'Low'}
                        </span>
                        {onQuickRestockSku && (
                          <button
                            type="button"
                            onClick={() => onQuickRestockSku(it.n)}
                            title={`Log Production Inward for ${it.n}`}
                            className="px-2 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer transition"
                          >
                            <Plus className="w-3 h-3" />
                            <span>In</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden border border-slate-200/70">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full rounded-full ${isCrit ? 'bg-rose-500' : 'bg-amber-400'}`}
                        />
                      </div>
                      <span className="font-mono text-[11px] font-bold text-slate-700 whitespace-nowrap shrink-0">
                        {fmtNum(it.stock, 0)} / {fmtNum(it.lvl, 0)} {it.u}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
          ),
          fg_matrix_stream: (
      <div
        ref={matrixRef}
        id="fg-live-monitoring-workspace"
        className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden"
      >
        {/* Tab Switcher + Context Bar */}
        <div className="px-4 py-3 sm:px-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/60">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: 'matrix', label: 'Live FG Inventory Matrix', icon: Layers, badge: filteredMatrixItems.length },
              { id: 'stream', label: 'Live Movement Stream', icon: Activity, badge: movementStream.length },
              { id: 'channels', label: 'Brands & Dispatch Channels', icon: BarChart3, badge: sortedBrands.length }
            ].map((tab) => {
              const Icon = tab.icon;
              const active = bottomTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBottomTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-[#0F3460] text-white shadow-2xs'
                      : 'bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.badge}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px] shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold border ${
                canEditFgLimits
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {canEditFgLimits ? (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>
                {canEditFgLimits
                  ? `Limit Control Active (${thresholdPerms?.scopeLabel || 'FG'})`
                  : `View Only (${thresholdPerms?.scopeLabel || 'Standard'})`}
              </span>
            </span>
          </div>
        </div>

        {/* ==================== TAB 1: LIVE FG INVENTORY MATRIX ==================== */}
        {bottomTab === 'matrix' && (
          <div>
            {/* Filter Controls */}
            <div className="px-4 py-3 sm:px-5 border-b border-slate-100 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedBrand('All')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                      selectedBrand === 'All'
                        ? 'bg-[#0F3460] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    All Brands ({metrics.allCatalogTotal})
                  </button>
                  {sortedBrands.map((b) => (
                    <button
                      key={b.code}
                      type="button"
                      onClick={() => setSelectedBrand(b.code)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 ${
                        selectedBrand === b.code
                          ? 'bg-[#0F3460] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <span>{b.code}</span>
                      <span
                        className={`text-[10px] px-1.5 rounded-full ${
                          selectedBrand === b.code ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {b.skuCount}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:flex-initial">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search FG SKU or brand..."
                      className="w-full sm:w-64 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#0F3460] focus:outline-none pl-8 pr-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                  {(selectedStatus !== 'All' || selectedBrand !== 'All' || searchQuery) && (
                    <button
                      type="button"
                      onClick={handleShowCompleteCatalog}
                      className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold shrink-0 cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {/* Active Status Filter Strip */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'All', label: 'All Status', count: metrics.total, active: 'bg-[#0F3460] text-white border-[#0F3460]', idle: 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100' },
                  { key: 'Critical', label: 'Critical', count: metrics.critical, active: 'bg-rose-600 text-white border-rose-600', idle: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100' },
                  { key: 'Low Stock', label: 'Low Stock', count: metrics.low, active: 'bg-amber-600 text-white border-amber-600', idle: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100' },
                  { key: 'Healthy', label: 'Healthy', count: metrics.healthy, active: 'bg-emerald-600 text-white border-emerald-600', idle: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' }
                ].map((pill) => {
                  const active = selectedStatus === pill.key;
                  return (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => setSelectedStatus(pill.key)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                        active ? pill.active : pill.idle
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span className={`px-1.5 rounded-full text-[10px] font-mono font-extrabold ${active ? 'bg-white/20 text-white' : 'bg-white/80'}`}>
                        {pill.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* MOBILE CARD FEED (< md) */}
            <div className="md:hidden divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {filteredMatrixItems.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs font-semibold text-slate-400">
                  No finished goods match the active filter.
                </div>
              ) : (
                filteredMatrixItems.map((it) => (
                  <div key={it.n} className="p-3.5 space-y-2.5 hover:bg-slate-50/70">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenLedgerModal?.(it.n)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="text-xs font-extrabold text-blue-950 leading-snug">
                          {it.n}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="px-2 py-0.2 rounded-full bg-slate-100 text-slate-700 text-[10px] font-extrabold">
                            {it.c}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {it.u} ({it.packSize}/bx)
                          </span>
                        </div>
                      </button>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${getStatusBadgeClasses(it.status)}`}
                      >
                        {it.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 bg-slate-50 rounded-xl p-2.5 border border-slate-200/70 text-[11px]">
                      <div>
                        <div className="text-[9px] font-bold uppercase text-slate-400">Net Stock</div>
                        <div className="font-mono font-black text-slate-900">
                          {fmtNum(it.stock, 0)} {it.u}
                        </div>
                        <div className="text-[10px] font-mono font-bold text-indigo-700">{it.boxes} bx</div>
                      </div>
                      <div>
                        <div className="text-[9px] font-bold uppercase text-slate-400">In / Out</div>
                        <div className="font-mono font-bold text-emerald-700">+{fmtNum(it.in, 0)}</div>
                        <div className="font-mono font-bold text-amber-700">−{fmtNum(it.out, 0)}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[9px] font-bold uppercase text-slate-400">Limits</div>
                        <div className="font-mono font-bold text-rose-700">≤ {fmtNum(it.criticalLimit, 0)}</div>
                        <div className="font-mono text-emerald-700">&gt; {fmtNum(it.lvl, 0)}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenLedgerModal?.(it.n)}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Ledger</span>
                      </button>
                      {onQuickRestockSku && (
                        <button
                          type="button"
                          onClick={() => onQuickRestockSku(it.n)}
                          className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Inward</span>
                        </button>
                      )}
                      {onQuickDispatchSku && (
                        <button
                          type="button"
                          onClick={() => onQuickDispatchSku(it.n)}
                          className="flex-1 py-1.5 px-2.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>Dispatch</span>
                        </button>
                      )}
                      {canEditFgLimits && onOpenThresholdModal && (
                        <button
                          type="button"
                          onClick={() => onOpenThresholdModal(it)}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 cursor-pointer"
                          title="Adjust Stock Limits"
                        >
                          <Sliders className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* DESKTOP TABLE (md+) */}
            <div className="hidden md:block w-full overflow-x-auto overflow-y-auto max-h-[540px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Finished Good SKU (Click for Ledger)</th>
                    <th className="py-3 px-3">Brand</th>
                    <th className="py-3 px-3 text-right text-emerald-700">+ In</th>
                    <th className="py-3 px-3 text-right text-amber-700">− Out</th>
                    <th className="py-3 px-3 text-right text-rose-600">− Dmg</th>
                    <th className="py-3 px-4 text-right bg-emerald-50/70">Net Closing</th>
                    <th className="py-3 px-3 text-right">Cartons</th>
                    <th className="py-3 px-3 text-right">Limits</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Quick Ops</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredMatrixItems.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-10 px-4 text-center text-xs font-semibold text-slate-400">
                        No finished goods match the active filter.
                      </td>
                    </tr>
                  ) : (
                    filteredMatrixItems.map((it) => (
                      <tr key={it.n} className="hover:bg-slate-50/90 transition-colors">
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => onOpenLedgerModal?.(it.n)}
                            className="font-extrabold text-blue-900 hover:underline text-left inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <span>{it.n}</span>
                            <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          </button>
                          <div className="text-[10px] font-mono text-slate-400">
                            {it.u} · {it.packSize}/box · Open {fmtNum(it.o || 0, 0)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 text-[10px] font-extrabold whitespace-nowrap">
                            {it.c}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                          +{fmtNum(it.in, 0)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-700 whitespace-nowrap">
                          −{fmtNum(it.out, 0)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-rose-600 whitespace-nowrap">
                          {it.dmg > 0 ? `−${fmtNum(it.dmg, 0)}` : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-black text-slate-900 bg-emerald-50/40 whitespace-nowrap">
                          {fmtNum(it.stock, 0)} <span className="text-[10px] font-semibold text-slate-500">{it.u}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-indigo-800 whitespace-nowrap">
                          {it.boxes} bx
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <div className="text-right font-mono text-[10px] leading-tight">
                              <div className="text-rose-700 font-bold">≤ {fmtNum(it.criticalLimit, 0)}</div>
                              <div className="text-emerald-700">&gt; {fmtNum(it.lvl, 0)}</div>
                            </div>
                            {canEditFgLimits && onOpenThresholdModal ? (
                              <button
                                type="button"
                                onClick={() => onOpenThresholdModal(it)}
                                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#0F3460] hover:bg-slate-100 cursor-pointer"
                                title="Adjust Critical & Healthy Limits"
                              >
                                <Sliders className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <Lock className="w-3 h-3 text-slate-300" />
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${getStatusBadgeClasses(it.status)}`}>
                            {it.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {onQuickRestockSku && (
                              <button
                                type="button"
                                onClick={() => onQuickRestockSku(it.n)}
                                className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold cursor-pointer"
                                title="Log Production Inward"
                              >
                                +In
                              </button>
                            )}
                            {onQuickDispatchSku && (
                              <button
                                type="button"
                                onClick={() => onQuickDispatchSku(it.n)}
                                className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[10px] font-extrabold cursor-pointer"
                                title="Quick Dispatch Out"
                              >
                                −Out
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: LIVE FG MOVEMENT STREAM ==================== */}
        {bottomTab === 'stream' && (
          <div>
            <div className="px-4 py-3 sm:px-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: 'All Events' },
                  { id: 'prod_in', label: 'Production Inward' },
                  { id: 'out', label: 'Dispatch Out' },
                  { id: 'return_in', label: 'Inbound Return' },
                  { id: 'dmg', label: 'FG Damage' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStreamTypeFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      streamTypeFilter === f.id
                        ? 'bg-[#0F3460] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {onNavigateSubTab && (
                <button
                  type="button"
                  onClick={() => onNavigateSubTab('daybook')}
                  className="px-3 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-blue-100 border border-blue-200 text-[#1D4ED8] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Open Full FG Daybook</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
              {movementStream.length === 0 ? (
                <div className="py-10 text-center text-xs font-semibold text-slate-400">
                  No movement events found for this filter.
                </div>
              ) : (
                movementStream.map((ev) => {
                  const isIn = ev.kind === 'prod_in' || ev.kind === 'return_in';
                  const isDmg = ev.kind === 'dmg';
                  return (
                    <div
                      key={ev.id}
                      className="px-4 py-3 sm:px-5 hover:bg-slate-50/80 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                            ev.kind === 'prod_in'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : ev.kind === 'return_in'
                                ? 'bg-sky-50 border-sky-200 text-sky-700'
                                : isDmg
                                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                                  : 'bg-amber-50 border-amber-200 text-amber-700'
                          }`}
                        >
                          {isIn ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : isDmg ? (
                            <AlertTriangle className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenLedgerModal?.(ev.sku)}
                              className="text-xs font-extrabold text-slate-900 hover:text-[#1D4ED8] hover:underline text-left truncate cursor-pointer"
                            >
                              {ev.sku}
                            </button>
                            <span
                              className={`px-2 py-0.2 rounded-full text-[9px] font-black uppercase border ${
                                ev.kind === 'prod_in'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : ev.kind === 'return_in'
                                    ? 'bg-sky-50 text-sky-800 border-sky-200'
                                    : isDmg
                                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {ev.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {ev.party} · <span className="font-mono text-slate-400">{ev.ref}</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`text-xs sm:text-sm font-mono font-black ${
                            isIn ? 'text-emerald-700' : isDmg ? 'text-rose-600' : 'text-amber-700'
                          }`}
                        >
                          {isIn ? '+' : '−'}
                          {fmtNum(ev.qty, 0)}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">{ev.date || 'undated'}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: BRANDS & DISPATCH CHANNELS MONITOR ==================== */}
        {bottomTab === 'channels' && (
          <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
            {/* Left: Brand Health & Valuation Monitor */}
            <div className="rounded-2xl border border-slate-200/90 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between gap-2">
                <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                  Brand Health &amp; Stock Breakdown ({sortedBrands.length})
                </h4>
                {onNavigateSubTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateSubTab('brand')}
                    className="text-[11px] font-bold text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    Manage Brands →
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {sortedBrands.map((b) => {
                  const okPct = b.skuCount > 0 ? Math.round((b.ok / b.skuCount) * 100) : 0;
                  return (
                    <button
                      key={b.code}
                      type="button"
                      onClick={() => {
                        setSelectedBrand(b.code);
                        setBottomTab('matrix');
                      }}
                      className="w-full px-4 py-3 text-left hover:bg-slate-50/90 transition cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-2 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 font-mono font-black text-[11px] shrink-0">
                            {b.code}
                          </span>
                          <span className="text-xs font-bold text-slate-700 truncate">{b.name}</span>
                        </div>
                        <span className="text-xs font-mono font-black text-slate-900 shrink-0">
                          {fmtNum(b.totClosing, 0)} u
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="text-slate-500 font-semibold">
                          {b.skuCount} SKUs · {fmtNum(b.totBoxes, 1)} Cartons · {fmtCurrency(b.totValue)}
                        </span>
                        <span className="font-bold whitespace-nowrap">
                          <span className="text-rose-600">{b.crit} Crit</span>
                          <span className="text-slate-300 mx-1">·</span>
                          <span className="text-amber-600">{b.low} Low</span>
                          <span className="text-slate-300 mx-1">·</span>
                          <span className="text-emerald-700">{b.ok} OK</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div style={{ width: `${okPct}%` }} className="h-full rounded-full bg-emerald-500" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Top Dispatch Channels, Vans & Branches */}
            <div className="rounded-2xl border border-slate-200/90 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between gap-2">
                <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                  Top Dispatch Channels, Vans &amp; Branches ({topOutboundChannels.length})
                </h4>
                {onNavigateSubTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateSubTab('channels')}
                    className="text-[11px] font-bold text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    Channel Ledger →
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {topOutboundChannels.length === 0 ? (
                  <div className="py-10 text-center text-xs font-semibold text-slate-400">
                    No outward dispatch volume recorded yet.
                  </div>
                ) : (
                  topOutboundChannels.map((ch, idx) => {
                    const barPct = Math.max(8, Math.round((Number(ch.totalOut || 0) / maxChannelOut) * 100));
                    return (
                      <div key={ch.party} className="px-4 py-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-mono font-black text-slate-600 flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="text-xs font-extrabold text-slate-900 truncate">{ch.party}</span>
                          </div>
                          <span className="text-xs font-mono font-black text-amber-700 shrink-0">
                            −{fmtNum(ch.totalOut, 0)} u
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <div className="flex-1 h-2 rounded-full bg-amber-50 overflow-hidden border border-amber-200/60">
                            <div style={{ width: `${barPct}%` }} className="h-full rounded-full bg-amber-500" />
                          </div>
                          <span className="text-[10px] font-mono text-slate-500 shrink-0">
                            {ch.txCount} tx{ch.totalIn > 0 ? ` · +${fmtNum(ch.totalIn, 0)} ret` : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
          )
        };
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
            {orderedCards.map((card) => {
              const node = cardMap[card.id];
              if (!node) return null;
              return (
                <div
                  key={card.id}
                  data-dashboard-card={card.id}
                  className={`${card.colSpanClass} ${card.effectiveSpan === 12 ? '' : 'flex flex-col [&>*]:flex-1'}`}
                >
                  {node}
                </div>
              );
            })}
          </div>
        );
      })()}
    </div>
  );
}
