import React, { useMemo, useState } from 'react';
import { resolveOrderedDashboardCards } from '../utils/roleDashboardLayouts.js';
import {
  LayoutGrid,
  PieChart,
  Gauge,
  Calendar,
  FlaskConical,
  Package,
  Factory,
  History,
  FileText,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  Plus,
  Search,
  Activity,
  Layers,
  Boxes,
  Droplets,
  TrendingUp
} from 'lucide-react';

const todayStr = () => new Date().toISOString().slice(0, 10);

const fmtNum = (v, dec = 2) => {
  const n = Number(v || 0);
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-IN');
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

export function ProductionPlannerMonitorDashboard({
  vouchers = [],
  packingJournals = [],
  finishedGoodsLogs = [],
  formulas = [],
  chemStockList = [],
  packStockList = [],
  access,
  currentUser,
  onNavigateTab,
  onMarkProductionDone,
  onStartNewVoucher,
  onStartPackingForBatch,
  togglingDoneId = '',
  dashboardLayout = null
}) {
  const orderedCards = useMemo(
    () => resolveOrderedDashboardCards('production_planner', dashboardLayout),
    [dashboardLayout]
  );
  const [stageFilter, setStageFilter] = useState('ALL'); // 'ALL' | 'IN_PROGRESS' | 'AWAITING_PACKING' | 'PACKED'
  const [radarTab, setRadarTab] = useState('chem'); // 'chem' | 'pack'
  const [batchSearch, setBatchSearch] = useState('');

  const today = todayStr();

  // Map packing journals & FG logs by batch_no for unified end-to-end batch traceability
  const journalByBatch = useMemo(() => {
    const map = new Map();
    (packingJournals || []).forEach((j) => {
      const key = String(j.batch_no || '').toUpperCase();
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(j);
    });
    return map;
  }, [packingJournals]);

  const fgLogByBatch = useMemo(() => {
    const map = new Map();
    (finishedGoodsLogs || []).forEach((l) => {
      const key = String(l.batch_no || '').toUpperCase();
      const prev = map.get(key) || { qty: 0, boxes: 0, count: 0, uom: l.uom || 'Units', lastDate: l.packed_date };
      prev.qty += Number(l.quantity || 0);
      prev.boxes += Number(l.boxes || 0);
      prev.count += 1;
      if (l.packed_date && l.packed_date > (prev.lastDate || '')) prev.lastDate = l.packed_date;
      map.set(key, prev);
    });
    return map;
  }, [finishedGoodsLogs]);

  // Unified enriched batch pipeline rows
  const enrichedBatches = useMemo(() => {
    return (vouchers || []).map((v) => {
      const bKey = String(v.batch_no || '').toUpperCase();
      const pjs = journalByBatch.get(bKey) || [];
      const fgAgg = fgLogByBatch.get(bKey) || null;
      const isPacked = v.status === 'Packed & Stocked' || pjs.length > 0 || Boolean(fgAgg);
      const isDone = Boolean(v.is_completed);
      const stage = isPacked ? 'PACKED' : isDone ? 'AWAITING_PACKING' : 'IN_PROGRESS';
      const totalChemQty = (v.raw_materials || []).reduce((s, r) => s + Number(r.qty || 0), 0);
      return {
        ...v,
        stage,
        isPacked,
        isDone,
        packingJournals: pjs,
        fgAgg,
        totalChemQty
      };
    });
  }, [vouchers, journalByBatch, fgLogByBatch]);

  // Core KPI & Chart Metrics
  const metrics = useMemo(() => {
    const total = enrichedBatches.length;
    const inProgress = enrichedBatches.filter((b) => b.stage === 'IN_PROGRESS').length;
    const awaitingPacking = enrichedBatches.filter((b) => b.stage === 'AWAITING_PACKING').length;
    const packed = enrichedBatches.filter((b) => b.stage === 'PACKED').length;

    const todayActive = enrichedBatches.filter((b) => !b.isDone && b.voucher_date === today);
    const todayDone = enrichedBatches.filter((b) => b.isDone && b.voucher_date === today);
    const todayPlannedUnits = todayActive.reduce((s, b) => s + Number(b.planned_qty || 0), 0);

    const totalChemConsumed = enrichedBatches.reduce((s, b) => s + Number(b.totalChemQty || 0), 0);
    const totalFgCredited = (finishedGoodsLogs || []).reduce((s, l) => s + Number(l.quantity || 0), 0);
    const totalCartons = (finishedGoodsLogs || []).reduce((s, l) => s + Number(l.boxes || 0), 0);
    const totalPackingMaterialsQty = (packingJournals || []).reduce(
      (s, j) => s + (j.packing_materials || []).reduce((a, pm) => a + Number(pm.qty || 0), 0),
      0
    );

    const completedOrPacked = awaitingPacking + packed;
    const completionPct = total > 0 ? Math.round((completedOrPacked / total) * 100) : 100;
    const packingSyncPct = total > 0 ? Math.round((packed / total) * 100) : 0;

    return {
      total,
      inProgress,
      awaitingPacking,
      packed,
      todayActive,
      todayActiveCount: todayActive.length,
      todayDoneCount: todayDone.length,
      todayPlannedUnits,
      totalChemConsumed,
      totalFgCredited,
      totalCartons,
      totalPackingMaterialsQty,
      completionPct,
      packingSyncPct,
      uniqueFgSkus: new Set((finishedGoodsLogs || []).map((l) => String(l.finished_product || '').toLowerCase())).size
    };
  }, [enrichedBatches, finishedGoodsLogs, packingJournals, today]);

  // Material Readiness Bottleneck Radar (lowest chemical & packing stocks)
  const lowChemMaterials = useMemo(() => {
    return (chemStockList || [])
      .map((c) => {
        const stock = Number(c.stock || 0);
        const reorder = Number(c.reorderLevel || c.lvl || 50);
        const ratio = reorder > 0 ? stock / reorder : 1;
        return { ...c, stock, reorder, ratio, severity: stock <= 0 || ratio <= 0.35 ? 'Critical' : ratio <= 1 ? 'Low' : 'Healthy' };
      })
      .filter((c) => c.severity !== 'Healthy')
      .sort((a, b) => a.ratio - b.ratio)
      .slice(0, 6);
  }, [chemStockList]);

  const lowPackMaterials = useMemo(() => {
    return (packStockList || [])
      .map((p) => {
        const stock = Number(p.stock || 0);
        const reorder = Number(p.reorderLevel || p.lvl || 500);
        const ratio = reorder > 0 ? stock / reorder : 1;
        return { ...p, stock, reorder, ratio, severity: stock <= 0 || ratio <= 0.35 ? 'Critical' : ratio <= 1 ? 'Low' : 'Healthy' };
      })
      .filter((p) => p.severity !== 'Healthy')
      .sort((a, b) => a.ratio - b.ratio)
      .slice(0, 6);
  }, [packStockList]);

  // Top Produced Products Summary
  const topProducedProducts = useMemo(() => {
    const map = new Map();
    enrichedBatches.forEach((b) => {
      const name = b.finished_product || 'Unnamed Product';
      const prev = map.get(name) || { name, batches: 0, plannedQty: 0, packedQty: 0 };
      prev.batches += 1;
      prev.plannedQty += Number(b.planned_qty || 0);
      prev.packedQty += Number(b.fgAgg?.qty || 0);
      map.set(name, prev);
    });
    return [...map.values()].sort((a, b) => b.plannedQty - a.plannedQty).slice(0, 5);
  }, [enrichedBatches]);

  // Filtered batch matrix
  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    return enrichedBatches.filter((b) => {
      if (stageFilter !== 'ALL' && b.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        String(b.batch_no || '').toLowerCase().includes(q) ||
        String(b.voucher_no || '').toLowerCase().includes(q) ||
        String(b.finished_product || '').toLowerCase().includes(q) ||
        String(b.formula_name || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedBatches, stageFilter, batchSearch]);

  // Donut Ring SVG math
  const donutRadius = 42;
  const donutCirc = 2 * Math.PI * donutRadius;
  const safeTotal = Math.max(1, metrics.total);
  const segPackedLen = (metrics.packed / safeTotal) * donutCirc;
  const segAwaitLen = (metrics.awaitingPacking / safeTotal) * donutCirc;
  const segProgLen = (metrics.inProgress / safeTotal) * donutCirc;

  // Semi-circular Gauge needle angle (-90deg to +90deg)
  const gaugeAngleDeg = -90 + (Math.min(100, Math.max(0, metrics.completionPct)) / 100) * 180;

  // Concentric Pipeline Arcs math (4 stages)
  const maxStageVal = Math.max(
    1,
    metrics.total,
    packingJournals.length,
    finishedGoodsLogs.length,
    metrics.todayActiveCount
  );
  const concentricRings = [
    { label: 'Production Vouchers', value: metrics.total, r: 44, color: '#0F3460' },
    { label: 'Packing Journals', value: packingJournals.length, r: 35, color: '#0D9488' },
    { label: 'FG Logs Synced', value: finishedGoodsLogs.length, r: 26, color: '#10B981' },
    { label: 'Active Today', value: metrics.todayActiveCount, r: 17, color: '#F59E0B' }
  ];

  const activeRadarItems = radarTab === 'chem' ? lowChemMaterials : lowPackMaterials;

  return (
    <div className="space-y-5">
      {/* 1. MONITORING HEADER */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-[#0F3460] flex items-center justify-center shrink-0">
            <LayoutGrid className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-lg font-black text-slate-900 tracking-tight">
                Production Planner — Manufacturing Monitoring Dashboard
              </h3>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live Telemetry · {today}</span>
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
              Real-time visibility across Issued Production, Chemical RM Consumption, Packing Journals, Material Readiness, and Main Godown FG Sync.
            </p>
          </div>
        </div>
      </div>

      {/* 2. DYNAMIC PER-ROLE ORDERED DASHBOARD CARDS (12-COLUMN GRID) */}
      {(() => {
        const cardMap = {
          pp_lifecycle_donut: (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <PieChart className="w-3.5 h-3.5 text-[#0F3460]" />
              <span>Batch Lifecycle Status</span>
            </span>
            <span className="text-[10px] font-semibold text-slate-400">Tap to filter</span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="space-y-2 flex-1 min-w-0">
              {[
                { key: 'PACKED', label: 'Packed & FG Synced', count: metrics.packed, dot: 'bg-emerald-500 text-white', active: 'bg-emerald-50 border-emerald-300' },
                { key: 'AWAITING_PACKING', label: 'Done · Awaiting Pack', count: metrics.awaitingPacking, dot: 'bg-indigo-600 text-white', active: 'bg-indigo-50 border-indigo-300' },
                { key: 'IN_PROGRESS', label: 'In Progress (Active)', count: metrics.inProgress, dot: 'bg-amber-400 text-slate-950', active: 'bg-amber-50 border-amber-300' }
              ].map((row) => {
                const isActive = stageFilter === row.key;
                return (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => setStageFilter(isActive ? 'ALL' : row.key)}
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
              onClick={() => setStageFilter('ALL')}
              title="Tap ring to show all batches"
              className="relative w-[108px] h-[108px] shrink-0 cursor-pointer group"
            >
              <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
                <circle cx="55" cy="55" r={donutRadius} fill="none" stroke="#F1F5F9" strokeWidth="11" />
                {metrics.packed > 0 && (
                  <circle
                    cx="55"
                    cy="55"
                    r={donutRadius}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="11"
                    strokeDasharray={`${segPackedLen} ${donutCirc}`}
                    strokeDashoffset={0}
                  />
                )}
                {metrics.awaitingPacking > 0 && (
                  <circle
                    cx="55"
                    cy="55"
                    r={donutRadius}
                    fill="none"
                    stroke="#4F46E5"
                    strokeWidth="11"
                    strokeDasharray={`${segAwaitLen} ${donutCirc}`}
                    strokeDashoffset={-segPackedLen}
                  />
                )}
                {metrics.inProgress > 0 && (
                  <circle
                    cx="55"
                    cy="55"
                    r={donutRadius}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="11"
                    strokeDasharray={`${segProgLen} ${donutCirc}`}
                    strokeDashoffset={-(segPackedLen + segAwaitLen)}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[10px] font-bold text-slate-400 leading-none">Batches</span>
                <span className="text-xl font-black font-mono text-slate-900 leading-tight group-hover:text-[#0F3460]">
                  {metrics.total}
                </span>
              </div>
            </button>
          </div>
        </div>
          ),
          pp_pipeline_arcs: (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#0F3460]" />
              <span>Pipeline Stage Activity</span>
            </span>
            <span className="text-[10px] font-semibold text-slate-400">{formulas.length} BOMs</span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <svg viewBox="0 0 110 66" className="w-[122px] h-[74px] shrink-0">
              {concentricRings.map((ring) => {
                const pct = Math.min(1, ring.value / maxStageVal);
                const endDeg = -90 + Math.max(8, pct * 180);
                return (
                  <g key={ring.label}>
                    <path
                      d={describeArc(55, 58, ring.r, -90, 90)}
                      fill="none"
                      stroke="#F1F5F9"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                    {ring.value > 0 && (
                      <path
                        d={describeArc(55, 58, ring.r, -90, endDeg)}
                        fill="none"
                        stroke={ring.color}
                        strokeWidth="6"
                        strokeLinecap="round"
                      />
                    )}
                  </g>
                );
              })}
            </svg>

            <div className="space-y-1.5 flex-1 min-w-0">
              {concentricRings.map((ring) => (
                <div key={ring.label} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="flex items-center gap-1.5 text-slate-600 font-semibold truncate">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: ring.color }} />
                    <span className="truncate">{ring.label}</span>
                  </span>
                  <span className="font-mono font-black text-slate-900 shrink-0">{ring.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
          ),
          pp_completion_gauge: (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-[#0F3460]" />
              <span>Production Completion Rate</span>
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                metrics.completionPct >= 75
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : metrics.completionPct >= 45
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              {metrics.completionPct >= 75 ? 'On Track' : metrics.completionPct >= 45 ? 'In Progress' : 'Backlog'}
            </span>
          </div>

          <div className="flex flex-col items-center">
            <svg viewBox="0 0 180 100" className="w-44 h-24">
              <path d={describeArc(90, 90, 68, -90, -45)} fill="none" stroke="#F43F5E" strokeWidth="13" />
              <path d={describeArc(90, 90, 68, -45, 0)} fill="none" stroke="#F59E0B" strokeWidth="13" />
              <path d={describeArc(90, 90, 68, 0, 45)} fill="none" stroke="#3B82F6" strokeWidth="13" />
              <path d={describeArc(90, 90, 68, 45, 90)} fill="none" stroke="#10B981" strokeWidth="13" />
              <g transform={`rotate(${gaugeAngleDeg} 90 90)`}>
                <line x1="90" y1="90" x2="90" y2="30" stroke="#0F172A" strokeWidth="3" strokeLinecap="round" />
                <circle cx="90" cy="90" r="6" fill="#0F172A" />
              </g>
            </svg>
            <div className="-mt-1 text-center">
              <div className="text-2xl font-black font-mono text-slate-900 leading-none">
                {metrics.completionPct}%
              </div>
              <div className="text-[10px] text-slate-500 font-semibold mt-1">
                {metrics.packingSyncPct}% Packed &amp; Synced to Main Godown FG
              </div>
            </div>
          </div>
        </div>
          ),
          pp_telemetry_strip: (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-amber-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-amber-700">
            <span>Today&apos;s Active Runs</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black font-mono text-slate-900 mt-1.5">
            {metrics.todayActiveCount} <span className="text-xs font-bold text-slate-500">Batches</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Planned: <strong className="font-mono text-slate-700">{fmtNum(metrics.todayPlannedUnits, 0)}</strong> Units · {metrics.todayDoneCount} Done Today
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-indigo-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-indigo-700">
            <span>Raw Materials Issued</span>
            <Droplets className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black font-mono text-slate-900 mt-1.5">
            {fmtNum(metrics.totalChemConsumed, 1)} <span className="text-xs font-bold text-slate-500">KG</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Across <strong className="font-mono text-slate-700">{metrics.total}</strong> Production Vouchers
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-teal-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-teal-700">
            <span>Packing Output</span>
            <Boxes className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black font-mono text-slate-900 mt-1.5">
            {fmtNum(metrics.totalCartons, 1)} <span className="text-xs font-bold text-slate-500">Cartons</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            <strong className="font-mono text-slate-700">{packingJournals.length}</strong> Journals · {fmtNum(metrics.totalPackingMaterialsQty, 0)} Packing Pcs
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            <span>Finished Goods Stocked</span>
            <Factory className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black font-mono text-emerald-700 mt-1.5">
            +{fmtNum(metrics.totalFgCredited, 0)} <span className="text-xs font-bold text-emerald-600">Units</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            <strong className="font-mono text-slate-700">{metrics.uniqueFgSkus}</strong> FG SKUs auto-synced to Main Godown
          </div>
        </div>
      </div>
          ),
          pp_floor_queue: (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#0F3460]" />
                <span>Factory Production Flow &amp; Today&apos;s Floor Queue</span>
              </h4>
              <p className="text-[11px] text-slate-500">
                Track active batches for <strong>{today}</strong> and mark finished runs to move them into Finished Production Register.
              </p>
            </div>
          </div>

          {/* Interactive 4-Stage Pipeline Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'IN_PROGRESS', step: 'STAGE 1', title: 'Active Floor', count: metrics.inProgress, cls: 'bg-amber-50 border-amber-200 text-amber-900' },
              { id: 'AWAITING_PACKING', step: 'STAGE 2', title: 'Prod Done', count: metrics.awaitingPacking, cls: 'bg-indigo-50 border-indigo-200 text-indigo-900' },
              { id: 'PACKED', step: 'STAGE 3', title: 'Packed', count: packingJournals.length, cls: 'bg-teal-50 border-teal-200 text-teal-900' },
              { id: 'ALL', step: 'STAGE 4', title: 'FG Synced', count: finishedGoodsLogs.length, cls: 'bg-emerald-50 border-emerald-200 text-emerald-900' }
            ].map((s) => (
              <button
                key={s.step}
                type="button"
                onClick={() => setStageFilter(s.id)}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${s.cls} ${
                  stageFilter === s.id ? 'ring-2 ring-[#0F3460]/30' : 'hover:opacity-90'
                }`}
              >
                <div className="text-[9px] font-black uppercase tracking-wider opacity-70">{s.step}</div>
                <div className="text-xs font-bold mt-0.5 truncate">{s.title}</div>
                <div className="text-lg font-black font-mono mt-0.5">{s.count}</div>
              </button>
            ))}
          </div>

          {/* Today's Active Queue List */}
          <div className="border-t border-slate-100 pt-3 space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Active Productions Today ({metrics.todayActiveCount})
            </div>
            {metrics.todayActive.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200/80 text-center space-y-1">
                <div className="text-xs font-bold text-slate-700">
                  No pending active runs for today ({today}).
                </div>
                <p className="text-[11px] text-slate-500">
                  Issues created in Production Voucher for today will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {metrics.todayActive.slice(0, 5).map((b) => (
                  <div
                    key={b.id}
                    className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono font-bold text-[10px]">
                          {b.batch_no}
                        </span>
                        <span className="text-xs font-black text-slate-900 truncate">{b.finished_product}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {b.formula_name} · Planned: <strong className="font-mono text-slate-700">{fmtNum(b.planned_qty, 0)} {b.uom}</strong>
                      </div>
                    </div>
                    {access.canEditProductionVoucher && (
                      <button
                        type="button"
                        disabled={togglingDoneId === b.id}
                        onClick={() => onMarkProductionDone(b, true)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{togglingDoneId === b.id ? 'Moving...' : 'Mark Done'}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
          ),
          pp_readiness_radar: (
        <div className="space-y-4">
          {/* Material Readiness Bottleneck Radar */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Material Readiness Radar</span>
              </h4>
              <div className="inline-flex bg-slate-100 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setRadarTab('chem')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                    radarTab === 'chem' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Chemicals ({lowChemMaterials.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRadarTab('pack')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                    radarTab === 'pack' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Packing ({lowPackMaterials.length})
                </button>
              </div>
            </div>

            {activeRadarItems.length === 0 ? (
              <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>All {radarTab === 'chem' ? 'Chemical' : 'Packing'} materials are above safety stock levels.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {activeRadarItems.map((item) => (
                  <div
                    key={item.name}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 truncate">{item.name}</div>
                      <div className="text-[10px] text-slate-500">
                        Reorder Floor: {fmtNum(item.reorder, 0)} {item.uom}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-black text-slate-900">
                        {fmtNum(item.stock, 1)} {item.uom}
                      </div>
                      <span
                        className={`inline-block px-1.5 py-0.2 rounded text-[9px] font-black uppercase ${
                          item.severity === 'Critical'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.severity}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top Produced Products */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3">
            <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-[#0F3460]" />
              <span>Top Planned &amp; Packed Products</span>
            </h4>
            {topProducedProducts.length === 0 ? (
              <p className="text-xs text-slate-500">Post Production Vouchers to see product output rankings here.</p>
            ) : (
              <div className="space-y-2.5">
                {topProducedProducts.map((p) => {
                  const pct = p.plannedQty > 0 ? Math.min(100, Math.round((p.packedQty / p.plannedQty) * 100)) : 0;
                  return (
                    <div key={p.name} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-800 truncate">{p.name}</span>
                        <span className="font-mono text-[11px] font-bold text-slate-600 shrink-0">
                          {fmtNum(p.packedQty, 0)} / {fmtNum(p.plannedQty, 0)} ({p.batches}b)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${Math.max(6, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
          ),
          pp_traceability_matrix: (
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h4 className="text-sm sm:text-base font-black text-slate-900">
              Live End-to-End Batch Traceability Matrix
            </h4>
            <p className="text-xs text-slate-500">
              Track every batch from Production Voucher → Production Done → Packing Journal → Main Godown FG Stock.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={batchSearch}
                onChange={(e) => setBatchSearch(e.target.value)}
                placeholder="Filter batch or product..."
                className="rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-blue-800 focus:outline-none"
              />
            </div>
            {stageFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setStageFilter('ALL')}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Clear Filter
              </button>
            )}
          </div>
        </div>

        {filteredBatches.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No batches match the current filter.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">Batch &amp; Date</th>
                  <th className="py-2.5 px-3">Product &amp; Formula</th>
                  <th className="py-2.5 px-3">Production Stage</th>
                  <th className="py-2.5 px-3">Packing Stage</th>
                  <th className="py-2.5 px-3 text-right">FG Credited</th>
                  <th className="py-2.5 px-4 text-right">Next Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBatches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono font-bold text-[11px]">
                        {b.batch_no}
                      </span>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">{b.voucher_date}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900">{b.finished_product}</div>
                      <div className="text-[10px] text-slate-500">
                        {b.formula_name} · Planned: {fmtNum(b.planned_qty, 0)} {b.uom}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {b.isDone ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" /> Production Done
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                          <Clock className="w-3 h-3" /> In Progress
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {b.packingJournals.length > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 font-mono text-[10px] font-bold">
                          {b.packingJournals[0].journal_no}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400 font-medium">Awaiting Packing</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      {b.fgAgg ? (
                        <div>
                          <span className="font-mono font-black text-emerald-700">
                            +{fmtNum(b.fgAgg.qty, 0)} {b.fgAgg.uom}
                          </span>
                          <div className="text-[10px] text-slate-400 font-mono">{fmtNum(b.fgAgg.boxes, 1)} Cartons</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {!b.isDone && access.canEditProductionVoucher ? (
                        <button
                          type="button"
                          disabled={togglingDoneId === b.id}
                          onClick={() => onMarkProductionDone(b, true)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Mark Done
                        </button>
                      ) : !b.isPacked && access.canEditPackingJournal ? (
                        <button
                          type="button"
                          onClick={() => onStartPackingForBatch(b.id)}
                          className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Post Packing
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNavigateTab(access.isProductionPlanner ? 'fg_ledger' : 'prod_logs')}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          {access.isProductionPlanner ? 'View FG Ledger' : 'View Finished Register'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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

export default ProductionPlannerMonitorDashboard;
