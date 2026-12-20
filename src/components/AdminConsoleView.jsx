import React from 'react';
import {
  Users,
  Building2,
  Shield,
  Crown,
  Megaphone,
  Plus,
  UserCheck,
  ChevronLeft,
  Search,
  Download,
  X,
  Trash2,
  Upload,
  Camera,
  Power,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  CheckCircle2,
  Sliders,
  ShieldCheck,
  History,
  AlertTriangle,
  Package,
  ShoppingCart,
  Warehouse
} from 'lucide-react';
import { isSuperAdminUser } from './SystemLogsView.jsx';
import { apiUrl } from '../utils/apiClient.js';
import { DynamicCustomFields, useFormRules } from '../context/SystemConfigContext.jsx';
import { UserAvatar, readProfileImageFile } from './UserAvatar.jsx';
import {
  CATEGORY_META,
  getUserThresholdPermissions,
  buildThresholdMap,
  getItemThreshold,
  classifyStockStatus,
  getStatusBadgeClasses,
  ThresholdEditModal
} from './CriticalStockControlModal.jsx';
import { FG_DAYBOOK, FG_DAMAGES, CH_DAYBOOK, PK_DAYBOOK } from '../data/nygraGodownRegistersData.js';
import { FG_ITEMS_FULL, CH_ITEMS_FULL, PK_ITEMS_FULL } from '../data/nygraFullWorkbookData.js';
import GranularPermissionsManager from './GranularPermissionsManager.jsx';
import { canExportCsv } from '../utils/granularPermissions.js';
import { sendAdminDeletionRequest } from './SuperAdminDeletionRequests.jsx';
import { SuperAdminRoleLockNotice, SA_ROLE_PROTECTED_TOOLTIP } from './SuperAdminRoleLock.jsx';
import PasswordInput from './PasswordInput.jsx';
import UserProfileParityFields from './UserProfileParityFields.jsx';
import UserChangeHistory from './UserChangeHistory.jsx';
import { accountStatusOf, ACCOUNT_STATUS_LABELS, userFormProblem } from '../utils/userAccountRules.js';
import { downloadCsvChunked, maskSensitiveIdentifier } from '../utils/secureExportUtils.js';
import {
  GOVERNMENT_ID_TYPES,
  getIdTypeMeta,
  parseStoredIdType,
  serializeStoredIdType,
  formatIdNumberInput,
  formatDisplayIdNumber,
  validateIdProof
} from '../utils/idProofUtils.js';

const fmtNum = (v) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '0';
  const n = Number(v);
  if (Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
};

export function AdminConsoleView({
  users = [],
  currentUser,
  godownOps = [],
  chemicalCatalog = [],
  fgCatalog = [],
  stockThresholds = [],
  thresholdAuditLogs = [],
  userPermissions = [],
  subGodowns = [],
  onRefreshPermissions,
  onOpenAddUser,
  onOpenBroadcast,
  onUpdateUser,
  onDeleteUser,
  onToggleUserStatus,
  onSetUserStatus,
  onSaveStockThreshold
}) {
  const [adminTab, setAdminTab] = React.useState('users'); // 'users' | 'thresholds'
  // null means showing the Role Directory Cards; otherwise holds { title, category }
  const [activeRoleGroup, setActiveRoleGroup] = React.useState(null);
  const [memberSearch, setMemberSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('ALL'); // 'ALL' | 'ACTIVE' | 'DEACTIVATED'
  const [togglingUserId, setTogglingUserId] = React.useState(null);
  const [resentIds, setResentIds] = React.useState({});
  const [selectedMemberDetail, setSelectedMemberDetail] = React.useState(null);
  const [isEditingMember, setIsEditingMember] = React.useState(false);
  const [editMemberForm, setEditMemberForm] = React.useState(null);
  // Studio-controlled rules (Enterprise Configuration Studio → Forms → Staff & User Onboarding).
  const memberRules = useFormRules('userOnboarding');
  const [editProfileError, setEditProfileError] = React.useState('');
  const [editProfileNotice, setEditProfileNotice] = React.useState('');
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [showNewPwd, setShowNewPwd] = React.useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = React.useState(false);
  const [viewingDocumentFor, setViewingDocumentFor] = React.useState(null);
  const editProfilePhotoRef = React.useRef(null);

  // Keep selectedMemberDetail synchronized with live `users` prop so photo/profile edits propagate immediately
  React.useEffect(() => {
    if (!selectedMemberDetail) return;
    const latest = (users || []).find((u) => u.id === selectedMemberDetail.id);
    if (!latest && Array.isArray(users) && users.length > 0) {
      // The member was deleted (e.g. a Super Admin approved their own deletion): never keep
      // showing a profile whose buttons can only fail.
      setSelectedMemberDetail(null);
      setAdminDeletionPanel(null);
      return;
    }
    if (latest && latest !== selectedMemberDetail) {
      setSelectedMemberDetail(latest);
    }
  }, [users, selectedMemberDetail?.id]);

  // Global Critical Thresholds & Audit Workspace State
  const [thCatFilter, setThCatFilter] = React.useState('ALL'); // 'ALL' | 'fg' | 'ch' | 'pk'
  const [thStatusFilter, setThStatusFilter] = React.useState('ALL'); // 'ALL' | 'Critical' | 'Low Stock' | 'Healthy'
  const [thOnlyCustom, setThOnlyCustom] = React.useState(false);
  const [thSearch, setThSearch] = React.useState('');
  const [thresholdModalItem, setThresholdModalItem] = React.useState(null);
  const [thresholdNotice, setThresholdNotice] = React.useState('');

  // --- Super Admin credential panel (view / set a member's sign-in password) ---
  // Lives here, in User Management, and nowhere else. The password is never held in
  // component state longer than the Super Admin keeps the panel open, and is cleared
  // the moment a different member is selected.
  const [credentialState, setCredentialState] = React.useState({
    password: '',
    storedAt: '',
    visible: false,
    loading: false,
    error: '',
    notice: ''
  });
  const [newPasswordDraft, setNewPasswordDraft] = React.useState('');
  const [showPasswordDraft, setShowPasswordDraft] = React.useState(false);
  // Changing YOUR OWN password: the server requires the current one (it rejects the change
  // otherwise), so the panel must ask for it when the selected member is the signed-in user.
  const [currentPasswordDraft, setCurrentPasswordDraft] = React.useState('');
  // Setting someone else's password: make them choose their own at next sign-in (on by default).
  const [forceChangeDraft, setForceChangeDraft] = React.useState(true);
  // Account status panel (Active / Inactive / Suspended + reason)
  const [statusDraft, setStatusDraft] = React.useState({ status: '', reason: '', busy: false, error: '', notice: '' });
  const isOwnAccountSelected = Boolean(selectedMemberDetail?.id && selectedMemberDetail.id === currentUser?.id);

  const resetCredentialPanel = React.useCallback(() => {
    setCredentialState({ password: '', storedAt: '', visible: false, loading: false, error: '', notice: '' });
    setNewPasswordDraft('');
    setCurrentPasswordDraft('');
    setShowPasswordDraft(false);
  }, []);

  // Never let one member's password stay on screen while another is open.
  React.useEffect(() => {
    resetCredentialPanel();
  }, [selectedMemberDetail?.id, resetCredentialPanel]);

  const handleRevealPassword = React.useCallback(async () => {
    if (!selectedMemberDetail?.id) return;
    setCredentialState((p) => ({ ...p, loading: true, error: '', notice: '' }));
    try {
      const res = await fetch(apiUrl(`/api/users/${selectedMemberDetail.id}/credential`), { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCredentialState((p) => ({ ...p, loading: false, error: json.error || 'Could not read the stored password.' }));
        return;
      }
      setCredentialState({
        password: json.password || '',
        storedAt: json.stored_at || '',
        visible: true,
        loading: false,
        error: '',
        notice: 'This view has been written to the audit log.'
      });
    } catch (err) {
      setCredentialState((p) => ({ ...p, loading: false, error: err?.message || 'Could not read the stored password.' }));
    }
  }, [selectedMemberDetail?.id]);

  const handleSetPassword = React.useCallback(async () => {
    if (!selectedMemberDetail?.id) return;
    const next = String(newPasswordDraft || '');
    if (next.length < 6) {
      setCredentialState((p) => ({ ...p, error: 'A password must be at least 6 characters long.', notice: '' }));
      return;
    }
    if (isOwnAccountSelected && !currentPasswordDraft) {
      setCredentialState((p) => ({ ...p, error: 'Enter your current password to change your own password.', notice: '' }));
      return;
    }
    setCredentialState((p) => ({ ...p, loading: true, error: '', notice: '' }));
    try {
      const res = await fetch(apiUrl(`/api/users/${selectedMemberDetail.id}/password`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isOwnAccountSelected
            ? { current_password: currentPasswordDraft, new_password: next }
            : { new_password: next, force_change: forceChangeDraft }
        )
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCredentialState((p) => ({ ...p, loading: false, error: json.error || 'Could not set the password.' }));
        return;
      }
      setNewPasswordDraft('');
      setCurrentPasswordDraft('');
      setShowPasswordDraft(false);
      setCredentialState({
        password: next,
        storedAt: new Date().toISOString(),
        visible: true,
        loading: false,
        error: '',
        notice: json.message || 'Password set. That user has been signed out everywhere.'
      });
    } catch (err) {
      setCredentialState((p) => ({ ...p, loading: false, error: err?.message || 'Could not set the password.' }));
    }
  }, [selectedMemberDetail?.id, newPasswordDraft, isOwnAccountSelected, currentPasswordDraft, forceChangeDraft]);

  const viewerIsSuperAdmin = isSuperAdminUser(currentUser);
  // Another Super Admin's sign-in details and role are theirs alone (the server enforces this too).
  const editingOtherSuperAdmin = Boolean(
    editMemberForm && isSuperAdminUser(selectedMemberDetail) && editMemberForm.id !== currentUser?.id
  );
  // Viewing (not editing) another Super Admin's profile: their role and permissions are read-only.
  const viewingOtherSuperAdmin = Boolean(
    selectedMemberDetail && isSuperAdminUser(selectedMemberDetail) && selectedMemberDetail.id !== currentUser?.id
  );
  const [adminDeletionPanel, setAdminDeletionPanel] = React.useState(null); // { reason, busy, error }
  const adminDeletionInFlight = React.useRef(false);
  React.useEffect(() => {
    setAdminDeletionPanel(null);
    setStatusDraft({ status: '', reason: '', busy: false, error: '', notice: '' });
    setForceChangeDraft(true);
  }, [selectedMemberDetail?.id]);

  const handleApplyStatus = async () => {
    const member = selectedMemberDetail;
    if (!member || !onSetUserStatus || statusDraft.busy) return;
    const next = statusDraft.status || accountStatusOf(member);
    if (next === accountStatusOf(member)) return;
    if (next === 'suspended' && !statusDraft.reason.trim()) {
      setStatusDraft((p) => ({ ...p, error: 'Enter a reason for suspending this account.', notice: '' }));
      return;
    }
    setStatusDraft((p) => ({ ...p, busy: true, error: '', notice: '' }));
    const result = await onSetUserStatus(member.id, next, statusDraft.reason.trim());
    if (!result?.ok) {
      setStatusDraft((p) => ({ ...p, busy: false, error: result?.error || 'Could not change the account status.' }));
      return;
    }
    setSelectedMemberDetail((prev) =>
      prev && prev.id === member.id
        ? { ...prev, is_active: result.is_active, account_status: result.account_status, status_reason: result.status_reason }
        : prev
    );
    setStatusDraft({ status: '', reason: '', busy: false, error: '', notice: `Account is now ${ACCOUNT_STATUS_LABELS[next]}.` });
  };
  const viewerPerms = React.useMemo(() => getUserThresholdPermissions(currentUser), [currentUser]);

  // Unified cross-category inventory list for Global Critical Stock Threshold Management
  const globalInventoryRows = React.useMemo(() => {
    const thresholdMap = buildThresholdMap(stockThresholds);
    const rows = [];

    // 1. Finished Goods (fg)
    const fgMap = new Map();
    (FG_ITEMS_FULL || []).forEach((it) => {
      fgMap.set(it.n, { n: it.n, sub: it.c || 'NYGRA', u: it.u || 'Units', o: Number(it.o || 0), inQty: 0, outQty: 0, dmg: 0 });
    });
    (fgCatalog || []).forEach((p) => {
      if (!fgMap.has(p.name)) {
        fgMap.set(p.name, { n: p.name, sub: p.brand || 'NYGRA', u: p.uom || 'Units', o: Number(p.opening_stock || 0), inQty: 0, outQty: 0, dmg: 0 });
      }
    });
    const fgUserTx = (godownOps || []).filter((op) => op.k === 'tx' && op.m === 'fg');
    [...(FG_DAYBOOK || []), ...fgUserTx].forEach((t) => {
      if (!fgMap.has(t.i)) {
        fgMap.set(t.i, { n: t.i, sub: 'NYGRA', u: 'Units', o: 0, inQty: 0, outQty: 0, dmg: 0 });
      }
      const rec = fgMap.get(t.i);
      rec.inQty += Number(t.n || 0);
      rec.outQty += Number(t.o || 0);
    });
    const fgUserDmg = (godownOps || []).filter((op) => op.k === 'dmg');
    [...(FG_DAMAGES || []), ...fgUserDmg].forEach((dm) => {
      const rec = fgMap.get(dm.i);
      if (rec) rec.dmg += Number(dm.q || 0);
    });
    fgMap.forEach((x) => {
      const stock = +(x.o + x.inQty - x.outQty - x.dmg).toFixed(2);
      const defaultReord = x.outQty > 1000 ? 100 : x.outQty > 100 ? 30 : 10;
      const th = getItemThreshold(thresholdMap, 'fg', x.n, 0, defaultReord);
      rows.push({
        key: `fg::${x.n}`,
        category: 'fg',
        categoryLabel: CATEGORY_META.fg.shortLabel,
        subLabel: x.sub,
        itemName: x.n,
        uom: x.u,
        stock,
        criticalLimit: th.criticalLimit,
        reorderLimit: th.reorderLimit,
        isCustom: th.isCustom,
        updatedBy: th.updatedBy,
        updatedAt: th.updatedAt,
        status: classifyStockStatus(stock, th.criticalLimit, th.reorderLimit)
      });
    });

    // 2. Chemicals Raw Materials (ch)
    const chMap = new Map();
    (CH_ITEMS_FULL || []).forEach((it) => {
      chMap.set((it.n || '').toLowerCase(), {
        n: it.n,
        sub: it.c || 'Chemicals',
        u: it.u || 'KG',
        m: Number(it.m || 25),
        reord: null,
        o: Number(it.o || 0),
        inQty: 0,
        outQty: 0
      });
    });
    (chemicalCatalog || []).forEach((c) => {
      const k = (c.name || '').toLowerCase();
      const ex = chMap.get(k);
      chMap.set(k, {
        n: c.name,
        sub: c.category || ex?.sub || 'Chemicals',
        u: c.uom || ex?.u || 'KG',
        m: Number(c.min_reorder_level ?? ex?.m ?? 25),
        reord: Number(c.reorder_level ?? ex?.reord ?? 0) || null,
        o: Number(c.opening_stock ?? ex?.o ?? 0),
        inQty: 0,
        outQty: 0
      });
    });
    const chUserTx = (godownOps || []).filter((op) => op.k === 'tx' && op.m === 'ch');
    [...(CH_DAYBOOK || []), ...chUserTx].forEach((t) => {
      const k = (t.i || '').toLowerCase();
      if (!chMap.has(k)) {
        chMap.set(k, { n: t.i, sub: 'Chemicals', u: 'KG', m: 25, reord: null, o: 0, inQty: 0, outQty: 0 });
      }
      const rec = chMap.get(k);
      rec.inQty += Number(t.n || 0);
      rec.outQty += Number(t.o || 0);
    });
    chMap.forEach((x) => {
      const stock = +(x.o + x.inQty - x.outQty).toFixed(2);
      const dailyBurn = +(x.outQty / 34).toFixed(2);
      const defaultReord = Number(x.reord || Math.max(x.m, Math.round(x.m + 7 * dailyBurn)));
      const th = getItemThreshold(thresholdMap, 'ch', x.n, x.m, defaultReord);
      rows.push({
        key: `ch::${x.n}`,
        category: 'ch',
        categoryLabel: CATEGORY_META.ch.shortLabel,
        subLabel: x.sub,
        itemName: x.n,
        uom: x.u,
        stock,
        criticalLimit: th.criticalLimit,
        reorderLimit: th.reorderLimit,
        isCustom: th.isCustom,
        updatedBy: th.updatedBy,
        updatedAt: th.updatedAt,
        status: classifyStockStatus(stock, th.criticalLimit, th.reorderLimit)
      });
    });

    // 3. Packing Raw Materials (pk)
    const pkMap = new Map();
    (PK_ITEMS_FULL || []).forEach((it) => {
      pkMap.set(it.n, { n: it.n, sub: it.c || 'Packing', u: it.u || 'NOS', o: Number(it.o || 0), inQty: 0, outQty: 0 });
    });
    const pkUserTx = (godownOps || []).filter((op) => op.k === 'tx' && op.m === 'pk');
    [...(PK_DAYBOOK || []), ...pkUserTx].forEach((t) => {
      if (!pkMap.has(t.i)) {
        pkMap.set(t.i, { n: t.i, sub: 'Stickers', u: 'NOS', o: 0, inQty: 0, outQty: 0 });
      }
      const rec = pkMap.get(t.i);
      rec.inQty += Number(t.n || 0);
      rec.outQty += Number(t.o || 0);
    });
    pkMap.forEach((x) => {
      const stock = +(x.o + x.inQty - x.outQty).toFixed(2);
      const isKg = String(x.u || '').toUpperCase().includes('KG');
      const defaultReord = isKg ? Math.max(10, Math.round(x.outQty * 0.2)) : Math.max(150, Math.round(x.outQty * 0.2));
      const th = getItemThreshold(thresholdMap, 'pk', x.n, 0, defaultReord);
      rows.push({
        key: `pk::${x.n}`,
        category: 'pk',
        categoryLabel: CATEGORY_META.pk.shortLabel,
        subLabel: x.sub,
        itemName: x.n,
        uom: x.u,
        stock,
        criticalLimit: th.criticalLimit,
        reorderLimit: th.reorderLimit,
        isCustom: th.isCustom,
        updatedBy: th.updatedBy,
        updatedAt: th.updatedAt,
        status: classifyStockStatus(stock, th.criticalLimit, th.reorderLimit)
      });
    });

    return rows;
  }, [godownOps, chemicalCatalog, fgCatalog, stockThresholds]);

  const globalThStats = React.useMemo(() => {
    return {
      total: globalInventoryRows.length,
      critical: globalInventoryRows.filter((r) => r.status === 'Critical').length,
      low: globalInventoryRows.filter((r) => r.status === 'Low Stock').length,
      healthy: globalInventoryRows.filter((r) => r.status === 'Healthy').length,
      custom: globalInventoryRows.filter((r) => r.isCustom).length,
      fgCount: globalInventoryRows.filter((r) => r.category === 'fg').length,
      chCount: globalInventoryRows.filter((r) => r.category === 'ch').length,
      pkCount: globalInventoryRows.filter((r) => r.category === 'pk').length
    };
  }, [globalInventoryRows]);

  const filteredGlobalRows = React.useMemo(() => {
    const q = thSearch.trim().toLowerCase();
    return globalInventoryRows.filter((r) => {
      if (thCatFilter !== 'ALL' && r.category !== thCatFilter) return false;
      if (thStatusFilter !== 'ALL' && r.status !== thStatusFilter) return false;
      if (thOnlyCustom && !r.isCustom) return false;
      if (q && !r.itemName.toLowerCase().includes(q) && !r.subLabel.toLowerCase().includes(q) && !r.categoryLabel.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [globalInventoryRows, thCatFilter, thStatusFilter, thOnlyCustom, thSearch]);

  const handleToggleAccountStatus = async (user, e) => {
    if (e) e.stopPropagation();
    if (!user || isSuperAdminUser(user) || !onToggleUserStatus) return;
    const nextIsActive = user.is_active === 0 ? 1 : 0;
    setTogglingUserId(user.id);
    try {
      const ok = await onToggleUserStatus(user.id, nextIsActive);
      if (ok && selectedMemberDetail && selectedMemberDetail.id === user.id) {
        setSelectedMemberDetail((prev) => (prev ? { ...prev, is_active: nextIsActive } : null));
      }
    } finally {
      setTogglingUserId(null);
    }
  };

  const handleEditPhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setEditProfileError('');
    try {
      const dataUrl = await readProfileImageFile(file);
      setEditMemberForm((prev) => ({ ...prev, profile_photo: dataUrl }));
    } catch (err) {
      setEditProfileError(err?.message || 'Failed to read selected profile image.');
    }
  };

  const isPurchaseMgrRecord = (u) => {
    const role = String(u?.role_title || '').toLowerCase();
    const cat = String(u?.role_category || '').toLowerCase();
    return (
      u?.id === 'USR-18' ||
      String(u?.unit_id || '').toUpperCase() === 'U-DEPT-PROC' ||
      role.includes('purchase manager') ||
      role.includes('procurement manager') ||
      cat.includes('procurement & purchase')
    );
  };

  // Sub-Godown Manager / In-Charge accounts are listed under their own sub-godown, not with Main Godown staff.
  const isSubGodownStaffRecord = (u) => {
    const role = String(u?.role_title || '').toLowerCase();
    const cat = String(u?.role_category || '').toLowerCase();
    return String(u?.unit_id || '').toUpperCase().startsWith('SG-') && (role.includes('sub-godown') || cat.includes('sub-godown'));
  };
  const subGodownNameById = new Map((subGodowns || []).map((g) => [g.id, g]));
  const subGodownStaffSort = (a, b) => {
    const ga = subGodownNameById.get(a.unit_id)?.name || a.unit_name || a.unit_id || '';
    const gb = subGodownNameById.get(b.unit_id)?.name || b.unit_name || b.unit_id || '';
    if (ga !== gb) return ga.localeCompare(gb);
    const ra = String(a.role_title || '').toLowerCase().includes('manager') ? 0 : 1;
    const rb = String(b.role_title || '').toLowerCase().includes('manager') ? 0 : 1;
    return ra - rb || String(a.full_name || '').localeCompare(String(b.full_name || ''));
  };

  // Every member belongs to exactly ONE role card, checked in this order (most senior first). Before,
  // each card had its own loose text match, so e.g. an Admin (CEO) whose title or category also
  // mentioned "in-charge" or "production" showed up under Godown In-Charge / Production Team too.
  const memberGroupOf = (u) => {
    const role = String(u?.role_title || '').toLowerCase();
    const cat = String(u?.role_category || '').toLowerCase();
    if (isSuperAdminUser(u)) return 'Super Admin';
    if (cat === 'admin' || role.includes('ceo') || (role.includes('admin') && !role.includes('super'))) return 'Admin';
    if (isPurchaseMgrRecord(u)) return 'Purchase Manager';
    if (isSubGodownStaffRecord(u)) return 'Sub-Godown Staff';
    if (u?.id === 'USR-19' || cat === 'production team' || role.includes('production')) return 'Production Team';
    if ((cat === 'godown manager' || role.includes('manager')) && !role.includes('director')) return 'Godown Manager';
    if (cat === 'in-charge' || cat === 'godown in-charge' || role.includes('in-charge')) return 'In-Charge';
    return 'Other';
  };
  const countInGroup = (category) => users.filter((u) => memberGroupOf(u) === category).length;

  // Accounts that look like the same person twice: same phone number (last 10 digits), or the same
  // name in the same role. The server refuses new duplicates; this surfaces any that already exist
  // so a Super Admin can keep one and remove the other.
  const duplicateAccountGroups = React.useMemo(() => {
    const phoneKeyOf = (p) => {
      const d = String(p || '').replace(/\D/g, '');
      return d.length >= 10 ? d.slice(-10) : d;
    };
    const buckets = new Map();
    const add = (key, u, why) => {
      if (!key) return;
      const b = buckets.get(key) || { why, members: new Map() };
      b.members.set(u.id, u);
      buckets.set(key, b);
    };
    for (const u of users || []) {
      const pk = phoneKeyOf(u.phone);
      if (pk.length >= 6) add(`phone:${pk}`, u, 'same phone number');
      const nk = `${String(u.full_name || '').trim().toLowerCase()}|${memberGroupOf(u)}`;
      if (String(u.full_name || '').trim()) add(`name:${nk}`, u, 'same name and role');
    }
    const seen = new Set();
    const groups = [];
    for (const b of buckets.values()) {
      if (b.members.size < 2) continue;
      const ids = [...b.members.keys()].sort().join(',');
      if (seen.has(ids)) continue;
      seen.add(ids);
      groups.push({ why: b.why, members: [...b.members.values()] });
    }
    return groups;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [users]);

  // Role directory cards: All Members, Super Admin, Admin, Purchase Manager, Production Team, Godown Managers, Godown In-Charge, Sub-Godown Staff
  const directoryGroups = [
    { title: 'All Members', category: 'ALL', count: users.length, icon: Users, color: 'bg-blue-50 text-blue-600' },
    { title: 'Super Admin', category: 'Super Admin', count: countInGroup('Super Admin'), icon: Crown, color: 'bg-amber-50 text-amber-600' },
    { title: 'Admin', category: 'Admin', count: countInGroup('Admin'), icon: Shield, color: 'bg-indigo-50 text-indigo-600' },
    { title: 'Purchase Manager', category: 'Purchase Manager', count: countInGroup('Purchase Manager'), icon: ShoppingCart, color: 'bg-sky-50 text-sky-700' },
    { title: 'Production Team', category: 'Production Team', count: countInGroup('Production Team'), icon: Package, color: 'bg-blue-50 text-blue-700' },
    { title: 'Godown Managers', category: 'Godown Manager', count: countInGroup('Godown Manager'), icon: Building2, color: 'bg-purple-50 text-purple-600' },
    { title: 'Godown In-Charge', category: 'In-Charge', count: countInGroup('In-Charge'), icon: UserCheck, color: 'bg-emerald-50 text-emerald-600' },
    { title: 'Sub-Godown Staff', category: 'Sub-Godown Staff', count: countInGroup('Sub-Godown Staff'), icon: Warehouse, color: 'bg-sky-50 text-sky-700' }
  ];

  // Filtered member list when drilled down into a Role Card (e.g. "All Members")
  const drilledUsers = React.useMemo(() => {
    if (!activeRoleGroup) return [];
    let base = users;
    const cat = activeRoleGroup.category === 'Manager' ? 'Godown Manager' : activeRoleGroup.category;
    if (cat !== 'ALL') base = users.filter((u) => memberGroupOf(u) === cat);
    if (cat === 'Sub-Godown Staff') base = [...base].sort(subGodownStaffSort);

    if (statusFilter === 'ACTIVE') {
      base = base.filter((u) => u.is_active !== 0 || isSuperAdminUser(u));
    } else if (statusFilter === 'DEACTIVATED') {
      base = base.filter((u) => u.is_active === 0 && !isSuperAdminUser(u));
    }

    if (!memberSearch.trim()) return base;
    const q = memberSearch.toLowerCase();
    return base.filter(
      (u) =>
        String(u.full_name || '').toLowerCase().includes(q) ||
        String(u.role_title || '').toLowerCase().includes(q) ||
        String(u.username || '').toLowerCase().includes(q) ||
        (u.place && u.place.toLowerCase().includes(q)) ||
        (u.unit_name && u.unit_name.toLowerCase().includes(q))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoleGroup, users, memberSearch, statusFilter, subGodowns]);

  const handleDownloadCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const headers = ['Full Name', 'Role Title', 'Account Status', 'Place / Location', 'Unit Name', 'Reports To', 'Phone', 'ID Card Type', 'ID Number (Masked)'];
    const rows = drilledUsers.map((u) => {
      const parsedId = parseStoredIdType(u.id_type, u.id_number);
      const formattedId = formatDisplayIdNumber(u.id_type, u.id_number) || '';
      return [
        u.full_name || '',
        u.role_title || '',
        u.is_active === 0 && !isSuperAdminUser(u) ? (accountStatusOf(u) === 'suspended' ? 'Suspended' : 'Deactivated') : 'Active',
        u.place || '',
        u.unit_name || '',
        u.reports_to_role || '',
        `${u.country_code || ''} ${u.phone || ''}`.trim(),
        parsedId.displayLabel || '',
        maskSensitiveIdentifier(formattedId, 4)
      ];
    });
    downloadCsvChunked(
      `nygra_${(activeRoleGroup?.title || 'members').toLowerCase().replace(/\s+/g, '_')}.csv`,
      headers,
      rows
    );
  };


  // Determine which users are shown as "Invited"
  const isInvitedMember = (u, idx) => {
    return false;
  };

  return (
    <div className="space-y-6">
      {/* Enterprise White Header Card with Clean 2-Tab Governance Workspace Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0 mt-0.5">
              <Shield className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-700 text-[11px] font-semibold uppercase tracking-wider">
                  <ShieldCheck className="w-3 h-3 text-[#0F3460]" />
                  {viewerIsSuperAdmin ? 'Super Admin Global Governance' : 'Administration Workspace'}
                </span>
                <span className="text-xs text-slate-500 font-medium">
                  {users.length} Users · {globalThStats.total} Monitored SKUs · {thresholdAuditLogs.length} Threshold Audits
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                User Management &amp; Critical Stock Governance
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-3xl leading-relaxed">
                Manage staff accounts, category-scoped critical stock permissions (RBAC), global SKU alert thresholds, and full threshold modification traceability.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenBroadcast}
              className="px-3.5 py-2 rounded-lg border border-slate-200/90 hover:border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <Megaphone className="w-3.5 h-3.5 text-slate-500" /> Broadcast
            </button>
            <button
              type="button"
              onClick={onOpenAddUser}
              className="px-3.5 py-2 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add New User
            </button>
          </div>
        </div>

        {/* Clean 2-Tab Governance Switcher */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAdminTab('users')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              adminTab === 'users'
                ? 'bg-[#0F3460] text-white shadow-2xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>User Directory &amp; RBAC Permissions</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${adminTab === 'users' ? 'bg-white/20 text-white' : 'bg-white text-slate-600'}`}>
              {users.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAdminTab('thresholds')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              adminTab === 'thresholds'
                ? 'bg-[#0F3460] text-white shadow-2xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Global Critical Stock Thresholds &amp; Audit</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${adminTab === 'thresholds' ? 'bg-rose-400/30 text-white' : 'bg-rose-50 text-rose-700 border border-rose-200'}`}>
              {globalThStats.critical} Crit
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAdminTab('permissions')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              adminTab === 'permissions'
                ? 'bg-[#0F3460] text-white shadow-2xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Granular User Permissions (Independent Matrix)</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${adminTab === 'permissions' ? 'bg-white/20 text-white' : 'bg-indigo-50 text-indigo-700 border border-indigo-200'}`}>
              {(userPermissions || []).filter((p) => p.override_enabled).length} Custom
            </span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          TAB 3: GRANULAR USER PERMISSIONS MATRIX (INDEPENDENT OF STANDARD RBAC)
         ===================================================================== */}
      {adminTab === 'permissions' && (
        <GranularPermissionsManager
          users={users}
          currentUser={currentUser}
          userPermissions={userPermissions}
          onRefreshPermissions={onRefreshPermissions}
        />
      )}

      {/* =====================================================================
          TAB 1: USER DIRECTORY & RBAC PERMISSIONS
         ===================================================================== */}
      {adminTab === 'users' && !activeRoleGroup && duplicateAccountGroups.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950" data-duplicate-accounts={duplicateAccountGroups.length}>
          <div className="flex items-center gap-2 font-bold text-[13px]">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Possible duplicate accounts ({duplicateAccountGroups.length})
          </div>
          <p className="mt-1 text-amber-900/90">
            These accounts look like the same person registered more than once. Keep one account per person and remove or
            deactivate the others. New duplicates are now refused when an account is created or edited.
          </p>
          <ul className="mt-2 space-y-1.5">
            {duplicateAccountGroups.map((g, i) => (
              <li key={i} className="rounded-lg bg-white/70 border border-amber-200 px-2.5 py-1.5" data-duplicate-group>
                <span className="font-semibold">{g.why}:</span>{' '}
                {g.members.map((m, j) => (
                  <span key={m.id}>
                    {j > 0 && ' · '}
                    {m.full_name} ({m.role_title || 'no role'}{m.username ? `, @${m.username}` : ''}
                    {m.is_active === 0 ? ', deactivated' : ''})
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}

      {adminTab === 'users' && !activeRoleGroup && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {directoryGroups.map((g, idx) => {
            const Icon = g.icon;
            return (
              <button
                key={idx}
                onClick={() => {
                  setActiveRoleGroup(g);
                  setMemberSearch('');
                }}
                className="text-left bg-white rounded-2xl border border-slate-200/90 p-5 transition-all hover:shadow-md hover:border-slate-300 cursor-pointer"
              >
                <div className="flex items-center gap-3 pb-3.5 border-b border-slate-100">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center ${g.color}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-bold text-slate-900">
                    {g.title}
                  </span>
                </div>
                <div className="pt-3 flex items-center justify-between text-xs text-slate-500">
                  <span>{g.count} members</span>
                  <span className="text-[10px] font-semibold text-slate-400">
                    {g.category === 'Super Admin'
                      ? 'Global Threshold Control'
                      : g.category === 'Purchase Manager'
                      ? 'Vendors, POs · Chem & Pack'
                      : g.category === 'Godown Manager' || g.category === 'In-Charge'
                      ? 'Assigned Category Limits'
                      : g.category === 'Admin'
                      ? 'Configurable RBAC'
                      : g.category === 'Sub-Godown Staff'
                      ? `Grouped by ${(subGodowns || []).length || ''} sub-godown${(subGodowns || []).length === 1 ? '' : 's'}`
                      : 'View Directory →'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* DRILL-DOWN PAGE WHEN CLICKING "ALL MEMBERS" (OR ANY ROLE CARD) */}
      {adminTab === 'users' && activeRoleGroup && (
        <div className="space-y-4">
          {/* "< Back to roles   All Members" header */}
          <div className="flex items-center gap-5 pt-1">
            <button
              onClick={() => setActiveRoleGroup(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Back to roles</span>
            </button>
            <h3 className="text-base font-bold text-slate-900">
              {activeRoleGroup.title}
            </h3>
          </div>

          {/* Search bar + Status Filter + Download List button row */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Search by name..."
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-4 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-800 focus:outline-none shadow-2xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-blue-800 focus:outline-none shadow-2xs cursor-pointer"
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active Accounts</option>
              <option value="DEACTIVATED">Deactivated Accounts</option>
            </select>
            {canExportCsv(currentUser) && (
              <button
                onClick={handleDownloadCsv}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center justify-center gap-2 shadow-2xs shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download List</span>
              </button>
            )}
          </div>

          {/* Stacked Full-Width Member Cards matching Screenshot */}
          <div className="space-y-3">
            {drilledUsers.map((u, idx) => {
              const isSgGroup = activeRoleGroup.category === 'Sub-Godown Staff';
              const sgHeader =
                isSgGroup && (idx === 0 || drilledUsers[idx - 1].unit_id !== u.unit_id) ? (
                  <div className="pt-2 flex items-center gap-2" data-sg-group={u.unit_id}>
                    <Warehouse className="w-4 h-4 text-sky-700" />
                    <span className="text-sm font-black text-slate-900">
                      {subGodownNameById.get(u.unit_id)?.name || u.unit_name || u.unit_id}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {subGodownNameById.get(u.unit_id)?.code || u.unit_id}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      · {drilledUsers.filter((x) => x.unit_id === u.unit_id).length} account(s)
                    </span>
                  </div>
                ) : null;
              const invited = isInvitedMember(u, idx);
              const wasResent = resentIds[u.id];
              const isSuperAdmin = isSuperAdminUser(u);
              const isActive = isSuperAdmin || u.is_active !== 0;
              const isBusy = togglingUserId === u.id;
              const memberPerms = getUserThresholdPermissions(u);
              return (
                <React.Fragment key={u.id}>
                {sgHeader}
                <div
                  key={u.id}
                  onClick={() => setSelectedMemberDetail(u)}
                  className={`bg-white rounded-2xl border px-5 py-4 shadow-2xs hover:shadow-sm transition-all flex items-center justify-between gap-4 cursor-pointer ${
                    !isActive ? 'border-slate-200 bg-slate-50/70 opacity-80' : 'border-slate-200/90'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    {/* Avatar Circle with optional yellow "!" badge for Invited users */}
                    <div className="relative shrink-0">
                      <UserAvatar
                        src={u.profile_photo}
                        name={u.full_name}
                        sizeClass="w-10 h-10"
                        textClass="text-xs"
                        imgClassName={!isActive ? 'grayscale' : ''}
                        fallbackClassName={
                          !isActive
                            ? 'bg-slate-100 text-slate-500 border border-slate-200'
                            : 'bg-blue-50 text-blue-900 border border-blue-100'
                        }
                      />
                      {invited && (
                        <span
                          title="Invitation Pending"
                          className="w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] font-extrabold flex items-center justify-center absolute -bottom-0.5 -right-0.5 ring-2 ring-white"
                        >
                          !
                        </span>
                      )}
                    </div>

                    {/* Member Name + Status Badge + RBAC Threshold Scope Pill + Role Title */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-sm font-bold ${!isActive ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
                          {u.full_name}
                        </span>
                        {!isSuperAdmin && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border leading-none ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-300'
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                            {isActive ? 'Active' : accountStatusOf(u) === 'suspended' ? 'Suspended' : 'Deactivated'}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border leading-none ${
                            memberPerms.isGlobal
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              : memberPerms.canEditAny
                              ? 'bg-sky-50 text-sky-800 border-sky-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                          title="Critical Stock Threshold RBAC Permission Scope"
                        >
                          <Sliders className="w-2.5 h-2.5" />
                          <span>{memberPerms.scopeLabel}</span>
                        </span>
                        {invited && (
                          <span className="px-2 py-0.5 rounded-full border border-amber-300 bg-amber-50 text-amber-600 text-[10px] font-semibold leading-none">
                            Invited
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-medium text-blue-600 mt-0.5">
                        {u.role_title}
                        {u.reports_to_role ? ` • Reports to: ${u.reports_to_role}` : ''}
                      </div>
                      {u.place && (
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {u.place} ({u.unit_name})
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Side Actions: Activate / Deactivate (Strictly Omitted for Super Admin Accounts) */}
                  <div className="flex items-center gap-2 shrink-0">
                    {!isSuperAdmin && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={(e) => handleToggleAccountStatus(u, e)}
                        className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          isActive
                            ? 'border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-200 text-slate-700 hover:text-amber-800'
                            : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                        }`}
                        title={isActive ? 'Deactivate this account' : 'Activate this account'}
                      >
                        <Power className="w-3 h-3" />
                        <span>{isBusy ? 'Updating...' : isActive ? 'Deactivate' : 'Activate'}</span>
                      </button>
                    )}

                    {invited && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setResentIds({ ...resentIds, [u.id]: true });
                        }}
                        className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 shrink-0 transition-colors cursor-pointer"
                      >
                        {wasResent ? 'Invite Sent ✓' : 'Resend Invite'}
                      </button>
                    )}
                  </div>
                </div>
                </React.Fragment>
              );
            })}
            {activeRoleGroup.category === 'Sub-Godown Staff' &&
              (subGodowns || [])
                .filter((g) => !drilledUsers.some((u) => u.unit_id === g.id))
                .map((g) => (
                  <div key={`empty-${g.id}`} className="pt-2" data-sg-group={g.id}>
                    <div className="flex items-center gap-2">
                      <Warehouse className="w-4 h-4 text-slate-400" />
                      <span className="text-sm font-black text-slate-700">{g.name}</span>
                      <span className="text-[11px] font-mono text-slate-400">{g.code}</span>
                    </div>
                    <div className="mt-1.5 px-5 py-3 rounded-2xl border border-dashed border-slate-200 text-[11px] text-slate-400">
                      {memberSearch.trim() || statusFilter !== 'ALL'
                        ? 'No matching accounts here.'
                        : 'No Manager or In-Charge account yet. Add one from Sub-Godowns > Manage Staff.'}
                    </div>
                  </div>
                ))}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: GLOBAL CRITICAL STOCK THRESHOLDS & AUDIT TRAIL (SUPER ADMIN)
         ===================================================================== */}
      {adminTab === 'thresholds' && (
        <div className="space-y-5">
          {thresholdNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{thresholdNotice}</span>
              </div>
              <button type="button" onClick={() => setThresholdNotice('')} className="text-emerald-700 font-bold cursor-pointer">✕</button>
            </div>
          )}

          {/* 4 Global Health Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Monitored SKUs</div>
              <div className="text-2xl font-black text-slate-900 mt-1">{globalThStats.total} SKUs</div>
              <div className="text-[11px] text-slate-500 mt-1">
                {globalThStats.fgCount} FG · {globalThStats.chCount} Chem · {globalThStats.pkCount} Pack
              </div>
            </div>
            <div
              onClick={() => setThStatusFilter(thStatusFilter === 'Critical' ? 'ALL' : 'Critical')}
              className="bg-white rounded-2xl border border-rose-200 p-4 shadow-2xs cursor-pointer hover:bg-rose-50/40 transition-colors"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600">Critical Alerts</div>
              <div className="text-2xl font-black text-rose-600 mt-1">{globalThStats.critical} SKUs</div>
              <div className="text-[11px] text-rose-700/80 mt-1">At or below Critical limit</div>
            </div>
            <div
              onClick={() => setThStatusFilter(thStatusFilter === 'Low Stock' ? 'ALL' : 'Low Stock')}
              className="bg-white rounded-2xl border border-amber-200 p-4 shadow-2xs cursor-pointer hover:bg-amber-50/40 transition-colors"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Low Stock Watch</div>
              <div className="text-2xl font-black text-amber-700 mt-1">{globalThStats.low} SKUs</div>
              <div className="text-[11px] text-amber-800/80 mt-1">Between Critical &amp; Healthy limit</div>
            </div>
            <div
              onClick={() => setThStatusFilter(thStatusFilter === 'Healthy' ? 'ALL' : 'Healthy')}
              className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs cursor-pointer hover:bg-emerald-50/40 transition-colors"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Healthy Inventory</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">{globalThStats.healthy} SKUs</div>
              <div className="text-[11px] text-slate-500 mt-1">
                {globalThStats.custom} custom overrides persisted
              </div>
            </div>
          </div>

          {/* Global Critical Thresholds Control Register */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Global Inventory Critical &amp; Healthy Threshold Matrix
                </h3>
                <p className="text-xs text-slate-500">
                  {viewerIsSuperAdmin
                    ? 'Super Admin retains global authority to configure and override critical limits across Finished Goods, Chemicals RM, and Packing RM.'
                    : `Your access scope: ${viewerPerms.scopeLabel}`}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-semibold border ${
                  viewerPerms.isGlobal
                    ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                    : viewerPerms.canEditAny
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{viewerPerms.scopeLabel}</span>
              </span>
            </div>

            {/* Filter Toolbar */}
            <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'ALL', label: `All (${globalThStats.total})` },
                  { key: 'fg', label: `Finished Goods (${globalThStats.fgCount})` },
                  { key: 'ch', label: `Chemicals RM (${globalThStats.chCount})` },
                  { key: 'pk', label: `Packing RM (${globalThStats.pkCount})` }
                ].map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setThCatFilter(c.key)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      thCatFilter === c.key
                        ? 'bg-[#0F3460] text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={thSearch}
                    onChange={(e) => setThSearch(e.target.value)}
                    placeholder="Search any SKU or brand..."
                    className="w-56 rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-[#0F3460] focus:outline-none"
                  />
                </div>
                <select
                  value={thStatusFilter}
                  onChange={(e) => setThStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Critical">Critical ({globalThStats.critical})</option>
                  <option value="Low Stock">Low Stock ({globalThStats.low})</option>
                  <option value="Healthy">Healthy ({globalThStats.healthy})</option>
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 cursor-pointer select-none px-2">
                  <input
                    type="checkbox"
                    checked={thOnlyCustom}
                    onChange={(e) => setThOnlyCustom(e.target.checked)}
                    className="rounded border-slate-300 text-[#0F3460]"
                  />
                  <span>Custom Only ({globalThStats.custom})</span>
                </label>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[440px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 z-10">
                  <tr>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">SKU / Material Name</th>
                    <th className="py-3 px-4 text-right">Current Stock</th>
                    <th className="py-3 px-4 text-right">Critical Limit</th>
                    <th className="py-3 px-4 text-right">Healthy Threshold</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredGlobalRows.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-10 text-center text-slate-400">
                        No SKUs matching the selected category or status filter.
                      </td>
                    </tr>
                  ) : (
                    filteredGlobalRows.map((row) => {
                      const canEditRow = viewerPerms.canEditCategory(row.category);
                      const catPill =
                        row.category === 'fg'
                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                          : row.category === 'ch'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-teal-50 text-teal-700 border-teal-200';
                      return (
                        <tr key={row.key} className="hover:bg-slate-50/80">
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${catPill}`}>
                              {row.categoryLabel}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-bold text-slate-900">{row.itemName}</div>
                            <div className="text-[10px] text-slate-400">
                              {row.subLabel}
                              {row.isCustom && row.updatedBy ? ` • Set by ${row.updatedBy}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                            {fmtNum(row.stock)} {row.uom}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-rose-700">
                            ≤ {fmtNum(row.criticalLimit)} {row.uom}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-emerald-700">
                            &gt; {fmtNum(row.reorderLimit)} {row.uom}
                            {row.isCustom && (
                              <span className="ml-1.5 px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-sans text-[9px] font-bold">
                                Custom
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${getStatusBadgeClasses(row.status)}`}>
                              {row.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {canEditRow && onSaveStockThreshold ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setThresholdModalItem({
                                    category: row.category,
                                    itemName: row.itemName,
                                    uom: row.uom,
                                    currentStock: row.stock,
                                    criticalLimit: row.criticalLimit,
                                    reorderLimit: row.reorderLimit,
                                    currentStatus: row.status,
                                    isCustom: row.isCustom
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-[#0F3460] hover:text-white hover:border-[#0F3460] text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Sliders className="w-3 h-3" />
                                <span>Set Limit</span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                                <Lock className="w-3 h-3" /> Locked
                              </span>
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

          {/* Embedded Dedicated Critical Stock Limit Audit Trail */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Critical Stock Limit Audit Trail ({thresholdAuditLogs.length} Recorded Edits)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Immutable record of every threshold edit by Super Admins, Managers, and In-Charges.
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-4">Category &amp; SKU</th>
                    <th className="py-2.5 px-4">Critical Limit</th>
                    <th className="py-2.5 px-4">Healthy Limit</th>
                    <th className="py-2.5 px-4">Status Shift</th>
                    <th className="py-2.5 px-4">Modified By</th>
                    <th className="py-2.5 px-4">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {thresholdAuditLogs.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-8 text-center text-slate-400">
                        No threshold modifications recorded yet.
                      </td>
                    </tr>
                  ) : (
                    thresholdAuditLogs.slice(0, 30).map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          <div>{entry.created_at}</div>
                          <div className="text-[10px] text-slate-400">{entry.id}</div>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-bold text-slate-900">{entry.item_name}</div>
                          <div className="text-[10px] text-slate-500">{entry.category_label}</div>
                        </td>
                        <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                          <span className="text-slate-400 line-through">{entry.old_critical_limit}</span>
                          <span className="mx-1 text-slate-400">→</span>
                          <span className="font-bold text-rose-700">{entry.new_critical_limit} {entry.uom}</span>
                        </td>
                        <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                          <span className="text-slate-400 line-through">{entry.old_reorder_limit}</span>
                          <span className="mx-1 text-slate-400">→</span>
                          <span className="font-bold text-emerald-700">{entry.new_reorder_limit} {entry.uom}</span>
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${getStatusBadgeClasses(entry.old_status)}`}>
                            {entry.old_status || 'Healthy'}
                          </span>
                          <span className="mx-1 text-slate-400">→</span>
                          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${getStatusBadgeClasses(entry.new_status)}`}>
                            {entry.new_status || 'Healthy'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-bold text-slate-900">{entry.modified_by_name}</div>
                          <div className="text-[10px] text-slate-500">
                            {entry.modified_by_role} · <span className="font-semibold text-indigo-700">{entry.modified_by_scope}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 max-w-xs">{entry.reason || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* USER DETAILS MODAL WHEN CLICKING A PERSON PROFILE — EXACT MATCH TO UPLOADED SCREENSHOT */}
      {selectedMemberDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-[440px] p-6 space-y-4 max-h-[90dvh] overflow-y-auto">
            {/* Top Header: User Details + Subtitle + Close X */}
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">User Details</h3>
                <p className="text-xs text-slate-400 mt-0.5">Full profile information.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedMemberDetail(null);
                  setIsEditingMember(false);
                  setViewingDocumentFor(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!isEditingMember ? (
              <>
                {/* Avatar + Name + Role + Blue Phone + Location */}
                <div className="flex items-center gap-4 pt-1">
                  <UserAvatar
                    src={selectedMemberDetail.profile_photo}
                    name={selectedMemberDetail.full_name}
                    sizeClass="w-16 h-16"
                    textClass="text-lg"
                    fallbackClassName="bg-slate-100 text-slate-800 border border-slate-200"
                  />

                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-base font-bold text-slate-900 truncate">
                        {selectedMemberDetail.full_name}
                      </h4>
                      {!isSuperAdminUser(selectedMemberDetail) && (
                        <span
                          data-account-status={accountStatusOf(selectedMemberDetail)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border leading-none ${
                            accountStatusOf(selectedMemberDetail) === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : accountStatusOf(selectedMemberDetail) === 'suspended'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-slate-100 text-slate-600 border-slate-300'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              accountStatusOf(selectedMemberDetail) === 'active'
                                ? 'bg-emerald-500'
                                : accountStatusOf(selectedMemberDetail) === 'suspended'
                                ? 'bg-rose-500'
                                : 'bg-slate-400'
                            }`}
                          />
                          {ACCOUNT_STATUS_LABELS[accountStatusOf(selectedMemberDetail)]}
                        </span>
                      )}
                      {viewingOtherSuperAdmin && (
                        <span
                          data-peer-protected-badge
                          title="Protected: Peer Super Admin accounts cannot be edited"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border leading-none bg-amber-50 text-amber-800 border-amber-200"
                        >
                          <Lock className="w-3 h-3" /> Protected
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {selectedMemberDetail.role_title}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-medium text-blue-600">
                        91{String(selectedMemberDetail.phone || '').replace(/^\+?91\s*/, '')}
                      </span>
                      {selectedMemberDetail.username && (
                        <span className="font-mono text-[11px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                          @{selectedMemberDetail.username}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {selectedMemberDetail.place || 'Calicut'}
                    </p>
                  </div>
                </div>

                {editProfileNotice && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{editProfileNotice}</span>
                  </div>
                )}

                {/* Account & organisation details (fields shared with Create / Edit User) */}
                <div className="rounded-xl bg-slate-50/70 px-4 py-3 space-y-1.5" data-account-details>
                  <div className="text-xs font-bold text-slate-800 mb-1">Account &amp; Organisation</div>
                  {[
                    ['Email', selectedMemberDetail.email],
                    ['Employee ID', selectedMemberDetail.employee_id],
                    ['Role Category', selectedMemberDetail.role_category],
                    ['Unit / Location', selectedMemberDetail.unit_name || selectedMemberDetail.unit_id],
                    ['Reports To', selectedMemberDetail.reports_to_role],
                    ['Language', selectedMemberDetail.language],
                    ['Status Reason', accountStatusOf(selectedMemberDetail) !== 'active' ? selectedMemberDetail.status_reason : ''],
                    ['Sign-in', Number(selectedMemberDetail.must_change_password) === 1 ? 'Must set a new password at next sign-in' : '']
                  ]
                    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
                    .map(([k, v]) => (
                      <div key={k} className="grid grid-cols-[110px_1fr] gap-2 text-xs">
                        <span className="text-slate-500">{k}:</span>
                        <span className="text-slate-800 font-medium break-words">{String(v)}</span>
                      </div>
                    ))}
                </div>

                {/* Critical Stock Threshold RBAC Permissions Summary Box */}
                {(() => {
                  const detailPerms = getUserThresholdPermissions(selectedMemberDetail);
                  return (
                    <div className="rounded-xl bg-slate-50/90 border border-slate-200/80 px-4 py-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
                          <Sliders className="w-3.5 h-3.5 text-[#0F3460]" />
                          Critical Stock Threshold RBAC
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            detailPerms.isGlobal
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              : detailPerms.canEditAny
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {detailPerms.canEditAny ? 'Edit Enabled' : 'Read-Only'}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-700">{detailPerms.scopeLabel}</div>
                      <p className="text-[11px] text-slate-500">
                        {detailPerms.isGlobal
                          ? 'Full global authority to configure and audit critical stock limits across Finished Goods, Chemicals RM, and Packing RM.'
                          : detailPerms.canEditAny
                          ? 'Authorized to filter, view, and adjust critical stock thresholds solely within assigned inventory categories. All edits are logged.'
                          : 'Can view and filter Critical vs. Healthy stock status across modules; cannot modify threshold limits.'}
                      </p>
                    </div>
                  );
                })()}

                {/* Education Box */}
                <div className="rounded-xl bg-slate-50/70 px-4 py-3 space-y-1">
                  <div className="text-xs font-bold text-slate-800">Education</div>
                  {(selectedMemberDetail.secular_edu || selectedMemberDetail.other_edu) && (
                    <div className="text-xs text-slate-600">
                      {[selectedMemberDetail.secular_edu, selectedMemberDetail.other_edu]
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                  )}
                </div>

                {/* Bank Details Box */}
                <div className="rounded-xl bg-slate-50/70 px-4 py-3.5 space-y-2">
                  <div className="text-xs font-bold text-slate-800 mb-1">Bank Details</div>
                  <div className="grid grid-cols-2 text-xs">
                    <span className="text-slate-500">Bank:</span>
                    <span className="text-slate-700 font-medium">
                      {selectedMemberDetail.bank_name || '-'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 text-xs">
                    <span className="text-slate-500">Account:</span>
                    <span className="text-slate-700 font-medium">
                      {selectedMemberDetail.bank_account_no || '-'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 text-xs">
                    <span className="text-slate-500">IFSC:</span>
                    <span className="text-slate-700 font-medium">
                      {selectedMemberDetail.bank_ifsc || '-'}
                    </span>
                  </div>
                </div>

                {/* Identification Box */}
                {(() => {
                  const parsedMemberId = parseStoredIdType(
                    selectedMemberDetail.id_type,
                    selectedMemberDetail.id_number
                  );
                  const formattedMemberIdNo = formatDisplayIdNumber(
                    selectedMemberDetail.id_type,
                    selectedMemberDetail.id_number
                  );
                  return (
                    <div className="rounded-xl bg-slate-50/70 px-4 py-3.5 space-y-1.5">
                      <div className="text-xs font-bold text-slate-800 mb-1">Identification</div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">ID Card Type:</span>
                        <span className="text-slate-900 font-semibold">
                          {parsedMemberId.displayLabel || 'Not Specified'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">ID Number:</span>
                        <span className="text-slate-900 font-mono font-medium">
                          {formattedMemberIdNo || 'Not Provided'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 pt-0.5">ID Document:</div>
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setViewingDocumentFor(
                              viewingDocumentFor ? null : selectedMemberDetail
                            )
                          }
                          className="text-xs font-medium text-blue-600 underline hover:text-blue-800 cursor-pointer"
                        >
                          {viewingDocumentFor ? 'Hide Document' : 'View Document'}
                        </button>
                      </div>
                      {viewingDocumentFor && (
                        <div className="mt-2 p-3 rounded-xl bg-white border border-slate-200 text-xs space-y-1.5">
                          <div className="font-bold text-slate-800">
                            {parsedMemberId.displayLabel
                              ? `NYGRA Verified ${parsedMemberId.displayLabel}`
                              : 'NYGRA Verified Government ID Card'}
                          </div>
                          <div className="text-slate-500">
                            Holder: <strong>{selectedMemberDetail.full_name}</strong>
                          </div>
                          <div className="font-mono text-slate-700">
                            ID #: {formattedMemberIdNo || 'Not Provided'}
                          </div>
                          {selectedMemberDetail.id_document_url && (
                            <img
                              src={selectedMemberDetail.id_document_url}
                              alt={`${parsedMemberId.displayLabel || 'ID'} Copy`}
                              className="w-full max-h-44 object-contain rounded-lg border border-slate-200 bg-slate-50 mt-1"
                            />
                          )}
                          <div className="text-[11px] text-emerald-700 font-semibold">
                            ✓ Verified by HR &amp; Administration
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {viewingOtherSuperAdmin && <SuperAdminRoleLockNotice />}

                {viewerIsSuperAdmin && <UserChangeHistory userId={selectedMemberDetail.id} />}

                {/* Bottom Action Buttons: Activate/Deactivate (Non-Super-Admin Only) + Edit Profile & Delete User */}
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  {!isSuperAdminUser(selectedMemberDetail) && viewerIsSuperAdmin && (
                    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2" data-account-status-panel>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                        <Power className="w-3.5 h-3.5 text-[#0F3460]" />
                        Account Status
                      </div>
                      <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Account status">
                        {['active', 'inactive', 'suspended'].map((st) => {
                          const current = accountStatusOf(selectedMemberDetail);
                          const chosen = (statusDraft.status || current) === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              role="radio"
                              aria-checked={chosen}
                              data-status-option={st}
                              onClick={() => setStatusDraft((p) => ({ ...p, status: st, error: '', notice: '' }))}
                              className={`py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                                chosen
                                  ? st === 'active'
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : st === 'suspended'
                                    ? 'bg-rose-600 border-rose-600 text-white'
                                    : 'bg-slate-700 border-slate-700 text-white'
                                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {ACCOUNT_STATUS_LABELS[st]}
                              {current === st ? ' (current)' : ''}
                            </button>
                          );
                        })}
                      </div>
                      {statusDraft.status && statusDraft.status !== accountStatusOf(selectedMemberDetail) && (
                        <>
                          {statusDraft.status !== 'active' && (
                            <input
                              type="text"
                              data-status-reason
                              maxLength={500}
                              value={statusDraft.reason}
                              onChange={(e) => setStatusDraft((p) => ({ ...p, reason: e.target.value, error: '' }))}
                              placeholder={statusDraft.status === 'suspended' ? 'Reason for suspension (required)' : 'Reason (optional)'}
                              className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                            />
                          )}
                          <button
                            type="button"
                            data-status-apply
                            disabled={statusDraft.busy}
                            onClick={handleApplyStatus}
                            className="w-full py-2 rounded-lg bg-[#0F3460] hover:bg-[#143d73] disabled:opacity-50 text-[11px] font-bold text-white cursor-pointer"
                          >
                            {statusDraft.busy ? 'Updating…' : `Set account to ${ACCOUNT_STATUS_LABELS[statusDraft.status]}`}
                          </button>
                          {statusDraft.status !== 'active' && (
                            <p className="text-[10px] text-slate-500">The person is signed out at once and cannot sign in until the account is set to Active.</p>
                          )}
                        </>
                      )}
                      {statusDraft.error && <p className="text-[11px] font-semibold text-rose-700">{statusDraft.error}</p>}
                      {statusDraft.notice && <p className="text-[11px] font-semibold text-emerald-700">{statusDraft.notice}</p>}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const initPerms = getUserThresholdPermissions(selectedMemberDetail);
                        const defaultScope = isSuperAdminUser(selectedMemberDetail)
                          ? 'GLOBAL'
                          : selectedMemberDetail.threshold_scope ||
                            (initPerms.allowedCategories.length > 0 ? initPerms.allowedCategories.join(',') : 'ALL_READ');
                        const defaultCanEdit = isSuperAdminUser(selectedMemberDetail)
                          ? 1
                          : selectedMemberDetail.can_edit_thresholds !== undefined && selectedMemberDetail.can_edit_thresholds !== null
                          ? Number(selectedMemberDetail.can_edit_thresholds)
                          : initPerms.canEditAny
                          ? 1
                          : 0;
                        const parsedEditInitId = parseStoredIdType(
                          selectedMemberDetail.id_type,
                          selectedMemberDetail.id_number
                        );
                        setEditMemberForm({
                          ...selectedMemberDetail,
                          username: selectedMemberDetail.username || '',
                          new_password: '',
                          confirm_password: '',
                          current_password: '',
                          threshold_scope: defaultScope,
                          can_edit_thresholds: defaultCanEdit,
                          id_type: parsedEditInitId.selectedType,
                          id_other_label: parsedEditInitId.customLabel,
                          id_number: formatDisplayIdNumber(
                            selectedMemberDetail.id_type,
                            selectedMemberDetail.id_number
                          )
                        });
                        setEditProfileError('');
                        setEditProfileNotice('');
                        setShowNewPwd(false);
                        setShowConfirmPwd(false);
                        setIsEditingMember(true);
                      }}
                      disabled={viewingOtherSuperAdmin}
                      aria-disabled={viewingOtherSuperAdmin || undefined}
                      data-edit-profile-button
                      title={viewingOtherSuperAdmin ? 'Protected: Peer Super Admin accounts cannot be edited' : undefined}
                      className="py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 transition-colors cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5"
                    >
                      {viewingOtherSuperAdmin && <Lock className="w-3.5 h-3.5" />}
                      {viewingOtherSuperAdmin ? 'Edit Profile (Protected)' : 'Edit Profile'}
                    </button>
                    {!isSuperAdminUser(selectedMemberDetail) && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (
                              !window.confirm(
                                `Permanently delete user "${selectedMemberDetail.full_name}" (${selectedMemberDetail.role_title})?`
                              )
                            ) {
                              return;
                            }
                            if (onDeleteUser) {
                              try {
                                const res = await onDeleteUser(selectedMemberDetail.id);
                                if (res && (res.ok === false || res.error)) {
                                  setEditProfileError(res.error || 'Failed to delete user.');
                                  return;
                                }
                              } catch (err) {
                                setEditProfileError(err?.message || 'Failed to delete user.');
                                return;
                              }
                            }
                            setSelectedMemberDetail(null);
                          }}
                          className="py-2.5 px-4 rounded-xl bg-[#DC2626] hover:bg-red-700 text-xs font-bold text-white transition-colors cursor-pointer"
                        >
                          Delete User
                        </button>
                      )}
                    {viewerIsSuperAdmin &&
                      isSuperAdminUser(selectedMemberDetail) &&
                      selectedMemberDetail.id !== currentUser?.id && (
                        <button
                          type="button"
                          data-action="request-admin-deletion"
                          onClick={() => setAdminDeletionPanel({ reason: '', busy: false })}
                          className="py-2.5 px-4 rounded-xl border border-red-300 bg-white hover:bg-red-50 text-xs font-bold text-red-700 transition-colors cursor-pointer"
                        >
                          Request Deletion
                        </button>
                      )}
                  </div>

                  {adminDeletionPanel && isSuperAdminUser(selectedMemberDetail) && (
                    <div className="mt-4 rounded-2xl border border-red-200 bg-red-50/60 p-4 space-y-2.5" data-admin-deletion-panel>
                      <div className="text-xs font-black text-red-900">
                        Request deletion of Super Admin "{selectedMemberDetail.full_name}"
                      </div>
                      <p className="text-[11px] leading-relaxed text-red-900/80">
                        A Super Admin cannot be deleted directly. {selectedMemberDetail.full_name} will be asked to
                        approve with their own password; the request expires after 48 hours if they do not answer.
                      </p>
                      <textarea
                        rows={2}
                        maxLength={500}
                        placeholder="Reason (optional, shown to them)"
                        value={adminDeletionPanel.reason}
                        onChange={(e) => setAdminDeletionPanel((p) => ({ ...p, reason: e.target.value }))}
                        data-field="admin-deletion-reason"
                        className="w-full rounded-xl border border-red-200 bg-white p-2.5 text-xs"
                      />
                      {adminDeletionPanel.error && (
                        <div className="p-2.5 rounded-xl bg-rose-100 border border-rose-200 text-rose-800 text-xs font-semibold" data-admin-deletion-error>
                          {adminDeletionPanel.error}
                        </div>
                      )}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setAdminDeletionPanel(null)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={adminDeletionPanel.busy}
                          data-action="send-admin-deletion-request"
                          onClick={async () => {
                            if (adminDeletionInFlight.current) return; // double-click guard
                            adminDeletionInFlight.current = true;
                            setEditProfileError('');
                            setEditProfileNotice('');
                            setAdminDeletionPanel((p) => ({ ...p, busy: true, error: '' }));
                            try {
                              const { ok, json } = await sendAdminDeletionRequest(
                                selectedMemberDetail.id,
                                adminDeletionPanel.reason.trim()
                              );
                              if (ok) {
                                setEditProfileNotice(
                                  json?.message ||
                                    `A deletion confirmation request has been sent to ${selectedMemberDetail.full_name}.`
                                );
                                setAdminDeletionPanel(null);
                              } else {
                                setAdminDeletionPanel((p) =>
                                  p ? { ...p, busy: false, error: json?.error || 'Could not send the deletion request.' } : p
                                );
                              }
                            } finally {
                              adminDeletionInFlight.current = false;
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-red-700 disabled:opacity-50 text-xs font-black text-white cursor-pointer"
                        >
                          {adminDeletionPanel.busy ? 'Sending…' : 'Send Deletion Request'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ------------------------------------------------------------------
                      SUPER ADMIN — SIGN-IN PASSWORD
                      Only the Super Admin sees this, and only in User Management. Viewing a
                      password is written to the audit log, which is why the panel says so
                      plainly rather than hiding it.
                     ------------------------------------------------------------------ */}
                  {viewerIsSuperAdmin && (
                    <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <KeyRound className="w-4 h-4 text-amber-700" />
                        <h4 className="text-xs font-black uppercase tracking-wider text-amber-900">
                          Sign-in Password — Super Admin Only
                        </h4>
                      </div>

                      <p className="text-[11px] leading-relaxed text-amber-900/80 mb-3">
                        You can read this member&apos;s current password and set a new one. Every view is
                        recorded in the system log against your name. Staff should be told their password
                        is visible to the MD, so that nobody reuses a personal password here.
                      </p>

                      <div className="flex flex-wrap items-center gap-2 mb-3">
                        <button
                          type="button"
                          onClick={handleRevealPassword}
                          disabled={credentialState.loading}
                          className="py-2 px-3 rounded-xl bg-[#0F3460] hover:bg-[#143d73] disabled:opacity-50 text-[11px] font-bold text-white transition-colors cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {credentialState.loading ? 'Working…' : 'Show current password'}
                        </button>
                        {credentialState.visible && credentialState.password && (
                          <>
                            <code className="py-2 px-3 rounded-xl bg-white border border-amber-300 text-[12px] font-mono font-bold text-slate-900 select-all">
                              {credentialState.password}
                            </code>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(credentialState.password).catch(() => {});
                                setCredentialState((p) => ({ ...p, notice: 'Copied. This view is in the audit log.' }));
                              }}
                              className="py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 transition-colors cursor-pointer"
                            >
                              Copy
                            </button>
                            <button
                              type="button"
                              onClick={() => setCredentialState((p) => ({ ...p, visible: false, password: '' }))}
                              className="py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                            >
                              <EyeOff className="w-3.5 h-3.5" />
                              Hide
                            </button>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isOwnAccountSelected && (
                          <input
                            type="password"
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            value={currentPasswordDraft}
                            onChange={(e) => setCurrentPasswordDraft(e.target.value)}
                            placeholder="Your current password"
                            autoComplete="current-password"
                            aria-label="Your current password"
                            className="py-2 px-3 rounded-xl border border-slate-300 bg-white text-[12px] font-medium text-slate-900 w-56 focus:outline-none focus:ring-2 focus:ring-[#0F3460]/30"
                          />
                        )}
                        <div className="relative">
                          <PasswordInput
                            visible={showPasswordDraft}
                            onVisibleChange={setShowPasswordDraft}
                            value={newPasswordDraft}
                            onChange={(e) => setNewPasswordDraft(e.target.value)}
                            placeholder="Set a new password"
                            autoComplete="new-password"
                            inputClassName="py-2 pl-3 pr-9 rounded-xl border border-slate-300 bg-white text-[12px] font-medium text-slate-900 w-56 focus:outline-none focus:ring-2 focus:ring-[#0F3460]/30"
                            buttonClassName="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleSetPassword}
                          disabled={
                            credentialState.loading || newPasswordDraft.length < 6 || (isOwnAccountSelected && !currentPasswordDraft)
                          }
                          className="py-2 px-3 rounded-xl bg-[#0F3460] hover:bg-[#143d73] disabled:opacity-40 text-[11px] font-bold text-white transition-colors cursor-pointer"
                        >
                          Set password
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            // 16 characters from a set with no look-alike glyphs (no O/0, l/1/I),
                            // so a password read off this screen can be typed correctly first time.
                            const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#%*+=?';
                            const bytes = new Uint32Array(16);
                            (window.crypto || window.msCrypto).getRandomValues(bytes);
                            setNewPasswordDraft(Array.from(bytes, (b) => alphabet[b % alphabet.length]).join(''));
                            setShowPasswordDraft(true);
                          }}
                          className="py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 transition-colors cursor-pointer"
                        >
                          Generate strong
                        </button>
                      </div>

                      {credentialState.storedAt && credentialState.visible && (
                        <p className="mt-2 text-[10px] text-slate-500">
                          Stored {new Date(credentialState.storedAt).toLocaleString()}
                        </p>
                      )}
                      {credentialState.error && (
                        <p className="mt-2 text-[11px] font-semibold text-red-700 inline-flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" />
                          <span>{credentialState.error}</span>
                        </p>
                      )}
                      {credentialState.notice && !credentialState.error && (
                        <p className="mt-2 text-[11px] font-semibold text-emerald-800 inline-flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 mt-px shrink-0" />
                          <span>{credentialState.notice}</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* Inline Edit Profile Form inside the same User Details Modal */
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setEditProfileError('');
                  const newPwd = String(editMemberForm?.new_password || '');
                  const confirmPwd = String(editMemberForm?.confirm_password || '');
                  if (newPwd.length > 0 || confirmPwd.length > 0) {
                    if (newPwd.length < 6) {
                      setEditProfileError('New password must be at least 6 characters long.');
                      return;
                    }
                    if (newPwd !== confirmPwd) {
                      setEditProfileError('New password and confirmation password do not match.');
                      return;
                    }
                    // The server requires the current password when you change your OWN password.
                    if (editMemberForm?.id === currentUser?.id && !String(editMemberForm?.current_password || '')) {
                      setEditProfileError('Enter your current password to change your own password.');
                      return;
                    }
                  }
                  if (onUpdateUser && editMemberForm) {
                    const sharedProblem = userFormProblem(editMemberForm, { mode: 'edit' });
                    if (sharedProblem) {
                      setEditProfileError(sharedProblem);
                      return;
                    }
                    const editIdValidation = validateIdProof(
                      editMemberForm.id_type,
                      editMemberForm.id_number,
                      editMemberForm.id_other_label
                    );
                    if (!editIdValidation.valid) {
                      setEditProfileError(editIdValidation.error);
                      return;
                    }
                    const memberRuleError = memberRules.validate(editMemberForm, editMemberForm.custom_fields || {});
                    if (memberRuleError) {
                      setEditProfileError(memberRuleError);
                      return;
                    }
                    setSavingProfile(true);
                    try {
                      const { confirm_password, id_other_label, current_password, ...rest } = editMemberForm;
                      const isOwnPwdChange = newPwd.length > 0 && editMemberForm.id === currentUser?.id;
                      const payload = {
                        ...rest,
                        ...(isOwnPwdChange ? { current_password, require_current_password: true } : {}),
                        id_type: serializeStoredIdType(editMemberForm.id_type, id_other_label),
                        id_number: editIdValidation.normalizedNumber,
                        custom_fields: memberRules.withCustomDefaults(editMemberForm.custom_fields || {})
                      };
                      const res = await onUpdateUser(editMemberForm.id, payload);
                      if (res && res.error) {
                        setEditProfileError(res.error);
                        return;
                      }
                      const updatedUser = res?.user || { ...editMemberForm };
                      delete updatedUser.new_password;
                      delete updatedUser.confirm_password;
                      delete updatedUser.current_password;
                      setSelectedMemberDetail(updatedUser);
                      setEditProfileNotice(
                        newPwd.length > 0
                          ? 'Profile and password updated successfully.'
                          : 'Profile updated successfully.'
                      );
                    } finally {
                      setSavingProfile(false);
                    }
                  }
                  setIsEditingMember(false);
                }}
                className="space-y-3 pt-1"
              >
                {editProfileError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                    {editProfileError}
                  </div>
                )}
                {/* PROFILE PHOTO UPLOADER IN EDIT PROFILE */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Profile Photo
                  </label>
                  <input
                    ref={editProfilePhotoRef}
                    type="file"
                    accept="image/*"
                    onChange={handleEditPhotoUpload}
                    className="hidden"
                  />
                  <div className="flex items-center gap-4 p-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/60">
                    <div
                      onClick={() => editProfilePhotoRef.current?.click()}
                      className="relative w-14 h-14 rounded-full overflow-hidden shrink-0 cursor-pointer group"
                      title="Click to upload profile photo"
                    >
                      <UserAvatar
                        src={editMemberForm.profile_photo}
                        name={editMemberForm.full_name}
                        sizeClass="w-14 h-14"
                        textClass="text-sm"
                        fallbackClassName="bg-blue-50 text-blue-900 border border-slate-200"
                      />
                      <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                        <Camera className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => editProfilePhotoRef.current?.click()}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 shadow-2xs cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-blue-700" />
                          <span>
                            {editMemberForm.profile_photo ? 'Change Photo' : 'Upload Profile Pic'}
                          </span>
                        </button>
                        {editMemberForm.profile_photo && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditMemberForm({ ...editMemberForm, profile_photo: '' })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-600 flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        JPG, PNG or WEBP supported.
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {memberRules.label('full_name', 'Full Name')}
                  </label>
                  <input
                    type="text"
                    required
                    value={editMemberForm.full_name || ''}
                    onChange={(e) =>
                      setEditMemberForm({ ...editMemberForm, full_name: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                {editingOtherSuperAdmin && <SuperAdminRoleLockNotice />}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Role / Title
                    </label>
                    <input
                      type="text"
                      list="rbac-role-title-presets"
                      readOnly={editingOtherSuperAdmin || !viewerIsSuperAdmin}
                      disabled={editingOtherSuperAdmin || !viewerIsSuperAdmin}
                      aria-readonly={editingOtherSuperAdmin || undefined}
                      data-sa-locked-field={editingOtherSuperAdmin ? 'role_title' : undefined}
                      title={editingOtherSuperAdmin ? SA_ROLE_PROTECTED_TOOLTIP : undefined}
                      value={editMemberForm.role_title || ''}
                      onChange={(e) => {
                        const nextTitle = e.target.value;
                        const lower = nextTitle.toLowerCase();
                        const isPm = lower.includes('purchase manager');
                        const isSg = lower.includes('sub-godown');
                        setEditMemberForm({
                          ...editMemberForm,
                          role_title: nextTitle,
                          ...(isPm ? { role_category: 'Procurement & Purchase' } : {}),
                          ...(isSg ? { role_category: 'Sub-Godown Staff' } : {})
                        });
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                    />
                    <datalist id="rbac-role-title-presets">
                      <option value="Purchase Manager" />
                      <option value="Chemicals Stock Manager" />
                      <option value="Chemical Stock In-Charge" />
                      <option value="Packing Materials Manager" />
                      <option value="Packing Materials In-Charge" />
                      <option value="Main Godown FG Manager" />
                      <option value="Main Godown FG In-Charge" />
                      <option value="Sub-Godown Manager" />
                      <option value="Sub-Godown In-Charge" />
                      <option value="Lab QC Inspector" />
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {memberRules.label('phone', 'Phone Number')} *
                    </label>
                    <input
                      type="text"
                      required
                      value={editMemberForm.phone || ''}
                      onChange={(e) =>
                        setEditMemberForm({ ...editMemberForm, phone: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Assigned Unit / Godown
                    </label>
                    <select
                      value={editMemberForm.unit_id || ''}
                      disabled={editingOtherSuperAdmin || !viewerIsSuperAdmin}
                      data-sa-locked-field={editingOtherSuperAdmin ? 'unit_id' : undefined}
                      title={editingOtherSuperAdmin ? SA_ROLE_PROTECTED_TOOLTIP : undefined}
                      onChange={(e) => {
                        if (editingOtherSuperAdmin || !viewerIsSuperAdmin) return;
                        const unitMap = {
                          'U-HQ-EXEC': 'Headquarters & Executive Office',
                          'U-GODOWN-FG': 'Main Godown — Finished Goods (FG)',
                          'U-GODOWN-CHEM': 'Raw Material & Chemicals Godown',
                          'U-GODOWN-PACK': 'Packing Materials Godown',
                          'U-DEPT-PROC': 'Central Procurement & Purchase Office',
                          'U-DEPT-PRODUCTION': 'Production Department',
                          'U-BR-CALICUT': 'Calicut Branch Godown'
                        };
                        const nextId = e.target.value;
                        const matchedSub = (subGodowns || []).find((g) => g.id === nextId);
                        setEditMemberForm({
                          ...editMemberForm,
                          unit_id: nextId,
                          unit_name: matchedSub?.name || unitMap[nextId] || editMemberForm.unit_name || nextId
                        });
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                    >
                      <optgroup label="Core Units &amp; Departments">
                        <option value="U-HQ-EXEC">U-HQ-EXEC — Executive HQ</option>
                        <option value="U-GODOWN-FG">U-GODOWN-FG — Main FG Godown</option>
                        <option value="U-GODOWN-CHEM">U-GODOWN-CHEM — Chemicals Godown</option>
                        <option value="U-GODOWN-PACK">U-GODOWN-PACK — Packing Godown</option>
                        <option value="U-DEPT-PROC">U-DEPT-PROC — Procurement Office</option>
                        <option value="U-DEPT-PRODUCTION">U-DEPT-PRODUCTION — Production Dept</option>
                        <option value="U-BR-CALICUT">U-BR-CALICUT — Calicut Branch</option>
                      </optgroup>
                      {subGodowns.length > 0 && (
                        <optgroup label="Decoupled Sub-Godowns">
                          {subGodowns.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.code} — {g.name} (Sub-Godown)
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {editMemberForm.unit_id &&
                        ![
                          'U-HQ-EXEC',
                          'U-GODOWN-FG',
                          'U-GODOWN-CHEM',
                          'U-GODOWN-PACK',
                          'U-DEPT-PROC',
                          'U-DEPT-PRODUCTION',
                          'U-BR-CALICUT',
                          ...(subGodowns || []).map((g) => g.id)
                        ].includes(editMemberForm.unit_id) && (
                          <option value={editMemberForm.unit_id}>
                            {editMemberForm.unit_id} — {editMemberForm.unit_name || 'Custom Unit'}
                          </option>
                        )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Role Category
                    </label>
                    <input
                      type="text"
                      value={editMemberForm.role_category || ''}
                      readOnly={editingOtherSuperAdmin || !viewerIsSuperAdmin}
                      disabled={editingOtherSuperAdmin || !viewerIsSuperAdmin}
                      data-sa-locked-field={editingOtherSuperAdmin ? 'role_category' : undefined}
                      title={editingOtherSuperAdmin ? SA_ROLE_PROTECTED_TOOLTIP : undefined}
                      onChange={(e) =>
                        setEditMemberForm({ ...editMemberForm, role_category: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Place / City
                    </label>
                    <input
                      type="text"
                      value={editMemberForm.place || ''}
                      onChange={(e) =>
                        setEditMemberForm({ ...editMemberForm, place: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Education
                    </label>
                    <input
                      type="text"
                      value={editMemberForm.secular_edu || ''}
                      onChange={(e) =>
                        setEditMemberForm({ ...editMemberForm, secular_edu: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Bank
                    </label>
                    <input
                      type="text"
                      value={editMemberForm.bank_name || ''}
                      onChange={(e) =>
                        setEditMemberForm({ ...editMemberForm, bank_name: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  {!memberRules.isHidden('bank_account_no') && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {memberRules.label('bank_account_no', 'Account No')}{memberRules.isRequired('bank_account_no') ? ' *' : ''}
                    </label>
                    <input
                      type="text"
                      data-field="bank_account_no"
                      readOnly={memberRules.isReadOnly('bank_account_no')}
                      value={editMemberForm.bank_account_no || ''}
                      onChange={(e) =>
                        setEditMemberForm({
                          ...editMemberForm,
                          bank_account_no: e.target.value
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs read-only:bg-slate-100"
                    />
                  </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      IFSC
                    </label>
                    <input
                      type="text"
                      value={editMemberForm.bank_ifsc || ''}
                      onChange={(e) =>
                        setEditMemberForm({ ...editMemberForm, bank_ifsc: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                {/* Remaining Create User fields: the edit form exposes every one of them */}
                <UserProfileParityFields
                  form={editMemberForm}
                  setForm={setEditMemberForm}
                  canEditPrivileged={viewerIsSuperAdmin}
                  onError={setEditProfileError}
                />

                {/* GOVERNMENT ID CARD TYPE & NUMBER */}
                {(() => {
                  const editIdMeta = getIdTypeMeta(editMemberForm.id_type);
                  const editIdSelected = Boolean(editMemberForm.id_type);
                  const editIdCheck = validateIdProof(
                    editMemberForm.id_type,
                    editMemberForm.id_number,
                    editMemberForm.id_other_label
                  );
                  return (
                    <div className={`rounded-xl bg-slate-50/80 border border-slate-200/90 p-3 space-y-2.5 ${memberRules.isHidden('id_number') ? 'hidden' : ''}`}>
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-slate-800">
                          Government ID Card{memberRules.isRequired('id_number') ? ' *' : ''}
                        </label>
                        {editIdSelected && !memberRules.isReadOnly('id_number') && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditMemberForm({
                                ...editMemberForm,
                                id_type: '',
                                id_other_label: '',
                                id_number: ''
                              })
                            }
                            className="text-[10px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            Clear ID
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            ID Card Type
                          </label>
                          <select
                            value={editMemberForm.id_type || ''}
                            disabled={memberRules.isReadOnly('id_number')}
                            onChange={(e) => {
                              const nextType = e.target.value;
                              setEditMemberForm({
                                ...editMemberForm,
                                id_type: nextType,
                                id_other_label: nextType === 'Other Government ID' ? (editMemberForm.id_other_label || '') : '',
                                id_number: nextType ? formatIdNumberInput(nextType, '') : ''
                              });
                            }}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
                          >
                            <option value="">-- Select ID Card Type --</option>
                            {GOVERNMENT_ID_TYPES.map((t) => (
                              <option key={t.key} value={t.key}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            {editIdSelected ? (editIdMeta?.numberLabel || 'ID Card Number') : 'ID Card Number'}
                          </label>
                          <input
                            type="text"
                            disabled={!editIdSelected || memberRules.isReadOnly('id_number')}
                            inputMode={editIdMeta?.inputMode || 'text'}
                            maxLength={editIdMeta?.maxLength || 32}
                            placeholder={editIdSelected ? (editIdMeta?.placeholder || 'Enter ID number') : 'Select ID type first'}
                            value={editMemberForm.id_number || ''}
                            onChange={(e) =>
                              setEditMemberForm({
                                ...editMemberForm,
                                id_number: formatIdNumberInput(editMemberForm.id_type, e.target.value)
                              })
                            }
                            className="w-full rounded-xl border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-400 px-3 py-2 text-xs font-mono tracking-wider"
                          />
                        </div>
                      </div>
                      {editMemberForm.id_type === 'Other Government ID' && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Specify ID Card Name
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Ration Card, ESIC Card"
                            value={editMemberForm.id_other_label || ''}
                            onChange={(e) =>
                              setEditMemberForm({ ...editMemberForm, id_other_label: e.target.value })
                            }
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                          />
                        </div>
                      )}
                      {editIdSelected && editMemberForm.id_number?.trim() && !editIdCheck.valid && (
                        <p className="text-[11px] text-amber-700 font-medium">{editIdCheck.error}</p>
                      )}
                    </div>
                  );
                })()}

                <DynamicCustomFields
                  formKey="userOnboarding"
                  values={editMemberForm.custom_fields || {}}
                  onChange={(next) => setEditMemberForm((prev) => ({ ...prev, custom_fields: next }))}
                />

                {/* LOGIN CREDENTIALS & CHANGE PASSWORD SECTION */}
                {editingOtherSuperAdmin ? (
                  <div className="rounded-xl bg-slate-50/80 border border-slate-200/90 p-3.5 text-[11px] text-slate-600" data-sa-credentials-locked>
                    Sign-in details (username, password and role) of another Super Admin can only be changed by them, from their own account.
                  </div>
                ) : (
                <div className="rounded-xl bg-slate-50/80 border border-slate-200/90 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <KeyRound className="w-3.5 h-3.5 text-[#0F3460]" />
                      <span>Login Credentials &amp; Password</span>
                    </div>
                    <span className="text-[10px] font-medium text-slate-400">
                      Leave password blank to keep current
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Username
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. manoj"
                      value={editMemberForm.username || ''}
                      onChange={(e) =>
                        setEditMemberForm({
                          ...editMemberForm,
                          username: e.target.value.toLowerCase().replace(/\s+/g, '')
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono font-semibold text-slate-800 focus:border-[#0F3460] focus:outline-none"
                    />
                  </div>

                  {editMemberForm.id === currentUser?.id && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Current Password <span className="font-normal text-slate-400">(needed to change your own password)</span>
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                        <input
                          type="password"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          placeholder="Your current password"
                          autoComplete="current-password"
                          value={editMemberForm.current_password || ''}
                          onChange={(e) => {
                            setEditMemberForm({ ...editMemberForm, current_password: e.target.value });
                            if (editProfileError) setEditProfileError('');
                          }}
                          className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs text-slate-800 focus:border-[#0F3460] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        New Password
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                        <PasswordInput
                          visible={showNewPwd}
                          onVisibleChange={setShowNewPwd}
                          placeholder="Min 6 characters"
                          autoComplete="new-password"
                          value={editMemberForm.new_password || ''}
                          onChange={(e) => {
                            const next = e.target.value;
                            setEditMemberForm((prev) => ({ ...prev, new_password: next }));
                            if (editProfileError) setEditProfileError('');
                          }}
                          inputClassName="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-8 py-2 text-xs text-slate-800 focus:border-[#0F3460] focus:outline-none"
                          buttonClassName="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                        <PasswordInput
                          visible={showConfirmPwd}
                          onVisibleChange={setShowConfirmPwd}
                          placeholder="Re-enter password"
                          autoComplete="new-password"
                          value={editMemberForm.confirm_password || ''}
                          onChange={(e) => {
                            const next = e.target.value;
                            setEditMemberForm((prev) => ({ ...prev, confirm_password: next }));
                            if (editProfileError) setEditProfileError('');
                          }}
                          inputClassName={`w-full rounded-lg border bg-white pl-8 pr-8 py-2 text-xs text-slate-800 focus:outline-none ${
                            editMemberForm.confirm_password &&
                            editMemberForm.new_password !== editMemberForm.confirm_password
                              ? 'border-rose-400 focus:border-rose-500'
                              : 'border-slate-200 focus:border-[#0F3460]'
                          }`}
                          buttonClassName="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                  {viewerIsSuperAdmin && editMemberForm.id !== currentUser?.id && (
                    <label className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer" data-force-change-toggle>
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={Number(editMemberForm.must_change_password) === 1 || editMemberForm.must_change_password === true}
                        onChange={(e) => setEditMemberForm((prev) => ({ ...prev, must_change_password: e.target.checked }))}
                      />
                      <span>
                        <strong>Require a new password at next sign-in.</strong> The password above (or the current one) then works
                        once; the person must choose their own before doing anything else.
                      </span>
                    </label>
                  )}
                </div>
                )}

                {/* SUPER ADMIN ONLY: CRITICAL STOCK THRESHOLD RBAC PERMISSIONS */}
                {viewerIsSuperAdmin && !isSuperAdminUser(editMemberForm) && (
                  <div className="rounded-xl bg-slate-50/90 border border-slate-200/90 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                        <Sliders className="w-3.5 h-3.5 text-[#0F3460]" />
                        <span>Critical Stock Limit Permissions (RBAC)</span>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Number(editMemberForm.can_edit_thresholds) === 1}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setEditMemberForm({
                              ...editMemberForm,
                              can_edit_thresholds: checked ? 1 : 0,
                              threshold_scope: checked
                                ? editMemberForm.threshold_scope === 'ALL_READ' || !editMemberForm.threshold_scope
                                  ? 'fg'
                                  : editMemberForm.threshold_scope
                                : 'ALL_READ'
                            });
                          }}
                          className="rounded border-slate-300 text-[#0F3460]"
                        />
                        <span>Allow Editing</span>
                      </label>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Assigned Inventory Category Scope
                      </label>
                      <select
                        value={Number(editMemberForm.can_edit_thresholds) === 1 ? editMemberForm.threshold_scope || 'fg' : 'ALL_READ'}
                        disabled={Number(editMemberForm.can_edit_thresholds) !== 1}
                        onChange={(e) =>
                          setEditMemberForm({
                            ...editMemberForm,
                            threshold_scope: e.target.value,
                            can_edit_thresholds: e.target.value === 'ALL_READ' ? 0 : 1
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 disabled:bg-slate-100 disabled:text-slate-400 focus:border-[#0F3460] focus:outline-none"
                      >
                        <option value="ALL_READ">View &amp; Filter Only (No Limit Edits)</option>
                        <option value="fg">Finished Goods Only (Main Godown FG)</option>
                        <option value="ch">Chemicals Raw Materials Only</option>
                        <option value="pk">Packing Raw Materials Only</option>
                        <option value="ch,pk">All Raw Materials (Chemicals + Packing)</option>
                        <option value="fg,ch,pk">All Categories (FG + Chemicals + Packing)</option>
                      </select>
                      <p className="text-[10px] text-slate-500 mt-1">
                        Enforced on both UI and backend API. Any threshold edit outside this scope is blocked with 403 Forbidden.
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingMember(false);
                      setEditProfileError('');
                    }}
                    className="py-2 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="py-2 px-4 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {savingProfile ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Global Critical Stock Threshold Modal (RBAC + Automatic Audit Log) */}
      <ThresholdEditModal
        isOpen={Boolean(thresholdModalItem)}
        onClose={() => setThresholdModalItem(null)}
        item={thresholdModalItem}
        currentUser={currentUser}
        onSaveThreshold={async (payload) => {
          const res = await onSaveStockThreshold(payload);
          if (!res?.error) {
            setThresholdNotice(
              `Saved critical limit for "${payload.item_name}" (Crit ≤ ${payload.critical_limit}, Healthy > ${payload.reorder_limit}) — Automatically logged to Critical Threshold Audit Trail.`
            );
            setTimeout(() => setThresholdNotice(''), 5500);
          }
          return res;
        }}
      />
    </div>
  );
}
