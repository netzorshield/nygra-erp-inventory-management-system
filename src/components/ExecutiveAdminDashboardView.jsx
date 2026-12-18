import React, { useMemo, useRef, useState } from 'react';
import { resolveOrderedDashboardCards } from '../utils/roleDashboardLayouts.js';
import {
  Gauge,
  PieChart,
  Flame,
  Search,
  CheckCircle2,
  X,
  MapPin,
  Layers,
  RefreshCw,
  DollarSign,
  FlaskConical,
  Truck,
  ClipboardList,
  Activity,
  Building2,
  ArrowRight,
  ArrowUpRight,
  ArrowDownLeft,
  ShieldCheck,
  Package,
  Droplets,
  Boxes
} from 'lucide-react';
import {
  computeCanonicalInventory,
  buildErpSmartGraph
} from '../utils/erpSmartEngine.js';
import {
  buildThresholdMap,
  getItemThreshold,
  classifyStockStatus
} from './CriticalStockControlModal.jsx';
import { normalizeStatusKey } from './ChemicalGodownStockMap.jsx';
import { isSuperAdminUser } from './SystemLogsView.jsx';
import { SEED_PACKING_POS } from './PackingVendorsAndPosView.jsx';
import { CH_POS } from '../data/nygraGodownRegistersData.js';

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

// Shared SVG semi-circular arc helper matching Chemical & Packing Monitor Dashboards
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

const DOMAIN_META = {
  fg: {
    label: 'Main FG',
    shortLabel: 'FG',
    badgeCls: 'bg-blue-50 text-blue-800 border-blue-200',
    targetNav: 'Main Godown FG'
  },
  ch: {
    label: 'Chemicals',
    shortLabel: 'CHEM',
    badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    targetNav: 'chem-dashboard'
  },
  pk: {
    label: 'Packing',
    shortLabel: 'PACK',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
    targetNav: 'pack-monitor'
  }
};

/**
 * Unified Admin / Super Admin Monitoring Dashboard
 * Harmonized with Chemical Monitor Dashboard, Packing Materials Monitor Dashboard,
 * and Purchase Manager Dashboard:
 *  - Clean Analytics Header with Live Health Badge & Realtime Sync Pulse
 *  - 3-Card Primary Analytics Row: Interactive Status Donut Ring, Enterprise Godown Concentric Arcs, 4-Band Stock Health Gauge
 *  - Central 7/5 Interactive Multi-Godown Floor Map (Glowing Circles + Horizontal Status Bars) & Cross-Godown Shortage Queue
 *  - 4-Card Operational Pulse Strip (Assets, 5-Stage Production, Procurement/PRs, Logistics/Lab QC)
 *  - Bottom Tabbed Monitoring Console: Live Cross-Godown Inventory Matrix | Live Operations & Audit Stream | Facility Health
 */
export default function ExecutiveAdminDashboardView({
  data = {},
  currentUser = {},
  pendingQcCount = 0,
  realtimeSyncStatus = 'connected',
  dashboardLayout = null,
  dashboardRoleKey = null,
  onNavigateNav,
  onRefresh
}) {
  const [domainScope, setDomainScope] = useState('ALL'); // 'ALL' | 'fg' | 'ch' | 'pk'
  const [selectedStatus, setSelectedStatus] = useState('All'); // 'All' | 'Healthy' | 'Low Stock' | 'Critical'
  const [queueFilter, setQueueFilter] = useState('all'); // 'all' | 'Critical' | 'Low Stock'
  const [searchQuery, setSearchQuery] = useState('');
  const [bottomTab, setBottomTab] = useState('matrix'); // 'matrix' | 'stream' | 'facilities'
  const [streamFilter, setStreamFilter] = useState('ALL'); // 'ALL' | 'fg' | 'ch' | 'pk' | 'logs'
  const [refreshing, setRefreshing] = useState(false);
  const matrixRef = useRef(null);

  const isSuperAdmin = isSuperAdminUser(currentUser);
  const resolvedRoleKey = dashboardRoleKey || (isSuperAdmin ? 'super_admin' : 'admin');
  const orderedCards = useMemo(
    () => resolveOrderedDashboardCards(resolvedRoleKey, dashboardLayout),
    [resolvedRoleKey, dashboardLayout]
  );
  const dashboardTitle = isSuperAdmin
    ? 'Super Admin Monitoring Dashboard'
    : 'Admin Monitoring Dashboard';

  const handleTriggerRefresh = async () => {
    setRefreshing(true);
    try {
      if (onRefresh) await onRefresh();
    } finally {
      setTimeout(() => setRefreshing(false), 400);
    }
  };

  // =========================================================================
  // 1. CANONICAL LIVE INVENTORY ACROSS ALL 3 CENTRAL GODOWNS (FG, CHEM, PACK)
  // =========================================================================
  const inventory = useMemo(
    () =>
      computeCanonicalInventory({
        chemicalCatalog: data.chemicalCatalog || [],
        packingCatalog: data.packingCatalog || [],
        fgCatalog: data.fgCatalog || [],
        godownOps: data.godownOps || []
      }),
    [data.chemicalCatalog, data.packingCatalog, data.fgCatalog, data.godownOps]
  );

  const smartGraph = useMemo(
    () =>
      buildErpSmartGraph({
        productMasterProfiles: data.productMasterProfiles || [],
        productionFormulas: data.productionFormulas || [],
        productionBatchesV2: data.productionBatchesV2 || [],
        inventory
      }),
    [data.productMasterProfiles, data.productionFormulas, data.productionBatchesV2, inventory]
  );

  const thresholdMap = useMemo(
    () => buildThresholdMap(data.stockThresholds || []),
    [data.stockThresholds]
  );

  // Unified normalized monitoring item list across FG, Chemicals, and Packing
  const unifiedMonitoring = useMemo(() => {
    const allItems = [];
    const perDomain = {
      fg: { count: 0, healthy: 0, low: 0, critical: 0, value: 0, totalQty: 0 },
      ch: { count: 0, healthy: 0, low: 0, critical: 0, value: 0, totalQty: 0 },
      pk: { count: 0, healthy: 0, low: 0, critical: 0, value: 0, totalQty: 0 }
    };

    // 1. Main Godown FG
    inventory.fgList.forEach((it) => {
      const stock = Math.max(0, Number(it.stock || 0));
      const val = stock * Number(it.unitPrice || 180);
      const th = getItemThreshold(thresholdMap, 'fg', it.name, 10, 40);
      const status = normalizeStatusKey(classifyStockStatus(stock, th.criticalLimit, th.reorderLimit));

      perDomain.fg.count += 1;
      perDomain.fg.value += val;
      perDomain.fg.totalQty += stock;
      if (status === 'Critical') perDomain.fg.critical += 1;
      else if (status === 'Low Stock') perDomain.fg.low += 1;
      else perDomain.fg.healthy += 1;

      allItems.push({
        key: `fg-${it.name}`,
        domain: 'fg',
        name: it.name,
        subGroup: it.brand || 'NYGRA',
        stock,
        uom: it.uom || 'Units',
        criticalLimit: th.criticalLimit,
        reorderLimit: th.reorderLimit,
        value: val,
        status
      });
    });

    // 2. Chemicals Raw Materials
    inventory.chemList.forEach((it) => {
      const stock = Math.max(0, Number(it.stock || 0));
      const val = stock * Number(it.unitPrice || 95);
      const dailyBurn = Number(it.outQty || 0) / 34;
      const defMin = Number(it.minReorder || 25);
      const defRol = Number(it.reorderLevel || Math.max(defMin, Math.round(defMin + 7 * dailyBurn)));
      const th = getItemThreshold(thresholdMap, 'ch', it.name, defMin, defRol);
      const status = normalizeStatusKey(classifyStockStatus(stock, th.criticalLimit, th.reorderLimit));

      perDomain.ch.count += 1;
      perDomain.ch.value += val;
      perDomain.ch.totalQty += stock;
      if (status === 'Critical') perDomain.ch.critical += 1;
      else if (status === 'Low Stock') perDomain.ch.low += 1;
      else perDomain.ch.healthy += 1;

      allItems.push({
        key: `ch-${it.name}`,
        domain: 'ch',
        name: it.name,
        subGroup: it.category || 'Chemicals',
        stock,
        uom: it.uom || 'KG',
        criticalLimit: th.criticalLimit,
        reorderLimit: th.reorderLimit,
        value: val,
        status
      });
    });

    // 3. Packing Materials
    inventory.packList.forEach((it) => {
      const stock = Math.max(0, Number(it.stock || 0));
      const val = stock * Number(it.unitPrice || 2.5);
      const isKg = String(it.uom || '').toUpperCase().includes('KG');
      const defMin = Math.max(0, Number(it.minReorder || 0));
      const defRol = Math.max(defMin, Number(it.reorderLevel || (isKg ? 15 : 200)));
      const th = getItemThreshold(thresholdMap, 'pk', it.name, defMin, defRol);
      const status = normalizeStatusKey(classifyStockStatus(stock, th.criticalLimit, th.reorderLimit));

      perDomain.pk.count += 1;
      perDomain.pk.value += val;
      perDomain.pk.totalQty += stock;
      if (status === 'Critical') perDomain.pk.critical += 1;
      else if (status === 'Low Stock') perDomain.pk.low += 1;
      else perDomain.pk.healthy += 1;

      allItems.push({
        key: `pk-${it.name}`,
        domain: 'pk',
        name: it.name,
        subGroup: it.category || 'Packing',
        stock,
        uom: it.uom || 'PCS',
        criticalLimit: th.criticalLimit,
        reorderLimit: th.reorderLimit,
        value: val,
        status
      });
    });

    const totalAssetValue = perDomain.fg.value + perDomain.ch.value + perDomain.pk.value;
    const fgSharePct = totalAssetValue > 0 ? Math.round((perDomain.fg.value / totalAssetValue) * 100) : 0;
    const chemSharePct = totalAssetValue > 0 ? Math.round((perDomain.ch.value / totalAssetValue) * 100) : 0;
    const packSharePct = Math.max(0, 100 - fgSharePct - chemSharePct);

    return {
      allItems,
      perDomain,
      totalAssetValue,
      fgSharePct,
      chemSharePct,
      packSharePct,
      totalSkusAll: allItems.length
    };
  }, [inventory, thresholdMap]);

  // Scope items to active godown filter ('ALL' | 'fg' | 'ch' | 'pk')
  const scopedItems = useMemo(() => {
    if (domainScope === 'ALL') return unifiedMonitoring.allItems;
    return unifiedMonitoring.allItems.filter((it) => it.domain === domainScope);
  }, [unifiedMonitoring.allItems, domainScope]);

  // Scoped metrics for Donut, Gauge, Floor Map & Status Bars
  const metrics = useMemo(() => {
    const total = scopedItems.length;
    let healthy = 0;
    let low = 0;
    let critical = 0;
    scopedItems.forEach((it) => {
      if (it.status === 'Critical') critical += 1;
      else if (it.status === 'Low Stock') low += 1;
      else healthy += 1;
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
      criticalPct
    };
  }, [scopedItems]);

  // Cross-Godown Shortage & Priority Alert Queue (Critical first, ranked by buffer ratio)
  const shortageQueue = useMemo(() => {
    return scopedItems
      .filter((it) => {
        if (it.status !== 'Critical' && it.status !== 'Low Stock') return false;
        if (queueFilter !== 'all' && it.status !== queueFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'Critical' ? -1 : 1;
        const aRatio = a.reorderLimit > 0 ? a.stock / a.reorderLimit : 1;
        const bRatio = b.reorderLimit > 0 ? b.stock / b.reorderLimit : 1;
        return aRatio - bRatio;
      });
  }, [scopedItems, queueFilter]);

  // Live Inventory Matrix rows filtered by status, godown scope & search
  const filteredMatrixItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedItems
      .filter((it) => {
        if (selectedStatus !== 'All' && it.status !== selectedStatus) return false;
        if (q && !`${it.name} ${it.subGroup} ${DOMAIN_META[it.domain].label}`.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const rank = { Critical: 0, 'Low Stock': 1, Healthy: 2 };
        if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
        return a.name.localeCompare(b.name);
      });
  }, [scopedItems, selectedStatus, searchQuery]);

  // Operational Pulse Metrics (Production, Procurement/PRs, Logistics/QC, Workforce)
  const opsPulse = useMemo(() => {
    const batches = Array.isArray(data.productionBatchesV2) ? data.productionBatchesV2 : [];
    const activeBatches = batches.filter((b) => String(b.status || '').toLowerCase() !== 'completed');
    const completedBatches = batches.filter((b) => String(b.status || '').toLowerCase() === 'completed');

    const chemPrPending = (data.ingredientPurchaseRequests || []).filter(
      (r) => !r.status || r.status === 'Pending' || r.status === 'Submitted'
    ).length;
    const packPrPending = (data.packingPurchaseRequests || []).filter(
      (r) => !r.status || r.status === 'Pending' || r.status === 'Submitted'
    ).length;
    const totalPendingPrs = chemPrPending + packPrPending;

    const ops = data.godownOps || [];
    const chStatusMap = {};
    ops.filter((op) => op.k === 'post').forEach((op) => { chStatusMap[op.no] = op.st; });
    const allChemPos = [
      ...CH_POS,
      ...ops.filter((op) => op.k === 'po').map((op) => ({ no: op.no, s: op.st || 'Ordered' }))
    ].map((p) => ({ ...p, s: chStatusMap[p.no] || p.s }));
    const openChemPos = allChemPos.filter((p) => p.s !== 'Delivered' && p.s !== 'Received' && p.s !== 'Cancelled').length;

    const pkStatusMap = {};
    ops.filter((op) => op.k === 'pkpost' || op.k === 'pk_post').forEach((op) => { pkStatusMap[op.no] = op.st; });
    const allPackPos = [
      ...SEED_PACKING_POS,
      ...ops.filter((op) => op.k === 'pkpo' || op.k === 'pk_po').map((op) => ({ no: op.no, s: op.st || 'Ordered' }))
    ].map((p) => ({ ...p, s: pkStatusMap[p.no] || p.s }));
    const openPackPos = allPackPos.filter((p) => p.s !== 'Delivered' && p.s !== 'Received' && p.s !== 'Cancelled').length;

    const forms = Array.isArray(data.despatchForms) ? data.despatchForms : [];
    const inTransitForms = forms.filter((f) =>
      String(f.status || '').toLowerCase().includes('transit') ||
      String(f.status || '').toLowerCase().includes('dispatch')
    );
    const vans = Array.isArray(data.vans) ? data.vans : [];
    const activeVans = vans.filter((v) => String(v.status || 'Active').toLowerCase() !== 'inactive').length;
    const activeUsers = (data.users || []).filter((u) => u.is_active !== 0).length;
    const calibratedWeights = (data.packingUnitWeights || []).filter((w) => Number(w.unit_weight_grams) > 0).length;

    const readyProfiles = smartGraph?.summary?.readyToProduce || 0;
    const totalProfiles = smartGraph?.summary?.totalProfiles || 0;
    const bomReadinessPct = totalProfiles > 0 ? Math.round((readyProfiles / totalProfiles) * 100) : 100;

    return {
      activeBatches: activeBatches.length,
      completedBatches: completedBatches.length,
      totalBatches: batches.length,
      readyProfiles,
      totalProfiles,
      bomReadinessPct,
      mrpBottlenecks: (smartGraph?.smartMrpBottlenecks || []).length,
      totalPendingPrs,
      chemPrPending,
      packPrPending,
      openPos: openChemPos + openPackPos,
      openChemPos,
      openPackPos,
      inTransitCount: inTransitForms.length,
      activeVans,
      totalVans: vans.length,
      activeUsers,
      calibratedWeights
    };
  }, [data, smartGraph]);

  // Live Cross-Godown Operations & Security Audit Stream
  const liveStreamRows = useMemo(() => {
    const txRows = (data.godownOps || [])
      .filter((op) => op.k === 'tx' && (op.m === 'fg' || op.m === 'ch' || op.m === 'pk'))
      .map((op) => {
        const isIn = Number(op.n || 0) > 0;
        const qty = isIn ? Number(op.n || 0) : Number(op.o || 0);
        const uom = op.m === 'ch' ? 'KG' : op.m === 'pk' ? 'Units' : 'Units';
        return {
          id: `op-${op.id}`,
          domain: op.m,
          badge: DOMAIN_META[op.m]?.label || op.m.toUpperCase(),
          badgeCls: DOMAIN_META[op.m]?.badgeCls || 'bg-slate-100 text-slate-700 border-slate-200',
          title: op.i || 'Stock Movement',
          subtitle: op.p || (isIn ? 'Warehouse Inward' : 'Warehouse Outward'),
          ref: op.r || 'LEDGER',
          actor: op.by_user || 'Godown Staff',
          isIn,
          qtyLabel: `${isIn ? '+' : '−'}${fmtNum(qty, 2)} ${uom}`,
          time: op.d || (op.created_at ? String(op.created_at).slice(0, 16).replace('T', ' ') : 'Recent'),
          sortKey: op.created_at || op.d || ''
        };
      });

    const logRows = (data.logs || data.systemLogs || []).slice(0, 40).map((lg) => ({
      id: `log-${lg.id}`,
      domain: 'logs',
      badge: lg.module_name || 'Audit',
      badgeCls: 'bg-slate-100 text-slate-700 border-slate-200',
      title: lg.description || lg.action_type || 'System Activity',
      subtitle: lg.role_title || 'System',
      ref: lg.record_ref || lg.action_type || 'AUDIT',
      actor: lg.user_name || 'System',
      isIn: true,
      qtyLabel: lg.action_type || 'LOG',
      time: lg.created_at ? String(lg.created_at).slice(0, 16).replace('T', ' ') : 'Recent',
      sortKey: lg.created_at || ''
    }));

    return [...txRows, ...logRows]
      .filter((r) => streamFilter === 'ALL' || r.domain === streamFilter)
      .sort((a, b) => String(b.sortKey).localeCompare(String(a.sortKey)))
      .slice(0, 60);
  }, [data.godownOps, data.logs, data.systemLogs, streamFilter]);

  // Interactive Handlers (matching Chemical & Packing Monitor Dashboards)
  const scrollToMatrixIfMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && matrixRef.current) {
      matrixRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleShowCompleteCatalog = () => {
    setSelectedStatus('All');
    setSearchQuery('');
    setBottomTab('matrix');
    scrollToMatrixIfMobile();
  };

  const handleSelectStatus = (statusKey) => {
    setSelectedStatus(statusKey);
    setBottomTab('matrix');
    scrollToMatrixIfMobile();
  };

  const handleSelectDomain = (nextDomain) => {
    setDomainScope((prev) => (prev === nextDomain ? 'ALL' : nextDomain));
    setBottomTab('matrix');
  };

  // SVG Donut Ring Math (Card A)
  const donutRadius = 42;
  const donutCirc = 2 * Math.PI * donutRadius;
  const safeTotal = Math.max(metrics.total, 1);
  const segHealthyLen = (metrics.healthy / safeTotal) * donutCirc;
  const segLowLen = (metrics.low / safeTotal) * donutCirc;
  const segCritLen = (metrics.critical / safeTotal) * donutCirc;

  // SVG Speedometer Gauge Needle Angle (Card C: -90deg = 0%, +90deg = 100%)
  const gaugeNeedleDeg = -90 + (metrics.healthyPct / 100) * 180;

  // Concentric Semi-Circular Godown Arcs (Card B)
  const safeAllTotal = Math.max(unifiedMonitoring.totalSkusAll, 1);
  const concentricRings = [
    {
      domain: 'pk',
      label: 'Packing Materials',
      count: unifiedMonitoring.perDomain.pk.count,
      r: 70,
      color: '#F59E0B',
      dotClass: 'bg-amber-500'
    },
    {
      domain: 'fg',
      label: 'Main Godown FG',
      count: unifiedMonitoring.perDomain.fg.count,
      r: 55,
      color: '#2563EB',
      dotClass: 'bg-blue-600'
    },
    {
      domain: 'ch',
      label: 'Chemicals RM',
      count: unifiedMonitoring.perDomain.ch.count,
      r: 40,
      color: '#10B981',
      dotClass: 'bg-emerald-500'
    }
  ];

  // Interactive Multi-Godown Floor Map Glowing Circles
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

  const activeScopeLabel =
    domainScope === 'ALL'
      ? 'All 3 Central Godowns'
      : DOMAIN_META[domainScope]?.label || 'Enterprise';

  return (
    <div className="space-y-4 sm:space-y-5 max-w-7xl mx-auto pb-10">
      {/* =====================================================================
          1. CLEAN MONITORING HEADER (MATCHING CHEMICAL & PACKING MONITORS)
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3.5 sm:px-6 sm:py-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
            <Gauge className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-xl font-black tracking-tight text-slate-900 truncate">
                {dashboardTitle}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${metrics.healthyPct >= 60
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : metrics.healthyPct >= 40
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full animate-pulse ${metrics.healthyPct >= 60 ? 'bg-emerald-500' : metrics.healthyPct >= 40 ? 'bg-amber-500' : 'bg-rose-500'
                    }`}
                />
                <span>Health {metrics.healthyPct}%</span>
              </span>
              {realtimeSyncStatus === 'connected' && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200/80">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>Live Sync</span>
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 truncate mt-0.5">
              {currentUser?.full_name || 'Administrator'} ({currentUser?.role_title || 'Admin'}) · {unifiedMonitoring.totalSkusAll} Tracked SKUs across FG, Chemicals &amp; Packing
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono font-bold text-[#0F3460] bg-blue-50/80 border border-blue-200/80 px-3 py-1 rounded-full">
            {fmtCurrencyCompact(unifiedMonitoring.totalAssetValue)} Assets · {opsPulse.activeUsers} Staff
          </span>
          <button
            type="button"
            onClick={handleTriggerRefresh}
            title="Refresh Live Monitoring Telemetry"
            className="p-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-[#0F3460] border border-slate-200/90 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[#0F3460]' : ''}`} />
          </button>
        </div>
      </div>

      {/* =====================================================================
          2. DYNAMIC PER-ROLE ORDERED DASHBOARD CARDS (12-COLUMN GRID)
         ===================================================================== */}
      {(() => {
        const cardMap = {
          kpi_status_donut: (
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
                        className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl border transition cursor-pointer ${isActive ? `${row.active} font-bold` : 'border-transparent hover:bg-slate-50'
                          }`}
                      >
                        <span className={`min-w-[28px] h-6 px-1.5 rounded-full text-[10px] font-mono font-black flex items-center justify-center shrink-0 ${row.dot}`}>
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
                  title="Tap ring to view complete enterprise catalog"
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
                    <span className="text-[10px] font-bold text-slate-400 leading-none">
                      {domainScope === 'ALL' ? 'Total' : DOMAIN_META[domainScope].shortLabel}
                    </span>
                    <span className="text-xl font-black font-mono text-slate-900 leading-tight group-hover:text-[#0F3460]">
                      {metrics.total}
                    </span>
                  </div>
                </button>
              </div>
            </div>
          ),
          kpi_godown_mix: (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Enterprise Godown Mix
                </span>
                <span className="text-[10px] font-mono font-bold text-slate-400">3 Godowns</span>
              </div>

              <div className="flex flex-col items-center">
                <svg viewBox="0 0 180 102" className="w-full max-w-[188px] h-[94px]">
                  {concentricRings.map((ring) => {
                    const sweep = Math.max(14, Math.round((ring.count / safeAllTotal) * 180));
                    const isDimmed = domainScope !== 'ALL' && domainScope !== ring.domain;
                    return (
                      <g
                        key={ring.domain}
                        onClick={() => handleSelectDomain(ring.domain)}
                        className="cursor-pointer"
                        opacity={isDimmed ? 0.3 : 1}
                      >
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
                    {unifiedMonitoring.totalSkusAll}
                  </text>
                </svg>

                <div className="w-full space-y-1 pt-1.5 border-t border-slate-100">
                  {concentricRings.map((ring) => {
                    const active = domainScope === ring.domain;
                    return (
                      <button
                        key={ring.domain}
                        type="button"
                        onClick={() => handleSelectDomain(ring.domain)}
                        className={`w-full flex items-center justify-between text-[11px] px-1.5 py-0.5 rounded-lg transition cursor-pointer ${active ? 'bg-blue-50/90 text-[#0F3460]' : 'hover:bg-slate-50'
                          }`}
                      >
                        <span className="flex items-center gap-1.5 text-slate-600 font-semibold">
                          <span className={`w-2 h-2 rounded-full ${ring.dotClass}`} />
                          <span>{ring.label}</span>
                        </span>
                        <span className="font-mono font-extrabold text-slate-900">{ring.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ),
          kpi_health_gauge: (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-[#0F3460]" />
                  <span>Enterprise Health Gauge</span>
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
          floor_map: (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col">
              <div className="px-4 py-3.5 sm:px-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-slate-800 truncate">
                      Interactive Enterprise Warehouse Monitor Map
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate">
                      Tap floor for all SKUs · Tap status circle, bar, or godown pill to filter
                    </p>
                  </div>
                </div>

                {/* Godown Scope Switcher Pills */}
                <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
                  {[
                    { id: 'ALL', label: 'All (3)' },
                    { id: 'fg', label: 'Main FG' },
                    { id: 'ch', label: 'Chemicals' },
                    { id: 'pk', label: 'Packing' }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDomainScope(tab.id)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${domainScope === tab.id
                        ? 'bg-[#0F3460] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 sm:p-5 space-y-4 flex-1 flex flex-col justify-between">
                {/* Tappable SVG Floor Map Canvas */}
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
                  aria-label="Tap enterprise warehouse floor map to view complete catalog"
                  className={`relative rounded-2xl border-2 overflow-hidden transition-all cursor-pointer select-none ${selectedStatus === 'All'
                    ? 'border-[#0F3460]/80 ring-2 ring-[#0F3460]/10 bg-gradient-to-br from-slate-50 via-white to-blue-50/40'
                    : 'border-slate-200 hover:border-[#0F3460]/60 bg-gradient-to-br from-slate-50/80 via-white to-slate-50'
                    }`}
                >
                  <div className="px-3.5 pt-3 flex items-center justify-between gap-2 relative z-10">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-200 bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700 px-2.5 py-0.5 rounded-full">
                      <Layers className="w-3 h-3 text-[#0F3460] dark:text-blue-300" />
                      <span>{activeScopeLabel}</span>
                    </span>
                    <span className="text-[10px] font-bold text-[#0F3460] dark:text-blue-200 bg-blue-50/90 dark:bg-blue-500/20 border border-blue-200/70 dark:border-blue-400/40 px-2.5 py-0.5 rounded-full">
                      Tap Floor → All {metrics.total} SKUs
                    </span>
                  </div>

                  <div className="w-full px-2 pb-2">
                    <svg
                      viewBox="0 0 500 210"
                      className="w-full h-[185px] sm:h-[205px] block"
                      role="img"
                      aria-label="Color-coded enterprise warehouse status circles"
                    >
                      <defs>
                        <pattern id="adminFloorGrid" width="25" height="25" patternUnits="userSpaceOnUse">
                          <path
                            d="M 25 0 L 0 0 0 25"
                            fill="none"
                            stroke="#E2E8F0"
                            strokeWidth="0.75"
                            strokeDasharray="2 2"
                          />
                        </pattern>
                      </defs>

                      <rect x="8" y="6" width="484" height="196" rx="14" fill="url(#adminFloorGrid)" stroke="#E2E8F0" strokeWidth="1" />

                      {mapCircles.map((c) => {
                        const isActive = selectedStatus === c.key;
                        const isDimmed = selectedStatus !== 'All' && !isActive;
                        return (
                          <g
                            key={c.key}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectStatus(selectedStatus === c.key ? 'All' : c.key);
                            }}
                            className="cursor-pointer transition-opacity duration-200"
                            opacity={isDimmed ? 0.35 : 1}
                          >
                            {c.satellites.map((sat, idx) => (
                              <circle key={idx} cx={sat.cx} cy={sat.cy} r={sat.r} fill={c.halo} fillOpacity="0.28" />
                            ))}
                            <circle
                              cx={c.cx}
                              cy={c.cy}
                              r={c.r + (isActive ? 13 : 9)}
                              fill={c.halo}
                              fillOpacity={isActive ? '0.32' : '0.2'}
                            />
                            <circle
                              cx={c.cx}
                              cy={c.cy}
                              r={c.r}
                              fill={c.fill}
                              fillOpacity="0.88"
                              stroke={isActive ? '#0F172A' : c.stroke}
                              strokeWidth={isActive ? '2.5' : '1.5'}
                            />
                            <text
                              x={c.cx}
                              y={c.cy - 2}
                              textAnchor="middle"
                              fill="#FFFFFF"
                              fontSize="18"
                              fontWeight="900"
                              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                            >
                              {c.count}
                            </text>
                            <text
                              x={c.cx}
                              y={c.cy + 14}
                              textAnchor="middle"
                              fill="#FFFFFF"
                              fontSize="9.5"
                              fontWeight="800"
                              letterSpacing="0.04em"
                            >
                              {c.label.toUpperCase()}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>

                {/* Interactive Horizontal Status Bars */}
                <div className="space-y-2">
                  {statusBars.map((row) => {
                    const isActive = selectedStatus === row.key;
                    return (
                      <button
                        key={row.key}
                        type="button"
                        onClick={() => handleSelectStatus(isActive ? 'All' : row.key)}
                        className={`w-full rounded-xl border px-3 py-2.5 transition-all cursor-pointer flex items-center gap-3 ${isActive ? row.activeRow : row.idleRow
                          }`}
                      >
                        <span className={`min-w-[30px] h-7 px-1.5 rounded-full font-mono text-xs font-black flex items-center justify-center shrink-0 ${row.badgeBg}`}>
                          {row.count}
                        </span>
                        <div className="flex-1 min-w-0 text-left space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-extrabold ${row.textColor}`}>{row.label}</span>
                            <span className="font-mono text-[11px] font-bold text-slate-600">{row.pct}%</span>
                          </div>
                          <div className={`w-full h-2 rounded-full overflow-hidden ${row.trackBg}`}>
                            <div
                              style={{ width: `${Math.max(row.pct, row.count > 0 ? 4 : 0)}%` }}
                              className={`h-full rounded-full transition-all duration-300 ${row.barBg}`}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ),
          shortage_queue: (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col">
              <div className="px-4 py-3.5 sm:px-5 border-b border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                      <Flame className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-slate-800 truncate">
                        Cross-Godown Shortage Queue
                      </h3>
                      <p className="text-[11px] text-slate-500 truncate">
                        Ranked buffer bars across {activeScopeLabel} · Tap to filter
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
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${queueFilter === opt.id
                        ? 'bg-[#0F3460] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-slate-100 max-h-[395px] overflow-y-auto px-4 sm:px-5 flex-1">
                {shortageQueue.length === 0 ? (
                  <div className="py-12 text-center space-y-1.5">
                    <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
                    <div className="text-xs font-bold text-slate-700">No Active Shortage Alerts</div>
                    <div className="text-[11px] text-slate-400">All monitored SKUs are within safe stock thresholds.</div>
                  </div>
                ) : (
                  shortageQueue.slice(0, 60).map((it) => {
                    const isCrit = it.status === 'Critical';
                    const pct =
                      it.reorderLimit > 0
                        ? Math.min(100, Math.max(it.stock > 0 ? 6 : 0, Math.round((it.stock / it.reorderLimit) * 100)))
                        : 0;
                    const dom = DOMAIN_META[it.domain];
                    return (
                      <button
                        key={it.key}
                        type="button"
                        onClick={() => {
                          setDomainScope(it.domain);
                          handleSelectStatus(it.status);
                        }}
                        className="w-full text-left py-3 hover:bg-slate-50/80 transition-colors cursor-pointer block space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`px-1.5 py-0.2 rounded text-[9px] font-black border shrink-0 ${dom.badgeCls}`}>
                              {dom.shortLabel}
                            </span>
                            <span className="text-xs font-extrabold text-slate-900 truncate">{it.name}</span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${isCrit
                              ? 'bg-rose-100 text-rose-800 border-rose-200'
                              : 'bg-amber-100 text-amber-900 border-amber-200'
                              }`}
                          >
                            {isCrit ? 'Critical' : 'Low Stock'}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden border border-slate-200/70">
                            <div
                              style={{ width: `${pct}%` }}
                              className={`h-full rounded-full transition-all ${isCrit ? 'bg-rose-500' : 'bg-amber-400'
                                }`}
                            />
                          </div>
                          <span className="font-mono text-[11px] font-bold text-slate-700 whitespace-nowrap shrink-0">
                            {fmtNum(it.stock, 1)} / {fmtNum(it.reorderLimit, 0)} {it.uom}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ),
          executive_pillars: (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Pillar 1: Enterprise Valuation */}
              <button
                type="button"
                onClick={() => onNavigateNav && onNavigateNav('Main Godown FG')}
                className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs hover:border-blue-300 hover:shadow-sm transition text-left cursor-pointer group flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Enterprise Stock Value</span>
                  <span className="w-7 h-7 rounded-lg bg-blue-50 text-[#0F3460] flex items-center justify-center">
                    <DollarSign className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div>
                  <div className="text-xl font-black font-mono text-slate-900">
                    {fmtCurrencyCompact(unifiedMonitoring.totalAssetValue)}
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden flex mt-2">
                    <div className="bg-blue-600 h-full" style={{ width: `${unifiedMonitoring.fgSharePct}%` }} />
                    <div className="bg-emerald-500 h-full" style={{ width: `${unifiedMonitoring.chemSharePct}%` }} />
                    <div className="bg-amber-500 h-full" style={{ width: `${unifiedMonitoring.packSharePct}%` }} />
                  </div>
                </div>
                <div className="text-[10px] font-semibold text-slate-500 flex items-center justify-between pt-1.5 border-t border-slate-100">
                  <span>FG {unifiedMonitoring.fgSharePct}% · Ch {unifiedMonitoring.chemSharePct}% · Pk {unifiedMonitoring.packSharePct}%</span>
                  <ArrowRight className="w-3 h-3 text-slate-300 group-hover:text-[#0F3460]" />
                </div>
              </button>

              {/* Pillar 2: 5-Stage Production Floor */}
              <button
                type="button"
                onClick={() => onNavigateNav && onNavigateNav('Production & Formulas')}
                className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs hover:border-indigo-300 hover:shadow-sm transition text-left cursor-pointer group flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Production &amp; BOM</span>
                  <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center">
                    <FlaskConical className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div>
                  <div className="text-xl font-black font-mono text-slate-900">
                    {opsPulse.activeBatches}{' '}
                    <span className="text-xs font-bold text-slate-400">Active / {opsPulse.totalBatches}</span>
                  </div>
                  <div className="text-[11px] font-bold text-emerald-700 mt-0.5">
                    BOM Ready: {opsPulse.bomReadinessPct}% ({opsPulse.readyProfiles}/{opsPulse.totalProfiles})
                  </div>
                </div>
                <div className="text-[10px] font-semibold text-slate-500 flex items-center justify-between pt-1.5 border-t border-slate-100">
                  <span>{opsPulse.mrpBottlenecks} MRP Bottleneck(s)</span>
                  <ArrowRight className="w-3 h-3 text-slate-300 group-hover:text-indigo-700" />
                </div>
              </button>

              {/* Pillar 3: Procurement & Purchase Requests */}
              <button
                type="button"
                onClick={() => onNavigateNav && onNavigateNav('Chemicals Inventory')}
                className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs hover:border-amber-300 hover:shadow-sm transition text-left cursor-pointer group flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Procurement Pulse</span>
                  <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                    <ClipboardList className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div>
                  <div className="text-xl font-black font-mono text-slate-900">
                    {opsPulse.totalPendingPrs}{' '}
                    <span className="text-xs font-bold text-slate-400">Pending PRs</span>
                  </div>
                  <div className="text-[11px] font-bold text-amber-700 mt-0.5">
                    {opsPulse.openPos} Open POs (Ch {opsPulse.openChemPos} · Pk {opsPulse.openPackPos})
                  </div>
                </div>
                <div className="text-[10px] font-semibold text-slate-500 flex items-center justify-between pt-1.5 border-t border-slate-100">
                  <span>Chem PR: {opsPulse.chemPrPending} · Pack PR: {opsPulse.packPrPending}</span>
                  <ArrowRight className="w-3 h-3 text-slate-300 group-hover:text-amber-700" />
                </div>
              </button>

              {/* Pillar 4: Despatch & Fleet */}
              <button
                type="button"
                onClick={() => onNavigateNav && onNavigateNav('Despatch & Return')}
                className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs hover:border-rose-300 hover:shadow-sm transition text-left cursor-pointer group flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Despatch &amp; Fleet</span>
                  <span className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                    <Truck className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div>
                  <div className="text-xl font-black font-mono text-slate-900">
                    {opsPulse.inTransitCount}{' '}
                    <span className="text-xs font-bold text-slate-400">In-Transit</span>
                  </div>
                  <div className="text-[11px] font-bold text-emerald-700 mt-0.5">
                    {opsPulse.activeVans} / {opsPulse.totalVans} Sales Vans Active
                  </div>
                </div>
                <div className="text-[10px] font-semibold text-slate-500 flex items-center justify-between pt-1.5 border-t border-slate-100">
                  <span>{(data.despatchForms || []).length} Despatch Forms Logged</span>
                  <ArrowRight className="w-3 h-3 text-slate-300 group-hover:text-rose-600" />
                </div>
              </button>
            </div>
          ),
          operations_matrix: (
            <div
              ref={matrixRef}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden"
            >
              {/* Tabbed Header */}
              <div className="px-4 py-3.5 sm:px-5 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/80 w-fit">
                  {[
                    { id: 'matrix', label: `Live Inventory Matrix (${filteredMatrixItems.length})`, icon: Layers },
                    { id: 'stream', label: 'Live Operations & Audit Stream', icon: Activity },
                    { id: 'facilities', label: 'Facility Monitor (5 Hubs)', icon: Building2 }
                  ].map((t) => {
                    const Icon = t.icon;
                    const active = bottomTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setBottomTab(t.id)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${active
                          ? 'bg-[#0F3460] text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                          }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                {bottomTab === 'matrix' && (
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedStatus !== 'All' && (
                      <button
                        type="button"
                        onClick={() => setSelectedStatus('All')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${selectedStatus === 'Healthy'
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
                    {domainScope !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setDomainScope('ALL')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-100 text-[#0F3460] border border-blue-200 cursor-pointer"
                      >
                        <span>{DOMAIN_META[domainScope].label}</span>
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    <div className="relative flex-1 sm:flex-initial">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search SKU, brand, or godown..."
                        className="w-full sm:w-64 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#0F3460] focus:outline-none pl-8 pr-3 py-1.5 text-xs font-semibold text-slate-900"
                      />
                    </div>
                  </div>
                )}

                {bottomTab === 'stream' && (
                  <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
                    {[
                      { id: 'ALL', label: 'All Ops' },
                      { id: 'fg', label: 'Main FG' },
                      { id: 'ch', label: 'Chemicals' },
                      { id: 'pk', label: 'Packing' },
                      { id: 'logs', label: 'Audit Logs' }
                    ].map((ft) => (
                      <button
                        key={ft.id}
                        type="button"
                        onClick={() => setStreamFilter(ft.id)}
                        className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${streamFilter === ft.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                          }`}
                      >
                        {ft.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* TAB 1: LIVE CROSS-GODOWN INVENTORY MATRIX (CLEAN MONITORING TABLE) */}
              {bottomTab === 'matrix' && (
                <div className="w-full overflow-x-auto overflow-y-auto max-h-[520px]">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="py-3 px-4 sm:px-5">SKU / Item Name</th>
                        <th className="py-3 px-3">Godown</th>
                        <th className="py-3 px-3 hidden sm:table-cell">Category / Brand</th>
                        <th className="py-3 px-3 sm:px-5 text-right whitespace-nowrap">Current Quantity</th>
                        <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {filteredMatrixItems.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 px-4 text-center text-xs font-semibold text-slate-400">
                            No inventory items match the current monitoring filter.
                          </td>
                        </tr>
                      ) : (
                        filteredMatrixItems.map((it) => {
                          const isCrit = it.status === 'Critical';
                          const isLow = it.status === 'Low Stock';
                          const dom = DOMAIN_META[it.domain];
                          return (
                            <tr key={it.key} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3 px-4 sm:px-5 text-xs sm:text-sm font-bold text-slate-900">
                                {it.name}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${dom.badgeCls}`}>
                                  {dom.label}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-xs font-semibold text-slate-500 hidden sm:table-cell">
                                {it.subGroup}
                              </td>
                              <td className="py-3 px-3 sm:px-5 text-right whitespace-nowrap font-mono">
                                <span className="text-xs sm:text-sm font-black text-slate-900">
                                  {fmtNum(it.stock, it.domain === 'ch' ? 2 : 0)}
                                </span>{' '}
                                <span className="text-[10px] font-bold text-slate-500">{it.uom}</span>
                              </td>
                              <td className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${isCrit
                                    ? 'bg-rose-100 text-rose-800 border-rose-300'
                                    : isLow
                                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                                      : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                    }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${isCrit ? 'bg-rose-500' : isLow ? 'bg-amber-500' : 'bg-emerald-500'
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
              )}

              {/* TAB 2: LIVE OPERATIONS & AUDIT STREAM */}
              {bottomTab === 'stream' && (
                <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto text-xs">
                  {liveStreamRows.length === 0 ? (
                    <div className="py-12 text-center text-xs font-semibold text-slate-400">
                      No recent operations recorded for this filter.
                    </div>
                  ) : (
                    liveStreamRows.map((row) => (
                      <div
                        key={row.id}
                        className="px-4 sm:px-5 py-3 hover:bg-slate-50/90 transition flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                      >
                        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase border shrink-0 ${row.badgeCls}`}>
                            {row.badge}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate">{row.title}</div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {row.subtitle} · <span className="font-mono font-semibold text-slate-600">{row.ref}</span> · {row.actor}
                            </div>
                          </div>
                        </div>
                        <div className="flex sm:flex-col items-end justify-between shrink-0 gap-0.5">
                          <span
                            className={`font-mono font-black text-xs inline-flex items-center gap-0.5 ${row.domain === 'logs'
                              ? 'text-slate-600'
                              : row.isIn
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                              }`}
                          >
                            {row.domain !== 'logs' &&
                              (row.isIn ? <ArrowDownLeft className="w-3 h-3" /> : <ArrowUpRight className="w-3 h-3" />)}
                            {row.qtyLabel}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{row.time}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 3: FACILITY HEALTH MONITOR (5 ENTERPRISE HUBS) */}
              {bottomTab === 'facilities' && (
                <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3.5">
                  {[
                    {
                      code: 'U-GODOWN-FG',
                      title: 'Main Godown FG',
                      icon: Boxes,
                      badgeCls: 'bg-blue-100 text-blue-900',
                      btnCls: 'bg-blue-50 hover:bg-blue-100 text-blue-800',
                      hasAlert: unifiedMonitoring.perDomain.fg.critical > 0,
                      rows: [
                        ['Custodians', 'Manoj · Vinod'],
                        ['Live Units', fmtNum(unifiedMonitoring.perDomain.fg.totalQty, 0)],
                        ['Critical SKUs', `${unifiedMonitoring.perDomain.fg.critical} / ${unifiedMonitoring.perDomain.fg.count}`]
                      ],
                      nav: 'Main Godown FG'
                    },
                    {
                      code: 'U-GODOWN-CHEM',
                      title: 'Chemicals RM Store',
                      icon: Droplets,
                      badgeCls: 'bg-emerald-100 text-emerald-900',
                      btnCls: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900',
                      hasAlert: unifiedMonitoring.perDomain.ch.critical > 0,
                      rows: [
                        ['Custodians', 'Dr. Rajesh · Anand'],
                        ['Live Weight', `${fmtNum(unifiedMonitoring.perDomain.ch.totalQty, 0)} KG`],
                        ['Critical SKUs', `${unifiedMonitoring.perDomain.ch.critical} / ${unifiedMonitoring.perDomain.ch.count}`]
                      ],
                      nav: 'chem-dashboard'
                    },
                    {
                      code: 'U-GODOWN-PACK',
                      title: 'Packing Materials',
                      icon: Package,
                      badgeCls: 'bg-amber-100 text-amber-900',
                      btnCls: 'bg-amber-50 hover:bg-amber-100 text-amber-900',
                      hasAlert: unifiedMonitoring.perDomain.pk.critical > 0,
                      rows: [
                        ['Custodians', 'Suresh · Riyas'],
                        ['Calibrated Wts', `${opsPulse.calibratedWeights} SKUs`],
                        ['Critical SKUs', `${unifiedMonitoring.perDomain.pk.critical} / ${unifiedMonitoring.perDomain.pk.count}`]
                      ],
                      nav: 'pack-monitor'
                    },
                    {
                      code: 'PLANT & BOM',
                      title: 'Production Floor',
                      icon: FlaskConical,
                      badgeCls: 'bg-indigo-100 text-indigo-900',
                      btnCls: 'bg-indigo-50 hover:bg-indigo-100 text-indigo-900',
                      hasAlert: opsPulse.mrpBottlenecks > 0,
                      rows: [
                        ['Active Batches', String(opsPulse.activeBatches)],
                        ['Completed Runs', String(opsPulse.completedBatches)],
                        ['BOM Ready', `${opsPulse.bomReadinessPct}%`]
                      ],
                      nav: 'Production & Formulas'
                    },
                    {
                      code: 'MALABAR 4-HUB',
                      title: 'Despatch & Fleet',
                      icon: Truck,
                      badgeCls: 'bg-slate-200 text-slate-800',
                      btnCls: 'bg-slate-100 hover:bg-slate-200 text-slate-800',
                      hasAlert: opsPulse.inTransitCount > 0,
                      rows: [
                        ['Active Vans', `${opsPulse.activeVans} / ${opsPulse.totalVans}`],
                        ['In-Transit', String(opsPulse.inTransitCount)],
                        ['Despatch Forms', String((data.despatchForms || []).length)]
                      ],
                      nav: 'Despatch & Return'
                    }
                  ].map((hub) => {
                    const HubIcon = hub.icon;
                    return (
                      <div
                        key={hub.code}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:border-[#0F3460]/40 transition flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black ${hub.badgeCls}`}>{hub.code}</span>
                            <span className={`w-2 h-2 rounded-full ${hub.hasAlert ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'}`} />
                          </div>
                          <h4 className="font-black text-slate-900 text-xs mt-2 flex items-center gap-1.5">
                            <HubIcon className="w-3.5 h-3.5 text-slate-500" />
                            <span>{hub.title}</span>
                          </h4>
                          <div className="mt-2.5 space-y-1 text-[11px]">
                            {hub.rows.map(([k, v]) => (
                              <div key={k} className="flex justify-between py-0.5 border-b border-slate-200/60 last:border-b-0">
                                <span className="text-slate-500">{k}</span>
                                <span className="font-mono font-bold text-slate-800">{v}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                        {onNavigateNav && (
                          <button
                            type="button"
                            onClick={() => onNavigateNav(hub.nav)}
                            className={`w-full py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition ${hub.btnCls}`}
                          >
                            <span>Open Monitor</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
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
