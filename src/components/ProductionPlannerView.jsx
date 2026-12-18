import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  ClipboardList,
  FlaskConical,
  Package,
  CheckCircle2,
  Plus,
  Trash2,
  Edit3,
  Search,
  Lock,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Calendar,
  Layers,
  Box,
  ArrowRight,
  Factory,
  Sparkles,
  Zap,
  X,
  Clock,
  History,
  RotateCcw,
  FileText,
  Eye,
  Printer,
  Download,
  LayoutGrid
} from 'lucide-react';
import { apiUrl, subscribeErpEvents } from '../utils/apiClient.js';
import { computeCanonicalInventory, normKey } from '../utils/erpSmartEngine.js';
import { NEGATIVE_STOCK_ERROR, validateAggregateDeductions } from '../utils/stockValidation.js';
import { getProductionPlannerAccess } from '../utils/productionPlannerRbac.js';
import { canExportCsv } from '../utils/granularPermissions.js';
import { downloadCsvChunked } from '../utils/secureExportUtils.js';
import { ProductionPlannerMonitorDashboard } from './ProductionPlannerMonitorDashboard.jsx';
import { OfficialPhysicalVerificationBlock } from './OfficialPhysicalVerificationBlock.jsx';
import { ImmutableEditHistoryPanel } from './IssuedVouchersReadOnlyView.jsx';
import { VoucherMaterialConsumptionBreakdown } from './ExtraIssuedMaterialsSection.jsx';

const todayStr = () => new Date().toISOString().slice(0, 10);

const makeBatchNo = () => {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rnd = Math.floor(100 + Math.random() * 900);
  return `BCH-${ymd}-${rnd}`;
};

const fmtNum = (v, dec = 2) => {
  const n = Number(v || 0);
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: dec });
};

/**
 * The aggregate stock validator returns a per-item `violations` list (label, available,
 * requested, remaining), but both planner forms used to discard it and print one generic
 * sentence. With every balance reset to zero that left the planner with no way to tell WHICH
 * material was short or by how much, so the shortfall is now itemised.
 */
function StockShortfallNotice({ validation, heading }) {
  const violations = validation?.violations || [];
  if (violations.length === 0) return null;
  return (
    <div className="mt-2 space-y-1.5">
      <div className="text-[11px] font-bold uppercase tracking-wide text-rose-700">{heading}</div>
      {violations.map((v) => (
        <div
          key={v.key}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/70 border border-rose-200 px-2.5 py-1.5"
        >
          <span className="text-[11px] font-bold text-rose-900">{v.label}</span>
          <span className="text-[11px] font-mono text-rose-800">
            available <strong>{fmtNum(v.available, 3)}</strong> · needed{' '}
            <strong>{fmtNum(v.requested, 3)}</strong> · short{' '}
            <strong className="text-rose-700">{fmtNum(Math.abs(v.remaining), 3)}</strong>
          </span>
        </div>
      ))}
      <div className="text-[10px] font-semibold text-rose-700/80">
        Receive or transfer the missing quantity into the godown first, then post this voucher.
      </div>
    </div>
  );
}

function parseFormulaArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function ProductionPlannerView({
  data,
  currentUser,
  initialTab = null,
  onRefresh,
  onAddGodownOp = null,
  onNavigateNav = null,
  onSwitchRoleUser = null,
  isSessionSuperAdmin = false,
  dashboardLayout = null
}) {
  const access = useMemo(() => getProductionPlannerAccess(currentUser), [currentUser]);

  const resolveValidTab = useCallback(
    (requested) => {
      if (requested && access.allowedTabs.includes(requested)) return requested;
      return access.defaultTab;
    },
    [access]
  );

  const [activeTab, setActiveTab] = useState(() => resolveValidTab(initialTab));
  const [plannerState, setPlannerState] = useState({
    vouchers: [],
    availableBatches: [],
    packingJournals: [],
    finishedGoodsLogs: []
  });
  const [loadingState, setLoadingState] = useState(false);
  const [banner, setBanner] = useState(null); // { ok: bool, text: string }
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [packingVerifyFilter, setPackingVerifyFilter] = useState('ALL'); // 'ALL' | 'VERIFIED' | 'PENDING'
  const [selectedProdDate, setSelectedProdDate] = useState(todayStr);
  const [showAllActiveDates, setShowAllActiveDates] = useState(true);
  const [logDateFilter, setLogDateFilter] = useState('');
  const [packingLogDateFilter, setPackingLogDateFilter] = useState('');
  const [issuedPackingDate, setIssuedPackingDate] = useState(todayStr);
  const [showAllIssuedPackingDates, setShowAllIssuedPackingDates] = useState(true);
  const [previewPackingSlip, setPreviewPackingSlip] = useState(null);
  const [togglingDoneId, setTogglingDoneId] = useState('');
  const [togglingPackingConfirmId, setTogglingPackingConfirmId] = useState('');

  // Direct Finished Goods Entry Form (updates Main Godown FG Ledger with Production Batch No & Packing No)
  const [fgEntryForm, setFgEntryForm] = useState({
    entry_date: todayStr(),
    production_batch_no: '',
    packing_no: '',
    finished_product: '',
    boxes: '',
    quantity: '',
    notes: ''
  });
  const [fgEntrySaving, setFgEntrySaving] = useState(false);
  const [fgEntryError, setFgEntryError] = useState('');

  const TAB_TO_NAV_ID = useMemo(
    () => ({
      monitor: 'pp-monitor',
      today: 'pp-today',
      voucher: 'pp-voucher',
      issued_packing: 'pp-issued-packing',
      packing: 'pp-packing',
      prod_logs: 'pp-logs',
      packing_logs: 'pp-packing-logs',
      fg_logs: 'pp-fg-logs'
    }),
    []
  );

  const switchPlannerTab = useCallback(
    (tabId) => {
      setActiveTab(tabId);
      setSearchQuery('');
      const navId = TAB_TO_NAV_ID[tabId];
      if (navId && onNavigateNav) {
        onNavigateNav(navId);
      }
    },
    [TAB_TO_NAV_ID, onNavigateNav]
  );

  // Sync tab when sidebar sub-item or active role changes
  useEffect(() => {
    setActiveTab((prev) => {
      if (initialTab && access.allowedTabs.includes(initialTab)) return initialTab;
      if (access.allowedTabs.includes(prev)) return prev;
      return access.defaultTab;
    });
    setSearchQuery('');
  }, [initialTab, access.allowedTabs.join(','), access.defaultTab]);

  const actorHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      'x-actor-user-id': String(currentUser?.id || ''),
      'x-actor-name': String(currentUser?.full_name || ''),
      'x-actor-role': String(currentUser?.role_title || '')
    }),
    [currentUser?.id, currentUser?.full_name, currentUser?.role_title]
  );

  const fetchPlannerState = useCallback(async () => {
    if (!access.canAccessModule) return;
    setLoadingState(true);
    try {
      const res = await fetch(apiUrl('/api/production-planner/state'), {
        cache: 'no-store',
        headers: actorHeaders
      });
      if (!res.ok) return;
      const json = await res.json();
      if (json?.success) {
        setPlannerState({
          vouchers: Array.isArray(json.vouchers) ? json.vouchers : [],
          availableBatches: Array.isArray(json.availableBatches) ? json.availableBatches : [],
          packingJournals: Array.isArray(json.packingJournals) ? json.packingJournals : [],
          finishedGoodsLogs: Array.isArray(json.finishedGoodsLogs) ? json.finishedGoodsLogs : []
        });
      }
    } catch {
      // Fallback gracefully to bootstrap data filtered by RBAC
      setPlannerState({
        vouchers: access.canViewProductionVoucher ? data?.productionVouchers || [] : [],
        availableBatches: access.canViewPackingJournal
          ? (data?.productionVouchers || []).map((v) => ({
              id: v.id,
              voucher_no: v.voucher_no,
              voucher_date: v.voucher_date,
              batch_no: v.batch_no,
              formula_id: v.formula_id || '',
              finished_product: v.finished_product,
              planned_qty: Number(v.planned_qty || 0),
              uom: v.uom || 'Units',
              status: v.status || 'Produced — Awaiting Packing'
            }))
          : [],
        packingJournals: access.canViewPackingJournal ? data?.packingJournals || [] : [],
        finishedGoodsLogs: access.canViewFinishedGoodsLog ? data?.finishedGoodsLogs || [] : []
      });
    } finally {
      setLoadingState(false);
    }
  }, [
    access.canAccessModule,
    access.canViewProductionVoucher,
    access.canViewPackingJournal,
    access.canViewFinishedGoodsLog,
    actorHeaders,
    data?.productionVouchers,
    data?.packingJournals,
    data?.finishedGoodsLogs
  ]);

  useEffect(() => {
    fetchPlannerState();
  }, [fetchPlannerState, data?.godownOps?.length]);

  // Real-time SSE sync for live voucher edits & status updates across logged-in users
  useEffect(() => {
    if (!access.canAccessModule) return undefined;
    return subscribeErpEvents((payload) => {
      const domain = String(payload?.domain || '');
      const path = String(payload?.path || '');
      if (domain === 'issued_voucher_edited') {
        fetchPlannerState();
        if (payload.editor_id && payload.editor_id !== currentUser?.id) {
          showBanner(
            true,
            `🔔 Live Edit Alert: ${payload.editor_name || 'Production Planner'} edited ${payload.voucher_no} (${payload.change_count || 1} field changes) at ${payload.edited_at}.`
          );
        }
      } else if (
        domain === 'production-planner' ||
        domain === 'extra_material_issue' ||
        path.includes('/api/production-planner/') ||
        path.includes('/api/extra-issues')
      ) {
        fetchPlannerState();
      }
    });
  }, [access.canAccessModule, fetchPlannerState, currentUser?.id]);

  const showBanner = (ok, text) => {
    setBanner({ ok, text });
    setTimeout(() => setBanner(null), 6500);
  };

  // Canonical live inventory balances across Chemicals, Packing, and Finished Goods
  const inventory = useMemo(
    () =>
      computeCanonicalInventory({
        chemicalCatalog: data?.chemicalCatalog || [],
        packingCatalog: data?.packingCatalog || [],
        fgCatalog: data?.fgCatalog || [],
        godownOps: data?.godownOps || []
      }),
    [data?.chemicalCatalog, data?.packingCatalog, data?.fgCatalog, data?.godownOps]
  );

  const chemStockList = useMemo(
    () => [...(inventory.chemList || [])].sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [inventory.chemList]
  );
  const packStockList = useMemo(
    () => [...(inventory.packList || [])].sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [inventory.packList]
  );
  const fgStockList = useMemo(
    () => [...(inventory.fgList || [])].sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [inventory.fgList]
  );

  const formulas = useMemo(() => data?.productionFormulas || [], [data?.productionFormulas]);

  // =========================================================================
  // 1. PRODUCTION VOUCHER FORM STATE (Production Team Only)
  // =========================================================================
  const createEmptyVoucherForm = () => ({
    id: null,
    voucher_no: '',
    voucher_date: todayStr(),
    batch_no: makeBatchNo(),
    formula_id: '',
    formula_name: '',
    finished_product: fgStockList[0]?.name || '',
    planned_qty: 100,
    uom: 'Units',
    notes: '',
    raw_materials: [{ material: chemStockList[0]?.name || '', qty: '', uom: 'KG' }],
    verifier_name: '',
    verifier_role: '',
    verification_date: '',
    verification_checkpoint: 'Production Floor / Compounding Bay 1',
    digital_signature: '',
    signature_timestamp: '',
    signature_hash: '',
    is_verified: false
  });

  const [voucherForm, setVoucherForm] = useState(createEmptyVoucherForm);
  const [voucherSaving, setVoucherSaving] = useState(false);
  const [voucherError, setVoucherError] = useState('');
  const [previewProductionSlip, setPreviewProductionSlip] = useState(null);

  // When editing an existing voucher, add back its previously deducted quantities to get accurate live available stock
  const editingVoucherPreviousQtyMap = useMemo(() => {
    const map = new Map();
    if (!voucherForm.id) return map;
    const prev = plannerState.vouchers.find((v) => v.id === voucherForm.id);
    if (!prev) return map;
    (prev.raw_materials || []).forEach((rm) => {
      const k = normKey(rm.material);
      map.set(k, (map.get(k) || 0) + Number(rm.qty || 0));
    });
    return map;
  }, [voucherForm.id, plannerState.vouchers]);

  const getAvailableChemForForm = useCallback(
    (materialName) => {
      const found = inventory.findChem(materialName);
      const base = found ? Math.max(0, Number(found.stock || 0)) : 0;
      const prevBonus = editingVoucherPreviousQtyMap.get(normKey(materialName)) || 0;
      return +(base + prevBonus).toFixed(4);
    },
    [inventory, editingVoucherPreviousQtyMap]
  );

  const voucherStockValidation = useMemo(() => {
    const entries = (voucherForm.raw_materials || [])
      .filter((r) => r.material && Number(r.qty) > 0)
      .map((r) => ({
        key: normKey(r.material),
        label: r.material,
        available: getAvailableChemForForm(r.material),
        requested: Number(r.qty || 0)
      }));
    return validateAggregateDeductions(entries);
  }, [voucherForm.raw_materials, getAvailableChemForForm]);

  /**
   * The packing side rescales its BOM to the batch's planned quantity, but the chemical side
   * loaded the formula at its base batch size and never moved again. Editing Planned Qty
   * afterwards therefore produced a voucher that claimed one output quantity while consuming the
   * raw materials of another. The mismatch is now surfaced, with a one-click rescale, instead of
   * silently overwriting quantities the planner may have typed by hand.
   */
  const selectedFormula = useMemo(
    () => formulas.find((f) => String(f.id) === String(voucherForm.formula_id)) || null,
    [formulas, voucherForm.formula_id]
  );

  const formulaScale = useMemo(() => {
    const base = Number(selectedFormula?.base_batch_qty || 0);
    const planned = Number(voucherForm.planned_qty || 0);
    if (!selectedFormula || !(base > 0) || !(planned > 0)) return { mismatch: false, factor: 1, base: 0, planned };
    const factor = +(planned / base).toFixed(6);
    return { mismatch: Math.abs(factor - 1) > 1e-6, factor, base, planned };
  }, [selectedFormula, voucherForm.planned_qty]);

  const rescaleRawMaterialsToPlanned = useCallback(() => {
    const f = formulaScale.factor;
    if (!formulaScale.mismatch || !(f > 0)) return;
    const baseLines = parseFormulaArray(
      selectedFormula?.chemical_ingredients_json || selectedFormula?.chemical_ingredients
    );
    const baseByKey = new Map(
      baseLines
        .map((c) => [normKey(c.material || c.name || ''), Number(c.qty || c.quantity || 0)])
        .filter(([k, q]) => k && q > 0)
    );
    setVoucherForm((prev) => ({
      ...prev,
      raw_materials: (prev.raw_materials || []).map((rm) => {
        // Scale from the formula's own base quantity where the line is a formula line, so repeated
        // rescales never compound; fall back to scaling what is in the field for hand-added lines.
        const fromFormula = baseByKey.get(normKey(rm.material));
        const source = fromFormula !== undefined ? fromFormula : Number(rm.qty || 0);
        if (!(source > 0)) return rm;
        return { ...rm, qty: String(+(source * f).toFixed(3)) };
      })
    }));
  }, [formulaScale, selectedFormula]);

  const handleSelectFormula = (formulaId) => {
    const f = formulas.find((item) => String(item.id) === String(formulaId));
    if (!f) {
      setVoucherForm((prev) => ({ ...prev, formula_id: '' }));
      return;
    }
    const chemLines = parseFormulaArray(f.chemical_ingredients_json || f.chemical_ingredients)
      .map((c) => ({
        material: c.material || c.name || '',
        qty: Number(c.qty || c.quantity || 0) > 0 ? String(Number(c.qty || c.quantity)) : '',
        uom: c.uom || 'KG'
      }))
      .filter((c) => c.material);

    setVoucherForm((prev) => ({
      ...prev,
      formula_id: String(f.id),
      formula_name: f.formula_name || f.product_name || '',
      finished_product: f.product_name || prev.finished_product,
      planned_qty: Number(f.base_batch_qty || prev.planned_qty || 100),
      uom: f.uom || 'Units',
      raw_materials: chemLines.length > 0 ? chemLines : prev.raw_materials
    }));
  };

  const handleSaveVoucher = async (e) => {
    e.preventDefault();
    if (!access.canEditProductionVoucher) return;
    if (voucherForm.id && !access.canModifyIssuedProductionVoucher) {
      setVoucherError('Access Denied: Only the Production Planner role can edit issued Production Vouchers.');
      return;
    }
    setVoucherError('');

    if (!voucherStockValidation.valid) {
      setVoucherError(NEGATIVE_STOCK_ERROR);
      return;
    }

    const cleanedRaw = (voucherForm.raw_materials || [])
      .map((r) => ({ material: String(r.material || '').trim(), qty: Number(r.qty || 0), uom: r.uom || 'KG' }))
      .filter((r) => r.material && r.qty > 0);

    if (!voucherForm.voucher_date || !voucherForm.batch_no.trim() || !voucherForm.formula_name.trim() || !voucherForm.finished_product.trim()) {
      setVoucherError('Date, Batch Number, Formula, and Finished Product are required.');
      return;
    }
    // Planned Qty was never checked here, so a blank or 0 reached the server, which stored it as
    // zero while still deducting every raw material line: chemicals burnt, nothing booked as made.
    const plannedQtyNum = Number(voucherForm.planned_qty);
    if (!Number.isFinite(plannedQtyNum) || plannedQtyNum <= 0) {
      setVoucherError('Planned Quantity must be greater than 0 — a voucher cannot consume raw materials and produce nothing.');
      return;
    }
    if (cleanedRaw.length === 0) {
      setVoucherError('Enter at least one raw material with a positive quantity.');
      return;
    }

    setVoucherSaving(true);
    try {
      const isEdit = Boolean(voucherForm.id);
      const url = isEdit
        ? `/api/production-planner/vouchers/${encodeURIComponent(voucherForm.id)}`
        : '/api/production-planner/vouchers';
      const res = await fetch(apiUrl(url), {
        method: isEdit ? 'PUT' : 'POST',
        headers: actorHeaders,
        body: JSON.stringify({
          voucher_date: voucherForm.voucher_date,
          batch_no: voucherForm.batch_no.trim().toUpperCase(),
          formula_id: voucherForm.formula_id,
          formula_name: voucherForm.formula_name.trim(),
          finished_product: voucherForm.finished_product.trim(),
          planned_qty: Number(voucherForm.planned_qty || 0),
          uom: voucherForm.uom || 'Units',
          notes: voucherForm.notes.trim(),
          raw_materials: cleanedRaw,
          verifier_name: voucherForm.verifier_name || '',
          verifier_role: voucherForm.verifier_role || '',
          verification_date: voucherForm.verification_date || '',
          verification_checkpoint: voucherForm.verification_checkpoint || 'Production Floor / Compounding Bay 1',
          digital_signature: voucherForm.digital_signature || '',
          signature_timestamp: voucherForm.signature_timestamp || '',
          signature_hash: voucherForm.signature_hash || '',
          is_verified: Boolean(voucherForm.is_verified),
          // Optimistic lock: the server rejects the save (409) if another device changed this voucher meanwhile
          ...(isEdit && voucherForm.updated_at ? { expected_updated_at: voucherForm.updated_at } : {}),
          actor_id: currentUser?.id
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setVoucherError(json.error || 'Failed to save Production Voucher.');
        return;
      }
      setVoucherForm(createEmptyVoucherForm());
      if (json.voucher) {
        setPlannerState((prev) => {
          const exists = (prev.vouchers || []).some((v) => v.id === json.voucher.id);
          const nextVouchers = exists
            ? (prev.vouchers || []).map((v) => (v.id === json.voucher.id ? json.voucher : v))
            : [json.voucher, ...(prev.vouchers || [])];
          return { ...prev, vouchers: nextVouchers };
        });
        if (json.voucher.voucher_date) {
          setSelectedProdDate(json.voucher.voucher_date);
        }
        setShowAllActiveDates(true);
      }
      showBanner(
        true,
        isEdit
          ? `Updated Production Voucher for Batch ${json.voucher?.batch_no} and moved to Issued Production.`
          : `Posted Production Voucher ${json.voucher?.voucher_no} (Batch ${json.voucher?.batch_no}) directly into Issued Production — raw materials deducted.`
      );
      switchPlannerTab('today');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      await fetchPlannerState();
      if (onRefresh) await onRefresh();
    } catch (err) {
      setVoucherError(err?.message || 'Network error while saving voucher.');
    } finally {
      setVoucherSaving(false);
    }
  };

  const handleEditVoucher = (v) => {
    if (!access.canModifyIssuedProductionVoucher) return;
    setVoucherError('');
    setVoucherForm({
      id: v.id,
      updated_at: v.updated_at || '',
      voucher_no: v.voucher_no || '',
      voucher_date: v.voucher_date || todayStr(),
      batch_no: v.batch_no || '',
      formula_id: v.formula_id || '',
      formula_name: v.formula_name || '',
      finished_product: v.finished_product || '',
      planned_qty: Number(v.planned_qty || 0),
      uom: v.uom || 'Units',
      notes: v.notes || '',
      verifier_name: v.verifier_name || '',
      verifier_role: v.verifier_role || '',
      verification_date: v.verification_date || '',
      verification_checkpoint: v.verification_checkpoint || 'Production Floor / Compounding Bay 1',
      digital_signature: v.digital_signature || '',
      signature_timestamp: v.signature_timestamp || '',
      signature_hash: v.signature_hash || '',
      is_verified: Boolean(v.is_verified),
      raw_materials:
        Array.isArray(v.raw_materials) && v.raw_materials.length > 0
          ? v.raw_materials.map((rm) => ({ material: rm.material, qty: String(rm.qty), uom: rm.uom || 'KG' }))
          : [{ material: chemStockList[0]?.name || '', qty: '', uom: 'KG' }]
    });
    switchPlannerTab('voucher');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteVoucher = async (v) => {
    if (!access.canModifyIssuedProductionVoucher) return;
    if (!window.confirm(`Delete Production Voucher ${v.voucher_no} (Batch ${v.batch_no})? This will reverse all raw material deductions.`)) {
      return;
    }
    try {
      const res = await fetch(apiUrl(`/api/production-planner/vouchers/${encodeURIComponent(v.id)}`), {
        method: 'DELETE',
        headers: actorHeaders
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showBanner(false, json.error || 'Could not delete Production Voucher.');
        return;
      }
      showBanner(true, `Deleted Production Voucher ${v.voucher_no} (Batch ${v.batch_no}) and restored raw material balances.`);
      await fetchPlannerState();
      if (onRefresh) await onRefresh();
    } catch (err) {
      showBanner(false, err?.message || 'Failed to delete voucher.');
    }
  };

  // =========================================================================
  // 2. PACKING JOURNAL FORM STATE (Packing Team Only)
  // =========================================================================
  const createEmptyPackingForm = () => ({
    id: null,
    journal_no: '',
    packing_date: todayStr(),
    production_voucher_id: '',
    batch_no: '',
    finished_product: '',
    finished_qty: '',
    uom: 'Units',
    units_per_box: 12,
    notes: '',
    packing_materials: [{ material: packStockList[0]?.name || '', qty: '', uom: 'NOS' }],
    verifier_name: '',
    verifier_role: '',
    verification_date: '',
    verification_checkpoint: 'Packing Line / FG Staging Gate 1',
    digital_signature: '',
    signature_timestamp: '',
    signature_hash: '',
    is_verified: false
  });

  const [packingForm, setPackingForm] = useState(createEmptyPackingForm);
  const [packingSaving, setPackingSaving] = useState(false);
  const [packingError, setPackingError] = useState('');

  const editingPackingPreviousQtyMap = useMemo(() => {
    const map = new Map();
    if (!packingForm.id) return map;
    const prev = plannerState.packingJournals.find((j) => j.id === packingForm.id);
    if (!prev) return map;
    (prev.packing_materials || []).forEach((pm) => {
      const k = normKey(pm.material);
      map.set(k, (map.get(k) || 0) + Number(pm.qty || 0));
    });
    return map;
  }, [packingForm.id, plannerState.packingJournals]);

  const getAvailablePackForForm = useCallback(
    (materialName) => {
      const found = inventory.findPack(materialName);
      const base = found ? Math.max(0, Number(found.stock || 0)) : 0;
      const prevBonus = editingPackingPreviousQtyMap.get(normKey(materialName)) || 0;
      return +(base + prevBonus).toFixed(4);
    },
    [inventory, editingPackingPreviousQtyMap]
  );

  const packingStockValidation = useMemo(() => {
    const entries = (packingForm.packing_materials || [])
      .filter((r) => r.material && Number(r.qty) > 0)
      .map((r) => ({
        key: normKey(r.material),
        label: r.material,
        available: getAvailablePackForForm(r.material),
        requested: Number(r.qty || 0)
      }));
    return validateAggregateDeductions(entries);
  }, [packingForm.packing_materials, getAvailablePackForForm]);

  const handleSelectBatchForPacking = (voucherId) => {
    const batch = plannerState.availableBatches.find((b) => String(b.id) === String(voucherId));
    if (!batch) {
      setPackingForm((prev) => ({
        ...prev,
        production_voucher_id: '',
        batch_no: '',
        finished_product: '',
        finished_qty: ''
      }));
      return;
    }

    const fgCat = (data?.fgCatalog || []).find(
      (f) => String(f.name || '').toLowerCase() === String(batch.finished_product || '').toLowerCase()
    );
    const linkedFormula = formulas.find(
      (f) =>
        (batch.formula_id && String(f.id) === String(batch.formula_id)) ||
        String(f.product_name || '').toLowerCase() === String(batch.finished_product || '').toLowerCase()
    );
    // A formula saved without a base batch quantity used to fall back to 1, which turned the
    // planned quantity itself into the scale factor and inflated the whole packing BOM (a 500-unit
    // batch asked for 500x the material). With no usable base quantity, do not scale at all.
    const baseBatchQty = Number(linkedFormula?.base_batch_qty || 0);
    const plannedBatchQty = Number(batch.planned_qty || 0);
    const canScale = linkedFormula && baseBatchQty > 0 && plannedBatchQty > 0;
    const scaleFactor = canScale ? plannedBatchQty / baseBatchQty : 1;
    const bomPackLines = linkedFormula
      ? parseFormulaArray(linkedFormula.packing_materials_json || linkedFormula.packing_materials)
          .map((p) => {
            const rawQty = Number(p.qty || p.quantity || 0);
            const uom = p.uom || 'NOS';
            const scaled =
              rawQty > 0
                ? String(uom).toUpperCase() === 'NOS'
                  ? Math.ceil(rawQty * scaleFactor)
                  : +(rawQty * scaleFactor).toFixed(3)
                : 0;
            return {
              material: p.material || p.name || '',
              qty: scaled > 0 ? String(scaled) : '',
              uom
            };
          })
          .filter((p) => p.material)
      : [];

    setPackingForm((prev) => ({
      ...prev,
      production_voucher_id: batch.id,
      batch_no: batch.batch_no,
      finished_product: batch.finished_product || '',
      finished_qty: Number(batch.planned_qty || 0) > 0 ? String(batch.planned_qty) : prev.finished_qty,
      uom: batch.uom || fgCat?.uom || 'Units',
      units_per_box: Number(fgCat?.carton_packing || fgCat?.units_per_box || 12),
      packing_materials: bomPackLines.length > 0 ? bomPackLines : prev.packing_materials
    }));
  };

  const handleSavePackingJournal = async (e) => {
    e.preventDefault();
    if (!access.canEditPackingJournal) return;
    if (packingForm.id && !access.canModifyIssuedPackingVoucher) {
      setPackingError('Access Denied: Only the Production Planner role can edit issued Packing Vouchers.');
      return;
    }
    setPackingError('');

    if (!packingStockValidation.valid) {
      setPackingError(NEGATIVE_STOCK_ERROR);
      return;
    }

    const cleanedPack = (packingForm.packing_materials || [])
      .map((r) => ({ material: String(r.material || '').trim(), qty: Number(r.qty || 0), uom: r.uom || 'NOS' }))
      .filter((r) => r.material && r.qty > 0);

    if (!packingForm.packing_date || !packingForm.production_voucher_id || !packingForm.finished_product.trim() || Number(packingForm.finished_qty || 0) <= 0) {
      setPackingError('Packing Date, Batch Number, Finished Product, and a positive Finished Quantity are required.');
      return;
    }
    if (cleanedPack.length === 0) {
      setPackingError('Enter at least one packing material with a positive quantity.');
      return;
    }

    setPackingSaving(true);
    try {
      const isEdit = Boolean(packingForm.id);
      const url = isEdit
        ? `/api/production-planner/packing-journals/${encodeURIComponent(packingForm.id)}`
        : '/api/production-planner/packing-journals';
      const res = await fetch(apiUrl(url), {
        method: isEdit ? 'PUT' : 'POST',
        headers: actorHeaders,
        body: JSON.stringify({
          packing_date: packingForm.packing_date,
          production_voucher_id: packingForm.production_voucher_id,
          batch_no: packingForm.batch_no,
          finished_product: packingForm.finished_product.trim(),
          finished_qty: Number(packingForm.finished_qty),
          uom: packingForm.uom || 'Units',
          units_per_box: Number(packingForm.units_per_box || 12),
          notes: packingForm.notes.trim(),
          packing_materials: cleanedPack,
          verifier_name: packingForm.verifier_name || '',
          verifier_role: packingForm.verifier_role || '',
          verification_date: packingForm.verification_date || '',
          verification_checkpoint: packingForm.verification_checkpoint || 'Packing Line / FG Staging Gate 1',
          digital_signature: packingForm.digital_signature || '',
          signature_timestamp: packingForm.signature_timestamp || '',
          signature_hash: packingForm.signature_hash || '',
          is_verified: Boolean(packingForm.is_verified),
          ...(isEdit && packingForm.updated_at ? { expected_updated_at: packingForm.updated_at } : {}),
          actor_id: currentUser?.id
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPackingError(json.error || 'Failed to save Packing Journal.');
        return;
      }
      setPackingForm(createEmptyPackingForm());
      if (json.journal) {
        setPlannerState((prev) => {
          const exists = (prev.packingJournals || []).some((j) => j.id === json.journal.id);
          const nextJournals = exists
            ? (prev.packingJournals || []).map((j) => (j.id === json.journal.id ? json.journal : j))
            : [json.journal, ...(prev.packingJournals || [])];
          return { ...prev, packingJournals: nextJournals };
        });
        if (json.journal.packing_date) {
          setIssuedPackingDate(json.journal.packing_date);
        }
        setShowAllIssuedPackingDates(true);
      }
      showBanner(
        true,
        isEdit
          ? `Updated Packing Voucher ${json.journal?.journal_no} and moved to Issued Packing.`
          : `Issued Packing Voucher ${json.journal?.journal_no} (Batch ${json.journal?.batch_no}) directly into Issued Packing — packing materials deducted.`
      );
      switchPlannerTab(json.journal?.is_confirmed ? 'packing_logs' : 'issued_packing');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      await fetchPlannerState();
      if (onRefresh) await onRefresh();
    } catch (err) {
      setPackingError(err?.message || 'Network error while saving packing journal.');
    } finally {
      setPackingSaving(false);
    }
  };

  const handleEditPackingJournal = (j) => {
    if (!access.canModifyIssuedPackingVoucher) return;
    setPackingError('');
    setPackingForm({
      id: j.id,
      updated_at: j.updated_at || '',
      journal_no: j.journal_no || '',
      packing_date: j.packing_date || todayStr(),
      production_voucher_id: j.production_voucher_id || '',
      batch_no: j.batch_no || '',
      finished_product: j.finished_product || '',
      finished_qty: String(j.finished_qty || ''),
      uom: j.uom || 'Units',
      units_per_box: Number(j.units_per_box || 12),
      notes: j.notes || '',
      verifier_name: j.verifier_name || '',
      verifier_role: j.verifier_role || '',
      verification_date: j.verification_date || '',
      verification_checkpoint: j.verification_checkpoint || 'Packing Line / FG Staging Gate 1',
      digital_signature: j.digital_signature || '',
      signature_timestamp: j.signature_timestamp || '',
      signature_hash: j.signature_hash || '',
      is_verified: Boolean(j.is_verified),
      packing_materials:
        Array.isArray(j.packing_materials) && j.packing_materials.length > 0
          ? j.packing_materials.map((pm) => ({ material: pm.material, qty: String(pm.qty), uom: pm.uom || 'NOS' }))
          : [{ material: packStockList[0]?.name || '', qty: '', uom: 'NOS' }]
    });
    switchPlannerTab('packing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeletePackingJournal = async (j) => {
    if (!access.canModifyIssuedPackingVoucher) return;
    const msg = j.is_confirmed
      ? `Delete CONFIRMED Packing Journal ${j.journal_no} (Batch ${j.batch_no})? This will reverse both packing material deductions and Main Godown FG stock credit.`
      : `Delete Packing Journal ${j.journal_no} (Batch ${j.batch_no}) and restore packing material balances?`;
    if (!window.confirm(msg)) return;
    try {
      const res = await fetch(apiUrl(`/api/production-planner/packing-journals/${encodeURIComponent(j.id)}`), {
        method: 'DELETE',
        headers: actorHeaders
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showBanner(false, json.error || 'Could not delete Packing Journal.');
        return;
      }
      showBanner(true, `Deleted Packing Journal ${j.journal_no} — restored packing materials & reversed Finished Goods Log entry.`);
      await fetchPlannerState();
      if (onRefresh) await onRefresh();
    } catch (err) {
      showBanner(false, err?.message || 'Failed to delete packing journal.');
    }
  };

  const handleToggleProductionDone = async (v, markDone = true) => {
    if (!access.canEditProductionVoucher) return;
    setTogglingDoneId(v.id);
    try {
      const res = await fetch(apiUrl(`/api/production-planner/vouchers/${encodeURIComponent(v.id)}/complete`), {
        method: 'PATCH',
        headers: actorHeaders,
        body: JSON.stringify({ is_completed: markDone, actor_id: currentUser?.id })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showBanner(false, json.error || 'Failed to update production status.');
        return;
      }
      if (json.voucher) {
        setPlannerState((prev) => ({
          ...prev,
          vouchers: (prev.vouchers || []).map((item) => (item.id === json.voucher.id ? json.voucher : item))
        }));
      }
      showBanner(
        true,
        markDone
          ? `Batch ${v.batch_no} (${v.finished_product}) marked Production Finished — logged into Finished Production Register.`
          : `Reopened Batch ${v.batch_no} (${v.finished_product}) back to Issued Production Vouchers.`
      );
      await fetchPlannerState();
      if (onRefresh) await onRefresh();
    } catch (err) {
      showBanner(false, err?.message || 'Network error while updating production status.');
    } finally {
      setTogglingDoneId('');
    }
  };

  // Issued Production Vouchers (active / not yet marked Production Finished, synced with Date, Status & Search filters)
  const todayActiveProductions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (plannerState.vouchers || [])
      .filter((v) => {
        if (v.is_completed) return false;
        if (!showAllActiveDates && String(v.voucher_date || '') !== selectedProdDate) return false;
        if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
        if (!q) return true;
        return (
          String(v.batch_no || '').toLowerCase().includes(q) ||
          String(v.voucher_no || '').toLowerCase().includes(q) ||
          String(v.formula_name || '').toLowerCase().includes(q) ||
          String(v.finished_product || '').toLowerCase().includes(q) ||
          String(v.verifier_name || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        String(b.voucher_date || b.created_at || '').localeCompare(String(a.voucher_date || a.created_at || '')) ||
        String(b.created_at || '').localeCompare(String(a.created_at || ''))
      );
  }, [plannerState.vouchers, selectedProdDate, showAllActiveDates, statusFilter, searchQuery]);

  const completedOnSelectedDateCount = useMemo(
    () =>
      (plannerState.vouchers || []).filter((v) => {
        if (!v.is_completed) return false;
        if (showAllActiveDates) return true;
        const compDay = String(v.completed_at || '').slice(0, 10);
        return compDay === selectedProdDate || String(v.voucher_date || '') === selectedProdDate;
      }).length,
    [plannerState.vouchers, selectedProdDate, showAllActiveDates]
  );

  const allCompletedProductionLogs = useMemo(
    () =>
      (plannerState.vouchers || [])
        .filter((v) => v.is_completed)
        .sort((a, b) =>
          String(b.completed_at || b.updated_at || b.voucher_date || '').localeCompare(
            String(a.completed_at || a.updated_at || a.voucher_date || '')
          )
        ),
    [plannerState.vouchers]
  );

  const completedTodayCount = useMemo(() => {
    const today = todayStr();
    return allCompletedProductionLogs.filter((v) => {
      const compDay = String(v.completed_at || '').slice(0, 10);
      return compDay === today || (!compDay && String(v.voucher_date || '') === today);
    }).length;
  }, [allCompletedProductionLogs]);

  const filteredProductionLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCompletedProductionLogs.filter((v) => {
      if (logDateFilter) {
        const compDay = String(v.completed_at || '').slice(0, 10);
        if (String(v.voucher_date || '') !== logDateFilter && compDay !== logDateFilter) return false;
      }
      if (!q) return true;
      return (
        String(v.batch_no || '').toLowerCase().includes(q) ||
        String(v.voucher_no || '').toLowerCase().includes(q) ||
        String(v.formula_name || '').toLowerCase().includes(q) ||
        String(v.finished_product || '').toLowerCase().includes(q) ||
        String(v.completed_by_name || '').toLowerCase().includes(q) ||
        String(v.verifier_name || '').toLowerCase().includes(q)
      );
    });
  }, [allCompletedProductionLogs, logDateFilter, searchQuery]);

  const yesterdayStr = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  };

  // Filtered Lists
  const filteredVouchers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (plannerState.vouchers || []).filter((v) => {
      if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(v.batch_no || '').toLowerCase().includes(q) ||
        String(v.voucher_no || '').toLowerCase().includes(q) ||
        String(v.formula_name || '').toLowerCase().includes(q) ||
        String(v.finished_product || '').toLowerCase().includes(q)
      );
    });
  }, [plannerState.vouchers, searchQuery, statusFilter]);

  const handleTogglePackingConfirm = async (j, markConfirmed = true) => {
    if (!access.canEditPackingJournal) return;
    setTogglingPackingConfirmId(j.id);
    try {
      const res = await fetch(apiUrl(`/api/production-planner/packing-journals/${encodeURIComponent(j.id)}/confirm`), {
        method: 'PATCH',
        headers: actorHeaders,
        body: JSON.stringify({ is_confirmed: markConfirmed, actor_id: currentUser?.id })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showBanner(false, json.error || 'Failed to update packing confirmation status.');
        return;
      }
      if (json.journal) {
        setPlannerState((prev) => ({
          ...prev,
          packingJournals: (prev.packingJournals || []).map((item) =>
            item.id === json.journal.id ? json.journal : item
          )
        }));
      }
      showBanner(
        true,
        markConfirmed
          ? `Packing Confirmed for ${j.journal_no} (Batch ${j.batch_no}) — transferred to Packing Journal Voucher Logs & credited +${fmtNum(j.finished_qty, 0)} ${j.uom} to Main Godown FG Inventory!`
          : `Reopened ${j.journal_no} (Batch ${j.batch_no}) back to Issued Packing Vouchers.`
      );
      await fetchPlannerState();
      if (onRefresh) await onRefresh();
    } catch (err) {
      showBanner(false, err?.message || 'Network error while updating packing confirmation.');
    } finally {
      setTogglingPackingConfirmId('');
    }
  };

  const issuedPackingJournals = useMemo(
    () => (plannerState.packingJournals || []).filter((j) => !j.is_confirmed),
    [plannerState.packingJournals]
  );

  const confirmedPackingJournals = useMemo(
    () =>
      (plannerState.packingJournals || [])
        .filter((j) => Boolean(j.is_confirmed))
        .sort((a, b) =>
          String(b.confirmed_at || b.updated_at || b.packing_date || '').localeCompare(
            String(a.confirmed_at || a.updated_at || a.packing_date || '')
          )
        ),
    [plannerState.packingJournals]
  );

  const filteredIssuedPacking = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return issuedPackingJournals
      .filter((j) => {
        if (!showAllIssuedPackingDates && String(j.packing_date || '') !== issuedPackingDate) return false;
        if (packingVerifyFilter === 'VERIFIED' && !j.is_verified) return false;
        if (packingVerifyFilter === 'PENDING' && j.is_verified) return false;
        if (!q) return true;
        const inMats = (j.packing_materials || []).some((pm) => String(pm.material || '').toLowerCase().includes(q));
        return (
          inMats ||
          String(j.batch_no || '').toLowerCase().includes(q) ||
          String(j.journal_no || '').toLowerCase().includes(q) ||
          String(j.finished_product || '').toLowerCase().includes(q) ||
          String(j.verifier_name || '').toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          String(b.packing_date || b.created_at || '').localeCompare(String(a.packing_date || a.created_at || '')) ||
          String(b.created_at || '').localeCompare(String(a.created_at || ''))
      );
  }, [issuedPackingJournals, issuedPackingDate, showAllIssuedPackingDates, packingVerifyFilter, searchQuery]);

  const confirmedOnSelectedPackingDateCount = useMemo(
    () =>
      confirmedPackingJournals.filter((j) => {
        if (showAllIssuedPackingDates) return true;
        const confDay = String(j.confirmed_at || '').slice(0, 10);
        return confDay === issuedPackingDate || String(j.packing_date || '') === issuedPackingDate;
      }).length,
    [confirmedPackingJournals, issuedPackingDate, showAllIssuedPackingDates]
  );

  const filteredPackingJournalLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return confirmedPackingJournals.filter((j) => {
      if (packingLogDateFilter) {
        const confDay = String(j.confirmed_at || '').slice(0, 10);
        if (String(j.packing_date || '') !== packingLogDateFilter && confDay !== packingLogDateFilter) return false;
      }
      if (!q) return true;
      const inMaterials = (j.packing_materials || []).some((pm) =>
        String(pm.material || '').toLowerCase().includes(q)
      );
      return (
        inMaterials ||
        String(j.batch_no || '').toLowerCase().includes(q) ||
        String(j.journal_no || '').toLowerCase().includes(q) ||
        String(j.finished_product || '').toLowerCase().includes(q) ||
        String(j.created_by_name || '').toLowerCase().includes(q) ||
        String(j.confirmed_by_name || '').toLowerCase().includes(q) ||
        String(j.verifier_name || '').toLowerCase().includes(q) ||
        String(j.notes || '').toLowerCase().includes(q)
      );
    });
  }, [confirmedPackingJournals, packingLogDateFilter, searchQuery]);

  const packingLogStats = useMemo(() => {
    const list = filteredPackingJournalLogs;
    const today = todayStr();
    const todayRows = confirmedPackingJournals.filter((j) => {
      const confDay = String(j.confirmed_at || '').slice(0, 10);
      return confDay === today || (!confDay && String(j.packing_date || '') === today);
    });
    return {
      totalVouchers: list.length,
      todayCount: todayRows.length,
      todayUnits: todayRows.reduce((s, j) => s + Number(j.finished_qty || 0), 0),
      totalUnits: list.reduce((s, j) => s + Number(j.finished_qty || 0), 0),
      totalBoxes: list.reduce((s, j) => s + Number(j.boxes || 0), 0),
      totalMaterialLines: list.reduce((s, j) => s + (j.packing_materials || []).length, 0),
      totalMaterialQty: list.reduce(
        (s, j) => s + (j.packing_materials || []).reduce((acc, pm) => acc + Number(pm.qty || 0), 0),
        0
      )
    };
  }, [filteredPackingJournalLogs, confirmedPackingJournals]);

  const handleExportPackingLogsCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const headers = [
      'Packing Date',
      'Journal Voucher No',
      'Batch Number',
      'Finished Product',
      'Finished Qty',
      'UOM',
      'Master Cartons',
      'Packing Materials Used',
      'Logged By',
      'Remarks'
    ];
    const rows = filteredPackingJournalLogs.map((j) => [
      j.packing_date || '',
      j.journal_no || '',
      j.batch_no || '',
      j.finished_product || '',
      j.finished_qty || 0,
      j.uom || 'Units',
      j.boxes || 0,
      (j.packing_materials || []).map((pm) => `${pm.material}: ${pm.qty} ${pm.uom}`).join(' | '),
      j.created_by_name || '',
      j.notes || ''
    ]);
    downloadCsvChunked(`NYGRA_Packing_Journal_Voucher_Logs_${todayStr()}.csv`, headers, rows);
  };

  const getFgPackSize = useCallback(
    (skuName) => {
      const cat = (data?.fgCatalog || []).find(
        (c) => String(c.name || '').toLowerCase() === String(skuName || '').toLowerCase()
      );
      return Math.max(1, Number(cat?.carton_packing || cat?.units_per_box || 12));
    },
    [data?.fgCatalog]
  );

  const handleSubmitFgEntry = async (e) => {
    e.preventDefault();
    setFgEntryError('');
    const sku = String(fgEntryForm.finished_product || '').trim();
    const batchNo = String(fgEntryForm.production_batch_no || '').trim().toUpperCase();
    const packingNo = String(fgEntryForm.packing_no || '').trim().toUpperCase();
    const qty = Number(fgEntryForm.quantity || 0);
    const entryDate = fgEntryForm.entry_date || todayStr();

    if (!batchNo) {
      setFgEntryError('Production Batch Number is required.');
      return;
    }
    if (!packingNo) {
      setFgEntryError('Packing Number is required.');
      return;
    }
    if (!sku) {
      setFgEntryError('Please select a Finished Product SKU.');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setFgEntryError('Please enter a valid positive quantity.');
      return;
    }

    const packSize = getFgPackSize(sku);
    const boxes = +(qty / packSize).toFixed(2);
    const payload = {
      k: 'tx',
      m: 'fg',
      d: entryDate,
      i: sku,
      o: 0,
      n: qty,
      p: 'MAIN GODOWN',
      r: `[PRODUCTION INWARD] Batch ${batchNo} · Pack ${packingNo}`,
      production_batch_no: batchNo,
      packing_no: packingNo,
      notes: fgEntryForm.notes
        ? `${fgEntryForm.notes.trim()} · Batch ${batchNo} · Packing ${packingNo} (${boxes} Cartons)`
        : `FG Entry · Batch ${batchNo} · Packing ${packingNo} · +${qty} Units (${boxes} Cartons)`,
      by_role: currentUser?.role_title || 'Production Planner',
      by_user: currentUser?.full_name || 'Production Planner'
    };

    setFgEntrySaving(true);
    try {
      if (onAddGodownOp) {
        await onAddGodownOp(payload);
      } else {
        const res = await fetch(apiUrl('/api/godown-ops'), {
          method: 'POST',
          headers: actorHeaders,
          body: JSON.stringify(payload)
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || 'Failed to post Finished Goods entry.');
      }
      setFgEntryForm({
        entry_date: todayStr(),
        production_batch_no: '',
        packing_no: '',
        finished_product: sku,
        boxes: '',
        quantity: '',
        notes: ''
      });
      showBanner(
        true,
        `Posted Finished Goods Entry (+${fmtNum(qty, 0)} units of ${sku} · Batch ${batchNo} · Packing ${packingNo}) — Main Godown FG Ledger updated.`
      );
      await fetchPlannerState();
      if (onRefresh) onRefresh();
    } catch (err) {
      setFgEntryError(err.message || 'Failed to submit Finished Goods entry.');
    } finally {
      setFgEntrySaving(false);
    }
  };

  const unifiedFgLogs = useMemo(() => {
    const journalNoById = new Map(
      (plannerState.packingJournals || []).map((j) => [j.id, j.journal_no || ''])
    );
    const syncedOpIds = new Set();

    const fromPacking = (plannerState.finishedGoodsLogs || []).map((log) => {
      if (log.godown_op_id) syncedOpIds.add(log.godown_op_id);
      return {
        ...log,
        packing_no: log.packing_no || journalNoById.get(log.packing_journal_id) || '',
        source_type: 'packing_confirmed'
      };
    });

    const fromDirectOps = (data?.godownOps || [])
      .filter(
        (op) =>
          op.k === 'tx' &&
          op.m === 'fg' &&
          Number(op.n || 0) > 0 &&
          !syncedOpIds.has(op.id) &&
          (String(op.production_batch_no || '').trim() || String(op.packing_no || '').trim())
      )
      .map((op) => {
        const pkSz = getFgPackSize(op.i);
        const qtyVal = Number(op.n || 0);
        return {
          id: `GOP-LOG-${op.id}`,
          batch_no: op.production_batch_no || '—',
          packing_no: op.packing_no || '—',
          finished_product: op.i,
          quantity: qtyVal,
          uom: inventory.findFg(op.i)?.uom || 'Units',
          boxes: +(qtyVal / pkSz).toFixed(2),
          packed_date: op.d || '',
          produced_date: '',
          packed_by_name: op.by_user || '',
          godown_op_id: op.id,
          formula_name: op.p || 'MAIN GODOWN',
          inventory_sync_status: 'Synced to Main Godown FG Ledger',
          source_type: 'direct_fg_entry'
        };
      });

    return [...fromDirectOps, ...fromPacking].sort((a, b) =>
      String(b.packed_date || '').localeCompare(String(a.packed_date || ''))
    );
  }, [plannerState.finishedGoodsLogs, plannerState.packingJournals, data?.godownOps, getFgPackSize, inventory]);

  const filteredFgLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedFgLogs.filter((log) => {
      if (!q) return true;
      return (
        String(log.batch_no || '').toLowerCase().includes(q) ||
        String(log.packing_no || '').toLowerCase().includes(q) ||
        String(log.finished_product || '').toLowerCase().includes(q) ||
        String(log.formula_name || '').toLowerCase().includes(q) ||
        String(log.packed_date || '').toLowerCase().includes(q)
      );
    });
  }, [unifiedFgLogs, searchQuery]);

  const pendingPackingBatches = useMemo(
    () => (plannerState.availableBatches || []).filter((b) => b.status !== 'Packed & Stocked'),
    [plannerState.availableBatches]
  );

  const fgLogStats = useMemo(() => {
    return {
      totalBatches: unifiedFgLogs.length,
      totalQty: unifiedFgLogs.reduce((s, l) => s + Number(l.quantity || 0), 0),
      totalBoxes: unifiedFgLogs.reduce((s, l) => s + Number(l.boxes || 0), 0),
      uniqueSkus: new Set(unifiedFgLogs.map((l) => String(l.finished_product || '').toLowerCase())).size
    };
  }, [unifiedFgLogs]);

  // Helper to jump into Production Planner for Super Admin testing
  const prodPlannerUser = (data?.users || []).find((u) => u.id === 'USR-19' || String(u.role_title || '').toLowerCase().includes('production planner'));

  if (!access.canAccessModule) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center max-w-xl mx-auto mt-6 space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-slate-900">Production Planner Access Restricted</h3>
        <p className="text-xs text-slate-500">
          Your role ({currentUser?.role_title || 'Standard User'}) is not authorized to view or edit Production Planner pages.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-5 pb-10">
      {/* Live Feedback Banner */}
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 shadow-2xs ${
            banner.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />}
            <span>{banner.text}</span>
          </span>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer font-black">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* MODULE COMMAND HEADER & STRICT RBAC NAVIGATION */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0F3460] text-white flex items-center justify-center shrink-0 shadow-xs">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-xl font-black text-slate-900 tracking-tight">
                  Production Planner Suite
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-bold">
                  <ShieldCheck className="w-3 h-3 text-[#0F3460]" />
                  <span>{access.teamLabel}</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Active User: <strong className="text-slate-700">{currentUser?.full_name}</strong> ({currentUser?.role_title})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeTab !== 'monitor' && Boolean(initialTab) && (
              <div className="relative w-full sm:w-60">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search batch, product, formula..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-blue-800 focus:outline-none"
                />
              </div>
            )}
            {isSessionSuperAdmin && access.isAdmin && onSwitchRoleUser && prodPlannerUser && (
              <button
                type="button"
                onClick={() => onSwitchRoleUser(prodPlannerUser.id)}
                className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Open as Production Planner</span>
              </button>
            )}
            <button
              type="button"
              onClick={fetchPlannerState}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingState ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* STRICT RBAC PAGE TABS — Rendered ONLY when not using dedicated sidebar links (e.g. Super Admin combined view) */}
        {!initialTab && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
            {access.canViewMonitorDashboard && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('monitor');
                  setSearchQuery('');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                  activeTab === 'monitor'
                    ? 'bg-[#0F3460] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Monitor Dashboard</span>
              </button>
            )}

            {access.canViewTodayProduction && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('today');
                  setSearchQuery('');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                  activeTab === 'today'
                    ? 'bg-[#0F3460] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Issued Production</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${activeTab === 'today' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'}`}>
                  {(plannerState.vouchers || []).filter((v) => !v.is_completed && (showAllActiveDates || v.voucher_date === selectedProdDate)).length}
                </span>
              </button>
            )}

            {access.canViewProductionVoucher && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('voucher');
                  setSearchQuery('');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                  activeTab === 'voucher'
                    ? 'bg-[#0F3460] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Production Voucher</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${activeTab === 'voucher' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'}`}>
                  {plannerState.vouchers.length}
                </span>
                {access.canEditProductionVoucher ? (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[9px] uppercase tracking-wider">
                    Editable
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[9px] uppercase tracking-wider">
                    Read-Only
                  </span>
                )}
              </button>
            )}

            {access.canViewIssuedPacking && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('issued_packing');
                  setSearchQuery('');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                  activeTab === 'issued_packing'
                    ? 'bg-[#0F3460] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Issued Packing</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${activeTab === 'issued_packing' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'}`}>
                  {issuedPackingJournals.length}
                </span>
              </button>
            )}

            {access.canViewPackingJournal && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('packing');
                  setSearchQuery('');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                  activeTab === 'packing'
                    ? 'bg-[#0F3460] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>Packing Journal</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${activeTab === 'packing' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'}`}>
                  {plannerState.packingJournals.length}
                </span>
                {access.canEditPackingJournal ? (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[9px] uppercase tracking-wider">
                    Editable
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[9px] uppercase tracking-wider">
                    Read-Only
                  </span>
                )}
              </button>
            )}

            {access.canViewProductionLogs && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('prod_logs');
                  setSearchQuery('');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                  activeTab === 'prod_logs'
                    ? 'bg-[#0F3460] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Finished Production Register</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${activeTab === 'prod_logs' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'}`}>
                  {allCompletedProductionLogs.length}
                </span>
              </button>
            )}

            {access.canViewPackingJournalLogs && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('packing_logs');
                  setSearchQuery('');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                  activeTab === 'packing_logs'
                    ? 'bg-[#0F3460] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Packing Journal Voucher Logs</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${activeTab === 'packing_logs' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'}`}>
                  {confirmedPackingJournals.length}
                </span>
              </button>
            )}

            {access.canViewFinishedGoodsLog && (
              <button
                type="button"
                onClick={() => switchPlannerTab('fg_logs')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  activeTab === 'fg_logs'
                    ? 'bg-[#0F3460] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Finished Goods Log</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${activeTab === 'fg_logs' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'}`}>
                  {unifiedFgLogs.length}
                </span>
              </button>
            )}

            </div>

            {activeTab !== 'monitor' && (
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search batch, product, formula..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-blue-800 focus:outline-none"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* =====================================================================
          PAGE -1: PRODUCTION PLANNER MONITORING DASHBOARD
         ===================================================================== */}
      {activeTab === 'monitor' && access.canViewMonitorDashboard && (
        <ProductionPlannerMonitorDashboard
          vouchers={plannerState.vouchers}
          packingJournals={plannerState.packingJournals}
          finishedGoodsLogs={plannerState.finishedGoodsLogs}
          formulas={formulas}
          chemStockList={chemStockList}
          packStockList={packStockList}
          access={access}
          currentUser={currentUser}
          onNavigateTab={(tabId) => {
            if (tabId === 'fg_ledger' && onNavigateNav) {
              onNavigateNav('fg-ledger-daybook');
              return;
            }
            switchPlannerTab(tabId);
          }}
          onMarkProductionDone={(v, markDone) => handleToggleProductionDone(v, markDone)}
          onStartNewVoucher={() => {
            setVoucherForm(createEmptyVoucherForm());
            switchPlannerTab('voucher');
          }}
          onStartPackingForBatch={(voucherId) => {
            handleSelectBatchForPacking(voucherId);
            switchPlannerTab('packing');
          }}
          togglingDoneId={togglingDoneId}
          dashboardLayout={dashboardLayout}
        />
      )}

      {/* =====================================================================
          PAGE 0: ISSUED PRODUCTION (Date Filters + Top Issued Production Vouchers -> Production Finished -> Finished Production Register)
         ===================================================================== */}
      {activeTab === 'today' && access.canViewTodayProduction && (
        <div className="space-y-5">
          {/* Date Selector Toolbar (Preserved Today / Yesterday / All Scheduled Days filters) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                <Calendar className="w-4 h-4 text-[#0F3460]" />
                <span className="text-xs font-bold text-slate-700">Scheduled Date:</span>
                <input
                  type="date"
                  value={selectedProdDate}
                  onChange={(e) => {
                    setSelectedProdDate(e.target.value || todayStr());
                    setShowAllActiveDates(false);
                  }}
                  className="bg-transparent text-xs font-mono font-bold text-slate-900 focus:outline-none cursor-pointer"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedProdDate(todayStr());
                  setShowAllActiveDates(false);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                  !showAllActiveDates && selectedProdDate === todayStr()
                    ? 'bg-[#0F3460] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedProdDate(yesterdayStr());
                  setShowAllActiveDates(false);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                  !showAllActiveDates && selectedProdDate === yesterdayStr()
                    ? 'bg-[#0F3460] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => setShowAllActiveDates(true)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                  showAllActiveDates
                    ? 'bg-[#0F3460] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All Scheduled Days
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-[11px] font-medium text-slate-500">
                Auto-populated from <strong>Production Voucher</strong> issues
              </span>
              {access.canEditProductionVoucher && (
                <button
                  type="button"
                  onClick={() => {
                    setVoucherForm(createEmptyVoucherForm());
                    switchPlannerTab('voucher');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Production Voucher</span>
                </button>
              )}
            </div>
          </div>

          {/* TOP PRIMARY SECTION: Issued Production Vouchers (Active Queue with View, Edit, Delete & Production Finished triggers) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[#0F3460]" />
                  <span>Issued Production Vouchers</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                    {todayActiveProductions.length} Active
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Active batches posted from <strong>Production Voucher</strong>
                  {showAllActiveDates ? ' across all scheduled days' : ` for ${selectedProdDate}`}. Click{' '}
                  <strong>Production Finished</strong> to complete a batch and automatically log it into{' '}
                  <strong>Finished Production Register</strong>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {['ALL', 'Produced — Awaiting Packing', 'Packed & Stocked'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                      statusFilter === st ? 'bg-[#0F3460] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {st === 'ALL' ? 'All Active' : st === 'Produced — Awaiting Packing' ? 'Awaiting Packing' : 'Packed & Stocked'}
                  </button>
                ))}
              </div>
            </div>

            {todayActiveProductions.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="text-sm font-bold text-slate-800">
                  {completedOnSelectedDateCount > 0
                    ? `All issued production vouchers for ${showAllActiveDates ? 'scheduled dates' : selectedProdDate} are finished and logged in Finished Production Register.`
                    : `No active issued production vouchers for ${showAllActiveDates ? 'any date' : selectedProdDate}.`}
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Post a batch on the <strong>Production Voucher</strong> page and it will automatically appear here.
                </p>
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">Date &amp; Voucher</th>
                      <th className="py-2.5 px-3">Batch No</th>
                      <th className="py-2.5 px-3">Formula &amp; Target Product</th>
                      <th className="py-2.5 px-3">Raw Materials Allocated</th>
                      <th className="py-2.5 px-3">Status &amp; Verification</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {todayActiveProductions.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-900">{v.voucher_date}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{v.voucher_no}</div>
                          {Number(v.edit_count || 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => setPreviewProductionSlip(v)}
                              className="mt-1 px-2 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[9px] font-black uppercase inline-flex items-center gap-1 cursor-pointer"
                              title={`Edited ${v.edit_count} time(s) · Last modified ${v.last_edited_at} by ${v.last_edited_by}. Click to inspect immutable diff.`}
                            >
                              <History className="w-2.5 h-2.5" /> Edited ({v.edit_count})
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="px-2.5 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono font-bold text-[11px]">
                            {v.batch_no}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{v.finished_product}</div>
                          <div className="text-[11px] text-slate-500">
                            {v.formula_name} ·{' '}
                            <strong className="font-mono text-slate-800">
                              {fmtNum(v.planned_qty, 0)} {v.uom}
                            </strong>
                          </div>
                          {v.notes && (
                            <div className="text-[10px] text-slate-400 italic mt-0.5 truncate max-w-[240px]" title={v.notes}>
                              {v.notes}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1 max-w-[280px]">
                            {(v.raw_materials || []).map((rm, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-medium"
                              >
                                {rm.material}: <strong className="font-mono">{fmtNum(rm.qty)} {rm.uom}</strong>
                              </span>
                            ))}
                            {(v.extra_issues || []).flatMap((ex) =>
                              (ex.items || []).map((it, idx) => (
                                <span
                                  key={`ex-${ex.id}-${idx}`}
                                  className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-950 text-[10px] font-bold"
                                  title={`Extra Issued (${ex.issue_no}) by ${ex.issued_by_name} at ${ex.issued_at}${ex.reason ? ` — ${ex.reason}` : ''}`}
                                >
                                  Extra · {it.material}: <strong className="font-mono">+{fmtNum(it.qty)} {it.uom}</strong>
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                              In Progress
                            </span>
                            {v.is_verified ? (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-black uppercase"
                                title={v.verifier_name ? `Verified by ${v.verifier_name}` : 'Physically Verified'}
                              >
                                <ShieldCheck className="w-2.5 h-2.5" />
                                <span>Verified{v.verifier_name ? ` · ${v.verifier_name}` : ''}</span>
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">Verification Pending</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewProductionSlip(v)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                              title="View / Print Production Voucher Slip"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {access.canModifyIssuedProductionVoucher && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleEditVoucher(v)}
                                  className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                                  title="Edit Production Voucher (Production Planner Only)"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteVoucher(v)}
                                  className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                                  title="Delete Production Voucher (Production Planner Only)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {access.canEditProductionVoucher && (
                              <button
                                type="button"
                                disabled={togglingDoneId === v.id}
                                onClick={() => handleToggleProductionDone(v, true)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer transition"
                                title="Confirm production complete and move to Finished Production Register"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{togglingDoneId === v.id ? 'Finishing...' : 'Production Finished'}</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 4 Live KPI Telemetry Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-amber-200/80 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                {showAllActiveDates ? 'Active Issued Vouchers' : `Active (${selectedProdDate})`}
              </div>
              <div className="text-2xl font-black text-amber-700 mt-1">{todayActiveProductions.length}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Pending completion</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Planned Output</div>
              <div className="text-2xl font-black text-slate-900 mt-1">
                {fmtNum(todayActiveProductions.reduce((s, v) => s + Number(v.planned_qty || 0), 0), 0)} Units
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Across active batches</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Raw Material Lines</div>
              <div className="text-2xl font-black text-[#0F3460] mt-1">
                {todayActiveProductions.reduce((s, v) => s + (v.raw_materials || []).length, 0)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Chemicals allocated</div>
            </div>
            <div className="bg-white rounded-xl border border-emerald-200/80 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Finished &amp; Logged</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">{completedOnSelectedDateCount}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Moved to Finished Production Register</div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          PAGE 1: PRODUCTION VOUCHER PAGE (Editable ONLY by Production Team)
         ===================================================================== */}
      {activeTab === 'voucher' && access.canViewProductionVoucher && (
        <div className="space-y-5">
          {/* KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Vouchers</div>
              <div className="text-2xl font-black text-slate-900 mt-1">{plannerState.vouchers.length}</div>
            </div>
            <div className="bg-white rounded-xl border border-amber-200/80 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Awaiting Packing</div>
              <div className="text-2xl font-black text-amber-700 mt-1">
                {plannerState.vouchers.filter((v) => v.status !== 'Packed & Stocked').length}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-emerald-200/80 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Packed &amp; Stocked</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">
                {plannerState.vouchers.filter((v) => v.status === 'Packed & Stocked').length}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Master Formulas Ready</div>
              <div className="text-2xl font-black text-[#0F3460] mt-1">{formulas.length}</div>
            </div>
          </div>

          {/* Production Voucher Editor — Strictly rendered ONLY for Production Team */}
          {access.canEditProductionVoucher ? (
            <form
              onSubmit={handleSaveVoucher}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                    <FlaskConical className="w-4 h-4 text-[#0F3460]" />
                    <span>{voucherForm.id ? `Edit Production Voucher (${voucherForm.batch_no})` : 'New Production Voucher'}</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Capture batch date, batch number, production formula, and raw materials consumed. Stock deducts atomically from Chemical Inventory.
                  </p>
                </div>
                {voucherForm.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setVoucherForm(createEmptyVoucherForm());
                      setVoucherError('');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              {(voucherError || !voucherStockValidation.valid) && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    {/* A stock shortfall no longer hides a separate save/validation error: both are shown. */}
                    <div className="space-y-1">
                      {!voucherStockValidation.valid && <div>{NEGATIVE_STOCK_ERROR}</div>}
                      {voucherError && <div>{voucherError}</div>}
                    </div>
                  </div>
                  <StockShortfallNotice validation={voucherStockValidation} heading="Raw material shortfall" />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Scheduled Production Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={voucherForm.voucher_date}
                    onChange={(e) => setVoucherForm((p) => ({ ...p, voucher_date: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-medium focus:bg-white focus:border-blue-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Batch Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={voucherForm.batch_no}
                    onChange={(e) => setVoucherForm((p) => ({ ...p, batch_no: e.target.value.toUpperCase() }))}
                    placeholder="e.g. BCH-20261209-101"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-mono font-bold focus:bg-white focus:border-blue-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Load Master Formula (Auto-Fill BOM)
                  </label>
                  <select
                    value={voucherForm.formula_id}
                    onChange={(e) => handleSelectFormula(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-medium focus:bg-white focus:border-blue-800 focus:outline-none"
                  >
                    <option value="">-- Select Master Formula (or enter custom below) --</option>
                    {formulas.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.formula_name} ({f.product_name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Formula Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={voucherForm.formula_name}
                    onChange={(e) => setVoucherForm((p) => ({ ...p, formula_name: e.target.value }))}
                    placeholder="e.g. Nygra Dishwash Gel Standard Formula"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-medium focus:bg-white focus:border-blue-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target Finished Product <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={voucherForm.finished_product}
                    onChange={(e) => setVoucherForm((p) => ({ ...p, finished_product: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-medium focus:bg-white focus:border-blue-800 focus:outline-none"
                  >
                    <option value="">-- Select Finished Good SKU --</option>
                    {fgStockList.map((fg) => (
                      <option key={fg.name} value={fg.name}>
                        {fg.name} (Live FG Stock: {fmtNum(fg.stock, 0)} {fg.uom})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Planned Qty <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0.001"
                      step="any"
                      value={voucherForm.planned_qty}
                      onChange={(e) => setVoucherForm((p) => ({ ...p, planned_qty: e.target.value }))}
                      className={`w-full rounded-xl border bg-slate-50/50 px-3 py-2 text-xs font-mono font-bold ${
                        Number(voucherForm.planned_qty) > 0 ? 'border-slate-200' : 'border-rose-300 bg-rose-50/60'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">UOM</label>
                    <input
                      type="text"
                      value={voucherForm.uom}
                      onChange={(e) => setVoucherForm((p) => ({ ...p, uom: e.target.value }))}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-medium"
                    />
                  </div>
                </div>
              </div>

              {/* Planned Qty no longer silently disagrees with the formula's base batch size. */}
              {formulaScale.mismatch && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Planned Qty ({fmtNum(formulaScale.planned, 0)} {voucherForm.uom}) is{' '}
                      <strong className="font-mono">{fmtNum(formulaScale.factor, 3)}x</strong> the formula's base batch
                      of <strong className="font-mono">{fmtNum(formulaScale.base, 0)}</strong>, but the raw material
                      quantities below are still at the base amounts.
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={rescaleRawMaterialsToPlanned}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-extrabold hover:bg-amber-700 cursor-pointer shrink-0"
                  >
                    Rescale raw materials to {fmtNum(formulaScale.factor, 3)}x
                  </button>
                </div>
              )}

              {/* Raw Materials Used Table */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Raw Materials Used (Live Chemical Stock)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setVoucherForm((p) => ({
                        ...p,
                        raw_materials: [...p.raw_materials, { material: chemStockList[0]?.name || '', qty: '', uom: 'KG' }]
                      }))
                    }
                    className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Raw Material
                  </button>
                </div>

                <div className="w-full overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Raw Material</th>
                        <th className="py-2.5 px-3 text-right">Available</th>
                        <th className="py-2.5 px-3 w-32">Qty Used</th>
                        <th className="py-2.5 px-3 w-24">UOM</th>
                        <th className="py-2.5 px-3 text-right">Balance After</th>
                        <th className="py-2.5 px-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {voucherForm.raw_materials.map((row, idx) => {
                        const avail = getAvailableChemForForm(row.material);
                        const entered = Number(row.qty || 0);
                        const rem = +(avail - entered).toFixed(3);
                        const isNeg = entered > 0 && rem < 0;
                        return (
                          <tr key={idx} className={isNeg ? 'bg-rose-50/70' : 'bg-white'}>
                            <td className="py-2 px-3">
                              <select
                                value={row.material}
                                onChange={(e) => {
                                  const nextMat = e.target.value;
                                  const found = inventory.findChem(nextMat);
                                  setVoucherForm((p) => ({
                                    ...p,
                                    raw_materials: p.raw_materials.map((r, i) =>
                                      i === idx ? { ...r, material: nextMat, uom: found?.uom || r.uom || 'KG' } : r
                                    )
                                  }));
                                }}
                                className="w-full min-w-[200px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium"
                              >
                                <option value="">-- Select Chemical Raw Material --</option>
                                {chemStockList.map((c) => (
                                  <option key={c.name} value={c.name}>
                                    {c.name} ({fmtNum(c.stock)} {c.uom})
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-semibold text-slate-700 whitespace-nowrap">
                              {fmtNum(avail)} {row.uom}
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                min="0.0001"
                                step="any"
                                placeholder="0"
                                value={row.qty}
                                onChange={(e) =>
                                  setVoucherForm((p) => ({
                                    ...p,
                                    raw_materials: p.raw_materials.map((r, i) =>
                                      i === idx ? { ...r, qty: e.target.value } : r
                                    )
                                  }))
                                }
                                className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono font-bold ${
                                  isNeg ? 'border-rose-400 bg-rose-50 text-rose-800' : 'border-slate-200 bg-white'
                                }`}
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="text"
                                value={row.uom}
                                onChange={(e) =>
                                  setVoucherForm((p) => ({
                                    ...p,
                                    raw_materials: p.raw_materials.map((r, i) =>
                                      i === idx ? { ...r, uom: e.target.value } : r
                                    )
                                  }))
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                              />
                            </td>
                            <td className={`py-2 px-3 text-right font-mono font-bold whitespace-nowrap ${isNeg ? 'text-rose-700' : 'text-emerald-700'}`}>
                              {fmtNum(rem)} {row.uom}
                            </td>
                            <td className="py-2 px-2 text-center">
                              {voucherForm.raw_materials.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVoucherForm((p) => ({
                                      ...p,
                                      raw_materials: p.raw_materials.filter((_, i) => i !== idx)
                                    }))
                                  }
                                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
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

              {/* Official Verification and Confirmation of Production Planner (Production Planner Name + Digital Signature + Confirm) */}
              <OfficialPhysicalVerificationBlock
                voucherType="production"
                referenceNo={voucherForm.voucher_no || voucherForm.batch_no}
                batchNo={voucherForm.batch_no}
                finishedProduct={voucherForm.finished_product}
                defaultPlannerName={currentUser?.full_name || ''}
                value={voucherForm}
                onChange={(next) => setVoucherForm((p) => ({ ...p, ...next }))}
                onNotify={(msg) => showBanner(true, msg)}
              />

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-2">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Production Notes / Shift Remarks</label>
                  <input
                    type="text"
                    value={voucherForm.notes}
                    onChange={(e) => setVoucherForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Reactor vessel, shift operator, QC batch remarks..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={voucherSaving || !voucherStockValidation.valid}
                  className="px-5 py-2.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {voucherSaving
                      ? 'Posting to Issued Production...'
                      : voucherForm.id
                        ? 'Update & Post to Issued Production'
                        : 'Post to Issued Production'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  <strong>Strict RBAC — Read-Only Oversight:</strong> Production Vouchers can only be created or edited by the <strong>Production Team</strong> (e.g., Production Planner).
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          PAGE 1.5: ISSUED PACKING (Exact Mirror of Issued Production: Date Filters + Top Issued Packing Vouchers -> Packing Confirmed -> Packing Logs & Main FG)
         ===================================================================== */}
      {activeTab === 'issued_packing' && access.canViewIssuedPacking && (
        <div className="space-y-5">
          {/* Date Selector Toolbar (Matches Issued Production: Packing Date + Today / Yesterday / All Scheduled Days + New Packing Voucher) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                <Calendar className="w-4 h-4 text-[#0F3460]" />
                <span className="text-xs font-bold text-slate-700">Packing Date:</span>
                <input
                  type="date"
                  value={issuedPackingDate}
                  onChange={(e) => {
                    setIssuedPackingDate(e.target.value || todayStr());
                    setShowAllIssuedPackingDates(false);
                  }}
                  className="bg-transparent text-xs font-mono font-bold text-slate-900 focus:outline-none cursor-pointer"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setIssuedPackingDate(todayStr());
                  setShowAllIssuedPackingDates(false);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                  !showAllIssuedPackingDates && issuedPackingDate === todayStr()
                    ? 'bg-[#0F3460] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setIssuedPackingDate(yesterdayStr());
                  setShowAllIssuedPackingDates(false);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                  !showAllIssuedPackingDates && issuedPackingDate === yesterdayStr()
                    ? 'bg-[#0F3460] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => setShowAllIssuedPackingDates(true)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                  showAllIssuedPackingDates
                    ? 'bg-[#0F3460] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All Scheduled Days
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-[11px] font-medium text-slate-500">
                Auto-populated from <strong>Packing Journal</strong> issues
              </span>
              {access.canEditPackingJournal && (
                <button
                  type="button"
                  onClick={() => {
                    setPackingForm(createEmptyPackingForm());
                    switchPlannerTab('packing');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Packing Voucher</span>
                </button>
              )}
            </div>
          </div>

          {/* TOP PRIMARY SECTION: Issued Packing Vouchers (Active Queue with View, Edit, Delete & Packing Confirmed triggers) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#0F3460]" />
                  <span>Issued Packing Vouchers</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                    {filteredIssuedPacking.length} Active
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Active vouchers posted from <strong>Packing Journal</strong>
                  {showAllIssuedPackingDates ? ' across all scheduled days' : ` for ${issuedPackingDate}`}. Click{' '}
                  <strong>Packing Confirmed</strong> to transfer into{' '}
                  <strong>Packing Journal Voucher Logs</strong> and credit Main Godown FG Inventory.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'ALL', label: 'All Active' },
                  { id: 'VERIFIED', label: 'Verified Seal' },
                  { id: 'PENDING', label: 'Verification Pending' }
                ].map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setPackingVerifyFilter(flt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                      packingVerifyFilter === flt.id
                        ? 'bg-[#0F3460] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredIssuedPacking.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="text-sm font-bold text-slate-800">
                  {confirmedOnSelectedPackingDateCount > 0
                    ? `All issued packing vouchers for ${showAllIssuedPackingDates ? 'scheduled dates' : issuedPackingDate} are confirmed and logged in Packing Journal Voucher Logs.`
                    : `No active issued packing vouchers for ${showAllIssuedPackingDates ? 'any date' : issuedPackingDate}.`}
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Post a packing voucher on the <strong>Packing Journal</strong> page and it will automatically appear here.
                </p>
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">Date &amp; Voucher</th>
                      <th className="py-2.5 px-3">Batch No</th>
                      <th className="py-2.5 px-3">Finished Product &amp; Output</th>
                      <th className="py-2.5 px-3">Packing Materials Allocated</th>
                      <th className="py-2.5 px-3">Status &amp; Verification</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredIssuedPacking.map((j) => (
                      <tr key={j.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-900">{j.packing_date}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{j.journal_no}</div>
                          {Number(j.edit_count || 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => setPreviewPackingSlip(j)}
                              className="mt-1 px-2 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[9px] font-black uppercase inline-flex items-center gap-1 cursor-pointer"
                              title={`Edited ${j.edit_count} time(s) · Last modified ${j.last_edited_at} by ${j.last_edited_by}. Click to inspect immutable diff.`}
                            >
                              <History className="w-2.5 h-2.5" /> Edited ({j.edit_count})
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="px-2.5 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 font-mono font-bold text-[11px]">
                            {j.batch_no}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{j.finished_product}</div>
                          <div className="text-[11px] text-slate-500">
                            <strong className="font-mono text-emerald-700">
                              +{fmtNum(j.finished_qty, 0)} {j.uom}
                            </strong>{' '}
                            ·{' '}
                            <span className="font-mono text-slate-600">
                              {fmtNum(j.boxes, 1)} Cartons ({j.units_per_box || 12}/box)
                            </span>
                          </div>
                          {j.notes && (
                            <div className="text-[10px] text-slate-400 italic mt-0.5 truncate max-w-[240px]" title={j.notes}>
                              {j.notes}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1 max-w-[280px]">
                            {(j.packing_materials || []).map((pm, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-medium"
                              >
                                {pm.material}: <strong className="font-mono">{fmtNum(pm.qty)} {pm.uom}</strong>
                              </span>
                            ))}
                            {(j.extra_issues || []).flatMap((ex) =>
                              (ex.items || []).map((it, idx) => (
                                <span
                                  key={`ex-${ex.id}-${idx}`}
                                  className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-950 text-[10px] font-bold"
                                  title={`Extra Issued (${ex.issue_no}) by ${ex.issued_by_name} at ${ex.issued_at}${ex.reason ? ` — ${ex.reason}` : ''}`}
                                >
                                  Extra · {it.material}: <strong className="font-mono">+{fmtNum(it.qty)} {it.uom}</strong>
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                              Awaiting Confirmation
                            </span>
                            {j.is_verified ? (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-black uppercase"
                                title={j.verifier_name ? `Verified by ${j.verifier_name}` : 'Physically Verified'}
                              >
                                <ShieldCheck className="w-2.5 h-2.5" />
                                <span>Verified{j.verifier_name ? ` · ${j.verifier_name}` : ''}</span>
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">Verification Pending</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewPackingSlip(j)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                              title="View / Print Packing Voucher Slip"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {access.canModifyIssuedPackingVoucher && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleEditPackingJournal(j)}
                                  className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                                  title="Edit Packing Voucher (Production Planner Only)"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePackingJournal(j)}
                                  className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                                  title="Cancel & Delete Issued Packing Voucher (Production Planner Only)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {access.canEditPackingJournal && (
                              <button
                                type="button"
                                disabled={togglingPackingConfirmId === j.id}
                                onClick={() => handleTogglePackingConfirm(j, true)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer transition"
                                title="Confirm packing complete, log into Packing Journal Voucher Logs, and credit Main Godown FG"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{togglingPackingConfirmId === j.id ? 'Confirming...' : 'Packing Confirmed'}</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 4 Live KPI Telemetry Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-amber-200/80 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                {showAllIssuedPackingDates ? 'Active Issued Packing' : `Active (${issuedPackingDate})`}
              </div>
              <div className="text-2xl font-black text-amber-700 mt-1">{filteredIssuedPacking.length}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Pending confirmation</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Units Being Packed</div>
              <div className="text-2xl font-black text-slate-900 mt-1">
                {fmtNum(filteredIssuedPacking.reduce((s, j) => s + Number(j.finished_qty || 0), 0), 0)} Units
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Ready for FG credit on confirm</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Master Cartons</div>
              <div className="text-2xl font-black text-[#0F3460] mt-1">
                {fmtNum(filteredIssuedPacking.reduce((s, j) => s + Number(j.boxes || 0), 0), 1)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {filteredIssuedPacking.reduce((s, j) => s + (j.packing_materials || []).length, 0)} packing material lines
              </div>
            </div>
            <div className="bg-white rounded-xl border border-emerald-200/80 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Confirmed &amp; Stocked</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">{confirmedOnSelectedPackingDateCount}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">In Packing Logs &amp; Main FG</div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          PAGE 2: PACKING JOURNAL PAGE (Editable ONLY by Packing Team / Production Planner)
         ===================================================================== */}
      {activeTab === 'packing' && access.canViewPackingJournal && (
        <div className="space-y-5">
          {/* KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Packing Journals</div>
              <div className="text-2xl font-black text-slate-900 mt-1">{plannerState.packingJournals.length}</div>
            </div>
            <div className="bg-white rounded-xl border border-amber-200/80 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Batches Awaiting Packing</div>
              <div className="text-2xl font-black text-amber-700 mt-1">{pendingPackingBatches.length}</div>
            </div>
            <div className="bg-white rounded-xl border border-emerald-200/80 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Total FG Packed</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">{fmtNum(fgLogStats.totalQty, 0)} Units</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Master Cartons Packed</div>
              <div className="text-2xl font-black text-[#0F3460] mt-1">{fmtNum(fgLogStats.totalBoxes, 1)}</div>
            </div>
          </div>

          {/* Packing Journal Editor — Strictly rendered ONLY for Packing Team */}
          {access.canEditPackingJournal ? (
            <form
              onSubmit={handleSavePackingJournal}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#0F3460]" />
                    <span>{packingForm.id ? `Edit Packing Journal (${packingForm.batch_no})` : 'New Packing Journal'}</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Select a Production Batch Number, record packing materials consumed and finished output packed. Saving automatically populates the Finished Goods Log and updates Main Godown FG Inventory.
                  </p>
                </div>
                {packingForm.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setPackingForm(createEmptyPackingForm());
                      setPackingError('');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              {(packingError || !packingStockValidation.valid) && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      {!packingStockValidation.valid && <div>{NEGATIVE_STOCK_ERROR}</div>}
                      {packingError && <div>{packingError}</div>}
                    </div>
                  </div>
                  <StockShortfallNotice validation={packingStockValidation} heading="Packing material shortfall" />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Packing Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={packingForm.packing_date}
                    onChange={(e) => setPackingForm((p) => ({ ...p, packing_date: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-medium focus:bg-white focus:border-blue-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Production Batch Number <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    disabled={Boolean(packingForm.id)}
                    value={packingForm.production_voucher_id}
                    onChange={(e) => handleSelectBatchForPacking(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 disabled:bg-slate-100 px-3 py-2 text-xs font-mono font-bold focus:bg-white focus:border-blue-800 focus:outline-none"
                  >
                    <option value="">-- Select Production Batch --</option>
                    {plannerState.availableBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batch_no} · {b.finished_product} ({b.status === 'Packed & Stocked' ? 'Packed' : 'Awaiting Packing'})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Finished Product <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={packingForm.finished_product}
                    onChange={(e) => setPackingForm((p) => ({ ...p, finished_product: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-medium focus:bg-white focus:border-blue-800 focus:outline-none"
                  >
                    <option value="">-- Select Finished Product --</option>
                    {fgStockList.map((fg) => (
                      <option key={fg.name} value={fg.name}>
                        {fg.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Finished Qty <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="any"
                      placeholder="e.g. 120"
                      value={packingForm.finished_qty}
                      onChange={(e) => setPackingForm((p) => ({ ...p, finished_qty: e.target.value }))}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Units/Box</label>
                    <input
                      type="number"
                      min="1"
                      value={packingForm.units_per_box}
                      onChange={(e) => setPackingForm((p) => ({ ...p, units_per_box: e.target.value }))}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Packing Materials Used Table */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Packing Materials Used (Live Packing Stock)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setPackingForm((p) => ({
                        ...p,
                        packing_materials: [...p.packing_materials, { material: packStockList[0]?.name || '', qty: '', uom: 'NOS' }]
                      }))
                    }
                    className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Packing Material
                  </button>
                </div>

                <div className="w-full overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Packing Material</th>
                        <th className="py-2.5 px-3 text-right">Available</th>
                        <th className="py-2.5 px-3 w-32">Qty Used</th>
                        <th className="py-2.5 px-3 w-24">UOM</th>
                        <th className="py-2.5 px-3 text-right">Balance After</th>
                        <th className="py-2.5 px-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {packingForm.packing_materials.map((row, idx) => {
                        const avail = getAvailablePackForForm(row.material);
                        const entered = Number(row.qty || 0);
                        const rem = +(avail - entered).toFixed(3);
                        const isNeg = entered > 0 && rem < 0;
                        return (
                          <tr key={idx} className={isNeg ? 'bg-rose-50/70' : 'bg-white'}>
                            <td className="py-2 px-3">
                              <select
                                value={row.material}
                                onChange={(e) => {
                                  const nextMat = e.target.value;
                                  const found = inventory.findPack(nextMat);
                                  setPackingForm((p) => ({
                                    ...p,
                                    packing_materials: p.packing_materials.map((r, i) =>
                                      i === idx ? { ...r, material: nextMat, uom: found?.uom || r.uom || 'NOS' } : r
                                    )
                                  }));
                                }}
                                className="w-full min-w-[200px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium"
                              >
                                <option value="">-- Select Packing Material --</option>
                                {packStockList.map((pk) => (
                                  <option key={pk.name} value={pk.name}>
                                    {pk.name} ({fmtNum(pk.stock)} {pk.uom})
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-semibold text-slate-700 whitespace-nowrap">
                              {fmtNum(avail)} {row.uom}
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                min="0.0001"
                                step="any"
                                placeholder="0"
                                value={row.qty}
                                onChange={(e) =>
                                  setPackingForm((p) => ({
                                    ...p,
                                    packing_materials: p.packing_materials.map((r, i) =>
                                      i === idx ? { ...r, qty: e.target.value } : r
                                    )
                                  }))
                                }
                                className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono font-bold ${
                                  isNeg ? 'border-rose-400 bg-rose-50 text-rose-800' : 'border-slate-200 bg-white'
                                }`}
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="text"
                                value={row.uom}
                                onChange={(e) =>
                                  setPackingForm((p) => ({
                                    ...p,
                                    packing_materials: p.packing_materials.map((r, i) =>
                                      i === idx ? { ...r, uom: e.target.value } : r
                                    )
                                  }))
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                              />
                            </td>
                            <td className={`py-2 px-3 text-right font-mono font-bold whitespace-nowrap ${isNeg ? 'text-rose-700' : 'text-emerald-700'}`}>
                              {fmtNum(rem)} {row.uom}
                            </td>
                            <td className="py-2 px-2 text-center">
                              {packingForm.packing_materials.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPackingForm((p) => ({
                                      ...p,
                                      packing_materials: p.packing_materials.filter((_, i) => i !== idx)
                                    }))
                                  }
                                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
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

              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>2-Step Packing Confirmation Flow:</strong> Issuing this voucher deducts packing materials and displays the batch in <strong>Issued Packing</strong>. Click <strong>Packing Confirmed</strong> once packing finishes to transfer it into <strong>Packing Journal Voucher Logs</strong> and credit{' '}
                  <strong>
                    +{fmtNum(packingForm.finished_qty || 0, 0)} {packingForm.uom} (
                    {fmtNum((Number(packingForm.finished_qty || 0) / Math.max(1, Number(packingForm.units_per_box || 12))), 2)} Cartons)
                  </strong>{' '}
                  to Main Godown FG Inventory.
                </span>
              </div>

              {/* Official Verification and Confirmation of Production Planner (Production Planner Name + Digital Signature + Confirm) */}
              <OfficialPhysicalVerificationBlock
                voucherType="packing"
                referenceNo={packingForm.journal_no || packingForm.batch_no}
                batchNo={packingForm.batch_no}
                finishedProduct={packingForm.finished_product}
                defaultPlannerName={currentUser?.full_name || ''}
                value={packingForm}
                onChange={(next) => setPackingForm((p) => ({ ...p, ...next }))}
                onNotify={(msg) => showBanner(true, msg)}
              />

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Packing Line Remarks</label>
                  <input
                    type="text"
                    value={packingForm.notes}
                    onChange={(e) => setPackingForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Packaging line, sticker lot, carton seal notes..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={packingSaving || !packingStockValidation.valid}
                  className="px-5 py-2.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {packingSaving
                      ? 'Posting to Issued Packing...'
                      : packingForm.id
                        ? 'Update & Post to Issued Packing'
                        : 'Issue Packing Voucher → Issued Packing'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 flex items-center gap-2.5 text-xs text-amber-900">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                <strong>Strict RBAC — Read-Only Oversight:</strong> Packing Journals can only be created or edited by the <strong>Packing Team</strong> or <strong>Production Planner</strong>.
              </span>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          PAGE 2.5: FINISHED PRODUCTION REGISTER (Completed Productions Tracking Ledger)
         ===================================================================== */}
      {activeTab === 'prod_logs' && access.canViewProductionLogs && (
        <div className="space-y-5">
          {/* KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-emerald-200/80 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Total Completed</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">{allCompletedProductionLogs.length}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Moved from Issued Production</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Completed Today</div>
              <div className="text-2xl font-black text-slate-900 mt-1">{completedTodayCount}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{todayStr()}</div>
            </div>
            <div className="bg-white rounded-xl border border-indigo-200/80 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Total Planned Qty</div>
              <div className="text-2xl font-black text-indigo-800 mt-1">
                {fmtNum(allCompletedProductionLogs.reduce((s, v) => s + Number(v.planned_qty || 0), 0), 0)} Units
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Unique Products</div>
              <div className="text-2xl font-black text-[#0F3460] mt-1">
                {new Set(allCompletedProductionLogs.map((v) => String(v.finished_product || '').toLowerCase())).size}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-emerald-600" />
                  <span>Finished Production Register (Completed Production History)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Simple chronological tracker of all productions marked Done from the Issued Production page.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <input
                    type="date"
                    value={logDateFilter}
                    onChange={(e) => setLogDateFilter(e.target.value)}
                    className="bg-transparent text-xs font-mono font-bold text-slate-800 focus:outline-none cursor-pointer"
                  />
                </div>
                {logDateFilter && (
                  <button
                    type="button"
                    onClick={() => setLogDateFilter('')}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    All Dates
                  </button>
                )}
              </div>
            </div>

            {filteredProductionLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No completed productions in Finished Production Register yet. Mark a batch as <strong>Production Done</strong> on the <strong>Issued Production</strong> page to log it here.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">Production Date</th>
                      <th className="py-2.5 px-3">Batch &amp; Voucher</th>
                      <th className="py-2.5 px-3">Formula &amp; Finished Product</th>
                      <th className="py-2.5 px-3">Raw Materials Used</th>
                      <th className="py-2.5 px-3">Completion &amp; Verification</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProductionLogs.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-900">{v.voucher_date}</div>
                          <div className="text-[10px] text-emerald-700 font-semibold">
                            Done: {v.completed_at ? String(v.completed_at).replace('T', ' ').slice(0, 16) : 'Completed'}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono font-bold text-[11px]">
                            {v.batch_no}
                          </span>
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">{v.voucher_no}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{v.finished_product}</div>
                          <div className="text-[11px] text-slate-500">
                            {v.formula_name} · <strong className="font-mono">{fmtNum(v.planned_qty, 0)} {v.uom}</strong>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1">
                            {(v.raw_materials || []).map((rm, i) => (
                              <span key={i} className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-medium">
                                {rm.material}: <strong className="font-mono">{fmtNum(rm.qty)} {rm.uom}</strong>
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>{v.status === 'Packed & Stocked' ? 'Done & Packed' : 'Production Done'}</span>
                            </span>
                            {v.is_verified && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-black uppercase">
                                <ShieldCheck className="w-2.5 h-2.5" />
                                <span>Verified{v.verifier_name ? ` · ${v.verifier_name}` : ''}</span>
                              </span>
                            )}
                            {v.completed_by_name && (
                              <div className="text-[10px] text-slate-400">by {v.completed_by_name}</div>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewProductionSlip(v)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                              title="View / Print Completed Production Voucher Slip & Verification Seal"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {access.canEditProductionVoucher && (
                              <button
                                type="button"
                                disabled={togglingDoneId === v.id}
                                onClick={() => handleToggleProductionDone(v, false)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                title="Move back to Issued Production"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reopen</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          PAGE 2.75: PACKING JOURNAL VOUCHER LOGS (Audit, Search & Slip Print)
         ===================================================================== */}
      {activeTab === 'packing_logs' && access.canViewPackingJournalLogs && (
        <div className="space-y-5">
          {/* 4 Packing Voucher KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Packing Vouchers Logged</div>
              <div className="text-2xl font-black text-slate-900 mt-1">{packingLogStats.totalVouchers}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {packingLogDateFilter ? `On ${packingLogDateFilter}` : 'All recorded dates'}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-teal-200/80 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">Packed Today</div>
              <div className="text-2xl font-black text-teal-700 mt-1">{packingLogStats.todayCount} Vouchers</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                +{fmtNum(packingLogStats.todayUnits, 0)} Units ({todayStr()})
              </div>
            </div>
            <div className="bg-white rounded-xl border border-emerald-200/80 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">FG Output Packed</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">+{fmtNum(packingLogStats.totalUnits, 0)} Units</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{fmtNum(packingLogStats.totalBoxes, 1)} Master Cartons</div>
            </div>
            <div className="bg-white rounded-xl border border-indigo-200/80 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Packing Materials Deducted</div>
              <div className="text-2xl font-black text-indigo-800 mt-1">{fmtNum(packingLogStats.totalMaterialQty, 0)}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Across {packingLogStats.totalMaterialLines} material lines</div>
            </div>
          </div>

          {/* Filter & Action Toolbar */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#0F3460]" />
                  <span>Packing Journal Voucher Logs</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Complete batch-linked register of every Packing Journal voucher, packing materials deducted, and Finished Goods credited.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <input
                    type="date"
                    value={packingLogDateFilter}
                    onChange={(e) => setPackingLogDateFilter(e.target.value)}
                    className="bg-transparent text-xs font-mono font-bold text-slate-800 focus:outline-none cursor-pointer"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setPackingLogDateFilter(todayStr())}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                    packingLogDateFilter === todayStr()
                      ? 'bg-[#0F3460] text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setPackingLogDateFilter(yesterdayStr())}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                    packingLogDateFilter === yesterdayStr()
                      ? 'bg-[#0F3460] text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  Yesterday
                </button>
                {packingLogDateFilter && (
                  <button
                    type="button"
                    onClick={() => setPackingLogDateFilter('')}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    All Dates
                  </button>
                )}
                {canExportCsv(currentUser) && (
                  <button
                    type="button"
                    onClick={handleExportPackingLogsCsv}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                    <span>Export CSV</span>
                  </button>
                )}
              </div>
            </div>

            {filteredPackingJournalLogs.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="text-sm font-bold text-slate-800">
                  No confirmed Packing Journal vouchers{packingLogDateFilter ? ` for ${packingLogDateFilter}` : ''}.
                </div>
                <p className="text-xs text-slate-500">
                  Click <strong>Packing Confirmed</strong> on a record in <strong>Issued Packing</strong> to transfer it here and credit Finished Goods inventory.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Card Layout (<768px) */}
                <div className="md:hidden divide-y divide-slate-100">
                  {filteredPackingJournalLogs.map((j) => (
                    <div key={j.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-xs text-slate-900">{j.journal_no}</span>
                            <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 font-mono font-bold text-[10px]">
                              {j.batch_no}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">{j.packing_date}</div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                          +{fmtNum(j.finished_qty, 0)} {j.uom}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900">
                        {j.finished_product}{' '}
                        <span className="text-slate-500 font-mono font-medium">({fmtNum(j.boxes, 1)} Cartons)</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {(j.packing_materials || []).map((pm, idx) => (
                          <span key={idx} className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[10px]">
                            {pm.material}: <strong className="font-mono">{fmtNum(pm.qty)} {pm.uom}</strong>
                          </span>
                        ))}
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[10px] text-slate-500">
                          By <strong>{j.created_by_name || 'Packing Team'}</strong>
                        </span>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewPackingSlip(j)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" /> Slip
                          </button>
                          {access.canModifyIssuedPackingVoucher && (
                            <button
                              type="button"
                              onClick={() => {
                                handleEditPackingJournal(j);
                                setActiveTab('packing');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold cursor-pointer"
                            >
                              Edit
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Full Audit Table (>=768px) */}
                <div className="hidden md:block w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4">Date &amp; Voucher No</th>
                        <th className="py-2.5 px-3">Batch No</th>
                        <th className="py-2.5 px-3">Finished Product &amp; Packed Output</th>
                        <th className="py-2.5 px-3">Packing Materials Used</th>
                        <th className="py-2.5 px-3">Logged By &amp; Sync</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredPackingJournalLogs.map((j) => (
                        <tr key={j.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono font-bold text-slate-900">{j.packing_date}</div>
                            <button
                              type="button"
                              onClick={() => setPreviewPackingSlip(j)}
                              className="text-[11px] font-mono font-bold text-[#0F3460] hover:underline cursor-pointer"
                            >
                              {j.journal_no}
                            </button>
                            {j.created_at && (
                              <div className="text-[10px] text-slate-400 font-mono">
                                {String(j.created_at).replace('T', ' ').slice(0, 16)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className="px-2.5 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 font-mono font-bold text-[11px]">
                              {j.batch_no}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-slate-900">{j.finished_product}</div>
                            <div className="text-[11px] text-emerald-700 font-bold mt-0.5">
                              +{fmtNum(j.finished_qty, 0)} {j.uom}{' '}
                              <span className="text-slate-500 font-mono font-medium">
                                ({fmtNum(j.boxes, 1)} Cartons · {j.units_per_box || 12}/box)
                              </span>
                            </div>
                            {j.notes && <div className="text-[10px] text-slate-400 italic mt-0.5">{j.notes}</div>}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap gap-1">
                              {(j.packing_materials || []).map((pm, idx) => (
                                <span key={idx} className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-medium">
                                  {pm.material}: <strong className="font-mono">{fmtNum(pm.qty)} {pm.uom}</strong>
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-800">{j.confirmed_by_name || j.created_by_name || 'Packing Team'}</div>
                            {j.confirmed_at && (
                              <div className="text-[10px] text-emerald-700 font-mono">
                                Confirmed: {String(j.confirmed_at).replace('T', ' ').slice(0, 16)}
                              </div>
                            )}
                            <div className="flex flex-col items-start gap-1 mt-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-bold">
                                <CheckCircle2 className="w-2.5 h-2.5" /> Packing Confirmed · FG Synced
                              </span>
                              {j.is_verified && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-black uppercase">
                                  <ShieldCheck className="w-2.5 h-2.5" />
                                  <span>Verified{j.verifier_name ? ` · ${j.verifier_name}` : ''}</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setPreviewPackingSlip(j)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                                title="View / Print Packing Journal Voucher Slip"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {access.canEditPackingJournal && (
                                <button
                                  type="button"
                                  disabled={togglingPackingConfirmId === j.id}
                                  onClick={() => handleTogglePackingConfirm(j, false)}
                                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  title="Reopen back to Issued Packing"
                                >
                                  <RotateCcw className="w-3 h-3" /> Reopen
                                </button>
                              )}
                              {access.canModifyIssuedPackingVoucher && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleEditPackingJournal(j)}
                                    className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                                    title="Edit Packing Journal Voucher (Production Planner Only)"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePackingJournal(j)}
                                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                                    title="Delete Packing Journal Voucher (Production Planner Only)"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* FINISHED GOODS LOG — read-only register of packed & stocked batches.
          Reachable by the Packing and Main Godown FG teams, who are granted canViewFinishedGoodsLog
          but previously had no tab at all and so could not open the module. */}
      {activeTab === 'fg_logs' && access.canViewFinishedGoodsLog && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Logged Batches</div>
              <div className="text-2xl font-black text-[#0F3460] mt-1">{fgLogStats.totalBatches}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Total Quantity</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">{fmtNum(fgLogStats.totalQty, 0)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Total Cartons</div>
              <div className="text-2xl font-black text-[#0F3460] mt-1">{fmtNum(fgLogStats.totalBoxes, 1)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Distinct SKUs</div>
              <div className="text-2xl font-black text-[#0F3460] mt-1">{fgLogStats.uniqueSkus}</div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[#0F3460]" />
                  Finished Goods Log
                </h3>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                  Every batch packed and stocked into the Main Godown FG ledger. Written by the packing
                  confirmation and by direct FG entries — this register is read-only.
                </p>
              </div>
              <span className="px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                Read only
              </span>
            </div>

            {filteredFgLogs.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Box className="w-9 h-9 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-500">
                  {searchQuery.trim()
                    ? 'No finished goods entries match that search.'
                    : 'No finished goods have been logged yet.'}
                </p>
                {!searchQuery.trim() && (
                  <p className="text-[11px] text-slate-400 font-medium">
                    Entries appear here once a Packing Journal is confirmed, or an FG receipt is posted
                    to the Main Godown.
                  </p>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3">Packed Date</th>
                      <th className="py-2.5 px-3">Batch No</th>
                      <th className="py-2.5 px-3">Packing No</th>
                      <th className="py-2.5 px-3">Finished Product</th>
                      <th className="py-2.5 px-3">Quantity</th>
                      <th className="py-2.5 px-3">Cartons</th>
                      <th className="py-2.5 px-3">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredFgLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 text-xs font-mono font-semibold text-slate-700 whitespace-nowrap">
                          {log.packed_date || '—'}
                        </td>
                        <td className="py-3 px-3 text-xs font-mono font-bold text-[#0F3460] whitespace-nowrap">
                          {log.batch_no || '—'}
                        </td>
                        <td className="py-3 px-3 text-xs font-mono text-slate-600 whitespace-nowrap">
                          {log.packing_no || '—'}
                        </td>
                        <td className="py-3 px-3 text-xs font-semibold text-slate-800">
                          {log.finished_product || '—'}
                          {log.formula_name && (
                            <div className="text-[10px] text-slate-400 font-medium">{log.formula_name}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs font-mono font-bold text-emerald-700 whitespace-nowrap">
                          {fmtNum(log.quantity, 2)} {log.uom || 'Units'}
                        </td>
                        <td className="py-3 px-3 text-xs font-mono text-slate-700 whitespace-nowrap">
                          {fmtNum(log.boxes, 1)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wide ${
                              log.source_type === 'direct_fg_entry'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {log.source_type === 'direct_fg_entry' ? 'Direct FG Entry' : 'Packing Confirmed'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PRINTABLE PACKING JOURNAL VOUCHER SLIP PREVIEW MODAL */}
      {previewPackingSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90dvh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  MALABAR MYLEGACY LLP · NYGRA ERP
                </div>
                <h3 className="text-base font-black text-slate-900">
                  Packing Journal Voucher — {previewPackingSlip.journal_no}
                </h3>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Voucher</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPackingSlip(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-3.5 border border-slate-200/80">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Packing Date</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">{previewPackingSlip.packing_date}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Batch Number</div>
                  <div className="font-mono font-bold text-teal-800 mt-0.5">{previewPackingSlip.batch_no}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Output Packed</div>
                  <div className="font-mono font-black text-emerald-700 mt-0.5">
                    +{fmtNum(previewPackingSlip.finished_qty, 0)} {previewPackingSlip.uom}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Master Cartons</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">
                    {fmtNum(previewPackingSlip.boxes, 1)} ({previewPackingSlip.units_per_box || 12}/box)
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Finished Product</div>
                <div className="text-sm font-black text-slate-900 mt-0.5">{previewPackingSlip.finished_product}</div>
              </div>

              <VoucherMaterialConsumptionBreakdown
                voucherType="packing"
                standardLines={previewPackingSlip.packing_materials || []}
                extraIssues={previewPackingSlip.extra_issues || []}
                varianceBreakdown={previewPackingSlip.material_variance_breakdown || null}
              />

              {previewPackingSlip.notes && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-700">
                  <strong>Remarks:</strong> {previewPackingSlip.notes}
                </div>
              )}

              <OfficialPhysicalVerificationBlock
                voucherType="packing"
                referenceNo={previewPackingSlip.journal_no}
                batchNo={previewPackingSlip.batch_no}
                finishedProduct={previewPackingSlip.finished_product}
                value={previewPackingSlip}
                readOnly={true}
              />

              {Number(previewPackingSlip.edit_count || 0) > 0 && (
                <ImmutableEditHistoryPanel editHistory={previewPackingSlip.edit_history} />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
                <span>
                  Prepared By: <strong className="text-slate-800">{previewPackingSlip.created_by_name || 'Packing Team'}</strong>{' '}
                  ({previewPackingSlip.created_by_role || 'Packing'})
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Auto-Synced to Main Godown FG Ledger
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PRINTABLE PRODUCTION VOUCHER SLIP PREVIEW MODAL */}
      {previewProductionSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90dvh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  MALABAR MYLEGACY LLP · NYGRA ERP
                </div>
                <h3 className="text-base font-black text-slate-900">
                  Production Voucher — {previewProductionSlip.voucher_no}
                </h3>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Voucher</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewProductionSlip(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-3.5 border border-slate-200/80">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Voucher Date</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">{previewProductionSlip.voucher_date}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Batch Number</div>
                  <div className="font-mono font-bold text-indigo-800 mt-0.5">{previewProductionSlip.batch_no}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Planned Output</div>
                  <div className="font-mono font-black text-emerald-700 mt-0.5">
                    {fmtNum(previewProductionSlip.planned_qty, 0)} {previewProductionSlip.uom}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Status</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewProductionSlip.status}</div>
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Formula &amp; Finished Product</div>
                <div className="text-sm font-black text-slate-900 mt-0.5">
                  {previewProductionSlip.finished_product}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Formula: {previewProductionSlip.formula_name}</div>
              </div>

              <VoucherMaterialConsumptionBreakdown
                voucherType="production"
                standardLines={previewProductionSlip.raw_materials || []}
                extraIssues={previewProductionSlip.extra_issues || []}
                varianceBreakdown={previewProductionSlip.material_variance_breakdown || null}
              />

              {previewProductionSlip.notes && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-700">
                  <strong>Remarks:</strong> {previewProductionSlip.notes}
                </div>
              )}

              <OfficialPhysicalVerificationBlock
                voucherType="production"
                referenceNo={previewProductionSlip.voucher_no}
                batchNo={previewProductionSlip.batch_no}
                finishedProduct={previewProductionSlip.finished_product}
                value={previewProductionSlip}
                readOnly={true}
              />

              {Number(previewProductionSlip.edit_count || 0) > 0 && (
                <ImmutableEditHistoryPanel editHistory={previewProductionSlip.edit_history} />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
                <span>
                  Prepared By: <strong className="text-slate-800">{previewProductionSlip.created_by_name || 'Production Team'}</strong>{' '}
                  ({previewProductionSlip.created_by_role || 'Production Planner'})
                </span>
                <span className="inline-flex items-center gap-1 text-indigo-700 font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Raw Materials Reconciled with Chemical Godown
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ProductionPlannerView;
