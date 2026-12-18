import React, { useMemo, useRef, useState } from 'react';
import { resolveOrderedDashboardCards } from '../utils/roleDashboardLayouts.js';
import {
  FlaskConical,
  Flame,
  Search,
  CheckCircle2,
  X,
  Gauge,
  PieChart
} from 'lucide-react';
import {
  ChemicalGodownStockMap,
  normalizeStatusKey
} from './ChemicalGodownStockMap.jsx';

const fmtNum = (v, dec = 2) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '0';
  const n = Number(v);
  if (Math.abs(n - Math.round(n)) < 0.001) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: dec });
};

// Helper for crisp SVG circular/semi-circular arc paths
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

export function ChemicalManagerDashboardView({
  chemData,
  currentUser,
  dashboardLayout = null
}) {
  const orderedCards = useMemo(
    () => resolveOrderedDashboardCards('chemical_godown', dashboardLayout),
    [dashboardLayout]
  );
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [queueFilter, setQueueFilter] = useState('all'); // 'all' | 'Critical' | 'Low Stock'
  const [searchQuery, setSearchQuery] = useState('');
  const matrixRef = useRef(null);

  const normalizedItems = useMemo(() => {
    return (chemData?.items || []).map((it) => ({
      ...it,
      status: normalizeStatusKey(it.status)
    }));
  }, [chemData?.items]);

  // Core overview metrics for the reference-inspired radial circles, donut ring & speedometer gauge
  const metrics = useMemo(() => {
    const total = normalizedItems.length;
    let healthy = 0;
    let low = 0;
    let critical = 0;
    let chemCount = 0;
    let perfCount = 0;
    let colorCount = 0;
    let totalStockKg = 0;

    normalizedItems.forEach((it) => {
      if (it.status === 'Critical') critical += 1;
      else if (it.status === 'Low Stock') low += 1;
      else healthy += 1;

      if (it.c === 'Perfumes' || it.c === 'Perfume') perfCount += 1;
      else if (it.c === 'Colours' || it.c === 'Colour') colorCount += 1;
      else chemCount += 1;

      totalStockKg += Math.max(0, Number(it.stock || 0));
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
      chemCount,
      perfCount,
      colorCount,
      totalStockKg
    };
  }, [normalizedItems]);

  // Shortage & Reorder Action Queue (Critical first, then Low Stock, ranked by urgency)
  const shortageQueue = useMemo(() => {
    return normalizedItems
      .filter((it) => {
        if (it.status !== 'Critical' && it.status !== 'Low Stock') return false;
        if (queueFilter !== 'all' && it.status !== queueFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'Critical' ? -1 : 1;
        const aCover = Number(a.daysCover ?? 999);
        const bCover = Number(b.daysCover ?? 999);
        if (aCover !== bCover) return aCover - bCover;
        return Number(b.dailyBurn || 0) - Number(a.dailyBurn || 0);
      });
  }, [normalizedItems, queueFilter]);

  // Live Inventory Matrix filtered strictly by selected status & search
  const filteredMatrixItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return normalizedItems.filter((it) => {
      if (selectedStatus !== 'All' && it.status !== selectedStatus) return false;
      if (q && !String(it.n || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [normalizedItems, selectedStatus, searchQuery]);

  const scrollToMatrixIfMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && matrixRef.current) {
      matrixRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Core Behavior 1: Tapping the warehouse map displays the complete inventory catalog
  const handleShowCompleteCatalog = () => {
    setSelectedStatus('All');
    setSearchQuery('');
    scrollToMatrixIfMobile();
  };

  // Core Behavior 2: Selecting a specific status filters the matrix to show only matching SKUs
  const handleSelectStatus = (statusKey) => {
    setSelectedStatus(statusKey);
    scrollToMatrixIfMobile();
  };

  // SVG Donut Ring math (Card 1: Quick Status Overview)
  const donutRadius = 42;
  const donutCirc = 2 * Math.PI * donutRadius;
  const safeTotal = Math.max(metrics.total, 1);
  const segHealthyLen = (metrics.healthy / safeTotal) * donutCirc;
  const segLowLen = (metrics.low / safeTotal) * donutCirc;
  const segCritLen = (metrics.critical / safeTotal) * donutCirc;

  // SVG Speedometer Gauge needle angle (-90deg = 0%, +90deg = 100%)
  const gaugeNeedleDeg = -90 + (metrics.healthyPct / 100) * 180;

  // Concentric Semi-Circle Arcs (Card 2: Category Distribution)
  const concentricRings = [
    {
      label: 'Industrial Chemicals',
      count: metrics.chemCount,
      r: 70,
      color: '#2563EB',
      dotClass: 'bg-blue-600'
    },
    {
      label: 'Fine Perfumes',
      count: metrics.perfCount,
      r: 55,
      color: '#10B981',
      dotClass: 'bg-emerald-500'
    },
    {
      label: 'Dyes & Colours',
      count: metrics.colorCount,
      r: 40,
      color: '#F59E0B',
      dotClass: 'bg-amber-500'
    }
  ];

  return (
    <div className="space-y-4 sm:space-y-5 max-w-7xl mx-auto">
      {/* =====================================================================
          1. CLEAN ANALYTICS HEADER (NO GLOBAL ACTION BUTTONS, NO MAINTENANCE ALERTS)
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3.5 sm:px-6 sm:py-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
            <FlaskConical className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-xl font-black tracking-tight text-slate-900 truncate">
                Chemical Monitor Dashboard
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
              U-GODOWN-CHEM · {currentUser?.full_name || 'Dr. Rajesh Nair'} · {metrics.total} Tracked Chemical SKUs
            </p>
          </div>
        </div>

        <span className="text-[11px] font-mono font-bold text-slate-600 bg-slate-100 border border-slate-200/80 px-3 py-1 rounded-full shrink-0">
          {fmtNum(metrics.totalStockKg, 0)} KG On-Hand
        </span>
      </div>

      {/* =====================================================================
          2. DYNAMIC PER-ROLE ORDERED DASHBOARD CARDS (12-COLUMN GRID)
         ===================================================================== */}
      {(() => {
        const cardMap = {
          chem_status_donut: (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <PieChart className="w-3.5 h-3.5 text-[#0F3460]" />
              <span>Quick Status Overview</span>
            </span>
            <span className="text-[10px] font-semibold text-slate-400">Tap to filter</span>
          </div>

          <div className="flex items-center justify-between gap-3">
            {/* Circular Count Badges List (Reference Mobile Pattern) */}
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
                      isActive
                        ? `${row.active} font-bold`
                        : 'border-transparent hover:bg-slate-50'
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

            {/* Interactive Segmented Donut Ring */}
            <button
              type="button"
              onClick={handleShowCompleteCatalog}
              title="Tap ring to view complete catalog"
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
          chem_catalog_mix: (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
              SKU Catalog Mix
            </span>
            <span className="text-[10px] font-mono font-bold text-slate-400">3 Groups</span>
          </div>

          <div className="flex flex-col items-center">
            <svg viewBox="0 0 180 102" className="w-full max-w-[188px] h-[94px]">
              {concentricRings.map((ring) => {
                const sweep = Math.max(12, Math.round((ring.count / safeTotal) * 180));
                return (
                  <g key={ring.label}>
                    <path
                      d={describeArc(90, 92, ring.r, -90, 90)}
                      fill="none"
                      stroke="#F1F5F9"
                      strokeWidth="9"
                      strokeLinecap="round"
                    />
                    {ring.count > 0 && (
                      <path
                        d={describeArc(90, 92, ring.r, -90, -90 + sweep)}
                        fill="none"
                        stroke={ring.color}
                        strokeWidth="9"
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
          chem_health_gauge: (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-[#0F3460]" />
              <span>Stock Health Gauge</span>
            </span>
            <span className="text-[10px] font-bold text-emerald-700">{metrics.healthy} Optimal</span>
          </div>

          <div className="flex flex-col items-center">
            <svg viewBox="0 0 180 108" className="w-full max-w-[196px] h-[104px]">
              {/* 4-Band Speedometer Arc: Red -> Orange -> Amber -> Emerald */}
              <path d={describeArc(90, 92, 66, -90, -47)} fill="none" stroke="#EF4444" strokeWidth="14" />
              <path d={describeArc(90, 92, 66, -43, -2)} fill="none" stroke="#F97316" strokeWidth="14" />
              <path d={describeArc(90, 92, 66, 2, 43)} fill="none" stroke="#F59E0B" strokeWidth="14" />
              <path d={describeArc(90, 92, 66, 47, 90)} fill="none" stroke="#10B981" strokeWidth="14" />

              {/* Scale Ticks */}
              <text x="16" y="102" fontSize="8" fontWeight="700" fill="#94A3B8">0%</text>
              <text x="84" y="18" fontSize="8" fontWeight="700" fill="#94A3B8">50%</text>
              <text x="150" y="102" fontSize="8" fontWeight="700" fill="#94A3B8">100%</text>

              {/* Dynamic Gauge Needle */}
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
          chem_floor_map: (
        <div className="flex flex-col">
          <ChemicalGodownStockMap
            items={normalizedItems}
            selectedStatus={selectedStatus}
            onSelectStatus={handleSelectStatus}
            onShowCompleteCatalog={handleShowCompleteCatalog}
          />
        </div>
          ),
          chem_shortage_queue: (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 sm:px-5 border-b border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                  <Flame className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-slate-800 truncate">
                    Shortage &amp; Reorder Action Queue
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    Ranked buffer status bars · Tap item to filter status
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 font-mono text-[11px] font-black shrink-0">
                {metrics.alertTotal}
              </span>
            </div>

            {/* Compact Touch-Friendly Severity Tabs */}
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

          <div className="divide-y divide-slate-100 max-h-[385px] overflow-y-auto px-4 sm:px-5 flex-1">
            {shortageQueue.length === 0 ? (
              <div className="py-12 text-center space-y-1.5">
                <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
                <div className="text-xs font-bold text-slate-700">No Active Shortage Alerts</div>
                <div className="text-[11px] text-slate-400">All chemicals are within safe stock thresholds.</div>
              </div>
            ) : (
              shortageQueue.map((it) => {
                const isCrit = it.status === 'Critical';
                const pct =
                  it.reorderLvl > 0
                    ? Math.min(100, Math.max(it.stock > 0 ? 6 : 0, Math.round((it.stock / it.reorderLvl) * 100)))
                    : 0;
                return (
                  <button
                    key={it.n}
                    type="button"
                    onClick={() => handleSelectStatus(it.status)}
                    className="w-full text-left py-3 hover:bg-slate-50/80 transition-colors cursor-pointer block space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 truncate">{it.n}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${
                          isCrit
                            ? 'bg-rose-100 text-rose-800 border-rose-200'
                            : 'bg-amber-100 text-amber-900 border-amber-200'
                        }`}
                      >
                        {isCrit ? 'Critical' : 'Low Stock'}
                      </span>
                    </div>

                    {/* Horizontal Status Bar with Value Readout */}
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden border border-slate-200/70">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full rounded-full transition-all ${
                            isCrit ? 'bg-rose-500' : 'bg-amber-400'
                          }`}
                        />
                      </div>
                      <span className="font-mono text-[11px] font-bold text-slate-700 whitespace-nowrap shrink-0">
                        {fmtNum(it.stock, 2)} / {fmtNum(it.minStock, 0)} {it.u || 'KG'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
          ),
          chem_inventory_matrix: (
      <div
        ref={matrixRef}
        id="chem-live-inventory-matrix"
        className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden"
      >
        <div className="px-4 py-3.5 sm:px-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-slate-800">
              Live Inventory Matrix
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
                placeholder="Search chemical name..."
                className="w-full sm:w-64 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#0F3460] focus:outline-none pl-8 pr-3 py-2 text-xs font-semibold text-slate-900"
              />
            </div>
            {selectedStatus !== 'All' && (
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

        {/* Clean 3-Column Table: Chemical Name, Exact Current Quantity & Status ONLY (No Actions Column) */}
        <div className="w-full overflow-x-auto overflow-y-auto max-h-[520px]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-3 px-4 sm:px-5">Chemical Name</th>
                <th className="py-3 px-3 sm:px-5 text-right whitespace-nowrap">Current Quantity</th>
                <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredMatrixItems.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-10 px-4 text-center text-xs font-semibold text-slate-400">
                    No chemicals match the current filter.
                  </td>
                </tr>
              ) : (
                filteredMatrixItems.map((it) => {
                  const isCrit = it.status === 'Critical';
                  const isLow = it.status === 'Low Stock';
                  return (
                    <tr key={it.n} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 sm:px-5 text-xs sm:text-sm font-bold text-slate-900">
                        {it.n}
                      </td>
                      <td className="py-3 px-3 sm:px-5 text-right whitespace-nowrap font-mono">
                        <span className="text-xs sm:text-sm font-black text-slate-900">
                          {fmtNum(it.stock, 3)}
                        </span>{' '}
                        <span className="text-[10px] font-bold text-slate-500">{it.u || 'KG'}</span>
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
