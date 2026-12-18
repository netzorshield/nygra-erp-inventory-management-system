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
  Layers
} from 'lucide-react';
import { normalizeStatusKey } from './ChemicalGodownStockMap.jsx';
import { computeCanonicalInventory } from '../utils/erpSmartEngine.js';
import {
  buildThresholdMap,
  getItemThreshold,
  classifyStockStatus
} from './CriticalStockControlModal.jsx';

const fmtNum = (v, dec = 2) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '0';
  const n = Number(v);
  if (Math.abs(n - Math.round(n)) < 0.001) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: dec });
};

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

/**
 * Streamlined, Mobile-Friendly Packing Materials Monitor Dashboard
 * Matches our primary analytics dashboard & Chemical Monitor visual system:
 * - Quick Status Overview Donut Ring + Circular Count Badges
 * - Concentric Radial Category Arcs (Bottles/Boxes, Caps/Sleeves, Pouches/Stickers)
 * - Semi-Circular Stock Health Gauge
 * - Interactive Packing Warehouse Floor Map (Glowing Map Circles + Horizontal Status Bars)
 * - Shortage & Reorder Action Queue + Filtered 3-Column Live Packing Matrix (Name, Exact Quantity, Status)
 */
export function PackingMonitorDashboardView({
  packingItems = [],
  chemicalCatalog = [],
  packingCatalog = [],
  fgCatalog = [],
  godownOps = [],
  stockThresholds = [],
  currentUser = null,
  dashboardLayout = null
}) {
  const orderedCards = useMemo(
    () => resolveOrderedDashboardCards('packing_materials', dashboardLayout),
    [dashboardLayout]
  );
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [queueFilter, setQueueFilter] = useState('all'); // 'all' | 'Critical' | 'Low Stock'
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const matrixRef = useRef(null);

  const resolvedPackingItems = useMemo(() => {
    if (Array.isArray(packingItems) && packingItems.length > 0) {
      return packingItems;
    }
    const thresholdMap = buildThresholdMap(stockThresholds || []);
    const canonical = computeCanonicalInventory({
      chemicalCatalog: chemicalCatalog || [],
      packingCatalog: packingCatalog || [],
      fgCatalog: fgCatalog || [],
      godownOps: godownOps || []
    });
    return (canonical.packList || []).map((it) => {
      const defaultCrit = Math.max(0, Number(it.minReorder || 0));
      const defaultReord = Math.max(defaultCrit, Number(it.reorderLevel || 250));
      const th = getItemThreshold(thresholdMap, 'pk', it.name, defaultCrit, defaultReord);
      const status = classifyStockStatus(it.stock, th.criticalLimit, th.reorderLimit);
      return {
        ...it,
        minReorder: th.criticalLimit,
        reorderLevel: th.reorderLimit,
        status
      };
    });
  }, [packingItems, chemicalCatalog, packingCatalog, fgCatalog, godownOps, stockThresholds]);

  const normalizedItems = useMemo(() => {
    return (resolvedPackingItems || []).map((it) => ({
      ...it,
      status: normalizeStatusKey(it.status)
    }));
  }, [resolvedPackingItems]);

  const metrics = useMemo(() => {
    const total = normalizedItems.length;
    let healthy = 0;
    let low = 0;
    let critical = 0;
    const catCounts = {
      Bottles: 0,
      Caps: 0,
      'Outer Boxes': 0,
      'Pouches & Sacks': 0,
      Sleeves: 0,
      Stickers: 0
    };

    normalizedItems.forEach((it) => {
      if (it.status === 'Critical') critical += 1;
      else if (it.status === 'Low Stock') low += 1;
      else healthy += 1;
      if (catCounts[it.category] !== undefined) {
        catCounts[it.category] += 1;
      }
    });

    const healthyPct = total ? Math.round((healthy / total) * 100) : 0;
    const lowPct = total ? Math.round((low / total) * 100) : 0;
    const criticalPct = total ? Math.round((critical / total) * 100) : 0;

    return {
      total,
      healthy,
      low,
      critical,
      alertTotal: critical + low,
      healthyPct,
      lowPct,
      criticalPct,
      catCounts,
      rigidCount: catCounts.Bottles + catCounts.Caps + catCounts['Outer Boxes'],
      flexCount: catCounts['Pouches & Sacks'] + catCounts.Sleeves,
      labelCount: catCounts.Stickers
    };
  }, [normalizedItems]);

  const shortageQueue = useMemo(() => {
    return normalizedItems
      .filter((it) => {
        if (it.status !== 'Critical' && it.status !== 'Low Stock') return false;
        if (queueFilter !== 'all' && it.status !== queueFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'Critical' ? -1 : 1;
        const aRatio = a.reorderLevel > 0 ? a.stock / a.reorderLevel : 1;
        const bRatio = b.reorderLevel > 0 ? b.stock / b.reorderLevel : 1;
        return aRatio - bRatio;
      });
  }, [normalizedItems, queueFilter]);

  const filteredMatrixItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return normalizedItems.filter((it) => {
      if (selectedStatus !== 'All' && it.status !== selectedStatus) return false;
      if (categoryFilter !== 'All' && it.category !== categoryFilter) return false;
      if (q && !`${it.name} ${it.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [normalizedItems, selectedStatus, categoryFilter, searchQuery]);

  const scrollToMatrixIfMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && matrixRef.current) {
      matrixRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleShowCompleteCatalog = () => {
    setSelectedStatus('All');
    setCategoryFilter('All');
    setSearchQuery('');
    scrollToMatrixIfMobile();
  };

  const handleSelectStatus = (statusKey) => {
    setSelectedStatus(statusKey);
    scrollToMatrixIfMobile();
  };

  // Donut Ring Math
  const donutRadius = 42;
  const donutCirc = 2 * Math.PI * donutRadius;
  const safeTotal = Math.max(metrics.total, 1);
  const segHealthyLen = (metrics.healthy / safeTotal) * donutCirc;
  const segLowLen = (metrics.low / safeTotal) * donutCirc;
  const segCritLen = (metrics.critical / safeTotal) * donutCirc;

  // Gauge Needle
  const gaugeNeedleDeg = -90 + (metrics.healthyPct / 100) * 180;

  // Concentric Category Arcs
  const concentricRings = [
    { label: 'Stickers & Labels', count: metrics.labelCount, r: 70, color: '#2563EB', dotClass: 'bg-blue-600' },
    { label: 'Bottles, Caps & Boxes', count: metrics.rigidCount, r: 55, color: '#10B981', dotClass: 'bg-emerald-500' },
    { label: 'Pouches, Sacks & Sleeves', count: metrics.flexCount, r: 40, color: '#F59E0B', dotClass: 'bg-amber-500' }
  ];

  // Floor Map Glowing Status Circles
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

  return (
    <div className="space-y-4 sm:space-y-5 max-w-7xl mx-auto">
      {/* 1. Streamlined Header */}
      <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3.5 sm:px-6 sm:py-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-xl font-black tracking-tight text-slate-900 truncate">
                Packing Materials Monitor Dashboard
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                  metrics.healthyPct >= 60
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Health {metrics.healthyPct}%</span>
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 truncate mt-0.5">
              U-GODOWN-PACK · {currentUser?.full_name || 'Packing Materials Manager'} · {metrics.total} Tracked Packing SKUs
            </p>
          </div>
        </div>

        <span className="text-[11px] font-mono font-bold text-slate-600 bg-slate-100 border border-slate-200/80 px-3 py-1 rounded-full shrink-0">
          6 Packing Groups · {metrics.alertTotal} Alerts
        </span>
      </div>

      {/* 2. Dynamic Per-Role Ordered Dashboard Cards (12-Column Grid) */}
      {(() => {
        const cardMap = {
          pack_status_donut: (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <PieChart className="w-3.5 h-3.5 text-[#0F3460]" />
              <span>Quick Status Overview</span>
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
              title="Tap ring to view complete packing catalog"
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
                <span className="text-[10px] font-bold text-slate-400 leading-none">Total</span>
                <span className="text-xl font-black font-mono text-slate-900 leading-tight group-hover:text-[#0F3460]">
                  {metrics.total}
                </span>
              </div>
            </button>
          </div>
        </div>
          ),
          pack_catalog_mix: (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
              Packing Catalog Mix
            </span>
            <span className="text-[10px] font-mono font-bold text-slate-400">6 Categories</span>
          </div>

          <div className="flex flex-col items-center">
            <svg viewBox="0 0 180 102" className="w-full max-w-[188px] h-[94px]">
              {concentricRings.map((ring) => {
                const sweep = Math.max(12, Math.round((ring.count / safeTotal) * 180));
                return (
                  <g key={ring.label}>
                    <path d={describeArc(90, 92, ring.r, -90, 90)} fill="none" stroke="#F1F5F9" strokeWidth="9" strokeLinecap="round" />
                    {ring.count > 0 && (
                      <path d={describeArc(90, 92, ring.r, -90, -90 + sweep)} fill="none" stroke={ring.color} strokeWidth="9" strokeLinecap="round" />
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
                {metrics.total}
              </text>
            </svg>

            <div className="w-full space-y-1 pt-1.5 border-t border-slate-100">
              {concentricRings.map((ring) => (
                <div key={ring.label} className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-slate-600 font-semibold">
                    <span className={`w-2 h-2 rounded-full ${ring.dotClass}`} />
                    <span>{ring.label}</span>
                  </span>
                  <span className="font-mono font-extrabold text-slate-900">{ring.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
          ),
          pack_health_gauge: (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-[#0F3460]" />
              <span>Packing Health Gauge</span>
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
                {metrics.alertTotal} Alerts · {metrics.critical} Critical / {metrics.low} Low
              </div>
            </div>
          </div>
        </div>
          ),
          pack_floor_map: (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 sm:px-5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-slate-800 truncate">
                  Interactive Packing Warehouse Floor Map
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  Tap map for complete catalog · Tap a circle or status bar to filter
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleShowCompleteCatalog}
              className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border shrink-0 transition cursor-pointer ${
                selectedStatus === 'All'
                  ? 'bg-[#0F3460] text-white border-[#0F3460]'
                  : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-[#0F3460] hover:text-white'
              }`}
            >
              {selectedStatus === 'All' ? `Catalog (${metrics.total})` : 'Show All SKUs'}
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-4 flex-1 flex flex-col justify-between">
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
              aria-label="Tap packing warehouse floor map to show complete catalog"
              className={`relative rounded-2xl border-2 overflow-hidden transition-all cursor-pointer select-none ${
                selectedStatus === 'All'
                  ? 'border-[#0F3460]/80 ring-2 ring-[#0F3460]/10 bg-gradient-to-br from-slate-50 via-white to-blue-50/40'
                  : 'border-slate-200 hover:border-[#0F3460]/60 bg-gradient-to-br from-slate-50/80 via-white to-slate-50'
              }`}
            >
              <div className="px-3.5 pt-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-200 bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700 px-2.5 py-0.5 rounded-full">
                  <Layers className="w-3 h-3 text-[#0F3460] dark:text-blue-300" />
                  <span>U-GODOWN-PACK Floor</span>
                </span>
                <span className="text-[10px] font-bold text-[#0F3460] dark:text-blue-200 bg-blue-50/90 dark:bg-blue-500/20 border border-blue-200/70 dark:border-blue-400/40 px-2.5 py-0.5 rounded-full">
                  Tap Floor → All {metrics.total} SKUs
                </span>
              </div>

              <div className="w-full px-2 pb-2">
                <svg viewBox="0 0 500 210" className="w-full h-[185px] sm:h-[210px] block">
                  <defs>
                    <pattern id="packFloorGrid" width="25" height="25" patternUnits="userSpaceOnUse">
                      <path d="M 25 0 L 0 0 0 25" fill="none" stroke="#E2E8F0" strokeWidth="0.75" strokeDasharray="2 2" />
                    </pattern>
                  </defs>
                  <rect x="8" y="6" width="484" height="196" rx="14" fill="url(#packFloorGrid)" stroke="#E2E8F0" strokeWidth="1" />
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
                        <circle cx={node.cx} cy={node.cy} r={node.r + (isSelected ? 13 : 9)} fill={node.halo} fillOpacity={isSelected ? '0.28' : '0.16'} />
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
                        <text x={node.cx} y={node.cy + 14} textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="800" letterSpacing="0.04em">
                          {node.label.toUpperCase()}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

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
          pack_shortage_queue: (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 sm:px-5 border-b border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                  <Flame className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-slate-800 truncate">
                    Packing Shortage &amp; Reorder Queue
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    Priority packaging alerts · Tap item to filter status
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
                    queueFilter === opt.id ? 'bg-[#0F3460] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[385px] overflow-y-auto px-4 sm:px-5 flex-1">
            {shortageQueue.length === 0 ? (
              <div className="py-12 text-center space-y-1.5">
                <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
                <div className="text-xs font-bold text-slate-700">No Active Packing Shortages</div>
                <div className="text-[11px] text-slate-400">All packaging SKUs are above reorder levels.</div>
              </div>
            ) : (
              shortageQueue.map((it) => {
                const isCrit = it.status === 'Critical';
                const pct =
                  it.reorderLevel > 0
                    ? Math.min(100, Math.max(it.stock > 0 ? 6 : 0, Math.round((it.stock / it.reorderLevel) * 100)))
                    : 0;
                return (
                  <button
                    key={it.name}
                    type="button"
                    onClick={() => handleSelectStatus(it.status)}
                    className="w-full text-left py-3 hover:bg-slate-50/80 transition-colors cursor-pointer block space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 truncate">{it.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${
                          isCrit ? 'bg-rose-100 text-rose-800 border-rose-200' : 'bg-amber-100 text-amber-900 border-amber-200'
                        }`}
                      >
                        {isCrit ? 'Critical' : 'Low Stock'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden border border-slate-200/70">
                        <div style={{ width: `${pct}%` }} className={`h-full rounded-full ${isCrit ? 'bg-rose-500' : 'bg-amber-400'}`} />
                      </div>
                      <span className="font-mono text-[11px] font-bold text-slate-700 whitespace-nowrap shrink-0">
                        {fmtNum(it.stock, 2)} / {fmtNum(it.reorderLevel, 0)} {it.uom || 'NOS'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
          ),
          pack_inventory_matrix: (
      <div
        ref={matrixRef}
        id="pack-live-inventory-matrix"
        className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden"
      >
        <div className="px-4 py-3.5 sm:px-5 border-b border-slate-200/80 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-slate-800">
                Live Packing Inventory Matrix
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-[#0F3460] text-white font-mono text-[11px] font-bold">
                {filteredMatrixItems.length} / {metrics.total} SKUs
              </span>
              {selectedStatus !== 'All' && (
                <button
                  type="button"
                  onClick={handleShowCompleteCatalog}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                    selectedStatus === 'Healthy'
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                      : selectedStatus === 'Low Stock'
                        ? 'bg-amber-100 text-amber-950 border-amber-300'
                        : 'bg-rose-100 text-rose-900 border-rose-300'
                  }`}
                >
                  <span>{selectedStatus}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search packing SKU..."
                  className="w-full sm:w-64 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#0F3460] focus:outline-none pl-8 pr-3 py-2 text-xs font-semibold text-slate-900"
                />
              </div>
              {(selectedStatus !== 'All' || categoryFilter !== 'All') && (
                <button
                  type="button"
                  onClick={handleShowCompleteCatalog}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold shrink-0 cursor-pointer transition"
                >
                  All SKUs
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {['All', 'Bottles', 'Caps', 'Outer Boxes', 'Pouches & Sacks', 'Sleeves', 'Stickers'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#0F3460] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="w-full overflow-x-auto overflow-y-auto max-h-[520px]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-3 px-4 sm:px-5">Packing Material Name</th>
                <th className="py-3 px-3 sm:px-5 text-right whitespace-nowrap">Current Quantity</th>
                <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredMatrixItems.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-10 px-4 text-center text-xs font-semibold text-slate-400">
                    No packing materials match the current filter.
                  </td>
                </tr>
              ) : (
                filteredMatrixItems.map((it) => {
                  const isCrit = it.status === 'Critical';
                  const isLow = it.status === 'Low Stock';
                  return (
                    <tr key={it.name} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 sm:px-5">
                        <div className="text-xs sm:text-sm font-bold text-slate-900">{it.name}</div>
                        <div className="text-[10px] font-semibold text-slate-400">{it.category}</div>
                      </td>
                      <td className="py-3 px-3 sm:px-5 text-right whitespace-nowrap font-mono">
                        <span className="text-xs sm:text-sm font-black text-slate-900">
                          {fmtNum(it.stock, 3)}
                        </span>{' '}
                        <span className="text-[10px] font-bold text-slate-500">{it.uom || 'NOS'}</span>
                      </td>
                      <td className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${
                            isCrit
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : isLow
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isCrit ? 'bg-rose-500' : isLow ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                          />
                          <span>{isCrit ? 'Critical' : isLow ? 'Low Stock' : 'Healthy'}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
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
