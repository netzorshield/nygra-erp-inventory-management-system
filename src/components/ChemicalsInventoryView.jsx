import React, { useState, useMemo, useEffect } from 'react';
import {
  FlaskConical,
  Search,
  Plus,
  Download,
  ShoppingCart,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Trash2,
  ShieldCheck,
  FileText,
  Sparkles,
  X,
  LayoutGrid,
  TrendingUp,
  Droplets,
  Flame,
  Shield,
  Clock,
  ArrowRight,
  ArrowUpRight,
  ArrowDownLeft,
  Package,
  Layers,
  Edit2,
  Pencil,
  Sliders,
  Check,
  RotateCcw,
  Tag,
  Info,
  Scale,
  Workflow,
  Boxes,
  Building2,
  Maximize2,
  Lock,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  getUserThresholdPermissions,
  buildThresholdMap,
  getItemThreshold,
  classifyStockStatus,
  getStatusBadgeClasses,
  ThresholdEditModal
} from './CriticalStockControlModal.jsx';
import { SmartChemicalPurchaseOrderModal } from './SmartChemicalPurchaseOrderModal.jsx';
import { ChemicalVendorsAndPosView } from './ChemicalVendorsAndPosView.jsx';
import { NEGATIVE_STOCK_ERROR, isNegativeStockDeduction } from '../utils/stockValidation.js';
import { ChemicalManagerDashboardView } from './ChemicalManagerDashboardView.jsx';
import { RestrictedVendorDirectoryView } from './RestrictedVendorDirectoryView.jsx';
import { IngredientsReorderView } from './IngredientsReorderView.jsx';
import { ExtraIssuedMaterialsSection } from './ExtraIssuedMaterialsSection.jsx';
import { ProductionVoucherInlinePanel } from './IssuedVouchersReadOnlyView.jsx';
import { canAccessReadOnlyIssuedVouchers } from '../utils/productionPlannerRbac.js';
import { getStoreProcurementRestriction, canAccessVendorDirectory, canExportCsv } from '../utils/granularPermissions.js';
import { downloadCsvChunked } from '../utils/secureExportUtils.js';
import {
  CHEMICAL_MASTER_ITEMS,
  CHEMICAL_VENDORS,
  CH_DAYBOOK,
  CH_VENDORS,
  CH_POS,
  AUTHORIZED_CENTRAL_GODOWN_ROLES
} from '../data/nygraGodownRegistersData.js';
import { CH_ITEMS_FULL } from '../data/nygraFullWorkbookData.js';
import { computeCanonicalInventory, buildErpSmartGraph } from '../utils/erpSmartEngine.js';
import { apiFetch, apiUrl, subscribeErpEvents } from '../utils/apiClient.js';

const fmtNum = (v, dec = 2) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '0';
  const n = Number(v);
  const safeMax = Math.max(0, Math.min(20, Math.floor(Number(dec ?? 2) || 0)));
  if (safeMax === 0 || Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: Math.min(1, safeMax), maximumFractionDigits: safeMax });
};

const normName = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const getDeterministicBwo = (name) => {
  let hash = 0;
  for (let i = 0; i < (name || '').length; i++) {
    hash = (hash << 5) - hash + name.charCodeAt(i);
    hash |= 0;
  }
  return `BWO-2026-${1100 + (Math.abs(hash) % 89)}`;
};

const hashString = (s) => {
  let hash = 0;
  for (let i = 0; i < (s || '').length; i++) {
    hash = (hash << 5) - hash + s.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
};

const downloadCsv = (filename, rows) => {
  downloadCsvChunked(filename, rows);
};

export function ChemicalsInventoryView({
  chemicalCatalog = [],
  chemicalVendors = [],
  ingredientPurchaseRequests = [],
  packingCatalog = [],
  fgCatalog = [],
  productMasterProfiles = [],
  godownOps = [],
  grns = [],
  productionFormulas = [],
  productionBatchesV2 = [],
  productionVouchers = [],
  extraMaterialIssues = [],
  stockThresholds = [],
  onSaveStockThreshold,
  currentUser,
  isLabQcOnly = false,
  lockedChemSubTab = null,
  userPermissions = [],
  activeSubTab = null,
  onSubTabChange = null,
  onAddGodownOp,
  onDeleteGodownOp,
  onCreateGrn,
  onQcGrn,
  onRefresh = null,
  onNavigateNav = null,
  focusContext = null,
  onClearFocus = null,
  dashboardLayout = null
}) {
  const [internalTab, setInternalTab] = useState(
    lockedChemSubTab || (isLabQcOnly ? 'qc' : activeSubTab || 'dashboard')
  );
  const [thresholdModalItem, setThresholdModalItem] = useState(null);
  const thresholdPerms = useMemo(() => getUserThresholdPermissions(currentUser), [currentUser]);
  const canEditChLimits = thresholdPerms.canEditCategory('ch');
  const { canManagePurchaseOrders } = useMemo(
    () => getStoreProcurementRestriction(currentUser, userPermissions),
    [currentUser, userPermissions]
  );
  const canViewVendorDir = useMemo(
    () => canAccessVendorDirectory(currentUser, userPermissions),
    [currentUser, userPermissions]
  );

  const resolvedLockedSubTab = useMemo(() => {
    if (lockedChemSubTab) return lockedChemSubTab;
    if (isLabQcOnly) return 'qc';
    if (!currentUser) return null;
    const role = String(currentUser.role_title || '').toLowerCase();
    const cat = String(currentUser.role_category || '').toLowerCase();
    const unitId = String(currentUser.unit_id || '').toUpperCase();
    const isAdminOrExec =
      role.includes('super admin') ||
      role.includes('managing director') ||
      role.includes('ceo') ||
      (role.includes('admin') && !role.includes('lab') && !role.includes('safety') && !role.includes('mrp') && !role.includes('vendor') && !role.includes('procurement'));
    if (isAdminOrExec) return null;
    if (
      unitId === 'U-FUNC-QA' ||
      unitId === 'U-DEPT-LAB' ||
      role.includes('lab qc') ||
      role.includes('lab & qc') ||
      role.includes('lab and qc') ||
      role.includes('qc inspector') ||
      role.includes('qc chemist') ||
      role.includes('quality assurance') ||
      role.includes('head of quality') ||
      cat.includes('lab qc') ||
      cat.includes('quality')
    ) {
      return 'qc';
    }
    if (
      role.includes('mrp planner') ||
      role.includes('mrp & reorder') ||
      role.includes('replenishment planner') ||
      cat.includes('mrp')
    ) {
      return 'mrp';
    }
    if (
      role.includes('safety & audit') ||
      role.includes('safety auditor') ||
      role.includes('msds') ||
      role.includes('stock & safety auditor') ||
      cat.includes('safety & audit')
    ) {
      return 'reports';
    }
    if (
      role.includes('vendor & po') ||
      role.includes('vendors & po') ||
      role.includes('chemical procurement') ||
      role.includes('procurement & po') ||
      cat.includes('vendors & po')
    ) {
      return 'vendors';
    }
    const permRec = (userPermissions || []).find((p) => p.user_id === currentUser.id);
    if (permRec && permRec.override_enabled && permRec.permissions?.chemicals) {
      const chPerm = permRec.permissions.chemicals;
      if (chPerm.approve_lab_qc && !chPerm.can_read && !chPerm.edit_vendor_po) {
        return 'qc';
      }
      if (chPerm.edit_vendor_po && !chPerm.can_read && !chPerm.approve_lab_qc) {
        return 'vendors';
      }
    }
    return null;
  }, [lockedChemSubTab, isLabQcOnly, currentUser, userPermissions]);

  useEffect(() => {
    if (resolvedLockedSubTab) {
      setInternalTab(resolvedLockedSubTab);
      return;
    }
    if (activeSubTab) {
      setInternalTab(activeSubTab);
    }
  }, [activeSubTab, resolvedLockedSubTab]);

  // Handle cross-module deep-link focus (e.g. from Production & Formulas or Brand & Product Master)
  useEffect(() => {
    if (!focusContext) return;
    if (resolvedLockedSubTab) {
      if (onClearFocus) onClearFocus();
      return;
    }
    if (focusContext.search) {
      setInternalTab('register');
      if (onSubTabChange) onSubTabChange('register');
      setCategoryFilter('All');
      setStatusFilter('All');
      setSearchQuery(focusContext.search);
    }
    if (onClearFocus) onClearFocus();
  }, [focusContext, resolvedLockedSubTab, onSubTabChange, onClearFocus]);

  const rawActiveTab =
    resolvedLockedSubTab || (onSubTabChange && activeSubTab ? activeSubTab : internalTab);
  const activeTab =
    rawActiveTab === 'qc'
      ? 'dashboard'
      // Extra Issued now lives as a tab inside Daybook & Ledger; legacy links land there
      : rawActiveTab === 'extra-issued'
        ? 'daybook'
        : !canManagePurchaseOrders && rawActiveTab === 'vendors'
          ? canViewVendorDir
            ? 'vendor-dir'
            : 'dashboard'
          : !canViewVendorDir && rawActiveTab === 'vendor-dir'
            ? 'dashboard'
            : rawActiveTab || 'dashboard';
  // Isolated sub-module views ('Manager Dashboard', 'Stock Register', 'Vendor Directory', 'Vendors & POs', 'MRP & Reorder', 'Safety & Audit'):
  // Completely omit legacy global chemical header/stats, secondary MRP/lead/safety blocks, and horizontal tabs from DOM
  const isRegisterPrimaryView = activeTab === 'register';
  const isIsolatedChemSubView =
    activeTab === 'dashboard' ||
    activeTab === 'register' ||
    activeTab === 'vendor-dir' ||
    activeTab === 'vendors' ||
    activeTab === 'mrp' ||
    activeTab === 'reports' ||
    activeSubTab === 'dashboard' ||
    activeSubTab === 'register' ||
    activeSubTab === 'vendor-dir' ||
    activeSubTab === 'vendors' ||
    activeSubTab === 'mrp' ||
    activeSubTab === 'reports' ||
    Boolean(resolvedLockedSubTab);
  // Keep Stock Movement (+In/-Out) and Add/Edit Material modals available on Stock Register; block them on Vendors/MRP/Audit
  const isStockModalsBlocked =
    activeTab === 'vendor-dir' ||
    activeTab === 'vendors' ||
    activeTab === 'mrp' ||
    activeTab === 'reports';
  const isQcOrAuditNoPoModal =
    !canManagePurchaseOrders ||
    activeTab === 'vendor-dir' ||
    activeTab === 'reports' ||
    activeTab === 'register';

  const handleTabChange = (t) => {
    if (resolvedLockedSubTab && t !== resolvedLockedSubTab) return;
    setInternalTab(t);
    if (onSubTabChange) onSubTabChange(t);
  };

  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [dbTypeFilter, setDbTypeFilter] = useState('all');
  const [dbDateFrom, setDbDateFrom] = useState('');
  const [dbDateTo, setDbDateTo] = useState('');
  const [showDaybookLedger, setShowDaybookLedger] = useState(false);
  // Extra Issued is a tab of the Daybook & Ledger page (no separate sidebar entry)
  const [showDaybookExtraIssued, setShowDaybookExtraIssued] = useState(false);
  const chemExtraIssuedCount = useMemo(
    () => (extraMaterialIssues || []).filter((e) => e.module_type === 'chemical').length,
    [extraMaterialIssues]
  );
  // Legacy "Extra Issued" links (command centre, bookmarks) open the Daybook on that tab
  useEffect(() => {
    if (rawActiveTab === 'extra-issued') {
      setShowDaybookLedger(false);
      setShowDaybookExtraIssued(true);
    }
  }, [rawActiveTab]);
  const [bannerMsg, setBannerMsg] = useState('');
  const [recentlyAddedChemName, setRecentlyAddedChemName] = useState('');

  // Modals
  const [chemicalModal, setChemicalModal] = useState({
    open: false,
    isEdit: false,
    id: '',
    name: '',
    category: 'Chemicals',
    sub_category: 'Surfactant / Active',
    uom: 'KG',
    opening_stock: '',
    unit_price: 95,
    min_reorder_level: 50,
    reorder_level: 100,
    lead_time: '4 Days',
    preferred_vendor: 'Mahavir SS Chemicals',
    hazard_class: 'Non-Hazardous',
    storage_spec: 'HDPE Carboy / Drum',
    notes: '',
    saving: false,
    error: ''
  });

  const createEmptyEntryModal = (tp = 'in') => ({
    open: false,
    d: new Date().toISOString().slice(0, 10),
    i: 'SLES Paste 70%',
    tp: tp === 'out' ? 'out' : 'in',
    q: '',
    p: '',
    r: '',
    targetProduct: '',
    notes: '',
    qcStatus: 'Passed',
    error: ''
  });

  const [entryModal, setEntryModal] = useState(() => createEmptyEntryModal('in'));

  // Isolated state for Outward (-Out) Issued Production Vouchers selector & nested read-only View modal
  const [liveIssuedVouchers, setLiveIssuedVouchers] = useState(() =>
    Array.isArray(productionVouchers) ? productionVouchers : []
  );
  const [loadingIssuedVouchers, setLoadingIssuedVouchers] = useState(false);
  const [voucherSearchQuery, setVoucherSearchQuery] = useState('');
  const [voucherDateFilter, setVoucherDateFilter] = useState('');
  const [showAllVoucherStatuses, setShowAllVoucherStatuses] = useState(false);
  const [selectedIssuedVoucherId, setSelectedIssuedVoucherId] = useState('');
  const [previewIssuedVoucher, setPreviewIssuedVoucher] = useState(null);

  useEffect(() => {
    if (Array.isArray(productionVouchers)) {
      setLiveIssuedVouchers(productionVouchers);
    }
  }, [productionVouchers]);

  useEffect(() => {
    if (!entryModal.open || entryModal.tp !== 'out') return undefined;
    let cancelled = false;
    const headers = {
      'Cache-Control': 'no-cache',
      'x-actor-user-id': String(currentUser?.id || ''),
      'x-actor-name': String(currentUser?.full_name || ''),
      'x-actor-role': String(currentUser?.role_title || '')
    };

    const loadLiveVouchers = async (silent = false) => {
      if (!silent && !cancelled) setLoadingIssuedVouchers(true);
      try {
        const endpoint = canAccessReadOnlyIssuedVouchers(currentUser)
          ? '/api/issued-vouchers/readonly'
          : '/api/production-planner/state';
        const res = await fetch(apiUrl(endpoint), { cache: 'no-store', headers });
        const json = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && json?.success) {
          const list = Array.isArray(json.productionVouchers)
            ? json.productionVouchers
            : Array.isArray(json.vouchers)
              ? json.vouchers
              : null;
          if (list) {
            setLiveIssuedVouchers(list);
            // Keep nested read-only voucher modal synced if currently open
            setPreviewIssuedVoucher((cur) => (cur ? list.find((v) => v.id === cur.id) || cur : null));
          }
        }
      } catch {
        // Retain existing liveIssuedVouchers gracefully
      } finally {
        if (!silent && !cancelled) setLoadingIssuedVouchers(false);
      }
    };

    loadLiveVouchers(false);
    const unsub = subscribeErpEvents((payload) => {
      const domain = String(payload?.domain || '');
      const path = String(payload?.path || '');
      if (
        domain === 'production-planner' ||
        domain === 'issued_voucher_edited' ||
        domain === 'extra_material_issue' ||
        path.includes('/api/production-planner/') ||
        path.includes('/api/extra-issues')
      ) {
        loadLiveVouchers(true);
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [entryModal.open, entryModal.tp, currentUser]);

  const closeEntryModal = () => {
    setEntryModal(createEmptyEntryModal('in'));
    setPreviewIssuedVoucher(null);
    setSelectedIssuedVoucherId('');
    setVoucherSearchQuery('');
    setVoucherDateFilter('');
    setShowAllVoucherStatuses(false);
  };

  const [poModal, setPoModal] = useState({
    open: false,
    v: 'Mahavir SS Chemicals',
    mat: 'SLES Paste 70%',
    q: 1500,
    pr: 82.5,
    eta: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10)
  });

  const [grnModal, setGrnModal] = useState({
    open: false,
    po_no: 'PO-CHEM-2026-118',
    supplier_name: 'Mahavir SS Chemicals',
    item_name: 'SLES Paste 70%',
    received_qty: 1000,
    uom: 'KG'
  });

  const [ledgerModal, setLedgerModal] = useState({
    open: false,
    itemName: ''
  });

  const notify = (msg) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(''), 5000);
  };

  // Cross-Module Canonical Smart Graph (links Chemicals <-> Production Formulas <-> Brand Master <-> Active Batches)
  const canonicalInv = useMemo(
    () =>
      computeCanonicalInventory({
        chemicalCatalog,
        packingCatalog,
        fgCatalog,
        godownOps
      }),
    [chemicalCatalog, packingCatalog, fgCatalog, godownOps]
  );

  const smartGraph = useMemo(
    () =>
      buildErpSmartGraph({
        productMasterProfiles,
        productionFormulas,
        productionBatchesV2,
        inventory: canonicalInv
      }),
    [productMasterProfiles, productionFormulas, productionBatchesV2, canonicalInv]
  );

  // Pre-index production formulas by normalized ingredient name (handles BOTH material & name keys!)
  const formulaUsageMap = useMemo(() => {
    const map = new Map();
    (productionFormulas || []).forEach((f) => {
      let ingredients = [];
      try {
        if (Array.isArray(f.chemical_ingredients)) {
          ingredients = f.chemical_ingredients;
        } else if (typeof f.chemical_ingredients_json === 'string') {
          ingredients = JSON.parse(f.chemical_ingredients_json || '[]');
        }
      } catch (err) {
        ingredients = [];
      }

      ingredients.forEach((ing) => {
        const mat = String(ing.material || ing.name || ing.chemical || '').trim();
        if (!mat) return;
        const nKey = normName(mat);
        if (!map.has(nKey)) map.set(nKey, []);
        map.get(nKey).push({
          formulaId: f.id,
          bomCode: f.bom_code,
          formulaName: f.formula_name,
          productName: f.product_name,
          brand: f.brand,
          stage: ing.stage || ing.role || 'Compounding',
          qty: Number(ing.qty ?? ing.qtyPerBaseBatch ?? 0),
          uom: ing.uom || 'KG',
          dosagePct: Number(ing.dosagePct || (f.base_batch_qty ? ((Number(ing.qty ?? ing.qtyPerBaseBatch ?? 0) / f.base_batch_qty) * 100).toFixed(2) : 0)),
          unitCost: Number(ing.unitCost ?? ing.rate ?? 0)
        });
      });
    });
    return map;
  }, [productionFormulas]);

  // Pre-index production batches by normalized chemical name
  const batchUsageMap = useMemo(() => {
    const map = new Map();
    (productionBatchesV2 || []).forEach((b) => {
      let chemicals = [];
      try {
        if (Array.isArray(b.chemical_used)) {
          chemicals = b.chemical_used;
        } else if (typeof b.chemical_used_json === 'string') {
          chemicals = JSON.parse(b.chemical_used_json || '[]');
        }
      } catch (err) {
        chemicals = [];
      }

      chemicals.forEach((ch) => {
        const mat = (ch.material || '').trim();
        if (!mat) return;
        const nKey = normName(mat);
        if (!map.has(nKey)) map.set(nKey, []);
        map.get(nKey).push({
          batchId: b.id,
          batchNo: b.batch_no,
          productName: b.product_name,
          brand: b.brand,
          date: b.started_date,
          stage: b.current_stage,
          reactor: b.reactor_vessel,
          qty: Number(ch.qty || 0),
          uom: ch.uom || 'KG',
          status: b.qc_status || 'In-Process'
        });
      });
    });
    return map;
  }, [productionBatchesV2]);

  // Compute live 71-SKU Chemical Inventory + SQLite Database Catalog + Daybook + POs
  const chemData = useMemo(() => {
    const itemMap = new Map();
    const masterMetaMap = new Map();
    CHEMICAL_MASTER_ITEMS.forEach((m) => masterMetaMap.set((m.name || '').toLowerCase(), m));

    // 1. Seed base catalog from CH_ITEMS_FULL
    CH_ITEMS_FULL.forEach((it) => {
      const key = (it.n || '').toLowerCase();
      const meta = masterMetaMap.get(key);
      const vendorMatch =
        CHEMICAL_VENDORS.find((v) => (v.material || '').toLowerCase() === key) ||
        CH_VENDORS.find((v) => (v.m || '').toLowerCase() === key);
      const cat = it.c === 'Perfumes' || it.c === 'Perfume' ? 'Perfumes' : it.c === 'Colours' || it.c === 'Colour' ? 'Colours' : 'Chemicals';
      itemMap.set(key, {
        ...it,
        catalogId: `BASE-${it.n}`,
        n: it.n,
        c: cat,
        subCategory: cat === 'Perfumes' ? 'Fine Fragrance' : cat === 'Colours' ? 'Colorant Dye' : 'Industrial Chemical',
        u: it.u || 'KG',
        m: Number(it.m || 25),
        o: Number(it.o || 0),
        in: 0,
        out: 0,
        vendorName: vendorMatch?.vendor || vendorMatch?.c || 'Approved Chemical Supplier',
        unitPrice: Number(vendorMatch?.unitPrice || vendorMatch?.r || (cat === 'Perfumes' ? 1200 : cat === 'Colours' ? 650 : 95)),
        leadTime: vendorMatch?.leadTime || `${vendorMatch?.l || (cat === 'Perfumes' ? 7 : 4)} Days`,
        hazardClass: cat === 'Perfumes' ? 'Class 3 Flammable' : 'Non-Hazardous',
        storageSpec: cat === 'Perfumes' ? 'Airtight Aluminium Bottle (<25°C)' : 'HDPE Carboy / Drum',
        masterBurn: meta?.burnRate
      });
    });

    // 2. Overlay SQLite database chemical_catalog (includes user additions, custom SKUs, and all live edits)
    (chemicalCatalog || []).forEach((catItem) => {
      const key = (catItem.name || '').toLowerCase();
      const existing = itemMap.get(key);
      const cat = catItem.category === 'Perfumes' || catItem.category === 'Perfume' ? 'Perfumes' : catItem.category === 'Colours' || catItem.category === 'Colour' ? 'Colours' : (catItem.category || 'Chemicals');
      if (existing) {
        itemMap.set(key, {
          ...existing,
          catalogId: catItem.id,
          n: catItem.name,
          c: cat,
          subCategory: catItem.sub_category || existing.subCategory || '',
          u: catItem.uom || existing.u,
          m: Number(catItem.min_reorder_level ?? existing.m),
          reorderLvl: Number(catItem.reorder_level ?? existing.m),
          o: Number(catItem.opening_stock ?? existing.o),
          vendorName: catItem.preferred_vendor || existing.vendorName,
          unitPrice: Number(catItem.unit_price ?? existing.unitPrice),
          leadTime: catItem.lead_time || existing.leadTime,
          hazardClass: catItem.hazard_class || existing.hazardClass,
          storageSpec: catItem.storage_spec || existing.storageSpec,
          notes: catItem.notes || ''
        });
      } else {
        itemMap.set(key, {
          catalogId: catItem.id,
          n: catItem.name,
          c: cat,
          subCategory: catItem.sub_category || '',
          u: catItem.uom || 'KG',
          m: Number(catItem.min_reorder_level || 25),
          reorderLvl: Number(catItem.reorder_level || 50),
          o: Number(catItem.opening_stock || 0),
          in: 0,
          out: 0,
          vendorName: catItem.preferred_vendor || 'Approved Chemical Supplier',
          unitPrice: Number(catItem.unit_price || 95),
          leadTime: catItem.lead_time || '4 Days',
          hazardClass: catItem.hazard_class || 'Non-Hazardous',
          storageSpec: catItem.storage_spec || 'HDPE Carboy / Drum',
          notes: catItem.notes || '',
          isCustom: true
        });
      }
    });

    const userTx = godownOps
      .filter((op) => op.k === 'tx' && op.m === 'ch')
      .map((op) => ({
        id: op.id,
        d: op.d || '',
        i: op.i,
        o: Number(op.o || 0),
        n: Number(op.n || 0),
        p: op.p || '',
        r: op.r || '',
        by: `${op.by_user || 'User'} (${op.by_role || 'Chemical Godown'})`,
        _u: true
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
          leadTime: '4 Days',
          hazardClass: 'Non-Hazardous',
          storageSpec: 'HDPE Carboy / Drum',
          daybookDiscovered: true
        });
      }
      const rec = itemMap.get(key);
      rec.in += Number(t.n || 0);
      rec.out += Number(t.o || 0);
    });

    const thresholdMap = buildThresholdMap(stockThresholds);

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

      // Cross-reference Production Formulas & Batches
      const nKey = normName(x.n);
      const matchedFormulas = formulaUsageMap.get(nKey) || [];
      const matchedBatches = batchUsageMap.get(nKey) || [];

      // Find daybook outward transactions for fallback batch info
      const outTxList = allTx.filter((t) => normName(t.i) === nKey && Number(t.o || 0) > 0);
      const latestTx = outTxList.length > 0 ? outTxList[outTxList.length - 1] : null;

      const latestBatchNo = matchedBatches[0]?.batchNo || (latestTx?.r && latestTx.r !== 'damage' ? latestTx.r : getDeterministicBwo(x.n));
      const latestBatchDate = matchedBatches[0]?.date || latestTx?.d || '2026-11-14';
      const latestBatchProduct = matchedBatches[0]?.productName || (matchedFormulas[0]?.productName || (x.c === 'Perfumes' ? 'Fine Perfume Compounding' : x.c === 'Colours' ? 'Dye Colorant Addition' : 'Master Batch Production'));
      const latestBatchReactor = matchedBatches[0]?.reactor || (x.c === 'Perfumes' ? 'SS Aroma Reactor #2' : x.c === 'Colours' ? 'Color Blending Kettle #3' : 'Main Slurry Reactor #1');

      return {
        ...x,
        stock,
        dailyBurn,
        minStock,
        reorderLvl,
        isCustomThreshold: th.isCustom,
        thresholdUpdatedBy: th.updatedBy,
        daysCover,
        status,
        sugOrder,
        stockValue,
        formulas: matchedFormulas,
        formulaCount: matchedFormulas.length,
        formulaNames: matchedFormulas.map((f) => f.productName).join(', '),
        batches: matchedBatches,
        batchCount: matchedBatches.length,
        latestBatchNo,
        latestBatchDate,
        latestBatchProduct,
        latestBatchReactor
      };
    });

    // POs with live SQLite status overrides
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
      tx: allTx,
      pos,
      totOpening: items.reduce((s, i) => s + Number(i.o || 0), 0),
      totIn: items.reduce((s, i) => s + i.in, 0),
      totOut: items.reduce((s, i) => s + i.out, 0),
      totClosing: items.reduce((s, i) => s + Math.max(0, i.stock), 0),
      totValue: items.reduce((s, i) => s + i.stockValue, 0),
      critCount: items.filter((i) => i.status === 'Critical').length,
      lowCount: items.filter((i) => i.status === 'Low Stock').length,
      okCount: items.filter((i) => i.status === 'Healthy').length
    };
  }, [godownOps, chemicalCatalog, formulaUsageMap, batchUsageMap, stockThresholds]);

  const categoryStats = useMemo(() => {
    const chems = chemData.items.filter((i) => i.c === 'Chemicals');
    const perfs = chemData.items.filter((i) => i.c === 'Perfumes' || i.c === 'Perfume');
    const cols = chemData.items.filter((i) => i.c === 'Colours' || i.c === 'Colour');

    const avgPrice = (arr) => arr.length ? Math.round(arr.reduce((s, i) => s + (Number(i.unitPrice) || 0), 0) / arr.length) : 0;
    const avgMin = (arr) => arr.length ? Math.round(arr.reduce((s, i) => s + (Number(i.minStock) || 0), 0) / arr.length) : 0;

    return {
      chemCount: chems.length,
      chemStock: chems.reduce((s, i) => s + Math.max(0, i.stock), 0),
      chemValue: chems.reduce((s, i) => s + i.stockValue, 0),
      chemCrit: chems.filter((i) => i.status === 'Critical' || i.status === 'Low Stock').length,
      chemAvgPrice: avgPrice(chems),
      chemAvgMin: avgMin(chems),

      perfCount: perfs.length,
      perfStock: perfs.reduce((s, i) => s + Math.max(0, i.stock), 0),
      perfValue: perfs.reduce((s, i) => s + i.stockValue, 0),
      perfCrit: perfs.filter((i) => i.status === 'Critical' || i.status === 'Low Stock').length,
      perfAvgPrice: avgPrice(perfs),
      perfAvgMin: avgMin(perfs),

      colorCount: cols.length,
      colorStock: cols.reduce((s, i) => s + Math.max(0, i.stock), 0),
      colorValue: cols.reduce((s, i) => s + i.stockValue, 0),
      colorCrit: cols.filter((i) => i.status === 'Critical' || i.status === 'Low Stock').length,
      colorAvgPrice: avgPrice(cols),
      colorAvgMin: avgMin(cols)
    };
  }, [chemData]);

  const filteredItems = useMemo(() => {
    const matched = chemData.items.filter((it) => {
      const q = searchQuery.trim().toLowerCase();
      if (
        q &&
        !it.n.toLowerCase().includes(q) &&
        !it.c.toLowerCase().includes(q) &&
        !(it.vendorName || '').toLowerCase().includes(q) &&
        !(it.subCategory || '').toLowerCase().includes(q) &&
        !(it.latestBatchNo || '').toLowerCase().includes(q) &&
        !(it.formulaNames || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      if (categoryFilter === 'DaybookDiscovered') {
        if (!it.daybookDiscovered) return false;
      } else if (categoryFilter === 'Chemicals') {
        if (it.c !== 'Chemicals') return false;
      } else if (categoryFilter === 'Perfumes') {
        if (it.c !== 'Perfumes' && it.c !== 'Perfume') return false;
      } else if (categoryFilter === 'Colours') {
        if (it.c !== 'Colours' && it.c !== 'Colour') return false;
      } else if (categoryFilter !== 'All' && it.c !== categoryFilter) {
        return false;
      }
      if (statusFilter !== 'All') {
        const normalizedFilter = statusFilter === 'OK' ? 'Healthy' : statusFilter;
        if (it.status !== normalizedFilter) return false;
      }
      return true;
    });
    if (recentlyAddedChemName) {
      const targetLower = recentlyAddedChemName.toLowerCase();
      return [...matched].sort((a, b) => {
        const aMatch = String(a.n || '').toLowerCase() === targetLower ? 1 : 0;
        const bMatch = String(b.n || '').toLowerCase() === targetLower ? 1 : 0;
        return bMatch - aMatch;
      });
    }
    return matched;
  }, [chemData.items, searchQuery, categoryFilter, statusFilter, recentlyAddedChemName]);

  const filteredDaybook = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chemData.tx
      .filter((t) => {
        if (q && !`${t.i} ${t.p || ''} ${t.r || ''}`.toLowerCase().includes(q)) return false;
        if (dbTypeFilter === 'in' && !(t.n > 0)) return false;
        if (dbTypeFilter === 'out' && !(t.o > 0)) return false;
        if (dbDateFrom && (!t.d || t.d < dbDateFrom)) return false;
        if (dbDateTo && (!t.d || t.d > dbDateTo)) return false;
        return true;
      })
      .sort((a, b) => (b.d || '').localeCompare(a.d || ''));
  }, [chemData.tx, searchQuery, dbTypeFilter, dbDateFrom, dbDateTo]);

  const enrichedDaybook = useMemo(() => {
    const itemMap = new Map();
    chemData.items.forEach((it) => itemMap.set(it.n.toLowerCase(), it));

    return filteredDaybook.map((t) => {
      const it = itemMap.get((t.i || '').toLowerCase());
      const cat = it?.c || 'Chemicals';
      const uom = it?.u || 'KG';
      const unitPrice = Number(it?.unitPrice || 95);
      const isOut = Number(t.o || 0) > 0;
      const qty = Number(isOut ? t.o : t.n || 0);
      const val = Math.round(qty * unitPrice);
      const batchRef = t.r && t.r !== 'damage' ? t.r : (isOut ? getDeterministicBwo(t.i) : `INV-CH-${100 + (hashString(t.i + (t.d || '')) % 899)}`);
      const targetProduct = it?.latestBatchProduct || (isOut ? (it?.formulaNames?.split(',')[0] || 'Factory Reactor Compounding') : 'Central Chemical Warehouse');
      const targetPlant = t.p || (isOut ? (it?.latestBatchReactor || 'Factory Production Reactor Line') : (it?.vendorName || 'Approved Chemical Supplier'));

      return {
        ...t,
        category: cat,
        subCategory: it?.subCategory || (cat === 'Perfumes' ? 'Fine Fragrance' : cat === 'Colours' ? 'Water Dye' : 'Surfactant / Active'),
        hazardClass: it?.hazardClass || 'Non-Hazardous',
        storageSpec: it?.storageSpec || 'HDPE Carboy / Drum',
        uom,
        unitPrice,
        isOut,
        qty,
        val,
        batchRef,
        targetProduct,
        targetPlant,
        stock: it?.stock || 0
      };
    });
  }, [filteredDaybook, chemData.items]);

  const ledgerData = useMemo(() => {
    if (!ledgerModal.open || !ledgerModal.itemName) return null;
    const item = chemData.items.find((x) => x.n === ledgerModal.itemName);
    if (!item) return null;
    const rows = chemData.tx
      .filter((t) => t.i === ledgerModal.itemName)
      .slice()
      .sort((a, b) => (a.d || '').localeCompare(b.d || ''));
    let runningBal = Number(item.o || 0);
    const ledgerRows = rows.map((t) => {
      runningBal = +(runningBal + Number(t.n || 0) - Number(t.o || 0)).toFixed(3);
      return { ...t, bal: runningBal };
    });
    return { item, ledgerRows };
  }, [ledgerModal, chemData]);

  // Handlers
  const openEntryFor = (itemName, tp = 'in') => {
    const mode = tp === 'out' ? 'out' : 'in';
    const item = chemData.items.find((x) => x.n === itemName) || chemData.items[0];
    const itemMat = item?.n || 'SLES Paste 70%';
    const matchedVendor = item?.vendorName || 'Mahavir SS Chemicals';
    const isOut = mode === 'out';
    const defaultPlant = isOut ? (item?.latestBatchReactor || 'Main Slurry Reactor #1 (5,000L)') : matchedVendor;
    const defaultRef = isOut
      ? (item?.latestBatchNo || `BWO-2026-${Math.floor(1100 + Math.random() * 90)}`)
      : `INV-CH-${Math.floor(100 + Math.random() * 899)}`;
    const defaultProduct = isOut
      ? (item?.latestBatchProduct || (item?.formulaNames?.split(',')[0] || 'Nygra Plus Matic Liquid 5kg'))
      : '';

    setEntryModal({
      open: true,
      d: new Date().toISOString().slice(0, 10),
      i: itemMat,
      tp: mode,
      q: '',
      p: defaultPlant,
      r: defaultRef,
      targetProduct: defaultProduct,
      notes: '',
      qcStatus: 'Passed',
      error: ''
    });
  };

  const [isSavingEntry, setIsSavingEntry] = useState(false);

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    if (isSavingEntry) return;
    const qty = parseFloat(entryModal.q);
    if (!entryModal.i || !(qty > 0)) {
      setEntryModal((p) => ({ ...p, error: 'Please enter a valid quantity > 0.' }));
      return;
    }
    const curItem = chemData.items.find((x) => x.n === entryModal.i);
    if (entryModal.tp === 'out' && isNegativeStockDeduction(curItem?.stock ?? 0, qty)) {
      setEntryModal((p) => ({
        ...p,
        error: NEGATIVE_STOCK_ERROR
      }));
      return;
    }
    setIsSavingEntry(true);
    try {
      if (onAddGodownOp) {
        const res = await onAddGodownOp({
          k: 'tx',
          m: 'ch',
          d: entryModal.d,
          i: entryModal.i,
          o: entryModal.tp === 'out' ? qty : 0,
          n: entryModal.tp === 'in' ? qty : 0,
          p: entryModal.p,
          r: entryModal.r,
          notes: entryModal.notes || '',
          target_product: entryModal.tp === 'out' ? (entryModal.targetProduct || '') : '',
          by_role: currentUser?.role_title,
          by_user: currentUser?.full_name
        });
        if (res && (res.ok === false || res.error)) {
          throw new Error(res.error || NEGATIVE_STOCK_ERROR);
        }
      }
      const postedMode = entryModal.tp;
      const postedItem = entryModal.i;
      closeEntryModal();
      notify(`✅ Posted Chemical ${postedMode === 'in' ? 'Inward Receipt (+In)' : 'Batch Issue (−Out)'} for ${postedItem} (${qty} KG)`);
    } catch (err) {
      setEntryModal((p) => ({ ...p, error: err?.message || NEGATIVE_STOCK_ERROR }));
    } finally {
      setIsSavingEntry(false);
    }
  };

  const liveChemicalVendors = useMemo(
    () => (Array.isArray(chemicalVendors) && chemicalVendors.length > 0 ? chemicalVendors : CHEMICAL_VENDORS),
    [chemicalVendors]
  );

  const openPoForMaterial = (matName = 'SLES Paste 70%', sugQty = 500) => {
    if (!canManagePurchaseOrders) return;
    const safeMatName = String(matName || 'SLES Paste 70%').trim() || 'SLES Paste 70%';
    const lowerMat = safeMatName.toLowerCase();
    const matchedVendor =
      liveChemicalVendors.find((v) => String(v.material || '').toLowerCase() === lowerMat) ||
      CHEMICAL_VENDORS.find((v) => String(v.material || '').toLowerCase() === lowerMat) ||
      CH_VENDORS.find((v) => String(v.m || '').toLowerCase() === lowerMat);
    setPoModal({
      open: true,
      isNew: true,
      poNo: `PO-CH-2026-${110 + chemData.pos.length}`,
      v: matchedVendor?.vendor || matchedVendor?.c || 'Mahavir SS Chemicals',
      vendor: matchedVendor?.vendor || matchedVendor?.c || 'Mahavir SS Chemicals',
      mat: safeMatName,
      material: safeMatName,
      q: sugQty > 0 ? sugQty : 500,
      qty: sugQty > 0 ? sugQty : 500,
      pr: Number(matchedVendor?.unitPrice || matchedVendor?.r || 95),
      unitPrice: Number(matchedVendor?.unitPrice || matchedVendor?.r || 95),
      eta: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
      expectedDate: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10)
    });
  };

  const handleSavePo = async (e) => {
    e.preventDefault();
    const nextNo = `PO-CH-2026-${110 + chemData.pos.length}`;
    if (onAddGodownOp) {
      await onAddGodownOp({
        k: 'po',
        no: nextNo,
        d: new Date().toISOString().slice(0, 10),
        v: poModal.v,
        mat: poModal.mat,
        q: Number(poModal.q),
        pr: Number(poModal.pr),
        eta: poModal.eta,
        st: 'Ordered',
        by_role: currentUser?.role_title,
        by_user: currentUser?.full_name
      });
    }
    setPoModal((p) => ({ ...p, open: false }));
    notify(`✅ Created Chemical Purchase Order ${nextNo} for ${poModal.q} KG of ${poModal.mat}`);
  };

  const handleAdvancePo = async (po) => {
    if (!canManagePurchaseOrders) return;
    const nextMap = { Draft: 'Ordered', Ordered: 'In Transit', 'In Transit': 'Received' };
    const nextSt = nextMap[po.s];
    if (!nextSt || !onAddGodownOp) return;
    await onAddGodownOp({
      k: 'post',
      no: po.no,
      st: nextSt,
      by_role: currentUser?.role_title,
      by_user: currentUser?.full_name,
      autoReceive:
        nextSt === 'Received'
          ? { m: 'ch', i: po.m, n: po.q, p: po.v, r: po.no }
          : null
    });
    notify(
      nextSt === 'Received'
        ? `✅ PO ${po.no} Received & +${po.q} KG of ${po.m} automatically credited into Main Chemical Godown!`
        : `✅ Advanced PO ${po.no} to ${nextSt}`
    );
  };

  const handleExportCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const rows = [
      [
        'Chemical / Raw Material',
        'Category',
        'Sub-Category / Chemical Class',
        'MSDS Hazard Class',
        'Storage Spec',
        'UOM',
        'Unit Rate (₹)',
        'Opening Stock',
        'Stock In (+In)',
        'Stock Out (-Out)',
        'Closing Stock',
        'Stock Valuation (₹)',
        'Min Safety Stock',
        'Reorder Level',
        '34-Day Burn Rate (KG/Day)',
        'Days of Cover',
        'Latest Batch Ref (BWO)',
        'Latest Batch Date',
        'Linked Formulas Count',
        'Linked Formulas',
        'Status',
        'Preferred Vendor',
        'Lead Time'
      ]
    ];
    filteredItems.forEach((it) => {
      rows.push([
        it.n,
        it.c,
        it.subCategory || '',
        it.hazardClass || 'Non-Hazardous',
        it.storageSpec || '',
        it.u,
        it.unitPrice || 95,
        it.o || 0,
        it.in,
        it.out,
        it.stock,
        it.stockValue,
        it.minStock,
        it.reorderLvl,
        it.dailyBurn,
        it.daysCover >= 999 ? 'Surplus' : it.daysCover,
        it.latestBatchNo || '',
        it.latestBatchDate || '',
        it.formulaCount || 0,
        it.formulaNames || '',
        it.status,
        it.vendorName,
        it.leadTime || ''
      ]);
    });
    downloadCsv('NYGRA_Chemicals_Inventory_Register_71_SKUs.csv', rows);
  };

  const openAddChemicalModal = (presetCategory = 'Chemicals', { navigateToRegister = true } = {}) => {
    // Link directly to Stock Register so new Chemical / Perfume entries are always logged in the Stock Register view
    if (navigateToRegister && activeTab !== 'register' && !resolvedLockedSubTab) {
      handleTabChange('register');
      setCategoryFilter('All');
      setStatusFilter('All');
      setSearchQuery('');
    }
    const defaultSub = presetCategory === 'Perfumes' ? 'Fine Fragrance / Essential Oil' : presetCategory === 'Colours' ? 'Water-Soluble Dye' : 'Surfactant / Active';
    const defaultPrice = presetCategory === 'Perfumes' ? 1200 : presetCategory === 'Colours' ? 650 : 95;
    const defaultMin = presetCategory === 'Colours' ? 2 : presetCategory === 'Perfumes' ? 10 : 100;
    const defaultReorder = presetCategory === 'Colours' ? 5 : presetCategory === 'Perfumes' ? 25 : 200;
    const defaultVendor = presetCategory === 'Perfumes' ? 'Aroma & Fine Perfumery' : presetCategory === 'Colours' ? 'Asian Colour & Chemicals' : 'Mahavir SS Chemicals';
    const defaultHazard = presetCategory === 'Perfumes' ? 'Class 3 Flammable' : 'Non-Hazardous';
    const defaultStorage = presetCategory === 'Perfumes' ? 'Airtight Aluminium Bottle (<25°C)' : 'HDPE Carboy / Drum';

    setChemicalModal({
      open: true,
      isEdit: false,
      id: '',
      name: '',
      category: presetCategory,
      sub_category: defaultSub,
      uom: 'KG',
      opening_stock: '',
      unit_price: defaultPrice,
      min_reorder_level: defaultMin,
      reorder_level: defaultReorder,
      lead_time: presetCategory === 'Perfumes' ? '7 Days' : '4 Days',
      preferred_vendor: defaultVendor,
      hazard_class: defaultHazard,
      storage_spec: defaultStorage,
      notes: '',
      saving: false,
      error: ''
    });
  };

  const openEditChemicalModal = (item) => {
    const catNorm = item.c === 'Perfumes' || item.c === 'Perfume' ? 'Perfumes' : item.c === 'Colours' || item.c === 'Colour' ? 'Colours' : (item.c || 'Chemicals');
    setChemicalModal({
      open: true,
      isEdit: true,
      id: item.catalogId || item.id || '',
      name: item.n,
      category: catNorm,
      sub_category: item.subCategory || '',
      uom: item.u || 'KG',
      opening_stock: Number(item.o || 0),
      unit_price: Number(item.unitPrice || 95),
      min_reorder_level: Number(item.minStock || 25),
      reorder_level: Number(item.reorderLvl || 50),
      lead_time: item.leadTime || '4 Days',
      preferred_vendor: item.vendorName || 'Approved Chemical Supplier',
      hazard_class: item.hazardClass || 'Non-Hazardous',
      storage_spec: item.storageSpec || 'HDPE Carboy / Drum',
      notes: item.notes || '',
      saving: false,
      error: ''
    });
  };

  const handleSaveChemical = async (e) => {
    e.preventDefault();
    const name = chemicalModal.name.trim();
    if (!name) {
      setChemicalModal((p) => ({ ...p, error: 'Chemical / Material name is required' }));
      return;
    }

    setChemicalModal((p) => ({ ...p, saving: true, error: '' }));
    try {
      const url = chemicalModal.isEdit
        ? `/api/chemicals/${chemicalModal.id}`
        : '/api/chemicals';
      const method = chemicalModal.isEdit ? 'PUT' : 'POST';

      const result = await apiFetch(url, {
        method,
        body: {
          name,
          category: chemicalModal.category,
          sub_category: chemicalModal.sub_category,
          uom: chemicalModal.uom,
          opening_stock: Math.max(0, parseFloat(chemicalModal.opening_stock) || 0),
          unit_price: Math.max(0, parseFloat(chemicalModal.unit_price) || 0),
          min_reorder_level: Math.max(0, parseFloat(chemicalModal.min_reorder_level) || 0),
          reorder_level: Math.max(0, parseFloat(chemicalModal.reorder_level) || 0),
          lead_time: chemicalModal.lead_time,
          preferred_vendor: chemicalModal.preferred_vendor,
          hazard_class: chemicalModal.hazard_class,
          storage_spec: chemicalModal.storage_spec,
          notes: chemicalModal.notes
        }
      });

      const cascadeInfo =
        result?.cascade && (result.cascade.updatedFormulas > 0 || result.cascade.updatedProfiles > 0)
          ? ` • Auto-recalculated costs across ${result.cascade.updatedFormulas} Formula(s) & ${result.cascade.updatedProfiles} Master Product(s)!`
          : '';

      notify(
        chemicalModal.isEdit
          ? `✅ Updated chemical SKU "${name}" (${chemicalModal.category}) in Stock Register${cascadeInfo}`
          : `✅ Added new ${chemicalModal.category} SKU "${name}" (${chemicalModal.uom}) directly to Stock Register!`
      );

      setChemicalModal((p) => ({ ...p, open: false, saving: false }));
      if (!chemicalModal.isEdit) {
        if (!resolvedLockedSubTab) {
          handleTabChange('register');
        }
        setCategoryFilter('All');
        setStatusFilter('All');
        setSearchQuery('');
        setRecentlyAddedChemName(name);
        setTimeout(() => {
          setRecentlyAddedChemName((prev) => (prev === name ? '' : prev));
        }, 12000);
      }
      if (onRefresh) await onRefresh();
    } catch (err) {
      setChemicalModal((p) => ({ ...p, error: err.message, saving: false }));
    }
  };

  const handleDeleteChemical = async (id, name) => {
    if (!window.confirm(`Are you sure you want to deactivate SKU "${name}" from the Chemical Master Catalog?`)) return;
    try {
      await apiFetch(`/api/chemicals/${id}`, { method: 'DELETE' });
      notify(`🗑️ SKU "${name}" deactivated from Chemical Catalog.`);
      setChemicalModal((p) => ({ ...p, open: false }));
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert(`Error deactivating material: ${err.message}`);
    }
  };

  const chemicalGrns = grns.filter(
    (g) => (g.material_category || '').toLowerCase().includes('chemical') || (g.po_no || '').includes('CHEM')
  );

  return (
    <div className="space-y-5 pb-10">
      {bannerMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-between">
          <span>{bannerMsg}</span>
          <button onClick={() => setBannerMsg('')} className="font-black cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* TOP COMMAND HEADER & INVENTORY STATISTICS — Completely removed from DOM on Lab QC Release, MRP & Reorder, and Safety & Audit */}
      {!isIsolatedChemSubView && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
                <FlaskConical className="w-4 h-4" />
              </div>
              <span className="text-xs sm:text-sm text-slate-500 font-medium truncate">
                Active User:{' '}
                <strong className="font-semibold text-slate-800">{currentUser?.full_name || 'Anandakrishnan P.'}</strong>{' '}
                <span className="text-slate-400">({currentUser?.role_title || 'Chemical Stock In-Charge'})</span>
              </span>
            </div>

            {canExportCsv(currentUser) && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-slate-300 text-slate-700 hover:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span>Export CSV</span>
                </button>
              </div>
            )}
          </div>

          {/* UNIFIED ACTION TOOLBAR */}
          <div className="pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
            {/* On Daybook & Ledger these live in that page's own Inward / Outward tabs */}
            {activeTab !== 'daybook' ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEntryFor('SLES Paste 70%', 'in')}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  <span>Chemical Inward (+In)</span>
                </button>
                <button
                  type="button"
                  onClick={() => openEntryFor('SLES Paste 70%', 'out')}
                  className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-slate-300 text-slate-700 hover:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                  <span>Issue to Batch (−Out)</span>
                </button>
              </div>
            ) : (
              <span />
            )}

            {canManagePurchaseOrders && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openPoForMaterial('SLES Paste 70%', 1500)}
                  className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-slate-300 text-slate-700 hover:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ShoppingCart className="w-3.5 h-3.5 text-[#0F3460]" />
                  <span>Create Chemical PO</span>
                </button>
              </div>
            )}
          </div>

          {/* 5 KPI CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
            <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Chemical SKUs</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{chemData.items.length} SKUs</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{categoryStats.chemCount} Chem · {categoryStats.perfCount} Perfumes · {categoryStats.colorCount} Dyes</div>
            </div>
            <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Cumulative Receipts (+In)</div>
              <div className="text-xl font-bold text-emerald-700 mt-1">+{fmtNum(chemData.totIn)} KG</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Opening: {fmtNum(chemData.totOpening)} KG</div>
            </div>
            <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Batch Consumption (−Out)</div>
              <div className="text-xl font-bold text-slate-900 mt-1">−{fmtNum(chemData.totOut)} KG</div>
              <div className="text-[11px] text-slate-500 mt-0.5">34 Active Production Days</div>
            </div>
            <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Net Closing Stock</div>
              <div className="text-xl font-bold text-[#0F3460] mt-1">{fmtNum(chemData.totClosing)} KG</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Est. Value: ₹{chemData.totValue.toLocaleString('en-IN')}</div>
            </div>
            <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Shortage &amp; Reorder Alerts</div>
              <div className="text-xl font-bold text-rose-600 mt-1">
                {chemData.critCount} Crit / {chemData.lowCount} Low
              </div>
              <div className="text-[11px] text-emerald-700 font-medium mt-0.5">{chemData.okCount} SKUs Optimal</div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-NAVIGATION TABS — Hidden on isolated sub-modules and on Daybook & Movements */}
      {!isIsolatedChemSubView && activeTab !== 'daybook' && activeSubTab !== 'daybook' && (
        <div className="flex flex-wrap gap-1.5 bg-slate-200/80 p-1.5 rounded-xl border border-slate-300/80">
          {[
            { id: 'dashboard', label: '📊 1. Operations Dashboard' },
            { id: 'register', label: `🧪 2. Stock Master Register (${chemData.items.length} SKUs)` },
            { id: 'daybook', label: `📜 3. Daybook & Movements (${chemData.tx.length})` },
            ...(canManagePurchaseOrders
              ? [{ id: 'vendors', label: `🛒 4. Approved Vendors & POs (${chemData.pos.length})` }]
              : canViewVendorDir
                ? [{ id: 'vendor-dir', label: `🏢 4. Vendor Directory (${liveChemicalVendors.length})` }]
                : []),
            { id: 'mrp', label: `🔥 5. Ingredients Reorder (${chemData.critCount + chemData.lowCount} Alerts)` },
            { id: 'reports', label: '🛡️ 6. Safety Data (MSDS) & Audit' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => handleTabChange(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${activeTab === t.id
                ? 'bg-[#0F172A] text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/60'
                }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* =====================================================================
          TAB: CHEMICAL MANAGER CONTROL DASHBOARD & INTERACTIVE WAREHOUSE MAP
         ===================================================================== */}
      {activeTab === 'dashboard' && (
        <ChemicalManagerDashboardView
          chemData={chemData}
          currentUser={currentUser}
          dashboardLayout={dashboardLayout}
        />
      )}

      {/* =====================================================================
          PRIMARY VIEW: STREAMLINED CHEMICAL STOCK REGISTER (CORE METRICS ONLY)
         ===================================================================== */}
      {activeTab === 'register' && (
        <div className="space-y-5">
          {/* Clean Stock Register Header & Core Inventory Metrics */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[#0F3460] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Droplets className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
                    Stock Register
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Core chemical raw materials ledger — Material SKU, Description, Opening, and Closing Stock.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openAddChemicalModal(categoryFilter === 'Perfumes' ? 'Perfumes' : categoryFilter === 'Colours' ? 'Colours' : 'Chemicals')}
                  className="px-3.5 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Material</span>
                </button>
              </div>
            </div>

            {/* 3 Core Inventory Metrics Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Material SKUs</div>
                <div className="text-xl font-black text-slate-900 font-mono mt-1">{chemData.items.length}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Active register items</div>
              </div>
              <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Opening Stock</div>
                <div className="text-xl font-black text-slate-800 font-mono mt-1">{fmtNum(chemData.totOpening)} KG</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Brought forward balance</div>
              </div>
              <div className="bg-blue-50/60 border border-blue-200/80 rounded-xl p-3.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#0F3460]">Closing Stock</div>
                <div className="text-xl font-black text-[#0F3460] font-mono mt-1">{fmtNum(chemData.totClosing)} KG</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Net on-hand balance</div>
              </div>
            </div>
          </div>

          {/* Core Stock Register Table Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'All', label: `All (${chemData.items.length})` },
                  { id: 'Chemicals', label: `Industrial Chemicals (${categoryStats.chemCount})` },
                  { id: 'Perfumes', label: `Perfumes (${categoryStats.perfCount})` },
                  { id: 'Colours', label: `Dyes & Colours (${categoryStats.colorCount})` }
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategoryFilter(c.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${categoryFilter === c.id
                      ? 'bg-[#0F3460] text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Material SKU or Description..."
                    className="w-64 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#0F3460] focus:outline-none pl-8 pr-3 py-1.5 text-xs font-semibold text-slate-900"
                  />
                </div>
                <span className="text-[11px] font-semibold text-slate-400">
                  {filteredItems.length} of {chemData.items.length} items
                </span>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[680px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">Material SKU</th>
                    <th className="py-3 px-4 whitespace-nowrap min-w-[260px]">Description</th>
                    <th className="py-3 px-3 text-center whitespace-nowrap">UOM</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Opening</th>
                    <th className="py-3 px-4 text-right bg-blue-50/50 text-[#0F3460] whitespace-nowrap">Closing Stock</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredItems.map((it) => {
                    const isJustAdded =
                      recentlyAddedChemName &&
                      String(it.n || '').toLowerCase() === recentlyAddedChemName.toLowerCase();
                    return (
                    <tr
                      key={it.n}
                      className={`transition-colors ${
                        isJustAdded ? 'bg-emerald-50/80 hover:bg-emerald-50' : 'hover:bg-slate-50/90'
                      }`}
                    >
                      {/* Material SKU */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-800 text-[11px]">
                          {it.catalogId || 'SKU-CH-ACTIVE'}
                        </div>
                        <span
                          className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-bold ${it.c === 'Perfumes' || it.c === 'Perfume'
                            ? 'bg-pink-50 text-pink-700 border border-pink-200'
                            : it.c === 'Colours' || it.c === 'Colour'
                              ? 'bg-purple-50 text-purple-700 border border-purple-200'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                            }`}
                        >
                          {it.c}
                        </span>
                      </td>

                      {/* Description */}
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setLedgerModal({ open: true, itemName: it.n })}
                          className="font-extrabold text-slate-900 hover:text-[#0F3460] hover:underline text-left flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>{it.n}</span>
                          {isJustAdded ? (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase bg-emerald-100 text-emerald-900 border border-emerald-300">
                              JUST LOGGED
                            </span>
                          ) : it.isCustom ? (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase bg-indigo-100 text-indigo-900 border border-indigo-200">
                              NEW
                            </span>
                          ) : null}
                        </button>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {it.subCategory || (it.c === 'Perfumes' ? 'Fine Fragrance' : it.c === 'Colours' ? 'Industrial Dye' : 'Chemical Raw Material')}
                        </div>
                      </td>

                      {/* UOM */}
                      <td className="py-3 px-3 text-center">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono font-bold text-[10px]">
                          {it.u || 'KG'}
                        </span>
                      </td>

                      {/* Opening */}
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-600 whitespace-nowrap">
                        {fmtNum(it.o || 0)}
                      </td>

                      {/* Closing Stock */}
                      <td className="py-3 px-4 text-right bg-blue-50/30 whitespace-nowrap">
                        <span className="font-mono font-black text-slate-900 text-[13px]">
                          {fmtNum(it.stock)}
                        </span>{' '}
                        <span className="text-[10px] font-bold text-slate-500">{it.u || 'KG'}</span>
                      </td>

                      {/* Core Stock Actions */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Post Inward Receipt (+In)"
                            onClick={() => openEntryFor(it.n, 'in')}
                            className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold cursor-pointer"
                          >
                            +In
                          </button>
                          <button
                            type="button"
                            title="Post Batch Issue (−Out)"
                            onClick={() => openEntryFor(it.n, 'out')}
                            className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-[10px] font-bold cursor-pointer"
                          >
                            −Out
                          </button>
                          {canEditChLimits && (
                            <button
                              type="button"
                              title="Edit Critical / Reorder Threshold"
                              onClick={() =>
                                setThresholdModalItem({
                                  category: 'ch',
                                  itemName: it.n,
                                  uom: it.u || 'KG',
                                  currentStock: it.stock,
                                  criticalLimit: it.criticalLimit,
                                  reorderLimit: it.reorderLvl
                                })
                              }
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                            >
                              <Sliders className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="View Running Ledger"
                            onClick={() => setLedgerModal({ open: true, itemName: it.n })}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Edit Material"
                            onClick={() => openEditChemicalModal(it)}
                            className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: INGREDIENTS REORDER (CRITICAL & LOW STOCK + PURCHASE REQUESTS)
         ===================================================================== */}
      {activeTab === 'mrp' && (
        <IngredientsReorderView
          items={chemData.items}
          requests={ingredientPurchaseRequests}
          currentUser={currentUser}
          onRefresh={onRefresh}
        />
      )}

      {/* =====================================================================
          RESTRICTED VENDOR DIRECTORY (VIEW & RENAME ONLY — NO POs)
         ===================================================================== */}
      {activeTab === 'vendor-dir' && canViewVendorDir && (
        <RestrictedVendorDirectoryView
          department="chemicals"
          vendors={liveChemicalVendors}
          currentUser={currentUser}
          userPermissions={userPermissions}
          onRefresh={onRefresh}
        />
      )}

      {/* =====================================================================
          TAB 3: REDESIGNED ENTERPRISE APPROVED VENDORS & PURCHASE ORDERS SUITE
         ===================================================================== */}
      {activeTab === 'vendors' && canManagePurchaseOrders && (
        <ChemicalVendorsAndPosView
          pos={chemData.pos}
          chemItems={chemData.items}
          vendors={liveChemicalVendors}
          approvedRequests={(ingredientPurchaseRequests || []).filter((r) => r.status === 'Approved')}
          currentUser={currentUser}
          onRefresh={onRefresh}
          onOpenNewPo={(material, qty) => openPoForMaterial(material, qty)}
          onViewPo={(po) =>
            setPoModal({
              open: true,
              viewOnly: true,
              poNo: po.no,
              date: po.d,
              vendor: po.v,
              material: po.m,
              qty: po.q,
              unitPrice: po.p,
              expectedDate: po.eta,
              status: po.s
            })
          }
          onAdvancePo={handleAdvancePo}
        />
      )}

      {/* Chemical GRNs & Lab QC Inspection page removed from the ERP system */}

      {/* =====================================================================
          TAB 7: SAFETY DATA (MSDS) & OFFICIAL GODOWN AUDIT LEDGER
         ===================================================================== */}
      {activeTab === 'reports' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Shield className="w-5 h-5 text-indigo-600" />
                <span>Chemical Safety Data (MSDS) & Official Godown Audit Ledger</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Statutory environmental compliance, Hazmat classification, safe storage protocols, and chemical valuation certificates.
              </p>
            </div>
            {canExportCsv(currentUser) && (
              <button
                type="button"
                onClick={() => {
                  if (!canExportCsv(currentUser)) return;
                  downloadCsv(`NYGRA_Chemical_Audit_Ledger_${new Date().toISOString().slice(0, 10)}.csv`, [
                    ['Material Name', 'Category', 'Stock (KG)', 'Unit Price (₹)', 'Total Valuation (₹)', 'Hazmat Class', 'Storage Spec', 'Status'],
                    ...chemData.items.map((i) => [
                      i.n,
                      i.c,
                      i.stock,
                      i.unitPrice,
                      i.stockValue,
                      i.c === 'Chemicals' ? 'Class 8 (Corrosive / Industrial)' : i.c === 'Perfume' ? 'Class 3 (Flammable Aromatic)' : 'Non-Hazardous Colorant',
                      'HDPE Carboys / MS Drums',
                      i.status
                    ])
                  ]);
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Download className="w-3.5 h-3.5" /> Export Official Audit Ledger
              </button>
            )}
          </div>

          {/* Regulatory Compliance Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-indigo-100 bg-indigo-50/40 space-y-1.5">
              <div className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
                <span>Class 8 Corrosives Protocol</span>
              </div>
              <p className="text-[11px] text-indigo-700 leading-relaxed">
                Acid Slurry (LABSA), Caustic Soda Flakes, Hydrochloric Acid stored in ventilated acid-proof containment with emergency eye-wash station ready.
              </p>
            </div>
            <div className="p-4 rounded-xl border border-amber-100 bg-amber-50/40 space-y-1.5">
              <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-amber-600" />
                <span>Class 3 Flammable Aromatics</span>
              </div>
              <p className="text-[11px] text-amber-700 leading-relaxed">
                19 Fragrance Oils & Terpineol Pine Oil stored away from heat sources in air-tight aluminum containers under 25°C temperature control.
              </p>
            </div>
            <div className="p-4 rounded-xl border border-emerald-100 bg-emerald-50/40 space-y-1.5">
              <div className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Dual-Control Audit Authorization</span>
              </div>
              <p className="text-[11px] text-emerald-700 leading-relaxed">
                Certified by Dr. Rajesh Nair (Chemicals Stock Manager) & Anandakrishnan P. (Chemical Stock In-Charge). Verified under ISO 9001 quality guidelines.
              </p>
            </div>
          </div>

          {/* Chemical Ledger Summary Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-slate-100 rounded-xl overflow-hidden">
              <thead className="bg-slate-50 text-[10px] font-black uppercase text-slate-500 tracking-wider">
                <tr>
                  <th className="py-2.5 px-3">Material Description</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3 text-right">Physical Stock</th>
                  <th className="py-2.5 px-3 text-right">Unit Rate</th>
                  <th className="py-2.5 px-3 text-right">Valuation (₹)</th>
                  <th className="py-2.5 px-3">Hazard Class</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {chemData.items.map((i) => (
                  <tr key={i.n} className="hover:bg-slate-50/60">
                    <td className="py-2 px-3 font-bold text-slate-900">{i.n}</td>
                    <td className="py-2 px-3">{i.c}</td>
                    <td className="py-2 px-3 text-right font-black">{fmtNum(i.stock)} {i.u}</td>
                    <td className="py-2 px-3 text-right font-mono">₹{i.unitPrice}</td>
                    <td className="py-2 px-3 text-right font-bold text-emerald-700">₹{i.stockValue.toLocaleString('en-IN')}</td>
                    <td className="py-2 px-3 text-[11px] text-slate-500">
                      {i.c === 'Chemicals' ? 'Class 8 Corrosive' : i.c === 'Perfume' ? 'Class 3 Flammable' : 'Non-Hazardous'}
                    </td>
                    <td className="py-2 px-3 text-center">
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${i.status === 'Critical' ? 'bg-rose-100 text-rose-800' : i.status === 'Low Stock' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                        {i.status}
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
          TAB 5: CHEMICAL DAYBOOK & FORMULA BOM LINKAGE
          Transaction logs hidden by default; revealed via 'View Ledger' below summary bar
         ===================================================================== */}
      {activeTab === 'daybook' && (
        <div className="space-y-4">
          {/* Daybook header + unified tab bar: Inward · Outward · Ledger · Extra Issued */}
          <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3.5 sm:px-5 shadow-2xs space-y-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                  Chemical Daybook &amp; Stock Movement Ledger
                </div>
                <div className="text-[11px] text-slate-500">
                  {showDaybookExtraIssued
                    ? `${chemExtraIssuedCount} extra issue${chemExtraIssuedCount === 1 ? '' : 's'} logged against active production batches`
                    : showDaybookLedger
                      ? `Showing ${enrichedDaybook.length} of ${chemData.tx.length} recorded chemical movement entries`
                      : `${chemData.tx.length} movement entries archived · Post a movement, open the Ledger, or manage Extra Issued materials`}
                </div>
              </div>
            </div>

            {/* Primary Action Bar: Distinct Inward, Outward, Ledger & Extra Issued Tabs */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowDaybookLedger(false);
                  setShowDaybookExtraIssued(false);
                  openEntryFor('SLES Paste 70%', 'in');
                }}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                title="Post Inward Chemical Receipt (Supplier Shipment / GRN)"
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>Inward</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDaybookLedger(false);
                  setShowDaybookExtraIssued(false);
                  openEntryFor('SLES Paste 70%', 'out');
                }}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                title="Issue Chemicals to a Reactor Production Batch"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Outward</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDaybookExtraIssued(false);
                  setShowDaybookLedger((prev) => !prev);
                }}
                aria-pressed={showDaybookLedger}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer border ${
                  showDaybookLedger
                    ? 'bg-[#0F3460] text-white border-[#0F3460] shadow-sm ring-2 ring-blue-500/20'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
                }`}
                title="Open Detailed Chemical Transaction Ledger"
              >
                <Eye className="w-4 h-4" />
                <span>Ledger</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDaybookLedger(false);
                  setShowDaybookExtraIssued((prev) => !prev);
                }}
                aria-pressed={showDaybookExtraIssued}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer border ${
                  showDaybookExtraIssued
                    ? 'bg-purple-700 text-white border-purple-700 shadow-sm ring-2 ring-purple-500/20'
                    : 'bg-purple-50 hover:bg-purple-100 text-purple-900 border-purple-200'
                }`}
                title="Manage Extra Issued Chemicals linked to Active Production Batches"
              >
                <Boxes className="w-4 h-4" />
                <span>Extra Issued</span>
                {chemExtraIssuedCount > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-black font-mono ${
                      showDaybookExtraIssued ? 'bg-white/20 text-white' : 'bg-purple-200/80 text-purple-950'
                    }`}
                  >
                    {chemExtraIssuedCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {showDaybookExtraIssued ? (
            <ExtraIssuedMaterialsSection
              moduleType="chemical"
              stockItems={chemData.items}
              productionVouchers={productionVouchers}
              initialExtraIssues={extraMaterialIssues}
              currentUser={currentUser}
              onRefresh={onRefresh}
            />
          ) : !showDaybookLedger ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-8 shadow-2xs text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
                <FileText className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Chemical Godown Stock Movements</h3>
              <p className="text-xs text-slate-500 max-w-lg mx-auto">
                Choose <span className="font-bold text-emerald-700">Inward</span> to record supplier receipts,{' '}
                <span className="font-bold text-amber-700">Outward</span> to issue chemicals to a reactor batch,{' '}
                <span className="font-bold text-[#0F3460]">Ledger</span> to view and filter transaction records, or{' '}
                <span className="font-bold text-purple-700">Extra Issued</span> to log and track extra batch material issues.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search chemical, batch, supplier invoice..."
                    className="w-full sm:w-64 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                  />
                  <select
                    value={dbTypeFilter}
                    onChange={(e) => setDbTypeFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold"
                  >
                    <option value="all">All Movements ({chemData.tx.length})</option>
                    <option value="in">Supplier Receipts Only (+In)</option>
                    <option value="out">Reactor Batch Issues Only (−Out)</option>
                  </select>
                  <input
                    type="date"
                    value={dbDateFrom}
                    onChange={(e) => setDbDateFrom(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="date"
                    value={dbDateTo}
                    onChange={(e) => setDbDateTo(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="w-full overflow-x-auto max-h-[640px] overflow-y-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-20 shadow-sm">
                {/* SUPER-HEADER ROW: Categorized Functional Groups */}
                <tr className="text-[10px] font-black uppercase tracking-wider text-white border-b border-slate-700">
                  <th colSpan={2} className="py-2.5 px-3 bg-gradient-to-r from-slate-900 to-slate-800 border-r border-slate-700">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-sky-400" />
                      <span>1. Transaction Audit & Time</span>
                    </div>
                  </th>
                  <th colSpan={3} className="py-2.5 px-3 bg-gradient-to-r from-blue-950 to-indigo-900 border-r border-blue-800">
                    <div className="flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-blue-400" />
                      <span>2. Material Identification & Type</span>
                    </div>
                  </th>
                  <th colSpan={3} className="py-2.5 px-3 bg-gradient-to-r from-emerald-950 to-teal-900 border-r border-emerald-800">
                    <div className="flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5 text-emerald-400" />
                      <span>3. Physical Movement & Balance</span>
                    </div>
                  </th>
                  <th colSpan={3} className="py-2.5 px-3 bg-gradient-to-r from-purple-950 to-fuchsia-900 border-r border-purple-800">
                    <div className="flex items-center gap-1.5">
                      <Workflow className="w-3.5 h-3.5 text-purple-400" />
                      <span>4. Batch References & Allocation</span>
                    </div>
                  </th>
                  <th colSpan={2} className="py-2.5 px-3 bg-gradient-to-r from-slate-900 to-slate-950">
                    <div className="flex items-center gap-1.5">
                      <Scale className="w-3.5 h-3.5 text-amber-400" />
                      <span>5. Commercial Value & Actions</span>
                    </div>
                  </th>
                </tr>

                {/* SUB-HEADER ROW */}
                <tr className="bg-slate-100 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-600">
                  {/* 1. Audit */}
                  <th className="py-2.5 px-3 whitespace-nowrap min-w-[105px]">Date</th>
                  <th className="py-2.5 px-3 whitespace-nowrap min-w-[140px] border-r border-slate-200">Source & Logged By</th>

                  {/* 2. Material */}
                  <th className="py-2.5 px-3 whitespace-nowrap min-w-[190px]">Chemical Material SKU</th>
                  <th className="py-2.5 px-3 whitespace-nowrap min-w-[125px]">Item Type / Class</th>
                  <th className="py-2.5 px-3 whitespace-nowrap min-w-[130px] border-r border-slate-200">MSDS Hazard</th>

                  {/* 3. Physical Movement */}
                  <th className="py-2.5 px-3 whitespace-nowrap min-w-[110px]">Movement Type</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap min-w-[110px]">Movement Qty</th>
                  <th className="py-2.5 px-3 text-right bg-emerald-50/70 text-slate-900 whitespace-nowrap min-w-[110px] border-r border-slate-200">On-Hand Stock</th>

                  {/* 4. Batch Allocation */}
                  <th className="py-2.5 px-3 whitespace-nowrap min-w-[160px]">Batch Ref (BWO) / Inv</th>
                  <th className="py-2.5 px-3 whitespace-nowrap min-w-[170px]">Plant Line / Supplier</th>
                  <th className="py-2.5 px-3 whitespace-nowrap min-w-[140px] border-r border-slate-200">Target Product / BOM</th>

                  {/* 5. Value & Actions */}
                  <th className="py-2.5 px-3 text-right whitespace-nowrap min-w-[105px]">Valuation (₹)</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[85px]">ERP Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {enrichedDaybook.map((t, idx) => (
                  <tr key={t.id || `${t.d}-${t.i}-${idx}`} className="hover:bg-slate-50/90 transition-colors">
                    {/* 1. Date */}
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                      {t.d || 'undated'}
                    </td>

                    {/* Source & Logged By */}
                    <td className="py-2.5 px-3 border-r border-slate-200">
                      {t._u ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[9px] font-black uppercase bg-indigo-100 text-indigo-900 border border-indigo-200 w-fit">
                            Live ERP Entry
                          </span>
                          <span className="text-[10px] text-slate-500 font-medium truncate max-w-[130px]">
                            {t.by || 'Godown Operator'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-mono">Workbook Seed</span>
                      )}
                    </td>

                    {/* 2. Material SKU */}
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => setLedgerModal({ open: true, itemName: t.i })}
                        className="font-extrabold text-blue-900 hover:text-indigo-600 hover:underline text-left flex items-center gap-1 cursor-pointer"
                      >
                        <span>{t.i}</span>
                        <Eye className="w-3 h-3 text-slate-400 shrink-0" />
                      </button>
                    </td>

                    {/* Item Type / Class */}
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${t.category === 'Perfumes'
                          ? 'bg-pink-50 text-pink-700 border border-pink-200'
                          : t.category === 'Colours'
                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}
                      >
                        {t.category === 'Perfumes' ? '🌸 Perfume' : t.category === 'Colours' ? '🎨 Colour' : '⚗️ Industrial'}
                      </span>
                    </td>

                    {/* MSDS Hazard */}
                    <td className="py-2.5 px-3 border-r border-slate-200">
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[9px] font-black uppercase ${t.hazardClass?.includes('Corrosive')
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : t.hazardClass?.includes('Flammable')
                          ? 'bg-rose-100 text-rose-900 border border-rose-300'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}>
                        {t.hazardClass || 'Non-Hazardous'}
                      </span>
                    </td>

                    {/* 3. Movement Type */}
                    <td className="py-2.5 px-3">
                      {t.isOut ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          − Issue to Batch
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          + Inward Receipt
                        </span>
                      )}
                    </td>

                    {/* Movement Qty */}
                    <td className="py-2.5 px-3 text-right font-mono font-black text-[12px]">
                      {t.isOut ? (
                        <span className="text-amber-700">−{fmtNum(t.qty)} {t.uom}</span>
                      ) : (
                        <span className="text-emerald-700">+{fmtNum(t.qty)} {t.uom}</span>
                      )}
                    </td>

                    {/* On-Hand Stock */}
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 bg-emerald-50/40 border-r border-slate-200">
                      {fmtNum(t.stock)} {t.uom}
                    </td>

                    {/* 4. Batch Reference (BWO) / Invoice */}
                    <td className="py-2.5 px-3">
                      <span className={`px-1.5 py-0.5 rounded font-mono font-bold text-[10px] ${t.isOut
                        ? 'bg-purple-100 text-purple-900 border border-purple-200'
                        : 'bg-blue-100 text-blue-900 border border-blue-200'
                        }`}>
                        {t.batchRef}
                      </span>
                    </td>

                    {/* Plant Target / Supplier */}
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-800 truncate max-w-[160px]" title={t.targetPlant}>
                        {t.targetPlant}
                      </div>
                    </td>

                    {/* Target Product / BOM */}
                    <td className="py-2.5 px-3 border-r border-slate-200">
                      <div className="text-[11px] text-slate-600 truncate max-w-[130px]" title={t.targetProduct}>
                        {t.targetProduct}
                      </div>
                    </td>

                    {/* 5. Valuation (₹) */}
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                      ₹{t.val.toLocaleString('en-IN')}
                    </td>

                    {/* ERP Actions */}
                    <td className="py-2.5 px-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        {t._u && t.id && onDeleteGodownOp ? (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`Reverse chemical transaction "${t.i}" (${t.d})?`)) return;
                              try {
                                await onDeleteGodownOp(t.id);
                              } catch (err) {
                                notify(`❌ Reverse failed: ${err?.message || 'Error'}`);
                              }
                            }}
                            className="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-bold border border-rose-200 cursor-pointer transition"
                            title="Reverse this Transaction"
                          >
                            Reverse
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setLedgerModal({ open: true, itemName: t.i })}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition cursor-pointer"
                            title="View Material Ledger"
                          >
                            <Eye className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          ENTERPRISE 90% VIEWPORT MODAL: POST CHEMICAL GODOWN MOVEMENT (+IN / −OUT)
         ===================================================================== */}
      {!isStockModalsBlocked && entryModal.open && (() => {
        const isInward = entryModal.tp === 'in';
        const isOutward = entryModal.tp === 'out';
        const curItem = chemData.items.find((x) => x.n === entryModal.i) || chemData.items[0];
        const enteredQty = parseFloat(entryModal.q) || 0;
        const currentStock = curItem ? Number(curItem.stock || 0) : 0;
        const unitPrice = curItem ? Number(curItem.unitPrice || 95) : 95;
        const totalValuation = Math.round(enteredQty * unitPrice);
        const projectedStock = isInward ? currentStock + enteredQty : currentStock - enteredQty;
        const isInsufficient = isOutward && enteredQty > currentStock;
        const recentTx = chemData.tx.filter((t) => normName(t.i) === normName(entryModal.i)).slice(0, 5);
        const filteredIssuedVouchers = isOutward
          ? (liveIssuedVouchers || []).filter((v) => {
              if (!showAllVoucherStatuses && v.is_completed) return false;
              if (voucherDateFilter && String(v.voucher_date || '') !== voucherDateFilter) return false;
              const q = voucherSearchQuery.trim().toLowerCase();
              if (!q) return true;
              return (
                String(v.voucher_no || '').toLowerCase().includes(q) ||
                String(v.batch_no || '').toLowerCase().includes(q) ||
                String(v.finished_product || '').toLowerCase().includes(q)
              );
            })
          : [];

        return (
          <div
            className={
              isOutward
                ? 'fixed inset-0 z-50 w-screen h-dvh bg-white overflow-hidden'
                : 'fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-4 overflow-hidden'
            }
          >
            <form
              onSubmit={handleSaveEntry}
              className={
                isOutward
                  ? 'w-full h-full max-w-none max-h-none bg-white flex flex-col overflow-hidden'
                  : 'w-[96vw] sm:w-[92vw] h-[94dvh] sm:h-[90dvh] max-w-[1440px] max-h-[94dvh] bg-white rounded-2xl shadow-2xl border border-slate-200/90 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200'
              }
            >
              {/* Fixed Header */}
              <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0 bg-white">
                <div className="flex items-center gap-3">
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-xs text-white ${isInward
                      ? 'bg-gradient-to-br from-emerald-600 to-teal-700'
                      : 'bg-gradient-to-br from-amber-500 via-orange-600 to-purple-700'
                      }`}
                  >
                    {isInward ? (
                      <Plus className="w-5 h-5" />
                    ) : (
                      <ArrowRight className="w-5 h-5" />
                    )}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-black text-slate-900 tracking-tight">
                        Post Chemical Godown Movement ({isInward ? '+Stock Inward Receipt' : '−Reactor Batch Consumption'})
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${isInward
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-amber-100 text-amber-900 border border-amber-300'
                          }`}
                      >
                        {isInward ? '+INWARD RECEIPT' : '−REACTOR ISSUE'}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {isOutward ? 'Full-Viewport Split Workspace' : '90% Viewport Mode'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      {isInward
                        ? 'Material Ledger Inward Stock Receipt & Supplier Reconciliation • Real-Time Stock Sync'
                        : 'Full-Screen Side-by-Side Reactor Issue Form & Live Production Voucher Reference • Real-Time Stock Reconciliation'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeEntryModal}
                    className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center transition cursor-pointer"
                    title="Close Workspace"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Error banner if any */}
              {entryModal.error && (
                <div className="px-6 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2 shrink-0">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{entryModal.error}</span>
                </div>
              )}

              {/* 2-Column Responsive Split Viewport Body (55% Left Form / 45% Right Reference & Inline Voucher Preview in Outward Mode) */}
              <div
                className={
                  isOutward
                    ? 'flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-[55%_45%] min-h-0'
                    : 'flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-0'
                }
              >
                {/* LEFT COLUMN - Primary Movement Form (100% Unobstructed & Interactive) */}
                <div
                  className={`${
                    isOutward ? '' : 'lg:col-span-7'
                  } h-full overflow-y-auto p-6 space-y-5 bg-white`}
                >
                  {/* Movement Classification — Mutually Exclusive Active Mode Card Only */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Movement Classification &amp; Workflow
                    </label>
                    {isInward ? (
                      <div className="p-3.5 rounded-xl border border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20 shadow-xs flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 font-black">
                            +In
                          </div>
                          <div>
                            <div className="text-xs font-black text-slate-900">+ Inward Stock Receipt</div>
                            <div className="text-[10px] text-slate-500">Supplier Purchase Order / GRN / Transfer</div>
                          </div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black uppercase tracking-wider shrink-0">
                          Active Mode
                        </span>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-xl border border-amber-600 bg-amber-50/70 ring-2 ring-amber-500/20 shadow-xs flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-900 flex items-center justify-center shrink-0 font-black">
                            −Out
                          </div>
                          <div>
                            <div className="text-xs font-black text-slate-900">− Issue to Reactor Batch</div>
                            <div className="text-[10px] text-slate-500">Production Work Order (BWO) Compounding</div>
                          </div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase tracking-wider shrink-0">
                          Active Mode
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Card 1: Material SKU & Live Stock Health Status */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                        <Tag className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Target Chemical Material SKU</span>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${curItem?.status === 'Critical' ? 'bg-rose-100 text-rose-800' : curItem?.status === 'Low Stock' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                        {curItem?.status || 'OK'} Status
                      </span>
                    </div>

                    <div>
                      <select
                        value={entryModal.i}
                        onChange={(e) => {
                          const chosen = chemData.items.find((x) => x.n === e.target.value);
                          setEntryModal((p) => ({
                            ...p,
                            i: e.target.value,
                            p: p.tp === 'in'
                              ? (chosen?.vendorName || 'Mahavir SS Chemicals')
                              : (chosen?.latestBatchReactor || 'Main Slurry Reactor #1 (5,000L)'),
                            r: p.tp === 'in'
                              ? `INV-CH-${Math.floor(100 + Math.random() * 899)}`
                              : (chosen?.latestBatchNo || `BWO-2026-${Math.floor(1100 + Math.random() * 90)}`),
                            targetProduct: p.tp === 'out'
                              ? (chosen?.latestBatchProduct || (chosen?.formulaNames?.split(',')[0] || 'Nygra Plus Matic Liquid 5kg'))
                              : ''
                          }));
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                      >
                        {chemData.items.map((it) => (
                          <option key={it.n} value={it.n}>
                            [{it.c}] {it.n} — (Available: {fmtNum(it.stock)} {it.u}) • ₹{it.unitPrice}/{it.u}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Live Stock & Projection Strip */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs pt-1">
                      <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                        <div className="text-[10px] text-slate-400 font-bold uppercase">Current On-Hand</div>
                        <div className="text-sm font-black font-mono text-slate-900 mt-0.5">
                          {fmtNum(currentStock)} <span className="text-[10px] font-bold text-slate-500">{curItem?.u || 'KG'}</span>
                        </div>
                      </div>

                      <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                        <div className="text-[10px] text-slate-400 font-bold uppercase">Procurement Rate</div>
                        <div className="text-sm font-black font-mono text-slate-900 mt-0.5">
                          ₹{fmtNum(unitPrice)} <span className="text-[10px] font-bold text-slate-500">/{curItem?.u || 'KG'}</span>
                        </div>
                      </div>

                      <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                        <div className="text-[10px] text-slate-400 font-bold uppercase">Safety Buffer / ROL</div>
                        <div className="text-sm font-black font-mono text-slate-700 mt-0.5">
                          {fmtNum(curItem?.minStock || 0)} / {fmtNum(curItem?.reorderLvl || 0)}
                        </div>
                      </div>

                      <div className={`p-2.5 rounded-lg border ${isInsufficient
                        ? 'bg-rose-50 border-rose-300 text-rose-900'
                        : isInward
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-blue-50 border-blue-200 text-blue-900'
                        }`}>
                        <div className="text-[10px] font-bold uppercase">Projected Stock</div>
                        <div className="text-sm font-black font-mono mt-0.5">
                          {fmtNum(projectedStock)} {curItem?.u || 'KG'}
                        </div>
                      </div>
                    </div>

                    {isInsufficient && (
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>⚠️ Insufficient physical stock! Maximum available to issue is {fmtNum(currentStock)} {curItem?.u || 'KG'}.</span>
                      </div>
                    )}
                  </div>

                  {/* Card 2: Date, Quantity, and Quick Buttons */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                        <Scale className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Movement Posting Details &amp; Valuation</span>
                      </div>
                      <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-lg border border-emerald-300">
                        Transaction Valuation: ₹{totalValuation.toLocaleString('en-IN')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      <div className="md:col-span-4">
                        <label className="block text-xs font-bold text-slate-700 mb-1">Transaction Date</label>
                        <input
                          type="date"
                          required
                          value={entryModal.d}
                          onChange={(e) => setEntryModal({ ...entryModal, d: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div className="md:col-span-8">
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Movement Quantity ({curItem?.u || 'KG'}) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          placeholder="e.g. 150.00"
                          value={entryModal.q}
                          onChange={(e) => setEntryModal({ ...entryModal, q: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-black text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Quick Quantity Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Quick Select:</span>
                      {[25, 50, 100, 200, 500].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setEntryModal((p) => ({ ...p, q: amt }))}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-mono font-bold text-slate-700 transition cursor-pointer"
                        >
                          +{amt} {curItem?.u || 'KG'}
                        </button>
                      ))}
                      {isOutward && currentStock > 0 && (
                        <button
                          type="button"
                          onClick={() => setEntryModal((p) => ({ ...p, q: currentStock }))}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[11px] font-mono font-black text-indigo-700 transition cursor-pointer"
                        >
                          Max All ({fmtNum(currentStock)} {curItem?.u || 'KG'})
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Card 3: Strictly Mode-Isolated Workflow Section (Zero Field Bleed) */}
                  {isInward ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                        <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Supplier Invoicing &amp; Receiving Spec</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="md:col-span-6">
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Approved Chemical Supplier
                          </label>
                          <input
                            type="text"
                            list="chemical-supplier-suggestions"
                            placeholder="e.g. Mahavir SS Chemicals"
                            value={entryModal.p}
                            onChange={(e) => setEntryModal({ ...entryModal, p: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-emerald-500 focus:outline-none"
                          />
                          <datalist id="chemical-supplier-suggestions">
                            <option value="Mahavir SS Chemicals" />
                            <option value="Nirma Chemical Division" />
                            <option value="Galaxy Surfactants Ltd" />
                            <option value="Aroma & Fine Perfumery" />
                            <option value="Asian Colour & Chemicals" />
                          </datalist>
                        </div>

                        <div className="md:col-span-6">
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Vendor Invoice / Delivery Challan Ref
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              placeholder="e.g. INV-CH-481"
                              value={entryModal.r}
                              onChange={(e) => setEntryModal({ ...entryModal, r: e.target.value })}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-emerald-900 focus:border-emerald-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const newRef = `INV-CH-${Math.floor(100 + Math.random() * 899)}`;
                                setEntryModal((p) => ({ ...p, r: newRef }));
                              }}
                              className="px-2.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold transition shrink-0 cursor-pointer"
                              title="Auto-Generate Invoice Reference"
                            >
                              ⚡ Auto
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                        <Workflow className="w-3.5 h-3.5 text-purple-600" />
                        <span>Factory Reactor &amp; Work Order Allocation</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="md:col-span-6">
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Factory Reactor Line / Mixing Kettle
                          </label>
                          <input
                            type="text"
                            list="reactor-only-suggestions"
                            placeholder="e.g. Main Slurry Reactor #1 (5,000L)"
                            value={entryModal.p}
                            onChange={(e) => setEntryModal({ ...entryModal, p: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-indigo-500 focus:outline-none"
                          />
                          <datalist id="reactor-only-suggestions">
                            <option value="Main Slurry Reactor #1 (5,000L)" />
                            <option value="HDPE/PP Acid-Resistant Reactor #4 (1,000L)" />
                            <option value="SS Aroma Perfume Kettle #2 (500L)" />
                            <option value="Color Blending Kettle #3 (250L)" />
                            <option value="Perinna Detergent Ribbon Blender #1 (2,000 KG)" />
                            <option value="Floor Cleaner Jacketed Tank #5 (1,500L)" />
                          </datalist>
                        </div>

                        <div className="md:col-span-6">
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Batch Work Order Reference (BWO)
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              placeholder="e.g. BWO-2026-1129"
                              value={entryModal.r}
                              onChange={(e) => setEntryModal({ ...entryModal, r: e.target.value })}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-purple-900 focus:border-indigo-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const newRef = `BWO-2026-${Math.floor(1100 + Math.random() * 90)}`;
                                setEntryModal((p) => ({ ...p, r: newRef }));
                              }}
                              className="px-2.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold transition shrink-0 cursor-pointer"
                              title="Auto-Generate BWO Reference"
                            >
                              ⚡ Auto
                            </button>
                          </div>
                        </div>

                        <div className="md:col-span-12">
                          <label className="block text-xs font-bold text-slate-700 mb-1">Target Finished Good Product / Formula</label>
                          <input
                            type="text"
                            list="product-formula-suggestions"
                            placeholder="e.g. Nygra Plus Matic Liquid 5kg"
                            value={entryModal.targetProduct || ''}
                            onChange={(e) => setEntryModal({ ...entryModal, targetProduct: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-indigo-500 focus:outline-none"
                          />
                          <datalist id="product-formula-suggestions">
                            <option value="Nygra Plus Matic Liquid 5kg" />
                            <option value="Nygra Dishwash Gel 500mlx2 Combo" />
                            <option value="Nygra Phenyle 1Ltr*2 Combo" />
                            <option value="Perinna Detergent Powder 4kg" />
                            <option value="Nygra Toilet Cleaner Combo 500ml x 2" />
                            <option value="Shilah Clorux 250Mlx30" />
                          </datalist>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Card 4: Mode-Specific Remarks & Quality Log */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isInward
                        ? 'Receiving Remarks & Quality Log (Optional)'
                        : 'Dispensing Remarks & Quality Log (Optional)'}
                    </label>
                    <textarea
                      rows={2}
                      placeholder={
                        isInward
                          ? 'Enter supplier delivery notes, COA / purity check, drum seal condition, or receiving remarks...'
                          : 'Enter reactor shift notes, temperature, purity check or dispenser operator comments...'
                      }
                      value={entryModal.notes || ''}
                      onChange={(e) => setEntryModal({ ...entryModal, notes: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* RIGHT COLUMN - Strictly Mode-Scoped Reference & Inline Production Voucher Preview */}
                <div
                  className={`${
                    isOutward ? '' : 'lg:col-span-5'
                  } h-full overflow-y-auto p-6 bg-slate-50/90 border-t lg:border-t-0 lg:border-l border-slate-200 space-y-4`}
                >
                  {/* Outward-Only Panel: Integrated Issued Production Vouchers List OR Inline Read-Only Voucher Preview */}
                  {isOutward && (
                    previewIssuedVoucher ? (
                      <ProductionVoucherInlinePanel
                        voucher={previewIssuedVoucher}
                        onBack={() => setPreviewIssuedVoucher(null)}
                      />
                    ) : (
                    <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-black text-indigo-950 uppercase tracking-wider">
                          <FileText className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Issued Production Vouchers</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-black font-mono text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                            {filteredIssuedVouchers.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowAllVoucherStatuses((prev) => !prev)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                              showAllVoucherStatuses
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                            title="Toggle between Active Issued vouchers and All vouchers"
                          >
                            {showAllVoucherStatuses ? 'All Runs' : 'Active Only'}
                          </button>
                        </div>
                      </div>

                      {/* Lightweight Search & Optional Date Filter */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <div className="sm:col-span-7 relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={voucherSearchQuery}
                            onChange={(e) => setVoucherSearchQuery(e.target.value)}
                            placeholder="Search voucher, batch, product…"
                            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-[11px] text-slate-800 focus:outline-none focus:border-indigo-400"
                          />
                        </div>
                        <div className="sm:col-span-5 flex items-center gap-1">
                          <input
                            type="date"
                            value={voucherDateFilter}
                            onChange={(e) => setVoucherDateFilter(e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-[11px] font-mono text-slate-700 focus:outline-none focus:border-indigo-400"
                            title="Filter by Voucher Date"
                          />
                          {voucherDateFilter && (
                            <button
                              type="button"
                              onClick={() => setVoucherDateFilter('')}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 cursor-pointer shrink-0"
                              title="Clear date filter"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Scrollable Compact Voucher List Cards */}
                      <div className="space-y-2 max-h-[calc(100dvh-390px)] min-h-[240px] overflow-y-auto pr-1">
                        {loadingIssuedVouchers && filteredIssuedVouchers.length === 0 ? (
                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                            Syncing Issued Production Vouchers…
                          </div>
                        ) : filteredIssuedVouchers.length === 0 ? (
                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                            No {showAllVoucherStatuses ? '' : 'active '}issued production vouchers match your filter.
                          </div>
                        ) : (
                          filteredIssuedVouchers.map((v) => {
                            const isSelected =
                              selectedIssuedVoucherId === v.id ||
                              (entryModal.r &&
                                String(entryModal.r).trim().toLowerCase() === String(v.batch_no || '').trim().toLowerCase());
                            return (
                              <div
                                key={v.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => {
                                  setSelectedIssuedVoucherId(v.id);
                                  setEntryModal((p) => ({
                                    ...p,
                                    r: v.batch_no || p.r,
                                    targetProduct: v.finished_product || p.targetProduct
                                  }));
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setSelectedIssuedVoucherId(v.id);
                                    setEntryModal((p) => ({
                                      ...p,
                                      r: v.batch_no || p.r,
                                      targetProduct: v.finished_product || p.targetProduct
                                    }));
                                  }
                                }}
                                className={`w-full p-3 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-2.5 ${
                                  isSelected
                                    ? 'bg-indigo-50/80 border-indigo-400 ring-1 ring-indigo-400/70 shadow-2xs'
                                    : 'bg-slate-50/70 hover:bg-slate-100/80 border-slate-200'
                                }`}
                              >
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono font-black text-indigo-800 text-xs">
                                      {v.voucher_no}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-[10px] text-slate-700">
                                      {v.batch_no}
                                    </span>
                                  </div>
                                  <div
                                    className="text-xs font-bold text-slate-900 truncate"
                                    title={v.finished_product}
                                  >
                                    {v.finished_product}
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-500">
                                    {v.voucher_date}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPreviewIssuedVoucher(v);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow-2xs transition cursor-pointer shrink-0"
                                  title="Open Production Voucher inline on the right without blocking the form"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View</span>
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                    )
                  )}

                  {/* Recent Daybook Movements for this SKU */}
                  <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                        <Clock className="w-3.5 h-3.5 text-slate-600" />
                        <span>Recent Ledger Daybook Movements</span>
                      </div>
                      <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                        Audit Trail
                      </span>
                    </div>

                    {recentTx.length > 0 ? (
                      <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
                        {recentTx.map((t, idx) => (
                          <div key={idx} className="p-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                            <div>
                              <div className="font-mono font-bold text-slate-800">{t.d}</div>
                              <div className="text-[10px] text-slate-500 truncate max-w-[160px]">{t.r || t.p || 'Ledger Entry'}</div>
                            </div>
                            <div className="text-right font-mono font-black text-xs">
                              {Number(t.n || 0) > 0 ? (
                                <span className="text-emerald-700">+{fmtNum(t.n)} {curItem?.u || 'KG'}</span>
                              ) : (
                                <span className="text-amber-700">−{fmtNum(t.o)} {curItem?.u || 'KG'}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500">
                        No previous daybook postings recorded for this SKU.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Fixed Footer */}
              <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  {isInsufficient ? (
                    <div className="text-xs font-black text-rose-700 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{NEGATIVE_STOCK_ERROR}</span>
                    </div>
                  ) : (
                    <div className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>
                        ✅ Validated: <span className="font-mono font-black text-slate-900">{fmtNum(projectedStock)} {curItem?.u || 'KG'}</span> will remain in Central Chemical Godown.
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeEntryModal}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isInsufficient || enteredQty <= 0}
                    className={`px-5 py-2 rounded-xl text-white text-xs font-black shadow-md transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${isInward
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 shadow-emerald-900/20'
                      : 'bg-gradient-to-r from-amber-600 via-orange-600 to-purple-700 hover:from-amber-700 hover:to-purple-800 shadow-purple-900/20'
                      }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>{isInward ? 'Confirm & Post Inward Receipt' : 'Confirm & Post Batch Issue'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        );
      })()}

      {/* SMART CHEMICAL PURCHASE ORDER & MULTI-PLATFORM DISPATCH SUITE */}
      {!isQcOrAuditNoPoModal && (
        <SmartChemicalPurchaseOrderModal
          open={poModal.open}
          poData={poModal}
          chemicalCatalog={chemData.items}
          currentUser={currentUser}
          onClose={() => setPoModal((p) => ({ ...p, open: false }))}
          onSubmitPo={async (poPayload) => {
            const poNumber = poPayload.no || poPayload.po_no || `PO-CH-2026-${Math.floor(100 + Math.random() * 900)}`;
            const poDate = poPayload.d || poPayload.order_date || new Date().toISOString().slice(0, 10);
            const poVendor = poPayload.v || poPayload.vendor || 'Mahavir SS Chemicals';
            const poMaterial = poPayload.mat || poPayload.material || 'SLES Paste 70%';
            const poQty = Number(poPayload.q || poPayload.qty || 1500);
            const poPrice = Number(poPayload.pr || poPayload.rate || 82.5);
            const poEta = poPayload.eta || poPayload.expected_date || new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10);

            if (onAddGodownOp) {
              await onAddGodownOp({
                k: 'po',
                no: poNumber,
                d: poDate,
                v: poVendor,
                mat: poMaterial,
                q: poQty,
                pr: poPrice,
                eta: poEta,
                st: 'Ordered',
                by_role: currentUser?.role_title || poPayload.authorized_role || poPayload.by_role,
                by_user: currentUser?.full_name || poPayload.authorized_by || poPayload.by_user
              });
            }
            setPoModal((p) => ({
              ...p,
              isNew: false,
              poNo: poNumber,
              no: poNumber,
              vendor: poVendor,
              v: poVendor,
              material: poMaterial,
              mat: poMaterial,
              qty: poQty,
              q: poQty,
              rate: poPrice,
              pr: poPrice,
              expectedDate: poEta,
              eta: poEta
            }));
            notify(`✅ Created & Authorized Chemical Purchase Order ${poNumber} for ${poQty.toLocaleString('en-IN')} KG of ${poMaterial}`);
          }}
        />
      )}

      {/* MODAL: NEW CHEMICAL GRN */}
      {grnModal.open && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (onCreateGrn) {
                await onCreateGrn({
                  ...grnModal,
                  material_category: 'Chemical Raw Material',
                  received_by: currentUser?.full_name || 'Anandakrishnan P. (Chemical Stock In-Charge)'
                });
              }
              setGrnModal({ ...grnModal, open: false });
              notify(`✅ Logged Chemical GRN for ${grnModal.item_name} (Awaiting Lab QC Release)`);
            }}
            className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 shadow-xl"
          >
            <h3 className="text-base font-extrabold text-slate-900">🔬 Log New Chemical Inward GRN</h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Chemical Material</label>
              <select
                value={grnModal.item_name}
                onChange={(e) => setGrnModal({ ...grnModal, item_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
              >
                {chemData.items.map((it) => (
                  <option key={it.n} value={it.n}>
                    {it.n}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">PO Reference</label>
                <input
                  type="text"
                  value={grnModal.po_no}
                  onChange={(e) => setGrnModal({ ...grnModal, po_no: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Received Qty (KG)</label>
                <input
                  type="number"
                  value={grnModal.received_qty}
                  onChange={(e) => setGrnModal({ ...grnModal, received_qty: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGrnModal({ ...grnModal, open: false })}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0F3460] text-white text-xs font-bold cursor-pointer"
              >
                Submit GRN to Lab QC
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CHRONOLOGICAL RUNNING BALANCE LEDGER */}
      {ledgerModal.open && ledgerData && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-4 sm:p-6 w-full max-w-3xl max-h-[85dvh] overflow-y-auto space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  📖 Chemical Running Balance Ledger — {ledgerData.item.n}
                </h3>
                <p className="text-xs text-slate-500">
                  Category: {ledgerData.item.c} • Opening: {fmtNum(ledgerData.item.o)} KG • Closing:{' '}
                  <strong>{fmtNum(ledgerData.item.stock)} KG</strong>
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
                    <th className="py-2 px-3">Supplier / Batch</th>
                    <th className="py-2 px-3">Ref</th>
                    <th className="py-2 px-3 text-right">+ In (KG)</th>
                    <th className="py-2 px-3 text-right">− Out (KG)</th>
                    <th className="py-2 px-3 text-right">Running Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledgerData.ledgerRows.map((r, i) => (
                    <tr key={i}>
                      <td className="py-2 px-3 font-mono">{r.d || 'undated'}</td>
                      <td className="py-2 px-3">{r.p || '—'}</td>
                      <td className="py-2 px-3 font-mono text-slate-500">{r.r || '—'}</td>
                      <td className="py-2 px-3 text-right font-mono text-emerald-700">
                        {r.n > 0 ? `+${fmtNum(r.n)}` : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-amber-700">
                        {r.o > 0 ? `−${fmtNum(r.o)}` : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-extrabold">
                        {fmtNum(r.bal)} KG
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
          ENTERPRISE MODAL: ADD / EDIT CHEMICAL, PERFUME OR COLOUR SKU
         ===================================================================== */}
      {/* =====================================================================
          ENTERPRISE 90% VIEWPORT MODAL: ADD / EDIT CHEMICAL RAW MATERIAL
         ===================================================================== */}
      {!isStockModalsBlocked && chemicalModal.open && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-4 overflow-hidden">
          <form
            onSubmit={handleSaveChemical}
            className="w-[96vw] sm:w-[92vw] h-[94dvh] sm:h-[90dvh] max-w-[1440px] max-h-[94dvh] bg-white rounded-2xl shadow-2xl border border-slate-200/90 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200"
          >
            {/* Header: fixed */}
            <div className="px-6 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
              <div className="flex items-center gap-3">
                <span
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-xs text-white ${chemicalModal.category === 'Perfumes'
                    ? 'bg-gradient-to-br from-pink-500 to-rose-600'
                    : chemicalModal.category === 'Colours'
                      ? 'bg-gradient-to-br from-purple-500 to-indigo-600'
                      : 'bg-gradient-to-br from-blue-600 to-cyan-600'
                    }`}
                >
                  {chemicalModal.category === 'Perfumes' ? (
                    <Droplets className="w-5 h-5" />
                  ) : chemicalModal.category === 'Colours' ? (
                    <Sparkles className="w-5 h-5" />
                  ) : (
                    <FlaskConical className="w-5 h-5" />
                  )}
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-slate-900 tracking-tight">
                      {chemicalModal.isEdit
                        ? `Edit Material: ${chemicalModal.name}`
                        : `Add New ${chemicalModal.category === 'Perfumes' ? 'Fine Perfume / Fragrance' : chemicalModal.category === 'Colours' ? 'Colour / Dye' : 'Chemical / Raw Material'}`}
                    </h3>
                    <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                      {chemicalModal.isEdit ? (chemicalModal.id || 'SKU') : 'NEW SKU'}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      90% Viewport Mode
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    {chemicalModal.isEdit
                      ? 'Update master stock register specs, safety buffers, lead time or supplier rate'
                      : 'Register a new active raw material SKU into the Central Chemical Godown & MRP Engine'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setChemicalModal((p) => ({ ...p, open: false }))}
                  className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Error banner if any */}
            {chemicalModal.error && (
              <div className="px-6 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2 shrink-0">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{chemicalModal.error}</span>
              </div>
            )}

            {/* 2-Column Responsive Viewport Body */}
            <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-0">
              {/* LEFT COLUMN (7 cols) - Primary Master Register Inputs */}
              <div className="lg:col-span-7 h-full overflow-y-auto p-6 space-y-5 bg-white">
                {/* Category Selector Pills */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Material Classification Category
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { id: 'Chemicals', label: '⚗️ Industrial Chemical', desc: 'Surfactants, Acids, Alkalis, Builders' },
                      { id: 'Perfumes', label: '🌸 Fine Perfume / Aroma', desc: 'Fragrances, Essential Oils' },
                      { id: 'Colours', label: '🎨 Industrial Colour / Dye', desc: 'Liquid Dyes, Pigments, Speckles' }
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setChemicalModal((p) => ({
                            ...p,
                            category: cat.id,
                            unit_price: p.unit_price || (cat.id === 'Perfumes' ? 1200 : cat.id === 'Colours' ? 650 : 95),
                            min_reorder_level: p.min_reorder_level || (cat.id === 'Colours' ? 2 : cat.id === 'Perfumes' ? 10 : 100),
                            reorder_level: p.reorder_level || (cat.id === 'Colours' ? 5 : cat.id === 'Perfumes' ? 25 : 200),
                            lead_time: cat.id === 'Perfumes' ? '7 Days' : '4 Days',
                            hazard_class: cat.id === 'Perfumes' ? 'Class 3 Flammable' : 'Non-Hazardous',
                            storage_spec: cat.id === 'Perfumes' ? 'Airtight Aluminium Bottle (<25°C)' : 'HDPE Carboy / Drum'
                          }));
                        }}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${chemicalModal.category === cat.id
                          ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-500/20 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                      >
                        <div className="text-xs font-black text-slate-900">{cat.label}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{cat.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Section 1: Name, Sub-category, UOM */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                    <Tag className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Item Identification & Basic Specs</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-6">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Chemical / Material SKU Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={
                          chemicalModal.category === 'Perfumes'
                            ? 'e.g. Perfume: White Sandalwood 402'
                            : chemicalModal.category === 'Colours'
                              ? 'e.g. Colour - Bright Emerald Green'
                              : 'e.g. Sodium Lauryl Ether Sulfate 28%'
                        }
                        value={chemicalModal.name}
                        onChange={(e) => setChemicalModal({ ...chemicalModal, name: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-indigo-500 focus:outline-none"
                      />
                      {chemicalModal.isEdit && (
                        <p className="text-[10px] text-slate-400 mt-1">
                          ℹ️ Name changes automatically cascade to all historical inward and outward daybook ledgers.
                        </p>
                      )}
                    </div>

                    <div className="md:col-span-4">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Sub-Category / Chemical Class
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Anionic Surfactant / Acid"
                        value={chemicalModal.sub_category}
                        onChange={(e) => setChemicalModal({ ...chemicalModal, sub_category: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">Unit of Measure</label>
                      <select
                        value={chemicalModal.uom}
                        onChange={(e) => setChemicalModal({ ...chemicalModal, uom: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="KG">KG (Kilograms)</option>
                        <option value="Ltr">Ltr (Litres)</option>
                        <option value="GM">GM (Grams)</option>
                        <option value="pcs">pcs (Pieces)</option>
                        <option value="Drum">Drum (Barrels)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Section 2: Opening Stock, Rate, Minimum Buffer, Reorder Level */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                      <Package className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Stock Levels, Valuation & MRP Buffers</span>
                    </div>
                    {/* Live Valuation calculation badge */}
                    <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-lg border border-emerald-300">
                      Opening Valuation: ₹{Math.round((parseFloat(chemicalModal.opening_stock) || 0) * (parseFloat(chemicalModal.unit_price) || 0)).toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Opening Stock ({chemicalModal.uom})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={chemicalModal.opening_stock}
                        onChange={(e) => setChemicalModal({ ...chemicalModal, opening_stock: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Unit Rate (₹/{chemicalModal.uom})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="95.00"
                        value={chemicalModal.unit_price}
                        onChange={(e) => setChemicalModal({ ...chemicalModal, unit_price: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Min Buffer ({chemicalModal.uom})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="25"
                        value={chemicalModal.min_reorder_level}
                        onChange={(e) => setChemicalModal({ ...chemicalModal, min_reorder_level: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Reorder Level ({chemicalModal.uom})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="50"
                        value={chemicalModal.reorder_level}
                        onChange={(e) => setChemicalModal({ ...chemicalModal, reorder_level: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 3: Vendor, Lead Time, Hazard Class, Storage Spec */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                    <Building2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Procurement & Safety / Containment</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-5">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Approved Preferred Supplier
                      </label>
                      <input
                        type="text"
                        list="vendor-suggestions"
                        placeholder="e.g. Mahavir SS Chemicals"
                        value={chemicalModal.preferred_vendor}
                        onChange={(e) => setChemicalModal({ ...chemicalModal, preferred_vendor: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-indigo-500 focus:outline-none"
                      />
                      <datalist id="vendor-suggestions">
                        <option value="Mahavir SS Chemicals" />
                        <option value="Nirma Chemical Division" />
                        <option value="Galaxy Surfactants Ltd" />
                        <option value="Aroma & Fine Perfumery" />
                        <option value="Asian Colour & Chemicals" />
                        <option value="Fine Organics Ltd" />
                        <option value="Tata Chemicals Ltd" />
                      </datalist>
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">Lead Time</label>
                      <select
                        value={chemicalModal.lead_time}
                        onChange={(e) => setChemicalModal({ ...chemicalModal, lead_time: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="2 Days">2 Days</option>
                        <option value="3 Days">3 Days</option>
                        <option value="4 Days">4 Days</option>
                        <option value="7 Days">7 Days</option>
                        <option value="10 Days">10 Days</option>
                        <option value="14 Days">14 Days</option>
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        MSDS Hazard
                      </label>
                      <select
                        value={chemicalModal.hazard_class}
                        onChange={(e) => setChemicalModal({ ...chemicalModal, hazard_class: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="Non-Hazardous">Non-Hazardous</option>
                        <option value="Class 8 Corrosive">Class 8 Corrosive</option>
                        <option value="Class 3 Flammable">Class 3 Flammable</option>
                        <option value="Class 6 Irritant">Class 6 Toxic/Irritant</option>
                        <option value="Class 5 Oxidizer">Class 5 Oxidizer</option>
                      </select>
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Storage & Containment
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. HDPE Carboy / Drum"
                        value={chemicalModal.storage_spec}
                        onChange={(e) => setChemicalModal({ ...chemicalModal, storage_spec: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 4: Formulation & Application Notes */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Formulation & Application Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Enter batch dosage limits, pH active matter, reactor sequence or MSDS handling guidelines..."
                    value={chemicalModal.notes}
                    onChange={(e) => setChemicalModal({ ...chemicalModal, notes: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* RIGHT COLUMN (5 cols) - Production Batch References, Formulas & Category Benchmarks */}
              <div className="lg:col-span-5 h-full overflow-y-auto p-6 bg-slate-50/90 border-t lg:border-t-0 lg:border-l border-slate-200 space-y-4">
                {/* 1. Production Batch Work Orders (BWO) */}
                <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-black text-purple-900 uppercase tracking-wider">
                      <Workflow className="w-3.5 h-3.5 text-purple-600" />
                      <span>Production Batch Work Orders</span>
                    </div>
                    <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200">
                      BWO Linkage
                    </span>
                  </div>

                  {(() => {
                    const matchedBatches = batchUsageMap.get(normName(chemicalModal.name)) || [];
                    if (matchedBatches.length > 0) {
                      return (
                        <div className="space-y-2">
                          <p className="text-[11px] text-slate-500">
                            Active reactor work orders currently consuming or allocated this material:
                          </p>
                          <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-1">
                            {matchedBatches.map((b) => (
                              <div key={b.batchId} className="p-2.5 rounded-lg bg-purple-50/50 border border-purple-100 flex items-center justify-between text-xs">
                                <div>
                                  <div className="font-mono font-black text-purple-900">{b.batchNo}</div>
                                  <div className="text-[11px] font-semibold text-slate-700 truncate max-w-[200px]">{b.productName}</div>
                                  <div className="text-[10px] text-slate-400">{b.date} • {b.reactor}</div>
                                </div>
                                <div className="text-right">
                                  <div className="font-mono font-black text-purple-700">{b.qty} {b.uom}</div>
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-purple-100 text-purple-800">
                                    {b.status}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                        <div className="font-bold text-slate-800 flex items-center gap-1">
                          <Info className="w-3.5 h-3.5 text-slate-400" />
                          <span>Standard Plant Work Orders</span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Batches scheduled on reactor vessels will auto-deduct this SKU when issued by batch work order reference (e.g. <span className="font-mono font-bold text-purple-700">{getDeterministicBwo(chemicalModal.name || 'CH')}</span>).
                        </p>
                      </div>
                    );
                  })()}
                </div>

                {/* 2. Production Formula Linkages (BOM) */}
                <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-black text-indigo-900 uppercase tracking-wider">
                      <FlaskConical className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Production Formulas (BOM Recipes)</span>
                    </div>
                    <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                      BOM Catalog
                    </span>
                  </div>

                  {(() => {
                    const matchedFormulas = formulaUsageMap.get(normName(chemicalModal.name)) || [];
                    if (matchedFormulas.length > 0) {
                      return (
                        <div className="space-y-2">
                          <p className="text-[11px] text-slate-500">
                            Linked finished good recipes that incorporate this material:
                          </p>
                          <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                            {matchedFormulas.map((f, idx) => (
                              <div key={idx} className="p-2.5 rounded-lg bg-indigo-50/50 border border-indigo-100 flex items-center justify-between text-xs">
                                <div>
                                  <div className="font-extrabold text-indigo-950 truncate max-w-[200px]">{f.productName}</div>
                                  <div className="text-[10px] text-slate-400 font-mono">{f.bomCode} • {f.stage}</div>
                                </div>
                                <div className="text-right">
                                  <div className="font-mono font-black text-indigo-700">{f.qty} {f.uom}</div>
                                  <span className="text-[10px] text-slate-500 font-semibold">{f.dosagePct}% dosage</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                        <div className="font-bold text-slate-800 flex items-center gap-1">
                          <Info className="w-3.5 h-3.5 text-slate-400" />
                          <span>General Raw Material Pool</span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          This SKU is available to all compounding reactor formulas across Dishwash, Matic Laundry, Phenyl, and Acid Descaler product lines.
                        </p>
                      </div>
                    );
                  })()}
                </div>

                {/* 3. Category Benchmark Spectrum & Quick Presets */}
                <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                      <Sliders className="w-3.5 h-3.5 text-slate-600" />
                      <span>{chemicalModal.category} Benchmark Spectrum</span>
                    </div>
                    <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                      Catalog Presets
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="text-[10px] text-slate-400 font-bold uppercase">Category Avg Price</div>
                      <div className="text-sm font-black font-mono text-slate-900 mt-0.5">
                        ₹{chemicalModal.category === 'Perfumes' ? categoryStats.perfAvgPrice || 1200 : chemicalModal.category === 'Colours' ? categoryStats.colorAvgPrice || 650 : categoryStats.chemAvgPrice || 95} / {chemicalModal.uom}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="text-[10px] text-slate-400 font-bold uppercase">Standard Safety Buffer</div>
                      <div className="text-sm font-black font-mono text-slate-900 mt-0.5">
                        {chemicalModal.category === 'Perfumes' ? '10 KG' : chemicalModal.category === 'Colours' ? '2 KG' : '100 KG'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const isPerf = chemicalModal.category === 'Perfumes';
                      const isCol = chemicalModal.category === 'Colours';
                      setChemicalModal((p) => ({
                        ...p,
                        unit_price: isPerf ? 1200 : isCol ? 650 : 95,
                        min_reorder_level: isPerf ? 10 : isCol ? 2 : 100,
                        reorder_level: isPerf ? 25 : isCol ? 5 : 200,
                        lead_time: isPerf ? '7 Days' : '4 Days',
                        hazard_class: isPerf ? 'Class 3 Flammable' : 'Non-Hazardous',
                        storage_spec: isPerf ? 'Airtight Aluminium Bottle (<25°C)' : 'HDPE Carboy / Drum'
                      }));
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    <span>⚡ 1-Click Apply Industrial Standard Presets</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Fixed Footer */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              {chemicalModal.isEdit ? (
                <button
                  type="button"
                  onClick={() => handleDeleteChemical(chemicalModal.id, chemicalModal.name)}
                  className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Deactivate SKU</span>
                </button>
              ) : (
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>⚡ Instantly syncs across Stock Register, PO Generation, Production Formulas & Daybook MRP.</span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setChemicalModal((p) => ({ ...p, open: false }))}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={chemicalModal.saving}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white text-xs font-black shadow-md shadow-indigo-900/20 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {chemicalModal.saving ? (
                    <span>Saving...</span>
                  ) : chemicalModal.isEdit ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Save Changes</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>+ Register Material</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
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
            notify(
              `Updated critical threshold for "${payload.item_name}" (Crit ≤ ${payload.critical_limit}, Healthy > ${payload.reorder_limit}) — Recorded to Audit Trail.`
            );
          }
          return res;
        }}
      />
    </div>
  );
}

export default ChemicalsInventoryView;
