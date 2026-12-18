import React, { useState, useMemo } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  AlertOctagon,
  Search,
  Plus,
  Download,
  Box,
  Truck,
  RotateCcw,
  CheckCircle2,
  FileText,
  X,
  Check,
  Calculator,
  ClipboardList,
  Scale,
  Package,
  Layers,
  ArrowDownLeft
} from 'lucide-react';
import {
  computeFgGodownData,
  fmtNum,
  CAUSE_TAXONOMY,
  DISPOSITION_STRATEGIES,
  GODOWN_LOCATIONS
} from '../data/fgGodownDataUtils.js';
import { HierarchicalFgSkuPicker } from './HierarchicalFgSkuPicker.jsx';
import { NEGATIVE_STOCK_ERROR, isNegativeStockDeduction } from '../utils/stockValidation.js';
import { canExportCsv } from '../utils/granularPermissions.js';
import { downloadCsvChunked } from '../utils/secureExportUtils.js';

export default function LogFgDamageView({
  godownOps = [],
  fgCatalog = [],
  fgBrands = [],
  stockThresholds = [],
  currentUser = {},
  channelCatalog = [],
  onAddGodownOp,
  onDeleteGodownOp,
  onRefresh
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [causeFilter, setCauseFilter] = useState('All');
  const [bannerMsg, setBannerMsg] = useState('');
  const [showQuickLogger, setShowQuickLogger] = useState(true);

  // Quick inline form state
  const [quickForm, setQuickForm] = useState({
    d: new Date().toISOString().slice(0, 10),
    i: '',
    boxes: '1',
    q: '12',
    p: 'Main Wayanad Central Godown',
    customLoc: '',
    c: 'In-Storage Stacking Collapse / Carton Crush',
    t: '100% Complete Scrap & Write-off',
    vehicleRef: '',
    notes: '',
    error: ''
  });

  // Advance Smart 90vw × 90vh Damage Modal state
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

  // Set default product for quick form once items load
  React.useEffect(() => {
    if (!quickForm.i && fgGodownData.items.length > 0) {
      const first = fgGodownData.items[0];
      const pk = Number(first.packSize || 12);
      setQuickForm((p) => ({ ...p, i: first.n, boxes: '1', q: String(pk) }));
    }
  }, [fgGodownData.items, quickForm.i]);

  // Selected item telemetry for inline quick form
  const selectedQuickItem = useMemo(() => {
    return fgGodownData.items.find((x) => x.n === quickForm.i) || fgGodownData.items[0];
  }, [fgGodownData.items, quickForm.i]);

  const quickPackSz = Number(selectedQuickItem?.packSize || 12);
  const quickUnitRate = Number(selectedQuickItem?.unitPrice || 165);
  const quickCurStock = Number(selectedQuickItem?.stock || 0);
  const quickCurBoxes = quickPackSz > 0 ? +(quickCurStock / quickPackSz).toFixed(1) : 0;
  const quickEnteredUnits = parseFloat(quickForm.q || 0) || 0;
  const quickEnteredBoxes = quickPackSz > 0 ? +(quickEnteredUnits / quickPackSz).toFixed(2) : 0;
  const isQuickOverdrawn = quickEnteredUnits > quickCurStock;
  const quickLossValue = Math.round(quickEnteredUnits * quickUnitRate);

  // Filtered damage records
  const filteredDamages = useMemo(() => {
    return fgGodownData.damages.filter((d) => {
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const matchName = (d.i || '').toLowerCase().includes(q);
        const matchRef = (d.r || '').toLowerCase().includes(q);
        const matchLoc = (d.p || '').toLowerCase().includes(q);
        const matchCause = (d.c || '').toLowerCase().includes(q);
        if (!matchName && !matchRef && !matchLoc && !matchCause) return false;
      }
      if (causeFilter !== 'All') {
        if (!(d.c || '').toLowerCase().includes(causeFilter.toLowerCase())) return false;
      }
      return true;
    });
  }, [fgGodownData.damages, searchQuery, causeFilter]);

  // Root cause loss breakdown
  const causeBreakdown = useMemo(() => {
    const map = new Map();
    fgGodownData.damages.forEach((d) => {
      const cLabel = d.c || 'Unspecified';
      const qVal = Number(d.q || 0);
      const prVal = Number(d.pr || 0);
      if (!map.has(cLabel)) {
        map.set(cLabel, { cause: cLabel, count: 0, units: 0, loss: 0 });
      }
      const rec = map.get(cLabel);
      rec.count += 1;
      rec.units += qVal;
      rec.loss += prVal;
    });
    return Array.from(map.values()).sort((a, b) => b.loss - a.loss);
  }, [fgGodownData.damages]);

  const handleOpenAdvanceDamageModal = (skuName) => {
    const it = fgGodownData.items.find((x) => x.n === skuName) || selectedQuickItem || fgGodownData.items[0];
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

  const handleQuickSubmit = async (e) => {
    e.preventDefault();
    if (!quickForm.i || quickEnteredUnits <= 0) {
      setQuickForm((p) => ({ ...p, error: 'Please enter a valid damaged quantity.' }));
      return;
    }
    if (isQuickOverdrawn) {
      setQuickForm((p) => ({
        ...p,
        error: NEGATIVE_STOCK_ERROR
      }));
      return;
    }

    const resolvedLoc = quickForm.p === '__CUSTOM__' ? (quickForm.customLoc || 'Custom Location').trim() : quickForm.p;
    const refCode = `DMG-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    try {
      if (onAddGodownOp) {
        await onAddGodownOp({
          k: 'dmg',
          m: 'fg',
          d: quickForm.d,
          i: quickForm.i,
          q: quickEnteredUnits,
          p: resolvedLoc,
          r: quickForm.vehicleRef ? `${refCode} (${quickForm.vehicleRef})` : refCode,
          pr: quickLossValue,
          c: quickForm.c,
          t: quickForm.t,
          s: 'Deducted from Net Stock',
          by_role: currentUser?.role_title || 'Main Godown Staff',
          by_user: currentUser?.full_name || 'Manoj K. P.'
        });
      }
    } catch (err) {
      setQuickForm((p) => ({ ...p, error: err?.message || NEGATIVE_STOCK_ERROR }));
      return;
    }

    notify(`✅ Logged Finished Goods Damage ${refCode}: −${fmtNum(quickEnteredUnits)} units (${quickEnteredBoxes} Boxes · ₹${fmtNum(quickLossValue)}) deducted from Net Closing Stock.`);
    setQuickForm((p) => ({
      ...p,
      q: String(quickPackSz),
      boxes: '1',
      vehicleRef: '',
      notes: '',
      error: ''
    }));
    if (onRefresh) onRefresh();
  };

  const handleAdvanceModalSave = async (e) => {
    if (e) e.preventDefault();
    const resolvedLoc = dmgModal.p === '__CUSTOM__' ? (dmgModal.customLoc || 'Custom Location').trim() : dmgModal.p;
    const it = fgGodownData.items.find((x) => x.n === dmgModal.i) || fgGodownData.items[0];
    const enteredUnits = parseFloat(dmgModal.q || 0) || 0;

    if (!dmgModal.i || enteredUnits <= 0) {
      setDmgModal((p) => ({ ...p, error: 'Please select an item and enter damaged quantity.' }));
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
    if (onRefresh) onRefresh();
  };

  const handleExportCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const headers = ['Incident Ref', 'Date', 'Product', 'Damaged Units', 'Damaged Boxes', 'Location', 'Failure Cause', 'Disposition Action', 'Loss Valuation (INR)', 'Auditor', 'Role'];
    const rows = filteredDamages.map((d) => {
      const it = fgGodownData.items.find((x) => x.n === d.i);
      const pk = Number(it?.packSize || 12);
      const qVal = Number(d.q || 0);
      const bxVal = pk > 0 ? +(qVal / pk).toFixed(1) : 0;
      const lossVal = Number(d.pr) > 0 ? Number(d.pr) : Math.round(qVal * Number(it?.unitPrice || 165));
      return [
        d.r || d.id || '',
        d.d || '',
        d.i || '',
        qVal,
        bxVal,
        d.p || '',
        d.c || '',
        d.t || '',
        lossVal,
        d.by_user || '',
        d.by_role || ''
      ];
    });
    downloadCsvChunked(`NYGRA_FG_Damage_Audit_Register_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    notify('Exported Finished Goods Damage & Breakage Register (CSV).');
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
            <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  Log Finished Goods Damage &amp; Breakage Hub
                </h2>
                <span className="px-2.5 py-0.5 rounded-md bg-rose-50 border border-rose-200/80 text-rose-700 text-[10px] font-bold">
                  Central QA Audit Register
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                  Zero-Overdraw Protected
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 max-w-3xl leading-relaxed">
                Record and audit physical stock wastage, in-transit leaks, carton crushes, and quality defects. All damage entries automatically deduct units from Net Closing FG Stock and record financial write-offs.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenAdvanceDamageModal()}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Open 90% Advance Smart Modal</span>
            </button>
            {canExportCsv(currentUser) && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                title="Download Damage Log CSV"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 TELEMETRY METRIC CARDS */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
              <span>Total Damage Logs</span>
              <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 font-mono mt-1">
              {fgGodownData.damages.length}
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">Audited &amp; deducted records</p>
          </div>

          <div className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-rose-600 flex items-center justify-between">
              <span>Net Units Written Off</span>
              <Package className="w-3.5 h-3.5 text-rose-600" />
            </div>
            <div className="text-2xl font-black text-rose-600 font-mono mt-1">
              −{fmtNum(fgGodownData.totDamagedUnits || fgGodownData.totDmg)}
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">Deducted from FG physical stock</p>
          </div>

          <div className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600 flex items-center justify-between">
              <span>Master Cartons Lost</span>
              <Box className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <div className="text-2xl font-black text-amber-700 font-mono mt-1">
              −{fmtNum(fgGodownData.totDamagedBoxes || 0)} <span className="text-xs font-normal text-slate-500">Boxes</span>
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">Corrugated outer cases</p>
          </div>

          <div className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700 flex items-center justify-between">
              <span>Total Financial Loss</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-mono">
                ₹ INR
              </span>
            </div>
            <div className="text-2xl font-black text-rose-700 font-mono mt-1">
              ₹{fmtNum(fgGodownData.totDamagedLoss || 0)}
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">CFO scrap &amp; breakage valuation</p>
          </div>
        </div>
      </div>

      {/* INLINE QUICK DAMAGE LOGGER CARD */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
              ⚡
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Quick Damage &amp; Breakage Deduction Form
              </h3>
              <p className="text-[11px] text-slate-500">
                Log a quick damage incident directly from this page without opening the full modal.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowQuickLogger(!showQuickLogger)}
            className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            {showQuickLogger ? 'Collapse ▲' : 'Expand Form ▼'}
          </button>
        </div>

        {showQuickLogger && (
          <form onSubmit={handleQuickSubmit} className="space-y-4 pt-1">
            {quickForm.error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{quickForm.error}</span>
              </div>
            )}

            {/* HIERARCHICAL BRAND -> CATEGORY -> SKU PICKER WITH REAL-TIME STOCK */}
            <HierarchicalFgSkuPicker
              items={fgGodownData.items}
              selectedSkuName={quickForm.i}
              movementType="dmg"
              compact
              maxListHeightClass="max-h-48"
              onSelectSku={(newSku, it) => {
                const pk = Number(it?.packSize || 12);
                setQuickForm((prev) => ({
                  ...prev,
                  i: newSku,
                  boxes: '1',
                  q: String(pk),
                  error: ''
                }));
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              {/* DATE */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Incident Date</label>
                <input
                  type="date"
                  value={quickForm.d}
                  onChange={(e) => setQuickForm({ ...quickForm, d: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs bg-white font-medium"
                />
              </div>

              {/* SELECTED SKU READOUT */}
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Selected Finished Good SKU
                </label>
                <div className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-900 bg-slate-50 truncate" title={quickForm.i}>
                  {quickForm.i || 'Select SKU above'}
                </div>
              </div>

              {/* CARTONS / BOXES */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Damaged Boxes
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={quickForm.boxes || ''}
                  onChange={(e) => {
                    const bx = parseFloat(e.target.value) || 0;
                    setQuickForm({
                      ...quickForm,
                      boxes: e.target.value,
                      q: String(+(bx * quickPackSz).toFixed(2)),
                      error: ''
                    });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold font-mono bg-white"
                  placeholder="1"
                />
              </div>

              {/* UNITS */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Damaged Units
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={quickForm.q || ''}
                  onChange={(e) => {
                    const u = parseFloat(e.target.value) || 0;
                    const bx = quickPackSz > 0 ? +(u / quickPackSz).toFixed(2) : 0;
                    setQuickForm({
                      ...quickForm,
                      q: e.target.value,
                      boxes: String(bx),
                      error: ''
                    });
                  }}
                  className={`w-full rounded-lg border px-3 py-1.5 text-xs font-bold font-mono bg-white ${
                    isQuickOverdrawn ? 'border-rose-500 text-rose-600' : 'border-slate-300'
                  }`}
                  placeholder="12"
                />
              </div>

              {/* ACTION SUBMIT BUTTON */}
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={quickEnteredUnits <= 0 || isQuickOverdrawn}
                  className={`w-full py-2 rounded-lg text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer ${
                    quickEnteredUnits > 0 && !isQuickOverdrawn
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-slate-300 cursor-not-allowed'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Deduct Stock</span>
                </button>
              </div>
            </div>

            {/* SECONDARY ROW: CAUSE & DISPOSITION & LOCATION */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Root Cause Classification
                </label>
                <select
                  value={quickForm.c}
                  onChange={(e) => setQuickForm({ ...quickForm, c: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs bg-white text-slate-800"
                >
                  {CAUSE_TAXONOMY.map((c) => (
                    <option key={c.id} value={c.label}>
                      {c.icon} {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Stock Disposition Action
                </label>
                <select
                  value={quickForm.t}
                  onChange={(e) => setQuickForm({ ...quickForm, t: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs bg-white text-slate-800"
                >
                  {DISPOSITION_STRATEGIES.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Inspection Checkpoint / Location
                </label>
                <select
                  value={quickForm.p}
                  onChange={(e) => setQuickForm({ ...quickForm, p: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs bg-white text-slate-800"
                >
                  {GODOWN_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc === '__CUSTOM__' ? '➕ Custom Location...' : loc}
                    </option>
                  ))}
                </select>
                {quickForm.p === '__CUSTOM__' && (
                  <input
                    type="text"
                    value={quickForm.customLoc || ''}
                    onChange={(e) => setQuickForm({ ...quickForm, customLoc: e.target.value })}
                    placeholder="Enter custom location..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs bg-white text-slate-800"
                  />
                )}
              </div>
            </div>

            {/* LIVE SIMULATION FOOTER */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 pt-1">
              <div>
                Selected: <strong className="text-slate-900">{selectedQuickItem?.n}</strong> · Current Godown Stock:{' '}
                <strong className="text-slate-900 font-mono">{fmtNum(quickCurStock)} units</strong> ({quickCurBoxes} bx) · Loss Valuation:{' '}
                <strong className="text-rose-600 font-mono">₹{fmtNum(quickLossValue)}</strong>
              </div>
              {isQuickOverdrawn && (
                <div className="text-rose-600 font-bold flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{NEGATIVE_STOCK_ERROR}</span>
                </div>
              )}
            </div>
          </form>
        )}
      </div>

      {/* ROOT CAUSE BREAKDOWN PILLS */}
      {causeBreakdown.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Loss Distribution by Failure Root Cause:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {causeBreakdown.map((c) => (
              <div
                key={c.cause}
                onClick={() => setCauseFilter(causeFilter === c.cause ? 'All' : c.cause)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all flex items-center gap-2 ${
                  causeFilter === c.cause
                    ? 'bg-rose-50 border-rose-300 ring-1 ring-rose-400 text-rose-900'
                    : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700'
                }`}
              >
                <span>{c.cause}</span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200 font-bold text-rose-600">
                  −{c.units} u (₹{fmtNum(c.loss)})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* DAMAGE & BREAKAGE AUDIT REGISTER CARD */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              <span>Finished Goods Damage &amp; Breakage Audit Register ({fgGodownData.damages.length})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Comprehensive chronological log of all stock deductions, root causes, and scrap write-offs.
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleOpenAdvanceDamageModal()}
            className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Log FG Damage Incident</span>
          </button>
        </div>

        {/* SEARCH & CAUSE FILTER TOOLBAR */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by SKU, incident ref, location, or cause..."
              className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-xs font-medium focus:outline-hidden focus:border-[#0F3460] bg-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Cause Filter:</span>
            <select
              value={causeFilter}
              onChange={(e) => setCauseFilter(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold bg-white text-slate-700 focus:outline-hidden"
            >
              <option value="All">All Failure Causes</option>
              <option value="Transit">🚚 Transit Leakage / Puncture</option>
              <option value="Stacking">📦 Stacking Collapse / Crush</option>
              <option value="Cap">🧴 Cap / Induction Seal Breach</option>
              <option value="Label">🏷️ Label Defect / Peel</option>
              <option value="Factory">🏭 Factory Fill Defect</option>
              <option value="Drop">💥 Handling Drop &amp; Shatter</option>
              <option value="Moisture">🌧️ Moisture / Water Seepage</option>
              <option value="Expiry">⏳ Batch Expiry / Deterioration</option>
            </select>
          </div>
        </div>

        {/* AUDIT TABLE */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Ref &amp; Date</th>
                <th className="py-2.5 px-3">Finished Good Product</th>
                <th className="py-2.5 px-3 text-right">Damaged Qty</th>
                <th className="py-2.5 px-3">Location / Vehicle</th>
                <th className="py-2.5 px-3">Root Cause</th>
                <th className="py-2.5 px-3">Disposition Strategy</th>
                <th className="py-2.5 px-3 text-right">Loss (₹)</th>
                <th className="py-2.5 px-3">Auditor</th>
                <th className="py-2.5 px-2 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDamages.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No damage records found matching filter criteria.
                  </td>
                </tr>
              ) : (
                filteredDamages.map((d, idx) => {
                  const itObj = fgGodownData.items.find((x) => x.n === d.i);
                  const pk = Number(itObj?.packSize || 12);
                  const unitRate = Number(itObj?.unitPrice || 165);
                  const qtyVal = Number(d.q || 0);
                  const boxesVal = pk > 0 ? +(qtyVal / pk).toFixed(1) : 0;
                  const lossVal = Number(d.pr) > 0 ? Number(d.pr) : Math.round(qtyVal * unitRate);

                  return (
                    <tr key={d.id || idx} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="font-mono font-semibold text-slate-900 block">
                          {d.r || `DMG-${1001 + idx}`}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 block">{d.d}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-slate-900 block">{d.i}</span>
                        <span className="text-[10px] text-slate-400">
                          {itObj?.c || 'Finished Goods'} · Pack: {pk}/box
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <span className="font-mono font-bold text-rose-600 block">
                          −{fmtNum(qtyVal)} u
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          ({boxesVal} bx)
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="text-slate-800 font-medium block">{d.p}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          {d.c}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="text-slate-700 font-medium text-[11px] block">{d.t}</span>
                        <span className="text-[10px] text-slate-400">{d.s || 'Audited'}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        ₹{fmtNum(lossVal)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="text-slate-800 font-semibold block text-[11px]">
                          {d.by_user || 'Main Godown'}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {d.by_role || 'Staff'}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        {d._u && d.id && onDeleteGodownOp ? (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`Revert and cancel damage record ${d.r || d.id} (−${d.q} units for ${d.i})? This will restore closing stock.`)) return;
                              try {
                                await onDeleteGodownOp(d.id);
                                notify(`Reverted damage record ${d.r || d.id}. Stock restored.`);
                              } catch (err) {
                                notify(`❌ Revert failed: ${err?.message || 'Unable to reverse record'}`);
                              }
                            }}
                            className="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-bold cursor-pointer transition-colors"
                            title="Revert damage deduction"
                          >
                            Revert
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-300 font-mono">Audited</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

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
              onSubmit={handleAdvanceModalSave}
              className="w-[96vw] sm:w-[92vw] h-[94dvh] sm:h-[90dvh] max-w-[1440px] bg-white rounded-2xl border border-slate-200/90 shadow-2xl flex flex-col overflow-hidden"
            >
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
                      Enterprise Incident Voucher · Root Cause Classification, CFO loss valuation, and zero-overdraw protection.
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

              <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 overflow-y-auto xl:overflow-hidden">
                <div className="xl:col-span-7 2xl:col-span-6 min-w-0 xl:overflow-y-auto p-6 space-y-5 bg-[#F8FAFC]/70">
                  {dmgModal.error && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{dmgModal.error}</span>
                    </div>
                  )}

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
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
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

                  <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      3. Damaged Product &amp; Calculator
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
                            {x.n} · Avail: {fmtNum(x.stock)} units ({x.boxes} bx)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-4 p-3 rounded-xl bg-rose-50/50 border border-rose-100">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Damaged Boxes</label>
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
                        <label className="block text-xs font-bold text-slate-700 mb-1">Damaged Units</label>
                        <input
                          type="number"
                          step="any"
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
    </div>
  );
}
