import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Warehouse,
  Plus,
  MapPin,
  Package,
  ArrowDownLeft,
  ArrowUpRight,
  SlidersHorizontal,
  Users,
  ShieldCheck,
  ShieldAlert,
  Download,
  Search,
  RefreshCw,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Edit3,
  BookOpen,
  UserPlus,
  Lock,
  X,
  Unlink,
  Truck,
  ClipboardCheck,
  Clock,
  Check,
  XCircle
} from 'lucide-react';
import { apiFetch, subscribeErpEvents } from '../utils/apiClient.js';
import { isSuperAdminUser } from './SystemLogsView.jsx';
import { isPlannerSuperAdminOrAdmin } from '../utils/productionPlannerRbac.js';
import { resolvePcsPerBox, pcsToBoxStats, boxesToPcs, formatPcsPerBoxBadge } from '../utils/pcsBoxUtils.js';
import { canExportCsv } from '../utils/granularPermissions.js';
import { downloadCsvChunked } from '../utils/secureExportUtils.js';

const fmtQty = (v) => {
  const n = Number(v || 0);
  if (!Number.isFinite(n)) return '0';
  return Math.abs(n - Math.round(n)) < 0.005 ? Math.round(n).toLocaleString('en-IN') : n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

const fmtCurrency = (v) => `₹${Math.round(Number(v || 0)).toLocaleString('en-IN')}`;

const MOVEMENT_BADGE = {
  INWARD: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  OUTWARD: 'bg-rose-50 text-rose-800 border-rose-200',
  ISSUE: 'bg-amber-50 text-amber-900 border-amber-200',
  DAMAGE: 'bg-rose-100 text-rose-900 border-rose-300',
  ADJUSTMENT_IN: 'bg-blue-50 text-blue-800 border-blue-200',
  ADJUSTMENT_OUT: 'bg-purple-50 text-purple-800 border-purple-200',
  VAN_DISPATCH: 'bg-orange-50 text-orange-900 border-orange-200',
  VAN_RETURN: 'bg-teal-50 text-teal-900 border-teal-200'
};

const MOVEMENT_LABEL = {
  INWARD: 'Received from Main Godown',
  VAN_DISPATCH: 'Dispatched to Van',
  VAN_RETURN: 'Returned from Van',
  DAMAGE: 'Damage / Breakage',
  ADJUSTMENT_IN: 'Stock Correction (+)',
  ADJUSTMENT_OUT: 'Stock Correction (-)',
  OUTWARD: 'Outward',
  ISSUE: 'Issue'
};
const OUTFLOW_TYPES = new Set(['VAN_DISPATCH', 'OUTWARD', 'ISSUE', 'ADJUSTMENT_OUT', 'DAMAGE']);
const VAN_TYPES = new Set(['VAN_DISPATCH', 'VAN_RETURN']);

const SUB_GODOWN_DAMAGE_CAUSES = [
  'In-Transit Leakage & Bottle Puncturing',
  'In-Storage Stacking Collapse / Carton Crush',
  'Seal, Induction Wad or Cap Breach',
  'Torn, Smudged or Defective Labeling',
  'Loading / Unloading Physical Drop & Shatter',
  'Warehouse Moisture / Monsoon Seepage',
  'Batch Expiry / Chemical Degradation',
  'Customer Return — Damaged Pack',
  'Other Physical Damage / Breakage'
];

const SUB_GODOWN_DAMAGE_DISPOSITIONS = [
  '100% Complete Scrap & Write-off',
  'Salvage & Re-pack Intact Units',
  'Return to Main Plant for Reprocessing',
  'Secondary Clearance / Discount Outlet',
  'Insurance / Supervisor Quarantine Hold'
];

const SUB_GODOWN_DAMAGE_LOCATIONS = [
  'Storage Rack / Bay',
  'Unloading Dock / Receiving Bay',
  'Delivery Van Transit',
  'Customer Return Bay',
  'Quarantine Hold Area'
];

const SEVERITY_BADGE = {
  Low: 'bg-slate-100 text-slate-700 border-slate-300',
  Medium: 'bg-amber-50 text-amber-800 border-amber-300',
  High: 'bg-orange-100 text-orange-900 border-orange-300',
  Critical: 'bg-rose-100 text-rose-900 border-rose-400'
};

const CORRECTION_STATUS_BADGE = {
  PENDING: 'bg-amber-50 text-amber-800 border-amber-300',
  APPROVED: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  REJECTED: 'bg-rose-50 text-rose-800 border-rose-300'
};

// Today's date in India, for the default entry date (the server rejects future dates).
const todayIst = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);

// Ledger timestamps are stored in UTC; show them in Indian time.
const fmtIstDateTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

let lineKeySeq = 0;
const newLine = (fgCatalogId = '', qty = '', boxes = '', brand = '') => ({
  key: `ln-${Date.now()}-${(lineKeySeq += 1)}`,
  brand,
  fg_catalog_id: fgCatalogId,
  qty,
  boxes
});

const emptyVoucher = (movementType = 'INWARD') => ({
  movement_type: movementType,
  entry_date: todayIst(),
  reference_no: '',
  party_or_source: '',
  remarks: '',
  van_id: '',
  vehicle_no: '',
  driver_name: '',
  crew_names: '',
  destination: '',
  lines: [newLine()]
});

const makeDamageRef = (godownCode = 'SG') =>
  `DMG-${String(godownCode || 'SG').replace(/[^A-Z0-9-]/gi, '').toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

const emptyDamageForm = (godownCode = 'SG', fgCatalogId = '') => ({
  entry_date: todayIst(),
  reference_no: makeDamageRef(godownCode),
  damage_cause: SUB_GODOWN_DAMAGE_CAUSES[1],
  damage_disposition: SUB_GODOWN_DAMAGE_DISPOSITIONS[0],
  damage_severity: 'Medium',
  damage_location: SUB_GODOWN_DAMAGE_LOCATIONS[0],
  vehicle_no: '',
  remarks: '',
  lines: [newLine(fgCatalogId)]
});

function suggestCodeFromName(name) {
  const clean = String(name || '')
    .replace(/godown|branch|depot|sub/gi, '')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  if (!clean) return 'SG-NEW';
  return `SG-${clean.slice(0, 4)}`;
}

export default function SubGodownsView({
  currentUser,
  sessionUser = null,
  users = [],
  fgCatalog = [],
  lockedGodownId = null,
  initialGodownId = null,
  onInitialGodownOpened = null,
  onDataMutated = null
}) {
  const isSuperAdmin = isSuperAdminUser(currentUser);
  const isAdminOrSuperAdmin = isSuperAdmin || isPlannerSuperAdminOrAdmin(currentUser);
  const isLockedStaff = Boolean(lockedGodownId && !isAdminOrSuperAdmin);

  // All hooks strictly top-level before any conditional returns
  const [subGodowns, setSubGodowns] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [activeGodownId, setActiveGodownId] = useState(lockedGodownId || null);
  const [overviewTab, setOverviewTab] = useState('godowns'); // 'godowns' | 'approvals'
  const [workspaceTab, setWorkspaceTab] = useState('inventory'); // 'inventory' | 'damages' | 'ledger' | 'approvals'
  const [workspaceData, setWorkspaceData] = useState(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  // Global & Per-Godown Stock Correction Approval Queue state
  const [globalApprovals, setGlobalApprovals] = useState([]);
  const [globalApprovalCounts, setGlobalApprovalCounts] = useState({ pending: 0, approved: 0, rejected: 0, total: 0 });
  const [loadingApprovals, setLoadingApprovals] = useState(false);
  const [approvalStatusFilter, setApprovalStatusFilter] = useState('PENDING'); // 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'
  const [approvalGodownFilter, setApprovalGodownFilter] = useState('ALL');
  const [approvalSearch, setApprovalSearch] = useState('');
  const [correctionConfirmModal, setCorrectionConfirmModal] = useState(null); // Staff confirmation dialog before submitting PENDING request
  const [reviewModal, setReviewModal] = useState(null); // { action: 'approve' | 'reject', request: obj, rejectionReason: '' }

  // Overview search & filters
  const [overviewSearch, setOverviewSearch] = useState('');
  const [overviewStatus, setOverviewStatus] = useState('ALL');

  // Workspace search & filters
  const [invSearch, setInvSearch] = useState('');
  const [invStatusFilter, setInvStatusFilter] = useState('ALL');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState('ALL');
  const [damageSearch, setDamageSearch] = useState('');
  const [damageCauseFilter, setDamageCauseFilter] = useState('ALL');
  const [damageSeverityFilter, setDamageSeverityFilter] = useState('ALL');

  // Modals & notifications
  const [banner, setBanner] = useState(null);
  const [godownModal, setGodownModal] = useState(null); // null | { mode: 'create' | 'edit', godown?: obj }
  const [staffModalGodown, setStaffModalGodown] = useState(null);
  const [editItemModal, setEditItemModal] = useState(null);
  const [movementModal, setMovementModal] = useState(null); // null | { itemId, movementType }
  const [submitting, setSubmitting] = useState(false);

  // Create / Edit Sub-Godown Form State
  const [godownForm, setGodownForm] = useState({
    name: '',
    code: '',
    location: '',
    status: 'Active',
    notes: '',
    managerMode: 'none',
    managerExistingUserId: '',
    managerFullName: '',
    managerUsername: '',
    managerPhone: '',
    managerPassword: '',
    inChargeMode: 'none',
    inChargeExistingUserId: '',
    inChargeFullName: '',
    inChargeUsername: '',
    inChargePhone: '',
    inChargePassword: ''
  });

  // Assign / Create Staff Form State
  const [staffForm, setStaffForm] = useState({
    action: 'create', // 'create' | 'assign'
    roleType: 'manager', // 'manager' | 'incharge'
    userId: '',
    full_name: '',
    username: '',
    phone: '',
    password: ''
  });

  // Ledger voucher form: one receipt / van dispatch / correction, with one or more item lines.
  const [moveForm, setMoveForm] = useState(() => emptyVoucher());
  // Dedicated inline Damage Entry form state
  const [damageForm, setDamageForm] = useState(() => emptyDamageForm('SG'));

  const showNotice = useCallback((type, text) => {
    setBanner({ type, text });
  }, []);

  useEffect(() => {
    if (!banner) return undefined;
    const t = setTimeout(() => setBanner(null), 5500);
    return () => clearTimeout(t);
  }, [banner]);

  // Sync locked godown if user switches (e.g. Super Admin Hyper Jump into a Sub-Godown Manager)
  useEffect(() => {
    if (lockedGodownId && !isAdminOrSuperAdmin) {
      setActiveGodownId(lockedGodownId);
    }
  }, [lockedGodownId, isAdminOrSuperAdmin]);

  // Admin or Super Admin opened a specific godown directly (from Hyper Jump or the command bar).
  useEffect(() => {
    if (!initialGodownId || !isAdminOrSuperAdmin) return;
    setActiveGodownId(initialGodownId);
    setWorkspaceTab('inventory');
    if (typeof onInitialGodownOpened === 'function') onInitialGodownOpened();
  }, [initialGodownId, isAdminOrSuperAdmin, onInitialGodownOpened]);

  const loadGlobalApprovals = useCallback(async () => {
    if (!isAdminOrSuperAdmin) return;
    setLoadingApprovals(true);
    try {
      const res = await apiFetch('/api/sub-godowns/correction-requests?status=ALL');
      setGlobalApprovals(Array.isArray(res?.requests) ? res.requests : []);
      if (res?.counts) setGlobalApprovalCounts(res.counts);
    } catch (err) {
      showNotice('err', err?.message || 'Failed to load Stock Correction approval queue.');
    } finally {
      setLoadingApprovals(false);
    }
  }, [isAdminOrSuperAdmin, showNotice]);

  const loadSubGodowns = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await apiFetch('/api/sub-godowns');
      const list = Array.isArray(res?.subGodowns) ? res.subGodowns : [];
      setSubGodowns(list);
      if (isLockedStaff && lockedGodownId) {
        setActiveGodownId(lockedGodownId);
      }
    } catch (err) {
      showNotice('err', err?.message || 'Failed to load Sub-Godowns.');
    } finally {
      setLoadingList(false);
    }
  }, [isLockedStaff, lockedGodownId, showNotice]);

  const loadWorkspace = useCallback(
    async (gid) => {
      if (!gid) return;
      setLoadingWorkspace(true);
      try {
        const res = await apiFetch(`/api/sub-godowns/${encodeURIComponent(gid)}/workspace`);
        setWorkspaceData(res);
      } catch (err) {
        showNotice('err', err?.message || 'Failed to load Sub-Godown workspace.');
        if (!isLockedStaff) setActiveGodownId(null);
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [isLockedStaff, showNotice]
  );

  useEffect(() => {
    loadSubGodowns();
    if (isAdminOrSuperAdmin) loadGlobalApprovals();
  }, [loadSubGodowns, loadGlobalApprovals, isAdminOrSuperAdmin]);

  useEffect(() => {
    if (activeGodownId) {
      loadWorkspace(activeGodownId);
    } else {
      setWorkspaceData(null);
    }
  }, [activeGodownId, loadWorkspace]);

  // Real-time SSE sync when sub-godowns change on another terminal
  useEffect(() => {
    const unsub = subscribeErpEvents((evt) => {
      if (evt?.domain === 'sub-godowns') {
        loadSubGodowns();
        if (isAdminOrSuperAdmin) loadGlobalApprovals();
        if (activeGodownId) loadWorkspace(activeGodownId);
      }
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [loadSubGodowns, loadGlobalApprovals, loadWorkspace, activeGodownId, isAdminOrSuperAdmin]);

  const refreshAll = useCallback(
    async (gidOverride = activeGodownId) => {
      await loadSubGodowns();
      if (isAdminOrSuperAdmin) await loadGlobalApprovals();
      if (gidOverride) await loadWorkspace(gidOverride);
      if (typeof onDataMutated === 'function') await onDataMutated();
    },
    [loadSubGodowns, loadGlobalApprovals, loadWorkspace, activeGodownId, onDataMutated, isAdminOrSuperAdmin]
  );

  // Eligible existing users for staff assignment (excludes Super Admins)
  const assignableUsers = useMemo(
    () => (users || []).filter((u) => u && !isSuperAdminUser(u) && Number(u.is_active) !== 0),
    [users]
  );

  const filteredGodowns = useMemo(() => {
    const q = overviewSearch.trim().toLowerCase();
    return subGodowns.filter((g) => {
      if (overviewStatus !== 'ALL' && g.status !== overviewStatus) return false;
      if (!q) return true;
      return `${g.name} ${g.code} ${g.location}`.toLowerCase().includes(q);
    });
  }, [subGodowns, overviewSearch, overviewStatus]);

  const overviewTotals = useMemo(
    () => ({
      godowns: subGodowns.length,
      active: subGodowns.filter((g) => g.status === 'Active').length,
      skus: subGodowns.reduce((s, g) => s + Number(g.skuCount || 0), 0),
      qty: subGodowns.reduce((s, g) => s + Number(g.totalQty || 0), 0),
      ledger: subGodowns.reduce((s, g) => s + Number(g.ledgerCount || 0), 0),
      lowStock: subGodowns.reduce((s, g) => s + Number(g.lowStockCount || 0), 0),
      pendingCorrections: subGodowns.reduce((s, g) => s + Number(g.pendingCorrectionCount || 0), 0)
    }),
    [subGodowns]
  );

  const filteredGlobalApprovals = useMemo(() => {
    const q = approvalSearch.trim().toLowerCase();
    return (globalApprovals || []).filter((req) => {
      if (approvalStatusFilter !== 'ALL' && req.status !== approvalStatusFilter) return false;
      if (approvalGodownFilter !== 'ALL' && req.godown_id !== approvalGodownFilter) return false;
      if (!q) return true;
      return `${req.request_no} ${req.godown_name} ${req.godown_code} ${req.product_name} ${req.brand} ${req.reason} ${req.requested_by_name} ${req.requested_by_username || ''} ${req.reviewed_by_name || ''} ${req.rejection_reason || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [globalApprovals, approvalStatusFilter, approvalGodownFilter, approvalSearch]);

  const filteredWorkspaceApprovals = useMemo(() => {
    const list = workspaceData?.correctionRequests || [];
    const q = approvalSearch.trim().toLowerCase();
    return list.filter((req) => {
      if (approvalStatusFilter !== 'ALL' && req.status !== approvalStatusFilter) return false;
      if (!q) return true;
      return `${req.request_no} ${req.product_name} ${req.brand} ${req.reason} ${req.requested_by_name} ${req.requested_by_username || ''} ${req.reviewed_by_name || ''} ${req.rejection_reason || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [workspaceData?.correctionRequests, approvalStatusFilter, approvalSearch]);

  const filteredInventory = useMemo(() => {
    const list = workspaceData?.inventory || [];
    const q = invSearch.trim().toLowerCase();
    return list.filter((it) => {
      const isLow = Number(it.current_qty || 0) <= Number(it.reorder_level || 0);
      const isOut = Number(it.current_qty || 0) <= 0;
      if (invStatusFilter === 'LOW' && !isLow) return false;
      if (invStatusFilter === 'OUT' && !isOut) return false;
      if (invStatusFilter === 'HEALTHY' && isLow) return false;
      if (!q) return true;
      return `${it.product_name} ${it.brand} ${it.sku_code} ${it.pack_size}`.toLowerCase().includes(q);
    });
  }, [workspaceData?.inventory, invSearch, invStatusFilter]);

  const filteredLedger = useMemo(() => {
    const list = workspaceData?.ledger || [];
    const q = ledgerSearch.trim().toLowerCase();
    return list.filter((row) => {
      if (ledgerTypeFilter !== 'ALL' && row.movement_type !== ledgerTypeFilter) return false;
      if (!q) return true;
      return `${row.entry_no} ${row.voucher_no || ''} ${row.product_name} ${row.brand} ${row.reference_no} ${row.party_or_source} ${row.remarks} ${row.actor_name} ${row.actor_username || ''} ${row.vehicle_no || ''} ${row.driver_name || ''} ${row.crew_names || ''} ${row.destination || ''} ${row.damage_cause || ''} ${row.damage_disposition || ''} ${row.damage_location || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [workspaceData?.ledger, ledgerSearch, ledgerTypeFilter]);

  const filteredDamages = useMemo(() => {
    const list = workspaceData?.damages || [];
    const q = damageSearch.trim().toLowerCase();
    return list.filter((row) => {
      if (damageCauseFilter !== 'ALL' && (row.damage_cause || '') !== damageCauseFilter) return false;
      if (damageSeverityFilter !== 'ALL' && (row.damage_severity || 'Medium') !== damageSeverityFilter) return false;
      if (!q) return true;
      return `${row.entry_no} ${row.voucher_no || ''} ${row.reference_no || ''} ${row.product_name} ${row.brand} ${row.damage_cause || ''} ${row.damage_disposition || ''} ${row.damage_location || ''} ${row.damage_severity || ''} ${row.vehicle_no || ''} ${row.remarks || ''} ${row.actor_name || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [workspaceData?.damages, damageSearch, damageCauseFilter, damageSeverityFilter]);

  const damageAnalytics = useMemo(() => {
    const list = workspaceData?.damages || [];
    const causeTotals = new Map();
    const vouchers = new Set();
    for (const row of list) {
      if (row.voucher_no) vouchers.add(row.voucher_no);
      const c = String(row.damage_cause || 'Other Physical Damage / Breakage').trim() || 'Other Physical Damage / Breakage';
      causeTotals.set(c, (causeTotals.get(c) || 0) + Number(row.qty || 0));
    }
    let topCause = 'None logged';
    let topQty = 0;
    for (const [cause, qty] of causeTotals.entries()) {
      if (qty > topQty) {
        topQty = qty;
        topCause = cause;
      }
    }
    return {
      topCause,
      topCauseQty: +topQty.toFixed(2),
      distinctVouchers: vouchers.size || list.length
    };
  }, [workspaceData?.damages]);

  // Reset damage filters when switching godowns
  useEffect(() => {
    setDamageSearch('');
    setDamageCauseFilter('ALL');
    setDamageSeverityFilter('ALL');
  }, [activeGodownId]);

  // Modal Open Helpers
  const openCreateGodownModal = () => {
    setGodownForm({
      name: '',
      code: '',
      location: '',
      status: 'Active',
      notes: '',
      managerMode: 'none',
      managerExistingUserId: '',
      managerFullName: '',
      managerUsername: '',
      managerPhone: '',
      managerPassword: '',
      inChargeMode: 'none',
      inChargeExistingUserId: '',
      inChargeFullName: '',
      inChargeUsername: '',
      inChargePhone: '',
      inChargePassword: ''
    });
    setGodownModal({ mode: 'create' });
  };

  const openEditGodownModal = (g) => {
    setGodownForm((prev) => ({
      ...prev,
      name: g.name || '',
      code: g.code || '',
      location: g.location || '',
      status: g.status || 'Active',
      notes: g.notes || ''
    }));
    setGodownModal({ mode: 'edit', godown: g });
  };

  const openMovementModal = (movementType = 'INWARD', fgCatalogId = '') => {
    const v = emptyVoucher(movementType);
    const masterList = workspaceData?.fgMaster || fgCatalog || [];
    const preselectedMaster = fgCatalogId ? masterList.find((f) => f.id === fgCatalogId) : null;
    const preselectedBrand = preselectedMaster ? preselectedMaster.brand || 'Other' : '';
    v.lines = [newLine(fgCatalogId, '', '', preselectedBrand)];
    setMoveForm(v);
    setMovementModal({ movementType });
  };

  const updateVoucher = (patch) => setMoveForm((p) => ({ ...p, ...patch }));
  const updateLine = (key, patch) =>
    setMoveForm((p) => ({ ...p, lines: p.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));
  const addLine = () => setMoveForm((p) => ({ ...p, lines: [...p.lines, newLine()] }));
  const removeLine = (key) =>
    setMoveForm((p) => ({ ...p, lines: p.lines.length > 1 ? p.lines.filter((l) => l.key !== key) : [newLine()] }));

  // Submit Handlers
  const handleSubmitGodown = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (godownModal?.mode === 'create') {
        const body = {
          name: godownForm.name.trim(),
          code: godownForm.code.trim().toUpperCase(),
          location: godownForm.location.trim(),
          status: godownForm.status,
          notes: godownForm.notes.trim(),
          manager:
            godownForm.managerMode === 'none'
              ? { mode: 'none' }
              : godownForm.managerMode === 'assign'
                ? { mode: 'assign', existingUserId: godownForm.managerExistingUserId }
                : {
                    mode: 'create',
                    full_name: godownForm.managerFullName,
                    username: godownForm.managerUsername,
                    phone: godownForm.managerPhone,
                    password: godownForm.managerPassword
                  },
          inCharge:
            godownForm.inChargeMode === 'none'
              ? { mode: 'none' }
              : godownForm.inChargeMode === 'assign'
                ? { mode: 'assign', existingUserId: godownForm.inChargeExistingUserId }
                : {
                    mode: 'create',
                    full_name: godownForm.inChargeFullName,
                    username: godownForm.inChargeUsername,
                    phone: godownForm.inChargePhone,
                    password: godownForm.inChargePassword
                  }
        };
        const res = await apiFetch('/api/sub-godowns', { method: 'POST', body });
        setGodownModal(null);
        await refreshAll();
        showNotice('ok', `Created independent Sub-Godown "${res?.godown?.name || body.name}" (${res?.godown?.code || body.code}).`);
      } else if (godownModal?.mode === 'edit' && godownModal.godown) {
        const res = await apiFetch(`/api/sub-godowns/${encodeURIComponent(godownModal.godown.id)}`, {
          method: 'PUT',
          body: {
            name: godownForm.name.trim(),
            code: godownForm.code.trim().toUpperCase(),
            location: godownForm.location.trim(),
            status: godownForm.status,
            notes: godownForm.notes.trim(),
            ...(godownModal.godown.updated_at ? { expected_updated_at: godownModal.godown.updated_at } : {})
          }
        });
        setGodownModal(null);
        await refreshAll();
        showNotice('ok', `Updated Sub-Godown "${res?.godown?.name || godownForm.name}".`);
      }
    } catch (err) {
      showNotice('err', err?.message || 'Failed to save Sub-Godown.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignOrCreateStaff = async (e, targetGodown) => {
    e.preventDefault();
    if (!targetGodown?.id) return;
    setSubmitting(true);
    try {
      const payload =
        staffForm.action === 'create'
          ? {
              action: 'create',
              roleType: staffForm.roleType,
              full_name: staffForm.full_name.trim(),
              username: staffForm.username.trim(),
              phone: staffForm.phone.trim(),
              password: staffForm.password
            }
          : {
              action: 'assign',
              roleType: staffForm.roleType,
              userId: staffForm.userId
            };
      const res = await apiFetch(`/api/sub-godowns/${encodeURIComponent(targetGodown.id)}/assign-staff`, {
        method: 'POST',
        body: payload
      });
      setStaffForm({
        action: 'create',
        roleType: 'manager',
        userId: '',
        full_name: '',
        username: '',
        phone: '',
        password: ''
      });
      if (staffModalGodown) setStaffModalGodown(res?.godown || staffModalGodown);
      await refreshAll();
      showNotice(
        'ok',
        `${staffForm.action === 'create' ? 'Created' : 'Assigned'} ${res?.user?.role_title || 'staff'} "${res?.user?.full_name || ''}" for ${targetGodown.name}.`
      );
    } catch (err) {
      showNotice('err', err?.message || 'Failed to assign Sub-Godown staff.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnassignStaff = async (targetGodown, userId, fullName) => {
    if (!targetGodown?.id || !userId) return;
    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/sub-godowns/${encodeURIComponent(targetGodown.id)}/assign-staff`, {
        method: 'POST',
        body: { action: 'unassign', userId }
      });
      if (staffModalGodown) setStaffModalGodown(res?.godown || staffModalGodown);
      await refreshAll();
      showNotice('ok', `Removed "${fullName}" from ${targetGodown.name} and revoked active sessions.`);
    } catch (err) {
      showNotice('err', err?.message || 'Failed to unassign staff member.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveItemMeta = async (e) => {
    e.preventDefault();
    if (!activeGodownId || !editItemModal?.id) return;
    setSubmitting(true);
    try {
      await apiFetch(
        `/api/sub-godowns/${encodeURIComponent(activeGodownId)}/inventory/${encodeURIComponent(editItemModal.id)}`,
        {
          method: 'PUT',
          body: {
            reorder_level: Number(editItemModal.reorder_level || 0),
            unit_price: Number(editItemModal.unit_price || 0)
          }
        }
      );
      setEditItemModal(null);
      await refreshAll(activeGodownId);
      showNotice('ok', 'Updated reorder level and price for this godown.');
    } catch (err) {
      showNotice('err', err?.message || 'Failed to update SKU parameters.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitMovement = async (e) => {
    e.preventDefault();
    if (!activeGodownId) return;
    const lines = moveForm.lines
      .filter((l) => l.fg_catalog_id && (Number(l.qty) > 0 || Number(l.boxes) > 0))
      .map((l) => {
        const entry = { fg_catalog_id: l.fg_catalog_id };
        if (Number(l.qty) > 0) entry.qty = Number(l.qty);
        if (Number(l.boxes) > 0) entry.boxes = Number(l.boxes);
        return entry;
      });
    if (!lines.length) {
      showNotice('err', 'Add at least one item with a quantity in Pcs or Boxes.');
      return;
    }

    // Restricted Stock Correction (+/-) for Sub-Godown Manager & In-Charge:
    // Never mutate live stock directly; open the mandatory confirmation dialog to queue a PENDING request.
    if (isLockedStaff && moveForm.movement_type.startsWith('ADJUSTMENT')) {
      const reason = moveForm.remarks.trim();
      if (reason.length < 3) {
        showNotice('err', 'Please provide a clear reason (at least 3 characters) for this Stock Correction request.');
        return;
      }
      const seenSku = new Set();
      const invMap = new Map((workspaceData?.inventory || []).filter((i) => i.fg_catalog_id).map((i) => [i.fg_catalog_id, i]));
      const masterList = workspaceData?.fgMaster || fgCatalog || [];
      const previewItems = [];
      const isSub = moveForm.movement_type === 'ADJUSTMENT_OUT';
      for (const ln of lines) {
        if (seenSku.has(ln.fg_catalog_id)) {
          showNotice('err', 'The same item is listed twice. Combine quantities onto a single line.');
          return;
        }
        seenSku.add(ln.fg_catalog_id);
        const m = masterList.find((f) => f.id === ln.fg_catalog_id);
        const held = invMap.get(ln.fg_catalog_id);
        const ppb = m ? resolvePcsPerBox(m) : null;
        const qtyPcs = Number(ln.qty) > 0 ? Number(ln.qty) : ppb ? boxesToPcs(Number(ln.boxes || 0), ppb) : 0;
        const avail = Number(held?.current_qty || 0);
        if (isSub && qtyPcs > avail + 0.0001) {
          showNotice(
            'err',
            `Cannot request subtraction of ${fmtQty(qtyPcs)} Pcs for "${m?.name || ln.fg_catalog_id}" — live stock is only ${fmtQty(avail)} Pcs.`
          );
          return;
        }
        previewItems.push({
          fg_catalog_id: ln.fg_catalog_id,
          product_name: m?.name || held?.product_name || ln.fg_catalog_id,
          brand: m?.brand || held?.brand || 'NYGRA',
          uom: m?.uom || held?.uom || 'Pcs',
          pcs_per_box: ppb,
          current_qty: avail,
          qty: qtyPcs,
          boxes: ln.boxes,
          projected_qty: isSub ? Math.max(0, +(avail - qtyPcs).toFixed(3)) : +(avail + qtyPcs).toFixed(3)
        });
      }
      setCorrectionConfirmModal({
        movement_type: moveForm.movement_type,
        adjustment_type: isSub ? 'SUBTRACT' : 'ADD',
        entry_date: moveForm.entry_date,
        reference_no: moveForm.reference_no.trim(),
        reason,
        lines,
        previewItems
      });
      return;
    }

    const isVan = VAN_TYPES.has(moveForm.movement_type);
    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/sub-godowns/${encodeURIComponent(activeGodownId)}/ledger`, {
        method: 'POST',
        body: {
          movement_type: moveForm.movement_type,
          entry_date: moveForm.entry_date,
          reference_no: moveForm.reference_no.trim(),
          party_or_source: moveForm.party_or_source.trim(),
          remarks: moveForm.remarks.trim(),
          ...(isVan
            ? {
                van_id: moveForm.van_id,
                vehicle_no: moveForm.vehicle_no.trim(),
                driver_name: moveForm.driver_name.trim(),
                crew_names: moveForm.crew_names.trim(),
                destination: moveForm.destination.trim()
              }
            : {}),
          lines
        }
      });
      setMovementModal(null);
      setWorkspaceTab('ledger');
      await refreshAll(activeGodownId);
      showNotice(
        'ok',
        `${MOVEMENT_LABEL[moveForm.movement_type] || moveForm.movement_type}: voucher ${res?.voucher_no || ''} posted (${lines.length} item${lines.length > 1 ? 's' : ''}) in ${workspaceData?.godown?.name}.`
      );
    } catch (err) {
      showNotice('err', err?.message || 'Failed to post the entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCorrectionRequest = async () => {
    if (!activeGodownId || !correctionConfirmModal) return;
    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/sub-godowns/${encodeURIComponent(activeGodownId)}/correction-requests`, {
        method: 'POST',
        body: {
          adjustment_type: correctionConfirmModal.adjustment_type,
          movement_type: correctionConfirmModal.movement_type,
          entry_date: correctionConfirmModal.entry_date,
          reference_no: correctionConfirmModal.reference_no,
          reason: correctionConfirmModal.reason,
          lines: correctionConfirmModal.lines
        }
      });
      const reqCount = Array.isArray(res?.requests) ? res.requests.length : 1;
      const firstNo = res?.request?.request_no || '';
      setCorrectionConfirmModal(null);
      setMovementModal(null);
      setApprovalStatusFilter('ALL');
      setWorkspaceTab('approvals');
      await refreshAll(activeGodownId);
      showNotice(
        'ok',
        `Submitted ${reqCount > 1 ? `${reqCount} Stock Correction requests` : `Stock Correction request ${firstNo}`} for Admin / Super Admin approval. Live stock remains unchanged until approved.`
      );
    } catch (err) {
      showNotice('err', err?.message || 'Failed to submit Stock Correction request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewCorrection = async (e) => {
    e.preventDefault();
    if (!reviewModal?.request?.id) return;
    setSubmitting(true);
    try {
      const reqId = reviewModal.request.id;
      if (reviewModal.action === 'approve') {
        const res = await apiFetch(`/api/sub-godowns/correction-requests/${encodeURIComponent(reqId)}/approve`, {
          method: 'POST',
          body: {}
        });
        setReviewModal(null);
        await refreshAll(activeGodownId);
        showNotice(
          'ok',
          `Approved ${res?.request?.request_no || reviewModal.request.request_no} — live stock updated and ledger entry ${res?.request?.approved_entry_no || ''} posted.`
        );
      } else {
        const res = await apiFetch(`/api/sub-godowns/correction-requests/${encodeURIComponent(reqId)}/reject`, {
          method: 'POST',
          body: { rejection_reason: String(reviewModal.rejectionReason || '').trim() }
        });
        setReviewModal(null);
        await refreshAll(activeGodownId);
        showNotice(
          'ok',
          `Rejected ${res?.request?.request_no || reviewModal.request.request_no}. Live stock and ledger remained completely unchanged.`
        );
      }
    } catch (err) {
      showNotice('err', err?.message || 'Failed to process Stock Correction decision.');
    } finally {
      setSubmitting(false);
    }
  };

  // Dedicated Damage Entry helpers
  const openDamageSection = (fgCatalogId = '') => {
    const code = workspaceData?.godown?.code || subGodowns.find((g) => g.id === activeGodownId)?.code || 'SG';
    setDamageForm(emptyDamageForm(code, fgCatalogId));
    setWorkspaceTab('damages');
  };

  const updateDamageField = (patch) => setDamageForm((p) => ({ ...p, ...patch }));
  const updateDamageLine = (key, patch) =>
    setDamageForm((p) => ({ ...p, lines: p.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));
  const addDamageLine = () => setDamageForm((p) => ({ ...p, lines: [...p.lines, newLine()] }));
  const removeDamageLine = (key) =>
    setDamageForm((p) => ({ ...p, lines: p.lines.length > 1 ? p.lines.filter((l) => l.key !== key) : [newLine()] }));

  const handleSubmitDamage = async (e) => {
    e.preventDefault();
    if (!activeGodownId) return;
    const cause = String(damageForm.damage_cause || '').trim();
    if (!cause) {
      showNotice('err', 'Please select or enter the root cause of damage.');
      return;
    }
    const lines = damageForm.lines
      .filter((l) => l.fg_catalog_id && (Number(l.qty) > 0 || Number(l.boxes) > 0))
      .map((l) => {
        const entry = { fg_catalog_id: l.fg_catalog_id };
        if (Number(l.qty) > 0) entry.qty = Number(l.qty);
        if (Number(l.boxes) > 0) entry.boxes = Number(l.boxes);
        return entry;
      });
    if (!lines.length) {
      showNotice('err', 'Add at least one damaged item with a quantity in Pcs or Boxes.');
      return;
    }

    // Aggregate requested Pcs per SKU to catch overdraws even across duplicate lines
    const invMap = new Map((workspaceData?.inventory || []).filter((i) => i.fg_catalog_id).map((i) => [i.fg_catalog_id, i]));
    const masterList = workspaceData?.fgMaster || fgCatalog || [];
    const reqBySku = new Map();
    for (const ln of lines) {
      const m = masterList.find((f) => f.id === ln.fg_catalog_id);
      const ppb = m ? resolvePcsPerBox(m) : null;
      const pcs = Number(ln.qty) > 0 ? Number(ln.qty) : ppb ? boxesToPcs(Number(ln.boxes || 0), ppb) : 0;
      reqBySku.set(ln.fg_catalog_id, (reqBySku.get(ln.fg_catalog_id) || 0) + pcs);
    }
    for (const [skuId, reqPcs] of reqBySku.entries()) {
      const held = invMap.get(skuId);
      const avail = Number(held?.current_qty || 0);
      if (reqPcs > avail + 0.0001) {
        showNotice(
          'err',
          `Cannot log ${fmtQty(reqPcs)} Pcs damaged for "${held?.product_name || skuId}" — only ${fmtQty(avail)} Pcs currently in stock.`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/sub-godowns/${encodeURIComponent(activeGodownId)}/ledger`, {
        method: 'POST',
        body: {
          movement_type: 'DAMAGE',
          entry_date: damageForm.entry_date,
          reference_no: damageForm.reference_no.trim(),
          damage_cause: cause,
          damage_disposition: damageForm.damage_disposition,
          damage_severity: damageForm.damage_severity,
          damage_location: damageForm.damage_location,
          vehicle_no: damageForm.vehicle_no.trim(),
          remarks: damageForm.remarks.trim(),
          lines
        }
      });
      const code = workspaceData?.godown?.code || 'SG';
      setDamageForm(emptyDamageForm(code));
      await refreshAll(activeGodownId);
      const totalLoss = Array.isArray(res?.entries)
        ? res.entries.reduce((s, r) => s + Number(r.loss_value || 0), 0)
        : 0;
      showNotice(
        'ok',
        `Damage voucher ${res?.voucher_no || ''} logged (${lines.length} item${lines.length > 1 ? 's' : ''}${totalLoss > 0 ? `, Est. Loss ${fmtCurrency(totalLoss)}` : ''}) in ${workspaceData?.godown?.name}. Stock deducted cleanly.`
      );
    } catch (err) {
      showNotice('err', err?.message || 'Failed to log damage entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportDamagesCsv = () => {
    if (!canExportCsv(currentUser)) {
      showNotice('err', 'CSV export is restricted to Super Admin and Admin accounts.');
      return;
    }
    const gName = workspaceData?.godown?.name || activeGodownId || 'SubGodown';
    const gCode = workspaceData?.godown?.code || 'SG';
    const headers = [
      'Entry No',
      'Voucher No',
      'Incident Date',
      'Damage Ref',
      'Sub-Godown',
      'Brand',
      'Finished Goods SKU',
      'Damaged Qty (Pcs)',
      'UOM',
      'Damaged Boxes',
      'Pcs/Box',
      'Unit Price (INR)',
      'Est. Loss (INR)',
      'Severity',
      'Cause',
      'Disposition',
      'Location / Bay',
      'Vehicle / Van',
      'Remarks',
      'Balance Before',
      'Balance After',
      'Logged By',
      'Role',
      'Logged At (IST)'
    ];
    const rows = filteredDamages.map((r) => {
      const ppb = resolvePcsPerBox(r);
      const bx = pcsToBoxStats(r.qty, ppb);
      return [
        r.entry_no || '',
        r.voucher_no || '',
        r.entry_date || '',
        r.reference_no || '',
        gName,
        r.brand || '',
        r.product_name || '',
        Number(r.qty || 0),
        r.uom || 'Pcs',
        bx.applicable ? bx.boxes : 'N/A',
        ppb || 'N/A',
        Number(r.unit_price_snapshot || 0),
        Number(r.loss_value || 0),
        r.damage_severity || 'Medium',
        r.damage_cause || '',
        r.damage_disposition || '',
        r.damage_location || '',
        r.vehicle_no || '',
        r.remarks || '',
        Number(r.balance_before || 0),
        Number(r.balance_after || 0),
        r.actor_name || '',
        r.actor_role || '',
        fmtIstDateTime(r.created_at)
      ];
    });
    downloadCsvChunked(`nygra_${gCode.toLowerCase()}_damage_register_${todayIst()}.csv`, headers, rows);
    showNotice('ok', `Exported ${rows.length} damage record${rows.length === 1 ? '' : 's'} for ${gName}.`);
  };

  // RBAC Guard (strictly AFTER all hooks)
  if (!isAdminOrSuperAdmin && !isLockedStaff) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center space-y-3 shadow-sm max-w-xl mx-auto mt-10">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-black text-slate-900">Sub-Godown Access Restricted</h2>
        <p className="text-xs text-slate-500">
          Only Admin, Super Admin, or assigned Sub-Godown Managers and In-Charges can access decoupled Sub-Godown inventory and ledgers.
        </p>
      </div>
    );
  }

  const activeGodownObj = workspaceData?.godown || subGodowns.find((g) => g.id === activeGodownId) || null;
  // Items come only from the Super Admin FG master (server copy; app catalog as a fallback).
  const fgMaster = workspaceData?.fgMaster || (fgCatalog || []).filter((f) => Number(f.is_active ?? 1) === 1);
  const stockByMasterId = new Map(
    (workspaceData?.inventory || []).filter((i) => i.fg_catalog_id).map((i) => [i.fg_catalog_id, i])
  );
  const voucherIsOutflow = OUTFLOW_TYPES.has(moveForm.movement_type);
  // Outflows can only pick items this godown actually holds.
  // A van can only return items this godown has sent out before.
  const getItemChoicesForType = (movementType) => {
    if (OUTFLOW_TYPES.has(movementType)) {
      return fgMaster.filter((f) => Number(stockByMasterId.get(f.id)?.current_qty || 0) > 0);
    }
    if (movementType === 'VAN_RETURN') {
      return fgMaster.filter((f) => Number(stockByMasterId.get(f.id)?.outward_qty || 0) > 0);
    }
    return fgMaster;
  };
  const switchVoucherType = (nextType) => {
    const allowedChoices = getItemChoicesForType(nextType);
    const allowedById = new Map(allowedChoices.map((f) => [f.id, f]));
    setMoveForm((p) => {
      const keptLines = p.lines
        .filter((l) => l.fg_catalog_id && allowedById.has(l.fg_catalog_id))
        .map((l) => {
          const item = allowedById.get(l.fg_catalog_id);
          return { ...l, brand: l.brand || item?.brand || 'Other' };
        });
      return { ...emptyVoucher(nextType), lines: keptLines.length ? keptLines : [newLine()] };
    });
  };
  const voucherItemChoices = getItemChoicesForType(moveForm.movement_type);
  const damageItemChoices = getItemChoicesForType('DAMAGE');
  const damageBrands = [...new Set(damageItemChoices.map((f) => f.brand || 'Other'))];
  const damageDraftSummary = (() => {
    let validLines = 0;
    let totalPcs = 0;
    let totalBoxes = 0;
    let totalLoss = 0;
    const reqBySku = new Map();
    for (const ln of damageForm.lines) {
      if (!ln.fg_catalog_id) continue;
      const m = fgMaster.find((f) => f.id === ln.fg_catalog_id);
      const held = stockByMasterId.get(ln.fg_catalog_id);
      const ppb = m ? resolvePcsPerBox(m) : null;
      const pcs = Number(ln.qty) > 0 ? Number(ln.qty) : ppb ? boxesToPcs(Number(ln.boxes || 0), ppb) : 0;
      if (pcs <= 0) continue;
      validLines += 1;
      totalPcs += pcs;
      if (ppb && ppb > 0) totalBoxes += pcs / ppb;
      const unitPrice = Number(held?.unit_price || m?.unit_price || 0);
      totalLoss += pcs * unitPrice;
      reqBySku.set(ln.fg_catalog_id, (reqBySku.get(ln.fg_catalog_id) || 0) + pcs);
    }
    const overdrawIssues = [];
    for (const [skuId, reqPcs] of reqBySku.entries()) {
      const held = stockByMasterId.get(skuId);
      const avail = Number(held?.current_qty || 0);
      if (reqPcs > avail + 0.0001) {
        overdrawIssues.push(`${held?.product_name || skuId} (${fmtQty(reqPcs)} > ${fmtQty(avail)} available)`);
      }
    }
    return {
      validLines,
      totalPcs: +totalPcs.toFixed(2),
      totalBoxes: +totalBoxes.toFixed(2),
      totalLoss: +totalLoss.toFixed(2),
      overdrawIssues
    };
  })();
  const hasVanDispatches = (workspaceData?.inventory || []).some((i) => Number(i.outward_qty || 0) > 0);
  const voucherBrands = [...new Set(voucherItemChoices.map((f) => f.brand || 'Other'))].sort((a, b) =>
    a.localeCompare(b)
  );
  const hasStock = (workspaceData?.inventory || []).some((i) => Number(i.current_qty || 0) > 0);
  // The server records the person actually signed in; in Hyper Jump that is the Super Admin.
  const entryPerson = sessionUser?.id ? sessionUser : currentUser;
  const entryPersonName =
    entryPerson?.id && currentUser?.id && entryPerson.id !== currentUser.id
      ? `${entryPerson.full_name} (in ${currentUser.full_name}'s Hyper Jump view)`
      : entryPerson?.full_name || 'you';
  const entryPersonRole = entryPerson?.role_title || '';
  const pendingTotalCount = Math.max(
    Number(overviewTotals.pendingCorrections || 0),
    Number(globalApprovalCounts.pending || 0)
  );
  const workspacePendingCount = Number(
    workspaceData?.stats?.pendingCorrectionCount ??
      (workspaceData?.correctionRequests || []).filter((r) => r.status === 'PENDING').length
  );

  // Reusable Stock Correction Request card (used in Global Admin Approval Queue & per-godown tab)
  const renderCorrectionRequestCard = (req, { showGodown = true } = {}) => {
    const isAdd = req.adjustment_type === 'ADD' || req.movement_type === 'ADJUSTMENT_IN';
    const isPending = req.status === 'PENDING';
    const ppb = resolvePcsPerBox(req);
    const reqBx = pcsToBoxStats(req.qty, ppb);
    const liveQty = Number(req.live_current_qty ?? req.current_qty_at_request ?? 0);
    const projectedQty = isAdd ? +(liveQty + Number(req.qty || 0)).toFixed(3) : +(liveQty - Number(req.qty || 0)).toFixed(3);
    const liveShortage = isPending && !isAdd && projectedQty < 0;

    return (
      <div
        key={req.id}
        data-correction-req-id={req.id}
        data-correction-status={req.status}
        className={`rounded-2xl border p-4 shadow-2xs transition ${
          isPending
            ? 'bg-white border-amber-300/90'
            : req.status === 'APPROVED'
              ? 'bg-white border-emerald-200/80'
              : 'bg-white border-rose-200/80'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-black text-slate-900">{req.request_no}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border inline-flex items-center gap-1 ${
                  CORRECTION_STATUS_BADGE[req.status] || CORRECTION_STATUS_BADGE.PENDING
                }`}
              >
                {isPending ? (
                  <Clock className="w-3 h-3" />
                ) : req.status === 'APPROVED' ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : (
                  <XCircle className="w-3 h-3" />
                )}
                {req.status}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                  isAdd
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                {isAdd ? '+ ADD (Correction +)' : '- SUBTRACT (Correction -)'}
              </span>
              {showGodown && (
                <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[10px] font-black inline-flex items-center gap-1">
                  <Warehouse className="w-3 h-3 text-cyan-300" />
                  {req.godown_name} ({req.godown_code})
                </span>
              )}
              <span className="text-[10px] font-mono text-slate-400">Entry Date: {req.entry_date}</span>
              {req.reference_no && (
                <span className="text-[10px] font-mono font-bold text-indigo-700">Ref: {req.reference_no}</span>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <div className="text-sm font-black text-slate-900">{req.product_name}</div>
              <div className="text-[11px] font-bold text-slate-500">
                {req.brand} · {formatPcsPerBoxBadge(ppb)}
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700">
              <span className="text-[10px] font-black uppercase text-slate-500 mr-1.5">Reason:</span>
              <span className="font-semibold text-slate-900">{req.reason}</span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
              <span>
                Requested by <strong className="text-slate-800">{req.requested_by_name}</strong>
                {req.requested_by_username ? ` (@${req.requested_by_username})` : ''} · {req.requested_by_role}
              </span>
              <span className="font-mono text-[10px] text-slate-400">{fmtIstDateTime(req.created_at)}</span>
              {isSuperAdmin && req.acting_as_name && (
                <span className="text-[10px] font-bold text-amber-700">Hyper Jump view: {req.acting_as_name}</span>
              )}
            </div>

            {!isPending && req.reviewed_by_name && (
              <div
                className={`p-2.5 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                  req.status === 'APPROVED'
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                    : 'bg-rose-50/70 border-rose-200 text-rose-950'
                }`}
              >
                <div>
                  <strong>{req.status === 'APPROVED' ? 'Approved' : 'Rejected'}</strong> by{' '}
                  <strong>{req.reviewed_by_name}</strong> ({req.reviewed_by_role}) ·{' '}
                  <span className="font-mono text-[10px]">{fmtIstDateTime(req.reviewed_at)}</span>
                  {req.rejection_reason && (
                    <div className="mt-0.5 text-rose-800">
                      Remark: <strong>{req.rejection_reason}</strong>
                    </div>
                  )}
                </div>
                {req.approved_entry_no && (
                  <span className="font-mono text-[10px] font-black px-2 py-0.5 rounded-md bg-white border border-emerald-300 text-emerald-800">
                    Ledger: {req.approved_entry_no}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-2.5 shrink-0 lg:min-w-[235px]">
            <div className="p-3 rounded-xl bg-slate-900 text-white text-right space-y-0.5 w-full">
              <div className="text-[9px] font-black uppercase tracking-wider text-slate-400">Requested Adjustment</div>
              <div className={`text-base font-black font-mono ${isAdd ? 'text-emerald-400' : 'text-rose-400'}`}>
                {isAdd ? '+' : '-'}
                {fmtQty(req.qty)} {req.uom}
              </div>
              <div className="text-[10px] font-mono text-cyan-300">
                {reqBx.applicable
                  ? `${isAdd ? '+' : '-'}${reqBx.decimalLabel} Bx${reqBx.breakdownLabel ? ` (${reqBx.breakdownLabel})` : ''}`
                  : 'N/A (Bulk)'}
              </div>
              {isPending && (
                <div className="pt-1 mt-1 border-t border-slate-700/80 text-[10px] font-mono text-slate-300">
                  Live: <strong>{fmtQty(liveQty)}</strong> →{' '}
                  <strong className={liveShortage ? 'text-rose-400' : 'text-white'}>
                    {liveShortage ? 'INSUFFICIENT' : fmtQty(projectedQty)}
                  </strong>
                </div>
              )}
            </div>

            {liveShortage && (
              <div className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-lg w-full text-center">
                Live stock ({fmtQty(liveQty)}) is now below requested deduction.
              </div>
            )}

            {isPending && isAdminOrSuperAdmin && (
              <div className="flex items-center gap-2 w-full">
                <button
                  type="button"
                  data-approve-correction-btn={req.id}
                  disabled={submitting || liveShortage}
                  onClick={() => setReviewModal({ action: 'approve', request: req, rejectionReason: '' })}
                  className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  data-reject-correction-btn={req.id}
                  disabled={submitting}
                  onClick={() => setReviewModal({ action: 'reject', request: req, rejectionReason: '' })}
                  className="flex-1 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div data-testid="sub-godowns-module" className="space-y-5 pb-12">
      {/* Feedback Toast */}
      {banner && (
        <div
          data-testid="sub-godown-banner"
          className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 shadow-xs ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-rose-50 border-rose-300 text-rose-950'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </span>
          <button type="button" onClick={() => setBanner(null)} className="font-black cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* =====================================================================
          VIEW A: ADMIN & SUPER ADMIN "SUB-GODOWNS" OVERVIEW & APPROVAL QUEUE
         ===================================================================== */}
      {!activeGodownId && isAdminOrSuperAdmin && (
        <>
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#0F3460] text-white flex items-center justify-center shrink-0">
                  <Warehouse className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" />{' '}
                      {isSuperAdmin ? 'Super Admin Multi-Godown Control' : 'Admin Multi-Godown Oversight & Approvals'}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-black inline-flex items-center gap-1">
                      <Unlink className="w-3 h-3" /> Decoupled · Independent Registers &amp; Approval Governance
                    </span>
                  </div>
                  <h1 className="text-xl font-black text-slate-900 tracking-tight mt-1">Sub-Godowns</h1>
                  <p className="text-xs text-slate-500 max-w-3xl">
                    {isSuperAdmin
                      ? 'Manage all independent Finished Goods sub-godowns (Calicut, Nadapuram, Malappuram, Nilambur, and any dynamically added godowns), assign strict Manager & In-Charge accounts, inspect ledgers, and approve stock correction requests.'
                      : 'Inspect all independent Finished Goods sub-godowns, live stock balances, ledgers, and transaction histories, and review pending Stock Correction (+/-) approval requests.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    loadSubGodowns();
                    loadGlobalApprovals();
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingList || loadingApprovals ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                {isSuperAdmin && (
                  <button
                    type="button"
                    data-testid="add-sub-godown-btn"
                    onClick={openCreateGodownModal}
                    className="px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add New Sub-Godown</span>
                  </button>
                )}
              </div>
            </div>

            {/* Executive Summary KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">Sub-Godowns</div>
                <div className="text-lg font-black font-mono text-slate-900 mt-0.5">
                  {overviewTotals.active} <span className="text-xs font-semibold text-slate-400">/ {overviewTotals.godowns}</span>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">Independent SKUs</div>
                <div className="text-lg font-black font-mono text-indigo-700 mt-0.5">{overviewTotals.skus}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">Combined FG Stock</div>
                <div className="text-lg font-black font-mono text-emerald-700 mt-0.5">{fmtQty(overviewTotals.qty)}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">Ledger Entries</div>
                <div className="text-lg font-black font-mono text-slate-900 mt-0.5">{overviewTotals.ledger}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">Low / Reorder Flags</div>
                <div className="text-lg font-black font-mono text-rose-700 mt-0.5">{overviewTotals.lowStock}</div>
              </div>
              <button
                type="button"
                data-testid="sg-overview-pending-kpi"
                onClick={() => {
                  setOverviewTab('approvals');
                  setApprovalStatusFilter('PENDING');
                  loadGlobalApprovals();
                }}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  pendingTotalCount > 0
                    ? 'bg-amber-50/90 hover:bg-amber-100/80 border-amber-300'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200/80'
                }`}
              >
                <div className="text-[10px] font-bold uppercase text-amber-800 flex items-center justify-between">
                  <span>Pending Approvals</span>
                  <ClipboardCheck className="w-3.5 h-3.5 text-amber-600" />
                </div>
                <div className={`text-lg font-black font-mono mt-0.5 ${pendingTotalCount > 0 ? 'text-amber-700' : 'text-slate-600'}`}>
                  {pendingTotalCount}
                </div>
              </button>
            </div>

            {/* Overview Mode Switcher: Sub-Godowns Grid vs. Stock Correction Approvals Queue */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="sg-overview-tab-godowns"
                  onClick={() => setOverviewTab('godowns')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                    overviewTab === 'godowns'
                      ? 'bg-[#0F3460] text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Warehouse className="w-3.5 h-3.5" />
                  <span>All Sub-Godowns ({subGodowns.length})</span>
                </button>
                <button
                  type="button"
                  data-testid="sg-overview-tab-approvals"
                  onClick={() => {
                    setOverviewTab('approvals');
                    loadGlobalApprovals();
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                    overviewTab === 'approvals'
                      ? 'bg-amber-600 text-white shadow-2xs'
                      : pendingTotalCount > 0
                        ? 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>Stock Correction Approvals</span>
                  {pendingTotalCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-black ${
                        overviewTab === 'approvals' ? 'bg-white/20 text-white' : 'bg-amber-600 text-white'
                      }`}
                    >
                      {pendingTotalCount}
                    </span>
                  )}
                </button>
              </div>

              {overviewTab === 'godowns' && (
                <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
                  <div className="relative flex-1 max-w-xs min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={overviewSearch}
                      onChange={(e) => setOverviewSearch(e.target.value)}
                      placeholder="Search sub-godown name, code, or location..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1 text-xs font-bold">
                    {['ALL', 'Active', 'Inactive'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setOverviewStatus(st)}
                        className={`px-3 py-1 rounded-lg cursor-pointer transition ${
                          overviewStatus === st ? 'bg-[#0F3460] text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {st === 'ALL' ? 'All' : st}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* GLOBAL STOCK CORRECTION APPROVAL QUEUE (Admin & Super Admin Only) */}
          {overviewTab === 'approvals' ? (
            <div data-testid="sg-global-approvals-panel" className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'PENDING', label: `Pending (${globalApprovalCounts.pending || 0})`, activeCls: 'bg-amber-600 text-white' },
                    { id: 'APPROVED', label: `Approved (${globalApprovalCounts.approved || 0})`, activeCls: 'bg-emerald-600 text-white' },
                    { id: 'REJECTED', label: `Rejected (${globalApprovalCounts.rejected || 0})`, activeCls: 'bg-rose-600 text-white' },
                    { id: 'ALL', label: `All (${globalApprovalCounts.total || 0})`, activeCls: 'bg-[#0F3460] text-white' }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      data-approval-filter={f.id}
                      onClick={() => setApprovalStatusFilter(f.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition ${
                        approvalStatusFilter === f.id ? f.activeCls : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={approvalGodownFilter}
                    onChange={(e) => setApprovalGodownFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
                  >
                    <option value="ALL">All Sub-Godowns</option>
                    {subGodowns.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.code})
                      </option>
                    ))}
                  </select>
                  <div className="relative min-w-[220px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2" />
                    <input
                      type="text"
                      value={approvalSearch}
                      onChange={(e) => setApprovalSearch(e.target.value)}
                      placeholder="Search request no, SKU, reason, requester..."
                      className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
                    />
                  </div>
                </div>
              </div>

              {filteredGlobalApprovals.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
                  <ClipboardCheck className="w-8 h-8 text-slate-300 mx-auto" />
                  <div className="text-sm font-black text-slate-700">
                    {approvalStatusFilter === 'PENDING'
                      ? 'No pending Stock Correction requests right now'
                      : 'No Stock Correction requests match your filter'}
                  </div>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Whenever a Sub-Godown Manager or In-Charge submits a Stock Correction (+/-), it appears here for Admin / Super Admin approval before affecting live inventory.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredGlobalApprovals.map((req) => renderCorrectionRequestCard(req, { showGodown: true }))}
                </div>
              )}
            </div>
          ) : (
            /* Sub-Godowns Card Grid */
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-2 gap-4">
              {filteredGodowns.map((g) => (
                <div
                  key={g.id}
                  data-sub-godown-card={g.id}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-300 shadow-2xs p-5 flex flex-col justify-between gap-4 transition"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
                          <Warehouse className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-base font-black text-slate-900 truncate">{g.name}</h2>
                            <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[10px] font-black">
                              {g.code}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                                g.status === 'Active'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                            >
                              {g.status}
                            </span>
                            {Number(g.pendingCorrectionCount || 0) > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveGodownId(g.id);
                                  setApprovalStatusFilter('PENDING');
                                  setWorkspaceTab('approvals');
                                }}
                                className="px-2 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Clock className="w-3 h-3" />
                                {g.pendingCorrectionCount} Pending Correction{g.pendingCorrectionCount === 1 ? '' : 's'}
                              </button>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{g.location || 'Location not specified'}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Independent Godown KPI Mini-Grid */}
                    <div className="grid grid-cols-5 gap-1.5 text-center">
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div className="text-[9px] font-bold uppercase text-slate-400">FG SKUs</div>
                        <div className="text-sm font-black font-mono text-slate-900">{g.skuCount}</div>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div className="text-[9px] font-bold uppercase text-slate-400">Stock (Pcs)</div>
                        <div className="text-sm font-black font-mono text-emerald-700">{fmtQty(g.totalQty)}</div>
                      </div>
                      <div className="p-2 rounded-xl bg-blue-50/60 border border-blue-200/70">
                        <div className="text-[9px] font-bold uppercase text-blue-600">Stock (Box)</div>
                        <div className="text-sm font-black font-mono text-[#0F3460]">{fmtQty(g.totalBoxes)}</div>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div className="text-[9px] font-bold uppercase text-slate-400">Ledger</div>
                        <div className="text-sm font-black font-mono text-indigo-700">{g.ledgerCount}</div>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div className="text-[9px] font-bold uppercase text-slate-400">Low Stock</div>
                        <div className={`text-sm font-black font-mono ${g.lowStockCount > 0 ? 'text-rose-700' : 'text-slate-600'}`}>
                          {g.lowStockCount}
                        </div>
                      </div>
                    </div>

                    {/* Assigned RBAC Accounts */}
                    <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/70 space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-black uppercase text-[10px] text-slate-500 flex items-center gap-1">
                          <Users className="w-3 h-3" /> Assigned Godown Accounts (Scoped RBAC)
                        </span>
                        {isSuperAdmin && (
                          <button
                            type="button"
                            data-manage-staff-btn={g.id}
                            onClick={() => setStaffModalGodown(g)}
                            className="text-[10px] font-black text-indigo-700 hover:underline cursor-pointer"
                          >
                            + Create / Assign Staff
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(g.managers || []).map((u) => (
                          <span
                            key={u.id}
                            className="px-2 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 font-bold text-[10px]"
                          >
                            Mgr: {u.full_name} (@{u.username})
                          </span>
                        ))}
                        {(g.inCharges || []).map((u) => (
                          <span
                            key={u.id}
                            className="px-2 py-0.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 font-bold text-[10px]"
                          >
                            In-Charge: {u.full_name} (@{u.username})
                          </span>
                        ))}
                        {(!g.managers || g.managers.length === 0) && (!g.inCharges || g.inCharges.length === 0) && (
                          <span className="text-slate-400 italic text-[11px]">No Manager or In-Charge assigned yet</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      data-open-godown-btn={g.id}
                      onClick={() => {
                        setActiveGodownId(g.id);
                        setWorkspaceTab('inventory');
                      }}
                      className="flex-1 py-2 px-3 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Open FG Inventory &amp; Ledger</span>
                    </button>
                    {isSuperAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditGodownModal(g)}
                          className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setStaffModalGodown(g)}
                          className="py-2 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Staff</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* =====================================================================
          VIEW B: INDIVIDUAL DECOUPLED SUB-GODOWN WORKSPACE
          (Entered by Super Admin OR locked directly for Sub-Godown Staff!)
         ===================================================================== */}
      {activeGodownId && (
        <div data-testid="sub-godown-workspace" className="space-y-4">
          {/* Workspace Header */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                {isAdminOrSuperAdmin && (
                  <button
                    type="button"
                    data-testid="back-to-sub-godowns-btn"
                    onClick={() => setActiveGodownId(null)}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 cursor-pointer shrink-0"
                    title="Back to All Sub-Godowns"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <div className="w-11 h-11 rounded-2xl bg-[#0F3460] text-white flex items-center justify-center shrink-0">
                  <Warehouse className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[10px] font-black">
                      {activeGodownObj?.code || activeGodownId}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-black inline-flex items-center gap-1">
                      <Unlink className="w-3 h-3" /> Finished Goods Only · Items from Super Admin FG Master · Separate from Main FG
                    </span>
                    {isLockedStaff && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-black">
                        Scoped to Your Assigned Godown ({currentUser?.role_title})
                      </span>
                    )}
                  </div>
                  <h1 className="text-xl font-black text-slate-900 tracking-tight mt-1">
                    {activeGodownObj?.name || 'Sub-Godown Workspace'}
                  </h1>
                  <div className="text-xs text-slate-500 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{activeGodownObj?.location || 'Independent Branch Depot'}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => loadWorkspace(activeGodownId)}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingWorkspace ? 'animate-spin' : ''}`} />
                  <span>Sync</span>
                </button>
                <button
                  type="button"
                  data-testid="sg-receive-btn"
                  onClick={() => openMovementModal('INWARD')}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  <span>Receive from Main Godown</span>
                </button>
                <button
                  type="button"
                  data-testid="sg-van-dispatch-btn"
                  title={hasStock ? 'Dispatch available stock to a delivery van' : 'Open Dispatch to Van (receive stock from Main Godown first)'}
                  onClick={() => openMovementModal('VAN_DISPATCH')}
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>Dispatch to Van</span>
                </button>
                <button
                  type="button"
                  data-testid="sg-van-return-btn"
                  title={hasVanDispatches ? 'Record unsold goods returning from a van' : 'Open Return from Van (dispatch goods to a van first)'}
                  onClick={() => openMovementModal('VAN_RETURN')}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  <span>Return from Van</span>
                </button>
                <button
                  type="button"
                  data-testid="sg-log-damage-btn"
                  title={hasStock ? 'Log broken, leaked, or expired stock in this sub-godown' : 'Open Damage Entry & Register'}
                  onClick={() => openDamageSection('')}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Log Damage</span>
                </button>
                <button
                  type="button"
                  data-testid="sg-correction-btn"
                  title={
                    isLockedStaff
                      ? 'Submit a Stock Correction (+/-) request for Admin / Super Admin approval'
                      : 'Post a Stock Correction (+/-) entry'
                  }
                  onClick={() => openMovementModal('ADJUSTMENT_IN')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
                    isLockedStaff
                      ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900 font-black'
                      : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{isLockedStaff ? 'Request Stock Correction' : 'Stock Correction'}</span>
                </button>
              </div>
            </div>

            {/* Workspace KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">FG Items Held</div>
                <div className="text-lg font-black font-mono text-slate-900">{workspaceData?.stats?.skuCount ?? 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">Closing Stock (Pcs)</div>
                <div className="text-lg font-black font-mono text-emerald-700">{fmtQty(workspaceData?.stats?.totalQty)}</div>
              </div>
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/80">
                <div className="text-[10px] font-bold uppercase text-blue-700">Closing Stock (Boxes)</div>
                <div className="text-lg font-black font-mono text-[#0F3460]">{fmtQty(workspaceData?.stats?.totalBoxes)}</div>
              </div>
              <button
                type="button"
                onClick={() => openDamageSection('')}
                className="p-3 rounded-xl bg-rose-50/70 hover:bg-rose-50 border border-rose-200/80 text-left transition cursor-pointer"
                title="Open Damage Entry & Register"
              >
                <div className="text-[10px] font-bold uppercase text-rose-700 flex items-center justify-between">
                  <span>Damaged Stock</span>
                  <ShieldAlert className="w-3 h-3 text-rose-500" />
                </div>
                <div className="text-lg font-black font-mono text-rose-700">
                  {fmtQty(workspaceData?.stats?.totalDamagedQty)} <span className="text-[10px] font-bold">Pcs</span>
                </div>
                <div className="text-[10px] font-mono font-bold text-rose-600/90">
                  {fmtQty(workspaceData?.stats?.totalDamagedBoxes)} Bx · {fmtCurrency(workspaceData?.stats?.totalDamagedLoss)}
                </div>
              </button>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">Est. Stock Value</div>
                <div className="text-lg font-black font-mono text-indigo-700">{fmtCurrency(workspaceData?.stats?.totalValue)}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">Ledger Entries</div>
                <div className="text-lg font-black font-mono text-slate-900">{workspaceData?.stats?.ledgerCount ?? 0}</div>
              </div>
            </div>

            {/* Workspace Tabs */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              {[
                { id: 'inventory', label: `FG Stock Register (${(workspaceData?.inventory || []).length})`, icon: Package },
                { id: 'damages', label: `Damage Entry & Log (${workspaceData?.stats?.damageCount ?? (workspaceData?.damages || []).length})`, icon: ShieldAlert },
                { id: 'ledger', label: `Stock Ledger (${workspaceData?.stats?.ledgerCount ?? (workspaceData?.ledger || []).length})`, icon: BookOpen },
                {
                  id: 'approvals',
                  label: isAdminOrSuperAdmin
                    ? `Stock Correction Approvals (${workspacePendingCount})`
                    : `Correction Requests (${(workspaceData?.correctionRequests || []).length})`,
                  icon: ClipboardCheck,
                  badgeCount: workspacePendingCount
                }
              ].map((tab) => {
                const Icon = tab.icon;
                const active = workspaceTab === tab.id;
                const isDamageTab = tab.id === 'damages';
                const isApprovalTab = tab.id === 'approvals';
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-sg-tab={tab.id}
                    onClick={() => {
                      if (isDamageTab && damageForm.reference_no.startsWith('DMG-SG-') && activeGodownObj?.code) {
                        updateDamageField({ reference_no: makeDamageRef(activeGodownObj.code) });
                      }
                      if (isApprovalTab && isLockedStaff && approvalStatusFilter === 'PENDING') {
                        setApprovalStatusFilter('ALL');
                      }
                      setWorkspaceTab(tab.id);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                      active
                        ? isDamageTab
                          ? 'bg-rose-700 text-white shadow-2xs'
                          : isApprovalTab
                            ? 'bg-amber-600 text-white shadow-2xs'
                            : 'bg-[#0F3460] text-white shadow-2xs'
                        : isDamageTab
                          ? 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
                          : isApprovalTab && workspacePendingCount > 0
                            ? 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* TAB 1: INDEPENDENT FG STOCK REGISTER */}
          {workspaceTab === 'inventory' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={invSearch}
                    onChange={(e) => setInvSearch(e.target.value)}
                    placeholder="Search SKU, product name, brand..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
                  />
                </div>
                <select
                  value={invStatusFilter}
                  onChange={(e) => setInvStatusFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
                >
                  <option value="ALL">All Stock Levels</option>
                  <option value="LOW">Low / At Reorder</option>
                  <option value="OUT">Zero Stock</option>
                  <option value="HEALTHY">Healthy</option>
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                    <tr>
                      <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200/70">Brand</th>
                      <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200/70">Finished Goods SKU</th>
                      <th rowSpan={2} className="py-2.5 px-2.5 text-center border-r border-slate-200/70">Pcs/Box</th>
                      <th colSpan={2} className="py-1.5 px-2 text-center border-b border-r border-slate-200/70 bg-slate-100/70">Opening</th>
                      <th colSpan={2} className="py-1.5 px-2 text-center border-b border-r border-slate-200/70 bg-emerald-50/60 text-emerald-800">Received (+In)</th>
                      <th colSpan={2} className="py-1.5 px-2 text-center border-b border-r border-slate-200/70 bg-rose-50/60 text-rose-800">Issued (-Out)</th>
                      <th rowSpan={2} className="py-2.5 px-2.5 text-right border-r border-slate-200/70 bg-rose-50/30 text-rose-800">-Dmg</th>
                      <th rowSpan={2} className="py-2.5 px-2.5 text-right border-r border-slate-200/70">Adj</th>
                      <th colSpan={2} className="py-1.5 px-2 text-center border-b border-r border-slate-200/70 bg-blue-50/70 text-[#0F3460]">Closing Stock</th>
                      <th rowSpan={2} className="py-2.5 px-2.5 text-right border-r border-slate-200/70">Reorder</th>
                      <th rowSpan={2} className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                    <tr className="text-[9px]">
                      <th className="py-1.5 px-2 text-right bg-slate-100/40">Pcs</th>
                      <th className="py-1.5 px-2 text-right border-r border-slate-200/70 bg-slate-100/40 text-blue-800">Box</th>
                      <th className="py-1.5 px-2 text-right bg-emerald-50/40 text-emerald-700">Pcs</th>
                      <th className="py-1.5 px-2 text-right border-r border-slate-200/70 bg-emerald-50/40 text-emerald-800">Box</th>
                      <th className="py-1.5 px-2 text-right bg-rose-50/40 text-rose-700">Pcs</th>
                      <th className="py-1.5 px-2 text-right border-r border-slate-200/70 bg-rose-50/40 text-rose-800">Box</th>
                      <th className="py-1.5 px-2 text-right bg-blue-50/50 text-slate-900">Pcs</th>
                      <th className="py-1.5 px-2 text-right border-r border-slate-200/70 bg-blue-50/50 text-[#0F3460]">Box</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredInventory.length === 0 ? (
                      <tr>
                        <td colSpan="15" className="py-12 text-center text-slate-400">
                          No stock in {activeGodownObj?.name} yet. Use <strong>Receive from Main Godown</strong> when goods arrive; items are picked from the Super Admin FG master.
                        </td>
                      </tr>
                    ) : (
                      filteredInventory.map((it) => {
                        const isLow = Number(it.current_qty || 0) <= Number(it.reorder_level || 0);
                        const ppb = resolvePcsPerBox(it);
                        const opBx = pcsToBoxStats(it.opening_qty, ppb);
                        const inBx = pcsToBoxStats(it.inward_qty, ppb);
                        const outBx = pcsToBoxStats(it.outward_qty, ppb);
                        const dmgBx = pcsToBoxStats(it.damaged_qty || 0, ppb);
                        const adjBx = pcsToBoxStats(it.adjustment_qty, ppb);
                        const clBx = pcsToBoxStats(it.current_qty, ppb);
                        return (
                          <tr key={it.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-bold text-slate-600 whitespace-nowrap border-r border-slate-100">{it.brand}</td>
                            <td className="py-2.5 px-3 border-r border-slate-100">
                              <div className="font-black text-slate-900">{it.product_name}</div>
                              <div className="text-[10px] text-slate-400 font-mono">{it.uom}</div>
                              {it.not_in_master ? (
                                <div className="text-[10px] font-bold text-rose-600">Not in FG master: can only be dispatched</div>
                              ) : it.master_active === false ? (
                                <div className="text-[10px] font-bold text-amber-700">Inactive in FG master</div>
                              ) : null}
                            </td>
                            <td className="py-2.5 px-2.5 text-center font-mono text-[10px] border-r border-slate-100 whitespace-nowrap">
                              <span className={`px-1.5 py-0.5 rounded font-bold ${ppb ? 'bg-indigo-50 text-indigo-800 border border-indigo-200/80' : 'bg-slate-100 text-slate-500'}`}>
                                {formatPcsPerBoxBadge(ppb)}
                              </span>
                            </td>
                            {/* Opening Pcs / Box */}
                            <td className="py-2.5 px-2 text-right font-mono text-slate-600 whitespace-nowrap">{fmtQty(it.opening_qty)}</td>
                            <td className="py-2.5 px-2 text-right font-mono text-blue-800/85 border-r border-slate-100 whitespace-nowrap" title={opBx.breakdownLabel || ''}>
                              {opBx.applicable ? opBx.decimalLabel : 'N/A'}
                            </td>
                            {/* Received Pcs / Box */}
                            <td className="py-2.5 px-2 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">+{fmtQty(it.inward_qty)}</td>
                            <td className="py-2.5 px-2 text-right font-mono text-emerald-800 border-r border-slate-100 whitespace-nowrap" title={inBx.breakdownLabel || ''}>
                              {inBx.applicable ? `+${inBx.decimalLabel}` : 'N/A'}
                            </td>
                            {/* Issued Pcs / Box */}
                            <td className="py-2.5 px-2 text-right font-mono font-bold text-rose-700 whitespace-nowrap">-{fmtQty(it.outward_qty)}</td>
                            <td className="py-2.5 px-2 text-right font-mono text-rose-800 border-r border-slate-100 whitespace-nowrap" title={outBx.breakdownLabel || ''}>
                              {outBx.applicable ? `-${outBx.decimalLabel}` : 'N/A'}
                            </td>
                            {/* Damaged */}
                            <td className="py-2.5 px-2.5 text-right font-mono border-r border-slate-100 whitespace-nowrap bg-rose-50/20">
                              {Number(it.damaged_qty || 0) > 0 ? (
                                <>
                                  <div className="font-black text-rose-700">-{fmtQty(it.damaged_qty)}</div>
                                  {dmgBx.applicable && (
                                    <div className="text-[9px] text-rose-600/90" title={dmgBx.breakdownLabel || ''}>
                                      (-{dmgBx.decimalLabel} Bx)
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span className="text-slate-300">0</span>
                              )}
                            </td>
                            {/* Adj */}
                            <td className="py-2.5 px-2.5 text-right font-mono text-slate-600 border-r border-slate-100 whitespace-nowrap">
                              <div>{Number(it.adjustment_qty || 0) >= 0 ? `+${fmtQty(it.adjustment_qty)}` : fmtQty(it.adjustment_qty)}</div>
                              {adjBx.applicable && Number(it.adjustment_qty || 0) !== 0 && (
                                <div className="text-[9px] text-slate-500">({adjBx.decimalLabel} Bx)</div>
                              )}
                            </td>
                            {/* Closing Pcs / Box */}
                            <td className="py-2.5 px-2 text-right font-mono font-black bg-blue-50/30 whitespace-nowrap">
                              <span className={isLow ? 'text-rose-700' : 'text-slate-900'}>
                                {fmtQty(it.current_qty)}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono font-black text-[#0F3460] bg-blue-50/30 border-r border-slate-100 whitespace-nowrap">
                              {clBx.applicable ? (
                                <div>
                                  <div>{clBx.decimalLabel} Bx</div>
                                  {clBx.breakdownLabel && (
                                    <div className="text-[9px] font-semibold text-indigo-700">{clBx.breakdownLabel}</div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400 font-semibold">N/A</span>
                              )}
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono text-slate-500 border-r border-slate-100 whitespace-nowrap">{fmtQty(it.reorder_level)}</td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {it.fg_catalog_id && it.master_active !== false && (
                                  <button
                                    type="button"
                                    onClick={() => openMovementModal('INWARD', it.fg_catalog_id)}
                                    className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-black cursor-pointer"
                                  >
                                    + Receive
                                  </button>
                                )}
                                {it.fg_catalog_id && Number(it.current_qty || 0) > 0 && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openMovementModal('VAN_DISPATCH', it.fg_catalog_id)}
                                      className="px-2 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-900 border border-orange-200 text-[10px] font-black cursor-pointer"
                                    >
                                      To Van
                                    </button>
                                    <button
                                      type="button"
                                      data-sg-row-damage-btn={it.fg_catalog_id}
                                      onClick={() => openDamageSection(it.fg_catalog_id)}
                                      className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-black cursor-pointer"
                                      title="Log damage / breakage for this SKU"
                                    >
                                      - Dmg
                                    </button>
                                  </>
                                )}
                                {isSuperAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => setEditItemModal({ ...it })}
                                    className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                                    title="Super Admin: reorder level / price for this godown"
                                  >
                                    <SlidersHorizontal className="w-3.5 h-3.5" />
                                  </button>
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
          )}

          {/* TAB 2: DEDICATED DAMAGE ENTRY & REGISTER */}
          {workspaceTab === 'damages' && (
            <div data-testid="sg-damage-section" className="space-y-4">
              {/* 4-Card Damage Intelligence KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-2xl border border-rose-200/80 p-4 shadow-2xs">
                  <div className="text-[10px] font-black uppercase text-rose-700 tracking-wider">Damage Incidents</div>
                  <div className="text-2xl font-black font-mono text-slate-900 mt-1">
                    {workspaceData?.stats?.damageCount ?? (workspaceData?.damages || []).length}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Across {damageAnalytics.distinctVouchers} voucher{damageAnalytics.distinctVouchers === 1 ? '' : 's'}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-rose-200/80 p-4 shadow-2xs">
                  <div className="text-[10px] font-black uppercase text-rose-700 tracking-wider">Damaged Volume</div>
                  <div className="text-2xl font-black font-mono text-rose-700 mt-1">
                    {fmtQty(workspaceData?.stats?.totalDamagedQty)} <span className="text-xs font-bold">Pcs</span>
                  </div>
                  <div className="text-[11px] font-mono font-bold text-[#0F3460] mt-0.5">
                    {fmtQty(workspaceData?.stats?.totalDamagedBoxes)} Boxes equivalent
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-rose-200/80 p-4 shadow-2xs">
                  <div className="text-[10px] font-black uppercase text-rose-700 tracking-wider">Est. Financial Loss</div>
                  <div className="text-2xl font-black font-mono text-rose-800 mt-1">
                    {fmtCurrency(workspaceData?.stats?.totalDamagedLoss)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Frozen at unit price on posting</div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
                  <div className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Top Root Cause</div>
                  <div className="text-xs font-black text-slate-900 mt-1.5 line-clamp-2" title={damageAnalytics.topCause}>
                    {damageAnalytics.topCause}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                    {damageAnalytics.topCauseQty > 0 ? `${fmtQty(damageAnalytics.topCauseQty)} Pcs affected` : 'No incidents recorded'}
                  </div>
                </div>
              </div>

              {/* Dedicated Multi-SKU Damage Entry Form */}
              <div className="bg-white rounded-2xl border border-rose-200 shadow-2xs overflow-hidden">
                <div className="px-5 py-3.5 bg-gradient-to-r from-rose-950 via-rose-900 to-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center shrink-0">
                      <ShieldAlert className="w-4 h-4 text-rose-300" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black tracking-tight">
                        Record Damage Entry — {activeGodownObj?.name}
                      </h3>
                      <p className="text-[11px] text-rose-200/90">
                        Deducts closing stock cleanly into a separate damage column without altering sales/van outward totals.
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-[10px] font-black uppercase tracking-wider">
                    Immutable Audit · Zero Negative Stock
                  </span>
                </div>

                <form data-testid="sg-damage-form" onSubmit={handleSubmitDamage} className="p-5 space-y-4 text-xs">
                  {damageItemChoices.length === 0 && (
                    <div
                      data-testid="sg-damage-empty-stock-notice"
                      className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>
                          <strong>{activeGodownObj?.name}</strong> currently has <strong>0 stock</strong> on hand. Receive Finished Goods from Main Godown first before logging stock damage.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openMovementModal('INWARD')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black cursor-pointer shrink-0"
                      >
                        Receive from Main Godown
                      </button>
                    </div>
                  )}

                  {/* Metadata Row 1: Date, Ref, Location */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Incident Date *</label>
                      <input
                        type="date"
                        required
                        max={todayIst()}
                        data-testid="sg-damage-date-input"
                        value={damageForm.entry_date}
                        onChange={(e) => updateDamageField({ entry_date: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Damage Ref / Incident No.</label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          data-testid="sg-damage-ref-input"
                          value={damageForm.reference_no}
                          onChange={(e) => updateDamageField({ reference_no: e.target.value })}
                          placeholder="e.g. DMG-CLT-4021"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => updateDamageField({ reference_no: makeDamageRef(activeGodownObj?.code || 'SG') })}
                          className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-600 font-bold cursor-pointer shrink-0"
                          title="Generate fresh reference number"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Damage Location / Bay</label>
                      <select
                        data-testid="sg-damage-location-select"
                        value={damageForm.damage_location}
                        onChange={(e) => updateDamageField({ damage_location: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold bg-white"
                      >
                        {SUB_GODOWN_DAMAGE_LOCATIONS.map((loc) => (
                          <option key={loc} value={loc}>
                            {loc}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Metadata Row 2: Cause & Disposition */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-black uppercase text-rose-700 mb-1">Root Cause of Damage *</label>
                      <select
                        required
                        data-testid="sg-damage-cause-select"
                        value={damageForm.damage_cause}
                        onChange={(e) => updateDamageField({ damage_cause: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-rose-300 bg-rose-50/30 font-bold text-slate-900"
                      >
                        {SUB_GODOWN_DAMAGE_CAUSES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Disposition / Handling Action *</label>
                      <select
                        required
                        data-testid="sg-damage-disposition-select"
                        value={damageForm.damage_disposition}
                        onChange={(e) => updateDamageField({ damage_disposition: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold bg-white"
                      >
                        {SUB_GODOWN_DAMAGE_DISPOSITIONS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Metadata Row 3: Severity Pills & Optional Vehicle/Van */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                    <div>
                      <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Incident Severity</label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {['Low', 'Medium', 'High', 'Critical'].map((sev) => {
                          const active = damageForm.damage_severity === sev;
                          return (
                            <button
                              key={sev}
                              type="button"
                              data-sg-damage-severity={sev}
                              onClick={() => updateDamageField({ damage_severity: sev })}
                              className={`py-2 px-2 rounded-xl text-[11px] font-black border transition cursor-pointer ${
                                active
                                  ? sev === 'Critical'
                                    ? 'bg-rose-700 text-white border-rose-700'
                                    : sev === 'High'
                                      ? 'bg-orange-600 text-white border-orange-600'
                                      : sev === 'Medium'
                                        ? 'bg-amber-500 text-white border-amber-500'
                                        : 'bg-slate-700 text-white border-slate-700'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {sev}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Vehicle / Van Ref (Optional — if transit damage)</label>
                      <input
                        type="text"
                        list="sg-damage-vans-list"
                        data-testid="sg-damage-vehicle-input"
                        value={damageForm.vehicle_no}
                        onChange={(e) => updateDamageField({ vehicle_no: e.target.value.toUpperCase() })}
                        placeholder="e.g. KL-11-BR-4410 (leave blank for godown rack)"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold bg-white"
                      />
                      <datalist id="sg-damage-vans-list">
                        {(workspaceData?.vans || []).map((v) => (
                          <option key={v.id} value={v.vehicle_no}>
                            {v.van_code} · {v.van_name}
                          </option>
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {/* Damaged Items Line Editor (Multi-SKU with Box <-> Pcs sync) */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <label className="block text-[10px] font-black uppercase text-slate-600">
                        Damaged Finished Goods Items (in stock in {activeGodownObj?.name}) *
                      </label>
                      <button
                        type="button"
                        data-testid="sg-damage-add-line-btn"
                        onClick={addDamageLine}
                        disabled={damageItemChoices.length === 0}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3 h-3" /> Add damaged item
                      </button>
                    </div>

                    {damageForm.lines.map((ln, idx) => {
                      const held = ln.fg_catalog_id ? stockByMasterId.get(ln.fg_catalog_id) : null;
                      const m = fgMaster.find((f) => f.id === ln.fg_catalog_id);
                      const ppb = m ? resolvePcsPerBox(m) : null;
                      const hasBox = Boolean(ppb && ppb > 0);
                      const numQty = Number(ln.qty || 0);
                      const lineBxStats = hasBox && numQty > 0 ? pcsToBoxStats(numQty, ppb) : null;
                      const availQty = Number(held?.current_qty || 0);
                      const isOverdraw = Boolean(ln.fg_catalog_id && numQty > availQty + 0.0001);
                      const unitPrice = Number(held?.unit_price || m?.unit_price || 0);
                      const lineLoss = numQty > 0 ? numQty * unitPrice : 0;

                      return (
                        <div
                          key={ln.key}
                          data-testid="sg-damage-line"
                          className={`flex items-start gap-2 p-2.5 rounded-xl border ${
                            isOverdraw ? 'bg-rose-50/70 border-rose-300' : 'bg-slate-50/60 border-slate-200/80'
                          }`}
                        >
                          <span className="w-5 pt-2 text-[10px] font-mono text-slate-400 text-right shrink-0">{idx + 1}</span>
                          <div className="flex-1 min-w-0">
                            <select
                              required
                              data-testid="sg-damage-line-item-select"
                              value={ln.fg_catalog_id}
                              onChange={(e) => {
                                const nextId = e.target.value;
                                const nextMaster = fgMaster.find((f) => f.id === nextId);
                                const nextPpb = nextMaster ? resolvePcsPerBox(nextMaster) : null;
                                const curBx = parseFloat(ln.boxes || 0);
                                const curQty = parseFloat(ln.qty || 0);
                                updateDamageLine(ln.key, {
                                  fg_catalog_id: nextId,
                                  boxes: nextPpb
                                    ? curBx > 0
                                      ? ln.boxes
                                      : curQty > 0
                                        ? String(+(curQty / nextPpb).toFixed(2))
                                        : ''
                                    : '',
                                  qty: nextPpb && curBx > 0 ? String(boxesToPcs(curBx, nextPpb)) : ln.qty
                                });
                              }}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold bg-white"
                            >
                              <option value="">-- Select damaged SKU --</option>
                              {damageBrands.map((brand) => (
                                <optgroup key={brand} label={brand}>
                                  {damageItemChoices
                                    .filter((f) => (f.brand || 'Other') === brand)
                                    .map((f) => {
                                      const fPpb = resolvePcsPerBox(f);
                                      const h = stockByMasterId.get(f.id);
                                      return (
                                        <option key={f.id} value={f.id}>
                                          {f.name}
                                          {fPpb ? ` [${fPpb}/Bx]` : ' [Bulk]'}
                                          {h ? ` (in stock: ${fmtQty(h.current_qty)} ${f.uom || ''})` : ''}
                                        </option>
                                      );
                                    })}
                                </optgroup>
                              ))}
                            </select>
                            {m && (
                              <div className="text-[10px] text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span>
                                  {m.brand} · {formatPcsPerBoxBadge(ppb)} · Stock: <strong>{fmtQty(availQty)}</strong>
                                  {numQty > 0 && !isOverdraw ? ` → ${fmtQty(Math.max(0, availQty - numQty))} Pcs` : ' Pcs'}
                                </span>
                                {lineBxStats?.breakdownLabel && (
                                  <span className="font-bold text-indigo-700">({lineBxStats.breakdownLabel})</span>
                                )}
                                {lineLoss > 0 && (
                                  <span className="font-mono font-black text-rose-700">
                                    Est. Loss: {fmtCurrency(lineLoss)}
                                  </span>
                                )}
                                {isOverdraw && (
                                  <span className="font-black text-rose-700">
                                    Exceeds available stock ({fmtQty(availQty)} Pcs max)
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="w-24 shrink-0">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              disabled={!hasBox}
                              data-testid="sg-damage-line-boxes-input"
                              value={hasBox ? (ln.boxes ?? '') : ''}
                              onChange={(e) => {
                                if (!hasBox) return;
                                const rawBx = e.target.value;
                                const parsedBx = parseFloat(rawBx);
                                updateDamageLine(ln.key, {
                                  boxes: rawBx,
                                  qty: !Number.isNaN(parsedBx) && parsedBx > 0 ? String(boxesToPcs(parsedBx, ppb)) : ''
                                });
                              }}
                              placeholder={hasBox ? 'Boxes' : 'N/A'}
                              title={hasBox ? `Enter damaged Boxes (1 Box = ${ppb} Pcs)` : 'Box conversion N/A for Bulk SKU'}
                              className="w-full px-2.5 py-2 rounded-xl border border-blue-300 bg-blue-50/40 font-mono font-black text-[#0F3460] disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400"
                            />
                            <div className="text-[9px] text-slate-400 text-center mt-0.5">{hasBox ? 'Box' : 'Bulk N/A'}</div>
                          </div>
                          <div className="w-28 shrink-0">
                            <input
                              type="number"
                              required
                              min="0.001"
                              step="any"
                              data-testid="sg-damage-line-qty-input"
                              value={ln.qty}
                              onChange={(e) => {
                                const rawQty = e.target.value;
                                const parsedQty = parseFloat(rawQty);
                                updateDamageLine(ln.key, {
                                  qty: rawQty,
                                  boxes: hasBox && !Number.isNaN(parsedQty) && parsedQty > 0 ? String(+(parsedQty / ppb).toFixed(2)) : ''
                                });
                              }}
                              placeholder={`Pcs${m?.uom ? ` (${m.uom})` : ''}`}
                              className={`w-full px-2.5 py-2 rounded-xl border font-mono font-black bg-white ${
                                isOverdraw ? 'border-rose-500 text-rose-700' : 'border-slate-300 text-slate-900'
                              }`}
                            />
                            <div className="text-[9px] text-slate-400 text-center mt-0.5">Pcs</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeDamageLine(ln.key)}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Remove this line"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Remarks */}
                  <div>
                    <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                      Inspector Remarks &amp; Physical Condition Notes
                    </label>
                    <input
                      type="text"
                      data-testid="sg-damage-remarks-input"
                      value={damageForm.remarks}
                      onChange={(e) => updateDamageField({ remarks: e.target.value })}
                      placeholder="e.g. Bottom 2 cartons crushed during unloading; cap seals cracked on 4 bottles..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>

                  {/* Live Draft Summary & Overdraw Warning */}
                  {damageDraftSummary.validLines > 0 && (
                    <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-4 text-[11px]">
                        <span>
                          Lines: <strong className="font-mono text-slate-900">{damageDraftSummary.validLines}</strong>
                        </span>
                        <span>
                          Total Damaged: <strong className="font-mono text-rose-700">-{fmtQty(damageDraftSummary.totalPcs)} Pcs</strong>
                        </span>
                        {damageDraftSummary.totalBoxes > 0 && (
                          <span>
                            Boxes: <strong className="font-mono text-[#0F3460]">-{fmtQty(damageDraftSummary.totalBoxes)} Bx</strong>
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono font-black text-rose-800">
                        Est. Write-Off Loss: {fmtCurrency(damageDraftSummary.totalLoss)}
                      </div>
                    </div>
                  )}

                  {damageDraftSummary.overdrawIssues.length > 0 && (
                    <div className="p-3 rounded-xl bg-rose-100 border border-rose-300 text-rose-900 text-[11px] font-bold flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                      <span>
                        Stock overdraw blocked: {damageDraftSummary.overdrawIssues.join('; ')}. Adjust quantities within available stock.
                      </span>
                    </div>
                  )}

                  {/* Audit Attribution & Submit Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>
                        Recorded by <strong className="text-slate-700">{entryPersonName}</strong>
                        {entryPersonRole ? ` (${entryPersonRole})` : ''}. Deducts from <strong>{activeGodownObj?.name}</strong> only (Main FG untouched).
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDamageForm(emptyDamageForm(activeGodownObj?.code || 'SG'))}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                      >
                        Reset
                      </button>
                      <button
                        type="submit"
                        data-testid="sg-damage-submit-btn"
                        disabled={submitting || damageItemChoices.length === 0 || damageDraftSummary.overdrawIssues.length > 0}
                        className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>{submitting ? 'Posting…' : 'Post Damage Entry'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              </div>

              {/* Sub-Godown Damage Register Table */}
              <div data-testid="sg-damage-register" className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={damageSearch}
                        onChange={(e) => setDamageSearch(e.target.value)}
                        placeholder="Search damage ref, SKU, cause, vehicle, logged by..."
                        className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
                      />
                    </div>
                    <select
                      value={damageCauseFilter}
                      onChange={(e) => setDamageCauseFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 max-w-[220px]"
                    >
                      <option value="ALL">All Damage Causes</option>
                      {SUB_GODOWN_DAMAGE_CAUSES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <select
                      value={damageSeverityFilter}
                      onChange={(e) => setDamageSeverityFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
                    >
                      <option value="ALL">All Severities</option>
                      <option value="Critical">Critical</option>
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>
                  {canExportCsv(currentUser) && (
                    <button
                      type="button"
                      data-testid="sg-damage-export-csv-btn"
                      onClick={handleExportDamagesCsv}
                      disabled={filteredDamages.length === 0}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export Damage CSV</span>
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                      <tr>
                        <th className="py-2.5 px-3">Entry / Ref / Date</th>
                        <th className="py-2.5 px-3">Finished Goods SKU</th>
                        <th className="py-2.5 px-3 text-right">Damaged Qty (Pcs &amp; Box)</th>
                        <th className="py-2.5 px-3 text-right">Est. Loss</th>
                        <th className="py-2.5 px-3">Cause, Disposition &amp; Location</th>
                        <th className="py-2.5 px-3">Logged By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredDamages.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="py-12 text-center text-slate-400">
                            No damage entries recorded yet for {activeGodownObj?.name}. Use the form above whenever broken, leaked, or expired goods need to be written off.
                          </td>
                        </tr>
                      ) : (
                        filteredDamages.map((row) => {
                          const rowPpb = resolvePcsPerBox(row);
                          const rowBx = pcsToBoxStats(row.qty, rowPpb);
                          const sev = row.damage_severity || 'Medium';
                          return (
                            <tr key={row.id} className="hover:bg-rose-50/30">
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <div className="font-mono font-bold text-slate-900">{row.entry_no}</div>
                                {row.voucher_no && <div className="text-[10px] font-mono text-indigo-600">{row.voucher_no}</div>}
                                {row.reference_no && <div className="text-[10px] font-mono font-bold text-rose-700">{row.reference_no}</div>}
                                <div className="text-[10px] font-mono text-slate-400">{row.entry_date}</div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-black text-slate-900">{row.product_name}</div>
                                <div className="text-[10px] text-slate-400">{row.brand}</div>
                                {row.remarks && <div className="text-[10px] text-slate-600 mt-0.5 italic">&ldquo;{row.remarks}&rdquo;</div>}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                                <div className="font-black text-rose-700">
                                  -{fmtQty(row.qty)} {row.uom}
                                </div>
                                <div className="text-[10px] font-semibold text-slate-500">
                                  {rowBx.applicable
                                    ? `-${rowBx.decimalLabel} Bx${rowBx.breakdownLabel ? ` (${rowBx.breakdownLabel})` : ''}`
                                    : 'N/A (Bulk)'}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  Bal: {fmtQty(row.balance_before)} → <strong className="text-slate-700">{fmtQty(row.balance_after)}</strong>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                                <div className="font-black text-rose-800">{fmtCurrency(row.loss_value)}</div>
                                <div className="text-[10px] text-slate-400">
                                  @ {fmtCurrency(row.unit_price_snapshot)}/unit
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-[11px] space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                                      SEVERITY_BADGE[sev] || SEVERITY_BADGE.Medium
                                    }`}
                                  >
                                    {sev}
                                  </span>
                                  <span className="font-bold text-slate-900">{row.damage_cause || 'Unspecified'}</span>
                                </div>
                                {row.damage_disposition && (
                                  <div className="text-[10px] text-slate-600">Action: {row.damage_disposition}</div>
                                )}
                                <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                                  {row.damage_location && (
                                    <span className="inline-flex items-center gap-0.5">
                                      <MapPin className="w-3 h-3 text-slate-400" /> {row.damage_location}
                                    </span>
                                  )}
                                  {row.vehicle_no && (
                                    <span className="inline-flex items-center gap-0.5 font-mono font-bold text-orange-800">
                                      <Truck className="w-3 h-3" /> {row.vehicle_no}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap">
                                <div className="font-bold text-slate-800">{row.actor_name}</div>
                                <div className="text-[10px] text-slate-500">
                                  {row.actor_username ? `@${row.actor_username} · ` : ''}
                                  {row.actor_role}
                                </div>
                                <div className="text-[10px] font-mono text-slate-400">{fmtIstDateTime(row.created_at)}</div>
                                {isSuperAdmin && row.acting_as_name && (
                                  <div className="text-[10px] font-bold text-amber-700">Hyper Jump view: {row.acting_as_name}</div>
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
          )}

          {/* TAB 3: IMMUTABLE MANUAL STOCK LEDGER */}
          {workspaceTab === 'ledger' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Search entry, voucher, item, van, driver, who entered..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
                  />
                </div>
                <select
                  value={ledgerTypeFilter}
                  onChange={(e) => setLedgerTypeFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
                >
                  <option value="ALL">All Entries</option>
                  <option value="INWARD">Received from Main Godown</option>
                  <option value="VAN_DISPATCH">Dispatched to Van</option>
                  <option value="VAN_RETURN">Returned from Van</option>
                  <option value="DAMAGE">Damage / Breakage</option>
                  <option value="ADJUSTMENT_IN">Stock Correction (+)</option>
                  <option value="ADJUSTMENT_OUT">Stock Correction (-)</option>
                  <option value="OUTWARD">Outward (older entries)</option>
                  <option value="ISSUE">Issue (older entries)</option>
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                    <tr>
                      <th className="py-2.5 px-3">Entry / Voucher / Date</th>
                      <th className="py-2.5 px-3">Movement</th>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3 text-right">Quantity</th>
                      <th className="py-2.5 px-3 text-right">Balance</th>
                      <th className="py-2.5 px-3">From / To (Ref, Van, Driver, Crew, Destination)</th>
                      <th className="py-2.5 px-3">Entered By (Account, Role, Time)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLedger.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="py-12 text-center text-slate-400">
                          No manual stock ledger entries recorded yet for {activeGodownObj?.name}.
                        </td>
                      </tr>
                    ) : (
                      filteredLedger.map((row) => {
                        const isOut = OUTFLOW_TYPES.has(row.movement_type);
                        return (
                          <tr key={row.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="font-mono font-bold text-slate-900">{row.entry_no}</div>
                              {row.voucher_no && <div className="text-[10px] font-mono text-indigo-600">{row.voucher_no}</div>}
                              <div className="text-[10px] font-mono text-slate-400">{row.entry_date}</div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                                  MOVEMENT_BADGE[row.movement_type] || 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {MOVEMENT_LABEL[row.movement_type] || row.movement_type}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-900">{row.product_name}</div>
                              <div className="text-[10px] text-slate-400">{row.brand}</div>
                              {row.remarks && <div className="text-[10px] text-slate-500">{row.remarks}</div>}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-mono font-black whitespace-nowrap ${
                                isOut ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {(() => {
                                const rowPpb = resolvePcsPerBox(row);
                                const rowBx = pcsToBoxStats(row.qty, rowPpb);
                                return (
                                  <>
                                    <div>
                                      {isOut ? '-' : '+'}
                                      {fmtQty(row.qty)} {row.uom}
                                    </div>
                                    <div className="text-[10px] font-semibold text-slate-500">
                                      {rowBx.applicable
                                        ? `${isOut ? '-' : '+'}${rowBx.decimalLabel} Bx${rowBx.breakdownLabel ? ` (${rowBx.breakdownLabel})` : ''}`
                                        : 'N/A (Bulk)'}
                                    </div>
                                  </>
                                );
                              })()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-600 whitespace-nowrap">
                              {(() => {
                                const rowPpb = resolvePcsPerBox(row);
                                const afterBx = pcsToBoxStats(row.balance_after, rowPpb);
                                return (
                                  <>
                                    <div>
                                      {fmtQty(row.balance_before)} → <strong className="text-slate-900">{fmtQty(row.balance_after)}</strong>
                                    </div>
                                    {afterBx.applicable && (
                                      <div className="text-[10px] text-[#0F3460] font-semibold">
                                        {afterBx.decimalLabel} Bx
                                      </div>
                                    )}
                                  </>
                                );
                              })()}
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-600">
                              {row.reference_no && <div className="font-mono font-bold text-slate-800">{row.reference_no}</div>}
                              {row.party_or_source && <div>{row.party_or_source}</div>}
                              {VAN_TYPES.has(row.movement_type) && row.vehicle_no && (
                                <div className="mt-0.5 space-y-0.5">
                                  <div className="inline-flex items-center gap-1 font-mono font-bold text-orange-900">
                                    <Truck className="w-3 h-3" /> {row.vehicle_no}
                                  </div>
                                  <div>
                                    Driver: <strong>{row.driver_name}</strong>
                                  </div>
                                  {row.crew_names && <div>Crew: {row.crew_names}</div>}
                                  {row.destination && (
                                    <div className="inline-flex items-center gap-1">
                                      <MapPin className="w-3 h-3 text-slate-400" /> {row.destination}
                                    </div>
                                  )}
                                </div>
                              )}
                              {row.movement_type === 'DAMAGE' && (
                                <div className="mt-1 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span
                                      className={`px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                                        SEVERITY_BADGE[row.damage_severity || 'Medium'] || SEVERITY_BADGE.Medium
                                      }`}
                                    >
                                      {row.damage_severity || 'Medium'}
                                    </span>
                                    <span className="font-bold text-rose-900">{row.damage_cause}</span>
                                  </div>
                                  {row.damage_disposition && (
                                    <div className="text-[10px] text-slate-600">{row.damage_disposition}</div>
                                  )}
                                  <div className="flex flex-wrap items-center gap-2 text-[10px]">
                                    {row.damage_location && (
                                      <span className="text-slate-500">{row.damage_location}</span>
                                    )}
                                    {Number(row.loss_value || 0) > 0 && (
                                      <span className="font-mono font-black text-rose-700">
                                        Loss: {fmtCurrency(row.loss_value)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap" data-testid="sg-ledger-entered-by">
                              <div className="font-bold text-slate-800">{row.actor_name}</div>
                              <div className="text-[10px] text-slate-500">
                                {row.actor_username ? `@${row.actor_username} · ` : ''}
                                {row.actor_role}
                              </div>
                              <div className="text-[10px] font-mono text-slate-400">{fmtIstDateTime(row.created_at)}</div>
                              {isSuperAdmin && row.acting_as_name && (
                                <div className="text-[10px] font-bold text-amber-700">Hyper Jump view: {row.acting_as_name}</div>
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
          )}

          {/* TAB 4: STOCK CORRECTION APPROVALS (Admin/Super Admin) / REQUEST TRACKER (Staff) */}
          {workspaceTab === 'approvals' && (
            <div data-testid="sg-workspace-approvals-panel" className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-amber-600" />
                    <span>
                      {isAdminOrSuperAdmin
                        ? `Stock Correction Approvals — ${activeGodownObj?.name}`
                        : `My Stock Correction Requests — ${activeGodownObj?.name}`}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {isAdminOrSuperAdmin
                      ? 'Review pending Stock Correction (+/-) requests submitted by Sub-Godown staff. Approving updates live stock and posts an immutable ledger entry atomically.'
                      : 'Pending and rejected Stock Corrections never alter live stock. Once an Admin or Super Admin approves, the ledger updates automatically.'}
                  </p>
                </div>
                {isLockedStaff && (
                  <button
                    type="button"
                    onClick={() => openMovementModal('ADJUSTMENT_IN')}
                    className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>+ New Correction Request</span>
                  </button>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map((st) => {
                    const count =
                      st === 'ALL'
                        ? (workspaceData?.correctionRequests || []).length
                        : (workspaceData?.correctionRequests || []).filter((r) => r.status === st).length;
                    const activeCls =
                      st === 'PENDING'
                        ? 'bg-amber-600 text-white'
                        : st === 'APPROVED'
                          ? 'bg-emerald-600 text-white'
                          : st === 'REJECTED'
                            ? 'bg-rose-600 text-white'
                            : 'bg-[#0F3460] text-white';
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setApprovalStatusFilter(st)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition ${
                          approvalStatusFilter === st ? activeCls : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()} ({count})
                      </button>
                    );
                  })}
                </div>
                <div className="relative min-w-[220px] flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2" />
                  <input
                    type="text"
                    value={approvalSearch}
                    onChange={(e) => setApprovalSearch(e.target.value)}
                    placeholder="Search request no, SKU, reason..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
                  />
                </div>
              </div>

              {filteredWorkspaceApprovals.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
                  <ClipboardCheck className="w-8 h-8 text-slate-300 mx-auto" />
                  <div className="text-sm font-black text-slate-700">
                    No Stock Correction requests in this view for {activeGodownObj?.name}
                  </div>
                  <p className="text-xs text-slate-500">
                    {isLockedStaff
                      ? 'Click "Request Stock Correction" above whenever a physical stock adjustment requires Admin / Super Admin approval.'
                      : 'All pending Stock Corrections submitted by this sub-godown’s staff will appear here for approval.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredWorkspaceApprovals.map((req) => renderCorrectionRequestCard(req, { showGodown: false }))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          MODAL 1: CREATE / EDIT SUB-GODOWN (+ OPTIONAL INITIAL ACCOUNTS)
         ===================================================================== */}
      {godownModal && (
        <div
          data-testid="sub-godown-form-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setGodownModal(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Warehouse className="w-5 h-5 text-indigo-300" />
                <h3 className="text-sm font-black">
                  {godownModal.mode === 'create' ? 'Add New Sub-Godown (Dynamic)' : `Edit ${godownModal.godown?.name}`}
                </h3>
              </div>
              <button type="button" onClick={() => setGodownModal(null)} className="p-1 text-slate-300 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitGodown} className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Godown Name *</label>
                  <input
                    type="text"
                    required
                    data-testid="sg-name-input"
                    value={godownForm.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setGodownForm((p) => ({
                        ...p,
                        name: val,
                        code: godownModal.mode === 'create' && !p.code ? suggestCodeFromName(val) : p.code
                      }));
                    }}
                    placeholder="e.g. Kannur Godown"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Unique Code *</label>
                  <input
                    type="text"
                    required
                    data-testid="sg-code-input"
                    value={godownForm.code}
                    onChange={(e) => setGodownForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                    placeholder="e.g. SG-KNR"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-black uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Location</label>
                  <input
                    type="text"
                    data-testid="sg-location-input"
                    value={godownForm.location}
                    onChange={(e) => setGodownForm((p) => ({ ...p, location: e.target.value }))}
                    placeholder="e.g. Kannur, Kerala"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Status</label>
                  <select
                    value={godownForm.status}
                    onChange={(e) => setGodownForm((p) => ({ ...p, status: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Operational Notes</label>
                  <input
                    type="text"
                    value={godownForm.notes}
                    onChange={(e) => setGodownForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Independent FG register & manual ledger (zero auto-sync with Main FG)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              {/* Inline Manager & In-Charge Account Creation on New Godown */}
              {godownModal.mode === 'create' && (
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="text-[11px] font-black uppercase tracking-wider text-indigo-800">
                    Optional: Provision Role-Scoped Accounts Immediately
                  </div>

                  {/* Manager Provisioning */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-slate-900">Sub-Godown Manager</span>
                      <select
                        value={godownForm.managerMode}
                        onChange={(e) => setGodownForm((p) => ({ ...p, managerMode: e.target.value }))}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-bold text-[11px]"
                      >
                        <option value="none">Assign Later</option>
                        <option value="create">Create New Manager Account</option>
                        <option value="assign">Assign Existing User</option>
                      </select>
                    </div>
                    {godownForm.managerMode === 'create' && (
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          placeholder="Full Name *"
                          value={godownForm.managerFullName}
                          onChange={(e) => setGodownForm((p) => ({ ...p, managerFullName: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Phone Number *"
                          value={godownForm.managerPhone}
                          onChange={(e) => setGodownForm((p) => ({ ...p, managerPhone: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Username (optional)"
                          value={godownForm.managerUsername}
                          onChange={(e) => setGodownForm((p) => ({ ...p, managerUsername: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                        <input
                          type="password"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          required
                          minLength={6}
                          placeholder="Initial Password (min 6) *"
                          value={godownForm.managerPassword}
                          onChange={(e) => setGodownForm((p) => ({ ...p, managerPassword: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                    )}
                    {godownForm.managerMode === 'assign' && (
                      <select
                        required
                        value={godownForm.managerExistingUserId}
                        onChange={(e) => setGodownForm((p) => ({ ...p, managerExistingUserId: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="">-- Select existing user --</option>
                        {assignableUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.full_name} (@{u.username})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* In-Charge Provisioning */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-slate-900">Sub-Godown In-Charge</span>
                      <select
                        value={godownForm.inChargeMode}
                        onChange={(e) => setGodownForm((p) => ({ ...p, inChargeMode: e.target.value }))}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-bold text-[11px]"
                      >
                        <option value="none">Assign Later</option>
                        <option value="create">Create New In-Charge Account</option>
                        <option value="assign">Assign Existing User</option>
                      </select>
                    </div>
                    {godownForm.inChargeMode === 'create' && (
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          placeholder="Full Name *"
                          value={godownForm.inChargeFullName}
                          onChange={(e) => setGodownForm((p) => ({ ...p, inChargeFullName: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Phone Number *"
                          value={godownForm.inChargePhone}
                          onChange={(e) => setGodownForm((p) => ({ ...p, inChargePhone: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Username (optional)"
                          value={godownForm.inChargeUsername}
                          onChange={(e) => setGodownForm((p) => ({ ...p, inChargeUsername: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                        <input
                          type="password"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          required
                          minLength={6}
                          placeholder="Initial Password (min 6) *"
                          value={godownForm.inChargePassword}
                          onChange={(e) => setGodownForm((p) => ({ ...p, inChargePassword: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                    )}
                    {godownForm.inChargeMode === 'assign' && (
                      <select
                        required
                        value={godownForm.inChargeExistingUserId}
                        onChange={(e) => setGodownForm((p) => ({ ...p, inChargeExistingUserId: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="">-- Select existing user --</option>
                        {assignableUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.full_name} (@{u.username})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setGodownModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="sg-submit-godown-btn"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white font-black cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving…' : godownModal.mode === 'create' ? 'Create Sub-Godown' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: MANAGE STAFF MODAL (FROM OVERVIEW CARD)
         ===================================================================== */}
      {staffModalGodown && isSuperAdmin && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setStaffModalGodown(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-300" />
                <h3 className="text-sm font-black">Manage Staff — {staffModalGodown.name}</h3>
              </div>
              <button type="button" onClick={() => setStaffModalGodown(null)} className="p-1 text-slate-300 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="space-y-1.5">
                <div className="text-[10px] font-black uppercase text-slate-500">Currently Assigned</div>
                {[...(staffModalGodown.managers || []), ...(staffModalGodown.inCharges || [])].length === 0 ? (
                  <div className="text-slate-400 italic">No staff assigned yet.</div>
                ) : (
                  [...(staffModalGodown.managers || []), ...(staffModalGodown.inCharges || [])].map((u) => (
                    <div key={u.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <span className="font-black text-slate-900">{u.full_name}</span>{' '}
                        <span className="text-[10px] font-bold text-indigo-700">({u.role_title})</span>
                        <div className="font-mono text-[10px] text-slate-500">@{u.username} · {u.phone}</div>
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleUnassignStaff(staffModalGodown, u.id, u.full_name)}
                        className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={(e) => handleAssignOrCreateStaff(e, staffModalGodown)} className="pt-3 border-t border-slate-200 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setStaffForm((p) => ({ ...p, action: 'create' }))}
                    className={`py-1.5 rounded-xl font-black border cursor-pointer ${
                      staffForm.action === 'create' ? 'bg-[#0F3460] text-white border-[#0F3460]' : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    Create New Account
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffForm((p) => ({ ...p, action: 'assign' }))}
                    className={`py-1.5 rounded-xl font-black border cursor-pointer ${
                      staffForm.action === 'assign' ? 'bg-[#0F3460] text-white border-[#0F3460]' : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    Assign Existing User
                  </button>
                </div>

                <select
                  value={staffForm.roleType}
                  onChange={(e) => setStaffForm((p) => ({ ...p, roleType: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold bg-white"
                >
                  <option value="manager">Sub-Godown Manager</option>
                  <option value="incharge">Sub-Godown In-Charge</option>
                </select>

                {staffForm.action === 'assign' ? (
                  <select
                    required
                    value={staffForm.userId}
                    onChange={(e) => setStaffForm((p) => ({ ...p, userId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="">-- Choose user --</option>
                    {assignableUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} (@{u.username}) — {u.role_title}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Full Name *"
                      value={staffForm.full_name}
                      onChange={(e) => setStaffForm((p) => ({ ...p, full_name: e.target.value }))}
                      className="px-2.5 py-2 rounded-xl border border-slate-300"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Phone Number *"
                      value={staffForm.phone}
                      onChange={(e) => setStaffForm((p) => ({ ...p, phone: e.target.value }))}
                      className="px-2.5 py-2 rounded-xl border border-slate-300"
                    />
                    <input
                      type="text"
                      placeholder="Username (optional)"
                      value={staffForm.username}
                      onChange={(e) => setStaffForm((p) => ({ ...p, username: e.target.value }))}
                      className="px-2.5 py-2 rounded-xl border border-slate-300 font-mono"
                    />
                    <input
                      type="password"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      minLength={6}
                      placeholder="Password (min 6) *"
                      value={staffForm.password}
                      onChange={(e) => setStaffForm((p) => ({ ...p, password: e.target.value }))}
                      className="px-2.5 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving…' : 'Save Account Assignment'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 4: EDIT SKU METADATA (REORDER / UNIT PRICE)
         ===================================================================== */}
      {editItemModal && isSuperAdmin && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setEditItemModal(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-black truncate">Edit Parameters — {editItemModal.product_name}</h3>
              <button type="button" onClick={() => setEditItemModal(null)} className="p-1 text-slate-300 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveItemMeta} className="p-5 space-y-3 text-xs">
              <p className="text-[11px] text-slate-500">
                Applies to {activeGodownObj?.name} only. Name, brand and unit come from the Super Admin FG master. Quantities change only through ledger entries.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Reorder Level</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editItemModal.reorder_level ?? 0}
                    onChange={(e) => setEditItemModal((p) => ({ ...p, reorder_level: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Unit Price (INR)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editItemModal.unit_price ?? 0}
                    onChange={(e) => setEditItemModal((p) => ({ ...p, unit_price: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditItemModal(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl bg-[#0F3460] text-white font-black cursor-pointer">
                  {submitting ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 5: LEDGER VOUCHER — RECEIVE FROM MAIN GODOWN / DISPATCH TO VAN / CORRECTION
         ===================================================================== */}
      {movementModal && (
        <div
          data-testid="sg-movement-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setMovementModal(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                {VAN_TYPES.has(moveForm.movement_type) ? (
                  <Truck className="w-5 h-5 text-orange-400" />
                ) : voucherIsOutflow ? (
                  <ArrowUpRight className="w-5 h-5 text-rose-400" />
                ) : (
                  <ArrowDownLeft className="w-5 h-5 text-emerald-400" />
                )}
                <h3 className="text-sm font-black">
                  {isLockedStaff && moveForm.movement_type.startsWith('ADJUSTMENT')
                    ? `Request ${MOVEMENT_LABEL[moveForm.movement_type] || 'Stock Correction'} — ${activeGodownObj?.name}`
                    : `${MOVEMENT_LABEL[moveForm.movement_type] || 'Ledger Entry'} — ${activeGodownObj?.name}`}
                </h3>
              </div>
              <button type="button" onClick={() => setMovementModal(null)} className="p-1 text-slate-300 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitMovement} className="p-5 space-y-3.5 text-xs overflow-y-auto">
              {isLockedStaff && moveForm.movement_type.startsWith('ADJUSTMENT') && (
                <div
                  data-testid="sg-correction-approval-banner"
                  className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] flex items-start gap-2"
                >
                  <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Admin / Super Admin Approval Required:</strong> Stock Corrections (+ / -) submitted by Sub-Godown Managers and In-Charges are queued as <strong>PENDING</strong> and will <strong>NOT</strong> change live stock or ledger until approved.
                  </span>
                </div>
              )}
              {moveForm.movement_type.startsWith('ADJUSTMENT') && (
                <div className="flex flex-wrap gap-1.5">
                  {[
                    ['ADJUSTMENT_IN', 'Correction (+)'],
                    ['ADJUSTMENT_OUT', 'Correction (-)']
                  ].map(([t, label]) => (
                    <button
                      key={t}
                      type="button"
                      data-sg-move-type={t}
                      onClick={() => switchVoucherType(t)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer ${
                        moveForm.movement_type === t
                          ? 'bg-[#0F3460] text-white border-[#0F3460]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {VAN_TYPES.has(moveForm.movement_type) && (
                <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black uppercase text-orange-900 mb-1">Vehicle Number *</label>
                    <input
                      type="text"
                      required
                      data-testid="sg-vehicle-input"
                      value={moveForm.vehicle_no}
                      onChange={(e) => updateVoucher({ vehicle_no: e.target.value.toUpperCase() })}
                      placeholder="e.g. KL-11-BR-4410"
                      className="w-full px-3 py-2 rounded-xl border border-orange-300 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-orange-900 mb-1">Driver *</label>
                    <input
                      type="text"
                      required
                      data-testid="sg-driver-input"
                      value={moveForm.driver_name}
                      onChange={(e) => updateVoucher({ driver_name: e.target.value })}
                      placeholder="Driver's name"
                      className="w-full px-3 py-2 rounded-xl border border-orange-300 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-orange-900 mb-1">People going with the van</label>
                    <input
                      type="text"
                      data-testid="sg-crew-input"
                      value={moveForm.crew_names}
                      onChange={(e) => updateVoucher({ crew_names: e.target.value })}
                      placeholder="e.g. Ajmal, Rafeeq"
                      className="w-full px-3 py-2 rounded-xl border border-orange-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-orange-900 mb-1">
                      {moveForm.movement_type === 'VAN_RETURN' ? 'Coming Back From (route)' : 'Going To (Destination) *'}
                    </label>
                    <input
                      type="text"
                      required={moveForm.movement_type === 'VAN_DISPATCH'}
                      data-testid="sg-destination-input"
                      value={moveForm.destination}
                      onChange={(e) => updateVoucher({ destination: e.target.value })}
                      placeholder="Route / town / customer"
                      className="w-full px-3 py-2 rounded-xl border border-orange-300 font-semibold"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[10px] font-black uppercase text-slate-500">
                    Items (from the Super Admin FG master
                    {voucherIsOutflow ? ', in stock here' : moveForm.movement_type === 'VAN_RETURN' ? ', out on vans' : ''}) *
                  </label>
                  <button
                    type="button"
                    data-testid="sg-add-line-btn"
                    onClick={addLine}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add item
                  </button>
                </div>
                {voucherItemChoices.length === 0 && (
                  <div
                    data-testid="sg-empty-choices-notice"
                    className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        {voucherIsOutflow ? (
                          <>
                            <strong>{activeGodownObj?.name}</strong> currently has <strong>0 stock</strong> on hand. Receive Finished Goods from Main Godown first before{' '}
                            {moveForm.movement_type === 'VAN_DISPATCH' ? 'dispatching to a van' : 'posting a stock deduction'}.
                          </>
                        ) : moveForm.movement_type === 'VAN_RETURN' ? (
                          <>
                            Nothing has been dispatched to a van from <strong>{activeGodownObj?.name}</strong> yet. Record a van dispatch first before logging unsold returns.
                          </>
                        ) : (
                          'The FG master has no active items. Super Admin adds items in Catalog Setup / Brand & Product Master.'
                        )}
                      </span>
                    </div>
                    {voucherIsOutflow && (
                      <button
                        type="button"
                        onClick={() => switchVoucherType('INWARD')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black cursor-pointer shrink-0"
                      >
                        Switch to Receive from Main Godown
                      </button>
                    )}
                    {moveForm.movement_type === 'VAN_RETURN' && (
                      <button
                        type="button"
                        onClick={() => switchVoucherType(hasStock ? 'VAN_DISPATCH' : 'INWARD')}
                        className={`px-3 py-1.5 rounded-lg text-white text-[10px] font-black cursor-pointer shrink-0 ${
                          hasStock ? 'bg-orange-600 hover:bg-orange-700' : 'bg-emerald-600 hover:bg-emerald-700'
                        }`}
                      >
                        {hasStock ? 'Switch to Dispatch to Van' : 'Receive Stock First'}
                      </button>
                    )}
                  </div>
                )}
                {moveForm.lines.map((ln, idx) => {
                  const held = ln.fg_catalog_id ? stockByMasterId.get(ln.fg_catalog_id) : null;
                  const m = fgMaster.find((f) => f.id === ln.fg_catalog_id);
                  const effectiveBrand = ln.brand || (m ? m.brand || 'Other' : '');
                  const brandItems = effectiveBrand
                    ? voucherItemChoices.filter((f) => (f.brand || 'Other') === effectiveBrand)
                    : [];
                  const ppb = m ? resolvePcsPerBox(m) : null;
                  const hasBox = Boolean(ppb && ppb > 0);
                  const numQtyVal = Number(ln.qty || 0);
                  const lineBxStats = hasBox && numQtyVal > 0 ? pcsToBoxStats(numQtyVal, ppb) : null;
                  const availQty = Number(held?.current_qty || 0);
                  const projectedQty =
                    numQtyVal > 0
                      ? voucherIsOutflow
                        ? +(availQty - numQtyVal).toFixed(2)
                        : +(availQty + numQtyVal).toFixed(2)
                      : null;
                  const lineOverdraw = Boolean(voucherIsOutflow && m && numQtyVal > availQty + 0.0001);

                  return (
                    <div
                      key={ln.key}
                      data-testid="sg-voucher-line"
                      className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
                        lineOverdraw
                          ? 'bg-rose-50/70 border-rose-300'
                          : m
                            ? 'bg-slate-50/80 border-slate-200'
                            : 'bg-slate-50/50 border-slate-200/80'
                      }`}
                    >
                      {/* Line Header: Index Badge + Live SKU Meta + Remove */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[10px] font-black shrink-0">
                            #{idx + 1}
                          </span>
                          {m ? (
                            <>
                              <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-black">
                                {formatPcsPerBoxBadge(ppb)}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 font-mono text-[10px] font-bold">
                                UOM: {m.uom || 'Pcs'}
                              </span>
                              <span className="text-[10px] text-slate-500">
                                {held ? `In stock: ${fmtQty(availQty)} ${m.uom || 'Pcs'}` : 'Not yet held here'}
                                {projectedQty !== null && !lineOverdraw && (
                                  <strong className="text-[#0F3460]"> → {fmtQty(projectedQty)}</strong>
                                )}
                              </span>
                            </>
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-400">
                              {effectiveBrand
                                ? `Step 2: Choose a ${effectiveBrand} product (${brandItems.length} available)`
                                : 'Step 1: Select Brand / Category first'}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeLine(ln.key)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                          title="Remove this item line"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Step 1 (Brand/Category) -> Step 2 (Filtered Product/Item) Cascading Row */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div className="sm:col-span-5">
                          <label className="block text-[9px] font-black uppercase tracking-wider text-slate-500 mb-1">
                            1. Brand / Category *
                          </label>
                          <select
                            required
                            data-testid="sg-line-brand-select"
                            value={effectiveBrand}
                            onChange={(e) => {
                              const nextBrand = e.target.value;
                              const curMatches = Boolean(m && (m.brand || 'Other') === nextBrand);
                              updateLine(ln.key, {
                                brand: nextBrand,
                                fg_catalog_id: curMatches ? ln.fg_catalog_id : '',
                                boxes: curMatches ? ln.boxes : '',
                                qty: curMatches ? ln.qty : ''
                              });
                            }}
                            className={`w-full px-3 py-2 rounded-xl border font-bold bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/30 ${
                              effectiveBrand
                                ? 'border-[#0F3460]/50 text-slate-900'
                                : 'border-slate-300 text-slate-700'
                            }`}
                          >
                            <option value="">-- Select Brand / Category --</option>
                            {voucherBrands.map((brand) => {
                              const cnt = voucherItemChoices.filter((f) => (f.brand || 'Other') === brand).length;
                              return (
                                <option key={brand} value={brand}>
                                  {brand} ({cnt})
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        <div className="sm:col-span-7">
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[9px] font-black uppercase tracking-wider text-slate-500">
                              2. Product / Item *
                            </label>
                            {effectiveBrand && (
                              <span className="text-[9px] font-mono font-bold text-indigo-600">
                                {brandItems.length} item{brandItems.length === 1 ? '' : 's'}
                              </span>
                            )}
                          </div>
                          <select
                            required
                            disabled={!effectiveBrand}
                            data-testid="sg-line-item-select"
                            value={ln.fg_catalog_id}
                            onChange={(e) => {
                              const nextId = e.target.value;
                              const nextMaster = fgMaster.find((f) => f.id === nextId);
                              const nextPpb = nextMaster ? resolvePcsPerBox(nextMaster) : null;
                              const numBx = parseFloat(ln.boxes || 0);
                              const numQty = parseFloat(ln.qty || 0);
                              updateLine(ln.key, {
                                brand: nextMaster ? nextMaster.brand || 'Other' : effectiveBrand,
                                fg_catalog_id: nextId,
                                boxes: nextPpb
                                  ? numBx > 0
                                    ? ln.boxes
                                    : numQty > 0
                                      ? String(+(numQty / nextPpb).toFixed(2))
                                      : ''
                                  : '',
                                qty: nextPpb && numBx > 0 ? String(boxesToPcs(numBx, nextPpb)) : ln.qty
                              });
                            }}
                            className={`w-full px-3 py-2 rounded-xl border font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/30 ${
                              !effectiveBrand
                                ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                                : 'bg-white border-indigo-300 text-slate-900'
                            }`}
                          >
                            <option value="">
                              {effectiveBrand ? `-- Select ${effectiveBrand} product --` : 'Select a brand first...'}
                            </option>
                            {brandItems.map((f) => {
                              const fPpb = resolvePcsPerBox(f);
                              const h = stockByMasterId.get(f.id);
                              return (
                                <option key={f.id} value={f.id}>
                                  {f.name}
                                  {fPpb ? ` [${fPpb}/Bx]` : ' [Bulk]'}
                                  {moveForm.movement_type === 'VAN_RETURN' && h
                                    ? ` (out on vans: ${fmtQty(h.outward_qty)} ${f.uom || ''})`
                                    : h
                                      ? ` (here: ${fmtQty(h.current_qty)} ${f.uom || ''})`
                                      : ''}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      </div>

                      {/* Quantity & Conversion Row: Box <-> Pcs */}
                      <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-center pt-1">
                        <div className="sm:col-span-4">
                          <label className="block text-[9px] font-black uppercase text-blue-700 mb-0.5">
                            {hasBox ? `Boxes (1 Bx = ${ppb} Pcs)` : 'Boxes (Bulk N/A)'}
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            disabled={!hasBox || !m}
                            data-testid="sg-line-boxes-input"
                            value={hasBox ? (ln.boxes ?? '') : ''}
                            onChange={(e) => {
                              if (!hasBox) return;
                              const rawBx = e.target.value;
                              const numBx = parseFloat(rawBx);
                              updateLine(ln.key, {
                                boxes: rawBx,
                                qty: !Number.isNaN(numBx) && numBx > 0 ? String(boxesToPcs(numBx, ppb)) : ''
                              });
                            }}
                            placeholder={!m ? '—' : hasBox ? 'Enter Boxes' : 'N/A (Bulk)'}
                            title={hasBox ? `Enter Boxes (1 Box = ${ppb} Pcs)` : 'Box conversion N/A for Bulk SKU'}
                            className="w-full px-3 py-1.5 rounded-xl border border-blue-300 bg-blue-50/40 font-mono font-black text-[#0F3460] disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 transition-colors"
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <label className="block text-[9px] font-black uppercase text-slate-500 mb-0.5">
                            Quantity ({m?.uom || 'Pcs'}) *
                          </label>
                          <input
                            type="number"
                            required
                            min="0.001"
                            step="any"
                            disabled={!m}
                            data-testid="sg-line-qty-input"
                            value={ln.qty}
                            onChange={(e) => {
                              const rawQty = e.target.value;
                              const numQty = parseFloat(rawQty);
                              updateLine(ln.key, {
                                qty: rawQty,
                                boxes: hasBox && !Number.isNaN(numQty) && numQty > 0 ? String(+(numQty / ppb).toFixed(2)) : ''
                              });
                            }}
                            placeholder={!m ? 'Select item first' : `Enter ${m?.uom || 'Pcs'}`}
                            className={`w-full px-3 py-1.5 rounded-xl border font-mono font-black bg-white disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 transition-colors ${
                              lineOverdraw ? 'border-rose-500 text-rose-700' : 'border-slate-300 text-slate-900'
                            }`}
                          />
                        </div>

                        <div className="col-span-2 sm:col-span-4 text-[10px] leading-snug pt-3 sm:pt-4">
                          {lineOverdraw ? (
                            <span className="font-black text-rose-700 inline-flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              Exceeds stock ({fmtQty(availQty)} max)
                            </span>
                          ) : lineBxStats?.breakdownLabel ? (
                            <span className="px-2 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold inline-block">
                              {lineBxStats.breakdownLabel}
                            </span>
                          ) : m && !hasBox ? (
                            <span className="text-slate-400 font-semibold">Bulk / loose SKU (no box conversion)</span>
                          ) : m && hasBox ? (
                            <span className="text-slate-400">Enter either Boxes or {m.uom || 'Pcs'} — auto-synced</span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Entry Date</label>
                  <input
                    type="date"
                    max={todayIst()}
                    value={moveForm.entry_date}
                    onChange={(e) => updateVoucher({ entry_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                    {moveForm.movement_type === 'INWARD' ? 'Despatch Form / Slip No.' : 'Reference / Slip No.'}
                  </label>
                  <input
                    type="text"
                    value={moveForm.reference_no}
                    onChange={(e) => updateVoucher({ reference_no: e.target.value })}
                    placeholder="e.g. IGDF-2026-1109"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                {moveForm.movement_type === 'INWARD' && (
                  <div className="col-span-2">
                    <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Received From</label>
                    <input
                      type="text"
                      value={moveForm.party_or_source}
                      onChange={(e) => updateVoucher({ party_or_source: e.target.value })}
                      placeholder="Main Godown (default)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                    />
                  </div>
                )}
                <div className="col-span-2">
                  <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                    Remarks{moveForm.movement_type.startsWith('ADJUSTMENT') ? ' (reason, required) *' : ''}
                  </label>
                  <input
                    type="text"
                    required={moveForm.movement_type.startsWith('ADJUSTMENT')}
                    value={moveForm.remarks}
                    onChange={(e) => updateVoucher({ remarks: e.target.value })}
                    placeholder={
                      moveForm.movement_type.startsWith('ADJUSTMENT')
                        ? 'e.g. damaged in transit, physical count difference'
                        : 'Optional notes'
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0" />
                <span>
                  {isLockedStaff && moveForm.movement_type.startsWith('ADJUSTMENT') ? (
                    <>
                      Requested by <strong>{entryPersonName}</strong> ({entryPersonRole}). Live stock in{' '}
                      <strong>{activeGodownObj?.name}</strong> will remain unchanged until an Admin or Super Admin approves.
                    </>
                  ) : (
                    <>
                      Recorded as entered by <strong>{entryPersonName}</strong> ({entryPersonRole}) with the date and time. Only{' '}
                      {activeGodownObj?.name}&apos;s register changes.
                    </>
                  )}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMovementModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="sg-submit-movement-btn"
                  disabled={submitting || voucherItemChoices.length === 0}
                  className={`px-5 py-2 rounded-xl text-white font-black cursor-pointer disabled:opacity-50 ${
                    isLockedStaff && moveForm.movement_type.startsWith('ADJUSTMENT')
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {submitting
                    ? 'Submitting…'
                    : isLockedStaff && moveForm.movement_type.startsWith('ADJUSTMENT')
                      ? 'Review & Request Approval'
                      : `Post ${moveForm.lines.length > 1 ? `${moveForm.lines.length} items` : 'entry'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 6: STAFF STOCK CORRECTION CONFIRMATION DIALOG (PENDING QUEUE)
         ===================================================================== */}
      {correctionConfirmModal && (
        <div
          data-testid="sg-correction-confirm-modal"
          className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setCorrectionConfirmModal(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-amber-300 shadow-2xl max-w-xl w-full overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-black">Confirm Stock Correction Request</h3>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setCorrectionConfirmModal(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs overflow-y-auto">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] flex items-start gap-2">
                <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Please verify every detail below before sending. Submitting creates a <strong>PENDING</strong> approval request for{' '}
                  <strong>Admin / Super Admin</strong> — live stock in <strong>{activeGodownObj?.name}</strong> will{' '}
                  <strong>NOT</strong> change until approved.
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-mono text-[10px] font-black">
                  {activeGodownObj?.name} ({activeGodownObj?.code})
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-black border ${
                    correctionConfirmModal.adjustment_type === 'ADD'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}
                >
                  {correctionConfirmModal.adjustment_type === 'ADD' ? '+ ADD (Correction +)' : '- SUBTRACT (Correction -)'}
                </span>
                <span className="text-[11px] font-mono text-slate-500">Date: {correctionConfirmModal.entry_date}</span>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                    <tr>
                      <th className="py-2 px-3">Finished Goods SKU</th>
                      <th className="py-2 px-3 text-right">Current Stock</th>
                      <th className="py-2 px-3 text-right">Requested Adj</th>
                      <th className="py-2 px-3 text-right">If Approved</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {correctionConfirmModal.previewItems.map((it) => {
                      const isAdd = correctionConfirmModal.adjustment_type === 'ADD';
                      const adjBx = pcsToBoxStats(it.qty, it.pcs_per_box);
                      return (
                        <tr key={it.fg_catalog_id}>
                          <td className="py-2 px-3">
                            <div className="font-black text-slate-900">{it.product_name}</div>
                            <div className="text-[10px] text-slate-400">{it.brand}</div>
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-700">
                            {fmtQty(it.current_qty)} {it.uom}
                          </td>
                          <td className={`py-2 px-3 text-right font-mono font-black ${isAdd ? 'text-emerald-700' : 'text-rose-700'}`}>
                            <div>
                              {isAdd ? '+' : '-'}
                              {fmtQty(it.qty)} {it.uom}
                            </div>
                            {adjBx.applicable && (
                              <div className="text-[9px] font-semibold text-slate-500">
                                ({isAdd ? '+' : '-'}
                                {adjBx.decimalLabel} Bx)
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-black text-[#0F3460]">
                            {fmtQty(it.projected_qty)} {it.uom}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-black uppercase text-slate-500 mb-1">Mandatory Reason / Audit Note</div>
                <div className="text-xs font-bold text-slate-900">{correctionConfirmModal.reason}</div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setCorrectionConfirmModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Back to Edit
                </button>
                <button
                  type="button"
                  data-testid="sg-confirm-correction-submit-btn"
                  disabled={submitting}
                  onClick={handleConfirmCorrectionRequest}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  <span>{submitting ? 'Sending…' : 'Confirm & Send for Approval'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 7: ADMIN / SUPER ADMIN APPROVE OR REJECT MODAL
         ===================================================================== */}
      {reviewModal && isAdminOrSuperAdmin && (
        <div
          data-testid="sg-review-correction-modal"
          className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setReviewModal(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div
              className={`px-5 py-4 text-white flex items-center justify-between ${
                reviewModal.action === 'approve' ? 'bg-slate-900' : 'bg-rose-950'
              }`}
            >
              <div className="flex items-center gap-2">
                {reviewModal.action === 'approve' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-400" />
                )}
                <h3 className="text-sm font-black">
                  {reviewModal.action === 'approve' ? 'Approve & Apply Stock Correction' : 'Reject Stock Correction Request'}
                </h3>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setReviewModal(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleReviewCorrection} className="p-5 space-y-4 text-xs">
              {(() => {
                const req = reviewModal.request;
                const isAdd = req.adjustment_type === 'ADD' || req.movement_type === 'ADJUSTMENT_IN';
                const liveQty = Number(req.live_current_qty ?? req.current_qty_at_request ?? 0);
                const nextQty = isAdd ? +(liveQty + Number(req.qty || 0)).toFixed(3) : +(liveQty - Number(req.qty || 0)).toFixed(3);
                return (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-black text-slate-900">{req.request_no}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-black">
                        {req.godown_name}
                      </span>
                    </div>
                    <div className="font-black text-slate-900 text-sm">{req.product_name}</div>
                    <div className="flex items-center justify-between pt-1 border-t border-slate-200/80 font-mono">
                      <span className="text-slate-500">Adjustment:</span>
                      <strong className={isAdd ? 'text-emerald-700' : 'text-rose-700'}>
                        {isAdd ? '+' : '-'}
                        {fmtQty(req.qty)} {req.uom}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between font-mono">
                      <span className="text-slate-500">Live Stock Impact:</span>
                      <strong className="text-[#0F3460]">
                        {fmtQty(liveQty)} → {reviewModal.action === 'approve' ? fmtQty(nextQty) : `${fmtQty(liveQty)} (unchanged)`}
                      </strong>
                    </div>
                    <div className="text-[11px] text-slate-600 pt-1 border-t border-slate-200/80">
                      <strong>Reason:</strong> {req.reason}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Requested by {req.requested_by_name} ({req.requested_by_role})
                    </div>
                  </div>
                );
              })()}

              {reviewModal.action === 'approve' ? (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-[11px]">
                  Approving will atomically update <strong>{reviewModal.request.godown_name}&apos;s</strong> live closing stock and write an immutable ledger entry.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 text-[11px]">
                    Rejecting keeps <strong>{reviewModal.request.godown_name}&apos;s</strong> live stock and ledger <strong>100% unchanged</strong>.
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                      Rejection Remark (Optional)
                    </label>
                    <textarea
                      rows={3}
                      data-testid="sg-reject-remark-input"
                      value={reviewModal.rejectionReason}
                      onChange={(e) => setReviewModal((p) => ({ ...p, rejectionReason: e.target.value }))}
                      placeholder="e.g. Please recount Rack B and attach physical count slip..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setReviewModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid={reviewModal.action === 'approve' ? 'sg-confirm-approve-btn' : 'sg-confirm-reject-btn'}
                  disabled={submitting}
                  className={`px-5 py-2 rounded-xl text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    reviewModal.action === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {reviewModal.action === 'approve' ? <Check className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                  <span>
                    {submitting
                      ? 'Processing…'
                      : reviewModal.action === 'approve'
                        ? 'Approve & Update Stock'
                        : 'Confirm Rejection'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
