import React, { useMemo, useState } from 'react';
import { resolveOrderedDashboardCards } from '../utils/roleDashboardLayouts.js';
import {
  ShoppingCart,
  FlaskConical,
  Package,
  Truck,
  ArrowRight,
  Gauge,
  PieChart,
  Flame,
  Building2,
  Layers,
  ClipboardList
} from 'lucide-react';
import { computeCanonicalInventory } from '../utils/erpSmartEngine.js';
import {
  buildThresholdMap,
  getItemThreshold,
  classifyStockStatus
} from './CriticalStockControlModal.jsx';
import {
  CHEMICAL_MASTER_ITEMS,
  CHEMICAL_VENDORS,
  CH_DAYBOOK,
  CH_VENDORS,
  CH_POS
} from '../data/nygraGodownRegistersData.js';
import { CH_ITEMS_FULL } from '../data/nygraFullWorkbookData.js';
import { ChemicalManagerDashboardView } from './ChemicalManagerDashboardView.jsx';
import { ChemicalVendorsAndPosView } from './ChemicalVendorsAndPosView.jsx';
import { SmartChemicalPurchaseOrderModal } from './SmartChemicalPurchaseOrderModal.jsx';
import { PackingMonitorDashboardView } from './PackingMonitorDashboardView.jsx';
import { PackingVendorsAndPosView, SEED_PACKING_POS } from './PackingVendorsAndPosView.jsx';
import { PurchaseManagerRequestsView } from './PurchaseManagerRequestsView.jsx';
import { PurchaseManagerVendorsDirectoryView } from './PurchaseManagerVendorsDirectoryView.jsx';

const fmtNum = (v, dec = 2) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '0';
  const n = Number(v);
  if (Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: dec });
};

const fmtCurrencyCompact = (val) => {
  const n = Number(val || 0);
  if (!n || Number.isNaN(n)) return '₹0';
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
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
 * Dedicated Purchase Manager Role-Based Workspace
 * Unifies:
 *  - Overview Dashboard (Cross-Department Chemical + Packing Procurement Command Center)
 *  - Chemical Procurement: Chemical Monitor Dashboard + Chemical Vendors & POs (Safety Audit strictly excluded)
 *  - Packing Procurement: Packing Materials Monitor Dashboard + Packing Vendors & POs
 */
export function PurchaseManagerWorkspaceView({
  activeView = 'pm-overview',
  onSelectView,
  data = {},
  currentUser = null,
  onAddGodownOp = null,
  onRefresh = null,
  dashboardLayout = null
}) {
  const orderedOverviewCards = useMemo(
    () => resolveOrderedDashboardCards('purchase_manager', dashboardLayout),
    [dashboardLayout]
  );
  const [bannerMsg, setBannerMsg] = useState('');
  const [chemPoModal, setChemPoModal] = useState({
    open: false,
    viewOnly: false,
    poNo: '',
    date: '',
    vendor: 'Mahavir SS Chemicals',
    material: 'SLES Paste 70%',
    qty: 1500,
    rate: 82.5,
    eta: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
    status: 'Ordered'
  });

  const notify = (msg) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(''), 4500);
  };

  const thresholdMap = useMemo(
    () => buildThresholdMap(data.stockThresholds || []),
    [data.stockThresholds]
  );

  const liveChemicalVendors = useMemo(
    () => (Array.isArray(data.chemicalVendors) && data.chemicalVendors.length > 0 ? data.chemicalVendors : CHEMICAL_VENDORS),
    [data.chemicalVendors]
  );

  const livePackingVendors = useMemo(
    () => (Array.isArray(data.packingVendors) ? data.packingVendors : []),
    [data.packingVendors]
  );

  // 1. Canonical Live Chemical Inventory & POs (matching ChemicalsInventoryView)
  const chemData = useMemo(() => {
    const itemMap = new Map();
    const masterMetaMap = new Map();
    CHEMICAL_MASTER_ITEMS.forEach((m) => masterMetaMap.set((m.name || '').toLowerCase(), m));

    CH_ITEMS_FULL.forEach((it) => {
      const key = (it.n || '').toLowerCase();
      const vendorMatch =
        liveChemicalVendors.find((v) => (v.material || '').toLowerCase() === key) ||
        CH_VENDORS.find((v) => (v.m || '').toLowerCase() === key);
      const cat =
        it.c === 'Perfumes' || it.c === 'Perfume'
          ? 'Perfumes'
          : it.c === 'Colours' || it.c === 'Colour'
            ? 'Colours'
            : 'Chemicals';
      itemMap.set(key, {
        ...it,
        catalogId: `BASE-${it.n}`,
        n: it.n,
        c: cat,
        u: it.u || 'KG',
        m: Number(it.m || 25),
        o: Number(it.o || 0),
        in: 0,
        out: 0,
        vendorName: vendorMatch?.vendor || vendorMatch?.c || 'Approved Chemical Supplier',
        unitPrice: Number(vendorMatch?.unitPrice || vendorMatch?.r || (cat === 'Perfumes' ? 1200 : cat === 'Colours' ? 650 : 95)),
        leadTime: vendorMatch?.leadTime || `${vendorMatch?.l || 4} Days`
      });
    });

    (data.chemicalCatalog || []).forEach((catItem) => {
      const key = (catItem.name || '').toLowerCase();
      const existing = itemMap.get(key);
      const cat =
        catItem.category === 'Perfumes' || catItem.category === 'Perfume'
          ? 'Perfumes'
          : catItem.category === 'Colours' || catItem.category === 'Colour'
            ? 'Colours'
            : catItem.category || 'Chemicals';
      itemMap.set(key, {
        ...(existing || {}),
        catalogId: catItem.id,
        n: catItem.name,
        c: cat,
        u: catItem.uom || existing?.u || 'KG',
        m: Number(catItem.min_reorder_level ?? existing?.m ?? 25),
        reorderLvl: Number(catItem.reorder_level ?? existing?.m ?? 50),
        o: Number(catItem.opening_stock ?? existing?.o ?? 0),
        in: 0,
        out: 0,
        vendorName: catItem.preferred_vendor || existing?.vendorName || 'Approved Chemical Supplier',
        unitPrice: Number(catItem.unit_price ?? existing?.unitPrice ?? 95),
        leadTime: catItem.lead_time || existing?.leadTime || '4 Days'
      });
    });

    const godownOps = data.godownOps || [];
    const userTx = godownOps
      .filter((op) => op.k === 'tx' && op.m === 'ch')
      .map((op) => ({
        id: op.id,
        d: op.d || '',
        i: op.i,
        o: Number(op.o || 0),
        n: Number(op.n || 0),
        p: op.p || '',
        r: op.r || ''
      }));

    const allTx = [...CH_DAYBOOK, ...userTx];
    allTx.forEach((t) => {
      const key = (t.i || '').toLowerCase();
      if (!itemMap.has(key)) {
        itemMap.set(key, {
          catalogId: `DAYBOOK-${t.i}`,
          n: t.i,
          c: 'Chemicals',
          u: 'KG',
          o: 0,
          m: 25,
          in: 0,
          out: 0,
          vendorName: 'Approved Chemical Supplier',
          unitPrice: 95,
          leadTime: '4 Days'
        });
      }
      const rec = itemMap.get(key);
      rec.in += Number(t.n || 0);
      rec.out += Number(t.o || 0);
    });

    const items = [...itemMap.values()].map((x) => {
      const stock = +(Number(x.o || 0) + x.in - x.out).toFixed(3);
      const dailyBurn = +(x.out / 34).toFixed(2);
      const defaultMinStock = Number(x.m || 0);
      const defaultReorderLvl = Number(x.reorderLvl || Math.max(defaultMinStock, Math.round(defaultMinStock + 7 * dailyBurn)));
      const th = getItemThreshold(thresholdMap, 'ch', x.n, defaultMinStock, defaultReorderLvl);
      const minStock = th.criticalLimit;
      const reorderLvl = th.reorderLimit;
      const daysCover = dailyBurn > 0 ? +(stock / dailyBurn).toFixed(1) : stock > 0 ? 999 : 0;
      const status = classifyStockStatus(stock, minStock, reorderLvl);
      const sugOrder = Math.max(0, Math.ceil(2 * Math.max(reorderLvl, 25) - stock));
      const stockValue = Math.round(Math.max(0, stock) * Number(x.unitPrice || 95));
      return { ...x, stock, dailyBurn, minStock, reorderLvl, daysCover, status, sugOrder, stockValue };
    });

    const statusOverrides = {};
    godownOps
      .filter((op) => op.k === 'post')
      .forEach((op) => {
        statusOverrides[op.no] = op.st;
      });
    const userPos = godownOps
      .filter((op) => op.k === 'po')
      .map((op) => ({
        id: op.id,
        no: op.no,
        d: op.d,
        v: op.v,
        m: op.mat,
        q: Number(op.q || 0),
        u: 'KG',
        p: Number(op.pr || 0),
        eta: op.eta,
        s: op.st || 'Ordered',
        _u: true
      }));
    const pos = [...CH_POS, ...userPos].map((p) => ({
      ...p,
      s: statusOverrides[p.no] || p.s
    }));

    return {
      items,
      pos,
      critCount: items.filter((i) => i.status === 'Critical').length,
      lowCount: items.filter((i) => i.status === 'Low Stock').length,
      healthyCount: items.filter((i) => i.status === 'Healthy').length
    };
  }, [data.chemicalCatalog, data.godownOps, liveChemicalVendors, thresholdMap]);

  // 2. Canonical Live Packing Inventory & Packing POs
  const packData = useMemo(() => {
    const canonical = computeCanonicalInventory({
      chemicalCatalog: data.chemicalCatalog || [],
      packingCatalog: data.packingCatalog || [],
      fgCatalog: data.fgCatalog || [],
      godownOps: data.godownOps || []
    });

    const items = (canonical.packList || []).map((it) => {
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

    const godownOps = data.godownOps || [];
    const statusOverrides = {};
    godownOps
      .filter((op) => op.k === 'pkpost')
      .forEach((op) => {
        statusOverrides[op.no] = op.st;
      });
    const userPos = godownOps
      .filter((op) => op.k === 'pkpo')
      .map((op) => ({
        id: op.id,
        no: op.no,
        d: op.d,
        v: op.v,
        m: op.mat,
        q: Number(op.q || 0),
        u: op.t || 'NOS',
        p: Number(op.pr || 0),
        eta: op.eta,
        s: op.st || 'Ordered'
      }));
    const pos = [...SEED_PACKING_POS, ...userPos].map((p) => ({
      ...p,
      s: statusOverrides[p.no] || p.s
    }));

    return {
      items,
      pos,
      critCount: items.filter((i) => i.status === 'Critical').length,
      lowCount: items.filter((i) => i.status === 'Low Stock').length,
      healthyCount: items.filter((i) => i.status === 'Healthy').length
    };
  }, [data.chemicalCatalog, data.packingCatalog, data.fgCatalog, data.godownOps, thresholdMap]);

  // Combined Procurement Overview Metrics
  const overviewStats = useMemo(() => {
    const totalSkus = chemData.items.length + packData.items.length;
    const healthy = chemData.healthyCount + packData.healthyCount;
    const low = chemData.lowCount + packData.lowCount;
    const critical = chemData.critCount + packData.critCount;
    const healthyPct = totalSkus ? Math.round((healthy / totalSkus) * 100) : 0;

    const chemActivePos = chemData.pos.filter((p) => p.s !== 'Received');
    const packActivePos = packData.pos.filter((p) => p.s !== 'Received');
    const chemOpenVal = chemActivePos.reduce((s, p) => s + Number(p.q || 0) * Number(p.p || 0), 0);
    const packOpenVal = packActivePos.reduce((s, p) => s + Number(p.q || 0) * Number(p.p || 0), 0);

    const topChemAlerts = chemData.items
      .filter((i) => i.status === 'Critical' || i.status === 'Low Stock')
      .sort((a, b) => (a.status === 'Critical' ? -1 : 1) - (b.status === 'Critical' ? -1 : 1) || a.daysCover - b.daysCover)
      .slice(0, 4);

    const topPackAlerts = packData.items
      .filter((i) => i.status === 'Critical' || i.status === 'Low Stock')
      .sort((a, b) => (a.status === 'Critical' ? -1 : 1) - (b.status === 'Critical' ? -1 : 1) || a.stock - b.stock)
      .slice(0, 4);

    return {
      totalSkus,
      healthy,
      low,
      critical,
      healthyPct,
      chemActiveCount: chemActivePos.length,
      packActiveCount: packActivePos.length,
      totalActivePos: chemActivePos.length + packActivePos.length,
      totalOpenVal: chemOpenVal + packOpenVal,
      chemOpenVal,
      packOpenVal,
      uniqueChemVendors: new Set(liveChemicalVendors.map((v) => v.vendor)).size,
      uniquePackVendors: new Set(livePackingVendors.map((v) => v.vendor)).size,
      topChemAlerts,
      topPackAlerts
    };
  }, [chemData, packData, liveChemicalVendors, livePackingVendors]);

  const [advancingChemPoNo, setAdvancingChemPoNo] = useState('');

  // Chemical PO Handlers (used inside Chemical Vendors & POs tab)
  const openChemPoModal = (mat = 'SLES Paste 70%', qty = 1500) => {
    const safeMat = String(mat || 'SLES Paste 70%').trim() || 'SLES Paste 70%';
    const matchedVendor =
      liveChemicalVendors.find((v) => String(v.material || '').toLowerCase() === safeMat.toLowerCase()) ||
      liveChemicalVendors[0];
    const matchedItem = chemData.items.find((i) => i.n === safeMat);
    const resolvedPrice = Number(matchedVendor?.unitPrice || matchedItem?.unitPrice || 82.5);
    setChemPoModal({
      open: true,
      isNew: true,
      viewOnly: false,
      poNo: `PO-CH-${new Date().getFullYear()}-${Math.floor(200 + Math.random() * 790)}`,
      date: new Date().toISOString().slice(0, 10),
      vendor: matchedVendor?.vendor || matchedItem?.vendorName || 'Mahavir SS Chemicals',
      material: safeMat,
      qty: Number(qty || 1500),
      unitPrice: resolvedPrice,
      pr: resolvedPrice,
      rate: resolvedPrice,
      eta: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
      status: 'Ordered'
    });
  };

  const handleAdvanceChemPo = async (po) => {
    if (!onAddGodownOp || advancingChemPoNo) return;
    const flow = ['Draft', 'Ordered', 'In Transit', 'Received'];
    const idx = flow.indexOf(po.s);
    if (idx < 0 || idx >= flow.length - 1) return;
    const nextSt = flow[idx + 1];
    setAdvancingChemPoNo(po.no);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const res = await onAddGodownOp({
        k: 'post',
        m: 'ch',
        d: today,
        no: po.no,
        st: nextSt,
        by_user: currentUser?.full_name || 'Nikhil Menon',
        by_role: currentUser?.role_title || 'Purchase Manager',
        ...(nextSt === 'Received'
          ? {
              autoReceive: {
                m: 'ch',
                d: today,
                i: po.m,
                n: Number(po.q || 0),
                p: po.v,
                r: po.no
              }
            }
          : {})
      });
      if (res && (res.ok === false || res.error)) {
        throw new Error(res.error || 'Failed to advance Chemical PO.');
      }
      if (nextSt === 'Received') {
        notify(`Chemical PO ${po.no} received & +${fmtNum(po.q)} KG credited into Chemical Godown.`);
      } else {
        notify(`Advanced Chemical PO ${po.no} to ${nextSt}.`);
      }
    } catch (err) {
      notify(`❌ Failed to advance Chemical PO ${po.no}: ${err?.message || 'Error'}`);
    } finally {
      setAdvancingChemPoNo('');
    }
  };

  // SVG Donut & Gauge calculations for Overview
  const donutR = 42;
  const donutCirc = 2 * Math.PI * donutR;
  const safeSkus = Math.max(overviewStats.totalSkus, 1);
  const segHealthy = (overviewStats.healthy / safeSkus) * donutCirc;
  const segLow = (overviewStats.low / safeSkus) * donutCirc;
  const segCrit = (overviewStats.critical / safeSkus) * donutCirc;
  const gaugeNeedleDeg = -90 + (overviewStats.healthyPct / 100) * 180;

  const pendingPrCount = useMemo(() => {
    const chemPending = (data.ingredientPurchaseRequests || []).filter(
      (r) => !r.status || r.status === 'Pending' || r.status === 'Submitted'
    ).length;
    const packPending = (data.packingPurchaseRequests || []).filter(
      (r) => !r.status || r.status === 'Pending' || r.status === 'Submitted'
    ).length;
    return chemPending + packPending;
  }, [data.ingredientPurchaseRequests, data.packingPurchaseRequests]);

  const navTabPills = [
    { id: 'pm-overview', label: 'Purchase Overview', icon: Layers },
    { id: 'pm-purchase-requests', label: 'Purchase Requests', icon: ClipboardList, badge: pendingPrCount > 0 ? pendingPrCount : null },
    { id: 'pm-vendors-directory', label: 'Vendors Directory', icon: Building2 },
    { id: 'pm-chem-monitor', label: 'Chemical Monitor', icon: FlaskConical },
    { id: 'pm-chem-vendors', label: 'Chemical POs', icon: ShoppingCart },
    { id: 'pm-pack-monitor', label: 'Packing Monitor', icon: Package },
    { id: 'pm-pack-vendors', label: 'Packing Materials POs', icon: Truck }
  ];

  return (
    <div className="space-y-4 sm:space-y-5 pb-10">
      {bannerMsg && (
        <div className="max-w-7xl mx-auto bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-between">
          <span>{bannerMsg}</span>
          <button type="button" onClick={() => setBannerMsg('')} className="font-black cursor-pointer">✕</button>
        </div>
      )}

      {/* Mobile-Friendly Quick Module Switcher (Synchronized with Sidebar; strictly excludes Safety Audit) */}
      <div className="max-w-7xl mx-auto flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {navTabPills.map((t) => {
          const Icon = t.icon;
          const active = activeView === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectView && onSelectView(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer border ${
                active
                  ? 'bg-[#0F3460] text-white border-[#0F3460] shadow-xs'
                  : 'bg-white text-slate-600 border-slate-200/90 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {t.badge && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    active ? 'bg-amber-400 text-slate-950' : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* =====================================================================
          VIEW 1: UNIFIED PURCHASE MANAGER OVERVIEW DASHBOARD
         ===================================================================== */}
      {activeView === 'pm-overview' && (
        <div className="space-y-4 sm:space-y-5 max-w-7xl mx-auto">
          {/* Clean Analytics Header */}
          <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-4 sm:px-6 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base sm:text-xl font-black tracking-tight text-slate-900 truncate">
                    Purchase Manager Dashboard
                  </h1>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#0F3460] border border-blue-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Chemicals + Packing Scope</span>
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 truncate mt-0.5">
                  {currentUser?.full_name || 'Nikhil Menon'} ({currentUser?.role_title || 'Purchase Manager'}) · Unified stock shortage tracking, vendor contracts &amp; PO pipeline
                </p>
              </div>
            </div>

            <span className="text-xs font-mono font-black text-[#0F3460] bg-blue-50/80 border border-blue-200/80 px-3 py-1 rounded-full shrink-0">
              {overviewStats.totalActivePos} Open POs · {fmtCurrencyCompact(overviewStats.totalOpenVal)}
            </span>
          </div>

          {/* Dynamic Per-Role Ordered Dashboard Cards (12-Column Grid) */}
          {(() => {
            const cardMap = {
              pm_health_donut: (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <PieChart className="w-3.5 h-3.5 text-[#0F3460]" />
                  <span>Combined Stock Status</span>
                </span>
                <span className="text-[10px] font-mono font-bold text-slate-400">Chem + Pack</span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="space-y-2 flex-1">
                  {[
                    { label: 'Healthy', count: overviewStats.healthy, dot: 'bg-emerald-500 text-white' },
                    { label: 'Low Stock', count: overviewStats.low, dot: 'bg-amber-400 text-slate-950' },
                    { label: 'Critical', count: overviewStats.critical, dot: 'bg-rose-500 text-white' }
                  ].map((r) => (
                    <div key={r.label} className="flex items-center gap-2.5">
                      <span className={`w-7 h-6 rounded-full text-[10px] font-mono font-black flex items-center justify-center shrink-0 ${r.dot}`}>
                        {r.count}
                      </span>
                      <span className="text-xs font-bold text-slate-700">{r.label}</span>
                    </div>
                  ))}
                </div>

                <div className="relative w-[108px] h-[108px] shrink-0">
                  <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
                    <circle cx="55" cy="55" r={donutR} fill="none" stroke="#F1F5F9" strokeWidth="11" />
                    <circle cx="55" cy="55" r={donutR} fill="none" stroke="#10B981" strokeWidth="11" strokeDasharray={`${segHealthy} ${donutCirc}`} strokeDashoffset={0} />
                    <circle cx="55" cy="55" r={donutR} fill="none" stroke="#F59E0B" strokeWidth="11" strokeDasharray={`${segLow} ${donutCirc}`} strokeDashoffset={-segHealthy} />
                    <circle cx="55" cy="55" r={donutR} fill="none" stroke="#F43F5E" strokeWidth="11" strokeDasharray={`${segCrit} ${donutCirc}`} strokeDashoffset={-(segHealthy + segLow)} />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-bold text-slate-400">SKUs</span>
                    <span className="text-xl font-black font-mono text-slate-900">{overviewStats.totalSkus}</span>
                  </div>
                </div>
              </div>
            </div>
              ),
              pm_po_pipeline: (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Active PO Pipeline
                </span>
                <span className="text-[10px] font-mono font-bold text-[#0F3460]">
                  {fmtCurrencyCompact(overviewStats.totalOpenVal)}
                </span>
              </div>

              <div className="flex flex-col items-center">
                <svg viewBox="0 0 180 100" className="w-full max-w-[186px] h-[92px]">
                  {[
                    { r: 68, count: overviewStats.chemActiveCount, color: '#2563EB' },
                    { r: 50, count: overviewStats.packActiveCount, color: '#10B981' }
                  ].map((arc, idx) => {
                    const sweep = Math.max(18, Math.round((arc.count / Math.max(overviewStats.totalActivePos, 1)) * 180));
                    return (
                      <g key={idx}>
                        <path d={describeArc(90, 90, arc.r, -90, 90)} fill="none" stroke="#F1F5F9" strokeWidth="10" strokeLinecap="round" />
                        {arc.count > 0 && (
                          <path d={describeArc(90, 90, arc.r, -90, -90 + sweep)} fill="none" stroke={arc.color} strokeWidth="10" strokeLinecap="round" />
                        )}
                      </g>
                    );
                  })}
                  <text x="90" y="86" textAnchor="middle" fill="#0F172A" fontSize="20" fontWeight="900" fontFamily="ui-monospace, monospace">
                    {overviewStats.totalActivePos}
                  </text>
                </svg>

                <div className="w-full space-y-1 pt-1.5 border-t border-slate-100 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                      <span className="w-2 h-2 rounded-full bg-blue-600" /> Chemical Open POs
                    </span>
                    <span className="font-mono font-extrabold text-slate-900">
                      {overviewStats.chemActiveCount} ({fmtCurrencyCompact(overviewStats.chemOpenVal)})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" /> Packing Open POs
                    </span>
                    <span className="font-mono font-extrabold text-slate-900">
                      {overviewStats.packActiveCount} ({fmtCurrencyCompact(overviewStats.packOpenVal)})
                    </span>
                  </div>
                </div>
              </div>
            </div>
              ),
              pm_readiness_gauge: (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-[#0F3460]" />
                  <span>Supply Readiness Index</span>
                </span>
                <span className="text-[10px] font-bold text-emerald-700">
                  {overviewStats.uniqueChemVendors + overviewStats.uniquePackVendors} Vendors
                </span>
              </div>

              <div className="flex flex-col items-center">
                <svg viewBox="0 0 180 106" className="w-full max-w-[192px] h-[100px]">
                  <path d={describeArc(90, 92, 66, -90, -47)} fill="none" stroke="#EF4444" strokeWidth="14" />
                  <path d={describeArc(90, 92, 66, -43, -2)} fill="none" stroke="#F97316" strokeWidth="14" />
                  <path d={describeArc(90, 92, 66, 2, 43)} fill="none" stroke="#F59E0B" strokeWidth="14" />
                  <path d={describeArc(90, 92, 66, 47, 90)} fill="none" stroke="#10B981" strokeWidth="14" />
                  <g transform={`rotate(${gaugeNeedleDeg} 90 92)`}>
                    <polygon points="87,92 93,92 90,34" fill="#0F3460" />
                    <circle cx="90" cy="92" r="6" fill="#0F3460" />
                    <circle cx="90" cy="92" r="2.5" fill="#FFFFFF" />
                  </g>
                </svg>
                <div className="text-center -mt-1">
                  <div className="text-xl font-black font-mono text-slate-900">{overviewStats.healthyPct}%</div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    {overviewStats.critical} Critical · {overviewStats.low} Low Stock across plants
                  </div>
                </div>
              </div>
            </div>
              ),
              pm_chem_command: (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-[#0F3460] flex items-center justify-center">
                    <FlaskConical className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-slate-900">Chemical Procurement Section</h2>
                    <p className="text-[11px] text-slate-500">
                      {chemData.items.length} SKUs · {overviewStats.uniqueChemVendors} Approved Suppliers · {overviewStats.chemActiveCount} Open POs
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-200 font-mono text-[11px] font-black">
                  {chemData.critCount + chemData.lowCount} Alerts
                </span>
              </div>

              <div className="p-5 space-y-3 flex-1">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Flame className="w-3 h-3 text-rose-500" /> Top Chemical Shortages
                </div>
                <div className="space-y-2.5">
                  {overviewStats.topChemAlerts.map((it) => {
                    const isCrit = it.status === 'Critical';
                    const pct = it.reorderLvl > 0 ? Math.min(100, Math.max(it.stock > 0 ? 6 : 0, Math.round((it.stock / it.reorderLvl) * 100))) : 0;
                    return (
                      <div key={it.n} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-800 truncate">{it.n}</span>
                          <span className="font-mono text-[11px] font-bold text-slate-600 shrink-0">
                            {fmtNum(it.stock, 1)} / {fmtNum(it.minStock, 0)} {it.u}
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div style={{ width: `${pct}%` }} className={`h-full rounded-full ${isCrit ? 'bg-rose-500' : 'bg-amber-400'}`} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-50/80 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onSelectView && onSelectView('pm-chem-monitor')}
                  className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-blue-50 border border-slate-200 text-[#0F3460] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>Chemical Monitor</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectView && onSelectView('pm-chem-vendors')}
                  className="px-3.5 py-2.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>Chemical POs</span>
                </button>
              </div>
            </div>
              ),
              pm_pack_command: (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                    <Package className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-slate-900">Packing Materials Procurement</h2>
                    <p className="text-[11px] text-slate-500">
                      {packData.items.length} SKUs · {overviewStats.uniquePackVendors} Approved Suppliers · {overviewStats.packActiveCount} Open POs
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-200 font-mono text-[11px] font-black">
                  {packData.critCount + packData.lowCount} Alerts
                </span>
              </div>

              <div className="p-5 space-y-3 flex-1">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Flame className="w-3 h-3 text-rose-500" /> Top Packing Shortages
                </div>
                <div className="space-y-2.5">
                  {overviewStats.topPackAlerts.map((it) => {
                    const isCrit = it.status === 'Critical';
                    const pct = it.reorderLevel > 0 ? Math.min(100, Math.max(it.stock > 0 ? 6 : 0, Math.round((it.stock / it.reorderLevel) * 100))) : 0;
                    return (
                      <div key={it.name} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-800 truncate">{it.name}</span>
                          <span className="font-mono text-[11px] font-bold text-slate-600 shrink-0">
                            {fmtNum(it.stock, 1)} / {fmtNum(it.reorderLevel, 0)} {it.uom}
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div style={{ width: `${pct}%` }} className={`h-full rounded-full ${isCrit ? 'bg-rose-500' : 'bg-amber-400'}`} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-50/80 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onSelectView && onSelectView('pm-pack-monitor')}
                  className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 text-emerald-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Packing Monitor</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectView && onSelectView('pm-pack-vendors')}
                  className="px-3.5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>Packing Materials POs</span>
                </button>
              </div>
            </div>
              )
            };
            return (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
                {orderedOverviewCards.map((card) => {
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
      )}

      {/* =====================================================================
          VIEW 1B: DEDICATED PURCHASE REQUESTS PAGE (CHEMICAL + PACKING)
         ===================================================================== */}
      {activeView === 'pm-purchase-requests' && (
        <PurchaseManagerRequestsView
          chemicalRequests={data.ingredientPurchaseRequests || []}
          packingRequests={data.packingPurchaseRequests || []}
          currentUser={currentUser}
          onRefresh={onRefresh}
        />
      )}

      {/* =====================================================================
          VIEW 1C: DEDICATED VENDORS DIRECTORY (CHEMICAL + PACKING MATERIALS)
         ===================================================================== */}
      {activeView === 'pm-vendors-directory' && (
        <PurchaseManagerVendorsDirectoryView
          chemicalVendors={liveChemicalVendors}
          packingVendors={livePackingVendors}
          currentUser={currentUser}
          onRefresh={onRefresh}
          onQuickCreatePo={(group, vendorObj) => {
            if (group === 'chemical') {
              openChemPoModal(vendorObj?.materials?.[0] || 'SLES Paste 70%', 500);
            } else if (onSelectView) {
              onSelectView('pm-pack-vendors');
            }
          }}
        />
      )}

      {/* =====================================================================
          VIEW 2: CHEMICAL MONITOR DASHBOARD (NO SAFETY AUDIT)
         ===================================================================== */}
      {activeView === 'pm-chem-monitor' && (
        <ChemicalManagerDashboardView
          chemData={chemData}
          currentUser={currentUser}
        />
      )}

      {/* =====================================================================
          VIEW 3: CHEMICAL VENDORS & POs (CHEMICALS DEPARTMENT)
         ===================================================================== */}
      {activeView === 'pm-chem-vendors' && (
        <div className="max-w-7xl mx-auto">
          <ChemicalVendorsAndPosView
            pos={chemData.pos}
            chemItems={chemData.items}
            vendors={liveChemicalVendors}
            approvedRequests={(data.ingredientPurchaseRequests || []).filter((r) => r.status === 'Approved')}
            currentUser={currentUser}
            onRefresh={onRefresh}
            onOpenNewPo={(material, qty) => openChemPoModal(material, qty)}
            onViewPo={(po) =>
              setChemPoModal({
                open: true,
                viewOnly: true,
                poNo: po.no,
                date: po.d,
                vendor: po.v,
                material: po.m,
                qty: po.q,
                unitPrice: po.p,
                pr: po.p,
                rate: po.p,
                eta: po.eta,
                status: po.s
              })
            }
            onAdvancePo={(po) => handleAdvanceChemPo(po)}
          />
        </div>
      )}

      {/* =====================================================================
          VIEW 4: PACKING MATERIALS MONITOR DASHBOARD
         ===================================================================== */}
      {activeView === 'pm-pack-monitor' && (
        <PackingMonitorDashboardView
          packingItems={packData.items}
          currentUser={currentUser}
        />
      )}

      {/* =====================================================================
          VIEW 5: PACKING VENDORS & POs (PACKING DEPARTMENT)
         ===================================================================== */}
      {activeView === 'pm-pack-vendors' && (
        <PackingVendorsAndPosView
          packingItems={packData.items}
          packingVendors={livePackingVendors}
          godownOps={data.godownOps || []}
          approvedRequests={(data.packingPurchaseRequests || []).filter((r) => r.status === 'Approved')}
          currentUser={currentUser}
          onAddGodownOp={onAddGodownOp}
          onRefresh={onRefresh}
        />
      )}

      {/* SMART CHEMICAL PURCHASE ORDER MODAL (Active for Chemical Vendors & POs) */}
      <SmartChemicalPurchaseOrderModal
        open={chemPoModal.open}
        poData={chemPoModal}
        chemicalCatalog={chemData.items}
        currentUser={currentUser}
        onClose={() => setChemPoModal((p) => ({ ...p, open: false }))}
        onSubmitPo={async (poPayload) => {
          if (!onAddGodownOp) return;
          const poNumber = poPayload.no || poPayload.po_no || `PO-CH-2026-${Math.floor(100 + Math.random() * 900)}`;
          await onAddGodownOp({
            k: 'po',
            m: 'ch',
            d: poPayload.d || poPayload.order_date || new Date().toISOString().slice(0, 10),
            no: poNumber,
            v: poPayload.v || poPayload.vendor || 'Mahavir SS Chemicals',
            mat: poPayload.mat || poPayload.material || 'SLES Paste 70%',
            q: Number(poPayload.q || poPayload.qty || 1500),
            pr: Number(poPayload.pr || poPayload.rate || 82.5),
            eta: poPayload.eta || poPayload.expected_date || new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
            st: poPayload.st || poPayload.status || 'Ordered',
            by_user: currentUser?.full_name || 'Nikhil Menon',
            by_role: currentUser?.role_title || 'Purchase Manager',
            custom_fields: poPayload.custom_fields || {}
          });
          setChemPoModal((p) => ({ ...p, open: false }));
          notify(`Created Chemical PO ${poNumber}.`);
        }}
      />
    </div>
  );
}
