import React, { useMemo, useState } from 'react';
import {
  ShoppingCart,
  Search,
  Plus,
  Download,
  Truck,
  CheckCircle2,
  Clock,
  ArrowRight,
  Sparkles,
  AlertTriangle,
  PackageCheck,
  Phone,
  X,
  Calendar,
  Package,
  ClipboardCheck,
  FileText,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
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

export const SEED_PACKING_POS = [
  {
    no: 'PO-PK-2026-201',
    d: '2026-11-12',
    v: 'PolyPack Kerala Plastics',
    m: 'Bottle - 1000 ML Phenyl Pet 26g',
    category: 'Bottles',
    q: 15000,
    u: 'NOS',
    p: 6.4,
    eta: '2026-11-19',
    s: 'In Transit'
  },
  {
    no: 'PO-PK-2026-202',
    d: '2026-11-13',
    v: 'Apex Corrugated Cartons Pvt Ltd',
    m: 'Outer Box - Nygra Plus Matic Liquid) 5 L * 4',
    category: 'Outer Boxes',
    q: 1200,
    u: 'NOS',
    p: 24.5,
    eta: '2026-11-20',
    s: 'Ordered'
  },
  {
    no: 'PO-PK-2026-203',
    d: '2026-11-14',
    v: 'Coimbatore Flexo Labels & Prints',
    m: 'Sticker - Perinna Phenyle Rose',
    category: 'Stickers',
    q: 25000,
    u: 'NOS',
    p: 1.15,
    eta: '2026-11-21',
    s: 'Ordered'
  },
  {
    no: 'PO-PK-2026-204',
    d: '2026-11-14',
    v: 'Kochi Polymer Pouches & Sacks',
    m: 'Pouch - Shilah Detergent Powder 500g',
    category: 'Pouches & Sacks',
    q: 450,
    u: 'KGS',
    p: 235,
    eta: '2026-11-22',
    s: 'Draft'
  },
  {
    no: 'PO-PK-2026-205',
    d: '2026-11-05',
    v: 'Malabar Closures & Caps Industries',
    m: '28 MM PCO Long Neck Cap',
    category: 'Caps',
    q: 30000,
    u: 'NOS',
    p: 0.95,
    eta: '2026-11-09',
    s: 'Received'
  }
];

const PACKING_CATEGORIES = ['Bottles', 'Caps', 'Outer Boxes', 'Pouches & Sacks', 'Sleeves', 'Stickers'];

export function PackingVendorsAndPosView({
  packingItems = [],
  packingVendors = [],
  godownOps = [],
  approvedRequests = [],
  currentUser = null,
  onAddGodownOp = null
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [advancingPoNo, setAdvancingPoNo] = useState('');
  const [showAllSmartQueue, setShowAllSmartQueue] = useState(false);
  const [viewPoSlip, setViewPoSlip] = useState(null);
  const [notice, setNotice] = useState(null);

  // Smart Packing PO Modal
  const [poModal, setPoModal] = useState({
    open: false,
    skuSearch: '',
    vendor: '',
    material: '',
    category: 'Bottles',
    uom: 'NOS',
    qty: 1000,
    unitPrice: 5,
    eta: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    status: 'Ordered',
    saving: false
  });

  const notify = (ok, text) => {
    setNotice({ ok, text });
    setTimeout(() => setNotice(null), 4500);
  };

  // Vendor phone & unique vendor list lookup
  const { vendorPhoneMap, uniqueVendorNames } = useMemo(() => {
    const map = new Map();
    const names = new Set();
    (packingVendors || []).forEach((v) => {
      if (v?.vendor) {
        names.add(v.vendor);
        if (v.phone && !map.has(v.vendor.toLowerCase())) {
          map.set(v.vendor.toLowerCase(), v.phone);
        }
      }
    });
    return { vendorPhoneMap: map, uniqueVendorNames: Array.from(names).sort() };
  }, [packingVendors]);

  // Merge seeded Packing POs + live SQLite godown_ops ('pkpo' & 'pkpost')
  const packingPos = useMemo(() => {
    const statusOverrides = {};
    (godownOps || [])
      .filter((op) => op.k === 'pkpost')
      .forEach((op) => {
        statusOverrides[op.no] = op.st;
      });

    const userPos = (godownOps || [])
      .filter((op) => op.k === 'pkpo')
      .map((op) => ({
        id: op.id,
        no: op.no,
        d: op.d,
        v: op.v,
        m: op.mat,
        category: op.c || 'Packing Material',
        q: Number(op.q || 0),
        u: op.t || 'NOS',
        p: Number(op.pr || 0),
        eta: op.eta,
        s: op.st || 'Ordered',
        _u: true
      }));

    return [...SEED_PACKING_POS, ...userPos]
      .map((p) => {
        const status = statusOverrides[p.no] || p.s;
        return {
          ...p,
          s: status,
          stageIdx: getStageIndex(status),
          totalValue: Math.round(Number(p.q || 0) * Number(p.p || 0)),
          vendorPhone: vendorPhoneMap.get(String(p.v || '').toLowerCase()) || '',
          etaUrgency: getEtaUrgency(p.eta, status)
        };
      })
      .sort((a, b) => String(b.d || '').localeCompare(String(a.d || '')) || String(b.no).localeCompare(String(a.no)));
  }, [godownOps, vendorPhoneMap]);

  // Smart Summary Metrics + Smart Quick-Order Suggestions
  const summary = useMemo(() => {
    const counts = { ALL: packingPos.length, Draft: 0, Ordered: 0, 'In Transit': 0, Received: 0 };
    let openCount = 0;
    let openValue = 0;
    let dueSoonOrOverdue = 0;
    let receivedCount = 0;
    let receivedValue = 0;
    const openMaterials = new Set();

    packingPos.forEach((po) => {
      if (counts[po.s] !== undefined) counts[po.s] += 1;
      if (po.s === 'Received') {
        receivedCount += 1;
        receivedValue += po.totalValue;
      } else {
        openCount += 1;
        openValue += po.totalValue;
        openMaterials.add(String(po.m || '').toLowerCase());
        if (po.etaUrgency) dueSoonOrOverdue += 1;
      }
    });

    const smartSuggestions = [];
    const seenMat = new Set();

    (approvedRequests || []).forEach((pr) => {
      const key = String(pr.item_name || '').toLowerCase();
      seenMat.add(key);
      smartSuggestions.push({
        key: `pr-${pr.id}`,
        kind: 'approved_pr',
        material: pr.item_name,
        category: pr.category || 'Packing Material',
        qty: Math.max(1, Number(pr.requested_qty || 500)),
        uom: pr.uom || 'NOS',
        stock: pr.current_qty,
        meta: `Approved PR · ${pr.requested_by_name}`
      });
    });

    (packingItems || [])
      .filter((it) => it.status === 'Critical' && !openMaterials.has(String(it.name || '').toLowerCase()))
      .sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0))
      .forEach((it) => {
        const key = String(it.name || '').toLowerCase();
        if (seenMat.has(key)) return;
        seenMat.add(key);
        const isKg = String(it.uom || '').toUpperCase().includes('KG');
        const sugQty = Math.max(
          isKg ? 50 : 500,
          Math.ceil((Number(it.reorderLevel || 250) * 2 - Math.max(0, Number(it.stock || 0))) / 50) * 50
        );
        smartSuggestions.push({
          key: `crit-${it.name}`,
          kind: 'critical',
          material: it.name,
          category: it.category || 'Packing Material',
          qty: sugQty,
          uom: it.uom || 'NOS',
          stock: it.stock,
          meta: `Critical · ${fmtNum(it.stock, 1)} ${it.uom || 'NOS'} left`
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
  }, [packingPos, approvedRequests, packingItems]);

  const filteredPos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return packingPos.filter((po) => {
      if (statusFilter !== 'ALL' && po.s !== statusFilter) return false;
      if (q && !`${po.no} ${po.v} ${po.m} ${po.category || ''} ${po.d} ${po.eta} ${po.s}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [packingPos, statusFilter, searchQuery]);

  // Smart auto-prefill helper when picking a packing SKU
  const resolveSmartDetailsForSku = (skuName, fallbackCategory = '', fallbackUom = '') => {
    const item = (packingItems || []).find(
      (x) => String(x.name || '').toLowerCase() === String(skuName || '').toLowerCase()
    );
    const cat = item?.category || fallbackCategory || 'Bottles';
    const matchedVendor =
      (packingVendors || []).find((v) => String(v.material || '').toLowerCase() === String(skuName || '').toLowerCase()) ||
      (packingVendors || []).find((v) => v.category === cat) ||
      packingVendors[0];

    const uom = matchedVendor?.uom || item?.uom || fallbackUom || 'NOS';
    const leadDaysMatch = String(matchedVendor?.leadTime || '5').match(/\d+/);
    const leadDays = leadDaysMatch ? Math.max(1, Number(leadDaysMatch[0])) : 5;
    const eta = new Date(Date.now() + leadDays * 86400000).toISOString().slice(0, 10);
    const isKg = uom.toUpperCase().includes('KG');
    const suggestedQty = item
      ? Math.max(
          isKg ? 50 : 500,
          Math.ceil((Number(item.reorderLevel || 250) * 2 - Math.max(0, Number(item.stock || 0))) / 50) * 50
        )
      : 1000;

    return {
      vendor: matchedVendor?.vendor || 'PolyPack Kerala Plastics',
      category: cat,
      uom,
      unitPrice: Number(matchedVendor?.unitPrice || item?.unitPrice || 5),
      eta,
      suggestedQty,
      currentStock: item ? Number(item.stock || 0) : null,
      stockStatus: item?.status || null
    };
  };

  const openNewPoModal = (prefillMaterial = '', prefillQty = null, prefillCat = '', prefillUom = '') => {
    const targetMat = prefillMaterial || packingItems[0]?.name || 'Bottle - 1000 ML Phenyl Pet 26g';
    const smart = resolveSmartDetailsForSku(targetMat, prefillCat, prefillUom);
    setPoModal({
      open: true,
      skuSearch: '',
      vendor: smart.vendor,
      material: targetMat,
      category: smart.category,
      uom: smart.uom,
      qty: prefillQty && Number(prefillQty) > 0 ? Number(prefillQty) : smart.suggestedQty,
      unitPrice: smart.unitPrice,
      eta: smart.eta,
      status: 'Ordered',
      saving: false
    });
  };

  const modalFilteredSkus = useMemo(() => {
    const q = poModal.skuSearch.trim().toLowerCase();
    const list = packingItems || [];
    const matches = q
      ? list.filter((it) => `${it.name} ${it.category}`.toLowerCase().includes(q))
      : list;
    const hasCurrent = matches.some((it) => it.name === poModal.material);
    if (!poModal.material || hasCurrent) return matches.slice(0, 80);
    return [{ name: poModal.material, category: poModal.category, uom: poModal.uom, stock: 0 }, ...matches.slice(0, 79)];
  }, [packingItems, poModal.skuSearch, poModal.material, poModal.category, poModal.uom]);

  const selectedModalSkuInfo = useMemo(
    () => (packingItems || []).find((x) => x.name === poModal.material) || null,
    [packingItems, poModal.material]
  );

  const handleSavePackingPo = async (e) => {
    e.preventDefault();
    if (!onAddGodownOp) return;
    setPoModal((p) => ({ ...p, saving: true }));
    try {
      const poNo = `PO-PK-${new Date().getFullYear()}-${Math.floor(300 + Math.random() * 690)}`;
      await onAddGodownOp({
        k: 'pkpo',
        m: 'pk',
        d: new Date().toISOString().slice(0, 10),
        no: poNo,
        v: poModal.vendor,
        mat: poModal.material,
        c: poModal.category,
        t: poModal.uom,
        q: Number(poModal.qty || 0),
        pr: Number(poModal.unitPrice || 0),
        eta: poModal.eta,
        st: poModal.status,
        by_user: currentUser?.full_name || 'Nikhil Menon',
        by_role: currentUser?.role_title || 'Purchase Manager'
      });
      setPoModal((p) => ({ ...p, open: false, saving: false }));
      notify(true, `Created Packing Purchase Order ${poNo} for "${poModal.material}".`);
    } catch (err) {
      setPoModal((p) => ({ ...p, saving: false }));
      notify(false, `Failed to create Packing PO: ${err.message}`);
    }
  };

  const handleAdvancePo = async (po) => {
    if (!onAddGodownOp || advancingPoNo) return;
    const idx = PO_STAGES.indexOf(po.s);
    if (idx < 0 || idx >= PO_STAGES.length - 1) return;
    const nextStage = PO_STAGES[idx + 1];
    setAdvancingPoNo(po.no);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const res = await onAddGodownOp({
        k: 'pkpost',
        m: 'pk',
        d: today,
        no: po.no,
        st: nextStage,
        by_user: currentUser?.full_name || 'Nikhil Menon',
        by_role: currentUser?.role_title || 'Purchase Manager',
        ...(nextStage === 'Received'
          ? {
              autoReceive: {
                m: 'pk',
                d: today,
                i: po.m,
                n: Number(po.q || 0),
                p: po.v,
                r: po.no,
                notes: `Received against Packing Purchase Order ${po.no}`
              }
            }
          : {})
      });
      if (res && (res.ok === false || res.error)) {
        throw new Error(res.error || 'Failed to advance Packing PO.');
      }
      if (nextStage === 'Received') {
        notify(true, `PO ${po.no} marked Received & +${fmtNum(po.q, 0)} ${po.u} credited into Packing Godown.`);
      } else {
        notify(true, `Advanced Packing PO ${po.no} to ${nextStage}.`);
      }
    } catch (err) {
      notify(false, `Failed to advance Packing PO ${po.no}: ${err?.message || 'Error'}`);
    } finally {
      setAdvancingPoNo('');
    }
  };

  const handleExportCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const headers = ['PO Number', 'Order Date', 'ETA', 'Supplier', 'Packing Material', 'Category', 'Qty', 'UOM', 'Rate (INR)', 'Total Value (INR)', 'Status'];
    const rows = filteredPos.map((po) => [po.no, po.d, po.eta, po.v, po.m, po.category || '', po.q, po.u, po.p, po.totalValue, po.s]);
    downloadCsvChunked(`NYGRA_Packing_Materials_POs_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const visibleSuggestions = showAllSmartQueue
    ? summary.smartSuggestions
    : summary.smartSuggestions.slice(0, 4);

  return (
    <div className="space-y-4 sm:space-y-5 max-w-6xl mx-auto pb-10">
      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 ${
            notice.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />}
            <span>{notice.text}</span>
          </span>
          <button type="button" onClick={() => setNotice(null)} className="font-black cursor-pointer">✕</button>
        </div>
      )}

      {/* 1. CLEAN HEADER + 3 SMART METRICS */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#0F3460] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight">
                Packing Materials POs
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Raise, track, and receive packing material purchase orders with smart vendor &amp; rate auto-fill.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canExportCsv(currentUser) && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                title="Export Packing Materials POs CSV"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openNewPoModal()}
              className="px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create PO</span>
            </button>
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
      {summary.smartSuggestions.length > 0 && (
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
                  1-click PO creation for approved packing requests and uncovered critical shortages.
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
                    onClick={() => openNewPoModal(s.material, s.qty, s.category, s.uom)}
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
              placeholder="Search PO #, SKU, supplier..."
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
                <th className="py-3 px-4 min-w-[220px]">Packing Material &amp; Supplier</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Order &amp; Value</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredPos.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 px-4 text-center text-xs font-semibold text-slate-400">
                    No packing material purchase orders match your filter.
                  </td>
                </tr>
              ) : (
                filteredPos.map((po) => {
                  const st = STATUS_STYLE[po.s] || STATUS_STYLE.Ordered;
                  const nextAction = NEXT_ACTION_LABEL[po.s];
                  const isBusy = advancingPoNo === po.no;
                  const isFinalStep = po.s === 'In Transit';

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

                      {/* Packing SKU & Supplier (+ 1-click Call) */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-extrabold text-slate-900 text-xs sm:text-sm">{po.m}</span>
                          {po.category && (
                            <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[9px] font-bold">
                              {po.category}
                            </span>
                          )}
                        </div>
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
                          {fmtNum(po.q, 2)} {po.u} @ ₹{fmtNum(po.p, 2)}
                        </div>
                      </td>

                      {/* Status Badge + Sleek 4-Step Progress Bar */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${st.pill}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                          <span>{po.s}</span>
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
                          <button
                            type="button"
                            onClick={() => setViewPoSlip(po)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Slip</span>
                          </button>
                          {nextAction ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAdvancePo(po)}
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

      {/* PO SLIP VIEWER MODAL */}
      {viewPoSlip && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-[#0F3460]">PACKING PURCHASE ORDER</div>
                <h3 className="text-base font-black text-slate-900 font-mono">{viewPoSlip.no}</h3>
              </div>
              <button type="button" onClick={() => setViewPoSlip(null)} className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">Supplier</span><span className="font-extrabold text-slate-900">{viewPoSlip.v}</span></div>
              {viewPoSlip.vendorPhone && (
                <div className="flex justify-between"><span className="text-slate-500">Phone</span><span className="font-mono font-bold text-emerald-700">{viewPoSlip.vendorPhone}</span></div>
              )}
              <div className="flex justify-between"><span className="text-slate-500">Material SKU</span><span className="font-bold text-slate-900 text-right max-w-[220px]">{viewPoSlip.m}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Category</span><span className="font-semibold text-slate-700">{viewPoSlip.category || 'Packing Material'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Order Date / ETA</span><span className="font-mono font-bold">{viewPoSlip.d} → {viewPoSlip.eta}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Quantity × Rate</span><span className="font-mono font-bold">{fmtNum(viewPoSlip.q, 2)} {viewPoSlip.u} × ₹{fmtNum(viewPoSlip.p, 2)}</span></div>
              <div className="pt-2.5 border-t border-slate-100 flex justify-between text-sm"><span className="font-bold text-slate-700">Total Value</span><span className="font-mono font-black text-[#0F3460]">{fmtCurrency(viewPoSlip.totalValue)}</span></div>
              <div className="flex justify-between items-center pt-1"><span className="text-slate-500">Status</span><span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${(STATUS_STYLE[viewPoSlip.s] || STATUS_STYLE.Ordered).pill}`}>{viewPoSlip.s}</span></div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button type="button" onClick={() => setViewPoSlip(null)} className="px-4 py-1.5 rounded-xl bg-[#0F3460] text-white text-xs font-bold cursor-pointer">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* SMART CREATE PACKING PO MODAL (AUTO-FILLS SUPPLIER, RATE, STOCK & ETA) */}
      {poModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSavePackingPo} className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-[#0F3460]">SMART PACKING PO</div>
                <h3 className="text-sm font-black text-slate-900 mt-0.5">Create Packing Material Purchase Order</h3>
              </div>
              <button type="button" onClick={() => setPoModal((p) => ({ ...p, open: false }))} className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs max-h-[75vh] overflow-y-auto">
              {/* Smart SKU Picker with Live Auto-Fill */}
              <div className="space-y-1.5">
                <label className="block font-bold text-slate-700">Packing Material SKU *</label>
                <input
                  type="text"
                  value={poModal.skuSearch}
                  onChange={(e) => setPoModal((p) => ({ ...p, skuSearch: e.target.value }))}
                  placeholder="Quick search SKU (bottle, cap, sticker, pouch)..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                />
                <select
                  value={poModal.material}
                  onChange={(e) => {
                    const nextSku = e.target.value;
                    const smart = resolveSmartDetailsForSku(nextSku);
                    setPoModal((p) => ({
                      ...p,
                      material: nextSku,
                      vendor: smart.vendor,
                      category: smart.category,
                      uom: smart.uom,
                      unitPrice: smart.unitPrice,
                      eta: smart.eta,
                      qty: smart.suggestedQty
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold text-slate-900"
                >
                  {modalFilteredSkus.map((it) => (
                    <option key={it.name} value={it.name}>
                      [{it.category}] {it.name}
                    </option>
                  ))}
                </select>
                {selectedModalSkuInfo && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-500">
                      Current Stock: <strong className="font-mono text-slate-900">{fmtNum(selectedModalSkuInfo.stock, 1)} {selectedModalSkuInfo.uom}</strong>
                    </span>
                    <span
                      className={`px-2 py-0.2 rounded-full text-[9px] font-black border ${
                        selectedModalSkuInfo.status === 'Critical'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : selectedModalSkuInfo.status === 'Low Stock'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {selectedModalSkuInfo.status}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Approved Supplier (Auto-Matched) *</label>
                <input
                  type="text"
                  list="pm-packing-vendor-list"
                  required
                  value={poModal.vendor}
                  onChange={(e) => setPoModal((p) => ({ ...p, vendor: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <datalist id="pm-packing-vendor-list">
                  {uniqueVendorNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Qty ({poModal.uom}) *</label>
                  <input type="number" min="1" step="any" required value={poModal.qty} onChange={(e) => setPoModal((p) => ({ ...p, qty: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-black" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Rate (₹) *</label>
                  <input type="number" min="0" step="0.01" required value={poModal.unitPrice} onChange={(e) => setPoModal((p) => ({ ...p, unitPrice: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-black" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Expected ETA *</label>
                  <input type="date" required value={poModal.eta} onChange={(e) => setPoModal((p) => ({ ...p, eta: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-mono font-bold" />
                </div>
              </div>

              <div className="rounded-xl bg-blue-50/70 border border-blue-200/80 px-3.5 py-2.5 flex items-center justify-between">
                <span className="font-bold text-slate-700">Estimated PO Value</span>
                <span className="font-mono text-sm font-black text-[#0F3460]">
                  {fmtCurrency(Number(poModal.qty || 0) * Number(poModal.unitPrice || 0))}
                </span>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button type="button" onClick={() => setPoModal((p) => ({ ...p, open: false }))} className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer">Cancel</button>
              <button type="submit" disabled={poModal.saving} className="px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>{poModal.saving ? 'Creating...' : 'Create PO'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default PackingVendorsAndPosView;
