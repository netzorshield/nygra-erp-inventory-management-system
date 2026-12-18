import React, { useState, useMemo } from 'react';
import {
  ShoppingCart,
  Search,
  Plus,
  Download,
  Truck,
  CheckCircle2,
  Clock,
  FileText,
  ArrowRight,
  Sparkles,
  AlertTriangle,
  PackageCheck,
  Calendar,
  Phone,
  FlaskConical,
  ClipboardCheck,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { CHEMICAL_VENDORS } from '../data/nygraGodownRegistersData.js';
import { canExportCsv } from '../utils/granularPermissions.js';
import { downloadCsvChunked } from '../utils/secureExportUtils.js';

const fmtNum = (v, dec = 2) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '0';
  const n = Number(v);
  if (Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: dec });
};

const fmtCurrency = (v) => `₹${Math.round(Number(v || 0)).toLocaleString('en-IN')}`;

const fmtCurrencyCompact = (v) => {
  const n = Number(v || 0);
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
};

const PO_STAGES = ['Draft', 'Ordered', 'In Transit', 'Received'];

const getStageIndex = (status) => {
  const idx = PO_STAGES.indexOf(status);
  return idx >= 0 ? idx : 1;
};

const STATUS_STYLE = {
  Draft: { pill: 'bg-slate-100 text-slate-700 border-slate-200', dot: 'bg-slate-400' },
  Ordered: { pill: 'bg-amber-50 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  'In Transit': { pill: 'bg-sky-50 text-sky-800 border-sky-200', dot: 'bg-sky-500' },
  Received: { pill: 'bg-emerald-50 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' }
};

const NEXT_ACTION_LABEL = {
  Draft: 'Send Order',
  Ordered: 'Mark In Transit',
  'In Transit': 'Receive & Credit'
};

function getEtaUrgency(etaStr, status) {
  if (!etaStr || status === 'Received') return null;
  const today = new Date().toISOString().slice(0, 10);
  if (etaStr < today) return { type: 'overdue', label: 'Overdue' };
  const diffDays = Math.round((new Date(etaStr) - new Date(today)) / 86400000);
  if (diffDays <= 2) return { type: 'soon', label: diffDays === 0 ? 'Due Today' : `Due in ${diffDays}d` };
  return null;
}

export function ChemicalVendorsAndPosView({
  pos = [],
  chemItems = [],
  vendors = CHEMICAL_VENDORS,
  approvedRequests = [],
  currentUser = null,
  onOpenNewPo,
  onViewPo,
  onAdvancePo
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [advancingPoNo, setAdvancingPoNo] = useState('');
  const [showAllSmartQueue, setShowAllSmartQueue] = useState(false);

  // Quick lookup for vendor phone numbers from live vendor directory
  const vendorPhoneMap = useMemo(() => {
    const map = new Map();
    (vendors || []).forEach((v) => {
      if (v?.vendor && v?.phone && !map.has(v.vendor.toLowerCase())) {
        map.set(v.vendor.toLowerCase(), v.phone);
      }
    });
    return map;
  }, [vendors]);

  // Normalize POs with total value, stage index, vendor phone, and ETA urgency
  const normalizedPos = useMemo(() => {
    return (pos || [])
      .map((po) => {
        const qty = Number(po.q || 0);
        const rate = Number(po.p || 0);
        const totalValue = Math.round(qty * rate);
        const status = po.s || 'Ordered';
        return {
          ...po,
          qty,
          rate,
          totalValue,
          status,
          stageIdx: getStageIndex(status),
          vendorPhone: vendorPhoneMap.get(String(po.v || '').toLowerCase()) || '',
          etaUrgency: getEtaUrgency(po.eta, status)
        };
      })
      .sort((a, b) => String(b.d || '').localeCompare(String(a.d || '')) || String(b.no).localeCompare(String(a.no)));
  }, [pos, vendorPhoneMap]);

  // Smart Summary Metrics + Smart Actionable Reorder Suggestions
  const summary = useMemo(() => {
    const counts = { ALL: normalizedPos.length, Draft: 0, Ordered: 0, 'In Transit': 0, Received: 0 };
    let openCount = 0;
    let openValue = 0;
    let dueSoonOrOverdue = 0;
    let receivedCount = 0;
    let receivedValue = 0;
    const openMaterials = new Set();

    normalizedPos.forEach((po) => {
      if (counts[po.status] !== undefined) counts[po.status] += 1;
      if (po.status === 'Received') {
        receivedCount += 1;
        receivedValue += po.totalValue;
      } else {
        openCount += 1;
        openValue += po.totalValue;
        openMaterials.add(String(po.m || '').toLowerCase());
        if (po.etaUrgency) dueSoonOrOverdue += 1;
      }
    });

    // Smart Queue: Approved PRs first, then uncovered Critical stock items
    const smartSuggestions = [];
    const seenMat = new Set();

    (approvedRequests || []).forEach((pr) => {
      const key = String(pr.item_name || '').toLowerCase();
      seenMat.add(key);
      smartSuggestions.push({
        key: `pr-${pr.id}`,
        kind: 'approved_pr',
        material: pr.item_name,
        qty: Math.max(1, Number(pr.requested_qty || 250)),
        uom: pr.uom || 'KG',
        meta: `Approved PR · ${pr.requested_by_name}`
      });
    });

    (chemItems || [])
      .filter((it) => it.status === 'Critical' && !openMaterials.has(String(it.n || '').toLowerCase()))
      .sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0))
      .forEach((it) => {
        const key = String(it.n || '').toLowerCase();
        if (seenMat.has(key)) return;
        seenMat.add(key);
        smartSuggestions.push({
          key: `crit-${it.n}`,
          kind: 'critical',
          material: it.n,
          qty: Math.max(Number(it.sugOrder || 0), 250),
          uom: it.u || 'KG',
          meta: `Critical · ${fmtNum(it.stock, 1)} ${it.u || 'KG'} left`
        });
      });

    return {
      counts,
      openCount,
      openValue,
      dueSoonOrOverdue,
      receivedCount,
      receivedValue,
      smartSuggestions
    };
  }, [normalizedPos, approvedRequests, chemItems]);

  const filteredPos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return normalizedPos.filter((po) => {
      if (statusFilter !== 'ALL' && po.status !== statusFilter) return false;
      if (q && !`${po.no} ${po.v} ${po.m} ${po.d} ${po.eta} ${po.status}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [normalizedPos, statusFilter, searchQuery]);

  const handleTriggerAdvance = async (po) => {
    if (!onAdvancePo || advancingPoNo) return;
    setAdvancingPoNo(po.no);
    try {
      await onAdvancePo(po);
    } finally {
      setAdvancingPoNo('');
    }
  };

  const handleExportCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const headers = ['PO Number', 'Order Date', 'ETA', 'Supplier', 'Chemical Material', 'Quantity', 'UOM', 'Rate (INR)', 'Total Value (INR)', 'Status'];
    const rows = filteredPos.map((po) => [po.no, po.d, po.eta, po.v, po.m, po.qty, po.u || 'KG', po.rate, po.totalValue, po.status]);
    downloadCsvChunked(`NYGRA_Chemical_POs_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const visibleSuggestions = showAllSmartQueue
    ? summary.smartSuggestions
    : summary.smartSuggestions.slice(0, 4);

  return (
    <div className="space-y-4 sm:space-y-5 max-w-6xl mx-auto pb-10">
      {/* 1. CLEAN HEADER + 3 SMART METRICS */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#0F3460] text-white flex items-center justify-center shrink-0 shadow-xs">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight">
                Chemical POs
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Raise, track, and receive chemical purchase orders with automatic stock crediting.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canExportCsv(currentUser) && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                title="Export Chemical POs CSV"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
            )}
            {onOpenNewPo && (
              <button
                type="button"
                onClick={() => onOpenNewPo()}
                className="px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create PO</span>
              </button>
            )}
          </div>
        </div>

        {/* 3 Focused KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl p-4 bg-slate-50/90 border border-slate-200/80 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-500">Active Orders</div>
              <div className="text-2xl font-black text-slate-900 font-mono mt-0.5">{summary.openCount}</div>
              <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                {fmtCurrencyCompact(summary.openValue)} open value
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200/80 text-sky-700 flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
          </div>

          <div
            className={`rounded-xl p-4 border flex items-center justify-between ${
              summary.dueSoonOrOverdue > 0
                ? 'bg-amber-50/70 border-amber-200/80'
                : 'bg-slate-50/90 border-slate-200/80'
            }`}
          >
            <div>
              <div className={`text-[11px] font-bold ${summary.dueSoonOrOverdue > 0 ? 'text-amber-900' : 'text-slate-500'}`}>
                Arriving Soon / Overdue
              </div>
              <div className={`text-2xl font-black font-mono mt-0.5 ${summary.dueSoonOrOverdue > 0 ? 'text-amber-900' : 'text-slate-900'}`}>
                {summary.dueSoonOrOverdue}
              </div>
              <div className={`text-[11px] font-semibold mt-0.5 ${summary.dueSoonOrOverdue > 0 ? 'text-amber-700' : 'text-slate-500'}`}>
                {summary.dueSoonOrOverdue > 0 ? 'Needs delivery follow-up' : 'All deliveries on schedule'}
              </div>
            </div>
            <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${
              summary.dueSoonOrOverdue > 0
                ? 'bg-amber-100 border-amber-200 text-amber-800'
                : 'bg-white border-slate-200 text-slate-500'
            }`}>
              <Clock className="w-5 h-5" />
            </div>
          </div>

          <div className="rounded-xl p-4 bg-emerald-50/60 border border-emerald-200/80 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-emerald-800">Received &amp; Credited</div>
              <div className="text-2xl font-black text-emerald-950 font-mono mt-0.5">{summary.receivedCount}</div>
              <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                {fmtCurrencyCompact(summary.receivedValue)} stocked
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-100 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* 2. SMART "READY TO ORDER" STRIP (APPROVED PRs + UNCOVERED CRITICAL ITEMS) */}
      {summary.smartSuggestions.length > 0 && onOpenNewPo && (
        <div className="bg-white rounded-2xl border border-blue-200/90 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-[#EFF6FF] border border-blue-200 text-[#0F3460] flex items-center justify-center">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              <div>
                <h3 className="text-xs sm:text-sm font-black text-slate-900">
                  Smart Quick-Order Suggestions ({summary.smartSuggestions.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  1-click PO creation for approved purchase requests and uncovered critical chemical shortages.
                </p>
              </div>
            </div>
            {summary.smartSuggestions.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAllSmartQueue((p) => !p)}
                className="text-[11px] font-bold text-[#0F3460] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{showAllSmartQueue ? 'Show less' : `Show all ${summary.smartSuggestions.length}`}</span>
                {showAllSmartQueue ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {visibleSuggestions.map((s) => {
              const isPr = s.kind === 'approved_pr';
              return (
                <div
                  key={s.key}
                  className={`rounded-xl p-3 border flex flex-col justify-between gap-2.5 ${
                    isPr
                      ? 'bg-emerald-50/50 border-emerald-200/90'
                      : 'bg-rose-50/40 border-rose-200/80'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      {isPr ? (
                        <ClipboardCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      )}
                      <span className={`text-[10px] font-black uppercase tracking-wider ${isPr ? 'text-emerald-800' : 'text-rose-700'}`}>
                        {isPr ? 'Approved PR' : 'Critical Stock'}
                      </span>
                    </div>
                    <div className="text-xs font-extrabold text-slate-900 mt-1 line-clamp-1" title={s.material}>
                      {s.material}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{s.meta}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenNewPo(s.material, s.qty)}
                    className={`w-full py-1.5 px-2.5 rounded-lg text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                      isPr ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-[#0F3460] hover:bg-[#0B2545]'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Order {fmtNum(s.qty, 0)} {s.uom}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. SIMPLE & SMART PO LEDGER */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Filter Pills + Single Search */}
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80">
            {['ALL', ...PO_STAGES].map((stage) => {
              const active = statusFilter === stage;
              return (
                <button
                  key={stage}
                  type="button"
                  onClick={() => setStatusFilter(stage)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    active ? 'bg-[#0F3460] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{stage === 'ALL' ? 'All' : stage}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] font-black ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                    }`}
                  >
                    {summary.counts[stage] || 0}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search PO #, material, supplier..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0F3460] focus:outline-none pl-8 pr-3 py-1.5 text-xs font-semibold text-slate-900"
            />
          </div>
        </div>

        {/* Clean 5-Column PO Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-3 px-4 sm:px-5 whitespace-nowrap">PO &amp; ETA</th>
                <th className="py-3 px-4 min-w-[220px]">Chemical &amp; Supplier</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Order &amp; Value</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredPos.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 px-4 text-center text-xs font-semibold text-slate-400">
                    No chemical purchase orders match your filter.
                  </td>
                </tr>
              ) : (
                filteredPos.map((po) => {
                  const st = STATUS_STYLE[po.status] || STATUS_STYLE.Ordered;
                  const nextAction = NEXT_ACTION_LABEL[po.status];
                  const isBusy = advancingPoNo === po.no;
                  const isFinalStep = po.status === 'In Transit';

                  return (
                    <tr key={po.no} className="hover:bg-slate-50/80 transition-colors">
                      {/* PO Number, Date & Smart ETA Badge */}
                      <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap">
                        <div className="font-mono font-black text-[#0F3460]">{po.no}</div>
                        <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400 mt-0.5">
                          <Calendar className="w-3 h-3" />
                          <span>{po.d}</span>
                          {po.eta && <span>→ {po.eta}</span>}
                        </div>
                        {po.etaUrgency && (
                          <span
                            className={`inline-block mt-1 px-1.5 py-0.2 rounded text-[9px] font-black ${
                              po.etaUrgency.type === 'overdue'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {po.etaUrgency.label}
                          </span>
                        )}
                      </td>

                      {/* Chemical Material & Supplier (+ 1-click Call) */}
                      <td className="py-3.5 px-4">
                        <div className="font-extrabold text-slate-900 text-xs sm:text-sm">{po.m}</div>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-700">{po.v}</span>
                          {po.vendorPhone && (
                            <a
                              href={`tel:${po.vendorPhone.replace(/\s+/g, '')}`}
                              className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-mono text-[10px] font-bold"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{po.vendorPhone}</span>
                            </a>
                          )}
                        </div>
                      </td>

                      {/* Order Value & Qty */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono">
                        <div className="font-black text-slate-900 text-xs sm:text-sm">{fmtCurrency(po.totalValue)}</div>
                        <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
                          {fmtNum(po.qty, 2)} {po.u || 'KG'} @ ₹{fmtNum(po.rate, 2)}
                        </div>
                      </td>

                      {/* Status Badge + Sleek 4-Step Progress Bar */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${st.pill}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                          <span>{po.status}</span>
                        </span>
                        <div className="flex items-center gap-1 mt-1.5">
                          {PO_STAGES.map((sName, i) => (
                            <span
                              key={sName}
                              title={sName}
                              className={`h-1.5 rounded-full ${i <= po.stageIdx ? 'w-4 bg-[#0F3460]' : 'w-2 bg-slate-200'}`}
                            />
                          ))}
                        </div>
                      </td>

                      {/* Clean 1-Click Next Action + Slip */}
                      <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {onViewPo && (
                            <button
                              type="button"
                              onClick={() => onViewPo(po)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Slip</span>
                            </button>
                          )}
                          {nextAction && onAdvancePo ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleTriggerAdvance(po)}
                              className={`px-3 py-1.5 rounded-lg text-white text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-60 ${
                                isFinalStep
                                  ? 'bg-emerald-600 hover:bg-emerald-700'
                                  : 'bg-[#0F3460] hover:bg-[#0B2545]'
                              }`}
                            >
                              {isFinalStep ? <PackageCheck className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                              <span>{isBusy ? 'Saving...' : nextAction}</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-black">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Credited</span>
                            </span>
                          )}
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
    </div>
  );
}

export default ChemicalVendorsAndPosView;
