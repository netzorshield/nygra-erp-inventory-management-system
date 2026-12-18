import React, { useState, useMemo, useEffect } from 'react';
import {
  Package,
  Search,
  Plus,
  Download,
  Truck,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Trash2,
  ShieldCheck,
  Lock,
  Sparkles,
  FileText,
  BookOpen,
  X,
  Edit2,
  Tag,
  Sliders,
  Layers,
  Box,
  PlusCircle,
  HelpCircle,
  RotateCcw,
  ArrowUpRight,
  ArrowDownLeft,
  Calculator,
  History,
  Building2,
  Scale,
  Check,
  RefreshCw,
  ClipboardList,
  ShieldAlert,
  AlertOctagon,
  Info
} from 'lucide-react';
import { isSuperAdminUser } from './SystemLogsView.jsx';
import {
  getUserThresholdPermissions,
  buildThresholdMap,
  getItemThreshold,
  classifyStockStatus,
  getStatusBadgeClasses,
  ThresholdEditModal
} from './CriticalStockControlModal.jsx';
import { ChannelAndVanFleetManagerModal } from './ChannelAndVanFleetManagerModal.jsx';
import { MainGodownFgMonitorDashboard } from './MainGodownFgMonitorDashboard.jsx';
import { NEGATIVE_STOCK_ERROR, validateAggregateDeductions, isNegativeStockDeduction } from '../utils/stockValidation.js';
import { canExportCsv } from '../utils/granularPermissions.js';
import { downloadCsvChunked } from '../utils/secureExportUtils.js';
import { DynamicChannelRoutingPicker } from './DynamicChannelRoutingPicker.jsx';
import { HierarchicalFgSkuPicker } from './HierarchicalFgSkuPicker.jsx';
import { apiUrl } from '../utils/apiClient.js';
import { resolvePcsPerBox, pcsToBoxStats, boxesToPcs, formatPcsPerBoxBadge } from '../utils/pcsBoxUtils.js';
import {
  FG_BRAND_SUMMARY,
  FG_CHANNEL_DISTRIBUTION,
  FG_MASTER_ITEMS,
  FG_DAYBOOK,
  FG_DAMAGES,
  AUTHORIZED_CENTRAL_GODOWN_ROLES
} from '../data/nygraGodownRegistersData.js';
import { FG_ITEMS_FULL } from '../data/nygraFullWorkbookData.js';

const fmtNum = (v, dec = 2) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '0';
  const n = Number(v);
  const safeMax = Math.max(0, Math.min(20, Math.floor(Number(dec ?? 2) || 0)));
  if (safeMax === 0 || Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: Math.min(1, safeMax), maximumFractionDigits: safeMax });
};

const downloadCsv = (filename, rows) => {
  downloadCsvChunked(filename, rows);
};

const DEFAULT_FG_CHANNEL_CATALOG = [
  { id: 'FGOPT-01', name: 'DAISION 9757', legacy_key: 'DAISION 9757', group_name: 'Van Sales Executives & Vans', default_op: 'out', badge: 'Van Sales Exec • Van 9757', ref_prefix: 'VLOAD-9757', sales_executive: 'Daision', vehicle_no: 'KL-12-VN-9757 (9757)', van_id: 'VAN-MAIN-9757' },
  { id: 'FGOPT-02', name: 'JAMSHEER 8481', legacy_key: 'JAMSHEER 8481', group_name: 'Van Sales Executives & Vans', default_op: 'out', badge: 'Van Sales Exec • Van 8481', ref_prefix: 'VLOAD-8481', sales_executive: 'Jamsheer', vehicle_no: 'KL-12-VN-8481 (8481)', van_id: 'VAN-MAIN-8481' },
  { id: 'FGOPT-03', name: 'NESTO HYPERMARKET', legacy_key: 'NESTO HYPERMARKET', group_name: 'Modern Retail Hypermarkets', default_op: 'out', badge: 'Modern Retail', ref_prefix: 'INV-NESTO', sales_executive: 'Faisal Rahman', vehicle_no: 'KL73F6761', van_id: 'VAN-MAIN-01' },
  { id: 'FGOPT-04', name: 'SMILE HYPERMARKET', legacy_key: 'SMILE HYPERMARKET', group_name: 'Modern Retail Hypermarkets', default_op: 'out', badge: 'Modern Retail', ref_prefix: 'INV-SMILE', sales_executive: 'Shameer V. P.', vehicle_no: 'KL-11-BR-4410', van_id: 'VAN-CLT-01' },
  { id: 'FGOPT-05', name: 'GREENS HYPER', legacy_key: 'GREENS HYPER', group_name: 'Modern Retail Hypermarkets', default_op: 'out', badge: 'Modern Retail', ref_prefix: 'INV-GREENS', sales_executive: 'Rashid Ali', vehicle_no: 'KL-10-AV-3329', van_id: 'VAN-MLP-01' },
  { id: 'FGOPT-06', name: 'MALAPPURAM GODOWN', legacy_key: 'MALAPPURAM GODOWN', group_name: 'Malabar Branch Depots', default_op: 'out', badge: 'Branch Godown', ref_prefix: 'IGDF-MLP', sales_executive: 'Pete Issac Abraham', vehicle_no: 'KL-10-AV-3329', van_id: 'VAN-MLP-01' },
  { id: 'FGOPT-07', name: 'CALICUT GODOWN', legacy_key: 'CALICUT GODOWN', group_name: 'Malabar Branch Depots', default_op: 'out', badge: 'Branch Godown', ref_prefix: 'IGDF-CLT', sales_executive: 'Jinesh K. J.', vehicle_no: 'KL73F6761', van_id: 'VAN-CLT-01' },
  { id: 'FGOPT-08', name: 'NILAMBUR GODOWN', legacy_key: 'NILAMBUR GODOWN', group_name: 'Malabar Branch Depots', default_op: 'out', badge: 'Branch Godown', ref_prefix: 'IGDF-NLB', sales_executive: 'Salim Mohammed', vehicle_no: 'KL-10-BC-7731', van_id: 'VAN-NLB-01' },
  { id: 'FGOPT-09', name: 'NADAPURAM GODOWN', legacy_key: 'NADAPURAM GODOWN', group_name: 'Malabar Branch Depots', default_op: 'out', badge: 'Branch Godown', ref_prefix: 'IGDF-NDP', sales_executive: 'Jobin Joseph', vehicle_no: 'KL-18-AC-9102', van_id: 'VAN-NDP-01' },
  { id: 'FGOPT-10', name: 'MAIN GODOWN', legacy_key: 'MAIN GODOWN', group_name: 'Inward Production & Stock', default_op: 'in', badge: 'Central Inward', ref_prefix: 'MFG-MAIN', sales_executive: 'Suresh Babu', vehicle_no: '', van_id: '' },
  { id: 'FGOPT-11', name: 'PRODUCTION', legacy_key: 'PRODUCTION', group_name: 'Inward Production & Stock', default_op: 'in', badge: 'Factory Batch', ref_prefix: 'BWO-PROD', sales_executive: 'Dr. Karthik Menon', vehicle_no: '', van_id: '' },
  { id: 'FGOPT-12', name: 'OPENING STOCK', legacy_key: 'OPENING STOCK', group_name: 'Inward Production & Stock', default_op: 'in', badge: 'Opening Balance', ref_prefix: 'OPEN-BAL', sales_executive: 'Nikhil Das (Auditor)', vehicle_no: '', van_id: '' },
  { id: 'FGOPT-13', name: 'PURCHASE', legacy_key: 'PURCHASE', group_name: 'Inward Production & Stock', default_op: 'in', badge: 'FG Purchase', ref_prefix: 'PO-FG', sales_executive: 'Vinod Kumar', vehicle_no: '', van_id: '' },
  { id: 'FGOPT-14', name: 'GODOWN SALES', legacy_key: 'GODOWN SALES', group_name: 'Direct Sales, Adjustments & Damage', default_op: 'out', badge: 'Direct Counter Sale', ref_prefix: 'GSALE', sales_executive: 'Manoj K. P.', vehicle_no: '', van_id: '' },
  { id: 'FGOPT-15', name: 'STOCK ADJUSTMENT', legacy_key: 'STOCK ADJUSTMENT', group_name: 'Direct Sales, Adjustments & Damage', default_op: 'in', badge: 'Audit Adjustment', ref_prefix: 'ADJ-FG', sales_executive: 'Nikhil Das (CFO Audit)', vehicle_no: '', van_id: '' },
  { id: 'FGOPT-16', name: 'DAMAGE', legacy_key: 'DAMAGE', group_name: 'Direct Sales, Adjustments & Damage', default_op: 'dmg', badge: 'Damage Deduction', ref_prefix: 'DMG-FG', sales_executive: 'Anandakrishnan P.', vehicle_no: '', van_id: '' }
];

export function FactoryAndGodownView({
  batches = [],
  productionBatchesV2 = [],
  productionVouchers = [],
  packingJournals = [],
  godownOps = [],
  vans = [],
  vanInventory = [],
  vanTx = [],
  vanPriceLists = [],
  vanCustomers = [],
  vanRoutes = [],
  vanStockTransfers = [],
  vanOrders = [],
  vanInvoices = [],
  vanPayments = [],
  vanDeliveries = [],
  vanReturns = [],
  vanAttendance = [],
  vanLocations = [],
  vanHubCredentials = [],
  fgChannelOptions = [],
  fgCatalog = [],
  fgBrands = [],
  branchFgItems = [],
  stockThresholds = [],
  onSaveStockThreshold,
  currentUser,
  users = [],
  onSwitchRoleUser,
  onAddGodownOp,
  onDeleteGodownOp,
  onRefresh,
  onNavigateNav,
  isLedgerView = false,
  daybookLedgerOnly = false,
  activeSubTab,
  onSubTabChange,
  dashboardLayout = null
}) {
  const [internalSubTab, setInternalSubTab] = useState(daybookLedgerOnly ? 'daybook' : activeSubTab || 'register');
  useEffect(() => {
    if (daybookLedgerOnly) {
      if (internalSubTab !== 'daybook') setInternalSubTab('daybook');
      return;
    }
    if (activeSubTab && activeSubTab !== internalSubTab) {
      setInternalSubTab(activeSubTab);
    }
  }, [activeSubTab, daybookLedgerOnly]);
  const subTab = daybookLedgerOnly ? 'daybook' : activeSubTab || internalSubTab;
  const setSubTab = (nextTab) => {
    if (daybookLedgerOnly) return;
    setInternalSubTab(nextTab);
    if (typeof onSubTabChange === 'function') {
      onSubTabChange(nextTab);
    }
  };
  const [brandFilter, setBrandFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [dbTypeFilter, setDbTypeFilter] = useState('all');
  const [dbProductFilter, setDbProductFilter] = useState('All');
  const [dbPackingNoFilter, setDbPackingNoFilter] = useState('');
  const [dbProductionNoFilter, setDbProductionNoFilter] = useState('');
  const [dbPartyFilter, setDbPartyFilter] = useState('All');
  const [dbDateFrom, setDbDateFrom] = useState('');
  const [dbDateTo, setDbDateTo] = useState('');
  const [fgDaybookLedgerOpen, setFgDaybookLedgerOpen] = useState(true);
  const [fgDaybookFiltersOpen, setFgDaybookFiltersOpen] = useState(false);
  const [fgDaybookShowLimit, setFgDaybookShowLimit] = useState(50);
  const [ledgerSkuFilter, setLedgerSkuFilter] = useState('All');
  const [ledgerBrandFilter, setLedgerBrandFilter] = useState('All');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState('all');
  const [ledgerDateFrom, setLedgerDateFrom] = useState('');
  const [ledgerDateTo, setLedgerDateTo] = useState('');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [brandViewSearch, setBrandViewSearch] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');
  const [thresholdModalItem, setThresholdModalItem] = useState(null);

  const thresholdPerms = useMemo(() => getUserThresholdPermissions(currentUser), [currentUser]);
  const canEditFgLimits = thresholdPerms.canEditCategory('fg');

  // Master Brands & Products Catalog Modal States
  const [catalogMasterModal, setCatalogMasterModal] = useState({
    open: false,
    tab: 'products', // 'products' | 'brands'
    search: '',
    brandFilter: 'All',
    categoryFilter: 'All'
  });

  // Product Add / Edit Sub-Modal (Features explicit Carton Box packing multiplier configuration)
  const [productFormModal, setProductFormModal] = useState({
    open: false,
    isEdit: false,
    id: null,
    name: '',
    brand: 'NYGRA',
    category: 'Toilet Cleaner',
    uom: 'combo psc',
    carton_packing: 12, // Pieces / combo in 1 carton box!
    opening_stock: 0,
    unit_price: 175,
    reorder_level: 30,
    saving: false,
    error: ''
  });

  // Brand Add / Edit Sub-Modal
  const [brandFormModal, setBrandFormModal] = useState({
    open: false,
    isEdit: false,
    id: null,
    code: '',
    name: '',
    description: '',
    saving: false,
    error: ''
  });

  // Editable FG Channel & Van Options Catalog (from SQLite or fallback seed)
  const channelCatalog = useMemo(() => {
    const raw = fgChannelOptions.length > 0 ? fgChannelOptions : DEFAULT_FG_CHANNEL_CATALOG;
    return raw.map((c) => ({
      id: c.id,
      name: c.name,
      legacyKey: c.legacy_key || c.name,
      group: c.group_name || c.group || 'Van Sales Executives & Vans',
      defaultOp: c.default_op || c.defaultOp || 'out',
      badge: c.badge || 'Channel',
      refPrefix: c.ref_prefix || c.refPrefix || 'DISP-FG',
      salesExecutive: c.sales_executive || '',
      vehicleNo: c.vehicle_no || '',
      vanId: c.van_id || ''
    }));
  }, [fgChannelOptions]);

  const channelNamesList = useMemo(() => channelCatalog.map((c) => c.name), [channelCatalog]);

  // Option Manager Modal State (Edit Option Name, Sales Exec, Van Reg No, Group, Default Op, or Add New)
  const [optionManagerModal, setOptionManagerModal] = useState({
    open: false,
    editingId: null,
    name: '',
    group_name: 'Van Sales Executives & Vans',
    default_op: 'out',
    badge: 'Van Sales Exec',
    ref_prefix: 'VLOAD',
    sales_executive: '',
    vehicle_no: '',
    van_id: ''
  });

  // Modals (Finished Goods Only — Supports Single SKU & Multi-SKU Voucher Mode)
  const [entryModal, setEntryModal] = useState({
    open: false,
    mode: 'single', // 'single' | 'multi'
    d: new Date().toISOString().slice(0, 10),
    i: 'Nygra Dishwash Gel 500mlx2 Combo',
    tp: 'out', // 'in' | 'out' | 'dmg'
    q: '',
    boxes: '',
    p: 'DAISION 9757',
    customParty: '',
    r: 'DISP-DAI-2026',
    production_batch_no: '',
    packing_no: '',
    remarks: '',
    multiLines: [
      { i: 'Nygra Dishwash Gel 500mlx2 Combo', boxes: '5', q: '60' },
      { i: 'Nygra Phenyle 1Ltr*2 Combo', boxes: '10', q: '60' }
    ],
    error: ''
  });
  const [modalBrandFilter, setModalBrandFilter] = useState('All');
  const [modalSkuSearch, setModalSkuSearch] = useState('');
  const [modalChannelGroup, setModalChannelGroup] = useState('All');
  const [showOperationSwitcher, setShowOperationSwitcher] = useState(false);

  const [dmgModal, setDmgModal] = useState({
    open: false,
    mode: 'single', // 'single' | 'multi'
    d: new Date().toISOString().slice(0, 10),
    r: `DMG-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    i: 'Nygra Bathroom Cleaner 500mlx2 Combo',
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
    multiLines: [
      { i: 'Nygra Bathroom Cleaner 500mlx2 Combo', q: '12', boxes: '1' }
    ],
    error: ''
  });
  const [dmgTableSearch, setDmgTableSearch] = useState('');
  const [dmgCauseFilter, setDmgCauseFilter] = useState('All');

  const [ledgerModal, setLedgerModal] = useState({
    open: false,
    itemName: ''
  });

  const notify = (msg) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(''), 5000);
  };

  // Strict 4-Role RBAC Gate: Main Godown Manager, Main Godown In-Charge, CEO, MD
  const isAuthorizedForCentralRegisters = AUTHORIZED_CENTRAL_GODOWN_ROLES.includes(
    currentUser?.role_title
  );

  // Compute live Finished Goods Main Godown Inventory + Daybook + Damages + Channel Analytics
  const fgGodownData = useMemo(() => {
    const itemMap = new Map();
    const masterMetaMap = new Map();
    FG_MASTER_ITEMS.forEach((m) => masterMetaMap.set((m.product || '').toLowerCase(), m));

    const usingDbCatalog = Array.isArray(fgCatalog) && fgCatalog.length > 0;

    if (usingDbCatalog) {
      fgCatalog.forEach((c) => {
        const pcsPerBox = resolvePcsPerBox(c);
        itemMap.set(c.name, {
          id: c.id,
          n: c.name,
          name: c.name,
          c: c.brand || 'NYGRA',
          brand: c.brand || 'NYGRA',
          category: c.category || 'General',
          u: c.uom || 'pcs',
          uom: c.uom || 'pcs',
          b: pcsPerBox,
          packSize: pcsPerBox,
          pcs_per_box: pcsPerBox,
          carton_packing: pcsPerBox || 0,
          o: Number(c.opening_stock || 0),
          in: 0,
          out: 0,
          dmg: 0,
          unitPrice: Number(c.unit_price || 165),
          masterReorder: Number(c.reorder_level || 30)
        });
      });
    } else {
      FG_ITEMS_FULL.forEach((it) => {
        const meta = masterMetaMap.get(it.n.toLowerCase());
        const defaultPrice =
          it.c === 'BULK' ? 95 :
            it.n.includes('5kg') || it.n.includes('5 Kg') ? 510 :
              it.n.includes('4kg') ? 390 :
                it.n.includes('3kg') ? 295 :
                  it.n.includes('Combo') || it.n.includes('combo') ? 175 : 120;

        const pcsPerBox = resolvePcsPerBox(it);
        itemMap.set(it.n, {
          ...it,
          name: it.n,
          brand: it.c,
          uom: it.u,
          b: pcsPerBox,
          packSize: pcsPerBox,
          pcs_per_box: pcsPerBox,
          carton_packing: pcsPerBox || 0,
          in: 0,
          out: 0,
          dmg: 0,
          unitPrice: defaultPrice,
          masterReorder: meta?.reorder || 30
        });
      });
    }

    const userTx = godownOps
      .filter((op) => op.k === 'tx' && op.m === 'fg')
      .map((op) => ({
        id: op.id,
        d: op.d || '',
        i: op.i,
        o: Number(op.o || 0),
        n: Number(op.n || 0),
        p: op.p || '',
        r: op.r || '',
        production_batch_no: op.production_batch_no || '',
        packing_no: op.packing_no || '',
        notes: op.notes || '',
        by: `${op.by_user || 'User'} (${op.by_role || 'Main FG Godown'})`,
        _u: true
      }));

    const allRawTx = [...FG_DAYBOOK, ...userTx];

    // Map any legacy workbook party key (e.g., DAISION 9757, JAMSHEER 8481) to its current edited option name
    const legacyToCurrentName = new Map();
    channelCatalog.forEach((c) => {
      legacyToCurrentName.set((c.legacyKey || c.name).toUpperCase(), c.name);
      legacyToCurrentName.set(c.name.toUpperCase(), c.name);
    });

    const allTx = allRawTx.map((t) => {
      const rawP = (t.p || '').trim();
      const mappedP = legacyToCurrentName.get(rawP.toUpperCase()) || rawP;
      return { ...t, p: mappedP };
    });

    allTx.forEach((t) => {
      if (!itemMap.has(t.i)) {
        itemMap.set(t.i, {
          n: t.i,
          name: t.i,
          c: 'NYGRA',
          brand: 'NYGRA',
          u: 'pcs',
          uom: 'pcs',
          o: 0,
          b: 12,
          packSize: 12,
          carton_packing: 12,
          in: 0,
          out: 0,
          dmg: 0,
          unitPrice: 165,
          masterReorder: 30
        });
      }
      const rec = itemMap.get(t.i);
      rec.in += Number(t.n || 0);
      rec.out += Number(t.o || 0);
    });

    const userDmg = godownOps
      .filter((op) => op.k === 'dmg')
      .map((op, idx) => ({
        id: op.id,
        d: op.d,
        i: op.i,
        q: Number(op.q || 0),
        p: op.p || 'Main Wayanad Central Godown',
        c: op.c || 'In-Storage Stacking Collapse / Carton Crush',
        t: op.t || '100% Complete Scrap & Write-off',
        s: op.s || 'Deducted from Net Stock',
        r: op.r || (op.id ? `DMG-${op.id.slice(-6)}` : `DMG-AUDIT-${1000 + idx}`),
        pr: Number(op.pr || 0),
        by_role: op.by_role || 'Main Godown In-Charge',
        by_user: op.by_user || 'Anandakrishnan P.',
        ts: op.ts,
        _u: true
      }));

    const damagesList = [
      ...(FG_DAMAGES || []).map((dm, idx) => {
        const fallbackSku = dm.i && !dm.i.toLowerCase().includes('godown') ? dm.i : 'Nygra Floor cleaner combo 500Mlx2';
        const qtyVal = Number(dm.q || dm.p || 0);
        return {
          id: `STATIC-DMG-${idx}`,
          d: dm.d || '2026-07-11',
          i: fallbackSku,
          q: qtyVal,
          p: typeof dm.p === 'string' && dm.p ? dm.p : dm.i?.toLowerCase().includes('godown') ? dm.i.toUpperCase() : 'MALAPPURAM GODOWN',
          c: dm.c || 'Transit leakage / carton crush',
          t: dm.t || '100% Complete Scrap & Write-off',
          s: dm.s || 'Audited & Deducted',
          r: `DMG-LEGACY-${1001 + idx}`,
          pr: Math.round(qtyVal * 165),
          by_role: 'Regional Logistics Audit',
          by_user: 'Manoj K. P.',
          _u: false
        };
      }),
      ...userDmg
    ];
    damagesList.forEach((dm) => {
      const rec = itemMap.get(dm.i);
      if (rec) rec.dmg += Number(dm.q || 0);
    });

    const totDamagedUnits = damagesList.reduce((s, dm) => s + Number(dm.q || 0), 0);
    const totDamagedLoss = damagesList.reduce((s, dm) => {
      const rec = itemMap.get(dm.i);
      const rate = Number(dm.pr) > 0 ? Number(dm.pr) : Math.round(Number(dm.q || 0) * Number(rec?.unitPrice || 165));
      return s + rate;
    }, 0);
    const totDamagedBoxes = damagesList.reduce((s, dm) => {
      const rec = itemMap.get(dm.i);
      const pk = rec ? resolvePcsPerBox(rec) : null;
      return s + (pk && pk > 0 ? Number(dm.q || 0) / pk : 0);
    }, 0);

    const thresholdMap = buildThresholdMap(stockThresholds);

    const items = [...itemMap.values()].map((x) => {
      const stock = +(Number(x.o || 0) + x.in - x.out - x.dmg).toFixed(2);
      const pcsPerBox = resolvePcsPerBox(x);
      const openingBoxStats = pcsToBoxStats(x.o || 0, pcsPerBox);
      const inBoxStats = pcsToBoxStats(x.in || 0, pcsPerBox);
      const outBoxStats = pcsToBoxStats(x.out || 0, pcsPerBox);
      const dmgBoxStats = pcsToBoxStats(x.dmg || 0, pcsPerBox);
      const closingBoxStats = pcsToBoxStats(Math.max(0, stock), pcsPerBox);
      const boxes = closingBoxStats.applicable ? closingBoxStats.decimal : 0;
      const defaultLvl = x.out > 1000 ? 100 : x.out > 100 ? 30 : 10;
      const th = getItemThreshold(thresholdMap, 'fg', x.n, 0, defaultLvl);
      const criticalLimit = th.criticalLimit;
      const lvl = th.reorderLimit;
      const status = classifyStockStatus(stock, criticalLimit, lvl);
      const sug = Math.max(0, Math.ceil(2 * lvl - stock));
      const stockValue = Math.round(Math.max(0, stock) * Number(x.unitPrice || 165));

      return {
        ...x,
        stock,
        boxes,
        pcs_per_box: pcsPerBox,
        packSize: pcsPerBox,
        carton_packing: pcsPerBox || 0,
        openingBoxes: openingBoxStats.decimal,
        inBoxes: inBoxStats.decimal,
        outBoxes: outBoxStats.decimal,
        dmgBoxes: dmgBoxStats.decimal,
        closingBoxes: closingBoxStats.decimal,
        openingBoxStats,
        inBoxStats,
        outBoxStats,
        dmgBoxStats,
        closingBoxStats,
        criticalLimit,
        lvl,
        isCustomThreshold: th.isCustom,
        thresholdUpdatedBy: th.updatedBy,
        sug,
        status,
        stockValue
      };
    });

    // Dynamic Brands list from fgBrands table + any brands appearing on items
    const allKnownBrands = Array.from(new Set([
      ...(fgBrands || []).map((b) => b.code),
      ...items.map((i) => i.c).filter(Boolean)
    ]));

    const byBrand = {};
    allKnownBrands.forEach((bCode) => {
      const bItems = items.filter((i) => i.c === bCode);
      const brandMeta = (fgBrands || []).find((b) => b.code === bCode);
      byBrand[bCode] = {
        brand: bCode,
        code: bCode,
        id: brandMeta?.id,
        name: brandMeta?.name || bCode,
        description: brandMeta?.description || '',
        skuCount: bItems.length,
        totOpening: bItems.reduce((s, i) => s + Number(i.o || 0), 0),
        totIn: bItems.reduce((s, i) => s + i.in, 0),
        totOut: bItems.reduce((s, i) => s + i.out, 0),
        totDmg: bItems.reduce((s, i) => s + i.dmg, 0),
        totClosing: bItems.reduce((s, i) => s + Math.max(0, i.stock), 0),
        totBoxes: bItems.reduce((s, i) => s + i.boxes, 0),
        totValue: bItems.reduce((s, i) => s + Number(i.stockValue || 0), 0),
        crit: bItems.filter((i) => i.status === 'Critical').length,
        low: bItems.filter((i) => i.status === 'Low Stock').length,
        ok: bItems.filter((i) => i.status === 'Healthy').length
      };
    });

    // Compute live Channel / Party Dispatch Totals from allTx
    const partyMap = new Map();
    allTx.forEach((t) => {
      const pName = (t.p || 'UNSPECIFIED').trim() || 'INTERNAL / BRANCH';
      if (!partyMap.has(pName)) {
        partyMap.set(pName, { party: pName, totalOut: 0, totalIn: 0, txCount: 0 });
      }
      const pRec = partyMap.get(pName);
      pRec.totalOut += Number(t.o || 0);
      pRec.totalIn += Number(t.n || 0);
      pRec.txCount += 1;
    });

    // Distinguish Production Inward vs Inbound Return (+In)
    let totProdIn = 0;
    let totReturnIn = 0;
    allTx.forEach((t) => {
      const inQty = Number(t.n || 0);
      if (inQty > 0) {
        const pUpper = String(t.p || '').toUpperCase();
        const rUpper = String(t.r || '').toUpperCase();
        const isProd =
          pUpper.includes('MAIN GODOWN') ||
          pUpper.includes('PRODUCTION') ||
          pUpper.includes('FACTORY') ||
          pUpper.includes('PLANT') ||
          rUpper.includes('PRODUCTION') ||
          rUpper.includes('BATCH') ||
          rUpper.includes('MFG');
        if (isProd) {
          totProdIn += inQty;
        } else {
          totReturnIn += inQty;
        }
      }
    });

    const outboundChannels = [...partyMap.values()]
      .filter((p) => p.totalOut > 0)
      .sort((a, b) => b.totalOut - a.totalOut);

    return {
      items,
      tx: allTx,
      damages: damagesList,
      byBrand,
      outboundChannels,
      totOpening: items.reduce((s, i) => s + Number(i.o || 0), 0),
      totIn: items.reduce((s, i) => s + i.in, 0),
      totProdIn,
      totReturnIn,
      totOut: items.reduce((s, i) => s + i.out, 0),
      totDmg: items.reduce((s, i) => s + i.dmg, 0),
      totDamagedUnits,
      totDamagedLoss,
      totDamagedBoxes: +totDamagedBoxes.toFixed(1),
      totClosing: items.reduce((s, i) => s + Math.max(0, i.stock), 0),
      totBoxes: items.reduce((s, i) => s + i.boxes, 0),
      totValue: items.reduce((s, i) => s + i.stockValue, 0),
      critCount: items.filter((i) => i.status === 'Critical').length,
      lowCount: items.filter((i) => i.status === 'Low Stock').length,
      okCount: items.filter((i) => i.status === 'Healthy').length
    };
  }, [godownOps, channelCatalog, fgCatalog, fgBrands, stockThresholds]);

  const filteredItems = useMemo(() => {
    return fgGodownData.items.filter((it) => {
      const q = searchQuery.trim().toLowerCase();
      if (q && !it.n.toLowerCase().includes(q) && !it.c.toLowerCase().includes(q)) return false;
      if (brandFilter !== 'All' && it.c !== brandFilter) return false;
      if (statusFilter !== 'All') {
        const normalizedFilter = statusFilter === 'OK' ? 'Healthy' : statusFilter;
        if (it.status !== normalizedFilter) return false;
      }
      return true;
    });
  }, [fgGodownData.items, searchQuery, brandFilter, statusFilter]);

  const filteredDaybook = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const packQ = dbPackingNoFilter.trim().toLowerCase();
    const prodQ = dbProductionNoFilter.trim().toLowerCase();
    return fgGodownData.tx
      .filter((t) => {
        if (q && !`${t.i} ${t.d || ''} ${t.p || ''} ${t.r || ''} ${t.production_batch_no || ''} ${t.packing_no || ''} ${t.notes || ''}`.toLowerCase().includes(q)) return false;
        if (dbProductFilter !== 'All' && t.i !== dbProductFilter) return false;
        if (packQ && !`${t.packing_no || ''} ${t.r || ''}`.toLowerCase().includes(packQ)) return false;
        if (prodQ && !`${t.production_batch_no || ''} ${t.r || ''}`.toLowerCase().includes(prodQ)) return false;
        if (dbTypeFilter === 'in' && !(t.n > 0)) return false;
        if (dbTypeFilter === 'prod_in') {
          if (!(t.n > 0)) return false;
          const pUpper = String(t.p || '').toUpperCase();
          const rUpper = String(t.r || '').toUpperCase();
          const isProd =
            pUpper.includes('MAIN GODOWN') ||
            pUpper.includes('PRODUCTION') ||
            pUpper.includes('FACTORY') ||
            pUpper.includes('PLANT') ||
            rUpper.includes('PRODUCTION') ||
            rUpper.includes('BATCH') ||
            rUpper.includes('MFG');
          if (!isProd) return false;
        }
        if (dbTypeFilter === 'return_in') {
          if (!(t.n > 0)) return false;
          const pUpper = String(t.p || '').toUpperCase();
          const rUpper = String(t.r || '').toUpperCase();
          const isProd =
            pUpper.includes('MAIN GODOWN') ||
            pUpper.includes('PRODUCTION') ||
            pUpper.includes('FACTORY') ||
            pUpper.includes('PLANT') ||
            rUpper.includes('PRODUCTION') ||
            rUpper.includes('BATCH') ||
            rUpper.includes('MFG');
          if (isProd) return false;
        }
        if (dbTypeFilter === 'out' && !(t.o > 0)) return false;
        if (dbPartyFilter !== 'All' && (t.p || '') !== dbPartyFilter) return false;
        if (dbDateFrom && (!t.d || t.d < dbDateFrom)) return false;
        if (dbDateTo && (!t.d || t.d > dbDateTo)) return false;
        return true;
      })
      .sort((a, b) => (b.d || '').localeCompare(a.d || ''));
  }, [fgGodownData.tx, searchQuery, dbProductFilter, dbPackingNoFilter, dbProductionNoFilter, dbTypeFilter, dbPartyFilter, dbDateFrom, dbDateTo]);

  const ledgerData = useMemo(() => {
    if (!ledgerModal.open || !ledgerModal.itemName) return null;
    const item = fgGodownData.items.find((x) => x.n === ledgerModal.itemName);
    if (!item) return null;
    const rows = fgGodownData.tx
      .filter((t) => t.i === ledgerModal.itemName)
      .slice()
      .sort((a, b) => (a.d || '').localeCompare(b.d || ''));
    let runningBal = Number(item.o || 0);
    const ledgerRows = rows.map((t) => {
      runningBal = +(runningBal + Number(t.n || 0) - Number(t.o || 0)).toFixed(2);
      return { ...t, bal: runningBal };
    });
    return { item, ledgerRows };
  }, [ledgerModal, fgGodownData]);

  // Dedicated Full-Page Finished Goods Ledger Report Data (Chronological Running Balance per SKU)
  const finishedGoodsLedgerReport = useMemo(() => {
    const itemByName = new Map(fgGodownData.items.map((it) => [it.n, it]));
    const runningBySku = new Map();
    fgGodownData.items.forEach((it) => {
      runningBySku.set(it.n, Number(it.o || 0));
    });

    const chronological = fgGodownData.tx
      .slice()
      .sort((a, b) => (a.d || '').localeCompare(b.d || ''));

    const allLedgerEntries = chronological.map((t, idx) => {
      const skuItem = itemByName.get(t.i);
      const prevBal = runningBySku.has(t.i) ? runningBySku.get(t.i) : 0;
      const inQty = Number(t.n || 0);
      const outQty = Number(t.o || 0);
      const nextBal = +(prevBal + inQty - outQty).toFixed(2);
      runningBySku.set(t.i, nextBal);

      const pUpper = String(t.p || '').toUpperCase();
      const rUpper = String(t.r || '').toUpperCase();
      const isProd =
        inQty > 0 &&
        (pUpper.includes('MAIN GODOWN') ||
          pUpper.includes('PRODUCTION') ||
          pUpper.includes('FACTORY') ||
          pUpper.includes('PLANT') ||
          rUpper.includes('PRODUCTION') ||
          rUpper.includes('BATCH') ||
          rUpper.includes('MFG'));
      const movementKind = inQty > 0 ? (isProd ? 'prod_in' : 'return_in') : 'out';
      const packSize = Number(skuItem?.packSize || 12);

      return {
        ...t,
        _key: t.id || `${t.d || 'undated'}-${t.i}-${idx}`,
        brand: skuItem?.c || 'NYGRA',
        uom: skuItem?.u || 'Units',
        packSize,
        openingForSku: Number(skuItem?.o || 0),
        movementKind,
        inQty,
        outQty,
        runningBal: nextBal,
        runningBoxes: +(nextBal / Math.max(1, packSize)).toFixed(1)
      };
    });

    const q = ledgerSearch.trim().toLowerCase();
    const filtered = allLedgerEntries.filter((row) => {
      if (ledgerSkuFilter !== 'All' && row.i !== ledgerSkuFilter) return false;
      if (ledgerBrandFilter !== 'All' && row.brand !== ledgerBrandFilter) return false;
      if (ledgerTypeFilter !== 'all' && row.movementKind !== ledgerTypeFilter) return false;
      if (ledgerDateFrom && (!row.d || row.d < ledgerDateFrom)) return false;
      if (ledgerDateTo && (!row.d || row.d > ledgerDateTo)) return false;
      if (q && !`${row.i} ${row.brand} ${row.p || ''} ${row.r || ''} ${row.production_batch_no || ''} ${row.packing_no || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const orderedRows = filtered.slice().reverse();
    const selectedItem = ledgerSkuFilter !== 'All' ? itemByName.get(ledgerSkuFilter) || null : null;

    const scopedItems = fgGodownData.items.filter((it) => {
      if (ledgerSkuFilter !== 'All' && it.n !== ledgerSkuFilter) return false;
      if (ledgerBrandFilter !== 'All' && it.c !== ledgerBrandFilter) return false;
      return true;
    });

    return {
      rows: orderedRows,
      totalCount: filtered.length,
      selectedItem,
      totOpening: scopedItems.reduce((s, it) => s + Number(it.o || 0), 0),
      totIn: filtered.reduce((s, r) => s + r.inQty, 0),
      totOut: filtered.reduce((s, r) => s + r.outQty, 0),
      totClosing: scopedItems.reduce((s, it) => s + Math.max(0, Number(it.stock || 0)), 0),
      totBoxes: scopedItems.reduce((s, it) => s + Number(it.boxes || 0), 0)
    };
  }, [fgGodownData, ledgerSkuFilter, ledgerBrandFilter, ledgerTypeFilter, ledgerDateFrom, ledgerDateTo, ledgerSearch]);

  const handleExportFinishedGoodsLedgerCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const headers = ['Date', 'Finished Good SKU', 'Brand', 'Movement Type', 'Channel / Party', 'Production Batch No', 'Packing No', 'Batch / Ref', '+ Inward', '- Outward', 'Running Balance', 'UOM', 'Running Boxes'];
    const rows = finishedGoodsLedgerReport.rows.map((r) => [
      r.d || 'undated',
      r.i || '',
      r.brand || '',
      r.movementKind === 'prod_in' ? 'Production Inward' : r.movementKind === 'return_in' ? 'Inbound Return' : 'Outward Dispatch',
      r.p || '',
      r.production_batch_no || '',
      r.packing_no || '',
      r.r || '',
      r.inQty,
      r.outQty,
      r.runningBal,
      r.uom || 'Units',
      r.runningBoxes
    ]);
    downloadCsvChunked(`NYGRA-Main-Godown-FG-Ledger-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  // Dedicated Brand Report View Memoized List
  const filteredBrandSummaryList = useMemo(() => {
    const q = brandViewSearch.trim().toLowerCase();
    return Object.values(fgGodownData.byBrand)
      .filter((b) => {
        if (!q) return true;
        return `${b.code} ${b.name || ''} ${b.description || ''}`.toLowerCase().includes(q);
      })
      .sort((a, b) => b.totClosing - a.totClosing);
  }, [fgGodownData.byBrand, brandViewSearch]);

  // Catalog Products & Brands Memoized Slices for Master Manager
  const catalogProductsList = useMemo(() => {
    if (Array.isArray(fgCatalog) && fgCatalog.length > 0) {
      return fgCatalog;
    }
    return fgGodownData.items.map((it) => ({
      id: it.id || it.n,
      name: it.n,
      brand: it.c,
      category: it.category || 'General',
      uom: it.u,
      carton_packing: it.packSize || it.b || 12,
      opening_stock: it.o || 0,
      unit_price: it.unitPrice || 165,
      reorder_level: it.masterReorder || 30
    }));
  }, [fgCatalog, fgGodownData.items]);

  const filteredCatalogProducts = useMemo(() => {
    return catalogProductsList.filter((p) => {
      const q = catalogMasterModal.search.trim().toLowerCase();
      if (q && !p.name.toLowerCase().includes(q) && !(p.brand || '').toLowerCase().includes(q)) return false;
      if (catalogMasterModal.brandFilter !== 'All' && (p.brand || '').toUpperCase() !== catalogMasterModal.brandFilter.toUpperCase()) return false;
      if (catalogMasterModal.categoryFilter !== 'All' && (p.category || '').toUpperCase() !== catalogMasterModal.categoryFilter.toUpperCase()) return false;
      return true;
    });
  }, [catalogProductsList, catalogMasterModal.search, catalogMasterModal.brandFilter, catalogMasterModal.categoryFilter]);

  const catalogBrandsList = useMemo(() => {
    if (Array.isArray(fgBrands) && fgBrands.length > 0) {
      return fgBrands.map((b) => {
        const stats = fgGodownData.byBrand[b.code] || {};
        return {
          id: b.id,
          code: b.code,
          name: b.name,
          description: b.description || '',
          skuCount: stats.skuCount || 0,
          closingStock: stats.totClosing || 0,
          boxes: stats.totBoxes || 0
        };
      });
    }
    return Object.values(fgGodownData.byBrand).map((b) => ({
      id: b.id || b.code,
      code: b.code,
      name: b.name,
      description: b.description || '',
      skuCount: b.skuCount || 0,
      closingStock: b.totClosing || 0,
      boxes: b.totBoxes || 0
    }));
  }, [fgBrands, fgGodownData.byBrand]);

  // Handlers
  const getSmartRef = (partyName, opType) => {
    const meta = channelCatalog.find((c) => c.name === partyName);
    const pfx = meta?.refPrefix || (opType === 'in' ? 'MFG-IN' : opType === 'dmg' ? 'DMG-FG' : 'DISP-FG');
    return `${pfx}-${Math.floor(1000 + Math.random() * 9000)}`;
  };

  const openOptionEditor = (opt = null) => {
    if (opt) {
      setOptionManagerModal({
        open: true,
        initialOption: opt,
        editingId: opt.id,
        name: opt.name,
        group_name: opt.group,
        default_op: opt.defaultOp,
        badge: opt.badge,
        ref_prefix: opt.refPrefix,
        sales_executive: opt.salesExecutive || '',
        vehicle_no: opt.vehicleNo || '',
        van_id: opt.vanId || ''
      });
    } else {
      setOptionManagerModal({
        open: true,
        initialOption: null,
        editingId: null,
        name: '',
        group_name: 'Van Sales Executives & Vans',
        default_op: 'out',
        badge: 'Van Sales Exec',
        ref_prefix: 'VLOAD',
        sales_executive: '',
        vehicle_no: '',
        van_id: ''
      });
    }
  };

  const handleSaveChannelOption = async (e) => {
    e.preventDefault();
    if (!optionManagerModal.name.trim()) return;
    try {
      if (optionManagerModal.editingId) {
        const res = await fetch(apiUrl(`/api/fg-channel-options/${optionManagerModal.editingId}`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(optionManagerModal)
        });
        const out = await res.json();
        if (!res.ok) throw new Error(out.error || 'Failed to update option');
        if (onRefresh) await onRefresh();
        notify(`✅ Updated Option "${out.name}" across Main Godown FG!`);
      } else {
        const res = await fetch(apiUrl('/api/fg-channel-options'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(optionManagerModal)
        });
        const out = await res.json();
        if (!res.ok) throw new Error(out.error || 'Failed to create option');
        if (onRefresh) await onRefresh();
        notify(`✅ Added New Channel / Van Option "${out.name}"!`);
      }
      setOptionManagerModal((prev) => ({ ...prev, open: false }));
    } catch (err) {
      alert(err.message);
    }
  };

  // Catalog Management Handlers (Brands & Products)
  const openAddProductModal = (prefillBrand = 'NYGRA') => {
    setProductFormModal({
      open: true,
      isEdit: false,
      id: null,
      name: '',
      brand: prefillBrand || 'NYGRA',
      category: 'Toilet Cleaner',
      uom: 'combo psc',
      carton_packing: 12,
      opening_stock: 0,
      unit_price: 175,
      reorder_level: 30,
      saving: false,
      error: ''
    });
  };

  const openEditProductModal = (item) => {
    const catItem = (fgCatalog || []).find((c) => c.id === item.id || c.name === item.n || c.name === item.name);
    const resolvedPpb = resolvePcsPerBox(catItem || item);
    setProductFormModal({
      open: true,
      isEdit: true,
      id: catItem?.id || item.id,
      name: catItem?.name || item.n || item.name || '',
      brand: catItem?.brand || item.c || item.brand || 'NYGRA',
      category: catItem?.category || item.category || 'General',
      uom: catItem?.uom || item.u || item.uom || 'pcs',
      carton_packing: resolvedPpb === null ? '' : resolvedPpb,
      opening_stock: Number(catItem?.opening_stock ?? item.o ?? 0),
      unit_price: Number(catItem?.unit_price ?? item.unitPrice ?? 175),
      reorder_level: Number(catItem?.reorder_level ?? item.masterReorder ?? 30),
      saving: false,
      error: ''
    });
  };

  const handleSaveProduct = async (e) => {
    if (e) e.preventDefault();
    if (!productFormModal.name.trim()) {
      setProductFormModal((p) => ({ ...p, error: 'Product SKU name is required' }));
      return;
    }
    const rawPack = productFormModal.carton_packing;
    const isNoBox = rawPack === '' || rawPack === null || rawPack === undefined || Number(rawPack) === 0;
    const pack = isNoBox ? null : Number(rawPack);
    if (!isNoBox && (!Number.isFinite(pack) || pack < 1)) {
      setProductFormModal((p) => ({ ...p, error: 'Pcs per Box must be at least 1, or leave blank / 0 for Bulk (N/A).' }));
      return;
    }

    setProductFormModal((p) => ({ ...p, saving: true, error: '' }));
    try {
      const url = productFormModal.isEdit
        ? `/api/fg-catalog/product/${productFormModal.id}`
        : '/api/fg-catalog/product';
      const method = productFormModal.isEdit ? 'PUT' : 'POST';
      const res = await fetch(apiUrl(url), {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: productFormModal.name.trim(),
          brand: (productFormModal.brand || 'NYGRA').trim().toUpperCase(),
          category: productFormModal.category || 'General',
          uom: productFormModal.uom || 'pcs',
          pcs_per_box: pack,
          carton_packing: pack || 0,
          opening_stock: Number(productFormModal.opening_stock) || 0,
          unit_price: Number(productFormModal.unit_price) || 0,
          reorder_level: Number(productFormModal.reorder_level) || 30
        })
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to save product');

      const savedPpb = result.item?.pcs_per_box ?? pack;
      notify(
        `✅ Product "${result.item?.name || productFormModal.name}" saved with ${savedPpb ? `${savedPpb} Pcs/Box` : 'N/A (Bulk / No Box)'}!`
      );
      setProductFormModal((p) => ({ ...p, open: false, saving: false }));
      if (onRefresh) await onRefresh();
    } catch (err) {
      setProductFormModal((p) => ({ ...p, error: err.message, saving: false }));
    }
  };

  const handleDeleteProduct = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete SKU "${name}" from the Finished Goods Master Catalog?`)) return;
    try {
      const res = await fetch(apiUrl(`/api/fg-catalog/product/${id}`), { method: 'DELETE' });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to delete product');
      notify(`🗑️ SKU "${name}" removed from catalog.`);
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert(`Error deleting product: ${err.message}`);
    }
  };

  const openAddBrandModal = () => {
    setBrandFormModal({
      open: true,
      isEdit: false,
      id: null,
      code: '',
      name: '',
      description: '',
      saving: false,
      error: ''
    });
  };

  const openEditBrandModal = (brand) => {
    setBrandFormModal({
      open: true,
      isEdit: true,
      id: brand.id,
      code: brand.code || brand.brand,
      name: brand.name || brand.code || brand.brand,
      description: brand.description || '',
      saving: false,
      error: ''
    });
  };

  const handleSaveBrand = async (e) => {
    if (e) e.preventDefault();
    const code = (brandFormModal.code || '').trim().toUpperCase();
    if (!code) {
      setBrandFormModal((b) => ({ ...b, error: 'Brand code/name is required' }));
      return;
    }
    setBrandFormModal((b) => ({ ...b, saving: true, error: '' }));
    try {
      const url = brandFormModal.isEdit ? `/api/fg-brands/${brandFormModal.id}` : '/api/fg-brands';
      const method = brandFormModal.isEdit ? 'PUT' : 'POST';
      const res = await fetch(apiUrl(url), {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          name: (brandFormModal.name || code).trim(),
          description: (brandFormModal.description || '').trim()
        })
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to save brand');

      notify(`✅ Brand "${result.brand?.code || code}" saved successfully!`);
      setBrandFormModal((b) => ({ ...b, open: false, saving: false }));
      if (onRefresh) await onRefresh();
    } catch (err) {
      setBrandFormModal((b) => ({ ...b, error: err.message, saving: false }));
    }
  };

  const handleDeleteBrand = async (id, code) => {
    if (!window.confirm(`Are you sure you want to delete brand "${code}"?`)) return;
    try {
      const res = await fetch(apiUrl(`/api/fg-brands/${id}`), { method: 'DELETE' });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to delete brand');
      notify(`🗑️ Brand "${code}" deleted.`);
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert(`Cannot delete brand: ${err.message}`);
    }
  };

  const openEntryFor = (itemName, tp = 'out', defaultParty = '', entrySubtype = '') => {
    const firstOutName = channelCatalog.find((c) => c.defaultOp === 'out')?.name || 'DAISION 9757';
    const firstInName =
      entrySubtype === 'inbound_return'
        ? 'CALICUT GODOWN'
        : channelCatalog.find((c) => c.defaultOp === 'in')?.name || 'MAIN GODOWN';
    const chosenParty = defaultParty || (tp === 'in' ? firstInName : firstOutName);
    const matchedCatalog = channelCatalog.find(
      (c) => c.name.toUpperCase() === chosenParty.toUpperCase() || (c.legacyKey || '').toUpperCase() === chosenParty.toUpperCase()
    );
    const resolvedName = matchedCatalog ? matchedCatalog.name : chosenParty;
    const effectiveTp =
      entrySubtype === 'inbound_return' || entrySubtype === 'production_inward'
        ? 'in'
        : entrySubtype === 'outward'
          ? 'out'
          : defaultParty && matchedCatalog
            ? matchedCatalog.defaultOp
            : tp;

    const smartRef =
      entrySubtype === 'inbound_return'
        ? `[INBOUND RETURN] Unsold Stock / Branch Return`
        : entrySubtype === 'production_inward'
          ? `[PRODUCTION INWARD] Factory Floor Shift Receipt`
          : getSmartRef(resolvedName, effectiveTp);

    setModalBrandFilter('All');
    setModalSkuSearch('');
    setModalChannelGroup('All');
    setShowOperationSwitcher(false);

    setEntryModal({
      open: true,
      mode: 'single',
      entrySubtype: entrySubtype || (effectiveTp === 'in' ? (resolvedName === 'MAIN GODOWN' || resolvedName === 'PRODUCTION' ? 'production_inward' : 'inbound_return') : 'outward'),
      d: new Date().toISOString().slice(0, 10),
      i: itemName || fgGodownData.items[0]?.n || 'Nygra Dishwash Gel 500mlx2 Combo',
      tp: effectiveTp,
      q: '',
      boxes: '',
      p: channelNamesList.includes(resolvedName) ? resolvedName : '__CUSTOM__',
      customParty: channelNamesList.includes(resolvedName) ? '' : resolvedName,
      r: smartRef,
      production_batch_no: '',
      packing_no: '',
      remarks: '',
      multiLines: [
        { i: itemName || 'Nygra Dishwash Gel 500mlx2 Combo', boxes: '5', q: '60' },
        { i: 'Nygra Phenyle 1Ltr*2 Combo', boxes: '10', q: '60' }
      ],
      error: ''
    });
  };

  const logFgAuditEvent = (payload) => {
    if (!currentUser || isSuperAdminUser(currentUser)) return;
    fetch(apiUrl('/api/logs/event'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: currentUser.id,
        user_name: currentUser.full_name,
        role_title: currentUser.role_title,
        unit_name: currentUser.unit_name || 'Finished Items Main Godown',
        module_name: 'Main Godown FG',
        ...payload
      })
    }).catch(() => { });
  };

  const handlePartySelectChange = (newParty) => {
    setEntryModal((prev) => {
      const nextRef =
        prev.tp === 'in' && prev.entrySubtype === 'inbound_return'
          ? `[INBOUND RETURN] ${newParty}`
          : prev.tp === 'in' && prev.entrySubtype === 'production_inward'
            ? `[PRODUCTION INWARD] ${newParty}`
            : getSmartRef(newParty, prev.tp);
      return {
        ...prev,
        p: newParty,
        r: nextRef,
        error: ''
      };
    });
  };

  const handleSelectMovementOperation = (nextTp, explicitSubtype = '') => {
    const resolvedSubtype =
      explicitSubtype ||
      (nextTp === 'in' ? 'production_inward' : nextTp === 'dmg' ? 'damage' : 'outward');

    let defaultChannel = 'DAISION 9757';
    if (nextTp === 'in') {
      if (resolvedSubtype === 'inbound_return') {
        defaultChannel =
          channelCatalog.find((c) => (c.group || '').toLowerCase().includes('branch'))?.name || 'CALICUT GODOWN';
      } else if (resolvedSubtype === 'adjustment_in') {
        defaultChannel =
          channelCatalog.find((c) => c.name === 'STOCK ADJUSTMENT')?.name || 'MAIN GODOWN';
      } else {
        defaultChannel =
          channelCatalog.find((c) => c.name === 'MAIN GODOWN' || c.name === 'PRODUCTION')?.name || 'MAIN GODOWN';
      }
    } else if (nextTp === 'dmg') {
      defaultChannel = channelCatalog.find((c) => c.name === 'DAMAGE')?.name || 'DAMAGE';
    } else {
      defaultChannel = channelCatalog.find((c) => c.defaultOp === 'out')?.name || 'DAISION 9757';
    }

    const nextRef =
      nextTp === 'in' && resolvedSubtype === 'inbound_return'
        ? `[INBOUND RETURN] ${defaultChannel}`
        : nextTp === 'in' && resolvedSubtype === 'production_inward'
          ? `[PRODUCTION INWARD] Factory Floor Shift Receipt`
          : getSmartRef(defaultChannel, nextTp);

    setEntryModal((prev) => ({
      ...prev,
      tp: nextTp,
      entrySubtype: resolvedSubtype,
      p: channelNamesList.includes(defaultChannel) ? defaultChannel : prev.p,
      r: nextRef,
      error: ''
    }));
    setShowOperationSwitcher(false);
  };

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    const resolvedParty =
      entryModal.p === '__CUSTOM__'
        ? (entryModal.customParty || '').trim().toUpperCase() || 'CUSTOM CHANNEL'
        : entryModal.p;

    if (entryModal.mode === 'multi') {
      const validLines = entryModal.multiLines.filter((l) => l.i && parseFloat(l.q) > 0);
      if (validLines.length === 0) {
        setEntryModal((p) => ({ ...p, error: 'Please enter quantity > 0 for at least one Finished Good SKU.' }));
        return;
      }
      if (entryModal.tp === 'out' || entryModal.tp === 'dmg') {
        const aggCheck = validateAggregateDeductions(
          validLines.map((line) => {
            const curItem = fgGodownData.items.find((x) => x.n === line.i);
            return {
              key: line.i,
              label: line.i,
              available: curItem ? curItem.stock : 0,
              requested: parseFloat(line.q)
            };
          })
        );
        if (!aggCheck.valid) {
          setEntryModal((p) => ({ ...p, error: NEGATIVE_STOCK_ERROR }));
          return;
        }
      }
      let totalMultiUnits = 0;
      try {
        for (const line of validLines) {
          const qty = parseFloat(line.q);
          totalMultiUnits += qty;
          if (entryModal.tp === 'dmg' || resolvedParty === 'DAMAGE') {
            if (onAddGodownOp) {
              await onAddGodownOp({
                k: 'dmg',
                m: 'fg',
                d: entryModal.d,
                i: line.i,
                q: qty,
                p: resolvedParty,
                c: entryModal.remarks || 'Damaged in Godown / Transit',
                t: 'Deducted from Net Stock',
                s: 'Deducted from Net Stock',
                by_role: currentUser?.role_title,
                by_user: currentUser?.full_name
              });
            }
          } else if (onAddGodownOp) {
            const cleanBatchNo = String(entryModal.production_batch_no || '').trim().toUpperCase();
            const cleanPackingNo = String(entryModal.packing_no || '').trim().toUpperCase();
            await onAddGodownOp({
              k: 'tx',
              m: 'fg',
              d: entryModal.d,
              i: line.i,
              o: entryModal.tp === 'out' ? qty : 0,
              n: entryModal.tp === 'in' ? qty : 0,
              p: resolvedParty,
              r: entryModal.remarks ? `${entryModal.r} (${entryModal.remarks})` : entryModal.r,
              production_batch_no: cleanBatchNo,
              packing_no: cleanPackingNo,
              by_role: currentUser?.role_title,
              by_user: currentUser?.full_name
            });
          }
        }
      } catch (err) {
        setEntryModal((p) => ({ ...p, error: err?.message || NEGATIVE_STOCK_ERROR }));
        return;
      }
      logFgAuditEvent({
        action_type: entryModal.tp === 'in' ? 'INWARD_GRN' : entryModal.tp === 'dmg' ? 'EDIT_UPDATE' : 'DESPATCH_POST',
        record_ref: entryModal.r || 'MULTI-FG',
        description: `Posted Multi-SKU FG Voucher (${validLines.length} SKUs, ${fmtNum(totalMultiUnits)} total units) under ${resolvedParty}`,
        old_value: `${validLines.length} SKUs staged`,
        new_value: `${entryModal.tp === 'in' ? '+' : '−'}${fmtNum(totalMultiUnits)} units posted`
      });
      setEntryModal((p) => ({ ...p, open: false, error: '' }));
      notify(`Posted Multi-SKU Voucher (${validLines.length} SKUs) under ${resolvedParty} (${entryModal.r})`);
      return;
    }

    const qty = parseFloat(entryModal.q);
    if (!entryModal.i || !(qty > 0)) {
      setEntryModal((p) => ({ ...p, error: 'Please enter a valid quantity > 0.' }));
      return;
    }
    const curItem = fgGodownData.items.find((x) => x.n === entryModal.i);
    if ((entryModal.tp === 'out' || entryModal.tp === 'dmg') && isNegativeStockDeduction(curItem?.stock ?? 0, qty)) {
      setEntryModal((p) => ({
        ...p,
        error: NEGATIVE_STOCK_ERROR
      }));
      return;
    }

    try {
      if (entryModal.tp === 'dmg' || resolvedParty === 'DAMAGE') {
        if (onAddGodownOp) {
          await onAddGodownOp({
            k: 'dmg',
            m: 'fg',
            d: entryModal.d,
            i: entryModal.i,
            q: qty,
            p: resolvedParty === 'DAMAGE' ? 'Main FG Godown' : resolvedParty,
            c: entryModal.remarks || `Damage Ref: ${entryModal.r}`,
            t: 'Deducted from Net Stock',
            s: 'Deducted from Net Stock',
            by_role: currentUser?.role_title,
            by_user: currentUser?.full_name
          });
        }
        logFgAuditEvent({
          action_type: 'EDIT_UPDATE',
          record_ref: entryModal.r || 'FG-DMG',
          description: `Logged FG Damage deduction (−${fmtNum(qty)} ${curItem?.u || 'units'}) for ${entryModal.i} under ${resolvedParty}`,
          old_value: `Stock: ${fmtNum(curItem?.stock || 0)}`,
          new_value: `Stock: ${fmtNum(Math.max(0, (curItem?.stock || 0) - qty))} (−${fmtNum(qty)} damaged)`
        });
        setEntryModal((p) => ({ ...p, open: false, error: '' }));
        notify(`Logged Finished Goods Damage (−${qty} units) for ${entryModal.i} & deducted from Net Stock.`);
        return;
      }

      if (onAddGodownOp) {
        const cleanBatchNo = String(entryModal.production_batch_no || '').trim().toUpperCase();
        const cleanPackingNo = String(entryModal.packing_no || '').trim().toUpperCase();
        await onAddGodownOp({
          k: 'tx',
          m: 'fg',
          d: entryModal.d,
          i: entryModal.i,
          o: entryModal.tp === 'out' ? qty : 0,
          n: entryModal.tp === 'in' ? qty : 0,
          p: resolvedParty,
          r: entryModal.remarks ? `${entryModal.r} (${entryModal.remarks})` : entryModal.r,
          production_batch_no: cleanBatchNo,
          packing_no: cleanPackingNo,
          by_role: currentUser?.role_title,
          by_user: currentUser?.full_name
        });
      }
    } catch (err) {
      setEntryModal((p) => ({ ...p, error: err?.message || NEGATIVE_STOCK_ERROR }));
      return;
    }
    logFgAuditEvent({
      action_type: entryModal.tp === 'in' ? 'INWARD_GRN' : 'STOCK_MOVEMENT',
      record_ref: entryModal.r || 'FG-MOV',
      description: `Posted FG ${entryModal.tp === 'in' ? 'Inward (+In)' : 'Dispatch (−Out)'}: ${entryModal.i} (${fmtNum(qty)} ${curItem?.u || 'units'}) — ${resolvedParty}`,
      old_value: `Stock: ${fmtNum(curItem?.stock || 0)}`,
      new_value: `Stock: ${fmtNum(entryModal.tp === 'in' ? (curItem?.stock || 0) + qty : Math.max(0, (curItem?.stock || 0) - qty))}`
    });
    setEntryModal((p) => ({ ...p, open: false, error: '' }));
    notify(
      `Posted Finished Goods ${entryModal.tp === 'in' ? `Inward (+In via ${resolvedParty})` : `Dispatch Out (−Out to ${resolvedParty})`
      } for ${entryModal.i} (${qty} units)`
    );
  };

  const handleOpenDamageModal = (initialSku) => {
    const defaultItem = initialSku || fgGodownData.items[0]?.n || 'Nygra Bathroom Cleaner 500mlx2 Combo';
    const itemObj = fgGodownData.items.find((x) => x.n === defaultItem) || fgGodownData.items[0];
    const packSz = Number(itemObj?.packSize || 12);
    const incidentRef = `DMG-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    setDmgModal({
      open: true,
      mode: 'single',
      d: new Date().toISOString().slice(0, 10),
      r: incidentRef,
      i: defaultItem,
      q: String(packSz),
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
      multiLines: [{ i: defaultItem, q: String(packSz), boxes: '1' }],
      error: ''
    });
  };

  const handleSaveDamage = async (e) => {
    if (e) e.preventDefault();
    const resolvedLoc = dmgModal.p === '__CUSTOM__' ? (dmgModal.customLoc || 'Custom Location').trim() : dmgModal.p;

    if (dmgModal.mode === 'single') {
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
      const packSz = Number(it?.packSize || 12);
      const boxesCount = packSz > 0 ? +(enteredUnits / packSz).toFixed(1) : 0;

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
            by_role: currentUser?.role_title || 'Main Godown In-Charge',
            by_user: currentUser?.full_name || 'Anandakrishnan P.'
          });
        }
      } catch (err) {
        setDmgModal((p) => ({ ...p, error: err?.message || NEGATIVE_STOCK_ERROR }));
        return;
      }

      logFgAuditEvent({
        action_type: 'STOCK_DAMAGE',
        record_ref: dmgModal.r || 'DMG-INC',
        description: `Logged FG Damage Incident ${dmgModal.r}: −${fmtNum(enteredUnits)} units (${boxesCount} Boxes) of ${dmgModal.i} at ${resolvedLoc}. Cause: ${dmgModal.c}. Disposition: ${dmgModal.t}. Financial Scrap Loss: ₹${fmtNum(lossValuation)}.`,
        old_value: `Stock: ${fmtNum(it?.stock || 0)}`,
        new_value: `Stock: ${fmtNum(Math.max(0, (it?.stock || 0) - enteredUnits))}`
      });

      setDmgModal((p) => ({ ...p, open: false, error: '' }));
      notify(`✅ Logged Damage Incident ${dmgModal.r}: −${fmtNum(enteredUnits)} units (${boxesCount} Boxes · ₹${fmtNum(lossValuation)}) deducted from Net Closing Stock.`);
    } else {
      // Multi-SKU Incident Mode
      const validLines = dmgModal.multiLines.filter((l) => l.i && parseFloat(l.q || 0) > 0);
      if (validLines.length === 0) {
        setDmgModal((p) => ({ ...p, error: 'Please add at least one damaged SKU with quantity > 0.' }));
        return;
      }
      // Overdraw validation across all rows (aggregates duplicate SKUs)
      const dmgAggCheck = validateAggregateDeductions(
        validLines.map((line) => {
          const it = fgGodownData.items.find((x) => x.n === line.i);
          return {
            key: line.i,
            label: line.i,
            available: it ? it.stock : 0,
            requested: parseFloat(line.q || 0)
          };
        })
      );
      if (!dmgAggCheck.valid) {
        setDmgModal((p) => ({ ...p, error: NEGATIVE_STOCK_ERROR }));
        return;
      }

      let totalUnits = 0;
      let totalLoss = 0;
      let totalBoxes = 0;

      try {
        for (const line of validLines) {
          const it = fgGodownData.items.find((x) => x.n === line.i);
          const q = parseFloat(line.q || 0);
          const unitRate = Number(it?.unitPrice || 165);
          const rowLoss = Math.round(q * unitRate);
          const packSz = Number(it?.packSize || 12);
          const rowBoxes = packSz > 0 ? +(q / packSz).toFixed(1) : 0;

          totalUnits += q;
          totalLoss += rowLoss;
          totalBoxes += rowBoxes;

          if (onAddGodownOp) {
            await onAddGodownOp({
              k: 'dmg',
              m: 'fg',
              d: dmgModal.d,
              i: line.i,
              q: q,
              p: resolvedLoc,
              r: dmgModal.vehicleRef ? `${dmgModal.r} (${dmgModal.vehicleRef})` : dmgModal.r,
              pr: rowLoss,
              c: dmgModal.c,
              t: dmgModal.t,
              s: 'Deducted from Net Stock',
              by_role: currentUser?.role_title || 'Main Godown In-Charge',
              by_user: currentUser?.full_name || 'Anandakrishnan P.'
            });
          }

          logFgAuditEvent({
            action_type: 'STOCK_DAMAGE',
            record_ref: dmgModal.r || 'DMG-INC',
            description: `Multi-SKU Damage: −${fmtNum(q)} units of ${line.i} (${dmgModal.c} · ${dmgModal.t}). Loss: ₹${fmtNum(rowLoss)}.`,
            old_value: `Stock: ${fmtNum(it?.stock || 0)}`,
            new_value: `Stock: ${fmtNum(Math.max(0, (it?.stock || 0) - q))}`
          });
        }
      } catch (err) {
        setDmgModal((p) => ({ ...p, error: err?.message || NEGATIVE_STOCK_ERROR }));
        return;
      }

      setDmgModal((p) => ({ ...p, open: false, error: '' }));
      notify(`✅ Logged Multi-SKU Damage Incident ${dmgModal.r}: −${fmtNum(totalUnits)} units (${validLines.length} SKUs · ₹${fmtNum(totalLoss)}) deducted from Net Closing Stock.`);
    }
  };

  const handleExportStockCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const rows = [
      [
        'Finished Good Product',
        'Brand',
        'UOM',
        'Pcs per Box',
        'Opening (Pcs)',
        'Opening (Box)',
        'Received (Pcs)',
        'Received (Box)',
        'Issued (Pcs)',
        'Issued (Box)',
        'Damaged (Pcs)',
        'Damaged (Box)',
        'Closing (Pcs)',
        'Closing (Box)',
        'Closing Breakdown',
        'Reorder Level',
        'Suggested Production Qty',
        'Status'
      ]
    ];
    filteredItems.forEach((it) => {
      rows.push([
        it.n,
        it.c,
        it.u,
        it.pcs_per_box ?? 'N/A',
        it.o || 0,
        it.openingBoxStats?.applicable ? it.openingBoxStats.decimal : 'N/A',
        it.in || 0,
        it.inBoxStats?.applicable ? it.inBoxStats.decimal : 'N/A',
        it.out || 0,
        it.outBoxStats?.applicable ? it.outBoxStats.decimal : 'N/A',
        it.dmg || 0,
        it.dmgBoxStats?.applicable ? it.dmgBoxStats.decimal : 'N/A',
        it.stock,
        it.closingBoxStats?.applicable ? it.closingBoxStats.decimal : 'N/A',
        it.closingBoxStats?.breakdownLabel || (it.closingBoxStats?.applicable ? `${it.closingBoxStats.decimalLabel} Bx` : 'N/A'),
        it.lvl,
        it.sug,
        it.status
      ]);
    });
    downloadCsv('NYGRA_Main_Godown_Finished_Goods_Pcs_Box.csv', rows);
  };

  return (
    <div className="w-full space-y-5 pb-10">
      {bannerMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-between">
          <span>{bannerMsg}</span>
          <button onClick={() => setBannerMsg('')} className="font-black cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* REDESIGNED MAIN GODOWN FG — INVENTORY MANAGEMENT AND MONITORING SYSTEM
          Shown on the top-level 'Main Godown FG' view; hidden on all 'Main Godown FG Ledger' views */}
      {!isLedgerView && (
        <MainGodownFgMonitorDashboard
          fgGodownData={fgGodownData}
          currentUser={currentUser}
          dashboardLayout={dashboardLayout}
          canEditFgLimits={canEditFgLimits}
          thresholdPerms={thresholdPerms}
          onExportCsv={handleExportStockCsv}
          onProductionInward={() =>
            openEntryFor('Nygra Dishwash Gel 500mlx2 Combo', 'in', 'MAIN GODOWN', 'production_inward')
          }
          onQuickDispatchOut={() =>
            openEntryFor('Nygra Dishwash Gel 500mlx2 Combo', 'out', 'DAISION 9757', 'outward')
          }
          onInboundReturnIn={() =>
            openEntryFor('Nygra Dishwash Gel 500mlx2 Combo', 'in', 'CALICUT GODOWN', 'inbound_return')
          }
          onChannelVanOptions={() => openOptionEditor(channelCatalog[0])}
          onLogFgDamage={() => handleOpenDamageModal()}
          onOpenLedgerModal={(itemName) => setLedgerModal({ open: true, itemName })}
          onOpenThresholdModal={
            canEditFgLimits && onSaveStockThreshold
              ? (it) =>
                setThresholdModalItem({
                  category: 'fg',
                  itemName: it.n,
                  uom: it.u || 'Units',
                  currentStock: it.stock,
                  criticalLimit: it.criticalLimit,
                  reorderLimit: it.lvl,
                  currentStatus: it.status,
                  isCustom: it.isCustomThreshold
                })
              : null
          }
          onQuickRestockSku={(skuName) =>
            openEntryFor(skuName, 'in', 'MAIN GODOWN', 'production_inward')
          }
          onQuickDispatchSku={(skuName) =>
            openEntryFor(skuName, 'out', 'DAISION 9757', 'outward')
          }
          onNavigateSubTab={(nextTab) => setSubTab(nextTab)}
        />
      )}

      {/* In-page sub-navigation bar (Finished Goods Ledger, Brand, and the 6 major FG sections) is hidden
          because all 8 sections are accessible directly under 'Main Godown FG Ledger' in the side navigation bar. */}

      {/* =====================================================================
          SUB-MENU A: FINISHED GOODS LEDGER (STRICTLY CHRONOLOGICAL ENTRIES ONLY)
         ===================================================================== */}
      {subTab === 'ledger' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={ledgerBrandFilter}
                onChange={(e) => {
                  setLedgerBrandFilter(e.target.value);
                  setLedgerSkuFilter('All');
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                <option value="All">All Brands</option>
                {Object.values(fgGodownData.byBrand).map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code}
                  </option>
                ))}
              </select>
              <select
                value={ledgerSkuFilter}
                onChange={(e) => setLedgerSkuFilter(e.target.value)}
                className="max-w-[260px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                <option value="All">All Finished Goods SKUs</option>
                {fgGodownData.items
                  .filter((it) => ledgerBrandFilter === 'All' || it.c === ledgerBrandFilter)
                  .map((it) => (
                    <option key={it.n} value={it.n}>
                      {it.n}
                    </option>
                  ))}
              </select>
              <select
                value={ledgerTypeFilter}
                onChange={(e) => setLedgerTypeFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                <option value="all">All Movement Types</option>
                <option value="prod_in">Production Inward (+In)</option>
                <option value="return_in">Inbound Returns (+In)</option>
                <option value="out">Outward Dispatches (−Out)</option>
              </select>
              <input
                type="date"
                value={ledgerDateFrom}
                onChange={(e) => setLedgerDateFrom(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                title="From Date"
              />
              <input
                type="date"
                value={ledgerDateTo}
                onChange={(e) => setLedgerDateTo(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                title="To Date"
              />
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Search SKU, party, batch/packing no..."
                  className="w-56 rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs"
                />
              </div>
              {(ledgerBrandFilter !== 'All' || ledgerSkuFilter !== 'All' || ledgerTypeFilter !== 'all' || ledgerDateFrom || ledgerDateTo || ledgerSearch) && (
                <button
                  type="button"
                  onClick={() => {
                    setLedgerBrandFilter('All');
                    setLedgerSkuFilter('All');
                    setLedgerTypeFilter('all');
                    setLedgerDateFrom('');
                    setLedgerDateTo('');
                    setLedgerSearch('');
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openEntryFor(ledgerSkuFilter !== 'All' ? ledgerSkuFilter : 'Nygra Dishwash Gel 500mlx2 Combo', 'in', 'MAIN GODOWN', 'production_inward')}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>FG Inward Entry</span>
              </button>
              {canExportCsv(currentUser) && (
                <button
                  type="button"
                  onClick={handleExportFinishedGoodsLedgerCsv}
                  className="px-3 py-1.5 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[72vh] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 z-10">
                <tr>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Finished Good SKU</th>
                  <th className="py-2.5 px-3">Brand</th>
                  <th className="py-2.5 px-3 text-center">Type</th>
                  <th className="py-2.5 px-4">Channel / Branch / Party</th>
                  <th className="py-2.5 px-3">Production Batch No</th>
                  <th className="py-2.5 px-3">Packing No</th>
                  <th className="py-2.5 px-3">Ref</th>
                  <th className="py-2.5 px-4 text-right text-emerald-700">+ Inward</th>
                  <th className="py-2.5 px-4 text-right text-amber-700">− Outward</th>
                  <th className="py-2.5 px-4 text-right bg-indigo-50/70">Running Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {finishedGoodsLedgerReport.rows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-10 text-center text-slate-400 font-semibold">
                      No chronological ledger entries match the active filters.
                    </td>
                  </tr>
                ) : (
                  finishedGoodsLedgerReport.rows.slice(0, 500).map((row) => (
                    <tr key={row._key} className="hover:bg-slate-50/90">
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">{row.d || 'undated'}</td>
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => setLedgerSkuFilter(row.i)}
                          className="font-bold text-blue-900 hover:underline text-left cursor-pointer"
                          title="Filter strictly to this SKU"
                        >
                          {row.i}
                        </button>
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => {
                            setLedgerBrandFilter(row.brand);
                            setLedgerSkuFilter('All');
                          }}
                          className="px-2 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-extrabold cursor-pointer"
                          title="Filter strictly to this Brand"
                        >
                          {row.brand}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {row.movementKind === 'prod_in' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                            Prod In
                          </span>
                        ) : row.movementKind === 'return_in' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200 whitespace-nowrap">
                            Return In
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap">
                            Dispatch Out
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-700">{row.p || '—'}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {row.production_batch_no ? (
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono font-bold text-[10px]">
                            {row.production_batch_no}
                          </span>
                        ) : (
                          <span className="text-slate-300 font-mono">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {row.packing_no ? (
                          <span className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 font-mono font-bold text-[10px]">
                            {row.packing_no}
                          </span>
                        ) : (
                          <span className="text-slate-300 font-mono">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">{row.r || '—'}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700">
                        {row.inQty > 0 ? `+${fmtNum(row.inQty)}` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-amber-700">
                        {row.outQty > 0 ? `−${fmtNum(row.outQty)}` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-black text-slate-900 bg-indigo-50/40 whitespace-nowrap">
                        {fmtNum(row.runningBal)} {row.uom}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-MENU B: BRAND (COMMERCIAL BRAND PORTFOLIO & BRAND-WISE STOCK LEDGER)
         ===================================================================== */}
      {subTab === 'brand' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
                  <Tag className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-extrabold uppercase tracking-wider">
                      Main Godown FG Ledger
                    </span>
                    <span className="text-xs text-slate-500 font-medium">
                      Brand-Wise Inventory Performance &amp; Commercial Brand Master
                    </span>
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900 mt-1">
                    Brand — Finished Goods Brand Stock &amp; Valuation Summary
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Review brand-level stock balances, production inflows, outward dispatches, carton equivalents, and health status across all {Object.keys(fgGodownData.byBrand).length} registered brands.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={brandViewSearch}
                    onChange={(e) => setBrandViewSearch(e.target.value)}
                    placeholder="Search brand code or name..."
                    className="w-56 rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={openAddBrandModal}
                  className="px-3.5 py-2 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Brand</span>
                </button>
              </div>
            </div>

            {/* Brand Summary Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 pt-2">
              {filteredBrandSummaryList.map((b) => (
                <div
                  key={b.code}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-indigo-300 transition p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-indigo-100 border border-indigo-200 text-indigo-900 font-mono font-black text-xs">
                        {b.code}
                      </span>
                      <span className="text-[11px] font-bold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-full">
                        {b.skuCount} SKUs
                      </span>
                    </div>
                    <div className="font-extrabold text-slate-900 text-sm truncate" title={b.name}>
                      {b.name}
                    </div>
                    {b.description && (
                      <p className="text-[11px] text-slate-500 line-clamp-2">{b.description}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 text-[11px]">
                    <div>
                      <div className="text-[10px] font-bold uppercase text-slate-400">Net Closing</div>
                      <div className="font-mono font-black text-slate-900">{fmtNum(b.totClosing)} u</div>
                      <div className="text-[10px] text-indigo-700 font-semibold">{fmtNum(b.totBoxes, 1)} Boxes</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Valuation</div>
                      <div className="font-mono font-black text-slate-900">₹{Math.round(b.totValue || 0).toLocaleString('en-IN')}</div>
                      <div className="text-[10px] font-semibold">
                        <span className="text-rose-600">{b.crit || 0} Crit</span>
                        <span className="text-slate-300 mx-1">·</span>
                        <span className="text-emerald-700">{b.ok || 0} OK</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setBrandFilter(b.code);
                        setSubTab('register');
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                    >
                      View SKUs
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLedgerBrandFilter(b.code);
                        setLedgerSkuFilter('All');
                        setSubTab('ledger');
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-blue-100 border border-blue-200 text-[#1D4ED8] text-[11px] font-bold cursor-pointer"
                    >
                      Ledger
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditBrandModal(b)}
                      className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 cursor-pointer"
                      title={`Edit ${b.code} Brand`}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Comprehensive Brand-Wise Stock Breakdown Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Brand-Wise Finished Goods Ledger Breakdown ({filteredBrandSummaryList.length} Brands)
              </h4>
              <span className="text-[11px] font-semibold text-slate-500">
                Click any brand to open its Filtered Stock Register or Running Balance Ledger
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Brand Code &amp; Name</th>
                    <th className="py-3 px-3 text-right">SKUs</th>
                    <th className="py-3 px-4 text-right">Opening</th>
                    <th className="py-3 px-4 text-right text-emerald-700">+ Total In</th>
                    <th className="py-3 px-4 text-right text-amber-700">− Total Out</th>
                    <th className="py-3 px-4 text-right text-rose-600">− Damaged</th>
                    <th className="py-3 px-4 text-right bg-emerald-50/60">Net Closing Stock</th>
                    <th className="py-3 px-4 text-right">Carton Boxes</th>
                    <th className="py-3 px-4 text-right">Stock Value (₹)</th>
                    <th className="py-3 px-4 text-center">Health</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBrandSummaryList.map((b) => (
                    <tr key={b.code} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <div className="font-extrabold text-slate-900">{b.code}</div>
                        <div className="text-[11px] text-slate-500">{b.name}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-700">{b.skuCount}</td>
                      <td className="py-3 px-4 text-right font-mono">{fmtNum(b.totOpening || 0)}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">+{fmtNum(b.totIn || 0)}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-amber-700">−{fmtNum(b.totOut || 0)}</td>
                      <td className="py-3 px-4 text-right font-mono text-rose-600">
                        {b.totDmg > 0 ? `−${fmtNum(b.totDmg)}` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-slate-900 bg-emerald-50/40">
                        {fmtNum(b.totClosing || 0)} u
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-blue-900">
                        {fmtNum(b.totBoxes || 0, 1)} bx
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-800">
                        ₹{Math.round(b.totValue || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-bold mr-1">
                          {b.crit || 0} Crit
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold mr-1">
                          {b.low || 0} Low
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                          {b.ok || 0} OK
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setBrandFilter(b.code);
                              setSubTab('register');
                            }}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                          >
                            SKUs
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLedgerBrandFilter(b.code);
                              setLedgerSkuFilter('All');
                              setSubTab('ledger');
                            }}
                            className="px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[11px] font-bold text-[#1D4ED8] cursor-pointer"
                          >
                            Ledger
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 1: 77-SKU FINISHED GOODS MASTER STOCK REGISTER (Ledger Sub-Menu)
         ===================================================================== */}
      {isLedgerView && subTab === 'register' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            {/* Dynamic Brand Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBrandFilter('All')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${brandFilter === 'All'
                  ? 'bg-[#0F3460] text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
              >
                All Brands ({fgGodownData.items.length})
              </button>
              {Object.values(fgGodownData.byBrand).map((b) => (
                <button
                  key={b.code}
                  type="button"
                  onClick={() => setBrandFilter(b.code)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5 ${brandFilter === b.code
                    ? 'bg-[#0F3460] text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                >
                  <span>{b.code}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold ${brandFilter === b.code ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                  >
                    {b.skuCount}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search finished good SKU or brand..."
                  className="w-64 rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                <option value="All">All Stock Status ({fgGodownData.items.length})</option>
                <option value="Critical">Critical ({fgGodownData.critCount})</option>
                <option value="Low Stock">Low Stock ({fgGodownData.lowCount})</option>
                <option value="Healthy">Healthy ({fgGodownData.okCount})</option>
              </select>
            </div>
          </div>

          {/* Dedicated Critical vs. Healthy Status Filter Strip + RBAC Scope Banner */}
          <div className="px-4 py-2.5 bg-slate-50/90 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                Stock Health:
              </span>
              {[
                { key: 'All', label: 'All SKUs', count: fgGodownData.items.length, active: 'bg-[#0F3460] text-white border-[#0F3460]', idle: 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100' },
                { key: 'Critical', label: 'Critical', count: fgGodownData.critCount, active: 'bg-rose-600 text-white border-rose-600', idle: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100' },
                { key: 'Low Stock', label: 'Low Stock', count: fgGodownData.lowCount, active: 'bg-amber-600 text-white border-amber-600', idle: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100' },
                { key: 'Healthy', label: 'Healthy', count: fgGodownData.okCount, active: 'bg-emerald-600 text-white border-emerald-600', idle: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' }
              ].map((pill) => {
                const isSelected = statusFilter === pill.key || (pill.key === 'Healthy' && statusFilter === 'OK');
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setStatusFilter(pill.key)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${isSelected ? pill.active : pill.idle
                      }`}
                  >
                    <span>{pill.label}</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${isSelected ? 'bg-white/20 text-white' : 'bg-white/80'}`}>
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold border ${canEditFgLimits
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
              >
                {canEditFgLimits ? <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> : <Lock className="w-3.5 h-3.5 text-slate-400" />}
                <span>
                  {canEditFgLimits
                    ? `Limit Control Active (${thresholdPerms.scopeLabel})`
                    : `View Only (${thresholdPerms.scopeLabel})`}
                </span>
              </span>
            </div>
          </div>

          <div className="px-4 py-2 bg-white border-b border-slate-100 text-[11px] font-semibold text-slate-500 flex justify-between">
            <span>
              Showing {filteredItems.length} of {fgGodownData.items.length} Finished Goods SKUs • Click any product name to inspect its Chronological Running Balance Ledger
            </span>
          </div>

          <div className="overflow-x-auto max-h-[580px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500 z-10">
                <tr>
                  <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200/70">Finished Good Product (Click for Ledger)</th>
                  <th rowSpan={2} className="py-2.5 px-2.5 border-r border-slate-200/70">Brand</th>
                  <th rowSpan={2} className="py-2.5 px-2.5 text-center border-r border-slate-200/70">Pcs/Box</th>
                  <th colSpan={2} className="py-1.5 px-2 text-center border-b border-r border-slate-200/70 bg-slate-100/70">Opening Stock</th>
                  <th colSpan={2} className="py-1.5 px-2 text-center border-b border-r border-slate-200/70 bg-emerald-50/60 text-emerald-800">Received (+In)</th>
                  <th colSpan={2} className="py-1.5 px-2 text-center border-b border-r border-slate-200/70 bg-amber-50/60 text-amber-800">Issued (−Out)</th>
                  <th rowSpan={2} className="py-2.5 px-2.5 text-right text-rose-600 border-r border-slate-200/70">−Dmg</th>
                  <th colSpan={2} className="py-1.5 px-2 text-center border-b border-r border-slate-200/70 bg-blue-50/70 text-[#0F3460]">Closing Stock</th>
                  <th rowSpan={2} className="py-2.5 px-2.5 text-right border-r border-slate-200/70">Limits</th>
                  <th rowSpan={2} className="py-2.5 px-2.5">Status</th>
                </tr>
                <tr className="text-[9px]">
                  <th className="py-1.5 px-2 text-right bg-slate-100/40">Pcs</th>
                  <th className="py-1.5 px-2 text-right border-r border-slate-200/70 bg-slate-100/40 text-blue-800">Box</th>
                  <th className="py-1.5 px-2 text-right bg-emerald-50/40 text-emerald-700">Pcs</th>
                  <th className="py-1.5 px-2 text-right border-r border-slate-200/70 bg-emerald-50/40 text-emerald-800">Box</th>
                  <th className="py-1.5 px-2 text-right bg-amber-50/40 text-amber-700">Pcs</th>
                  <th className="py-1.5 px-2 text-right border-r border-slate-200/70 bg-amber-50/40 text-amber-800">Box</th>
                  <th className="py-1.5 px-2 text-right bg-blue-50/50 text-slate-900">Pcs</th>
                  <th className="py-1.5 px-2 text-right border-r border-slate-200/70 bg-blue-50/50 text-[#0F3460]">Box</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((it) => (
                  <tr key={it.n} className="hover:bg-slate-50/90">
                    <td className="py-2.5 px-3 border-r border-slate-100">
                      <button
                        type="button"
                        onClick={() => setLedgerModal({ open: true, itemName: it.n })}
                        className="font-extrabold text-blue-900 hover:underline text-left flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>{it.n}</span>
                        <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                      <div className="text-[10px] text-slate-400 font-mono">{it.u}</div>
                    </td>
                    <td className="py-2.5 px-2.5 border-r border-slate-100 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 text-[10px] font-extrabold">
                        {it.c}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 text-center font-mono text-[10px] border-r border-slate-100 whitespace-nowrap">
                      <span className={`px-1.5 py-0.5 rounded font-bold ${it.pcs_per_box ? 'bg-indigo-50 text-indigo-800 border border-indigo-200/80' : 'bg-slate-100 text-slate-500'}`}>
                        {formatPcsPerBoxBadge(it.pcs_per_box)}
                      </span>
                    </td>
                    {/* Opening Pcs / Box */}
                    <td className="py-2.5 px-2 text-right font-mono text-slate-700 whitespace-nowrap">{fmtNum(it.o || 0)}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-blue-800/85 border-r border-slate-100 whitespace-nowrap" title={it.openingBoxStats?.breakdownLabel || ''}>
                      {it.openingBoxStats?.applicable ? `${it.openingBoxStats.decimalLabel}` : 'N/A'}
                    </td>
                    {/* Received Pcs / Box */}
                    <td className="py-2.5 px-2 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                      +{fmtNum(it.in)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-emerald-800 border-r border-slate-100 whitespace-nowrap" title={it.inBoxStats?.breakdownLabel || ''}>
                      {it.inBoxStats?.applicable ? `+${it.inBoxStats.decimalLabel}` : 'N/A'}
                    </td>
                    {/* Issued Pcs / Box */}
                    <td className="py-2.5 px-2 text-right font-mono font-bold text-amber-700 whitespace-nowrap">
                      −{fmtNum(it.out)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-amber-800 border-r border-slate-100 whitespace-nowrap" title={it.outBoxStats?.breakdownLabel || ''}>
                      {it.outBoxStats?.applicable ? `−${it.outBoxStats.decimalLabel}` : 'N/A'}
                    </td>
                    {/* Damaged */}
                    <td className="py-2.5 px-2.5 text-right font-mono text-rose-600 border-r border-slate-100 whitespace-nowrap">
                      {it.dmg > 0 ? (
                        <div>
                          <div>−{fmtNum(it.dmg)}</div>
                          {it.dmgBoxStats?.applicable && (
                            <div className="text-[9px] text-rose-500">({it.dmgBoxStats.decimalLabel} Bx)</div>
                          )}
                        </div>
                      ) : '—'}
                    </td>
                    {/* Closing Pcs / Box */}
                    <td className="py-2.5 px-2 text-right font-mono font-black text-slate-900 bg-blue-50/30 whitespace-nowrap">
                      {fmtNum(it.stock)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono font-black text-[#0F3460] bg-blue-50/30 border-r border-slate-100 whitespace-nowrap">
                      {it.closingBoxStats?.applicable ? (
                        <div>
                          <div>{it.closingBoxStats.decimalLabel} Bx</div>
                          {it.closingBoxStats.breakdownLabel && (
                            <div className="text-[9px] font-semibold text-indigo-700">
                              {it.closingBoxStats.breakdownLabel}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 font-semibold">N/A</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <div className="text-right font-mono text-[11px] leading-tight">
                          <div className="text-rose-700 font-bold">
                            Crit ≤ {fmtNum(it.criticalLimit)}
                          </div>
                          <div className="text-emerald-700 text-[10px]">
                            Healthy &gt; {fmtNum(it.lvl)}
                            {it.isCustomThreshold && (
                              <span className="ml-1 px-1 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-sans font-bold text-[9px]">
                                Custom
                              </span>
                            )}
                          </div>
                        </div>
                        {canEditFgLimits && onSaveStockThreshold ? (
                          <button
                            type="button"
                            onClick={() =>
                              setThresholdModalItem({
                                category: 'fg',
                                itemName: it.n,
                                uom: it.u || 'Units',
                                currentStock: it.stock,
                                criticalLimit: it.criticalLimit,
                                reorderLimit: it.lvl,
                                currentStatus: it.status,
                                isCustom: it.isCustomThreshold
                              })
                            }
                            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-[#0F3460] hover:border-slate-300 transition-colors cursor-pointer"
                            title="Adjust Critical & Healthy Stock Limits (Logged to Audit Trail)"
                          >
                            <Sliders className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span
                            className="p-1.5 rounded-lg text-slate-300"
                            title="Only Super Admin or Main Godown FG Manager / In-Charge can adjust FG limits"
                          >
                            <Lock className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${getStatusBadgeClasses(it.status)}`}
                      >
                        {it.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2 (DEDICATED SEPARATE OPTION): BRANDS & PRODUCTS MASTER (CARTON PACK)
         ===================================================================== */}
      {subTab === 'catalog' && (
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* Executive Workspace Top Command Center */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0 mt-0.5">
                  <Tag className="w-5 h-5" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-700 text-[11px] font-semibold uppercase tracking-wider">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Master Configuration Workspace
                    </span>
                    <span className="text-xs text-slate-500 font-medium">
                      Live SQLite Persistence
                      <span className="mx-1.5 text-slate-300">·</span>
                      Auto-Cascades to Despatch &amp; Godown Daybook
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                    Finished Goods Brands &amp; Products Master (Carton Pack Engine)
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 max-w-4xl leading-relaxed">
                    Central control for Commercial Brands Architecture, Finished Goods SKUs, Wholesale Rates, and standard{' '}
                    <span className="font-semibold text-slate-700">
                      Pieces or Combos per Carton Box (<code className="text-[#0F3460] font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded">carton_packing</code>)
                    </span>
                    . All updates dynamically recalculate master carton equivalents across the ERP ledger and dispatch indents.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openAddProductModal(catalogMasterModal.brandFilter !== 'All' ? catalogMasterModal.brandFilter : 'NYGRA')}
                  className="px-3.5 py-2 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Product (SKU)</span>
                </button>
                <button
                  type="button"
                  onClick={openAddBrandModal}
                  className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-slate-300 text-slate-700 hover:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 text-[#0F3460]" />
                  <span>Add New Brand</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('register')}
                  className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-slate-300 text-slate-700 hover:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                  title="Return to Finished Goods Stock Register"
                >
                  <Package className="w-3.5 h-3.5 text-slate-500" />
                  <span>Back to Stock Register</span>
                </button>
              </div>
            </div>

            {/* 4 Workspace Key Telemetry Cards */}
            <div className="pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Commercial Brands</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{catalogBrandsList.length} Registered</div>
                <div className="text-[11px] text-slate-500 mt-0.5">NYGRA, PERINNA, SHILAH, OMOS, etc.</div>
              </div>
              <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Master FG SKUs</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{catalogProductsList.length} SKUs</div>
                <div className="text-[11px] text-slate-500 mt-0.5">All registered packaging specs</div>
              </div>
              <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Godown Closing Stock</div>
                <div className="text-xl font-bold text-[#0F3460] mt-1">{fmtNum(fgGodownData.totClosing)} <span className="text-xs font-medium text-slate-500">units</span></div>
                <div className="text-[11px] text-slate-500 mt-0.5">Live inventory in central warehouse</div>
              </div>
              <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Master Carton Box Equiv</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{fmtNum(fgGodownData.totBoxes, 1)} <span className="text-xs font-medium text-slate-500">Boxes</span></div>
                <div className="text-[11px] text-slate-500 mt-0.5">Based on active box multipliers</div>
              </div>
            </div>
          </div>

          {/* SECTION 1: COMMERCIAL BRANDS ARCHITECTURE CARDS */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-indigo-600" />
                  Commercial Brands Architecture &amp; Brand Line Focus
                </h3>
                <p className="text-xs text-slate-500">
                  Manage registered brand lines, market positioning, and SKU distribution. Click <strong>âœ ï¸  Edit</strong> to rename or update brand focus.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddBrandModal}
                className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-extrabold flex items-center gap-1 cursor-pointer transition shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" /> + Add Brand
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
              {catalogBrandsList.map((b) => (
                <div
                  key={b.code}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-indigo-300 hover:shadow-xs transition flex flex-col justify-between space-y-2.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="px-2 py-0.5 rounded-lg bg-indigo-100/80 border border-indigo-200 text-indigo-900 font-mono font-black text-xs">
                        {b.code}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-200/70 text-slate-700 font-bold">
                        {b.skuCount} SKUs
                      </span>
                    </div>
                    <div className="font-extrabold text-slate-900 text-xs mt-2 line-clamp-1" title={b.name}>
                      {b.name}
                    </div>
                    <p className="text-[10.5px] text-slate-500 mt-0.5 line-clamp-2" title={b.description}>
                      {b.description || 'Commercial brand line focus'}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400 font-semibold">Stock: <strong className="text-slate-800">{fmtNum(b.closingStock)} u</strong></div>
                      <div className="text-[10px] text-amber-700 font-bold">â‰ˆ {fmtNum(b.boxes, 1)} Bx</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditBrandModal(b)}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-sky-50 text-sky-700 font-bold text-[10px] cursor-pointer"
                        title="Edit Brand Name & Description"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddProductModal(b.code)}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-emerald-50 text-emerald-700 font-bold text-[10px] cursor-pointer"
                        title="Add Product SKU to this Brand"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* SECTION 2: FINISHED GOODS PRODUCTS MASTER TABLE & CARTON PACK MULTIPLIERS */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden space-y-0">
            {/* Table Control Strip */}
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                {/* Search */}
                <div className="relative min-w-[220px] max-w-sm flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={catalogMasterModal.search}
                    onChange={(e) => setCatalogMasterModal((p) => ({ ...p, search: e.target.value }))}
                    placeholder="Search SKU name, combo pack, brand..."
                    className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                </div>

                {/* Brand Filter Dropdown */}
                <select
                  value={catalogMasterModal.brandFilter}
                  onChange={(e) => setCatalogMasterModal((p) => ({ ...p, brandFilter: e.target.value }))}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-800 shadow-2xs"
                >
                  <option value="All">â­  All Brands ({catalogBrandsList.length})</option>
                  {catalogBrandsList.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.code} â€” {b.name}
                    </option>
                  ))}
                </select>

                {/* Category Filter Dropdown */}
                <select
                  value={catalogMasterModal.categoryFilter}
                  onChange={(e) => setCatalogMasterModal((p) => ({ ...p, categoryFilter: e.target.value }))}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-800 shadow-2xs"
                >
                  <option value="All">All Categories</option>
                  <option value="Toilet Cleaner">Toilet Cleaner</option>
                  <option value="Floor Cleaner">Floor Cleaner</option>
                  <option value="Dishwash Gel">Dishwash Gel</option>
                  <option value="Glass Cleaner">Glass Cleaner</option>
                  <option value="Liquid Detergent">Liquid Detergent</option>
                  <option value="Laundry Detergent Powder">Laundry Detergent</option>
                  <option value="Hand Wash">Hand Wash</option>
                  <option value="PET 5KG Can">PET 5KG Can</option>
                  <option value="Bulk Industrial Drum">Bulk Industrial Drum</option>
                </select>

                <span className="text-[11px] font-semibold text-slate-500">
                  Showing <strong>{filteredCatalogProducts.length}</strong> of {catalogProductsList.length} SKUs
                </span>
              </div>

              <button
                type="button"
                onClick={() => openAddProductModal(catalogMasterModal.brandFilter !== 'All' ? catalogMasterModal.brandFilter : 'NYGRA')}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer transition shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>+ Add New Product (SKU)</span>
              </button>
            </div>

            {/* Products Master Register Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 font-extrabold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3.5 w-10">#</th>
                    <th className="py-3 px-3.5">Finished Good Product (SKU Name)</th>
                    <th className="py-3 px-3.5">Brand</th>
                    <th className="py-3 px-3.5">Category</th>
                    <th className="py-3 px-3.5">UOM</th>
                    <th className="py-3 px-3.5 bg-emerald-50/80 text-emerald-950 font-black border-x border-emerald-100">
                      ðŸ“¦ Carton Box Packing (Pieces / Combo per Box)
                    </th>
                    <th className="py-3 px-3.5 text-right">Opening Stock</th>
                    <th className="py-3 px-3.5 text-right">Wholesale Rate (â‚¹)</th>
                    <th className="py-3 px-3.5 text-right">Reorder Lvl</th>
                    <th className="py-3 px-3.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCatalogProducts.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-slate-400 font-semibold">
                        No Finished Goods products match your search or filter.
                      </td>
                    </tr>
                  ) : (
                    filteredCatalogProducts.map((p, idx) => (
                      <tr key={p.id || p.name} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3.5 font-mono text-slate-400 text-[11px]">{idx + 1}</td>
                        <td className="py-2.5 px-3.5 font-black text-slate-900 max-w-xs">
                          <div className="truncate" title={p.name}>{p.name}</div>
                        </td>
                        <td className="py-2.5 px-3.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-900 text-[10px] font-black uppercase">
                            {p.brand}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5">
                          <span className="text-[11px] text-slate-600 font-semibold">{p.category || 'General'}</span>
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-[11px] text-slate-600 font-bold">{p.uom}</td>
                        <td className="py-2.5 px-3.5 bg-emerald-50/40 border-x border-emerald-100/70">
                          <button
                            type="button"
                            onClick={() => openEditProductModal(p)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-950 font-black text-xs font-mono cursor-pointer transition-all shadow-2xs"
                            title="Click to edit number of pieces or combo in this carton box"
                          >
                            <span>ðŸ“¦ {p.carton_packing} {p.uom}/box</span>
                            <Edit2 className="w-3 h-3 text-emerald-700" />
                          </button>
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-bold text-slate-700">{fmtNum(p.opening_stock || 0)}</td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-black text-slate-900">â‚¹{p.unit_price || 0}</td>
                        <td className="py-2.5 px-3.5 text-right font-mono text-slate-500 font-semibold">{p.reorder_level || 30}</td>
                        <td className="py-2.5 px-3.5 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditProductModal(p)}
                              className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 text-[11px] font-bold cursor-pointer flex items-center gap-1 transition"
                              title="Edit Brand, Product Name & Carton Box Packing"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            {p.id && (
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(p.id, p.name)}
                                className="p-1 rounded-lg hover:bg-rose-50 text-rose-500 hover:text-rose-700 cursor-pointer transition"
                                title="Delete SKU from master catalog"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
        </div>
      )}


      {/* =====================================================================
          TAB 2: CHANNEL, HYPERMARKET & BRANCH GODOWN DISPATCH ANALYTICS
         ===================================================================== */}
      {subTab === 'channels' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  🚚 Main FG Godown Sales Executives (Daision 9757 & Jamsheer 8481), Hypermarkets, Depots & Ledger Options
                </h3>
                <p className="text-xs text-slate-500">
                  <strong>DAISION 9757</strong> (Sales Exec: Daision • Van Reg: 9757) and <strong>JAMSHEER 8481</strong> (Sales Exec: Jamsheer • Van Reg: 8481). Click <strong>✏️ Edit</strong> on any card to rename or configure it.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openOptionEditor(null)}
                  className="px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-extrabold cursor-pointer"
                >
                  + Add New Option
                </button>
                <button
                  type="button"
                  onClick={() => openEntryFor('Perinna Phenyl Combo Pack 2x1 Ltr', 'out', channelCatalog[0]?.name || 'DAISION 9757')}
                  className="px-3.5 py-2 rounded-xl bg-[#0F3460] text-white text-xs font-bold cursor-pointer"
                >
                  + Record Channel / Van Movement
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {channelCatalog.map((cat) => {
                const matchingTxs = fgGodownData.tx.filter(
                  (t) =>
                    (t.p || '').toUpperCase() === cat.name.toUpperCase() ||
                    (t.p || '').toUpperCase() === (cat.legacyKey || '').toUpperCase()
                );
                const totIn = matchingTxs.reduce((s, t) => s + Number(t.n || 0), 0);
                const totOut = matchingTxs.reduce((s, t) => s + Number(t.o || 0), 0);
                const isDmg = cat.name === 'DAMAGE' || cat.legacyKey === 'DAMAGE';
                const dmgTotal = isDmg ? fgGodownData.totDmg : 0;

                return (
                  <div
                    key={cat.id || cat.name}
                    className="border border-slate-200 hover:border-blue-400 rounded-xl p-4 flex flex-col justify-between bg-slate-50/40 hover:bg-white transition-all"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-extrabold text-xs text-slate-900">{cat.name}</span>
                        <div className="flex items-center gap-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${cat.defaultOp === 'in'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : cat.defaultOp === 'dmg'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-blue-50 text-blue-800 border border-blue-200'
                              }`}
                          >
                            {cat.badge}
                          </span>
                          <button
                            type="button"
                            onClick={() => openOptionEditor(cat)}
                            title="Edit Option Name & Van Details"
                            className="px-1.5 py-0.5 rounded bg-slate-200/80 hover:bg-slate-300 text-slate-700 text-[10px] font-bold cursor-pointer"
                          >
                            ✏️ Edit
                          </button>
                        </div>
                      </div>
                      <div className="text-[10px] font-semibold text-slate-400 mt-0.5">{cat.group}</div>
                      {(cat.salesExecutive || cat.vehicleNo) && (
                        <div className="text-[10.5px] font-bold text-blue-900 bg-blue-50/80 px-2 py-1 rounded-md mt-1.5">
                          🧑‍💼 {cat.salesExecutive || 'Staff'}{' '}
                          {cat.vehicleNo ? `• 🚐 Van: ${cat.vehicleNo}` : ''}
                        </div>
                      )}

                      <div className="mt-2.5 flex items-baseline justify-between">
                        {isDmg ? (
                          <div className="text-lg font-black text-rose-600">
                            −{fmtNum(dmgTotal)} <span className="text-[11px] font-normal text-slate-500">damaged u</span>
                          </div>
                        ) : cat.defaultOp === 'in' && totIn >= totOut ? (
                          <div className="text-lg font-black text-emerald-700">
                            +{fmtNum(totIn)} <span className="text-[11px] font-normal text-slate-500">inward u</span>
                          </div>
                        ) : (
                          <div className="text-lg font-black text-slate-900">
                            −{fmtNum(totOut)} <span className="text-[11px] font-normal text-slate-500">dispatched u</span>
                          </div>
                        )}
                        <span className="text-[10px] font-bold text-slate-400">
                          {isDmg ? `${fgGodownData.damages.length} logs` : `${matchingTxs.length} entries`}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-slate-200/70 text-[11px]">
                      <span className="text-slate-500 font-mono text-[10px]">
                        In: +{fmtNum(totIn)} | Out: −{fmtNum(totOut)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEntryFor('Nygra Phenyle 1Ltr*2 Combo', cat.defaultOp, cat.name)}
                        className="text-blue-900 font-extrabold hover:underline cursor-pointer"
                      >
                        + Post Entry →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}


      {/* =====================================================================
          TAB 3: SMART & MOBILE-FRIENDLY FINISHED GOODS DAYBOOK & LEDGER
         ===================================================================== */}
      {subTab === 'daybook' && (() => {
        const classifyFgTx = (t) => {
          const isIn = Number(t.n || 0) > 0;
          const isOut = Number(t.o || 0) > 0;
          const pUpper = String(t.p || '').toUpperCase();
          const rUpper = String(t.r || '').toUpperCase();
          const isProd =
            isIn &&
            (pUpper.includes('MAIN GODOWN') ||
              pUpper.includes('PRODUCTION') ||
              pUpper.includes('FACTORY') ||
              pUpper.includes('PLANT') ||
              rUpper.includes('PRODUCTION') ||
              rUpper.includes('BATCH') ||
              rUpper.includes('MFG'));
          const isReturn = isIn && !isProd;
          return { isIn, isOut, isProd, isReturn };
        };

        const activeFilterCount =
          (dbProductFilter !== 'All' ? 1 : 0) +
          (dbPackingNoFilter.trim() ? 1 : 0) +
          (dbProductionNoFilter.trim() ? 1 : 0) +
          (dbPartyFilter !== 'All' ? 1 : 0) +
          (dbDateFrom ? 1 : 0) +
          (dbDateTo && dbDateTo !== dbDateFrom ? 1 : 0);

        const daybookProductOptions = [...fgGodownData.items]
          .map((it) => it.n)
          .filter(Boolean)
          .sort((a, b) => a.localeCompare(b));

        const daybookPackingSuggestions = Array.from(
          new Set([
            ...fgGodownData.tx.map((t) => String(t.packing_no || '').trim()).filter(Boolean),
            ...(packingJournals || []).map((j) => String(j.journal_no || '').trim()).filter(Boolean)
          ])
        ).sort();

        const daybookProductionSuggestions = Array.from(
          new Set([
            ...fgGodownData.tx.map((t) => String(t.production_batch_no || '').trim()).filter(Boolean),
            ...(productionVouchers || []).map((v) => String(v.batch_no || '').trim()).filter(Boolean),
            ...(batches || []).map((b) => String(b.batch_no || b.batch_code || '').trim()).filter(Boolean)
          ])
        ).sort();

        const resetAllDaybookFilters = () => {
          setDbProductFilter('All');
          setDbPackingNoFilter('');
          setDbProductionNoFilter('');
          setDbPartyFilter('All');
          setDbDateFrom('');
          setDbDateTo('');
          setSearchQuery('');
          setDbTypeFilter('all');
          setFgDaybookShowLimit(50);
        };

        const exactDateValue = dbDateFrom && dbDateFrom === dbDateTo ? dbDateFrom : '';

        const scopedDaybookIn = filteredDaybook.reduce((s, t) => s + Number(t.n || 0), 0);
        const scopedDaybookOut = filteredDaybook.reduce((s, t) => s + Number(t.o || 0), 0);

        const itemPackMap = new Map(
          fgGodownData.items.map((it) => [it.n, { packSize: Number(it.packSize || 12), uom: it.u || 'u' }])
        );

        const applyQuickDatePreset = (preset) => {
          const today = new Date();
          const fmtIso = (d) => d.toISOString().slice(0, 10);
          if (preset === 'today') {
            const iso = fmtIso(today);
            setDbDateFrom(iso);
            setDbDateTo(iso);
          } else if (preset === '7d') {
            const past = new Date(today.getTime() - 6 * 86400000);
            setDbDateFrom(fmtIso(past));
            setDbDateTo(fmtIso(today));
          } else if (preset === 'month') {
            const first = new Date(today.getFullYear(), today.getMonth(), 1);
            setDbDateFrom(fmtIso(first));
            setDbDateTo(fmtIso(today));
          } else {
            setDbDateFrom('');
            setDbDateTo('');
          }
          setFgDaybookShowLimit(50);
        };

        const visibleRows = filteredDaybook.slice(0, fgDaybookShowLimit);
        const showDaybookLedgerPanel = daybookLedgerOnly || fgDaybookLedgerOpen;

        return (
          <div className="space-y-3.5 sm:space-y-4">
            {/* 1. ACTION-FIRST PRIMARY BAR (Hidden in Production Planner FG Ledger-only mode — shows clean totals bar only) */}
            {daybookLedgerOnly ? (
              <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#0F3460] text-white flex items-center justify-center shrink-0">
                    <ClipboardList className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-slate-900">Main Godown — FG Ledger</h3>
                    <p className="text-[11px] text-slate-500">Live Finished Goods Daybook movements synced with Main Godown inventory.</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 text-[11px] font-mono font-bold pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                    +{fmtNum(scopedDaybookIn, 0)} In
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200">
                    −{fmtNum(scopedDaybookOut, 0)} Out
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                    {filteredDaybook.length} Logs
                  </span>
                </div>
              </div>
            ) : (
              <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEntryFor('Nygra Dishwash Gel 500mlx2 Combo', 'in', 'MAIN GODOWN', 'production_inward')}
                    className="px-3.5 py-2.5 sm:py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
                    title="Post Production Inward from Factory Floor (+In)"
                  >
                    <ArrowDownLeft className="w-4 h-4 shrink-0" />
                    <span>FG Inward</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEntryFor('Nygra Dishwash Gel 500mlx2 Combo', 'out', 'DAISION 9757', 'outward')}
                    className="px-3.5 py-2.5 sm:py-2 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
                    title="Post FG Outward Dispatch to Branch, Van, or Hypermarket (−Out)"
                  >
                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                    <span>FG Outward</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEntryFor('Nygra Dishwash Gel 500mlx2 Combo', 'in', 'CALICUT GODOWN', 'inbound_return')}
                    className="px-3.5 py-2.5 sm:py-2 rounded-xl bg-sky-600 hover:bg-sky-700 active:scale-[0.98] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
                    title="Post FG Return from Branch or Sales Van (+In)"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>FG Return</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFgDaybookLedgerOpen((prev) => !prev)}
                    className={`px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer border ${fgDaybookLedgerOpen
                      ? 'bg-[#0F3460] text-white border-[#0F3460] shadow-sm ring-2 ring-blue-500/20'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
                      }`}
                    title="Toggle Detailed FG Ledger"
                  >
                    <ClipboardList className="w-4 h-4 shrink-0" />
                    <span>FG Ledger</span>
                  </button>
                </div>

                {/* Compact Scoped Totals Pills */}
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 text-[11px] font-mono font-bold pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                    +{fmtNum(scopedDaybookIn, 0)} In
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200">
                    −{fmtNum(scopedDaybookOut, 0)} Out
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                    {filteredDaybook.length} Logs
                  </span>
                </div>
              </div>
            )}

            {!showDaybookLedgerPanel ? (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-8 shadow-2xs text-center space-y-2.5">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 text-[#0F3460] flex items-center justify-center mx-auto">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-extrabold text-slate-900">Finished Goods Stock Movements</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Tap <span className="font-bold text-emerald-700">FG Inward</span> for factory receipts,{' '}
                  <span className="font-bold text-amber-700">FG Outward</span> for dispatches,{' '}
                  <span className="font-bold text-sky-700">FG Return</span> for branch/van returns, or tap{' '}
                  <span className="font-bold text-[#0F3460]">FG Ledger</span> to browse and filter logs.
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                {/* 2. SMART SEGMENTED LOG TABS + SEARCH + COLLAPSIBLE MOBILE FILTER DRAWER */}
                <div className="p-3 sm:p-4 border-b border-slate-100 bg-slate-50/70 space-y-2.5">
                  {/* Swipeable Touch-Friendly Segmented Tabs */}
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
                    <div className="grid grid-cols-4 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
                      {[
                        { id: 'all', label: 'FG Ledger', activeCls: 'bg-[#0F3460] text-white shadow-2xs' },
                        { id: 'prod_in', label: 'FG Inward', activeCls: 'bg-emerald-700 text-white shadow-2xs' },
                        { id: 'return_in', label: 'FG Return', activeCls: 'bg-sky-600 text-white shadow-2xs' },
                        { id: 'out', label: 'FG Outward', activeCls: 'bg-amber-600 text-white shadow-2xs' }
                      ].map((opt) => {
                        const isActive = dbTypeFilter === opt.id || (opt.id === 'prod_in' && dbTypeFilter === 'in');
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setDbTypeFilter(opt.id);
                              setFgDaybookShowLimit(50);
                            }}
                            className={`px-2.5 sm:px-3.5 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer text-center whitespace-nowrap ${isActive
                              ? opt.activeCls
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Full-Width Mobile Search + Filters Drawer Toggle */}
                    <div className="flex items-center gap-2 flex-1 md:max-w-md">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setFgDaybookShowLimit(50);
                          }}
                          placeholder="Search product, date, packing no, mfg/prod no..."
                          className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-8 py-2 text-xs font-medium text-slate-900 focus:border-[#0F3460] focus:outline-none"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                            aria-label="Clear search"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setFgDaybookFiltersOpen((v) => !v)}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer ${fgDaybookFiltersOpen || activeFilterCount > 0
                          ? 'bg-blue-50 text-[#0F3460] border-blue-300'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>More Filters</span>
                        {activeFilterCount > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full bg-[#0F3460] text-white text-[10px] font-black">
                            {activeFilterCount}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Always-Visible 4-Field Smart Tracking Bar: Product Name, Date, Packing No, Mfg / Production No */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Product Name
                      </label>
                      <select
                        value={dbProductFilter}
                        onChange={(e) => {
                          setDbProductFilter(e.target.value);
                          setFgDaybookShowLimit(50);
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#0F3460] focus:outline-none"
                        aria-label="Filter by Product Name"
                      >
                        <option value="All">All Products ({daybookProductOptions.length})</option>
                        {daybookProductOptions.map((prodName) => (
                          <option key={prodName} value={prodName}>
                            {prodName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Date
                      </label>
                      <div className="relative">
                        <input
                          type="date"
                          value={exactDateValue}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDbDateFrom(val);
                            setDbDateTo(val);
                            setFgDaybookShowLimit(50);
                          }}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 pr-8 text-xs font-semibold text-slate-800 focus:border-[#0F3460] focus:outline-none"
                          aria-label="Filter by Date"
                        />
                        {(dbDateFrom || dbDateTo) && (
                          <button
                            type="button"
                            onClick={() => {
                              setDbDateFrom('');
                              setDbDateTo('');
                              setFgDaybookShowLimit(50);
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                            title="Clear date filter"
                            aria-label="Clear date filter"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-teal-700 mb-1">
                        Packing Number
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          list="fg-ledger-packing-list"
                          value={dbPackingNoFilter}
                          onChange={(e) => {
                            setDbPackingNoFilter(e.target.value);
                            setFgDaybookShowLimit(50);
                          }}
                          placeholder="Track Packing No (e.g. PKJ-...)"
                          className="w-full rounded-xl border border-teal-200 bg-white px-3 py-2 pr-8 text-xs font-mono font-bold text-teal-950 placeholder:font-sans placeholder:font-medium placeholder:text-slate-400 focus:border-[#0F3460] focus:outline-none"
                          aria-label="Filter by Packing Number"
                        />
                        {dbPackingNoFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              setDbPackingNoFilter('');
                              setFgDaybookShowLimit(50);
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                            title="Clear Packing Number"
                            aria-label="Clear Packing Number"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <datalist id="fg-ledger-packing-list">
                          {daybookPackingSuggestions.map((pno) => (
                            <option key={pno} value={pno} />
                          ))}
                        </datalist>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-indigo-700 mb-1">
                        Mfg / Production Number
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          list="fg-ledger-prod-list"
                          value={dbProductionNoFilter}
                          onChange={(e) => {
                            setDbProductionNoFilter(e.target.value);
                            setFgDaybookShowLimit(50);
                          }}
                          placeholder="Track Mfg / Prod No (e.g. BCH-...)"
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 pr-8 text-xs font-mono font-bold text-indigo-950 placeholder:font-sans placeholder:font-medium placeholder:text-slate-400 focus:border-[#0F3460] focus:outline-none"
                          aria-label="Filter by Manufacturing or Production Number"
                        />
                        {dbProductionNoFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              setDbProductionNoFilter('');
                              setFgDaybookShowLimit(50);
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                            title="Clear Manufacturing or Production Number"
                            aria-label="Clear Manufacturing or Production Number"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <datalist id="fg-ledger-prod-list">
                          {daybookProductionSuggestions.map((bno) => (
                            <option key={bno} value={bno} />
                          ))}
                        </datalist>
                      </div>
                    </div>
                  </div>

                  {/* Active Tracking Filter Chips + One-Click Reset */}
                  {(activeFilterCount > 0 || searchQuery || dbTypeFilter !== 'all') && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">
                        Tracking:
                      </span>
                      {dbProductFilter !== 'All' && (
                        <button
                          type="button"
                          onClick={() => setDbProductFilter('All')}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#0F3460] font-bold cursor-pointer hover:bg-blue-100"
                        >
                          <span>Product: {dbProductFilter}</span>
                          <X className="w-3 h-3" />
                        </button>
                      )}
                      {(dbDateFrom || dbDateTo) && (
                        <button
                          type="button"
                          onClick={() => {
                            setDbDateFrom('');
                            setDbDateTo('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-800 font-mono font-bold cursor-pointer hover:bg-slate-200"
                        >
                          <span>
                            Date: {dbDateFrom === dbDateTo ? dbDateFrom : `${dbDateFrom || 'Start'} → ${dbDateTo || 'Latest'}`}
                          </span>
                          <X className="w-3 h-3" />
                        </button>
                      )}
                      {dbPackingNoFilter.trim() && (
                        <button
                          type="button"
                          onClick={() => setDbPackingNoFilter('')}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 font-mono font-bold cursor-pointer hover:bg-teal-100"
                        >
                          <span>Packing No: {dbPackingNoFilter.trim()}</span>
                          <X className="w-3 h-3" />
                        </button>
                      )}
                      {dbProductionNoFilter.trim() && (
                        <button
                          type="button"
                          onClick={() => setDbProductionNoFilter('')}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono font-bold cursor-pointer hover:bg-indigo-100"
                        >
                          <span>Mfg/Prod No: {dbProductionNoFilter.trim()}</span>
                          <X className="w-3 h-3" />
                        </button>
                      )}
                      {dbPartyFilter !== 'All' && (
                        <button
                          type="button"
                          onClick={() => setDbPartyFilter('All')}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-bold cursor-pointer hover:bg-amber-100"
                        >
                          <span>Channel: {dbPartyFilter}</span>
                          <X className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={resetAllDaybookFilters}
                        className="ml-auto text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        Reset All
                      </button>
                    </div>
                  )}

                  {/* Collapsible Mobile-Friendly Channel & Date Range Panel */}
                  {fgDaybookFiltersOpen && (
                    <div className="p-3 rounded-xl bg-white border border-slate-200/90 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                            Quick Date:
                          </span>
                          {[
                            { id: 'today', label: 'Today' },
                            { id: '7d', label: 'Last 7 Days' },
                            { id: 'month', label: 'This Month' },
                            { id: 'clear', label: 'All Dates' }
                          ].map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => applyQuickDatePreset(p.id)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer transition"
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                        {(activeFilterCount > 0 || searchQuery || dbTypeFilter !== 'all') && (
                          <button
                            type="button"
                            onClick={resetAllDaybookFilters}
                            className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                          >
                            Reset All
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={dbPartyFilter}
                          onChange={(e) => {
                            setDbPartyFilter(e.target.value);
                            setFgDaybookShowLimit(50);
                          }}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:border-[#0F3460] focus:outline-none"
                        >
                          <option value="All">All Channels &amp; Branches ({channelCatalog.length})</option>
                          {channelCatalog.map((c) => (
                            <option key={c.id || c.name} value={c.name}>
                              {c.name} ({c.badge})
                            </option>
                          ))}
                        </select>
                        <input
                          type="date"
                          value={dbDateFrom}
                          onChange={(e) => {
                            setDbDateFrom(e.target.value);
                            setFgDaybookShowLimit(50);
                          }}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:border-[#0F3460] focus:outline-none"
                          aria-label="From date"
                          title="From Date"
                        />
                        <input
                          type="date"
                          value={dbDateTo}
                          onChange={(e) => {
                            setDbDateTo(e.target.value);
                            setFgDaybookShowLimit(50);
                          }}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:border-[#0F3460] focus:outline-none"
                          aria-label="To date"
                          title="To Date"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 3A. MOBILE CARD FEED (< 768px — Zero Horizontal Scrolling, One-Thumb Scannable) */}
                <div className="md:hidden divide-y divide-slate-100">
                  {visibleRows.length === 0 ? (
                    <div className="py-12 px-4 text-center space-y-1.5">
                      <ClipboardList className="w-7 h-7 text-slate-300 mx-auto" />
                      <div className="text-xs font-bold text-slate-600">No daybook entries found</div>
                      <div className="text-[11px] text-slate-400">Try clearing search or changing the movement filter.</div>
                    </div>
                  ) : (
                    visibleRows.map((t, idx) => {
                      const { isIn, isOut, isProd, isReturn } = classifyFgTx(t);
                      const qty = isIn ? Number(t.n || 0) : Number(t.o || 0);
                      const meta = itemPackMap.get(t.i);
                      const boxes = meta && meta.packSize > 0 ? +(qty / meta.packSize).toFixed(1) : null;

                      return (
                        <div key={t.id || `${t.d}-${t.i}-${idx}`} className="p-3.5 space-y-2 hover:bg-slate-50/70">
                          <div className="flex items-start justify-between gap-2.5">
                            <button
                              type="button"
                              onClick={() => setLedgerModal({ open: true, itemName: t.i })}
                              className="text-left text-xs font-extrabold text-slate-900 hover:text-[#0F3460] leading-snug line-clamp-2 cursor-pointer"
                            >
                              {t.i}
                            </button>
                            <div
                              className={`px-2.5 py-1 rounded-xl border text-right shrink-0 font-mono ${isProd
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : isReturn
                                  ? 'bg-sky-50 border-sky-200 text-sky-800'
                                  : 'bg-amber-50 border-amber-200 text-amber-900'
                                }`}
                            >
                              <div className="text-xs font-black leading-tight whitespace-nowrap">
                                {isIn ? `+${fmtNum(qty)}` : isOut ? `−${fmtNum(qty)}` : '—'}
                              </div>
                              {boxes !== null && qty > 0 && (
                                <div className="text-[9px] font-bold opacity-80 whitespace-nowrap">
                                  {boxes} bx
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${isProd
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : isReturn
                                  ? 'bg-sky-100 text-sky-800 border-sky-200'
                                  : 'bg-amber-100 text-amber-900 border-amber-200'
                                }`}
                            >
                              {isProd ? 'FG Inward' : isReturn ? 'FG Return' : 'FG Outward'}
                            </span>
                            <span className="font-bold text-slate-700 truncate max-w-[65%]">
                              {t.p || '—'}
                            </span>
                            {t.production_batch_no && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDbProductionNoFilter(t.production_batch_no);
                                  setFgDaybookShowLimit(50);
                                }}
                                title="Click to track this Manufacturing / Production Number"
                                className="px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-mono font-bold text-[10px] cursor-pointer transition"
                              >
                                Mfg/Prod: {t.production_batch_no}
                              </button>
                            )}
                            {t.packing_no && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDbPackingNoFilter(t.packing_no);
                                  setFgDaybookShowLimit(50);
                                }}
                                title="Click to track this Packing Number"
                                className="px-1.5 py-0.5 rounded bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 font-mono font-bold text-[10px] cursor-pointer transition"
                              >
                                Pack: {t.packing_no}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 pt-0.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono font-semibold text-slate-600 shrink-0">
                                {t.d || 'undated'}
                              </span>
                              {t.r && (
                                <span className="font-mono text-slate-400 truncate">
                                  · {t.r}
                                </span>
                              )}
                            </div>
                            {!daybookLedgerOnly && t._u && t.id && onDeleteGodownOp ? (
                              <button
                                type="button"
                                onClick={() => onDeleteGodownOp(t.id)}
                                className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold shrink-0 cursor-pointer"
                              >
                                Reverse
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-400 shrink-0">{t._u ? 'Live Entry' : 'Workbook'}</span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* 3B. DESKTOP STREAMLINED 8-COLUMN TRACKING TABLE (md+) */}
                <div className="hidden md:block overflow-x-auto max-h-[560px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Product Name</th>
                        <th className="py-2.5 px-3">Movement</th>
                        <th className="py-2.5 px-3">Mfg / Prod No</th>
                        <th className="py-2.5 px-3">Packing No</th>
                        <th className="py-2.5 px-4 text-right">Qty (+In / −Out)</th>
                        <th className="py-2.5 px-4">Channel / Party &amp; Ref</th>
                        <th className="py-2.5 px-4 text-right">Source</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleRows.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-10 text-center text-xs font-semibold text-slate-400">
                            No finished goods ledger entries match the active filters.
                          </td>
                        </tr>
                      ) : (
                        visibleRows.map((t, idx) => {
                          const { isIn, isOut, isProd, isReturn } = classifyFgTx(t);
                          const qty = isIn ? Number(t.n || 0) : Number(t.o || 0);
                          const meta = itemPackMap.get(t.i);
                          const boxes = meta && meta.packSize > 0 ? +(qty / meta.packSize).toFixed(1) : null;

                          return (
                            <tr key={t.id || `${t.d}-${t.i}-${idx}`} className="hover:bg-slate-50/90 transition-colors">
                              <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                                {t.d ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDbDateFrom(t.d);
                                      setDbDateTo(t.d);
                                      setFgDaybookShowLimit(50);
                                    }}
                                    title="Filter ledger to this Date"
                                    className="hover:text-[#0F3460] hover:underline cursor-pointer"
                                  >
                                    {t.d}
                                  </button>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-bold">
                                    undated
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-4">
                                <button
                                  type="button"
                                  onClick={() => setLedgerModal({ open: true, itemName: t.i })}
                                  className="font-bold text-slate-900 hover:text-[#0F3460] hover:underline text-left cursor-pointer"
                                  title="Inspect SKU Running Balance Ledger"
                                >
                                  {t.i}
                                </button>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {isProd ? (
                                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                                    FG Inward (+In)
                                  </span>
                                ) : isReturn ? (
                                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-sky-100 text-sky-800 border border-sky-200">
                                    FG Return (+In)
                                  </span>
                                ) : isOut ? (
                                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-200">
                                    FG Outward (−Out)
                                  </span>
                                ) : (
                                  <span className="text-slate-400 font-mono">—</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {t.production_batch_no ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDbProductionNoFilter(t.production_batch_no);
                                      setFgDaybookShowLimit(50);
                                    }}
                                    title="Track this Manufacturing / Production Number"
                                    className="px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-mono font-bold text-[10px] cursor-pointer transition"
                                  >
                                    {t.production_batch_no}
                                  </button>
                                ) : (
                                  <span className="text-slate-300 font-mono">—</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {t.packing_no ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDbPackingNoFilter(t.packing_no);
                                      setFgDaybookShowLimit(50);
                                    }}
                                    title="Track this Packing Number"
                                    className="px-2 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 font-mono font-bold text-[10px] cursor-pointer transition"
                                  >
                                    {t.packing_no}
                                  </button>
                                ) : (
                                  <span className="text-slate-300 font-mono">—</span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono whitespace-nowrap">
                                <span
                                  className={`font-black text-xs ${isProd ? 'text-emerald-700' : isReturn ? 'text-sky-700' : 'text-amber-700'
                                    }`}
                                >
                                  {isIn ? `+${fmtNum(qty)}` : isOut ? `−${fmtNum(qty)}` : '—'}
                                </span>
                                {boxes !== null && qty > 0 && (
                                  <span className="ml-1.5 text-[10px] font-semibold text-slate-400">
                                    ({boxes} bx)
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-4">
                                <div className="font-semibold text-slate-800">{t.p || '—'}</div>
                                {t.r && (
                                  <div className="text-[10px] font-mono text-slate-400 mt-0.5">{t.r}</div>
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                {!daybookLedgerOnly && t._u && t.id && onDeleteGodownOp ? (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteGodownOp(t.id)}
                                    className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold cursor-pointer"
                                  >
                                    Reverse
                                  </button>
                                ) : (
                                  <span className="text-[10px] text-slate-400">{t._u ? 'Live Entry' : 'Workbook'}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* 4. PROGRESSIVE LOAD MORE FOOTER (Fast on Mobile Phones) */}
                {filteredDaybook.length > fgDaybookShowLimit && (
                  <div className="p-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-500">
                      Showing {visibleRows.length} of {filteredDaybook.length} entries
                    </span>
                    <button
                      type="button"
                      onClick={() => setFgDaybookShowLimit((n) => n + 50)}
                      className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-[#0F3460] text-xs font-bold cursor-pointer shadow-2xs transition"
                    >
                      Load 50 More
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}


      {/* =====================================================================
          TAB 4: FACTORY FLOOR -> MAIN FG GODOWN BATCH RECEIPTS
         ===================================================================== */}
      {subTab === 'batches' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                🏭 Factory Floor → Main Finished Goods Godown Batch Inward Gate
              </h3>
              <p className="text-xs text-slate-500">
                Completed production batches released by R&D / QC Lab into Main FG Godown storage.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openEntryFor('Nygra Plus Matic Liquid 5kg', 'in', 'PRODUCTION')}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              + Receive Production Batch into FG Stock
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Batch Work Order</th>
                  <th className="py-2.5 px-4">Finished Good Product</th>
                  <th className="py-2.5 px-4">Brand</th>
                  <th className="py-2.5 px-4 text-right">Target / Actual Yield</th>
                  <th className="py-2.5 px-4">Stage & QC Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {productionBatchesV2.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-extrabold">{b.batch_no}</td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">{b.product_name}</td>
                    <td className="py-2.5 px-4">{b.brand}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold">
                      {b.actual_yield || b.planned_qty || b.target_qty || 0} / {b.planned_qty || b.target_qty || 0} {b.output_uom || b.uom || 'Units'}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {b.current_stage} ({b.qc_status})
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {b.fg_stocked ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                          ✓ Stocked in FG
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openEntryFor(b.product_name, 'in', `PRODUCTION (${b.batch_no})`)}
                          className="px-2.5 py-1 rounded-lg bg-[#0F3460] text-white text-[11px] font-bold cursor-pointer"
                        >
                          + Post FG Receipt
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}


      {/* =====================================================================
          TAB 5: FINISHED GOODS DAMAGE & BREAKAGE AUDIT REGISTER
         ===================================================================== */}
      {subTab === 'damages' && (() => {
        const damagesFiltered = fgGodownData.damages.filter((d) => {
          const q = (dmgTableSearch || '').trim().toLowerCase();
          if (q) {
            const matchName = (d.i || '').toLowerCase().includes(q);
            const matchRef = (d.r || '').toLowerCase().includes(q);
            const matchLoc = (d.p || '').toLowerCase().includes(q);
            const matchCause = (d.c || '').toLowerCase().includes(q);
            if (!matchName && !matchRef && !matchLoc && !matchCause) return false;
          }
          if (dmgCauseFilter !== 'All') {
            if (!(d.c || '').toLowerCase().includes(dmgCauseFilter.toLowerCase())) return false;
          }
          return true;
        });

        return (
          <div className="space-y-4">
            {/* 4 KPI SUMMARY CARDS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                  <span>Damage Incidents</span>
                  <span className="p-1 rounded bg-rose-50 text-rose-600">
                    <ShieldAlert className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="text-2xl font-black text-slate-900 mt-1 font-mono">
                  {fgGodownData.damages.length}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Audited &amp; written off incidents
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-600 flex items-center justify-between">
                  <span>Net Units Deducted</span>
                  <span className="p-1 rounded bg-rose-50 text-rose-600">
                    <Package className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="text-2xl font-black text-rose-600 mt-1 font-mono">
                  −{fmtNum(fgGodownData.totDamagedUnits || fgGodownData.totDmg)}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Deducted from FG godown closing
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600 flex items-center justify-between">
                  <span>Master Cartons Lost</span>
                  <span className="p-1 rounded bg-amber-50 text-amber-600">
                    <Box className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="text-2xl font-black text-amber-700 mt-1 font-mono">
                  −{fmtNum(fgGodownData.totDamagedBoxes || 0)} <span className="text-xs font-normal text-slate-500">Boxes</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Equivalent corrugated outer cases
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700 flex items-center justify-between">
                  <span>Total Financial Loss</span>
                  <span className="p-1 rounded bg-rose-50 text-rose-700 font-mono text-[10px] font-bold">
                    ₹
                  </span>
                </div>
                <div className="text-2xl font-black text-rose-700 mt-1 font-mono">
                  ₹{fmtNum(fgGodownData.totDamagedLoss || 0)}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  CFO scrap &amp; breakage valuation
                </div>
              </div>
            </div>

            {/* MAIN REGISTER CARD */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-600" />
                    <span>Finished Goods Damage, Transit Breakage &amp; CFO Stock Audit Register ({fgGodownData.damages.length})</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    All logged FG damages are automatically deducted in real time from Net Closing Finished Goods Stock.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenDamageModal()}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Log FG Damage Incident</span>
                </button>
              </div>

              {/* SEARCH & CAUSE FILTER TOOLBAR */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
                <div className="relative flex-1 min-w-[240px] max-w-md">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="text"
                    value={dmgTableSearch}
                    onChange={(e) => setDmgTableSearch(e.target.value)}
                    placeholder="Search by SKU, incident ref, location, or cause..."
                    className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-xs font-medium focus:outline-hidden focus:border-[#0F3460] bg-white"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Cause Filter:</span>
                  <select
                    value={dmgCauseFilter}
                    onChange={(e) => setDmgCauseFilter(e.target.value)}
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

              {/* ENRICHED AUDIT TABLE */}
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
                    {damagesFiltered.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-400">
                          No damage records found matching filter criteria.
                        </td>
                      </tr>
                    ) : (
                      damagesFiltered.map((d, idx) => {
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
                              <span className="text-slate-700 font-medium text-[11px] block">
                                {d.t}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {d.s || 'Audited'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                              ₹{fmtNum(lossVal)}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className="text-slate-800 font-semibold block text-[11px]">
                                {d.by_user || 'Main Godown'}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {d.by_role || 'In-Charge'}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-center whitespace-nowrap">
                              {d._u && d.id && onDeleteGodownOp ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(`Revert and cancel damage record ${d.r || d.id} (−${d.q} units for ${d.i})? This will restore closing stock.`)) {
                                      onDeleteGodownOp(d.id);
                                      notify(`Reverted damage record ${d.r || d.id}. Stock restored.`);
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
          </div>
        );
      })()}

      {/* MODAL: 90% VIEWPORT SMART FINISHED GOODS MOVEMENT VOUCHER (+In / −Out / Adjustment / Damage) */}
      {entryModal.open && (() => {
        const selectedItemObj = fgGodownData.items.find((x) => x.n === entryModal.i) || fgGodownData.items[0];
        const packSz = resolvePcsPerBox(selectedItemObj);
        const hasBoxConversion = Boolean(packSz && packSz > 0);
        const unitRate = Number(selectedItemObj?.unitPrice || 165);
        const curStock = Number(selectedItemObj?.stock || 0);
        const curBoxStats = pcsToBoxStats(curStock, packSz);
        const curBoxes = curBoxStats.applicable ? curBoxStats.decimal : 0;
        const reorderLvl = Number(selectedItemObj?.lvl || 30);
        const sugReplenish = Number(selectedItemObj?.sug || 0);
        const enteredUnits = parseFloat(entryModal.q || 0) || 0;
        const enteredBoxStats = pcsToBoxStats(enteredUnits, packSz);
        const enteredBoxes = enteredBoxStats.applicable ? enteredBoxStats.decimal : 0;
        const isDeduct = entryModal.tp === 'out' || entryModal.tp === 'dmg';
        const isSingleInsufficient = entryModal.mode === 'single' && isDeduct && isNegativeStockDeduction(curStock, enteredUnits);
        const projectedStock =
          entryModal.tp === 'in'
            ? +(curStock + enteredUnits).toFixed(2)
            : +(curStock - enteredUnits).toFixed(2);
        const projectedBoxStats = pcsToBoxStats(Math.max(0, projectedStock), packSz);
        const projectedBoxes = projectedBoxStats.applicable ? projectedBoxStats.decimal : 0;
        const projectedStatus =
          projectedStock <= 0 ? 'Critical' : projectedStock <= reorderLvl ? 'Low Stock' : 'OK';
        const singleEstValue = Math.round(enteredUnits * unitRate);

        // Multi-SKU Voucher Aggregates & Guardrail Checks
        const multiSummary = entryModal.multiLines.reduce(
          (acc, line, idx) => {
            const item = fgGodownData.items.find((x) => x.n === line.i);
            const q = parseFloat(line.q || 0) || 0;
            const lPack = resolvePcsPerBox(item);
            const lPrice = Number(item?.unitPrice || 165);
            const lBoxes = lPack && lPack > 0 ? +(q / lPack).toFixed(2) : 0;
            if (line.i && q > 0) {
              acc.validCount += 1;
              acc.totalUnits += q;
              acc.totalBoxes += lBoxes;
              acc.totalValue += Math.round(q * lPrice);
              if (isDeduct && item && q > item.stock) {
                acc.overdrawnRows.push({ idx, name: line.i, avail: item.stock, req: q });
              }
            }
            return acc;
          },
          { validCount: 0, totalUnits: 0, totalBoxes: 0, totalValue: 0, overdrawnRows: [] }
        );

        const activeTotalUnits = entryModal.mode === 'single' ? enteredUnits : multiSummary.totalUnits;
        const activeTotalBoxes = entryModal.mode === 'single' ? enteredBoxes : +multiSummary.totalBoxes.toFixed(1);
        const activeEstValue = entryModal.mode === 'single' ? singleEstValue : multiSummary.totalValue;
        const VAN_BOX_CAPACITY = 150;
        const vanLoadPct = Math.min(100, Math.round((activeTotalBoxes / VAN_BOX_CAPACITY) * 100));

        const multiAggCheck = isDeduct
          ? validateAggregateDeductions(
            entryModal.multiLines
              .filter((l) => l.i && parseFloat(l.q || 0) > 0)
              .map((l) => {
                const item = fgGodownData.items.find((x) => x.n === l.i);
                return { key: l.i, label: l.i, available: item ? item.stock : 0, requested: parseFloat(l.q || 0) };
              })
          )
          : { valid: true, violations: [] };

        const canSubmit =
          entryModal.mode === 'single'
            ? Boolean(entryModal.i && enteredUnits > 0 && !isSingleInsufficient)
            : Boolean(multiSummary.validCount > 0 && multiSummary.overdrawnRows.length === 0 && multiAggCheck.valid);

        // Channel Groups & Filtered Channel Chips
        const channelGroups = ['All', ...new Set(channelCatalog.map((c) => c.group).filter(Boolean))];
        const visibleChannels =
          modalChannelGroup === 'All'
            ? channelCatalog
            : channelCatalog.filter((c) => c.group === modalChannelGroup);
        const selectedOpt = channelCatalog.find((c) => c.name === entryModal.p);
        const isVanExec = selectedOpt && (selectedOpt.group || '').toLowerCase().includes('van');
        const resolvedPartyLabel =
          entryModal.p === '__CUSTOM__'
            ? (entryModal.customParty || '').trim().toUpperCase() || 'Custom Party'
            : entryModal.p;

        // Modal Brand & Search Filtered SKUs
        const brandList = ['All', ...Object.keys(fgGodownData.byBrand)];
        const modalFilteredSkus = fgGodownData.items.filter((it) => {
          if (modalBrandFilter !== 'All' && it.c !== modalBrandFilter) return false;
          const q = modalSkuSearch.trim().toLowerCase();
          if (q && !it.n.toLowerCase().includes(q) && !it.c.toLowerCase().includes(q)) return false;
          return true;
        });

        // Recent Daybook History for Selected SKU (Duplicate Prevention Telemetry)
        const skuRecentTx = fgGodownData.tx.filter((t) => t.i === entryModal.i).slice(0, 5);

        // Stock Buffer Meter Percentage
        const bufferTarget = Math.max(reorderLvl * 2, 100);
        const curMeterPct = Math.min(100, Math.max(0, Math.round((curStock / bufferTarget) * 100)));
        const projMeterPct = Math.min(100, Math.max(0, Math.round((Math.max(0, projectedStock) / bufferTarget) * 100)));

        const setBoxPreset = (bxCount) => {
          if (!hasBoxConversion) return;
          const unitsVal = boxesToPcs(bxCount, packSz);
          setEntryModal((prev) => ({
            ...prev,
            boxes: String(bxCount),
            q: String(unitsVal),
            error: ''
          }));
        };

        const handleAutoFillLowSkus = () => {
          const lowSkus = fgGodownData.items
            .filter((it) => it.status === 'Critical' || it.status === 'Low Stock')
            .slice(0, 8);
          if (lowSkus.length === 0) return;
          setEntryModal((prev) => ({
            ...prev,
            tp: 'in',
            multiLines: lowSkus.map((it) => {
              const pk = resolvePcsPerBox(it);
              if (!pk) {
                const sugUnits = Math.max(it.sug || 25, 10);
                return { i: it.n, boxes: '', q: String(sugUnits) };
              }
              const sugUnits = Math.max(it.sug || pk * 5, pk);
              const sugBoxes = Math.max(1, Math.ceil(sugUnits / pk));
              return {
                i: it.n,
                boxes: String(sugBoxes),
                q: String(boxesToPcs(sugBoxes, pk))
              };
            }),
            error: ''
          }));
        };

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center z-50 p-3 sm:p-4">
            <form
              onSubmit={handleSaveEntry}
              className="bg-white rounded-2xl w-[96vw] sm:w-[92vw] h-[94dvh] sm:h-[90dvh] max-w-[1440px] max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200/90"
            >
              {/* ================================================================= */}
              {/* STICKY TOP MODAL HEADER BAR                                       */}
              {/* ================================================================= */}
              <div className="px-6 py-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
                    <Package className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                        {entryModal.tp === 'in'
                          ? entryModal.entrySubtype === 'inbound_return'
                            ? 'Post Inbound Return (+In) — Main Godown FG'
                            : entryModal.entrySubtype === 'adjustment_in'
                              ? 'Post Stock Inward Adjustment (+In) — Main Godown FG'
                              : 'Post Stock Inward / Receipt (+In) — Main Godown FG'
                          : entryModal.tp === 'dmg'
                            ? 'Post Damage / Breakage Deduction (−Dmg) — Main Godown FG'
                            : 'Post Dispatch / Sale Outward (−Out) — Main Godown FG'}
                      </h3>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-600 text-[10px] font-mono font-semibold">
                        {entryModal.r || 'AUTO-REF'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      Smart Finished Goods Ledger Engine · Bi-directional Carton/Unit sync, live stock reconciliation, and zero-overdraw protection.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {/* Single SKU vs Multi-SKU Voucher Mode Switcher */}
                  <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200/80 gap-1">
                    <button
                      type="button"
                      onClick={() => setEntryModal((p) => ({ ...p, mode: 'single', error: '' }))}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${entryModal.mode === 'single'
                        ? 'bg-[#0F3460] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      <Box className="w-3.5 h-3.5" />
                      <span>Single SKU</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEntryModal((p) => ({ ...p, mode: 'multi', error: '' }))}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${entryModal.mode === 'multi'
                        ? 'bg-[#0F3460] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>Multi-SKU Voucher ({entryModal.multiLines.length})</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEntryModal({ ...entryModal, open: false, error: '' })}
                    className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
                    title="Close Modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* ================================================================= */}
              {/* SCROLLABLE 2-PANE ENTERPRISE WORKSPACE (7 Cols Left + 5 Cols / 50% Right)*/}
              {/* ================================================================= */}
              <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 overflow-y-auto xl:overflow-hidden">
                {/* LEFT MAIN WORKSPACE */}
                <div className="xl:col-span-7 2xl:col-span-6 min-w-0 xl:overflow-y-auto p-6 space-y-5 bg-[#F8FAFC]/70">
                  {entryModal.error && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{entryModal.error}</span>
                    </div>
                  )}

                  {/* CARD 1: DYNAMIC MOVEMENT OPERATION & SEARCHABLE CHANNEL ROUTING */}
                  {(() => {
                    const OPERATION_DEFINITIONS = [
                      {
                        id: 'in',
                        title: 'Stock Inward / Receipt (+In)',
                        sub: 'Factory production receipt, branch/van return, or +adjustment',
                        badge: 'INWARD CREDIT (+IN)',
                        icon: ArrowDownLeft,
                        activeCls: 'border-emerald-300 bg-emerald-50/60',
                        iconCls: 'text-emerald-700 bg-emerald-100 border-emerald-200',
                        badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      },
                      {
                        id: 'out',
                        title: 'Dispatch / Sale Outward (−Out)',
                        sub: 'Outbound consignment to branches, sales vans & hypermarkets',
                        badge: 'OUTWARD DEBIT (−OUT)',
                        icon: ArrowUpRight,
                        activeCls: 'border-blue-300 bg-blue-50/60',
                        iconCls: 'text-[#0F3460] bg-blue-100 border-blue-200',
                        badgeCls: 'bg-blue-100 text-[#0F3460] border-blue-200'
                      },
                      {
                        id: 'dmg',
                        title: 'Damage / Breakage (−Dmg)',
                        sub: 'Transit crush, leakage, or write-off stock deduction',
                        badge: 'DAMAGE WRITE-OFF (−DMG)',
                        icon: AlertTriangle,
                        activeCls: 'border-rose-300 bg-rose-50/60',
                        iconCls: 'text-rose-600 bg-rose-100 border-rose-200',
                        badgeCls: 'bg-rose-100 text-rose-700 border-rose-200'
                      }
                    ];
                    const activeOp = OPERATION_DEFINITIONS.find((o) => o.id === entryModal.tp) || OPERATION_DEFINITIONS[1];
                    const ActiveOpIcon = activeOp.icon;

                    return (
                      <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-md bg-[#0F3460] text-white text-[11px] font-bold flex items-center justify-center">
                              1
                            </span>
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                              Movement Operation &amp; Channel Routing
                            </h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowOperationSwitcher((v) => !v)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3 text-[#0F3460]" />
                            <span>{showOperationSwitcher ? 'Keep Current Operation' : 'Change Operation'}</span>
                          </button>
                        </div>

                        {/* CONDITIONAL OPERATION MODE: Isolated Active Card vs On-Demand Switcher */}
                        {!showOperationSwitcher ? (
                          <div className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${activeOp.activeCls}`}>
                            <div className="flex items-start gap-3 min-w-0">
                              <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${activeOp.iconCls}`}>
                                <ActiveOpIcon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-extrabold text-slate-900">{activeOp.title}</span>
                                  <span className={`text-[9px] font-black px-2 py-0.5 rounded-full border uppercase tracking-wider ${activeOp.badgeCls}`}>
                                    {activeOp.badge}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-600 mt-0.5">{activeOp.sub}</p>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="text-[11px] font-semibold text-slate-500">
                              Select movement type to isolate its workflow options:
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              {OPERATION_DEFINITIONS.map((op) => {
                                const OpIcon = op.icon;
                                const active = entryModal.tp === op.id;
                                return (
                                  <button
                                    key={op.id}
                                    type="button"
                                    onClick={() => handleSelectMovementOperation(op.id)}
                                    className={`text-left p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${active
                                      ? `${op.activeCls} ring-2 ring-[#0F3460]/15`
                                      : 'border-slate-200 bg-white hover:bg-slate-50'
                                      }`}
                                  >
                                    <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${op.iconCls}`}>
                                      <OpIcon className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="text-xs font-bold text-slate-900 leading-tight">{op.title}</div>
                                      <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{op.sub}</div>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* CONDITIONAL WORKFLOW OPTIONS — STOCK INWARD (+In) ONLY */}
                        {entryModal.tp === 'in' && (
                          <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/80 space-y-2">
                            <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                              Stock Inward Workflow Type
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              {[
                                {
                                  id: 'production_inward',
                                  label: 'Production Inward',
                                  desc: 'Factory Floor → Main FG'
                                },
                                {
                                  id: 'inbound_return',
                                  label: 'Inbound Return',
                                  desc: 'Branch / Van → Main FG'
                                },
                                {
                                  id: 'adjustment_in',
                                  label: 'Stock Adjustment (+In)',
                                  desc: 'Opening / Audit Credit'
                                }
                              ].map((sub) => {
                                const isActiveSub = (entryModal.entrySubtype || 'production_inward') === sub.id;
                                return (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() => handleSelectMovementOperation('in', sub.id)}
                                    className={`px-3 py-2 rounded-lg border text-left transition-all cursor-pointer ${isActiveSub
                                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                                      : 'bg-white text-slate-700 border-emerald-200 hover:bg-emerald-50'
                                      }`}
                                  >
                                    <div className="text-[11px] font-bold leading-tight">{sub.label}</div>
                                    <div className={`text-[10px] mt-0.5 ${isActiveSub ? 'text-emerald-100' : 'text-slate-500'}`}>
                                      {sub.desc}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* ADVANCED SEARCHABLE & FILTERABLE DYNAMIC CHANNEL / STAFF / LEDGER PICKER */}
                        <DynamicChannelRoutingPicker
                          movementType={entryModal.tp}
                          inwardSubtype={entryModal.entrySubtype || 'production_inward'}
                          channelCatalog={channelCatalog}
                          selectedValue={entryModal.p}
                          customParty={entryModal.customParty}
                          onSelectChannel={(name) => handlePartySelectChange(name)}
                          onSelectCustomParty={(prefill = '') =>
                            setEntryModal((prev) => ({
                              ...prev,
                              p: '__CUSTOM__',
                              customParty: prefill || prev.customParty,
                              error: ''
                            }))
                          }
                          onCustomPartyChange={(val) =>
                            setEntryModal((prev) => ({ ...prev, customParty: val }))
                          }
                          onEditChannel={(opt) => openOptionEditor(opt)}
                        />

                        {/* Van Sales Executive / Channel Coordinator Context Strip (Contextual to active operation) */}
                        {selectedOpt && (selectedOpt.salesExecutive || selectedOpt.vehicleNo) && (
                          <div className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/90 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-start gap-2.5">
                              <Truck className="w-4 h-4 text-[#0F3460] shrink-0 mt-0.5" />
                              <div>
                                <div className="font-semibold text-slate-800">
                                  {isVanExec ? 'Van Sales Executive Sync' : 'Assigned Coordinator'}
                                  <span className="mx-1.5 text-slate-300">·</span>
                                  <span className="text-[#0F3460]">{selectedOpt.salesExecutive || 'Assigned'}</span>
                                  {selectedOpt.vehicleNo && (
                                    <>
                                      <span className="mx-1.5 text-slate-300">·</span>
                                      <span className="font-mono text-slate-700">{selectedOpt.vehicleNo}</span>
                                    </>
                                  )}
                                </div>
                                {isVanExec && (
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    {entryModal.tp === 'in'
                                      ? `Credits returned unload stock from ${selectedOpt.vehicleNo} into Main Godown FG (+In).`
                                      : entryModal.tp === 'dmg'
                                        ? `Records transit breakage / damage linked to ${selectedOpt.vehicleNo} (−Dmg).`
                                        : `Records outbound dispatch load for ${selectedOpt.vehicleNo} (−Out).`}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Voucher Metadata Grid (Date, Auto Reference, Production Batch No & Packing No) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Movement Date
                            </label>
                            <input
                              type="date"
                              value={entryModal.d}
                              onChange={(e) => setEntryModal({ ...entryModal, d: e.target.value })}
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#0F3460] focus:outline-none"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-[11px] font-semibold text-slate-600">
                                {entryModal.tp === 'in'
                                  ? 'Receipt / Batch / Return Ref'
                                  : entryModal.tp === 'dmg'
                                    ? 'Damage Incident Ref'
                                    : 'Voucher / Dispatch / IGDF Ref'}
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  setEntryModal((prev) => ({
                                    ...prev,
                                    r: `${getSmartRef(prev.p === '__CUSTOM__' ? prev.customParty : prev.p, prev.tp)}-${Date.now().toString().slice(-3)}`
                                  }))
                                }
                                className="text-[10px] font-semibold text-[#0F3460] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                title="Generate a fresh sequential reference code"
                              >
                                <RefreshCw className="w-2.5 h-2.5" /> Auto-Ref
                              </button>
                            </div>
                            <input
                              type="text"
                              value={entryModal.r}
                              onChange={(e) => setEntryModal({ ...entryModal, r: e.target.value })}
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono font-semibold text-slate-900 focus:border-[#0F3460] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Production Batch Number
                            </label>
                            <input
                              type="text"
                              list="fg-entry-batch-suggestions"
                              placeholder="e.g., BTH-20261209-101"
                              value={entryModal.production_batch_no || ''}
                              onChange={(e) => {
                                const val = e.target.value.toUpperCase();
                                setEntryModal((prev) => ({ ...prev, production_batch_no: val }));
                              }}
                              className="w-full rounded-lg border border-indigo-200 bg-indigo-50/30 focus:bg-white px-3 py-2 text-xs font-mono font-bold text-indigo-950 focus:border-[#0F3460] focus:outline-none"
                            />
                            <datalist id="fg-entry-batch-suggestions">
                              {Array.from(
                                new Set([
                                  ...(productionVouchers || []).map((v) => v.batch_no).filter(Boolean),
                                  ...(batches || []).map((b) => b.batch_no || b.batch_code).filter(Boolean)
                                ])
                              ).map((bno) => (
                                <option key={bno} value={bno} />
                              ))}
                            </datalist>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Packing Number
                            </label>
                            <input
                              type="text"
                              list="fg-entry-packing-suggestions"
                              placeholder="e.g., PKJ-20261209-201"
                              value={entryModal.packing_no || ''}
                              onChange={(e) => {
                                const val = e.target.value.toUpperCase();
                                const matchedJournal = (packingJournals || []).find(
                                  (j) => String(j.journal_no || '').toUpperCase() === val
                                );
                                setEntryModal((prev) => ({
                                  ...prev,
                                  packing_no: val,
                                  production_batch_no:
                                    matchedJournal?.batch_no && !prev.production_batch_no
                                      ? String(matchedJournal.batch_no).toUpperCase()
                                      : prev.production_batch_no
                                }));
                              }}
                              className="w-full rounded-lg border border-teal-200 bg-teal-50/30 focus:bg-white px-3 py-2 text-xs font-mono font-bold text-teal-950 focus:border-[#0F3460] focus:outline-none"
                            />
                            <datalist id="fg-entry-packing-suggestions">
                              {(packingJournals || []).map((j) => (
                                <option key={j.id || j.journal_no} value={j.journal_no}>
                                  {j.batch_no ? `${j.journal_no} · Batch ${j.batch_no}` : j.journal_no}
                                </option>
                              ))}
                            </datalist>
                          </div>
                        </div>

                        {/* IGDF Consignment Shortcut — Strictly visible ONLY for Dispatch / Sale Outward (−Out) */}
                        {entryModal.tp === 'out' && onNavigateNav && (
                          <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 text-slate-600 font-medium">
                              <FileText className="w-4 h-4 text-[#0F3460] shrink-0" />
                              <span>Need a printable official IGDF Waybill &amp; Consignment Sheet for this outward dispatch?</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setEntryModal((p) => ({ ...p, open: false }));
                                onNavigateNav('Despatch & Return');
                              }}
                              className="px-3 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0F3460] font-semibold text-[11px] cursor-pointer shrink-0 transition-colors"
                            >
                              Open Despatch &amp; Return →
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* =============================================================== */}
                  {/* CARD 2: SMART SKU SELECTOR + QUANTITY ENGINE (SINGLE OR MULTI)  */}
                  {/* =============================================================== */}
                  {entryModal.mode === 'single' ? (
                    <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-md bg-[#0F3460] text-white text-[11px] font-bold flex items-center justify-center">
                            2
                          </span>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                            Smart Finished Good SKU &amp; Quantity Calculator
                          </h4>
                        </div>
                        <span className="text-[11px] font-medium text-slate-500">
                          Brand → Category → SKU (Live Stock)
                        </span>
                      </div>

                      {/* 3-Step Hierarchical Picker: 1. Brand -> 2. Product Type (Dish, Matic, Bathroom...) -> 3. Filtered SKUs with Real-Time Stock */}
                      <HierarchicalFgSkuPicker
                        items={fgGodownData.items}
                        selectedSkuName={entryModal.i}
                        movementType={entryModal.tp}
                        onSelectSku={(skuName, itemMeta) => {
                          const pk = resolvePcsPerBox(itemMeta);
                          const curB = parseFloat(entryModal.boxes || 0);
                          setEntryModal((prev) => ({
                            ...prev,
                            i: skuName,
                            boxes: pk ? prev.boxes : '',
                            q: pk && curB > 0 ? String(boxesToPcs(curB, pk)) : prev.q,
                            error: ''
                          }));
                        }}
                      />

                      {/* 4-Tile Selected SKU Telemetry Strip */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Current Closing</div>
                          <div className="text-sm font-bold font-mono text-slate-900 mt-0.5">
                            {fmtNum(curStock)} <span className="text-[10px] font-medium text-slate-500">{selectedItemObj?.u}</span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {curBoxStats.applicable
                              ? `${curBoxStats.decimalLabel} Bx${curBoxStats.breakdownLabel ? ` (${curBoxStats.breakdownLabel})` : ''}`
                              : 'N/A (Bulk / Kg)'}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Pcs per Box</div>
                          <div className="text-sm font-bold font-mono text-[#0F3460] mt-0.5">
                            {hasBoxConversion ? (
                              <>
                                {packSz} <span className="text-[10px] font-medium text-slate-500">Pcs/Box</span>
                              </>
                            ) : (
                              <span className="text-slate-500">N/A (Bulk)</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">Brand: {selectedItemObj?.c}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Wholesale Rate</div>
                          <div className="text-sm font-bold font-mono text-slate-900 mt-0.5">
                            ₹{unitRate.toLocaleString('en-IN')} <span className="text-[10px] font-medium text-slate-500">/unit</span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {hasBoxConversion ? `₹${(unitRate * packSz).toLocaleString('en-IN')} / box` : 'Bulk rate'}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Stock Health</div>
                          <div className={`text-sm font-bold mt-0.5 ${selectedItemObj?.status === 'Critical'
                            ? 'text-rose-600'
                            : selectedItemObj?.status === 'Low Stock'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                            }`}>
                            {selectedItemObj?.status || 'OK'}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">Reorder Buffer: {reorderLvl}</div>
                        </div>
                      </div>

                      {/* Dual Synchronized Master Cartons <-> Total Units Converter */}
                      <div className="p-4 rounded-xl bg-slate-50/90 border border-slate-200/90 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                            <Calculator className="w-3.5 h-3.5 text-[#0F3460]" />
                            <span>Dual Box ↔ Pcs Auto-Converter</span>
                          </div>
                          <span className="text-[11px] font-mono font-semibold text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                            {hasBoxConversion ? `1 Box = ${packSz} Pcs` : 'Bulk SKU · Box Conversion N/A'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Quantity in Boxes
                            </label>
                            <div className="relative">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                disabled={!hasBoxConversion}
                                placeholder={hasBoxConversion ? 'Enter boxes (e.g. 10)' : 'N/A for Bulk SKU'}
                                value={hasBoxConversion ? entryModal.boxes : ''}
                                onChange={(e) => {
                                  if (!hasBoxConversion) return;
                                  const bx = e.target.value;
                                  const numBx = parseFloat(bx);
                                  setEntryModal({
                                    ...entryModal,
                                    boxes: bx,
                                    q: !Number.isNaN(numBx) && numBx > 0 ? String(boxesToPcs(numBx, packSz)) : '',
                                    error: ''
                                  });
                                }}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-16 text-sm font-mono font-bold text-[#0F3460] focus:border-[#0F3460] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                              />
                              <span className="absolute right-3 top-2.5 text-[11px] font-semibold text-slate-400">
                                {hasBoxConversion ? 'BOXES' : 'N/A'}
                              </span>
                            </div>
                            {hasBoxConversion && enteredBoxStats.breakdownLabel && (
                              <div className="text-[10px] font-semibold text-indigo-700 mt-1">
                                Loose breakdown: {enteredBoxStats.breakdownLabel}
                              </div>
                            )}
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Total Quantity (Pcs / {selectedItemObj?.u || 'Units'}) *
                            </label>
                            <div className="relative">
                              <input
                                type="number"
                                step="any"
                                min="0.001"
                                required
                                placeholder="Enter total pieces"
                                value={entryModal.q}
                                onChange={(e) => {
                                  const uVal = e.target.value;
                                  const numU = parseFloat(uVal);
                                  setEntryModal({
                                    ...entryModal,
                                    q: uVal,
                                    boxes: hasBoxConversion && !Number.isNaN(numU) && numU > 0 ? String(+(numU / packSz).toFixed(2)) : '',
                                    error: ''
                                  });
                                }}
                                className={`w-full rounded-lg border bg-white px-3.5 py-2.5 pr-20 text-sm font-mono font-bold focus:outline-none ${isSingleInsufficient
                                  ? 'border-rose-400 text-rose-700 focus:border-rose-500'
                                  : 'border-slate-300 text-slate-900 focus:border-[#0F3460]'
                                  }`}
                              />
                              <span className="absolute right-3 top-2.5 text-[11px] font-semibold text-slate-400 uppercase">
                                {selectedItemObj?.u || 'PCS'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Rapid Box Lot Presets + Smart Fill Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          {hasBoxConversion ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mr-0.5">
                                Quick Boxes:
                              </span>
                              {[1, 5, 10, 25, 50, 100].map((bx) => (
                                <button
                                  key={bx}
                                  type="button"
                                  onClick={() => setBoxPreset(bx)}
                                  className="px-2.5 py-1 rounded-md bg-white hover:bg-slate-100 border border-slate-200 hover:border-slate-300 text-[11px] font-mono font-semibold text-slate-700 transition-colors cursor-pointer"
                                >
                                  {bx} Bx
                                </button>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-500">Enter bulk weight/count directly in the right field.</span>
                          )}

                          <div className="flex items-center gap-1.5">
                            {isDeduct && curStock > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEntryModal((prev) => ({
                                    ...prev,
                                    q: String(curStock),
                                    boxes: hasBoxConversion ? String(+(curStock / packSz).toFixed(2)) : '',
                                    error: ''
                                  }))
                                }
                                className="px-2.5 py-1 rounded-md bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-semibold text-slate-800 cursor-pointer"
                              >
                                Fill Max Available ({fmtNum(curStock)})
                              </button>
                            )}
                            {entryModal.tp === 'in' && sugReplenish > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEntryModal((prev) => ({
                                    ...prev,
                                    q: String(sugReplenish),
                                    boxes: hasBoxConversion ? String(+(sugReplenish / packSz).toFixed(2)) : '',
                                    error: ''
                                  }))
                                }
                                className="px-2.5 py-1 rounded-md bg-[#0F3460]/10 hover:bg-[#0F3460]/15 border border-[#0F3460]/25 text-[11px] font-semibold text-[#0F3460] cursor-pointer"
                              >
                                Fill Suggested Replenish (+{fmtNum(sugReplenish)})
                              </button>
                            )}
                          </div>
                        </div>

                        {isSingleInsufficient && (
                          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                            <span>{NEGATIVE_STOCK_ERROR}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* ============================================================= */
                    /* MULTI-SKU VOUCHER SPREADSHEET BUILDER                         */
                    /* ============================================================= */
                    <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-md bg-[#0F3460] text-white text-[11px] font-bold flex items-center justify-center">
                            2
                          </span>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                            Multi-SKU Voucher Line Items ({entryModal.multiLines.length} Rows)
                          </h4>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleAutoFillLowSkus}
                            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            title="Automatically load Critical & Low Stock SKUs for production inward replenishment"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-[#0F3460]" />
                            <span>Auto-Fill Low Stock SKUs</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextSku =
                                fgGodownData.items.find(
                                  (it) => !entryModal.multiLines.some((l) => l.i === it.n)
                                ) || fgGodownData.items[0];
                              const pk = Number(nextSku?.packSize || 12);
                              setEntryModal((p) => ({
                                ...p,
                                multiLines: [
                                  ...p.multiLines,
                                  { i: nextSku.n, boxes: '5', q: String(pk * 5) }
                                ]
                              }));
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add SKU Row</span>
                          </button>
                        </div>
                      </div>

                      {/* Hierarchical Multi-SKU Quick-Add Picker: Brand -> Product Type -> Filtered SKUs with Real-Time Stock */}
                      <HierarchicalFgSkuPicker
                        items={fgGodownData.items}
                        movementType={entryModal.tp}
                        compact
                        multiAddMode
                        addedSkuNames={entryModal.multiLines.map((l) => l.i)}
                        maxListHeightClass="max-h-44"
                        onSelectSku={(skuName, itemMeta) => {
                          const pk = Number(itemMeta?.packSize || 12);
                          setEntryModal((p) => {
                            const existingIdx = p.multiLines.findIndex((l) => l.i === skuName);
                            if (existingIdx >= 0) {
                              const next = [...p.multiLines];
                              const curBx = parseFloat(next[existingIdx].boxes || 0) || 0;
                              const nextBx = curBx + 5;
                              next[existingIdx] = {
                                ...next[existingIdx],
                                boxes: String(nextBx),
                                q: String(+(nextBx * pk).toFixed(2))
                              };
                              return { ...p, multiLines: next, error: '' };
                            }
                            return {
                              ...p,
                              multiLines: [...p.multiLines, { i: skuName, boxes: '5', q: String(pk * 5) }],
                              error: ''
                            };
                          });
                        }}
                      />

                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              <th className="py-2.5 px-3 w-8">#</th>
                              <th className="py-2.5 px-3">Finished Good Product (Brand &amp; Live Stock)</th>
                              <th className="py-2.5 px-2.5 text-center w-20">Pack/Bx</th>
                              <th className="py-2.5 px-2.5 text-right w-24">Boxes</th>
                              <th className="py-2.5 px-2.5 text-right w-28">Total Units</th>
                              <th className="py-2.5 px-3 text-right w-28">Est. Value</th>
                              <th className="py-2.5 px-2 w-10 text-center"></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {entryModal.multiLines.map((line, idx) => {
                              const lineObj = fgGodownData.items.find((x) => x.n === line.i);
                              const lPack = resolvePcsPerBox(lineObj);
                              const lHasBox = Boolean(lPack && lPack > 0);
                              const lPrice = Number(lineObj?.unitPrice || 165);
                              const lQty = parseFloat(line.q || 0) || 0;
                              const lOverdrawn = isDeduct && lineObj && lQty > lineObj.stock;
                              return (
                                <tr key={idx} className={lOverdrawn ? 'bg-rose-50/70' : 'hover:bg-slate-50/60'}>
                                  <td className="py-2.5 px-3 font-mono font-semibold text-slate-400">
                                    {idx + 1}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <select
                                      value={line.i}
                                      onChange={(e) => {
                                        const picked = fgGodownData.items.find((x) => x.n === e.target.value);
                                        const newPk = resolvePcsPerBox(picked);
                                        const curBx = parseFloat(line.boxes || 0);
                                        const next = [...entryModal.multiLines];
                                        next[idx] = {
                                          ...line,
                                          i: e.target.value,
                                          boxes: newPk ? line.boxes : '',
                                          q: newPk && curBx > 0 ? String(boxesToPcs(curBx, newPk)) : line.q
                                        };
                                        setEntryModal({ ...entryModal, multiLines: next, error: '' });
                                      }}
                                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#0F3460] focus:outline-none"
                                    >
                                      {fgGodownData.items.map((it) => (
                                        <option key={it.n} value={it.n}>
                                          [{it.c}] {it.n} (Avail: {fmtNum(it.stock)} {it.u})
                                        </option>
                                      ))}
                                    </select>
                                    {lOverdrawn && (
                                      <div className="text-[10px] font-semibold text-rose-600 mt-1">
                                        Exceeds available stock ({fmtNum(lineObj.stock)} {lineObj.u})
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-center font-mono text-slate-500 whitespace-nowrap">
                                    {lHasBox ? `${lPack}/bx` : 'N/A'}
                                  </td>
                                  <td className="py-2.5 px-2.5">
                                    <input
                                      type="number"
                                      step="any"
                                      min="0"
                                      disabled={!lHasBox}
                                      placeholder={lHasBox ? 'Boxes' : 'N/A'}
                                      value={lHasBox ? line.boxes : ''}
                                      onChange={(e) => {
                                        if (!lHasBox) return;
                                        const bx = e.target.value;
                                        const numBx = parseFloat(bx);
                                        const next = [...entryModal.multiLines];
                                        next[idx] = {
                                          ...line,
                                          boxes: bx,
                                          q: !Number.isNaN(numBx) && numBx > 0 ? String(boxesToPcs(numBx, lPack)) : ''
                                        };
                                        setEntryModal({ ...entryModal, multiLines: next, error: '' });
                                      }}
                                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-right text-[#0F3460] focus:border-[#0F3460] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                                    />
                                  </td>
                                  <td className="py-2.5 px-2.5">
                                    <input
                                      type="number"
                                      step="any"
                                      min="0"
                                      placeholder="Pcs"
                                      value={line.q}
                                      onChange={(e) => {
                                        const uVal = e.target.value;
                                        const numU = parseFloat(uVal);
                                        const next = [...entryModal.multiLines];
                                        next[idx] = {
                                          ...line,
                                          q: uVal,
                                          boxes: lHasBox && !Number.isNaN(numU) && numU > 0 ? String(+(numU / lPack).toFixed(2)) : ''
                                        };
                                        setEntryModal({ ...entryModal, multiLines: next, error: '' });
                                      }}
                                      className={`w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-right focus:outline-none ${lOverdrawn
                                        ? 'border-rose-400 text-rose-700'
                                        : 'border-slate-200 text-slate-900 focus:border-[#0F3460]'
                                        }`}
                                    />
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-700">
                                    ₹{Math.round(lQty * lPrice).toLocaleString('en-IN')}
                                  </td>
                                  <td className="py-2.5 px-2 text-center">
                                    {entryModal.multiLines.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEntryModal((p) => ({
                                            ...p,
                                            multiLines: p.multiLines.filter((_, i) => i !== idx)
                                          }))
                                        }
                                        className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                        title="Remove line"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                              <td colSpan={3} className="py-2.5 px-3 text-xs">
                                Voucher Totals ({multiSummary.validCount} Active SKUs)
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono text-[#0F3460]">
                                {fmtNum(multiSummary.totalBoxes, 1)} Bx
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono">
                                {fmtNum(multiSummary.totalUnits)} u
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-emerald-700">
                                ₹{multiSummary.totalValue.toLocaleString('en-IN')}
                              </td>
                              <td />
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* CARD 3: REMARKS & AUDIT NOTES */}
                  <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        3. Remarks, Vehicle / Driver / Shift Notes (Optional)
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {['Shift #1 Production', 'Vehicle Inspected OK', 'Branch Return Verified', 'Audit Cycle Adjustment'].map((note) => (
                          <button
                            key={note}
                            type="button"
                            onClick={() => setEntryModal((p) => ({ ...p, remarks: note }))}
                            className="px-2 py-0.5 rounded-md bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[10px] font-medium text-slate-600 cursor-pointer"
                          >
                            + {note}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="text"
                      placeholder="e.g., Vehicle KL73F6761, Driver Mahendran, Batch #634, QC Seal Verified..."
                      value={entryModal.remarks || ''}
                      onChange={(e) => setEntryModal({ ...entryModal, remarks: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#0F3460] focus:outline-none"
                    />
                  </div>
                </div>

                {/* =============================================================== */}
                {/* RIGHT SIDEBAR: LIVE RECONCILIATION & TELEMETRY INSPECTOR PANEL CONTAINER */}
                {/* =============================================================== */}
                <div className="inspector-panel-container xl:col-span-5 2xl:col-span-6 w-full max-w-[800px] 2xl:max-w-[50vw] flex-1 flex-grow min-w-0 border-t xl:border-t-0 xl:border-l border-slate-200 bg-white xl:overflow-y-auto p-6 space-y-5">
                  {/* 1. LIVE STOCK RECONCILIATION PANEL */}
                  <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3.5">
                    <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <Scale className="w-3.5 h-3.5 text-[#0F3460]" />
                        <span>Live Stock Reconciliation</span>
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${entryModal.tp === 'in'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : entryModal.tp === 'dmg'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-blue-50 text-[#0F3460] border border-blue-200'
                        }`}>
                        {entryModal.tp === 'in' ? '+Inward' : entryModal.tp === 'dmg' ? '−Damage' : '−Outward'}
                      </span>
                    </div>

                    {entryModal.mode === 'single' ? (
                      <>
                        <div className="space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">Selected Product</span>
                            <span className="font-bold text-slate-900 text-right max-w-[190px] truncate" title={selectedItemObj?.n}>
                              {selectedItemObj?.n}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">Current Closing</span>
                            <span className="font-mono font-bold text-slate-800">
                              {fmtNum(curStock)} {selectedItemObj?.u} ({curBoxes} Bx)
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">Movement Delta</span>
                            <span className={`font-mono font-bold ${entryModal.tp === 'in' ? 'text-emerald-700' : 'text-rose-600'
                              }`}>
                              {entryModal.tp === 'in' ? '+' : '−'}{fmtNum(enteredUnits)} {selectedItemObj?.u} ({enteredBoxes} Bx)
                            </span>
                          </div>
                        </div>

                        <div className={`p-3 rounded-xl border ${isSingleInsufficient
                          ? 'bg-rose-50 border-rose-200'
                          : 'bg-white border-slate-200'
                          }`}>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-600">Projected Closing Stock</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${projectedStatus === 'Critical'
                              ? 'bg-rose-100 text-rose-700'
                              : projectedStatus === 'Low Stock'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                              }`}>
                              {projectedStatus}
                            </span>
                          </div>
                          <div className={`text-xl font-bold font-mono mt-1 ${isSingleInsufficient ? 'text-rose-700' : 'text-[#0F3460]'
                            }`}>
                            {fmtNum(projectedStock)} <span className="text-xs font-medium text-slate-500">{selectedItemObj?.u}</span>
                            <span className="text-xs font-semibold text-slate-400 ml-2">({projectedBoxes} Boxes)</span>
                          </div>

                          {/* Visual Buffer Meter */}
                          <div className="mt-2.5 space-y-1">
                            <div className="flex justify-between text-[10px] text-slate-500">
                              <span>Buffer Gauge (Min: {reorderLvl})</span>
                              <span>{curMeterPct}% → {projMeterPct}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${projectedStatus === 'Critical'
                                  ? 'bg-rose-500'
                                  : projectedStatus === 'Low Stock'
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-600'
                                  }`}
                                style={{ width: `${projMeterPct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      /* Multi-SKU Reconciliation Summary */
                      <div className="space-y-2.5 text-xs">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                            <div className="text-[10px] font-semibold uppercase text-slate-400">Active SKUs</div>
                            <div className="text-lg font-bold text-slate-900 mt-0.5">{multiSummary.validCount}</div>
                          </div>
                          <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                            <div className="text-[10px] font-semibold uppercase text-slate-400">Total Cartons</div>
                            <div className="text-lg font-bold font-mono text-[#0F3460] mt-0.5">{fmtNum(multiSummary.totalBoxes, 1)} Bx</div>
                          </div>
                        </div>
                        <div className="p-3 rounded-lg bg-white border border-slate-200 flex items-center justify-between">
                          <span className="text-slate-600 font-semibold">Total Movement Units</span>
                          <span className="font-mono font-bold text-slate-900">
                            {entryModal.tp === 'in' ? '+' : '−'}{fmtNum(multiSummary.totalUnits)} units
                          </span>
                        </div>
                        <div className={`p-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-2 ${multiSummary.overdrawnRows.length > 0
                          ? 'bg-rose-50 border-rose-200 text-rose-700'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          }`}>
                          {multiSummary.overdrawnRows.length > 0 ? (
                            <>
                              <AlertTriangle className="w-4 h-4 shrink-0" />
                              <span>{multiSummary.overdrawnRows.length} row(s) exceed available Main FG stock.</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>All {multiSummary.validCount} SKU line(s) pass stock availability checks.</span>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 2. COMMERCIAL VALUATION & VAN LOAD CAPACITY GAUGE */}
                  <div className="rounded-xl border border-slate-200/90 p-4 space-y-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-[#0F3460]" />
                      <span>Valuation &amp; Fleet Load Intelligence</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-semibold uppercase text-slate-500">Est. Voucher Value</div>
                        <div className="text-base font-bold font-mono text-slate-900 mt-0.5">
                          ₹{activeEstValue.toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-semibold uppercase text-slate-500">Target Channel</div>
                        <div className="text-xs font-bold text-[#0F3460] mt-1 truncate" title={resolvedPartyLabel}>
                          {resolvedPartyLabel}
                        </div>
                      </div>
                    </div>

                    {/* Standard 150-Box Van Capacity Meter */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-slate-600">Standard Van Load ({VAN_BOX_CAPACITY} Bx Cap)</span>
                        <span className="font-mono font-bold text-slate-800">
                          {activeTotalBoxes} / {VAN_BOX_CAPACITY} Bx ({vanLoadPct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden border border-slate-200/60">
                        <div
                          className={`h-full rounded-full transition-all ${vanLoadPct > 90 ? 'bg-amber-500' : 'bg-[#0F3460]'
                            }`}
                          style={{ width: `${vanLoadPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Posting Authority Audit Block */}
                    <div className="pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
                      <div className="flex justify-between">
                        <span>Posted By</span>
                        <strong className="text-slate-700 font-semibold">{currentUser?.full_name || 'Main Godown Staff'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Authorization Role</span>
                        <span className="text-slate-600">{currentUser?.role_title || 'Godown Custodian'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Posting Date</span>
                        <span className="font-mono text-slate-700">{entryModal.d}</span>
                      </div>
                    </div>
                  </div>

                  {/* 3. RECENT SKU DAYBOOK HISTORY (DUPLICATE GUARD) */}
                  <div className="rounded-xl border border-slate-200/90 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 text-[#0F3460]" />
                        <span>Recent SKU History</span>
                      </span>
                      <span className="text-[10px] font-medium text-slate-400">Last {skuRecentTx.length} entries</span>
                    </div>

                    {skuRecentTx.length === 0 ? (
                      <div className="text-xs text-slate-400 py-3 text-center bg-slate-50 rounded-lg border border-slate-100">
                        No prior daybook movements recorded for this SKU.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-100 rounded-lg overflow-hidden">
                        {skuRecentTx.map((t, idx) => {
                          const isIn = Number(t.n || 0) > 0;
                          return (
                            <div key={t.id || idx} className="px-3 py-2 bg-white hover:bg-slate-50/70 flex items-center justify-between gap-2 text-[11px]">
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-800 truncate">{t.p || 'INTERNAL'}</div>
                                <div className="text-[10px] text-slate-400 font-mono truncate">
                                  {t.d} · {t.r || 'Ledger'}
                                </div>
                              </div>
                              <span className={`font-mono font-bold shrink-0 px-2 py-0.5 rounded-md ${isIn
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-800'
                                }`}>
                                {isIn ? `+${fmtNum(t.n)}` : `−${fmtNum(t.o)}`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* ================================================================= */}
              {/* STICKY BOTTOM FOOTER ACTION BAR                                   */}
              {/* ================================================================= */}
              <div className="px-6 py-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 text-xs">
                  {canSubmit ? (
                    <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Ready to post{' '}
                        <strong className="text-slate-900 font-mono">
                          {entryModal.tp === 'in' ? '+' : '−'}{fmtNum(activeTotalUnits)} units ({activeTotalBoxes} Boxes)
                        </strong>{' '}
                        via <strong className="text-slate-900">{resolvedPartyLabel}</strong> · Syncs live to SQLite FG Ledger.
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-slate-500 font-medium">
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      <span className={isSingleInsufficient || multiSummary.overdrawnRows.length > 0 || !multiAggCheck.valid ? 'text-rose-700 font-bold' : ''}>
                        {isSingleInsufficient || multiSummary.overdrawnRows.length > 0 || !multiAggCheck.valid
                          ? NEGATIVE_STOCK_ERROR
                          : 'Enter a valid quantity in Cartons or Units to post movement.'}
                      </span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEntryModal({ ...entryModal, open: false, error: '' })}
                    className="px-4 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-slate-300 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className={`px-5 py-2 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors ${!canSubmit
                      ? 'bg-slate-300 cursor-not-allowed'
                      : entryModal.tp === 'dmg'
                        ? 'bg-rose-600 hover:bg-rose-700 cursor-pointer'
                        : 'bg-[#0F3460] hover:bg-[#0B2545] cursor-pointer'
                      }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {entryModal.mode === 'multi'
                        ? `Post Multi-SKU Voucher (${multiSummary.validCount} SKUs)`
                        : entryModal.tp === 'in'
                          ? `Post Stock Inward${enteredUnits > 0 ? ` (+${fmtNum(enteredUnits)})` : ''}`
                          : entryModal.tp === 'dmg'
                            ? `Log FG Damage${enteredUnits > 0 ? ` (−${fmtNum(enteredUnits)})` : ''}`
                            : `Post Dispatch Outward${enteredUnits > 0 ? ` (−${fmtNum(enteredUnits)})` : ''}`}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        );
      })()}

      {/* =====================================================================
          MODAL: 90% VIEWPORT ADVANCE SMART FINISHED GOODS DAMAGE & BREAKAGE AUDIT VOUCHER
         ===================================================================== */}
      {dmgModal.open && (() => {
        const selectedItemObj = fgGodownData.items.find((x) => x.n === dmgModal.i) || fgGodownData.items[0];
        const packSz = Number(selectedItemObj?.packSize || 12);
        const unitRate = Number(selectedItemObj?.unitPrice || 165);
        const curStock = Number(selectedItemObj?.stock || 0);
        const curBoxes = packSz > 0 ? +(curStock / packSz).toFixed(1) : 0;
        const reorderLvl = Number(selectedItemObj?.lvl || 30);

        const enteredUnits = parseFloat(dmgModal.q || 0) || 0;
        const enteredBoxes = packSz > 0 ? +(enteredUnits / packSz).toFixed(2) : 0;
        const isSingleOverdrawn = dmgModal.mode === 'single' && isNegativeStockDeduction(curStock, enteredUnits);
        const singleLossValue = Math.round(enteredUnits * unitRate);

        const projectedStock = +(curStock - enteredUnits).toFixed(2);
        const projectedBoxes = packSz > 0 ? +(Math.max(0, projectedStock) / packSz).toFixed(1) : 0;
        const projectedStatus = projectedStock <= 0 ? 'Critical' : projectedStock <= reorderLvl ? 'Low Stock' : 'Healthy';

        // Multi-SKU Aggregates
        const multiSummary = dmgModal.multiLines.reduce(
          (acc, line, idx) => {
            const item = fgGodownData.items.find((x) => x.n === line.i);
            const q = parseFloat(line.q || 0) || 0;
            const lPack = Number(item?.packSize || 12);
            const lPrice = Number(item?.unitPrice || 165);
            const lBoxes = lPack > 0 ? +(q / lPack).toFixed(2) : 0;
            if (line.i && q > 0) {
              acc.validCount += 1;
              acc.totalUnits += q;
              acc.totalBoxes += lBoxes;
              acc.totalLoss += Math.round(q * lPrice);
              if (item && q > item.stock) {
                acc.overdrawnRows.push({ idx, name: line.i, avail: item.stock, req: q });
              }
            }
            return acc;
          },
          { validCount: 0, totalUnits: 0, totalBoxes: 0, totalLoss: 0, overdrawnRows: [] }
        );

        const activeTotalUnits = dmgModal.mode === 'single' ? enteredUnits : multiSummary.totalUnits;
        const activeTotalBoxes = dmgModal.mode === 'single' ? enteredBoxes : +multiSummary.totalBoxes.toFixed(1);
        const activeTotalLoss = dmgModal.mode === 'single' ? singleLossValue : multiSummary.totalLoss;

        const dmgMultiAggCheck = validateAggregateDeductions(
          dmgModal.multiLines
            .filter((l) => l.i && parseFloat(l.q || 0) > 0)
            .map((l) => {
              const item = fgGodownData.items.find((x) => x.n === l.i);
              return { key: l.i, label: l.i, available: item ? item.stock : 0, requested: parseFloat(l.q || 0) };
            })
        );

        const canSubmit =
          dmgModal.mode === 'single'
            ? Boolean(dmgModal.i && enteredUnits > 0 && !isSingleOverdrawn && dmgModal.inspectionConfirmed)
            : Boolean(multiSummary.validCount > 0 && multiSummary.overdrawnRows.length === 0 && dmgMultiAggCheck.valid && dmgModal.inspectionConfirmed);

        const CAUSE_TAXONOMY = [
          { id: 'TRANSIT_LEAK', label: 'In-Transit Leakage & Bottle Puncturing', icon: '🚚', desc: 'Seal rupture or bottle burst during lorry transport' },
          { id: 'STACK_CRUSH', label: 'In-Storage Stacking Collapse / Carton Crush', icon: '📦', desc: 'Corrugated 3-ply carton crushed under pallet load' },
          { id: 'CAP_BREACH', label: 'Seal, Induction Wad or Cap Breach', icon: '🧴', desc: 'Defective induction seal or loose pull-push cap' },
          { id: 'LABEL_DEFECT', label: 'Torn, Smudged or Defective Labeling', icon: '🏷️', desc: 'Moisture peeled sticker or missing barcode batch info' },
          { id: 'FACTORY_DEFECT', label: 'Factory Fill Underfill / Contamination', icon: '🏭', desc: 'Sub-volume fill or particulate foreign material' },
          { id: 'HANDLING_DROP', label: 'Loading / Unloading Physical Drop & Shatter', icon: '💥', desc: 'Forklift or manual porter handling drop on floor' },
          { id: 'WEATHER_WATER', label: 'Warehouse Moisture / Monsoon Seepage', icon: '🌧️', desc: 'Rain water intrusion causing carton softness & mold' },
          { id: 'EXPIRY_DEGRADE', label: 'Batch Expiry / Chemical Degradation', icon: '⏳', desc: 'Phase separation, discoloration or expired shelf life' }
        ];

        const DISPOSITION_STRATEGIES = [
          { id: '100% Complete Scrap & Write-off', label: '100% Scrap & Complete Write-Off', color: 'rose', desc: 'Zero recovery. Deduct 100% from physical stock & book to CFO Scrap Loss ledger.' },
          { id: 'Salvage & Re-pack Intact Bottles', label: 'Salvage & Repack Intact Units', color: 'amber', desc: 'Intact bottles saved into fresh outer cartons. Only physically broken units deducted.' },
          { id: 'Return to Factory Floor for Reprocessing', label: 'Return to Wayanad Plant Floor', color: 'blue', desc: 'Pump usable chemical liquid back into factory reactor vessel for re-compounding.' },
          { id: 'Secondary Clearance / Institutional Scrap Sale', label: 'Secondary Clearance Outlet', color: 'violet', desc: 'Liquidation at steep discount to secondary institutional buyers (B-grade).' },
          { id: 'Insurance Surveyor Quarantine Hold', label: 'Insurance Quarantine Bay Hold', color: 'emerald', desc: 'Segregate damaged stock in locked quarantine bay pending insurance surveyor inspection.' }
        ];

        const GODOWN_LOCATIONS = [
          'Main Wayanad Central Godown',
          'Malappuram Regional Godown',
          'Calicut Transit Depot',
          'Kottayam Hub',
          'Route Delivery Van (In-Transit)',
          'Factory Floor Packing Line',
          '__CUSTOM__'
        ];

        const brandList = ['All', ...Object.keys(fgGodownData.byBrand)];
        const modalFilteredSkus = fgGodownData.items.filter((it) => {
          if (dmgModal.brandFilter !== 'All' && it.c !== dmgModal.brandFilter) return false;
          const q = (dmgModal.skuSearch || '').trim().toLowerCase();
          if (q && !it.n.toLowerCase().includes(q) && !it.c.toLowerCase().includes(q)) return false;
          return true;
        });

        const setBoxPreset = (bxCount) => {
          const unitsVal = +(bxCount * packSz).toFixed(2);
          setDmgModal((prev) => ({
            ...prev,
            boxes: String(bxCount),
            q: String(unitsVal),
            error: ''
          }));
        };

        const resolvedLocationLabel = dmgModal.p === '__CUSTOM__' ? (dmgModal.customLoc || 'Custom Location').trim() : dmgModal.p;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
            <form
              onSubmit={handleSaveDamage}
              className="w-[96vw] sm:w-[92vw] h-[94dvh] sm:h-[90dvh] max-w-[1440px] bg-white rounded-2xl border border-slate-200/90 shadow-2xl flex flex-col overflow-hidden"
            >
              {/* STICKY TOP HEADER BAR */}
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
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-semibold">
                        {dmgModal.severity} Priority
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      Smart Loss &amp; Scrap Audit Engine · Bi-directional Carton/Unit sync, Root Cause failure taxonomy, CFO scrap valuation, and stock reconciliation.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {/* Single SKU vs Multi-SKU Switcher */}
                  <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200/80 gap-1">
                    <button
                      type="button"
                      onClick={() => setDmgModal((p) => ({ ...p, mode: 'single', error: '' }))}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${dmgModal.mode === 'single'
                        ? 'bg-[#0F3460] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      <Box className="w-3.5 h-3.5" />
                      <span>Single SKU</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDmgModal((p) => ({ ...p, mode: 'multi', error: '' }))}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${dmgModal.mode === 'multi'
                        ? 'bg-[#0F3460] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>Multi-SKU Incident ({dmgModal.multiLines.length})</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDmgModal((p) => ({ ...p, open: false, error: '' }))}
                    className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
                    title="Close Modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 2-PANE WORKSPACE: LEFT (7 COLS) + RIGHT INSPECTOR (5 COLS / UP TO 50%) */}
              <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 overflow-y-auto xl:overflow-hidden">
                {/* LEFT MAIN WORKSPACE */}
                <div className="xl:col-span-7 2xl:col-span-6 min-w-0 xl:overflow-y-auto p-6 space-y-5 bg-[#F8FAFC]/70">
                  {dmgModal.error && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{dmgModal.error}</span>
                    </div>
                  )}

                  {/* SECTION 1: INCIDENT ORIGIN & CHECKPOINT METADATA */}
                  <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5 text-[#0F3460]" />
                        <span>1. Incident Checkpoint &amp; Tracking Reference</span>
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        Ref: {dmgModal.r}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Incident Date
                        </label>
                        <input
                          type="date"
                          value={dmgModal.d}
                          onChange={(e) => setDmgModal({ ...dmgModal, d: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium focus:outline-hidden focus:border-[#0F3460] bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Inspection Location / Godown
                        </label>
                        <select
                          value={dmgModal.p}
                          onChange={(e) => setDmgModal({ ...dmgModal, p: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium focus:outline-hidden focus:border-[#0F3460] bg-white"
                        >
                          {GODOWN_LOCATIONS.map((loc) => (
                            <option key={loc} value={loc}>
                              {loc === '__CUSTOM__' ? '➕ Other / Custom Location...' : loc}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Vehicle / Lorry / Consignment Ref
                        </label>
                        <input
                          type="text"
                          value={dmgModal.vehicleRef}
                          onChange={(e) => setDmgModal({ ...dmgModal, vehicleRef: e.target.value })}
                          placeholder="e.g. KL-11-BH-9821 or IGDF-2026-1109"
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium focus:outline-hidden focus:border-[#0F3460] bg-white"
                        />
                      </div>
                    </div>

                    {dmgModal.p === '__CUSTOM__' && (
                      <div className="pt-2 border-t border-slate-100">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Specify Custom Location / Transporter Details
                        </label>
                        <input
                          type="text"
                          value={dmgModal.customLoc}
                          onChange={(e) => setDmgModal({ ...dmgModal, customLoc: e.target.value })}
                          placeholder="e.g. National Highway 766 Transit Accident Dock"
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium focus:outline-hidden focus:border-[#0F3460] bg-white"
                        />
                      </div>
                    )}
                  </div>

                  {/* SECTION 2: FAILURE ROOT CAUSE CLASSIFICATION TAXONOMY */}
                  <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1.5">
                        <AlertOctagon className="w-3.5 h-3.5 text-rose-600" />
                        <span>2. Failure Root Cause Classification (ISO &amp; QA Audit Taxonomy)</span>
                      </span>
                      <span className="text-[10px] font-medium text-slate-400">Select one root cause</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {CAUSE_TAXONOMY.map((cause) => {
                        const isSelected = dmgModal.c === cause.label;
                        return (
                          <div
                            key={cause.id}
                            onClick={() => setDmgModal({ ...dmgModal, c: cause.label })}
                            className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${isSelected
                              ? 'bg-rose-50/70 border-rose-300 ring-1 ring-rose-300 shadow-2xs'
                              : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/70'
                              }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="text-base leading-none shrink-0">{cause.icon}</span>
                              <div className="min-w-0">
                                <p className={`text-xs font-bold leading-tight ${isSelected ? 'text-rose-900' : 'text-slate-800'}`}>
                                  {cause.label}
                                </p>
                                <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                                  {cause.desc}
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* SECTION 3: SKU SELECTION & SMART CALCULATOR (SINGLE OR MULTI) */}
                  {dmgModal.mode === 'single' ? (
                    <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-[#0F3460]" />
                          <span>3. Finished Good SKU Selection &amp; Damage Calculator</span>
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400">
                          Brand → Category → SKU (Live Stock)
                        </span>
                      </div>

                      {/* Hierarchical Brand -> Product Type -> Filtered SKU Picker with Real-Time Current Stock */}
                      <HierarchicalFgSkuPicker
                        items={fgGodownData.items}
                        selectedSkuName={dmgModal.i}
                        movementType="dmg"
                        compact
                        maxListHeightClass="max-h-48"
                        onSelectSku={(newSku, itObj) => {
                          const pSz = Number(itObj?.packSize || 12);
                          setDmgModal((prev) => ({
                            ...prev,
                            i: newSku,
                            boxes: '1',
                            q: String(pSz),
                            error: ''
                          }));
                        }}
                      />

                      {/* Selected SKU Telemetry Banner */}
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center font-bold text-xs text-[#0F3460]">
                            {selectedItemObj?.c?.slice(0, 2) || 'FG'}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900">{selectedItemObj?.n}</p>
                            <p className="text-[11px] text-slate-500">
                              Brand: <strong>{selectedItemObj?.c}</strong> · Standard Pack: <strong>{packSz} units/box</strong> · Price: <strong>₹{unitRate}/unit</strong>
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-500">Current Godown Stock:</span>
                          <span className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                            {fmtNum(curStock)} units ({curBoxes} Boxes)
                          </span>
                        </div>
                      </div>

                      {/* Bi-Directional Carton & Unit Calculator */}
                      <div className="p-4 rounded-xl bg-gradient-to-r from-rose-50/50 via-white to-amber-50/40 border border-rose-200/80 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
                            <Calculator className="w-4 h-4 text-rose-600" />
                            <span>Bi-Directional Damaged Quantity Calculator</span>
                          </span>
                          <span className="text-[11px] font-mono font-bold text-rose-700">
                            1 Master Carton = {packSz} Units
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Damaged Master Cartons (Boxes)
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              value={dmgModal.boxes || ''}
                              onChange={(e) => {
                                const bx = parseFloat(e.target.value) || 0;
                                const unitsVal = +(bx * packSz).toFixed(2);
                                setDmgModal({
                                  ...dmgModal,
                                  boxes: e.target.value,
                                  q: String(unitsVal),
                                  error: ''
                                });
                              }}
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold font-mono focus:outline-hidden focus:border-rose-500 bg-white"
                              placeholder="0"
                            />
                            <p className="text-[10px] text-slate-500 mt-1">
                              Enter full damaged boxes to auto-calculate units.
                            </p>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Damaged Individual Units / Bottles
                            </label>
                            <input
                              type="number"
                              step="1"
                              min="0"
                              value={dmgModal.q || ''}
                              onChange={(e) => {
                                const u = parseFloat(e.target.value) || 0;
                                const bxVal = packSz > 0 ? +(u / packSz).toFixed(2) : 0;
                                setDmgModal({
                                  ...dmgModal,
                                  q: e.target.value,
                                  boxes: String(bxVal),
                                  error: ''
                                });
                              }}
                              className={`w-full rounded-lg border px-3 py-2 text-sm font-bold font-mono focus:outline-hidden bg-white ${isSingleOverdrawn
                                ? 'border-rose-500 text-rose-600 ring-1 ring-rose-500'
                                : 'border-slate-300 focus:border-rose-500'
                                }`}
                              placeholder="0"
                            />
                            <p className="text-[10px] text-slate-500 mt-1">
                              Or type exact bottle count for partial carton damage.
                            </p>
                          </div>
                        </div>

                        {/* Quick Presets */}
                        <div className="pt-2 border-t border-rose-100 flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">
                            Quick Presets:
                          </span>
                          <button
                            type="button"
                            onClick={() => setBoxPreset(1)}
                            className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-rose-300 text-slate-700 hover:text-rose-700 text-xs font-semibold cursor-pointer transition-colors"
                          >
                            +1 Box ({packSz} u)
                          </button>
                          <button
                            type="button"
                            onClick={() => setBoxPreset(2)}
                            className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-rose-300 text-slate-700 hover:text-rose-700 text-xs font-semibold cursor-pointer transition-colors"
                          >
                            +2 Boxes ({packSz * 2} u)
                          </button>
                          <button
                            type="button"
                            onClick={() => setBoxPreset(5)}
                            className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-rose-300 text-slate-700 hover:text-rose-700 text-xs font-semibold cursor-pointer transition-colors"
                          >
                            +5 Boxes ({packSz * 5} u)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const newQ = Math.min(curStock, enteredUnits + 6);
                              const bxVal = packSz > 0 ? +(newQ / packSz).toFixed(2) : 0;
                              setDmgModal({ ...dmgModal, q: String(newQ), boxes: String(bxVal), error: '' });
                            }}
                            className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-rose-300 text-slate-700 hover:text-rose-700 text-xs font-semibold cursor-pointer transition-colors"
                          >
                            +6 Loose Bottles
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const bxVal = packSz > 0 ? +(curStock / packSz).toFixed(2) : 0;
                              setDmgModal({ ...dmgModal, q: String(curStock), boxes: String(bxVal), error: '' });
                            }}
                            className="px-2.5 py-1 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold cursor-pointer hover:bg-rose-100 transition-colors ml-auto"
                          >
                            Total Godown Stock ({fmtNum(curStock)} u)
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* MULTI-SKU CONSIGNMENT SPILL MODE */
                    <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs space-y-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1.5">
                          <ClipboardList className="w-3.5 h-3.5 text-[#0F3460]" />
                          <span>3. Multi-SKU Incident Manifest ({dmgModal.multiLines.length} Items)</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const firstItem = fgGodownData.items[0]?.n || '';
                            const itObj = fgGodownData.items[0];
                            const pk = Number(itObj?.packSize || 12);
                            setDmgModal((prev) => ({
                              ...prev,
                              multiLines: [...prev.multiLines, { i: firstItem, boxes: '1', q: String(pk) }]
                            }));
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#0F3460] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Item</span>
                        </button>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                            <tr>
                              <th className="py-2 px-3">Product Name</th>
                              <th className="py-2 px-3 text-right">Available</th>
                              <th className="py-2 px-3 text-right w-24">Boxes</th>
                              <th className="py-2 px-3 text-right w-24">Units</th>
                              <th className="py-2 px-3 text-right">Unit Rate</th>
                              <th className="py-2 px-3 text-right">Loss (₹)</th>
                              <th className="py-2 px-2 text-center w-10"></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dmgModal.multiLines.map((row, idx) => {
                              const it = fgGodownData.items.find((x) => x.n === row.i);
                              const pk = Number(it?.packSize || 12);
                              const rate = Number(it?.unitPrice || 165);
                              const qVal = parseFloat(row.q || 0) || 0;
                              const isOver = it && qVal > it.stock;
                              const rowLoss = Math.round(qVal * rate);

                              return (
                                <tr key={idx} className={isOver ? 'bg-rose-50/50' : ''}>
                                  <td className="py-2 px-3">
                                    <select
                                      value={row.i}
                                      onChange={(e) => {
                                        const newName = e.target.value;
                                        const nIt = fgGodownData.items.find((x) => x.n === newName);
                                        const nPk = Number(nIt?.packSize || 12);
                                        const updated = [...dmgModal.multiLines];
                                        updated[idx] = { i: newName, boxes: '1', q: String(nPk) };
                                        setDmgModal({ ...dmgModal, multiLines: updated, error: '' });
                                      }}
                                      className="w-full rounded border border-slate-200 px-2 py-1 text-xs bg-white"
                                    >
                                      {fgGodownData.items.map((itOpt) => (
                                        <option key={itOpt.n} value={itOpt.n}>
                                          {itOpt.n}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono font-medium text-slate-600">
                                    {fmtNum(it?.stock || 0)}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    <input
                                      type="number"
                                      step="0.1"
                                      min="0"
                                      value={row.boxes || ''}
                                      onChange={(e) => {
                                        const bx = parseFloat(e.target.value) || 0;
                                        const u = +(bx * pk).toFixed(2);
                                        const updated = [...dmgModal.multiLines];
                                        updated[idx] = { ...updated[idx], boxes: e.target.value, q: String(u) };
                                        setDmgModal({ ...dmgModal, multiLines: updated, error: '' });
                                      }}
                                      className="w-20 rounded border border-slate-200 px-2 py-1 text-xs text-right font-mono bg-white"
                                      placeholder="0"
                                    />
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    <input
                                      type="number"
                                      step="1"
                                      min="0"
                                      value={row.q || ''}
                                      onChange={(e) => {
                                        const u = parseFloat(e.target.value) || 0;
                                        const bx = pk > 0 ? +(u / pk).toFixed(2) : 0;
                                        const updated = [...dmgModal.multiLines];
                                        updated[idx] = { ...updated[idx], q: e.target.value, boxes: String(bx) };
                                        setDmgModal({ ...dmgModal, multiLines: updated, error: '' });
                                      }}
                                      className={`w-20 rounded border px-2 py-1 text-xs text-right font-mono bg-white ${isOver ? 'border-rose-500 text-rose-600 font-bold' : 'border-slate-200'
                                        }`}
                                      placeholder="0"
                                    />
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono text-slate-500">
                                    ₹{rate}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono font-bold text-rose-600">
                                    ₹{fmtNum(rowLoss)}
                                  </td>
                                  <td className="py-2 px-2 text-center">
                                    {dmgModal.multiLines.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const updated = dmgModal.multiLines.filter((_, i) => i !== idx);
                                          setDmgModal({ ...dmgModal, multiLines: updated, error: '' });
                                        }}
                                        className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* SECTION 4: REMEDIATION & STOCK DISPOSITION STRATEGY */}
                  <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1.5">
                      <Scale className="w-3.5 h-3.5 text-[#0F3460]" />
                      <span>4. Remediation &amp; Stock Disposition Strategy</span>
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {DISPOSITION_STRATEGIES.map((disp) => {
                        const isSelected = dmgModal.t === disp.id;
                        return (
                          <div
                            key={disp.id}
                            onClick={() => setDmgModal({ ...dmgModal, t: disp.id })}
                            className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${isSelected
                              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                              : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/70 text-slate-800'
                              }`}
                          >
                            <p className="text-xs font-bold leading-tight">{disp.label}</p>
                            <p className={`text-[10px] mt-1 leading-snug ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                              {disp.desc}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* SECTION 5: PHYSICAL INSPECTION NOTES & AUDIT SIGN-OFF */}
                  <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#0F3460]" />
                      <span>5. Physical Inspection Observations &amp; Verification</span>
                    </span>

                    <textarea
                      rows={2}
                      value={dmgModal.notes}
                      onChange={(e) => setDmgModal({ ...dmgModal, notes: e.target.value })}
                      placeholder="Add detailed surveyor notes, e.g. 'Outer 3-ply corrugated box crushed on lower pallet during transit over bumpy ghat road. 12 bottles ruptured at nozzle.'"
                      className="w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:border-[#0F3460] bg-white resize-none"
                    />

                    <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={dmgModal.inspectionConfirmed}
                        onChange={(e) => setDmgModal({ ...dmgModal, inspectionConfirmed: e.target.checked })}
                        className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                      />
                      <span className="text-xs text-slate-600">
                        I confirm physical inspection of damaged finished goods and authorize this inventory deduction in accordance with <strong>Nygra Quality Control &amp; Store Management Policy</strong>.
                      </span>
                    </label>
                  </div>
                </div>

                {/* RIGHT TELEMETRY & GUARDRAIL INSPECTOR PANEL CONTAINER (5 COLS / UP TO 50%) */}
                <div className="inspector-panel-container xl:col-span-5 2xl:col-span-6 w-full max-w-[800px] 2xl:max-w-[50vw] flex-1 flex-grow min-w-0 xl:overflow-y-auto p-6 space-y-4 bg-white border-t xl:border-t-0 xl:border-l border-slate-200">
                  {/* CARD 1: FINANCIAL LOSS VALUATION */}
                  <div className="p-4 rounded-xl bg-gradient-to-br from-rose-50 via-rose-50/40 to-white border border-rose-200/80 shadow-2xs space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                        Total Financial Scrap Loss
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-200/60 text-rose-900 font-mono">
                        CFO Write-Off
                      </span>
                    </div>

                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-black text-rose-700 font-mono tracking-tight">
                        ₹{fmtNum(activeTotalLoss)}
                      </span>
                      <span className="text-xs text-rose-600 font-semibold">INR</span>
                    </div>

                    <div className="pt-2 border-t border-rose-100 grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <span className="text-slate-500 block">Total Units Lost:</span>
                        <span className="font-bold font-mono text-slate-800">
                          −{fmtNum(activeTotalUnits)} Units
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Master Cartons:</span>
                        <span className="font-bold font-mono text-slate-800">
                          −{fmtNum(activeTotalBoxes)} Boxes
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* CARD 2: BEFORE & AFTER STOCK RECONCILIATION */}
                  {dmgModal.mode === 'single' && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Godown Stock Reconciliation
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${projectedStatus === 'Critical'
                          ? 'bg-rose-100 text-rose-700 border border-rose-200'
                          : projectedStatus === 'Low Stock'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          }`}>
                          Projected: {projectedStatus}
                        </span>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
                          <span className="text-slate-600">Current Godown Closing:</span>
                          <span className="font-mono font-bold text-slate-800">
                            {fmtNum(curStock)} units ({curBoxes} bx)
                          </span>
                        </div>

                        <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
                          <span className="text-rose-600 font-medium">Damaged Deduction:</span>
                          <span className="font-mono font-bold text-rose-600">
                            −{fmtNum(enteredUnits)} units ({enteredBoxes} bx)
                          </span>
                        </div>

                        <div className="flex justify-between items-center py-1 pt-1.5 font-bold">
                          <span className="text-slate-900">Projected Net Stock:</span>
                          <span className={`font-mono text-sm ${projectedStock <= 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                            {fmtNum(Math.max(0, projectedStock))} units ({projectedBoxes} bx)
                          </span>
                        </div>
                      </div>

                      {/* Overdraw Warning Guardrail */}
                      {isSingleOverdrawn && (
                        <div className="p-3 rounded-lg bg-rose-100 border border-rose-300 text-rose-900 text-xs font-bold flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <span>{NEGATIVE_STOCK_ERROR}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Multi-SKU Overdraw Notice */}
                  {dmgModal.mode === 'multi' && multiSummary.overdrawnRows.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold space-y-1">
                      <div className="flex items-center gap-1.5 text-rose-700 font-bold">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>Insufficient Stock on {multiSummary.overdrawnRows.length} Line(s)</span>
                      </div>
                      <ul className="list-disc list-inside text-[11px] space-y-0.5 pt-1 text-rose-800">
                        {multiSummary.overdrawnRows.map((r) => (
                          <li key={r.idx}>
                            {r.name}: Entered {r.req} u, Avail {r.avail} u
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* CARD 3: AUDIT TRAIL & ATTRIBUTION */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 shadow-2xs space-y-2 text-xs">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      Audit Chain of Custody
                    </span>
                    <div className="space-y-1.5 text-[11px] text-slate-600">
                      <div className="flex justify-between">
                        <span>Incident Ref:</span>
                        <span className="font-mono font-bold text-slate-800">{dmgModal.r}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Logged By:</span>
                        <span className="font-semibold text-slate-800">{currentUser?.full_name || 'Anandakrishnan P.'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Role Authorization:</span>
                        <span className="font-semibold text-slate-800">{currentUser?.role_title || 'Main Godown In-Charge'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Target Ledger:</span>
                        <span className="font-semibold text-[#0F3460]">Main FG Closing Register</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* STICKY BOTTOM ACTION FOOTER BAR */}
              <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  {canSubmit ? (
                    <span className="inline-flex items-center gap-1.5 text-slate-800 font-medium">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Ready to deduct{' '}
                        <strong className="text-rose-700">
                          −{fmtNum(activeTotalUnits)} units ({activeTotalBoxes} Boxes · ₹{fmtNum(activeTotalLoss)})
                        </strong>{' '}
                        at <strong className="text-slate-900">{resolvedLocationLabel}</strong>.
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-slate-500 font-medium">
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      <span className={isSingleOverdrawn || multiSummary.overdrawnRows.length > 0 || !dmgMultiAggCheck.valid ? 'text-rose-700 font-bold' : ''}>
                        {isSingleOverdrawn || multiSummary.overdrawnRows.length > 0 || !dmgMultiAggCheck.valid
                          ? NEGATIVE_STOCK_ERROR
                          : !dmgModal.inspectionConfirmed
                            ? 'Please confirm the physical inspection checkbox to proceed.'
                            : 'Enter a valid damaged quantity in Boxes or Units.'}
                      </span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setDmgModal({ ...dmgModal, open: false, error: '' })}
                    className="px-4 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-200/90 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className={`px-5 py-2 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors ${!canSubmit
                      ? 'bg-slate-300 cursor-not-allowed'
                      : 'bg-rose-600 hover:bg-rose-700 active:scale-98 cursor-pointer'
                      }`}
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>
                      {dmgModal.mode === 'multi'
                        ? `Record Multi-SKU Damage (−${fmtNum(activeTotalUnits)} Units)`
                        : `Record FG Damage Incident${enteredUnits > 0 ? ` (−${fmtNum(enteredUnits)} Units)` : ''}`}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        );
      })()}

      {/* MODAL: CHRONOLOGICAL RUNNING BALANCE LEDGER */}
      {ledgerModal.open && ledgerData && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-4 sm:p-6 w-full max-w-3xl max-h-[85dvh] overflow-y-auto space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  📖 Finished Goods Running Balance Ledger — {ledgerData.item.n}
                </h3>
                <p className="text-xs text-slate-500">
                  Brand: {ledgerData.item.c} • Opening: {fmtNum(ledgerData.item.o)} {ledgerData.item.u} • Net Closing:{' '}
                  <strong>
                    {fmtNum(ledgerData.item.stock)} {ledgerData.item.u} ({ledgerData.item.boxes} Boxes)
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLedgerModal({ open: false, itemName: '' })}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Channel / Branch / Party</th>
                    <th className="py-2 px-3">Batch / Ref</th>
                    <th className="py-2 px-3 text-right">+ In</th>
                    <th className="py-2 px-3 text-right">− Out</th>
                    <th className="py-2 px-3 text-right">Running Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledgerData.ledgerRows.map((r, i) => (
                    <tr key={i}>
                      <td className="py-2 px-3 font-mono">{r.d || 'undated'}</td>
                      <td className="py-2 px-3 font-semibold">{r.p || '—'}</td>
                      <td className="py-2 px-3 font-mono text-slate-500">
                        {(r.production_batch_no || r.packing_no) && (
                          <div className="flex flex-wrap items-center gap-1 mb-0.5">
                            {r.production_batch_no && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono font-bold text-[10px]">
                                Batch: {r.production_batch_no}
                              </span>
                            )}
                            {r.packing_no && (
                              <span className="px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 font-mono font-bold text-[10px]">
                                Pack: {r.packing_no}
                              </span>
                            )}
                          </div>
                        )}
                        <div>{r.r || '—'}</div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-emerald-700">
                        {r.n > 0 ? `+${fmtNum(r.n)}` : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-amber-700">
                        {r.o > 0 ? `−${fmtNum(r.o)}` : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-extrabold">
                        {fmtNum(r.bal)} {ledgerData.item.u}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}


      {/* ADVANCED SMART COMMAND HUB: EDIT / RENAME / ADD DESTINATION CHANNELS, VAN SALES FLEET & LEDGERS */}
      <ChannelAndVanFleetManagerModal
        open={optionManagerModal.open}
        initialOption={optionManagerModal.initialOption}
        channelCatalog={channelCatalog}
        vans={vans}
        godownOps={godownOps}
        fgDaybook={FG_DAYBOOK}
        currentUser={currentUser}
        onClose={() => setOptionManagerModal((p) => ({ ...p, open: false }))}
        onRefresh={onRefresh}
      />


      {/* =====================================================================
          MASTER CATALOG MODAL: BRANDS, PRODUCTS & CARTON BOX PACKING CONFIG
         ===================================================================== */}

      {/* =====================================================================
          PRODUCT ADD / EDIT SUB-MODAL (PROMINENT CARTON BOX PIECES PACKING)
         ===================================================================== */}
      {productFormModal.open && (
        <div className="fixed inset-0 z-60 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-950 via-slate-900 to-indigo-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-400/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
                  <Box className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-black">
                    {productFormModal.isEdit ? '✏️ Edit Finished Goods Product & Carton Pack' : '✨ Add New Finished Goods Product'}
                  </h4>
                  <p className="text-[11px] text-slate-300">Configure SKU details and standard carton packing count</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProductFormModal((p) => ({ ...p, open: false }))}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveProduct} className="p-5 space-y-3.5">
              {productFormModal.error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{productFormModal.error}</span>
                </div>
              )}

              {/* Product SKU Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Product SKU Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Nygra Toilet Cleaner Combo 500ml x 2"
                  value={productFormModal.name}
                  onChange={(e) => setProductFormModal({ ...productFormModal, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-400 focus:outline-none"
                />
              </div>

              {/* Brand and Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Brand <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={productFormModal.brand}
                    onChange={(e) => setProductFormModal({ ...productFormModal, brand: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-400 focus:outline-none"
                  >
                    {catalogBrandsList.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.code} ({b.name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Product Category</label>
                  <select
                    value={productFormModal.category}
                    onChange={(e) => setProductFormModal({ ...productFormModal, category: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-400 focus:outline-none"
                  >
                    <option value="Toilet Cleaner">Toilet Cleaner</option>
                    <option value="Floor Cleaner">Floor Cleaner</option>
                    <option value="Dishwash Gel">Dishwash Gel</option>
                    <option value="Glass Cleaner">Glass Cleaner</option>
                    <option value="Liquid Detergent">Liquid Detergent</option>
                    <option value="Laundry Detergent Powder">Laundry Detergent Powder</option>
                    <option value="Hand Wash">Hand Wash</option>
                    <option value="Surface Disinfectant">Surface Disinfectant</option>
                    <option value="PET 5KG Can">PET 5KG Can</option>
                    <option value="Bulk Industrial Drum">Bulk Industrial Drum</option>
                    <option value="General">General Care</option>
                  </select>
                </div>
              </div>

              {/* Unit of Measure and Opening Stock */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Unit of Measure (UOM)</label>
                  <select
                    value={productFormModal.uom}
                    onChange={(e) => setProductFormModal({ ...productFormModal, uom: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                  >
                    <option value="combo psc">combo psc (Twin / Duo Pack)</option>
                    <option value="pcs">pcs (Single Bottle / Pouch)</option>
                    <option value="can">can (Canister 5KG)</option>
                    <option value="jar">jar</option>
                    <option value="drum">drum (Industrial Barrel)</option>
                    <option value="ltr">ltr</option>
                    <option value="kg">kg</option>
                    <option value="bag">bag</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Opening Stock (units)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={productFormModal.opening_stock}
                    onChange={(e) => setProductFormModal({ ...productFormModal, opening_stock: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold font-mono"
                  />
                </div>
              </div>

              {/* ⭐ PROMINENT PCS PER BOX (pcs_per_box) CONVERSION SECTION ⭐ */}
              <div className="bg-gradient-to-br from-indigo-50/90 via-sky-50/40 to-slate-50 border-2 border-indigo-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-indigo-950 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-indigo-600" />
                    <span>Pcs per Box (pcs_per_box) Conversion</span>
                  </label>
                  <span className="text-[10px] font-extrabold text-indigo-700 bg-white px-2 py-0.5 rounded-full border border-indigo-200 shadow-2xs">
                    Main FG &amp; Sub-Godown Sync
                  </span>
                </div>
                <p className="text-[11px] text-indigo-900/80 leading-relaxed">
                  Enter how many pieces or combo units fit in <strong>1 Box</strong> (leave blank or choose <strong>N/A (Bulk)</strong> for Bulk / Kg / Pet 5Kg items).
                  The ERP auto-calculates <code>Box = Pcs ÷ pcs_per_box</code> across Main FG and all Sub-Godowns.
                </p>
                <div className="flex items-center gap-3">
                  <div className="relative flex-1">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="N/A (Bulk / No Box)"
                      value={productFormModal.carton_packing}
                      onChange={(e) => {
                        const v = e.target.value;
                        setProductFormModal({
                          ...productFormModal,
                          carton_packing: v === '' ? '' : Math.max(0, parseInt(v, 10) || 0)
                        });
                      }}
                      className="w-full rounded-xl border-2 border-indigo-300 bg-white px-3 py-2 text-base font-black text-indigo-950 font-mono text-center focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                    />
                    <span className="absolute right-3 top-2.5 text-xs font-bold text-indigo-500 pointer-events-none">
                      {Number(productFormModal.carton_packing) > 0 ? 'Pcs / Box' : 'N/A (Bulk)'}
                    </span>
                  </div>
                </div>
                {/* Presets matching standard product conversions */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold text-slate-500">Standard Presets:</span>
                  <button
                    type="button"
                    onClick={() => setProductFormModal({ ...productFormModal, carton_packing: '' })}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-black cursor-pointer border transition-colors ${!Number(productFormModal.carton_packing)
                      ? 'bg-slate-800 text-white border-slate-800 shadow-2xs'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                      }`}
                  >
                    N/A (Bulk)
                  </button>
                  {[4, 6, 10, 12, 18, 20, 24, 30, 36, 50].map((ps) => (
                    <button
                      key={ps}
                      type="button"
                      onClick={() => setProductFormModal({ ...productFormModal, carton_packing: ps })}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-black cursor-pointer border transition-colors ${Number(productFormModal.carton_packing) === ps
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                        }`}
                    >
                      {ps} / bx
                    </button>
                  ))}
                </div>
                {/* Dynamic calculation preview (division-by-zero safe) */}
                <div className="bg-white/95 rounded-xl p-2.5 border border-indigo-100 flex items-center justify-between text-xs font-bold text-indigo-950 shadow-2xs">
                  {Number(productFormModal.carton_packing) > 0 ? (
                    <>
                      <span className="flex items-center gap-1">
                        <span>📦 1 Box</span>
                        <span className="text-indigo-600">=</span>
                        <span className="font-mono text-indigo-700">{productFormModal.carton_packing} Pcs</span>
                      </span>
                      <span className="text-[11px] text-slate-500 font-normal">
                        e.g. 120 Pcs = {pcsToBoxStats(120, Number(productFormModal.carton_packing)).decimalLabel} Bx
                        {pcsToBoxStats(120, Number(productFormModal.carton_packing)).breakdownLabel
                          ? ` (${pcsToBoxStats(120, Number(productFormModal.carton_packing)).breakdownLabel})`
                          : ''}
                      </span>
                    </>
                  ) : (
                    <span className="text-[11px] text-slate-600 font-medium">
                      Bulk / Kg SKU — Box columns will display <strong>N/A</strong> (no box conversion).
                    </span>
                  )}
                </div>
              </div>

              {/* Wholesale Price & Reorder Level */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Wholesale Unit Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={productFormModal.unit_price}
                    onChange={(e) => setProductFormModal({ ...productFormModal, unit_price: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Reorder Alert Level (units)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={productFormModal.reorder_level}
                    onChange={(e) => setProductFormModal({ ...productFormModal, reorder_level: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold font-mono"
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setProductFormModal((p) => ({ ...p, open: false }))}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={productFormModal.saving}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {productFormModal.saving
                      ? 'Saving...'
                      : productFormModal.isEdit
                        ? 'Save Product & Carton Pack'
                        : 'Create Product'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* =====================================================================
          BRAND ADD / EDIT SUB-MODAL
         ===================================================================== */}
      {brandFormModal.open && (
        <div className="fixed inset-0 z-60 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-indigo-950 via-slate-900 to-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-400">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-black">
                    {brandFormModal.isEdit ? '✏️ Edit Commercial Brand' : '✨ Add New Commercial Brand'}
                  </h4>
                  <p className="text-[11px] text-slate-300">Set brand code identifier and marketing category</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBrandFormModal((p) => ({ ...p, open: false }))}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveBrand} className="p-5 space-y-3.5">
              {brandFormModal.error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{brandFormModal.error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Brand Code (Uppercase Identifier) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., AURA, CLEANEX, ECOCARE"
                  value={brandFormModal.code}
                  onChange={(e) => setBrandFormModal({ ...brandFormModal, code: e.target.value.toUpperCase() })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-black text-slate-900 focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  Used as the brand badge across stock registers and inventory transactions.
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Brand Display Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., AURA Luxury Fragrance Series"
                  value={brandFormModal.name}
                  onChange={(e) => setBrandFormModal({ ...brandFormModal, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Description / Product Line Focus
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g., Premium hospitality, air care, and specialty cleaning solutions..."
                  value={brandFormModal.description}
                  onChange={(e) => setBrandFormModal({ ...brandFormModal, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                />
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBrandFormModal((p) => ({ ...p, open: false }))}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={brandFormModal.saving}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{brandFormModal.saving ? 'Saving...' : brandFormModal.isEdit ? 'Save Brand' : 'Create Brand'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* Critical Stock Threshold Modal (RBAC + Automatic Audit Trail) */}
      <ThresholdEditModal
        isOpen={Boolean(thresholdModalItem)}
        onClose={() => setThresholdModalItem(null)}
        item={thresholdModalItem}
        currentUser={currentUser}
        onSaveThreshold={async (payload) => {
          const res = await onSaveStockThreshold(payload);
          if (!res?.error) {
            setBannerMsg(
              `Updated critical threshold for "${payload.item_name}" (Crit ≤ ${payload.critical_limit}, Healthy > ${payload.reorder_limit}) — Recorded to Audit Trail.`
            );
            setTimeout(() => setBannerMsg(''), 5000);
          }
          return res;
        }}
      />
    </div>
  );
}

export default FactoryAndGodownView;
