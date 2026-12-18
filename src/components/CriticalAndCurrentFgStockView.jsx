import React, { useState, useMemo } from 'react';
import {
  Package,
  Search,
  Plus,
  Download,
  AlertTriangle,
  CheckCircle2,
  TrendingDown,
  Box,
  Sliders,
  ShieldCheck,
  ShieldAlert,
  AlertOctagon,
  Activity,
  ArrowUpRight,
  ArrowDownLeft,
  X,
  Check,
  Calculator,
  ClipboardList,
  Layers,
  Sparkles,
  RefreshCw,
  Edit2
} from 'lucide-react';
import {
  getUserThresholdPermissions,
  ThresholdEditModal
} from './CriticalStockControlModal.jsx';
import { NEGATIVE_STOCK_ERROR, isNegativeStockDeduction } from '../utils/stockValidation.js';
import { canExportCsv } from '../utils/granularPermissions.js';
import { downloadCsvChunked } from '../utils/secureExportUtils.js';
import {
  computeFgGodownData,
  fmtNum,
  CAUSE_TAXONOMY,
  DISPOSITION_STRATEGIES,
  GODOWN_LOCATIONS
} from '../data/fgGodownDataUtils.js';
import { formatPcsPerBoxBadge } from '../utils/pcsBoxUtils.js';

export default function CriticalAndCurrentFgStockView({
  godownOps = [],
  fgCatalog = [],
  fgBrands = [],
  stockThresholds = [],
  currentUser = {},
  users = [],
  channelCatalog = [],
  onAddGodownOp,
  onSaveStockThreshold,
  onRefresh,
  onNavigateNav
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [brandFilter, setBrandFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All'); // 'All' | 'Critical' | 'Low Stock' | 'Healthy'
  const [sortBy, setSortBy] = useState('critical_first'); // 'critical_first' | 'stock_asc' | 'stock_desc' | 'val_desc' | 'name_asc'
  const [bannerMsg, setBannerMsg] = useState('');
  const [thresholdModalItem, setThresholdModalItem] = useState(null);

  // Advance Smart Damage Modal state (90vw × 90vh)
  const [dmgModal, setDmgModal] = useState({
    open: false,
    mode: 'single',
    d: new Date().toISOString().slice(0, 10),
    r: '',
    i: '',
    q: '12',
    boxes: '1',
    p: 'Main Wayanad Central Godown',
    customLoc: '',
    c: 'In-Storage Stacking Collapse / Carton Crush',
    t: '100% Complete Scrap & Write-off',
    vehicleRef: '',
    severity: 'Medium',
    notes: '',
    inspectionConfirmed: true,
    brandFilter: 'All',
    skuSearch: '',
    multiLines: [],
    error: ''
  });

  // Smart Movement Modal state (90vw × 90vh)
  const [movementModal, setMovementModal] = useState({
    open: false,
    mode: 'single',
    tp: 'in', // 'in' | 'out'
    d: new Date().toISOString().slice(0, 10),
    r: '',
    i: '',
    q: '12',
    boxes: '1',
    p: 'FACTORY PRODUCTION',
    customParty: '',
    remarks: '',
    multiLines: [],
    error: ''
  });

  const notify = (msg) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(''), 5000);
  };

  const fgGodownData = useMemo(() => {
    return computeFgGodownData({
      godownOps,
      channelCatalog,
      fgCatalog,
      fgBrands,
      stockThresholds
    });
  }, [godownOps, channelCatalog, fgCatalog, fgBrands, stockThresholds]);

  const thresholdPerms = useMemo(() => {
    return getUserThresholdPermissions(currentUser);
  }, [currentUser]);

  // Filtered & Sorted items
  const displayItems = useMemo(() => {
    return fgGodownData.items
      .filter((it) => {
        const q = searchQuery.trim().toLowerCase();
        if (q && !it.n.toLowerCase().includes(q) && !it.c.toLowerCase().includes(q)) return false;
        if (brandFilter !== 'All' && it.c !== brandFilter) return false;
        if (statusFilter !== 'All') {
          if (statusFilter === 'Critical' && it.status !== 'Critical') return false;
          if (statusFilter === 'Low Stock' && it.status !== 'Low Stock') return false;
          if (statusFilter === 'Healthy' && it.status !== 'Healthy') return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'critical_first') {
          const score = (x) => (x.status === 'Critical' ? 0 : x.status === 'Low Stock' ? 1 : 2);
          if (score(a) !== score(b)) return score(a) - score(b);
          return a.stock - b.stock;
        }
        if (sortBy === 'stock_asc') return a.stock - b.stock;
        if (sortBy === 'stock_desc') return b.stock - a.stock;
        if (sortBy === 'val_desc') return b.stockValue - a.stockValue;
        if (sortBy === 'name_asc') return a.n.localeCompare(b.n);
        return 0;
      });
  }, [fgGodownData.items, searchQuery, brandFilter, statusFilter, sortBy]);

  // Critical items needing batch orders
  const criticalItems = useMemo(() => {
    return fgGodownData.items.filter((it) => it.status === 'Critical' || it.status === 'Low Stock');
  }, [fgGodownData.items]);

  const totalReplenishUnits = useMemo(() => {
    return criticalItems.reduce((acc, it) => acc + (it.sug || 0), 0);
  }, [criticalItems]);

  const totalReplenishBoxes = useMemo(() => {
    return criticalItems.reduce((acc, it) => {
      const pk = Number(it.packSize || 12);
      return acc + (pk > 0 ? Math.ceil((it.sug || 0) / pk) : 0);
    }, 0);
  }, [criticalItems]);

  const handleOpenDamageModal = (skuName) => {
    const it = fgGodownData.items.find((x) => x.n === skuName) || fgGodownData.items[0];
    const pk = Number(it?.packSize || 12);
    setDmgModal({
      open: true,
      mode: 'single',
      d: new Date().toISOString().slice(0, 10),
      r: `DMG-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      i: it?.n || 'Nygra Bathroom Cleaner 500mlx2 Combo',
      q: String(pk),
      boxes: '1',
      p: 'Main Wayanad Central Godown',
      customLoc: '',
      c: 'In-Storage Stacking Collapse / Carton Crush',
      t: '100% Complete Scrap & Write-off',
      vehicleRef: '',
      severity: 'Medium',
      notes: '',
      inspectionConfirmed: true,
      brandFilter: 'All',
      skuSearch: '',
      multiLines: [{ i: it?.n, q: String(pk), boxes: '1' }],
      error: ''
    });
  };

  const handleOpenMovementModal = (skuName, type = 'in') => {
    const it = fgGodownData.items.find((x) => x.n === skuName) || fgGodownData.items[0];
    const pk = Number(it?.packSize || 12);
    setMovementModal({
      open: true,
      mode: 'single',
      tp: type,
      d: new Date().toISOString().slice(0, 10),
      r: `FG-${type.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
      i: it?.n || '',
      q: String(pk * 2),
      boxes: '2',
      p: type === 'in' ? 'FACTORY PRODUCTION' : 'MALAPPURAM GODOWN',
      customParty: '',
      remarks: '',
      multiLines: [{ i: it?.n, q: String(pk * 2), boxes: '2' }],
      error: ''
    });
  };

  const handleSaveDamage = async (e) => {
    if (e) e.preventDefault();
    const resolvedLoc = dmgModal.p === '__CUSTOM__' ? (dmgModal.customLoc || 'Custom Location').trim() : dmgModal.p;
    const it = fgGodownData.items.find((x) => x.n === dmgModal.i) || fgGodownData.items[0];
    const enteredUnits = parseFloat(dmgModal.q || 0) || 0;

    if (!dmgModal.i || enteredUnits <= 0) {
      setDmgModal((p) => ({ ...p, error: 'Please select a valid item and enter damaged quantity.' }));
      return;
    }
    if (isNegativeStockDeduction(it?.stock ?? 0, enteredUnits)) {
      setDmgModal((p) => ({
        ...p,
        error: NEGATIVE_STOCK_ERROR
      }));
      return;
    }
    const unitRate = Number(it?.unitPrice || 165);
    const lossValuation = Math.round(enteredUnits * unitRate);
    const pk = Number(it?.packSize || 12);
    const bx = pk > 0 ? +(enteredUnits / pk).toFixed(1) : 0;

    try {
      if (onAddGodownOp) {
        await onAddGodownOp({
          k: 'dmg',
          m: 'fg',
          d: dmgModal.d,
          i: dmgModal.i,
          q: enteredUnits,
          p: resolvedLoc,
          r: dmgModal.vehicleRef ? `${dmgModal.r} (${dmgModal.vehicleRef})` : dmgModal.r,
          pr: lossValuation,
          c: dmgModal.c,
          t: dmgModal.t,
          s: 'Deducted from Net Stock',
          by_role: currentUser?.role_title || 'Main Godown Staff',
          by_user: currentUser?.full_name || 'Manoj K. P.'
        });
      }
    } catch (err) {
      setDmgModal((p) => ({ ...p, error: err?.message || NEGATIVE_STOCK_ERROR }));
      return;
    }

    setDmgModal((p) => ({ ...p, open: false, error: '' }));
    notify(`✅ Logged Damage Incident ${dmgModal.r}: −${fmtNum(enteredUnits)} units (${bx} Boxes · ₹${fmtNum(lossValuation)}) deducted from Net Closing Stock.`);
  };

  const handleSaveMovement = async (e) => {
    if (e) e.preventDefault();
    const it = fgGodownData.items.find((x) => x.n === movementModal.i) || fgGodownData.items[0];
    const qty = parseFloat(movementModal.q || 0) || 0;
    if (!movementModal.i || qty <= 0) {
      setMovementModal((p) => ({ ...p, error: 'Please select a valid item and enter quantity.' }));
      return;
    }
    if (movementModal.tp === 'out' && isNegativeStockDeduction(it?.stock ?? 0, qty)) {
      setMovementModal((p) => ({
        ...p,
        error: NEGATIVE_STOCK_ERROR
      }));
      return;
    }

    const party = movementModal.p === '__CUSTOM__' ? (movementModal.customParty || 'Custom Party').trim() : movementModal.p;

    try {
      if (onAddGodownOp) {
        await onAddGodownOp({
          k: 'tx',
          m: 'fg',
          d: movementModal.d,
          i: movementModal.i,
          o: movementModal.tp === 'out' ? qty : 0,
          n: movementModal.tp === 'in' ? qty : 0,
          p: party,
          r: movementModal.remarks ? `${movementModal.r} (${movementModal.remarks})` : movementModal.r,
          by_role: currentUser?.role_title || 'Main Godown Staff',
          by_user: currentUser?.full_name || 'Manoj K. P.'
        });
      }
    } catch (err) {
      setMovementModal((p) => ({ ...p, error: err?.message || NEGATIVE_STOCK_ERROR }));
      return;
    }

    setMovementModal((p) => ({ ...p, open: false, error: '' }));
    notify(`✅ Posted Finished Goods ${movementModal.tp === 'in' ? 'Inward (+In)' : 'Dispatch (−Out)'} for ${movementModal.i} (${fmtNum(qty)} units).`);
  };

  const handleExportCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const headers = ['Finished Good Product', 'Brand', 'UOM', 'Units/Box', 'Net Closing Units', 'Closing Boxes', 'Critical Limit', 'Reorder Limit', 'Status', 'Suggested Production Units', 'Stock Value (INR)'];
    const rows = displayItems.map((it) => [
      it.n || '',
      it.c || '',
      it.u || '',
      it.packSize,
      it.stock,
      it.boxes,
      it.criticalLimit,
      it.lvl,
      it.status,
      it.sug,
      it.stockValue
    ]);
    downloadCsvChunked(`NYGRA_FG_Stock_Report_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    notify('Downloaded Finished Goods Stock Report (CSV).');
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* BANNER NOTIFICATION */}
      {bannerMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{bannerMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMsg('')}
            className="p-1 rounded hover:bg-emerald-100 text-emerald-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ENTERPRISE COMMAND HEADER CARD */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
              <Activity className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  Critical &amp; Current FG Stock (Quick &amp; Smart View)
                </h2>
                <span className="px-2.5 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/80 text-indigo-800 text-[10px] font-bold">
                  Live Godown Matrix
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                  {fgGodownData.items.length} SKUs Monitored
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 max-w-3xl leading-relaxed">
                Central Godown real-time inventory telemetry, safety buffer monitoring, automated production replenishment suggestions, and role-based stock threshold controls.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenMovementModal()}
              className="px-3.5 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Post Stock Movement</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenDamageModal()}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Log FG Damage</span>
            </button>
            {canExportCsv(currentUser) && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                title="Download Stock CSV"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* 5 TELEMETRY KPI CARDS */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2">
          {/* CRITICAL STOCK */}
          <div
            onClick={() => setStatusFilter(statusFilter === 'Critical' ? 'All' : 'Critical')}
            className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
              statusFilter === 'Critical'
                ? 'bg-rose-50 border-rose-300 ring-2 ring-rose-400 shadow-sm'
                : 'bg-white border-slate-200/90 hover:border-rose-300 hover:bg-rose-50/40 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between text-rose-600">
              <span className="text-[10px] font-bold uppercase tracking-wider">Critical Out-of-Stock</span>
              <AlertOctagon className="w-4 h-4 shrink-0" />
            </div>
            <div className="text-2xl font-black text-rose-600 font-mono mt-1">
              {fgGodownData.critCount} <span className="text-xs font-semibold text-rose-500">SKUs</span>
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">Below critical threshold</p>
          </div>

          {/* LOW STOCK REORDER */}
          <div
            onClick={() => setStatusFilter(statusFilter === 'Low Stock' ? 'All' : 'Low Stock')}
            className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
              statusFilter === 'Low Stock'
                ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-400 shadow-sm'
                : 'bg-white border-slate-200/90 hover:border-amber-300 hover:bg-amber-50/40 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between text-amber-700">
              <span className="text-[10px] font-bold uppercase tracking-wider">Low Stock Reorder</span>
              <AlertTriangle className="w-4 h-4 shrink-0" />
            </div>
            <div className="text-2xl font-black text-amber-700 font-mono mt-1">
              {fgGodownData.lowCount} <span className="text-xs font-semibold text-amber-600">SKUs</span>
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">Buffer replenishment alert</p>
          </div>

          {/* HEALTHY INVENTORY */}
          <div
            onClick={() => setStatusFilter(statusFilter === 'Healthy' ? 'All' : 'Healthy')}
            className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
              statusFilter === 'Healthy'
                ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-400 shadow-sm'
                : 'bg-white border-slate-200/90 hover:border-emerald-300 hover:bg-emerald-50/40 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between text-emerald-700">
              <span className="text-[10px] font-bold uppercase tracking-wider">Healthy Stock</span>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            </div>
            <div className="text-2xl font-black text-emerald-700 font-mono mt-1">
              {fgGodownData.okCount} <span className="text-xs font-semibold text-emerald-600">SKUs</span>
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">Above safety reorder limit</p>
          </div>

          {/* TOTAL CLOSING STOCK */}
          <div className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
            <div className="flex items-center justify-between text-[#0F3460]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Net Godown Units</span>
              <Box className="w-4 h-4 text-[#0F3460] shrink-0" />
            </div>
            <div className="text-2xl font-black text-slate-900 font-mono mt-1">
              {fmtNum(fgGodownData.totClosing)}
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">
              ≈ <strong>{fmtNum(fgGodownData.totBoxes)}</strong> Master Boxes
            </p>
          </div>

          {/* TOTAL STOCK VALUATION */}
          <div className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs col-span-2 sm:col-span-1">
            <div className="flex items-center justify-between text-slate-700">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Inventory Valuation</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                ₹ INR
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 font-mono mt-1">
              ₹{fmtNum(fgGodownData.totValue)}
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">Total Finished Goods Asset</p>
          </div>
        </div>
      </div>

      {/* FACTORY REPLENISHMENT DISPATCHER CARD (IF CRITICAL OR LOW STOCK EXISTS) */}
      {criticalItems.length > 0 && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-rose-50/80 via-amber-50/60 to-white border border-rose-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center font-bold shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">
                Factory Compounding Order Required for {criticalItems.length} Products
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Suggested replenishment required: <strong>{fmtNum(totalReplenishUnits)} Units</strong> (approx. <strong>{fmtNum(totalReplenishBoxes)} Master Cartons</strong>) to restore safety buffers.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const summary = criticalItems
                  .map((it) => `${it.n}: Current Stock = ${it.stock} u | Required = ${it.sug} u (${Math.ceil(it.sug / it.packSize)} boxes)`)
                  .join('\n');
                navigator.clipboard.writeText(`FACTORY PRODUCTION REPLENISHMENT BATCH REQUEST:\n\n${summary}`);
                notify('Copied factory replenishment request to clipboard!');
              }}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-700 text-xs font-semibold cursor-pointer shadow-2xs transition-colors"
            >
              Copy Factory Order
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('Critical')}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer shadow-2xs transition-colors"
            >
              View {fgGodownData.critCount} Critical SKUs
            </button>
          </div>
        </div>
      )}

      {/* FILTER & SEARCH TOOLBAR CARD */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* SEARCH */}
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Instant filter across ${fgGodownData.items.length} Finished Goods by name or brand...`}
              className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-xs font-medium focus:outline-hidden focus:border-[#0F3460] bg-white"
            />
          </div>

          {/* STATUS BUTTONS */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'All', label: `All (${fgGodownData.items.length})` },
              { id: 'Critical', label: `🚨 Critical (${fgGodownData.critCount})` },
              { id: 'Low Stock', label: `⚠️ Low (${fgGodownData.lowCount})` },
              { id: 'Healthy', label: `🟢 Healthy (${fgGodownData.okCount})` }
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setStatusFilter(btn.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  statusFilter === btn.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {/* SORT SELECTOR */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold bg-white text-slate-700 focus:outline-hidden"
            >
              <option value="critical_first">🚨 Status: Critical First</option>
              <option value="stock_asc">📉 Stock: Lowest to Highest</option>
              <option value="stock_desc">📈 Stock: Highest to Lowest</option>
              <option value="val_desc">💰 Value: Highest to Lowest</option>
              <option value="name_asc">🔤 Product Name: A to Z</option>
            </select>
          </div>
        </div>

        {/* BRAND CHIPS */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">Brand:</span>
          {['All', ...Object.keys(fgGodownData.byBrand)].map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBrandFilter(b)}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                brandFilter === b
                  ? 'bg-[#0F3460] text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {b}
            </button>
          ))}
        </div>
      </div>

      {/* SMART INVENTORY MATRIX TABLE */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
          <div className="text-xs font-bold text-slate-700">
            Showing <strong className="text-slate-900">{displayItems.length}</strong> of{' '}
            <strong className="text-slate-900">{fgGodownData.items.length}</strong> Finished Goods Products
          </div>
          <div className="text-[11px] text-slate-500 flex items-center gap-3">
            <span>● Green = Healthy</span>
            <span>● Amber = Low Reorder Buffer</span>
            <span>● Red = Critical / Out of Stock</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Status &amp; Product Name</th>
                <th className="py-3 px-3">Brand</th>
                <th className="py-3 px-3 text-right">Pcs / Box</th>
                <th className="py-3 px-3 text-right">Opening (Pcs / Box)</th>
                <th className="py-3 px-3 text-right text-emerald-700">Received (Pcs / Box)</th>
                <th className="py-3 px-3 text-right text-amber-700">Issued (Pcs / Box)</th>
                <th className="py-3 px-4 text-right">Closing (Pcs / Box)</th>
                <th className="py-3 px-4 text-center">Buffer Safety Gauge</th>
                <th className="py-3 px-4 text-center">Critical / Reorder Limit</th>
                <th className="py-3 px-3 text-right">Factory Replenish</th>
                <th className="py-3 px-4 text-right">Stock Value (₹)</th>
                <th className="py-3 px-3 text-center">Quick Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayItems.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-slate-400">
                    No finished goods found matching filter criteria.
                  </td>
                </tr>
              ) : (
                displayItems.map((it) => {
                  const maxTarget = Math.max(it.lvl * 2, 100);
                  const meterPct = Math.min(100, Math.max(0, Math.round((Math.max(0, it.stock) / maxTarget) * 100)));
                  const isCritical = it.status === 'Critical';
                  const isLow = it.status === 'Low Stock';

                  return (
                    <tr
                      key={it.n}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isCritical ? 'bg-rose-50/30' : isLow ? 'bg-amber-50/20' : ''
                      }`}
                    >
                      {/* PRODUCT & STATUS */}
                      <td className="py-3 px-4">
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap mt-0.5 ${
                              isCritical
                                ? 'bg-rose-100 text-rose-700 border border-rose-200'
                                : isLow
                                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            }`}
                          >
                            {it.status}
                          </span>
                          <div>
                            <span className="font-bold text-slate-900 block leading-tight">{it.n}</span>
                            <span className="text-[10px] text-slate-400">
                              UOM: {it.u}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* BRAND */}
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200/80 text-slate-700 font-bold text-[10px]">
                          {it.c}
                        </span>
                      </td>

                      {/* PCS PER BOX */}
                      <td className="py-3 px-3 text-right font-mono text-slate-600 whitespace-nowrap">
                        {formatPcsPerBoxBadge(it.pcs_per_box)}
                      </td>

                      {/* OPENING (PCS & BOX) */}
                      <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                        <div className="font-semibold text-slate-700">{fmtNum(it.o || 0)} Pcs</div>
                        <div className="text-[10px] text-slate-500">
                          {it.openingBoxStats?.applicable ? `${it.openingBoxStats.decimalLabel} Bx` : 'N/A'}
                        </div>
                      </td>

                      {/* RECEIVED (PCS & BOX) */}
                      <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                        <div className="font-bold text-emerald-700">+{fmtNum(it.in || 0)} Pcs</div>
                        <div className="text-[10px] text-emerald-600/80">
                          {it.inBoxStats?.applicable ? `+${it.inBoxStats.decimalLabel} Bx` : 'N/A'}
                        </div>
                      </td>

                      {/* ISSUED (PCS & BOX) */}
                      <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                        <div className="font-bold text-amber-700">−{fmtNum(it.out || 0)} Pcs</div>
                        <div className="text-[10px] text-amber-600/80">
                          {it.outBoxStats?.applicable ? `−${it.outBoxStats.decimalLabel} Bx` : 'N/A'}
                        </div>
                      </td>

                      {/* NET CLOSING UNITS & BOXES */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span
                          className={`font-mono font-black text-sm block ${
                            isCritical ? 'text-rose-600' : isLow ? 'text-amber-700' : 'text-slate-900'
                          }`}
                        >
                          {fmtNum(it.stock)} Pcs
                        </span>
                        <span className="font-mono text-[11px] text-slate-600 block">
                          {it.closingBoxStats?.applicable ? (
                            <>
                              <strong>{it.closingBoxStats.decimalLabel}</strong> Bx
                              {it.closingBoxStats.breakdownLabel && (
                                <span className="block text-[9px] text-indigo-700 font-semibold">
                                  ({it.closingBoxStats.breakdownLabel})
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400">N/A (Bulk)</span>
                          )}
                        </span>
                      </td>

                      {/* BUFFER SAFETY GAUGE */}
                      <td className="py-3 px-4 text-center">
                        <div className="w-28 mx-auto">
                          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200/60">
                            <div
                              className={`h-full rounded-full transition-all ${
                                isCritical ? 'bg-rose-500' : isLow ? 'bg-amber-500' : 'bg-emerald-500'
                              }`}
                              style={{ width: `${meterPct}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-mono text-slate-400 mt-0.5 block">
                            {meterPct}% of buffer
                          </span>
                        </div>
                      </td>

                      {/* CRITICAL & REORDER THRESHOLD (RBAC EDITABLE) */}
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/80">
                          <span className="text-[10px] text-rose-600 font-bold" title="Critical Limit">
                            Min: {it.criticalLimit}
                          </span>
                          <span className="text-slate-300">|</span>
                          <span className="text-[10px] text-slate-700 font-bold" title="Reorder Limit">
                            Reorder: {it.lvl}
                          </span>
                          {thresholdPerms.canEditCategory('fg') && (
                            <button
                              type="button"
                              onClick={() =>
                                setThresholdModalItem({
                                  category: 'fg',
                                  itemName: it.n,
                                  uom: it.u || 'pcs',
                                  currentStock: it.stock,
                                  criticalLimit: it.criticalLimit,
                                  reorderLimit: it.lvl,
                                  isCustom: it.isCustomThreshold
                                })
                              }
                              className="p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-pointer ml-1"
                              title="Edit Threshold Limits (RBAC Protected)"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>

                      {/* FACTORY REPLENISH SUGGESTION */}
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        {it.sug > 0 ? (
                          <div>
                            <span className="font-mono font-bold text-rose-600 block">
                              +{fmtNum(it.sug)} u
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              ({Math.ceil(it.sug / it.packSize)} bx)
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-emerald-600 font-semibold font-mono">
                            Optimal
                          </span>
                        )}
                      </td>

                      {/* VALUATION */}
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        ₹{fmtNum(it.stockValue)}
                      </td>

                      {/* QUICK ACTIONS */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenMovementModal(it.n, 'in')}
                            className="px-2 py-1 rounded bg-[#0F3460] hover:bg-[#0B2545] text-white text-[10px] font-bold cursor-pointer transition-colors"
                            title="Inward / Outward Movement"
                          >
                            +Move
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDamageModal(it.n)}
                            className="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-bold cursor-pointer transition-colors"
                            title="Log Damage Deduction"
                          >
                            ⚠️ Dmg
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* RBAC THRESHOLD EDIT MODAL */}
      {thresholdModalItem && (
        <ThresholdEditModal
          isOpen={Boolean(thresholdModalItem)}
          onClose={() => setThresholdModalItem(null)}
          item={thresholdModalItem}
          currentUser={currentUser}
          onSaveThreshold={async (payload) => {
            if (onSaveStockThreshold) {
              const res = await onSaveStockThreshold(payload);
              if (!res?.error) {
                notify(`✅ Updated stock threshold for ${payload.item_name}`);
                if (onRefresh) onRefresh();
              }
              return res;
            }
          }}
        />
      )}

      {/* ADVANCE SMART DAMAGE MODAL (90vw × 90vh) */}
      {dmgModal.open && (() => {
        const selectedItemObj = fgGodownData.items.find((x) => x.n === dmgModal.i) || fgGodownData.items[0];
        const packSz = Number(selectedItemObj?.packSize || 12);
        const unitRate = Number(selectedItemObj?.unitPrice || 165);
        const curStock = Number(selectedItemObj?.stock || 0);
        const curBoxes = packSz > 0 ? +(curStock / packSz).toFixed(1) : 0;
        const reorderLvl = Number(selectedItemObj?.lvl || 30);

        const enteredUnits = parseFloat(dmgModal.q || 0) || 0;
        const enteredBoxes = packSz > 0 ? +(enteredUnits / packSz).toFixed(2) : 0;
        const isSingleOverdrawn = dmgModal.mode === 'single' && enteredUnits > curStock;
        const singleLossValue = Math.round(enteredUnits * unitRate);

        const projectedStock = +(curStock - enteredUnits).toFixed(2);
        const projectedBoxes = packSz > 0 ? +(Math.max(0, projectedStock) / packSz).toFixed(1) : 0;
        const projectedStatus = projectedStock <= 0 ? 'Critical' : projectedStock <= reorderLvl ? 'Low Stock' : 'Healthy';

        const canSubmit = Boolean(dmgModal.i && enteredUnits > 0 && !isSingleOverdrawn && dmgModal.inspectionConfirmed);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
            <form
              onSubmit={handleSaveDamage}
              className="w-[96vw] sm:w-[92vw] h-[94dvh] sm:h-[90dvh] max-w-[1440px] bg-white rounded-2xl border border-slate-200/90 shadow-2xl flex flex-col overflow-hidden"
            >
              {/* HEADER BAR */}
              <div className="px-6 py-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-600 flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                        Log Finished Goods Damage, Breakage &amp; Scrap Incident
                      </h3>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200/80 text-rose-700 text-[10px] font-mono font-semibold">
                        {dmgModal.r || 'DMG-INCIDENT'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      Smart Loss &amp; Scrap Audit Engine · Bi-directional Carton/Unit sync, Root Cause failure taxonomy, and zero-overdraw protection.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDmgModal({ ...dmgModal, open: false, error: '' })}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 2-PANE BODY: LEFT (7 COLS) + RIGHT INSPECTOR (5 COLS / UP TO 50%) */}
              <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 overflow-y-auto xl:overflow-hidden">
                <div className="xl:col-span-7 2xl:col-span-6 min-w-0 xl:overflow-y-auto p-6 space-y-5 bg-[#F8FAFC]/70">
                  {dmgModal.error && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{dmgModal.error}</span>
                    </div>
                  )}

                  {/* CHECKPOINT */}
                  <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      1. Checkpoint Origin &amp; Incident Date
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                        <input
                          type="date"
                          value={dmgModal.d}
                          onChange={(e) => setDmgModal({ ...dmgModal, d: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Godown / Location</label>
                        <select
                          value={dmgModal.p}
                          onChange={(e) => setDmgModal({ ...dmgModal, p: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs bg-white"
                        >
                          {GODOWN_LOCATIONS.map((loc) => (
                            <option key={loc} value={loc}>
                              {loc === '__CUSTOM__' ? '➕ Custom Location...' : loc}
                            </option>
                          ))}
                        </select>
                        {dmgModal.p === '__CUSTOM__' && (
                          <input
                            type="text"
                            value={dmgModal.customLoc || ''}
                            onChange={(e) => setDmgModal({ ...dmgModal, customLoc: e.target.value })}
                            placeholder="Enter custom checkpoint / location..."
                            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
                          />
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle / Consignment</label>
                        <input
                          type="text"
                          value={dmgModal.vehicleRef}
                          onChange={(e) => setDmgModal({ ...dmgModal, vehicleRef: e.target.value })}
                          placeholder="e.g. KL-11-BH-9821"
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* ROOT CAUSE TAXONOMY */}
                  <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      2. Root Cause Classification (ISO &amp; QA Audit)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {CAUSE_TAXONOMY.map((c) => {
                        const isSel = dmgModal.c === c.label;
                        return (
                          <div
                            key={c.id}
                            onClick={() => setDmgModal({ ...dmgModal, c: c.label })}
                            className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                              isSel
                                ? 'bg-rose-50 border-rose-300 ring-1 ring-rose-300 shadow-2xs'
                                : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="text-base leading-none">{c.icon}</span>
                              <div>
                                <p className={`text-xs font-bold ${isSel ? 'text-rose-900' : 'text-slate-800'}`}>
                                  {c.label}
                                </p>
                                <p className="text-[10px] text-slate-500 mt-0.5">{c.desc}</p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* SKU & QUANTITY */}
                  <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      3. Damaged Product &amp; Bi-Directional Calculator
                    </span>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Product</label>
                      <select
                        value={dmgModal.i}
                        onChange={(e) => {
                          const nSku = e.target.value;
                          const nIt = fgGodownData.items.find((x) => x.n === nSku);
                          const p = Number(nIt?.packSize || 12);
                          setDmgModal({ ...dmgModal, i: nSku, boxes: '1', q: String(p) });
                        }}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold bg-white text-slate-900"
                      >
                        {fgGodownData.items.map((x) => (
                          <option key={x.n} value={x.n}>
                            {x.n} · Avail: {fmtNum(x.stock)} units ({x.boxes} bx) · {x.c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-4 p-3 rounded-xl bg-rose-50/50 border border-rose-100">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Damaged Cartons (Boxes)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={dmgModal.boxes || ''}
                          onChange={(e) => {
                            const b = parseFloat(e.target.value) || 0;
                            setDmgModal({ ...dmgModal, boxes: e.target.value, q: String(+(b * packSz).toFixed(2)) });
                          }}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold font-mono bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Damaged Units (Bottles)</label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={dmgModal.q || ''}
                          onChange={(e) => {
                            const u = parseFloat(e.target.value) || 0;
                            setDmgModal({ ...dmgModal, q: e.target.value, boxes: String(packSz > 0 ? +(u / packSz).toFixed(2) : 0) });
                          }}
                          className={`w-full rounded-lg border px-3 py-2 text-sm font-bold font-mono bg-white ${
                            isSingleOverdrawn ? 'border-rose-500 text-rose-600' : 'border-slate-300'
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* DISPOSITION */}
                  <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      4. Stock Disposition Strategy
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {DISPOSITION_STRATEGIES.map((d) => (
                        <div
                          key={d.id}
                          onClick={() => setDmgModal({ ...dmgModal, t: d.id })}
                          className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                            dmgModal.t === d.id ? 'bg-slate-900 text-white border-slate-900 shadow-sm' : 'bg-white border-slate-200 text-slate-800'
                          }`}
                        >
                          <p className="text-xs font-bold">{d.label}</p>
                          <p className={`text-[10px] mt-0.5 ${dmgModal.t === d.id ? 'text-slate-300' : 'text-slate-500'}`}>
                            {d.desc}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* RIGHT TELEMETRY INSPECTOR PANEL CONTAINER */}
                <div className="inspector-panel-container xl:col-span-5 2xl:col-span-6 w-full max-w-[800px] 2xl:max-w-[50vw] flex-1 flex-grow min-w-0 xl:overflow-y-auto p-6 space-y-4 bg-white border-t xl:border-t-0 xl:border-l border-slate-200">
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200/80 space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 block">Total Scrap Loss</span>
                    <div className="text-3xl font-black text-rose-700 font-mono">
                      ₹{fmtNum(singleLossValue)}
                    </div>
                    <div className="text-xs text-slate-600">
                      −{fmtNum(enteredUnits)} units ({enteredBoxes} Boxes) @ ₹{unitRate}/unit
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Stock Simulation</span>
                    <div className="flex justify-between py-1 border-b border-slate-200">
                      <span>Current Closing:</span>
                      <span className="font-mono font-bold">{fmtNum(curStock)} u</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200 text-rose-600">
                      <span>Deduction:</span>
                      <span className="font-mono font-bold">−{fmtNum(enteredUnits)} u</span>
                    </div>
                    <div className="flex justify-between py-1 font-bold">
                      <span>Projected Net:</span>
                      <span className={`font-mono ${projectedStock <= 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                        {fmtNum(Math.max(0, projectedStock))} u ({projectedBoxes} bx)
                      </span>
                    </div>
                  </div>

                  {isSingleOverdrawn && (
                    <div className="p-3 rounded-lg bg-rose-100 border border-rose-300 text-rose-900 text-xs font-bold">
                      {NEGATIVE_STOCK_ERROR}
                    </div>
                  )}
                </div>
              </div>

              {/* FOOTER BAR */}
              <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
                <span className="text-xs text-slate-600">
                  Deducting −<strong className="text-rose-700">{fmtNum(enteredUnits)} units</strong> (₹{fmtNum(singleLossValue)}) from FG closing stock.
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDmgModal({ ...dmgModal, open: false })}
                    className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className={`px-5 py-2 rounded-lg text-white text-xs font-semibold cursor-pointer ${
                      canSubmit ? 'bg-rose-600 hover:bg-rose-700' : 'bg-slate-300 cursor-not-allowed'
                    }`}
                  >
                    Confirm &amp; Record Damage
                  </button>
                </div>
              </div>
            </form>
          </div>
        );
      })()}

      {/* SMART MOVEMENT MODAL */}
      {movementModal.open && (() => {
        const it = fgGodownData.items.find((x) => x.n === movementModal.i) || fgGodownData.items[0];
        const pk = Number(it?.packSize || 12);
        const qVal = parseFloat(movementModal.q || 0) || 0;
        const curStock = Number(it?.stock || 0);
        const isOver = movementModal.tp === 'out' && qVal > curStock;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs">
            <form
              onSubmit={handleSaveMovement}
              className="w-full max-w-xl bg-white rounded-2xl border border-slate-200/90 shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Plus className="w-5 h-5 text-[#0F3460]" />
                  <span>Post Stock Movement (+In / −Out)</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setMovementModal({ ...movementModal, open: false })}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {movementModal.error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                  {movementModal.error}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Movement Type</label>
                  <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setMovementModal({ ...movementModal, tp: 'in' })}
                      className={`py-1.5 text-xs font-bold rounded-md transition-colors ${
                        movementModal.tp === 'in' ? 'bg-[#0F3460] text-white shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      +Inward (+In)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMovementModal({ ...movementModal, tp: 'out' })}
                      className={`py-1.5 text-xs font-bold rounded-md transition-colors ${
                        movementModal.tp === 'out' ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      −Dispatch (−Out)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={movementModal.d}
                    onChange={(e) => setMovementModal({ ...movementModal, d: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Finished Good SKU</label>
                <select
                  value={movementModal.i}
                  onChange={(e) => {
                    const nSku = e.target.value;
                    const nIt = fgGodownData.items.find((x) => x.n === nSku);
                    const p = Number(nIt?.packSize || 12);
                    setMovementModal({ ...movementModal, i: nSku, boxes: '2', q: String(p * 2) });
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold bg-white"
                >
                  {fgGodownData.items.map((x) => (
                    <option key={x.n} value={x.n}>
                      {x.n} · Avail: {fmtNum(x.stock)} u ({x.boxes} bx) · {x.c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Cartons (Boxes)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={movementModal.boxes || ''}
                    onChange={(e) => {
                      const b = parseFloat(e.target.value) || 0;
                      setMovementModal({ ...movementModal, boxes: e.target.value, q: String(+(b * pk).toFixed(2)) });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold font-mono bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Quantity (Units)</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={movementModal.q || ''}
                    onChange={(e) => {
                      const u = parseFloat(e.target.value) || 0;
                      setMovementModal({ ...movementModal, q: e.target.value, boxes: String(pk > 0 ? +(u / pk).toFixed(2) : 0) });
                    }}
                    className={`w-full rounded-lg border px-3 py-1.5 text-xs font-bold font-mono bg-white ${
                      isOver ? 'border-rose-500 text-rose-600' : 'border-slate-300'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Destination / Source Party</label>
                <input
                  type="text"
                  value={movementModal.p}
                  onChange={(e) => setMovementModal({ ...movementModal, p: e.target.value })}
                  placeholder="e.g. FACTORY PRODUCTION, MALAPPURAM GODOWN, NESTO HYPERMARKET"
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs bg-white"
                />
              </div>

              {isOver && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-black flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{NEGATIVE_STOCK_ERROR}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setMovementModal({ ...movementModal, open: false })}
                  className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={qVal <= 0 || isOver}
                  className={`px-5 py-2 rounded-lg text-white text-xs font-bold cursor-pointer ${
                    qVal > 0 && !isOver ? 'bg-[#0F3460] hover:bg-[#0B2545]' : 'bg-slate-300 cursor-not-allowed'
                  }`}
                >
                  Confirm Movement
                </button>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
}
