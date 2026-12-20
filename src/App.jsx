import React from 'react';
import {
  LayoutGrid,
  Calendar,
  FileText,
  Shield,
  LogOut,
  Search,
  Bell,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Clock,
  CheckCircle2,
  Factory,
  ArrowRight,
  Info,
  ShieldCheck,
  FlaskConical,
  Boxes,
  Droplets,
  ShoppingCart,
  Flame,
  History,
  User,
  Lock,
  Activity,
  ShieldAlert,
  Layers,
  Package,
  Scale,
  Truck,
  Building2,
  SlidersHorizontal,
  Sliders,
  ClipboardList,
  Tag,
  Sun,
  Moon,
  BatteryCharging,
  Zap,
  FileSpreadsheet,
  Sparkles,
  BookOpen,
  Menu,
  X,
  Database,
  Warehouse
} from 'lucide-react';
import { PK_ITEMS_FULL } from './data/nygraFullWorkbookData.js';
import { AddUserModal, BroadcastModal } from './components/Modals.jsx';
import { FactoryAndGodownView } from './components/FactoryAndGodownView.jsx';
import SubGodownsView from './components/SubGodownsView.jsx';
import CriticalAndCurrentFgStockView from './components/CriticalAndCurrentFgStockView.jsx';
import LogFgDamageView from './components/LogFgDamageView.jsx';
import { ChemicalsInventoryView } from './components/ChemicalsInventoryView.jsx';
import { PackingMaterialsInventoryView } from './components/PackingMaterialsInventoryView.jsx';
import { PackingMonitorDashboardView } from './components/PackingMonitorDashboardView.jsx';
import { PackingMaterialsReorderView } from './components/PackingMaterialsReorderView.jsx';
import { PurchaseManagerWorkspaceView } from './components/PurchaseManagerWorkspaceView.jsx';
import { RestrictedVendorDirectoryView } from './components/RestrictedVendorDirectoryView.jsx';
import { getStoreProcurementRestriction, canAccessVendorDirectory } from './utils/granularPermissions.js';
import {
  isPlannerSuperAdminOrAdmin,
  isProductionTeamUser as checkProductionTeamUser,
  isProductionPlannerUser as checkProductionPlannerUser,
  isPackingInChargeUser,
  canAccessReadOnlyIssuedVouchers
} from './utils/productionPlannerRbac.js';
import { InterGodownDespatchFormView } from './components/InterGodownDespatchFormView.jsx';
import ProductionFormulaAndBatchView from './components/ProductionFormulaAndBatchView.jsx';
import { ProductionPlannerView } from './components/ProductionPlannerView.jsx';
import {
  IssuedProductionVoucherReadOnlyPage,
  IssuedPackingVoucherReadOnlyPage
} from './components/IssuedVouchersReadOnlyView.jsx';
import { AdminConsoleView } from './components/AdminConsoleView.jsx';
import { HyperJumpWorkspaceView } from './components/HyperJumpWorkspaceView.jsx';
import ExecutiveAdminDashboardView from './components/ExecutiveAdminDashboardView.jsx';
import {
  ProfileView
} from './components/SecondaryViews.jsx';
import { SystemLogsView, isSuperAdminUser } from './components/SystemLogsView.jsx';
import AdvancedExportDashboardView from './components/AdvancedExportDashboardView.jsx';
import BrandAndProductMasterView from './components/BrandAndProductMasterView.jsx';
import CatalogSetupView from './components/CatalogSetupView.jsx';
import EnterpriseConfigurationStudioView from './components/enterprise-studio/EnterpriseConfigurationStudioView.jsx';
import ArchiveAndDataRetentionView from './components/ArchiveAndDataRetentionView.jsx';
import GlobalSmartCommandCenter from './components/GlobalSmartCommandCenter.jsx';
import {
  ROLE_LAYOUT_EDITOR_NAV_ID,
  resolveDashboardRoleKey,
  normalizeRoleLayout,
  applyRoleModuleLayoutToSidebar
} from './utils/roleDashboardLayouts.js';
import { UserAvatar } from './components/UserAvatar.jsx';
import SuperAdminDeletionRequests from './components/SuperAdminDeletionRequests.jsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  apiUrl,
  subscribeErpEvents,
  startErpEvents,
  stopErpEvents,
  refreshAccessToken,
  setAccessToken,
  clearAccessToken,
  getSessionUserId,
  broadcastAuth,
  onAuthBroadcast,
  AUTH_REQUIRED_EVENT,
  SESSION_UPDATED_EVENT,
  DATA_MUTATED_EVENT
} from './utils/apiClient.js';

// Only a Super Admin's "Hyper Jump" view is remembered, per tab (sessionStorage), and only as a
// hint: the server decides whether the impersonation is honoured. No ERP data is ever persisted.
const VIEW_HINT_KEY = 'nygra_erp_view_hint';
const readViewHint = () => {
  try {
    return JSON.parse(sessionStorage.getItem(VIEW_HINT_KEY) || 'null');
  } catch {
    return null;
  }
};
const createEmptyErpData = () => ({
  unitTypes: [], units: [], users: [], inventory: [], grns: [], batches: [], transfers: [], sales: [],
  programs: [], reports: [], logs: [], stockThresholds: [], thresholdAuditLogs: [], schedules: [],
  notifications: [], godownOps: [], branchFgItems: [], branchFgTx: [], salesLocationOrders: [],
  productionFormulas: [], productionBatchesV2: [], despatchForms: [], vans: [], vanInventory: [], vanTx: [],
  chemicalCatalog: [], chemicalVendors: [], packingCatalog: [], packingVendors: [],
  ingredientPurchaseRequests: [], packingPurchaseRequests: [], packagingBomKits: [], fgCatalog: [],
  fgBrands: [], fgChannelOptions: [], packingUnitWeights: [], userPermissions: [], roleDashboardLayouts: {}, productMasterProfiles: [], subGodowns: []
});
import { SystemConfigProvider, useSystemConfig } from './context/SystemConfigContext.jsx';
import PasswordInput from './components/PasswordInput.jsx';
import ForcedPasswordChange from './components/ForcedPasswordChange.jsx';

const FG_LEDGER_NAV_TO_SUBTAB = {
  'fg-ledger-fg-ledger': 'ledger',
  'fg-ledger-brand': 'brand',
  'fg-ledger-register': 'register',
  'fg-ledger-catalog': 'catalog',
  'fg-ledger-channels': 'channels',
  'fg-ledger-daybook': 'daybook',
  'fg-ledger-batches': 'batches'
};

const FG_SUBTAB_TO_LEDGER_NAV = {
  ledger: 'fg-ledger-fg-ledger',
  brand: 'fg-ledger-brand',
  register: 'fg-ledger-register',
  catalog: 'fg-ledger-catalog',
  channels: 'fg-ledger-channels',
  daybook: 'fg-ledger-daybook',
  batches: 'fg-ledger-batches'
};

const isFgLedgerNavId = (id) =>
  id === 'Main Godown FG Ledger' || Object.prototype.hasOwnProperty.call(FG_LEDGER_NAV_TO_SUBTAB, id);

const RO_ISSUED_PROD_NAV = 'ro-issued-production-voucher';
const RO_ISSUED_PACK_NAV = 'ro-issued-packing-voucher';
const isReadOnlyVoucherNav = (id) => id === RO_ISSUED_PROD_NAV || id === RO_ISSUED_PACK_NAV;

// Enterprise Segregation of Duties (SoD) & Role Scope Resolver
export const getUserScope = (u, userPermissions = []) => {
  if (!u) return { isFg: false, isChem: false, isPack: false, isSubGodownStaff: false, assignedSubGodownId: null, subGodownRole: null, isPurchaseManager: false, hasExplicitPurchasePerm: false, isQc: false, isMrp: false, isSafetyAudit: false, isVendorsPo: false, lockedChemSubTab: null };

  const roleLower = String(u.role_title || '').toLowerCase();
  const catLower = String(u.role_category || '').toLowerCase();
  const unitUpper = String(u.unit_id || '').toUpperCase();
  const isAdminOrExec =
    roleLower.includes('super admin') ||
    roleLower.includes('managing director') ||
    roleLower.includes('ceo') ||
    roleLower.includes('director') ||
    (roleLower.includes('admin') && !roleLower.includes('lab') && !roleLower.includes('safety') && !roleLower.includes('mrp') && !roleLower.includes('vendor') && !roleLower.includes('procurement') && !roleLower.includes('purchase'));

  const isSubGodownStaff = Boolean(
    !isAdminOrExec &&
    unitUpper.startsWith('SG-') &&
    (roleLower.includes('sub-godown manager') ||
      roleLower.includes('sub-godown in-charge') ||
      roleLower.includes('sub-godown incharge') ||
      catLower.includes('sub-godown'))
  );
  const assignedSubGodownId = isSubGodownStaff ? String(u.unit_id || '').trim() : null;
  const subGodownRole = isSubGodownStaff
    ? (roleLower.includes('manager') ? 'manager' : 'incharge')
    : null;

  const permRec = Array.isArray(userPermissions) ? userPermissions.find((p) => p?.user_id === u.id) : null;
  const hasExplicitPurchasePerm = Boolean(
    !isSubGodownStaff &&
    permRec &&
    permRec.override_enabled &&
    permRec.permissions?.procurement?.can_read
  );

  // 0. Dedicated Purchase Manager (Unified Chemicals + Packing Procurement Scope; excludes Safety Audit)
  const isPurchaseManager = Boolean(
    !isAdminOrExec &&
    !isSubGodownStaff &&
    (u.id === 'USR-18' ||
      unitUpper === 'U-DEPT-PROC' ||
      roleLower.includes('purchase manager') ||
      roleLower.includes('procurement manager') ||
      catLower.includes('procurement & purchase'))
  );

  // Lab & QC Release page has been removed from the ERP system
  const isQc = false;

  // 0B. Dedicated MRP & Reorder Planner ('chem-mrp')
  const isMrp = Boolean(
    !isAdminOrExec &&
    !isPurchaseManager &&
    !isQc &&
    (roleLower.includes('mrp planner') ||
      roleLower.includes('mrp & reorder') ||
      roleLower.includes('replenishment planner') ||
      catLower.includes('mrp'))
  );

  // 0C. Dedicated Chemical Safety & MSDS Auditor ('chem-reports')
  const isSafetyAudit = Boolean(
    !isAdminOrExec &&
    !isPurchaseManager &&
    !isQc &&
    !isMrp &&
    (roleLower.includes('safety & audit') ||
      roleLower.includes('safety auditor') ||
      roleLower.includes('msds') ||
      roleLower.includes('stock & safety auditor') ||
      catLower.includes('safety & audit'))
  );

  // 0D. Dedicated Vendors & POs Officer ('chem-vendors')
  const hasGranularPoOnlyOverride = Boolean(
    permRec &&
    permRec.override_enabled &&
    permRec.permissions?.chemicals?.edit_vendor_po &&
    !permRec.permissions?.chemicals?.can_read &&
    !permRec.permissions?.chemicals?.approve_lab_qc
  );
  const isVendorsPo = Boolean(
    !isAdminOrExec &&
    !isPurchaseManager &&
    !isQc &&
    !isMrp &&
    !isSafetyAudit &&
    (roleLower.includes('vendor & po') ||
      roleLower.includes('vendors & po') ||
      roleLower.includes('chemical procurement') ||
      roleLower.includes('procurement & po') ||
      catLower.includes('vendors & po') ||
      hasGranularPoOnlyOverride)
  );

  const lockedChemSubTab = isMrp ? 'mrp' : isSafetyAudit ? 'reports' : isVendorsPo ? 'vendors' : null;
  const hasLockedChemRole = Boolean(lockedChemSubTab);

  // 1. Main Godown FG Manager & Main Godown In-Charge:
  //    Manoj K. P. (USR-12), Vinod Kumar (USR-11), and any role managing Central Finished Goods.
  //    Strictly scoped to 'Main Godown FG' and 'Despatch & Return'.
  const isFg = Boolean(
    !isSubGodownStaff && !isPurchaseManager && !hasLockedChemRole && (
      u.id === 'USR-12' ||
      u.id === 'USR-11' ||
      (u.role_title &&
        (u.role_title.toLowerCase().includes('main godown fg') ||
          u.role_title.toLowerCase().includes('main godown incharge') ||
          u.role_title.toLowerCase().includes('main godown in-charge') ||
          u.role_title.toLowerCase().includes('main godown manager') ||
          u.role_title.toLowerCase().includes('fg manager') ||
          u.role_title.toLowerCase().includes('fg in-charge') ||
          u.role_title.toLowerCase().includes('fg incharge')) &&
        !u.role_title.toLowerCase().includes('chemical') &&
        !u.role_title.toLowerCase().includes('packing') &&
        !u.role_title.toLowerCase().includes('admin') &&
        !u.role_title.toLowerCase().includes('ceo') &&
        !u.role_title.toLowerCase().includes('director'))
    )
  );

  // 2. Chemical Godown Staff:
  //    Dr. Rajesh Nair (USR-14, Chemicals Stock Manager), Anandakrishnan P. (USR-15, Chemical Stock In-Charge).
  //    Strictly scoped to Central Chemicals Godown.
  const isChem = Boolean(
    !isSubGodownStaff && !isPurchaseManager && !hasLockedChemRole && !isFg && (
      u.id === 'USR-14' ||
      u.id === 'USR-15' ||
      (u.role_title &&
        u.role_title.toLowerCase().includes('chemical') &&
        !u.role_title.toLowerCase().includes('admin') &&
        !u.role_title.toLowerCase().includes('ceo') &&
        !u.role_title.toLowerCase().includes('director'))
    )
  );

  // 3. Packing Materials Godown Staff:
  //    Suresh Babu (USR-16, Packing Materials Manager), Riyas K. (USR-17, Packing Materials In-Charge).
  //    Strictly scoped to Packing Materials inventory.
  const isPack = Boolean(
    !isSubGodownStaff && !isPurchaseManager && !hasLockedChemRole && !isFg && !isChem && (
      u.id === 'USR-16' ||
      u.id === 'USR-17' ||
      (u.role_title &&
        (u.role_title.toLowerCase().includes('packing materials manager') ||
          u.role_title.toLowerCase().includes('packing materials incharge') ||
          u.role_title.toLowerCase().includes('packing materials in-charge') ||
          u.role_title.toLowerCase().includes('packing material manager') ||
          u.role_title.toLowerCase().includes('packing material incharge') ||
          u.role_title.toLowerCase().includes('packing material in-charge') ||
          u.role_title.toLowerCase().includes('packing manager') ||
          u.role_title.toLowerCase().includes('packing in-charge') ||
          u.role_title.toLowerCase().includes('packing incharge') ||
          u.role_title.toLowerCase().includes('packing stock manager') ||
          u.role_title.toLowerCase().includes('packing stock in-charge')) &&
        !u.role_title.toLowerCase().includes('admin') &&
        !u.role_title.toLowerCase().includes('ceo') &&
        !u.role_title.toLowerCase().includes('director')) ||
      (u.role &&
        (u.role === 'Packing Materials Manager' ||
          u.role === 'Packing Materials In-Charge'))
    )
  );

  const isProductionTeam = Boolean(
    !isSubGodownStaff && !isPurchaseManager && !hasLockedChemRole && !isFg && !isChem && !isPack && checkProductionTeamUser(u)
  );
  const isProductionPlanner = Boolean(isProductionTeam && checkProductionPlannerUser(u));

  return { isFg, isChem, isPack, isSubGodownStaff, assignedSubGodownId, subGodownRole, isProductionTeam, isProductionPlanner, isPurchaseManager, hasExplicitPurchasePerm, isQc, isMrp, isSafetyAudit, isVendorsPo, lockedChemSubTab };
};

export default function App() {
  return (
    <SystemConfigProvider>
      <AppWorkspace />
    </SystemConfigProvider>
  );
}

function AppWorkspace() {
  const { config: sysConfig, t: translateTerm, refreshSystemConfig } = useSystemConfig();
  const queryClient = useQueryClient();
  const [data, setData] = React.useState(createEmptyErpData);


  const [erpFocusContext, setErpFocusContext] = React.useState(null);
  const clearErpFocus = React.useCallback(() => setErpFocusContext(null), []);
  const [realtimeSyncStatus, setRealtimeSyncStatus] = React.useState('connecting');

  // Identity is ALWAYS established by the server: on load the HttpOnly refresh cookie is
  // exchanged for an in-memory access token. Browser storage never decides who is signed in.
  const [isAuthenticated, setIsAuthenticated] = React.useState(false);
  const [authChecked, setAuthChecked] = React.useState(false);
  const [loginIdentifier, setLoginIdentifier] = React.useState('');
  const [loginPassword, setLoginPassword] = React.useState('');
  const [showLoginPassword, setShowLoginPassword] = React.useState(false);
  const [loginLoading, setLoginLoading] = React.useState(false);
  const [loginError, setLoginError] = React.useState('');
  const [signedOutNotice, setSignedOutNotice] = React.useState('');

  const [activeNav, setActiveNav] = React.useState('Dashboard');
  const [fgActiveSubTab, setFgActiveSubTab] = React.useState('register');
  const [chemActiveSubTab, setChemActiveSubTab] = React.useState('dashboard');
  const [packActiveSubTab, setPackActiveSubTab] = React.useState('register');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 768 && window.innerWidth < 1024;
    }
    return false;
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);

  // Automatic responsive sidebar adaptation:
  // Mobile (<768px): off-canvas drawer + bottom nav; Tablet (768–1023px): icon-only rail; Desktop (>=1024px): full expanded sidebar
  React.useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const syncViewportMode = () => {
      const w = window.innerWidth;
      if (w >= 1024) {
        setIsMobileMenuOpen(false);
        setIsSidebarCollapsed(false);
      } else if (w >= 768) {
        setIsMobileMenuOpen(false);
        setIsSidebarCollapsed(true);
      } else {
        setIsSidebarCollapsed(false);
      }
    };
    window.addEventListener('resize', syncViewportMode);
    return () => window.removeEventListener('resize', syncViewportMode);
  }, []);
  const [expandedNavGroups, setExpandedNavGroups] = React.useState({
    fg: false,
    fgLedger: false,
    chem: false,
    pack: false
  });
  const [authenticatedUserId, setAuthenticatedUserId] = React.useState('');
  const [activeRoleUserId, setActiveRoleUserId] = React.useState('');
  // Sub-godown Super Admin asked to open directly (from Hyper Jump or the command bar).
  const [subGodownFocusId, setSubGodownFocusId] = React.useState(null);
  const clearSubGodownFocus = React.useCallback(() => setSubGodownFocusId(null), []);
  const [showNotifPopover, setShowNotifPopover] = React.useState(false);
  const [pendingSaDeletionCount, setPendingSaDeletionCount] = React.useState(0);
  const [showCommandCenter, setShowCommandCenter] = React.useState(false);

  // =========================================================================
  // THEME & OLED BATTERY SAVER MODE ('light' | 'dark' | 'oled')
  // =========================================================================
  const [themeMode, setThemeMode] = React.useState(() => {
    try {
      const saved = localStorage.getItem('nygra_erp_theme_mode');
      if (saved === 'light' || saved === 'dark' || saved === 'oled') return saved;
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch (e) { }
    return 'light';
  });
  const [autoEcoBattery] = React.useState(() => {
    try {
      return localStorage.getItem('nygra_erp_auto_eco_battery') !== 'false';
    } catch (e) {
      return true;
    }
  });
  const [batteryInfo, setBatteryInfo] = React.useState(null); // { levelPct, charging }

  // Apply theme classes to <html> and persist
  React.useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'dark' || themeMode === 'oled') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (themeMode === 'oled') {
      root.classList.add('oled-eco');
    } else {
      root.classList.remove('oled-eco');
    }
    try {
      localStorage.setItem('nygra_erp_theme_mode', themeMode);
    } catch (e) { }
  }, [themeMode]);

  React.useEffect(() => {
    try {
      localStorage.setItem('nygra_erp_auto_eco_battery', String(autoEcoBattery));
    } catch (e) { }
  }, [autoEcoBattery]);

  // Monitor Device Battery Status API (when supported) & auto-engage OLED Eco Battery Saver below 30%
  React.useEffect(() => {
    let batteryObj = null;
    const syncBattery = () => {
      if (!batteryObj) return;
      const pct = Math.round((batteryObj.level || 0) * 100);
      const charging = Boolean(batteryObj.charging);
      setBatteryInfo({ levelPct: pct, charging });
      if (autoEcoBattery && !charging && pct <= 30) {
        setThemeMode((prev) => (prev === 'light' ? 'oled' : prev));
      }
    };
    if (typeof navigator !== 'undefined' && typeof navigator.getBattery === 'function') {
      navigator
        .getBattery()
        .then((b) => {
          batteryObj = b;
          syncBattery();
          b.addEventListener('levelchange', syncBattery);
          b.addEventListener('chargingchange', syncBattery);
        })
        .catch(() => { });
    }
    return () => {
      if (batteryObj) {
        batteryObj.removeEventListener('levelchange', syncBattery);
        batteryObj.removeEventListener('chargingchange', syncBattery);
      }
    };
  }, [autoEcoBattery]);

  // Keyboard Shortcut: Alt + D cycles Light -> Dark -> OLED Battery Saver
  React.useEffect(() => {
    const handleKey = (e) => {
      if (e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setThemeMode((prev) => (prev === 'light' ? 'dark' : prev === 'dark' ? 'oled' : 'light'));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const cycleThemeMode = () => {
    setThemeMode((prev) => (prev === 'light' ? 'dark' : prev === 'dark' ? 'oled' : 'light'));
  };

  // Modals state
  const [isAddUserOpen, setIsAddUserOpen] = React.useState(false);
  const [isBroadcastOpen, setIsBroadcastOpen] = React.useState(false);

  // ===========================================================================
  // SERVER STATE (TanStack Query) & SESSION LIFECYCLE
  // ===========================================================================
  const isAuthenticatedRef = React.useRef(false);
  const authUserIdRef = React.useRef('');
  React.useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
    authUserIdRef.current = authenticatedUserId;
  }, [isAuthenticated, authenticatedUserId]);

  // The bootstrap snapshot is cached per signed-in user (the user id is part of the key, so one
  // account's cache can never be served to another), is always considered stale, refetches when
  // the window regains focus, and is invalidated after every mutation and every live-sync signal.
  const appliedDataVersionRef = React.useRef(0);
  const bootstrapQuery = useQuery({
    queryKey: ['bootstrap', authenticatedUserId],
    enabled: isAuthenticated && Boolean(authenticatedUserId),
    queryFn: async ({ signal }) => {
      const res = await fetch(apiUrl('/api/bootstrap'), { signal });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      const version = Number(res.headers.get('X-ERP-Data-Version')) || 0;
      return { json: await res.json(), version };
    }
  });
  React.useEffect(() => {
    const snapshot = bootstrapQuery.data;
    if (!snapshot) return;
    // Responses can complete out of order: never replace newer data with an older snapshot
    if (snapshot.version && snapshot.version < appliedDataVersionRef.current) return;
    appliedDataVersionRef.current = snapshot.version || appliedDataVersionRef.current;
    setData(snapshot.json);
  }, [bootstrapQuery.data]);
  React.useEffect(() => {
    if (bootstrapQuery.error) console.error('Error loading NYGRA ERP data:', bootstrapQuery.error);
  }, [bootstrapQuery.error]);

  // Kept for the many views that call it after their own writes: now an invalidation
  const fetchBootstrap = React.useCallback(() => queryClient.invalidateQueries({ queryKey: ['bootstrap'] }), [queryClient]);

  const invalidateTimerRef = React.useRef(null);
  const scheduleServerStateRefresh = React.useCallback(
    (delay = 200) => {
      if (invalidateTimerRef.current) clearTimeout(invalidateTimerRef.current);
      invalidateTimerRef.current = setTimeout(() => {
        invalidateTimerRef.current = null;
        if (isAuthenticatedRef.current) queryClient.invalidateQueries();
      }, delay);
    },
    [queryClient]
  );

  // Wipe EVERYTHING the previous session could see: token, live stream, query cache, ERP data,
  // navigation and open dialogs. Used on sign-out, revocation and identity changes.
  const resetClientState = React.useCallback(() => {
    stopErpEvents();
    clearAccessToken();
    if (invalidateTimerRef.current) clearTimeout(invalidateTimerRef.current);
    queryClient.cancelQueries();
    queryClient.clear();
    appliedDataVersionRef.current = 0;
    setData(createEmptyErpData());
    setAuthenticatedUserId('');
    setActiveRoleUserId('');
    setActiveNav('Dashboard');
    setFgActiveSubTab('register');
    setChemActiveSubTab('dashboard');
    setPackActiveSubTab('register');
    setExpandedNavGroups({ fg: false, fgLedger: false, chem: false, pack: false });
    setErpFocusContext(null);
    setShowCommandCenter(false);
    setShowNotifPopover(false);
    setIsAddUserOpen(false);
    setIsBroadcastOpen(false);
    setLoginPassword('');
    setLoginError('');
    try {
      sessionStorage.removeItem(VIEW_HINT_KEY);
      localStorage.removeItem('nygra_erp_auth_session');
      localStorage.removeItem('nygra_hyper_jump_recent_v1');
    } catch (e) { }
  }, [queryClient]);

  const adoptSession = React.useCallback((session) => {
    const sessionUser = session.user;
    let restoredActiveRole = sessionUser.id;
    const hint = readViewHint();
    // Only a Super Admin session may resume a Hyper Jump view (the server enforces this too)
    if (hint?.authenticatedUserId === sessionUser.id && hint?.activeRoleUserId && session.tier === 'super_admin') {
      restoredActiveRole = hint.activeRoleUserId;
    }
    setData((prev) => {
      const list = prev.users || [];
      const exists = list.some((u) => u.id === sessionUser.id);
      return {
        ...prev,
        users: exists ? list.map((u) => (u.id === sessionUser.id ? { ...u, ...sessionUser } : u)) : [...list, sessionUser]
      };
    });
    setAuthenticatedUserId(sessionUser.id);
    setActiveRoleUserId(restoredActiveRole);
    setIsAuthenticated(true);
  }, []);

  // Restore the session on page load: exchange the HttpOnly refresh cookie for an access token
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const session = await refreshAccessToken();
        if (cancelled) return;
        if (session?.user?.id) adoptSession(session);
        else setIsAuthenticated(false);
      } catch (err) {
        if (!cancelled) setIsAuthenticated(false);
      } finally {
        if (!cancelled) setAuthChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [adoptSession]);

  React.useEffect(() => {
    if (!isAuthenticated) return;
    refreshSystemConfig(true);
  }, [isAuthenticated, refreshSystemConfig]);

  const endSessionLocally = React.useCallback(
    (notice) => {
      const wasAuthenticated = isAuthenticatedRef.current;
      resetClientState();
      setIsAuthenticated(false);
      if (wasAuthenticated && notice) setSignedOutNotice(notice);
    },
    [resetClientState]
  );

  // Session ended server-side (expired, revoked, account deactivated, password changed elsewhere)
  React.useEffect(() => {
    const onAuthRequired = (e) => {
      endSessionLocally(
        e?.detail?.reason === 'identity_changed'
          ? 'A different account signed in on this browser. Please sign in again to continue.'
          : 'Your session has ended (expired, signed out elsewhere, or account access changed). Please sign in again.'
      );
    };
    window.addEventListener(AUTH_REQUIRED_EVENT, onAuthRequired);
    return () => window.removeEventListener(AUTH_REQUIRED_EVENT, onAuthRequired);
  }, [endSessionLocally]);

  // Role / permissions changed by an administrator: new token already obtained; reload state now
  React.useEffect(() => {
    const onSessionUpdated = (e) => {
      const u = e?.detail?.user;
      if (u?.id) {
        setData((prev) => ({ ...prev, users: (prev.users || []).map((x) => (x.id === u.id ? { ...x, ...u } : x)) }));
      }
      refreshSystemConfig(true);
      scheduleServerStateRefresh(0);
    };
    const onDataMutated = () => scheduleServerStateRefresh(150);
    window.addEventListener(SESSION_UPDATED_EVENT, onSessionUpdated);
    window.addEventListener(DATA_MUTATED_EVENT, onDataMutated);
    return () => {
      window.removeEventListener(SESSION_UPDATED_EVENT, onSessionUpdated);
      window.removeEventListener(DATA_MUTATED_EVENT, onDataMutated);
    };
  }, [refreshSystemConfig, scheduleServerStateRefresh]);

  // Other tabs of this browser share the refresh cookie: keep them consistent
  React.useEffect(
    () =>
      onAuthBroadcast((msg) => {
        if (msg.type === 'logout') {
          endSessionLocally('You were signed out in another tab.');
        } else if (msg.type === 'login' || msg.type === 'identity_changed') {
          if (isAuthenticatedRef.current) {
            if (msg.type === 'login' && authUserIdRef.current === msg.userId) return;
            endSessionLocally('A different account signed in on this browser. Please sign in again to continue.');
            return;
          }
          if (msg.type === 'login') {
            // This tab was on the sign-in screen: pick up the new session
            refreshAccessToken().then((session) => {
              if (session?.user?.id) {
                setSignedOutNotice('');
                adoptSession(session);
              }
            });
          }
        }
      }),
    [endSessionLocally, adoptSession]
  );

  // Real-time multi-device sync: ONE shared, ticket-authenticated stream per tab
  React.useEffect(() => {
    if (!isAuthenticated) {
      stopErpEvents();
      return undefined;
    }
    startErpEvents();
    const unsubscribe = subscribeErpEvents(
      (evt) => {
        if (evt?.domain === 'system-config' || (evt?.resync && evt.reason !== 'focus')) {
          refreshSystemConfig(true);
        }
        // Focus refetches are already done by React Query (refetchOnWindowFocus)
        if (evt?.resync && evt.reason === 'focus') return;
        scheduleServerStateRefresh(250);
      },
      (status) => setRealtimeSyncStatus(status)
    );
    return () => unsubscribe();
  }, [isAuthenticated, refreshSystemConfig, scheduleServerStateRefresh]);

  // If the user list has not loaded (or a request failed), fall back to a
  // POWERLESS placeholder. The previous fallback was a hardcoded Managing
  // Director record, so a slow or failed load silently granted MD-level scope
  // to the UI of whoever was signed in. The server always enforced RBAC, but
  // the client would reveal MD-only navigation and panels until data arrived.
  const EMPTY_PLACEHOLDER_USER = React.useMemo(
    () => ({
      id: '',
      full_name: 'Loading…',
      phone: '',
      role_title: '',
      role_category: '',
      unit_name: '',
      reports_to_role: '',
      independence_badge: '',
      dob: '',
      marital_status: ''
    }),
    []
  );
  // Strictly resolve by exact user ID — NEVER fall back to data.users[0] (which is USR-01 Super Admin),
  // preventing any non-Super-Admin session from transiently rendering Super Admin controls.
  const currentUser = React.useMemo(
    () => data.users.find((u) => u.id === activeRoleUserId) || EMPTY_PLACEHOLDER_USER,
    [data.users, activeRoleUserId, EMPTY_PLACEHOLDER_USER]
  );

  // Strict Segregation of Duties (SoD) & RBAC Scope Check (Hoisted ABOVE all conditional returns to obey React Rules of Hooks)
  const currentUserScope = getUserScope(currentUser, data.userPermissions);
  const {
    isFg: isMainGodownFgUser,
    isChem: isChemicalOnlyUser,
    isPack: isPackingOnlyUser,
    isSubGodownStaff: isSubGodownStaffUser,
    assignedSubGodownId,
    isProductionTeam: isProductionTeamUser,
    isProductionPlanner: isProductionPlannerAccount,
    isPurchaseManager: isPurchaseManagerUser,
    hasExplicitPurchasePerm,
    isQc: isLabQcOnlyUser,
    isMrp: isMrpOnlyUser,
    isSafetyAudit: isSafetyAuditOnlyUser,
    isVendorsPo: isVendorsPoOnlyUser,
    lockedChemSubTab
  } = currentUserScope;
  const isSingleChemModuleUser = Boolean(lockedChemSubTab);
  const { isRestrictedCustodian, canManagePurchaseOrders } = React.useMemo(
    () => getStoreProcurementRestriction(currentUser, data.userPermissions),
    [currentUser, data.userPermissions]
  );
  const canViewVendorDir = React.useMemo(
    () => canAccessVendorDirectory(currentUser, data.userPermissions),
    [currentUser, data.userPermissions]
  );
  const canAccessPurchaseModule = Boolean(isPurchaseManagerUser || hasExplicitPurchasePerm);
  const lockedChemNavId = lockedChemSubTab ? `chem-${lockedChemSubTab}` : null;
  const authenticatedUser = React.useMemo(
    () => data.users.find((u) => u.id === authenticatedUserId) || EMPTY_PLACEHOLDER_USER,
    [data.users, authenticatedUserId, EMPTY_PLACEHOLDER_USER]
  );
  const isSessionSuperAdmin = isSuperAdminUser(authenticatedUser);
  const isCurrentUserSuperAdmin = isSuperAdminUser(currentUser);
  const isCurrentUserAdminOrSuperAdmin = isCurrentUserSuperAdmin || isPlannerSuperAdminOrAdmin(currentUser);
  const isSessionAdminOrSuperAdmin = isSessionSuperAdmin || isPlannerSuperAdminOrAdmin(authenticatedUser);
  const pendingSubGodownApprovals = (data.subGodowns || []).reduce(
    (sum, g) => sum + Number(g?.pendingCorrectionCount || 0),
    0
  );
  const canAccessReadOnlyVouchers = !isSubGodownStaffUser && canAccessReadOnlyIssuedVouchers(currentUser);
  const isPackingInChargeAccount = isPackingInChargeUser(currentUser);
  const isHyperJumped = isSessionSuperAdmin && activeRoleUserId !== authenticatedUserId;
  const activeDashboardRoleKey = resolveDashboardRoleKey(
    currentUser,
    currentUserScope,
    isCurrentUserSuperAdmin
  );
  const activeRoleDashboardLayout =
    data.roleDashboardLayouts?.[activeDashboardRoleKey]?.layout || null;

  // Remember only a Super Admin's Hyper Jump view, for this tab, as a hint (never data).
  // If a non-Super-Admin session ever holds a mismatched activeRoleUserId, snap it back immediately.
  React.useEffect(() => {
    try {
      localStorage.removeItem('nygra_erp_auth_session'); // legacy key from the cookie-session era
      if (isAuthenticated && authenticatedUserId && !isSessionSuperAdmin) {
        sessionStorage.removeItem(VIEW_HINT_KEY);
        localStorage.removeItem('nygra_hyper_jump_recent_v1');
        if (activeRoleUserId && activeRoleUserId !== authenticatedUserId) {
          setActiveRoleUserId(authenticatedUserId);
        }
        return;
      }
      if (isAuthenticated && isSessionSuperAdmin && authenticatedUserId && activeRoleUserId && activeRoleUserId !== authenticatedUserId) {
        sessionStorage.setItem(VIEW_HINT_KEY, JSON.stringify({ authenticatedUserId, activeRoleUserId }));
      } else {
        sessionStorage.removeItem(VIEW_HINT_KEY);
      }
    } catch (e) { }
  }, [isAuthenticated, isSessionSuperAdmin, authenticatedUserId, activeRoleUserId]);

  // Support direct Purchase Manager hyperlinks (?view=pm-* or #pm-*) strictly when logged in under Purchase Manager account or explicit RBAC permission.
  // Also strip/block any manual URL manipulation attempting to access Hyper Jump on non-Super-Admin accounts.
  React.useEffect(() => {
    if (!isAuthenticated) return;
    const VALID_PM_VIEWS = new Set([
      'pm-overview',
      'pm-purchase-requests',
      'pm-vendors-directory',
      'pm-chem-monitor',
      'pm-chem-vendors',
      'pm-pack-monitor',
      'pm-pack-vendors'
    ]);
    const applyDirectLink = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const queryView = params.get('view') || params.get('nav') || '';
        const hashView = window.location.hash ? window.location.hash.replace(/^#\/?/, '') : '';
        const rawAttempt = `${queryView} ${hashView}`.toLowerCase();
        if (!isSessionSuperAdmin && /hyper[\s_-]*jump/.test(rawAttempt)) {
          try {
            window.history.replaceState(null, '', window.location.pathname);
          } catch { }
          setActiveNav(isSubGodownStaffUser ? 'Sub-Godowns' : 'Dashboard');
          return;
        }
        const target = VALID_PM_VIEWS.has(queryView) ? queryView : VALID_PM_VIEWS.has(hashView) ? hashView : '';
        if (target && canAccessPurchaseModule) {
          setActiveNav(target);
        }
      } catch (e) { }
    };
    applyDirectLink();
    window.addEventListener('hashchange', applyDirectLink);
    return () => window.removeEventListener('hashchange', applyDirectLink);
  }, [isAuthenticated, canAccessPurchaseModule, isSessionSuperAdmin, isSubGodownStaffUser]);

  // Automatically enforce valid navigation view when role switches (and strictly block Hyper Jump, Logs & Admin for non-Super-Admins)
  React.useEffect(() => {
    if (!isAuthenticated) return;
    if (activeNav === 'Hyper Jump') {
      if (!isSessionSuperAdmin) {
        setActiveNav(isSubGodownStaffUser ? 'Sub-Godowns' : 'Dashboard');
      }
      return;
    }
    if (activeNav.startsWith('pm-') && !canAccessPurchaseModule) {
      setActiveNav('Dashboard');
      return;
    }
    if (isSubGodownStaffUser) {
      if (activeNav !== 'Sub-Godowns' && activeNav !== 'Profile') {
        setActiveNav('Sub-Godowns');
      }
      return;
    }
    if (isReadOnlyVoucherNav(activeNav)) {
      if (!canAccessReadOnlyVouchers) {
        setActiveNav(isProductionTeamUser ? 'pp-monitor' : 'Dashboard');
      }
      return;
    }
    if (isPurchaseManagerUser) {
      if (!activeNav.startsWith('pm-') && activeNav !== 'Profile') {
        setActiveNav('pm-overview');
      }
    } else if (isProductionTeamUser) {
      if (
        activeNav !== 'pp-monitor' &&
        activeNav !== 'pp-today' &&
        activeNav !== 'pp-voucher' &&
        !(isProductionPlannerAccount && (activeNav === 'pp-issued-packing' || activeNav === 'pp-packing' || activeNav === 'pp-packing-logs' || activeNav === 'fg-ledger-daybook')) &&
        activeNav !== 'pp-logs' &&
        activeNav !== 'Profile'
      ) {
        setActiveNav('pp-monitor');
      }
    } else if (isSingleChemModuleUser && lockedChemNavId) {
      if (activeNav !== lockedChemNavId && activeNav !== 'Profile') {
        setChemActiveSubTab(lockedChemSubTab);
        setActiveNav(lockedChemNavId);
      }
    } else if (isMainGodownFgUser) {
      if (
        activeNav !== 'Main Godown FG' &&
        !isFgLedgerNavId(activeNav) &&
        activeNav !== 'Critical & Current FG Stock' &&
        activeNav !== 'Log FG Damage' &&
        activeNav !== 'Despatch & Return' &&
        activeNav !== 'pp-fg-logs' &&
        activeNav !== 'Profile'
      ) {
        setActiveNav('Main Godown FG');
      }
    } else if (isChemicalOnlyUser) {
      if (activeNav === 'chem-vendors' && !canManagePurchaseOrders) {
        if (canViewVendorDir) {
          setChemActiveSubTab('vendor-dir');
          setActiveNav('chem-vendor-dir');
        } else {
          setChemActiveSubTab('dashboard');
          setActiveNav('chem-dashboard');
        }
      } else if (activeNav === 'chem-vendor-dir' && !canViewVendorDir) {
        setChemActiveSubTab('dashboard');
        setActiveNav('chem-dashboard');
      } else if (!activeNav.startsWith('chem-') && activeNav !== 'Profile') {
        setActiveNav('chem-dashboard');
      }
    } else if (isPackingOnlyUser) {
      if (activeNav === 'pack-vendor-dir' && !canViewVendorDir) {
        setActiveNav('pack-monitor');
      } else if (
        !activeNav.startsWith('pack-') &&
        activeNav !== 'Packing Materials' &&
        activeNav !== 'pp-fg-logs' &&
        activeNav !== 'Profile'
      ) {
        setActiveNav('pack-monitor');
      }
    } else if (activeNav === 'Sub-Godowns' && !isCurrentUserAdminOrSuperAdmin) {
      setActiveNav('Dashboard');
    } else if (!isCurrentUserSuperAdmin && (activeNav === 'Logs' || activeNav === 'Reports' || activeNav === 'Advanced Export' || activeNav === 'Admin' || activeNav === 'Catalog Setup' || activeNav === 'Brand & Product Master' || activeNav === 'System Customizer' || activeNav === ROLE_LAYOUT_EDITOR_NAV_ID)) {
      setActiveNav('Dashboard');
    }
  }, [
    isAuthenticated,
    isSessionSuperAdmin,
    isSubGodownStaffUser,
    isPurchaseManagerUser,
    canAccessPurchaseModule,
    canManagePurchaseOrders,
    canViewVendorDir,
    isSingleChemModuleUser,
    lockedChemNavId,
    lockedChemSubTab,
    isMainGodownFgUser,
    isChemicalOnlyUser,
    isPackingOnlyUser,
    isProductionTeamUser,
    isProductionPlannerAccount,
    isCurrentUserSuperAdmin,
    isCurrentUserAdminOrSuperAdmin,
    canAccessReadOnlyVouchers,
    isPackingInChargeAccount,
    activeRoleUserId,
    activeNav
  ]);

  // If the current role's active module was hidden by Super Admin's saved layout, redirect safely to the first visible permitted module.
  // Declared here (before any early returns) so AppWorkspace always calls hooks in an identical order across renders.
  React.useEffect(() => {
    if (!isAuthenticated || !activeRoleDashboardLayout) return;
    if (activeNav === 'Profile' || (isSessionSuperAdmin && activeNav === 'Hyper Jump')) return;

    const normalized = normalizeRoleLayout(activeDashboardRoleKey, activeRoleDashboardLayout);
    const hiddenModuleIds = new Set(
      normalized.modules.filter((m) => m.visible === false).map((m) => m.id)
    );
    if (hiddenModuleIds.size === 0) return;

    const activeHidden =
      hiddenModuleIds.has(activeNav) ||
      (isMainGodownFgUser && isFgLedgerNavId(activeNav) && hiddenModuleIds.has('Main Godown FG Ledger'));
    if (!activeHidden) return;

    const isModulePermittedForUser = (modId) => {
      if (modId === 'chem-vendor-dir' || modId === 'pack-vendor-dir') return canViewVendorDir;
      if (isReadOnlyVoucherNav(modId)) return canAccessReadOnlyVouchers;
      if (
        isProductionTeamUser &&
        !isProductionPlannerAccount &&
        (modId === 'pp-issued-packing' ||
          modId === 'pp-packing' ||
          modId === 'pp-packing-logs' ||
          modId === 'fg-ledger-daybook')
      ) {
        return false;
      }
      return true;
    };

    const firstVisible = normalized.modules.find(
      (m) => m.visible !== false && isModulePermittedForUser(m.id)
    );
    if (firstVisible && firstVisible.id !== activeNav) {
      setActiveNav(firstVisible.id);
    }
  }, [
    isAuthenticated,
    isSessionSuperAdmin,
    activeDashboardRoleKey,
    activeRoleDashboardLayout,
    activeNav,
    isMainGodownFgUser,
    isProductionTeamUser,
    isProductionPlannerAccount,
    canViewVendorDir,
    canAccessReadOnlyVouchers
  ]);

  // Centralized sign-out used by Sidebar & ProfileView:
  //  1. audit the LOG_OUT (needs the still-valid access token; headers are captured immediately)
  //  2. wipe all in-memory state (token, query cache, ERP data, live stream) right away
  //  3. tell every other tab, then revoke the refresh-token family in the database
  const handleSignOut = React.useCallback(() => {
    const signingOutUser = currentUser;
    const sessionLog =
      signingOutUser && !isSuperAdminUser(signingOutUser)
        ? fetch(apiUrl('/api/logs/session'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: signingOutUser.id,
            user_name: signingOutUser.full_name,
            role_title: signingOutUser.role_title,
            unit_name: signingOutUser.unit_name,
            action_type: 'LOG_OUT'
          })
        }).catch(() => { })
        : Promise.resolve();
    resetClientState();
    setSignedOutNotice(`You have been securely signed out${signingOutUser?.full_name ? ` (${signingOutUser.full_name})` : ''}.`);
    setIsAuthenticated(false);
    broadcastAuth({ type: 'logout' });
    sessionLog.finally(() => {
      fetch(apiUrl('/api/auth/logout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'nygra-erp' },
        body: '{}'
      })
        .catch(() => { })
        .finally(() => clearAccessToken());
    });
  }, [currentUser, resetClientState]);

  // API Handlers
  const handleAddUser = async (userPayload) => {
    const res = await fetch(apiUrl('/api/users'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(currentUser?.id ? { 'x-actor-user-id': currentUser.id, 'x-actor-id': currentUser.id } : {})
      },
      body: JSON.stringify(userPayload)
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.user) {
      // Replace-or-append by id: a double submit or a replayed response must never list one person twice.
      setData((prev) => ({
        ...prev,
        users: [...(prev.users || []).filter((x) => x.id !== json.user.id), json.user]
      }));
    }
    await fetchBootstrap();
    return json;
  };

  const handleUpdateUser = async (userId, userPayload) => {
    const res = await fetch(apiUrl(`/api/users/${userId}`), {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(currentUser?.id ? { 'x-actor-user-id': currentUser.id, 'x-actor-id': currentUser.id } : {})
      },
      body: JSON.stringify({ ...userPayload, actor_id: currentUser?.id })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: json.error || 'Failed to update user profile.' };
    }
    if (json.user) {
      setData((prev) => ({
        ...prev,
        users: (prev.users || []).map((u) => (u.id === userId ? { ...u, ...json.user } : u))
      }));
    }
    await fetchBootstrap();
    return json;
  };

  const handleSaveStockThreshold = async (payload) => {
    const res = await fetch(apiUrl('/api/stock-thresholds'), {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(currentUser?.id ? { 'x-actor-user-id': currentUser.id, 'x-actor-id': currentUser.id } : {})
      },
      body: JSON.stringify({ ...payload, actor_id: currentUser?.id })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: json.error || 'Failed to update critical stock limit.' };
    }
    await fetchBootstrap();
    return json;
  };

  // For a Super Admin target the server does NOT delete: it raises a two-step deletion
  // request (202 + message) that the target must approve from their own account.
  const handleDeleteUser = async (userId, reason = '') => {
    const res = await fetch(apiUrl(`/api/users/${userId}`), {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...(currentUser?.id ? { 'x-actor-user-id': currentUser.id, 'x-actor-id': currentUser.id } : {})
      },
      body: JSON.stringify(reason ? { reason } : {})
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error || 'Failed to delete user.');
    }
    await fetchBootstrap();
    return json;
  };

  const handleToggleUserStatus = async (userId, nextIsActive) => {
    const res = await fetch(apiUrl(`/api/users/${userId}/status`), {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(currentUser?.id ? { 'x-actor-user-id': currentUser.id, 'x-actor-id': currentUser.id } : {})
      },
      body: JSON.stringify({ is_active: nextIsActive, actor: currentUser })
    });
    if (res.ok) {
      await fetchBootstrap();
    }
    return res.ok;
  };

  // Account status: 'active' | 'inactive' | 'suspended' (+ reason). Returns the server's answer.
  const handleSetUserStatus = async (userId, status, reason = '') => {
    const res = await fetch(apiUrl(`/api/users/${userId}/status`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, reason })
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) await fetchBootstrap();
    return { ...json, ok: res.ok, error: res.ok ? '' : json.error || 'Could not change the account status.' };
  };

  const handleBroadcast = async (bPayload) => {
    const res = await fetch(apiUrl('/api/broadcast'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(currentUser?.id ? { 'x-actor-user-id': currentUser.id, 'x-actor-id': currentUser.id } : {})
      },
      body: JSON.stringify(bPayload)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error || 'Failed to send ERP broadcast.');
    }
    await fetchBootstrap();
    return json;
  };

  const handleCreateGrn = async (grnPayload) => {
    await fetch(apiUrl('/api/grns'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(grnPayload)
    });
    fetchBootstrap();
  };

  const handleQcGrn = async (grnId, qcPayload) => {
    await fetch(apiUrl(`/api/grns/${grnId}/qc`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(qcPayload)
    });
    fetchBootstrap();
  };

  const handleCreateBatch = async (batchPayload) => {
    await fetch(apiUrl('/api/batches'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(batchPayload)
    });
    fetchBootstrap();
  };

  const handleAdvanceBatch = async (batchId) => {
    await fetch(apiUrl(`/api/batches/${batchId}/advance`), { method: 'POST' });
    fetchBootstrap();
  };




  const handleAddGodownOp = async (opPayload) => {
    const res = await fetch(apiUrl('/api/godown-ops'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(currentUser?.id ? { 'x-actor-user-id': currentUser.id, 'x-actor-id': currentUser.id } : {})
      },
      body: JSON.stringify(opPayload)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error || 'Stock operation rejected.');
    }
    await fetchBootstrap();
    return json;
  };

  const handleBatchIssuePacking = async (batchPayload) => {
    const res = await fetch(apiUrl('/api/godown-ops/batch-issue'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(currentUser?.id ? { 'x-actor-user-id': currentUser.id, 'x-actor-id': currentUser.id } : {})
      },
      body: JSON.stringify(batchPayload)
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      await fetchBootstrap();
    }
    return { ...json, ok: res.ok };
  };

  const handleSavePackingUnitWeight = async (weightPayload) => {
    const res = await fetch(apiUrl('/api/packing-unit-weights'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(weightPayload)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error || 'Failed to save unit weight.');
    }
    await fetchBootstrap();
    return json;
  };

  const handleBulkSavePackingUnitWeights = async (bulkPayload) => {
    const res = await fetch(apiUrl('/api/packing-unit-weights/bulk'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bulkPayload)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error || 'Failed to bulk save unit weights.');
    }
    await fetchBootstrap();
    return json;
  };

  const handleDeletePackingUnitWeight = async (skuName) => {
    const res = await fetch(apiUrl(`/api/packing-unit-weights/${encodeURIComponent(skuName)}`), {
      method: 'DELETE'
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error || 'Failed to delete unit weight.');
    }
    await fetchBootstrap();
    return json;
  };

  const handleDeleteGodownOp = async (opId) => {
    const res = await fetch(apiUrl(`/api/godown-ops/${opId}`), {
      method: 'DELETE',
      headers: currentUser?.id ? { 'x-actor-user-id': currentUser.id, 'x-actor-id': currentUser.id } : {}
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error || 'Unable to reverse godown entry.');
    }
    await fetchBootstrap();
    return json;
  };








  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#070B14]">
        <div className="flex items-center gap-3 text-xs font-semibold text-slate-500">
          <span className="w-4 h-4 rounded-full border-2 border-slate-300 border-t-[#0F3460] animate-spin" />
          Verifying secure session…
        </div>
      </div>
    );
  }

  // Redesigned Enterprise Sign-In Screen (Live White-Label & Customizer Connected)
  if (!isAuthenticated) {
    const brandCfg = sysConfig?.branding || {};
    const themeCfg = sysConfig?.theme || {};
    const loginLogo = brandCfg.logoLightUrl || '';
    const loginBanner = brandCfg.loginBannerUrl || '';
    const appTitle = brandCfg.appName || 'NYGRA ERP';
    const appMonogram = (brandCfg.monogram || 'NY').slice(0, 3);
    const appSub = brandCfg.appTagline || 'Enterprise ERP Access';
    return (
      <div className="min-h-dvh bg-[#F3F6FA] flex flex-col items-center justify-center p-4 sm:p-6">
        {loginLogo ? (
          <img
            src={loginLogo}
            alt={appTitle}
            className="w-16 h-16 rounded-2xl bg-white shadow-sm border border-slate-200/80 object-contain p-1.5 mb-6"
          />
        ) : (
          <div className="w-16 h-16 rounded-2xl bg-white shadow-sm border border-slate-200/80 flex flex-col items-center justify-center mb-6">
            <span
              className="text-lg font-extrabold tracking-tight"
              style={{ color: themeCfg.primaryColor || '#0F3460' }}
            >
              {appMonogram}
            </span>
            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400 truncate max-w-[56px]">
              {appTitle}
            </span>
          </div>
        )}

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 w-full max-w-md overflow-hidden">
          {loginBanner && (
            <div className="h-28 w-full bg-slate-900 overflow-hidden relative">
              <img src={loginBanner} alt="Login Banner" className="w-full h-full object-cover opacity-90" />
            </div>
          )}
          <div className="p-7 sm:p-8 space-y-6">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-600 text-[10px] font-semibold uppercase tracking-wider">
                <ShieldCheck className="w-3 h-3 text-[#0F3460]" />
                <span>{appSub}</span>
              </div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight pt-1">Sign In to {appTitle}</h1>
              <p className="text-xs text-slate-500 leading-relaxed">
                Enter your assigned username or registered phone number along with your password.
              </p>
            </div>

            <form
              autoComplete="off"
              onSubmit={async (e) => {
                e.preventDefault();
                setLoginError('');
                const idVal = String(loginIdentifier || '').trim();
                const pwdVal = String(loginPassword || '');
                if (!idVal || !pwdVal) {
                  setLoginError('Please enter both your username or phone number and your password.');
                  return;
                }
                setLoginLoading(true);
                try {
                  const res = await fetch(apiUrl('/api/auth/login'), {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: {
                      'Content-Type': 'application/json',
                      'X-Requested-With': 'nygra-erp'
                    },
                    body: JSON.stringify({ identifier: idVal, password: pwdVal })
                  });
                  const json = await res.json().catch(() => ({}));
                  if (!res.ok || !json.success || !json.user) {
                    setLoginError(
                      json.error ||
                      (res.status >= 500
                        ? `Backend API server is not responding (HTTP ${res.status}). Make sure the backend server (port 3001 / npm run server) is running and try again.`
                        : res.status === 429
                          ? 'Too many failed login attempts. Please wait before trying again.'
                          : res.status === 403
                            ? 'This account has been deactivated or blocked by security policy. Contact Administration.'
                            : 'Invalid username, phone number, or password.')
                    );
                    return;
                  }
                  const matchedUser = json.user;
                  // A different account than the one this tab last showed: never let its data linger
                  if (getSessionUserId() && getSessionUserId() !== matchedUser.id) resetClientState();
                  setAccessToken(json.accessToken, json.expiresIn, matchedUser.id);
                  broadcastAuth({ type: 'login', userId: matchedUser.id });
                  setData((prev) => {
                    const list = prev.users || [];
                    const exists = list.some((u) => u.id === matchedUser.id);
                    return {
                      ...prev,
                      users: exists
                        ? list.map((u) => (u.id === matchedUser.id ? { ...u, ...matchedUser } : u))
                        : [...list, matchedUser]
                    };
                  });
                  setAuthenticatedUserId(matchedUser.id);
                  setActiveRoleUserId(matchedUser.id);
                  const { isFg, isChem, isPack, isSubGodownStaff, isProductionTeam, isPurchaseManager, lockedChemSubTab: matchLockedTab } = getUserScope(matchedUser, data.userPermissions);
                  if (isSubGodownStaff) {
                    setActiveNav('Sub-Godowns');
                  } else if (isPurchaseManager) {
                    setActiveNav('pm-overview');
                  } else if (isProductionTeam) {
                    setActiveNav('pp-monitor');
                  } else if (matchLockedTab) {
                    setChemActiveSubTab(matchLockedTab);
                    setActiveNav(`chem-${matchLockedTab}`);
                  } else if (isFg) {
                    setActiveNav('Main Godown FG');
                  } else if (isChem) {
                    setChemActiveSubTab('dashboard');
                    setActiveNav('chem-dashboard');
                  } else if (isPack) {
                    setActiveNav('pack-monitor');
                  } else {
                    setActiveNav('Dashboard');
                  }
                  setLoginPassword('');
                  setSignedOutNotice('');
                  setIsAuthenticated(true);
                } catch (err) {
                  setLoginError('Unable to reach authentication server. Please verify the backend is running.');
                } finally {
                  setLoginLoading(false);
                }
              }}
              className="space-y-4"
            >
              {signedOutNotice && !loginError && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{signedOutNotice}</span>
                </div>
              )}

              {loginError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold leading-relaxed">
                  {loginError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Username or Phone Number
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                  <input
                    type="text"
                    name="username"
                    required
                    autoComplete="username"
                    value={loginIdentifier}
                    onChange={(e) => {
                      setLoginIdentifier(e.target.value);
                      if (loginError) setLoginError('');
                    }}
                    placeholder="Enter username or phone number"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 py-2.5 text-xs font-medium text-slate-900 focus:bg-white focus:border-[#0F3460] focus:outline-none transition-colors"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Accepts your account username or 10-digit registered phone number.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                  <PasswordInput
                    id="login-password"
                    name="password"
                    required
                    autoComplete="current-password"
                    visible={showLoginPassword}
                    onVisibleChange={setShowLoginPassword}
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      if (loginError) setLoginError('');
                    }}
                    placeholder="Enter your password"
                    inputClassName="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-10 py-2.5 text-xs font-medium text-slate-900 focus:bg-white focus:border-[#0F3460] focus:outline-none transition-colors"
                    iconClassName="w-4 h-4"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loginLoading}
                className="w-full py-2.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>{loginLoading ? 'Verifying Credentials...' : 'Sign In'}</span>
                {!loginLoading && <ArrowRight className="w-3.5 h-3.5" />}
              </button>
            </form>

            <p className="text-[11px] text-slate-400 text-center leading-relaxed pt-1 border-t border-slate-100">
              {brandCfg.supportEmail
                ? `Authorized personnel only. IT Helpdesk: ${brandCfg.supportEmail}${brandCfg.supportPhone ? ` · ${brandCfg.supportPhone}` : ''}`
                : 'Authorized personnel only. Contact Administration to reset credentials or activate accounts.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const handleHyperJumpToUser = (targetId) => {
    if (!isSessionSuperAdmin || !targetId) return;
    const selectedUser = data.users.find((u) => u.id === targetId);
    if (!selectedUser) return;
    if (selectedUser.is_active === 0 && !isSuperAdminUser(selectedUser)) return;
    setActiveRoleUserId(targetId);
    // Server-side RBAC-verified Hyper Jump audit & session switch (Super Admin exclusive)
    fetch(apiUrl('/api/hyper-jump/switch'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_user_id: selectedUser.id })
    }).then(() => fetchBootstrap()).catch(() => { });
    const { isFg, isChem, isPack, isSubGodownStaff, isProductionTeam, isPurchaseManager, lockedChemSubTab: selLockedTab } = getUserScope(selectedUser, data.userPermissions);
    if (isSubGodownStaff) {
      setActiveNav('Sub-Godowns');
    } else if (isPurchaseManager) {
      setActiveNav('pm-overview');
    } else if (isProductionTeam) {
      setActiveNav('pp-monitor');
    } else if (selLockedTab) {
      setChemActiveSubTab(selLockedTab);
      setActiveNav(`chem-${selLockedTab}`);
    } else if (isFg) {
      setActiveNav('Main Godown FG');
    } else if (isChem) {
      setChemActiveSubTab('dashboard');
      setActiveNav('chem-dashboard');
    } else if (isPack) {
      setActiveNav('pack-monitor');
    } else {
      setActiveNav('Dashboard');
    }
    setIsMobileMenuOpen(false);
  };

  const handleExitHyperJump = () => {
    if (!isSessionSuperAdmin) return;
    fetch(apiUrl('/api/hyper-jump/exit'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    }).catch(() => { });
    setActiveRoleUserId(authenticatedUserId);
    setActiveNav('Dashboard');
    setIsMobileMenuOpen(false);
  };

  // Super Admin goes straight into one sub-godown as themselves (leaving any Hyper Jump view),
  // so every entry they make there is recorded under their own name.
  const handleOpenSubGodownDirect = (godownId) => {
    if (!isSessionAdminOrSuperAdmin || !godownId) return;
    if (isSessionSuperAdmin && activeRoleUserId !== authenticatedUserId) setActiveRoleUserId(authenticatedUserId);
    setSubGodownFocusId(godownId);
    setActiveNav('Sub-Godowns');
    setIsMobileMenuOpen(false);
  };

  const effectiveActiveNav = (() => {
    if (isSessionSuperAdmin && activeNav === 'Hyper Jump') {
      return 'Hyper Jump';
    }
    if (isSubGodownStaffUser) {
      return activeNav === 'Profile' ? 'Profile' : 'Sub-Godowns';
    }
    if (isReadOnlyVoucherNav(activeNav)) {
      if (canAccessReadOnlyVouchers) return activeNav;
      return isProductionTeamUser ? 'pp-monitor' : 'Dashboard';
    }
    if (isPurchaseManagerUser) {
      return activeNav.startsWith('pm-') || activeNav === 'Profile' ? activeNav : 'pm-overview';
    }
    if (isProductionTeamUser) {
      const isAllowedProdNav =
        activeNav === 'pp-monitor' ||
        activeNav === 'pp-today' ||
        activeNav === 'pp-voucher' ||
        (isProductionPlannerAccount &&
          (activeNav === 'pp-issued-packing' ||
            activeNav === 'pp-packing' ||
            activeNav === 'pp-packing-logs' ||
            activeNav === 'fg-ledger-daybook')) ||
        activeNav === 'pp-logs' ||
        activeNav === 'Profile';
      return isAllowedProdNav ? activeNav : 'pp-monitor';
    }
    if (isSingleChemModuleUser) {
      return activeNav === 'Profile' ? 'Profile' : lockedChemNavId;
    }
    if (isMainGodownFgUser) {
      const isAllowedFgNav =
        activeNav === 'Despatch & Return' ||
        activeNav === 'Critical & Current FG Stock' ||
        activeNav === 'Log FG Damage' ||
        // The Finished Goods Log is granted to this team by the planner RBAC.
        activeNav === 'pp-fg-logs' ||
        activeNav === 'Profile' ||
        isFgLedgerNavId(activeNav);
      return isAllowedFgNav ? activeNav : 'Main Godown FG';
    }
    if (isChemicalOnlyUser) {
      return activeNav.startsWith('chem-') || activeNav === 'Profile' ? activeNav : 'chem-dashboard';
    }
    if (isPackingOnlyUser) {
      // 'pp-fg-logs' does not share the 'pack-' prefix, so it needs naming explicitly.
      return activeNav.startsWith('pack-') || activeNav === 'pp-fg-logs' || activeNav === 'Profile'
        ? activeNav
        : 'pack-monitor';
    }
    if (activeNav === 'Sub-Godowns' && !isCurrentUserAdminOrSuperAdmin) {
      return 'Dashboard';
    }
    if (
      !isCurrentUserSuperAdmin &&
      (activeNav === 'Logs' ||
        activeNav === 'Reports' ||
        activeNav === 'Advanced Export' ||
        activeNav === 'Admin' ||
        activeNav === 'Hyper Jump' ||
        activeNav === 'Catalog Setup' ||
        activeNav === 'Brand & Product Master' ||
        activeNav === 'System Customizer' ||
        activeNav === ROLE_LAYOUT_EDITOR_NAV_ID)
    ) {
      return 'Dashboard';
    }
    return activeNav;
  })();

  const handleNavClick = (navId, options = {}) => {
    const { fromSidebarParent = false, focusContext = null } = options;
    if (!fromSidebarParent) {
      setIsMobileMenuOpen(false);
    }
    if (focusContext) {
      setErpFocusContext({ ...focusContext, _ts: Date.now() });
    }
    if (navId === 'Hyper Jump') {
      if (isSessionSuperAdmin) {
        setActiveNav('Hyper Jump');
      } else {
        setActiveNav('Dashboard');
      }
      return;
    }
    if (isSubGodownStaffUser) {
      setActiveNav(navId === 'Profile' ? 'Profile' : 'Sub-Godowns');
      return;
    }
    if (isReadOnlyVoucherNav(navId)) {
      setActiveNav(canAccessReadOnlyVouchers ? navId : isProductionTeamUser ? 'pp-monitor' : 'Dashboard');
      return;
    }
    if (navId === 'Sub-Godowns' && !isCurrentUserAdminOrSuperAdmin) {
      setActiveNav('Dashboard');
      return;
    }
    if (!isCurrentUserSuperAdmin && (navId === 'Logs' || navId === 'Reports' || navId === 'Advanced Export' || navId === 'Admin' || navId === 'Catalog Setup' || navId === 'Brand & Product Master' || navId === 'System Customizer' || navId === ROLE_LAYOUT_EDITOR_NAV_ID)) {
      setActiveNav('Dashboard');
      return;
    }

    if (isPurchaseManagerUser) {
      if (navId.startsWith('pm-') || navId === 'Profile') {
        setActiveNav(navId);
      } else {
        setActiveNav('pm-overview');
      }
      return;
    }

    if (isProductionTeamUser) {
      if (isProductionPlannerAccount && navId === 'fg-ledger-daybook') {
        setFgActiveSubTab('daybook');
        setActiveNav('fg-ledger-daybook');
        return;
      }
      if (
        navId === 'pp-monitor' ||
        navId === 'pp-today' ||
        navId === 'pp-voucher' ||
        (isProductionPlannerAccount && (navId === 'pp-issued-packing' || navId === 'pp-packing' || navId === 'pp-packing-logs')) ||
        navId === 'pp-logs' ||
        navId === 'Profile'
      ) {
        setActiveNav(navId);
      } else {
        setActiveNav('pp-monitor');
      }
      return;
    }

    if (isSingleChemModuleUser && lockedChemNavId) {
      if (navId === 'Profile') {
        setActiveNav('Profile');
      } else {
        setChemActiveSubTab(lockedChemSubTab);
        setActiveNav(lockedChemNavId);
      }
      return;
    }

    // Handle collapsible parent groups for non-restricted / Super Admin sidebar
    if (!isMainGodownFgUser && !isChemicalOnlyUser && !isPackingOnlyUser) {
      if (navId === 'Main Godown FG') {
        const isAlreadyOnParent = effectiveActiveNav === 'Main Godown FG';
        if (fromSidebarParent && isAlreadyOnParent) {
          setExpandedNavGroups((prev) => ({ ...prev, fg: !prev.fg }));
        } else {
          setExpandedNavGroups((prev) => ({ ...prev, fg: true }));
          setFgActiveSubTab('register');
          setActiveNav('Main Godown FG');
        }
        return;
      }
      if (navId === 'Main Godown FG Ledger') {
        const isAlreadyOnLedgerGroup = isFgLedgerNavId(effectiveActiveNav);
        if (fromSidebarParent && isAlreadyOnLedgerGroup) {
          setExpandedNavGroups((prev) => ({ ...prev, fg: true, fgLedger: !prev.fgLedger }));
        } else {
          setExpandedNavGroups((prev) => ({ ...prev, fg: true, fgLedger: true }));
          setFgActiveSubTab('ledger');
          setActiveNav('fg-ledger-fg-ledger');
        }
        return;
      }
      if (FG_LEDGER_NAV_TO_SUBTAB[navId]) {
        setFgActiveSubTab(FG_LEDGER_NAV_TO_SUBTAB[navId]);
        setExpandedNavGroups((prev) => ({ ...prev, fg: true, fgLedger: true }));
        setActiveNav(navId);
        return;
      }
      if (navId === 'Critical & Current FG Stock' || navId === 'Log FG Damage' || navId === 'Despatch & Return') {
        setExpandedNavGroups((prev) => ({ ...prev, fg: true }));
        setActiveNav(navId);
        return;
      }

      if (navId === 'Chemicals Inventory') {
        const isAlreadyOnParent =
          effectiveActiveNav === 'Chemicals Inventory' || effectiveActiveNav === 'chem-dashboard';
        if (fromSidebarParent && isAlreadyOnParent) {
          setExpandedNavGroups((prev) => ({ ...prev, chem: !prev.chem }));
        } else {
          setChemActiveSubTab('dashboard');
          setExpandedNavGroups((prev) => ({ ...prev, chem: true }));
          setActiveNav('Chemicals Inventory');
        }
        return;
      }
      if (navId === 'chem-qc') {
        setChemActiveSubTab('dashboard');
        setExpandedNavGroups((prev) => ({ ...prev, chem: true }));
        setActiveNav('chem-dashboard');
        return;
      }
      if (navId.startsWith('chem-')) {
        setChemActiveSubTab(navId.replace('chem-', ''));
        setExpandedNavGroups((prev) => ({ ...prev, chem: true }));
        setActiveNav(navId);
        return;
      }

      if (navId === 'Packing Materials') {
        const isAlreadyOnParent =
          effectiveActiveNav === 'Packing Materials' || effectiveActiveNav === 'pack-register';
        if (fromSidebarParent && isAlreadyOnParent) {
          setExpandedNavGroups((prev) => ({ ...prev, pack: !prev.pack }));
        } else {
          setPackActiveSubTab('register');
          setExpandedNavGroups((prev) => ({ ...prev, pack: true }));
          setActiveNav('Packing Materials');
        }
        return;
      }
      if (navId.startsWith('pack-')) {
        setPackActiveSubTab(navId.replace('pack-', ''));
        setExpandedNavGroups((prev) => ({ ...prev, pack: true }));
        setActiveNav(navId);
        return;
      }
    }

    if (navId === 'chem-qc') {
      setChemActiveSubTab('dashboard');
      setExpandedNavGroups((prev) => ({ ...prev, chem: true }));
      setActiveNav('chem-dashboard');
      return;
    }
    if (navId.startsWith('chem-')) {
      setChemActiveSubTab(navId.replace('chem-', ''));
    } else if (navId === 'Chemicals Inventory') {
      setChemActiveSubTab('dashboard');
    }
    if (navId.startsWith('pack-')) {
      setPackActiveSubTab(navId.replace('pack-', ''));
    } else if (navId === 'Packing Materials') {
      setPackActiveSubTab('register');
    }
    if (isMainGodownFgUser) {
      if (navId === 'Main Godown FG Ledger') {
        const isAlreadyOnLedgerGroup = isFgLedgerNavId(effectiveActiveNav);
        if (fromSidebarParent && isAlreadyOnLedgerGroup) {
          setExpandedNavGroups((prev) => ({ ...prev, fgLedger: !prev.fgLedger }));
        } else {
          setExpandedNavGroups((prev) => ({ ...prev, fgLedger: true }));
          setFgActiveSubTab('ledger');
          setActiveNav('fg-ledger-fg-ledger');
        }
        return;
      }
      if (FG_LEDGER_NAV_TO_SUBTAB[navId]) {
        setFgActiveSubTab(FG_LEDGER_NAV_TO_SUBTAB[navId]);
        setExpandedNavGroups((prev) => ({ ...prev, fgLedger: true }));
        setActiveNav(navId);
        return;
      }
      if (navId === 'Main Godown FG') {
        setFgActiveSubTab('register');
        setActiveNav('Main Godown FG');
        return;
      }
      if (
        navId === 'Despatch & Return' ||
        navId === 'Critical & Current FG Stock' ||
        navId === 'Log FG Damage' ||
        navId === 'pp-fg-logs' ||
        navId === 'Profile'
      ) {
        setActiveNav(navId);
      } else {
        setFgActiveSubTab('register');
        setActiveNav('Main Godown FG');
      }
      return;
    }
    if (isChemicalOnlyUser && !canManagePurchaseOrders && navId === 'chem-vendors') {
      if (canViewVendorDir) {
        setChemActiveSubTab('vendor-dir');
        setActiveNav('chem-vendor-dir');
      } else {
        setChemActiveSubTab('dashboard');
        setActiveNav('chem-dashboard');
      }
      return;
    }
    if (isChemicalOnlyUser && !canViewVendorDir && navId === 'chem-vendor-dir') {
      setChemActiveSubTab('dashboard');
      setActiveNav('chem-dashboard');
      return;
    }
    if (isChemicalOnlyUser && !navId.startsWith('chem-') && navId !== 'Profile') {
      setActiveNav('chem-dashboard');
      return;
    }
    if (isPackingOnlyUser) {
      if (navId === 'pack-vendor-dir' && !canViewVendorDir) {
        setActiveNav('pack-monitor');
      } else if (navId.startsWith('pack-') || navId === 'pp-fg-logs' || navId === 'Profile') {
        setActiveNav(navId);
      } else if (navId === 'Packing Materials') {
        setActiveNav('pack-register');
      } else {
        setActiveNav('pack-monitor');
      }
      return;
    }
    setActiveNav(navId);
  };

  // Count unlinked Finished Goods SKUs for Super Admin Catalog Setup badge (hook-free after login early return)
  const linkedMasterNameSet = new Set(
    (data.productMasterProfiles || []).map((p) => String(p.product_name || '').trim().toLowerCase())
  );
  const unlinkedFgCount = (data.fgCatalog || []).filter(
    (fg) => fg.is_active !== 0 && !linkedMasterNameSet.has(String(fg.name || '').trim().toLowerCase())
  ).length;

  const NAV_ICON_REGISTRY = {
    LayoutGrid,
    Layers,
    Sparkles,
    Factory,
    Droplets,
    Package,
    FlaskConical,
    ClipboardList,
    History,
    FileSpreadsheet,
    Shield,
    Zap,
    Sliders,
    SlidersHorizontal,
    Boxes,
    FileText,
    Truck,
    Activity,
    ShoppingCart,
    BookOpen,
    Warehouse
  };

  const baseAllSidebarItems = [
    { id: 'Dashboard', label: 'Monitoring Dashboard', icon: LayoutGrid },
    ...(isCurrentUserSuperAdmin
      ? [
        {
          id: 'Brand & Product Master',
          label: 'Brand & Product Master',
          icon: Layers,
          count: (data.productMasterProfiles || []).length || null
        },
        {
          id: 'Catalog Setup',
          label: 'Catalog Setup',
          icon: Sparkles,
          count: unlinkedFgCount > 0 ? `${unlinkedFgCount} Sync` : 'PRO',
          isWarningBadge: unlinkedFgCount > 0
        }
      ]
      : []),
    { id: 'Main Godown FG', label: 'Main Godown FG', icon: Factory, count: (data.fgCatalog || []).length || null },
    ...(isCurrentUserAdminOrSuperAdmin
      ? [
          {
            id: 'Sub-Godowns',
            label: 'Sub-Godowns',
            icon: Warehouse,
            count:
              pendingSubGodownApprovals > 0
                ? `${pendingSubGodownApprovals} Pending`
                : (data.subGodowns || []).length || 4,
            isWarningBadge: pendingSubGodownApprovals > 0
          }
        ]
      : []),
    { id: 'Chemicals Inventory', label: 'Chemicals Inventory', icon: Droplets, count: (data.chemicalCatalog || []).length || 71 },
    { id: 'Packing Materials', label: 'Packing Materials', icon: Package, count: (data.packingCatalog || []).length || 174 },
    ...(hasExplicitPurchasePerm
      ? [{ id: 'pm-overview', label: 'Purchase Manager', icon: ShoppingCart, count: null }]
      : []),
    { id: 'Production & Formulas', label: 'Production & Formulas', icon: FlaskConical, count: (data.productionFormulas || []).length || null },
    { id: 'Production Planner', label: 'Production Planner', icon: ClipboardList, count: (data.productionVouchers || []).length || null },
    ...(isCurrentUserSuperAdmin
      ? [
        { id: 'Logs', label: 'Logs', icon: History },
        { id: 'Advanced Export', label: 'Advanced Export', icon: FileSpreadsheet },
        { id: 'Admin', label: 'Admin', icon: Shield },
        ...(isSessionSuperAdmin
          ? [{ id: 'Hyper Jump', label: 'Hyper Jump', icon: Zap, count: isHyperJumped ? 'LIVE' : 'SMART', isWarningBadge: isHyperJumped }]
          : []),
        { id: 'Data Archive', label: 'Data & Archive', icon: Database, count: null },
        { id: 'System Customizer', label: 'Enterprise Config Studio', icon: Sliders, count: 'STUDIO' }
      ]
      : [])
  ];

  // Apply dynamic No-Code Navigation ordering, visibility, custom labels, and terminology rules
  const navConfigMap = new Map(
    (Array.isArray(sysConfig?.navigation) ? sysConfig.navigation : []).map((n, idx) => [
      n.id,
      { ...n, order: typeof n.order === 'number' ? n.order : idx }
    ])
  );

  const allSidebarItems = baseAllSidebarItems
    .filter((item) => {
      // Never hide System Customizer, Role Layout Editor, Hyper Jump, or Dashboard for Super Admin so they cannot lock themselves out
      if (
        item.id === 'System Customizer' ||
        item.id === ROLE_LAYOUT_EDITOR_NAV_ID ||
        item.id === 'Hyper Jump' ||
        item.id === 'Dashboard'
      ) {
        return true;
      }
      const cfg = navConfigMap.get(item.id);
      if (cfg && cfg.enabled === false) return false;
      return true;
    })
    .map((item, fallbackIdx) => {
      const cfg = navConfigMap.get(item.id);
      const customIcon = cfg?.icon && NAV_ICON_REGISTRY[cfg.icon] ? NAV_ICON_REGISTRY[cfg.icon] : item.icon;
      const rawCfgLabel =
        (cfg?.label && String(cfg.label).trim()) ||
        (cfg?.customLabel && String(cfg.customLabel).trim()) ||
        '';
      const rawLabel =
        item.id === 'System Customizer' && (!rawCfgLabel || rawCfgLabel === 'System Customizer')
          ? item.label
          : rawCfgLabel || item.label;
      // Ensure Hyper Jump always renders directly below Admin unless explicitly repositioned
      const adminOrder = navConfigMap.get('Admin')?.order ?? 10;
      const resolvedOrder = cfg
        ? cfg.order
        : item.id === 'Hyper Jump'
          ? adminOrder + 0.5
          : 100 + fallbackIdx;
      return {
        ...item,
        icon: customIcon,
        label: translateTerm ? translateTerm(rawLabel) : rawLabel,
        _sortOrder: resolvedOrder
      };
    })
    .sort((a, b) => a._sortOrder - b._sortOrder);

  // Systematic sub-menus under the 'Main Godown FG Ledger' parent node:
  // 'Finished Goods Ledger' + 'Brand' + the 6 existing major Finished Goods sections
  const mainGodownFgLedgerSubItems = [
    { id: 'fg-ledger-fg-ledger', subTab: 'ledger', label: 'Finished Goods Ledger', icon: BookOpen, count: null },
    { id: 'fg-ledger-brand', subTab: 'brand', label: 'Brand', icon: Tag, count: (data.fgBrands || []).length || null },
    { id: 'fg-ledger-register', subTab: 'register', label: 'Finished Goods Stock Register', icon: Package, count: (data.fgCatalog || []).length || null },
    { id: 'fg-ledger-catalog', subTab: 'catalog', label: 'Brands & Products Master', icon: Layers, count: null },
    { id: 'fg-ledger-channels', subTab: 'channels', label: 'Hypermarket, Distributor & Branch Dispatches', icon: Truck, count: null },
    { id: 'fg-ledger-daybook', subTab: 'daybook', label: 'Finished Goods Daybook', icon: ClipboardList, count: null },
    { id: 'fg-ledger-batches', subTab: 'batches', label: 'Factory Floor → FG Batch Receipts', icon: Factory, count: null }
  ];

  // Dedicated feature navigation bar for Main Godown FG Staff
  const mainGodownFgSidebarItems = [
    { id: 'Main Godown FG', label: 'Main Godown FG', icon: Factory },
    { id: 'Main Godown FG Ledger', label: 'Main Godown FG Ledger', icon: BookOpen, count: mainGodownFgLedgerSubItems.length },
    { id: 'Critical & Current FG Stock', label: 'Critical & Current FG Stock', icon: Activity },
    { id: 'Log FG Damage', label: 'Log FG Damage', icon: ShieldAlert },
    { id: 'Despatch & Return', label: 'Despatch & Return', icon: FileText },
    // The Main Godown FG team is granted the Finished Goods Log by the planner RBAC; this is the
    // entry that finally reaches it.
    { id: 'pp-fg-logs', label: 'Finished Goods Log', icon: ClipboardList, count: null }
  ];

  // Dedicated side navigation bar for Production Planner / Production Team
  const activeTodayProdCount = (data.productionVouchers || []).filter((v) => !v.is_completed).length;
  const completedProdLogsCount = (data.productionVouchers || []).filter((v) => v.is_completed).length;
  const issuedPackingPendingCount = (data.packingJournals || []).filter((j) => !j.is_confirmed).length;
  const confirmedPackingLogsCount = (data.packingJournals || []).filter((j) => Boolean(j.is_confirmed)).length;

  const productionPlannerSidebarItems = [
    { id: 'pp-monitor', label: 'Production Monitor', icon: LayoutGrid, count: null },
    { id: 'pp-today', label: 'Issued Production', icon: Calendar, count: activeTodayProdCount || null },
    { id: 'pp-voucher', label: 'Production Voucher', icon: FlaskConical, count: (data.productionVouchers || []).length || null },
    ...(isProductionPlannerAccount
      ? [
        { id: 'pp-issued-packing', label: 'Issued Packing', icon: Clock, count: issuedPackingPendingCount || null },
        { id: 'pp-packing', label: 'Packing Journal', icon: Package, count: (data.packingJournals || []).length || null }
      ]
      : []),
    { id: 'pp-logs', label: 'Finished Production Register', icon: History, count: completedProdLogsCount || null },
    ...(isProductionPlannerAccount
      ? [
        { id: 'pp-packing-logs', label: 'Packing Journal Voucher Logs', icon: FileText, count: confirmedPackingLogsCount || null },
        { id: 'fg-ledger-daybook', label: 'FG Ledger', icon: BookOpen, count: null }
      ]
      : [])
  ];

  // Dedicated feature options in the side navigation bar for Chemical Godown Staff (Primary View = Chemical Monitor)
  // Vendor Directory is strictly shown ONLY to Admin, Purchase Manager, and Chemical Manager (hidden for Chemical In-Charge)
  // Extra-issue counts are rendered by the Chemical/Packing views on their own Daybook tabs

  const chemicalSidebarItems = [
    { id: 'chem-dashboard', label: 'Chemical Monitor', icon: LayoutGrid, count: null },
    { id: 'chem-register', label: 'Stock Register', icon: Droplets, count: (data.chemicalCatalog || []).length || 72 },
    // 'Extra Issued' is no longer a sidebar entry: it is a tab inside Daybook & Movements
    {
      id: 'chem-daybook',
      label: 'Daybook & Movements',
      icon: FileText,
      // Live ledger row count. Was hardcoded to the 949 rows of the retired static daybook,
      // which disagreed with the database once stock became DB-only.
      count: (data.godownOps || []).filter((op) => op.k === 'tx' && op.m === 'ch').length
    },
    ...(canManagePurchaseOrders
      ? [{ id: 'chem-vendors', label: 'Vendors & POs', icon: ShoppingCart, count: 14 }]
      : canViewVendorDir
        ? [{ id: 'chem-vendor-dir', label: 'Vendor Directory', icon: Building2, count: (data.chemicalVendors || []).length || 14 }]
        : []),
    { id: 'chem-mrp', label: 'Ingredients Reorder', icon: Flame, count: 26 },
    { id: 'chem-reports', label: 'Safety & Audit', icon: Shield, count: null }
  ];

  // Live unconfigured SKU count for Caps, Sleeves & Stickers missing a saved gram weight
  const weightConfiguredSkuSet = new Set(
    (data.packingUnitWeights || [])
      .filter((w) => Number(w.unit_weight_grams) > 0)
      .map((w) => String(w.sku_name || '').toLowerCase())
  );
  const weightDispensedSkus = PK_ITEMS_FULL.filter(
    (it) => it.c === 'Caps' || it.c === 'Sleeves' || it.c === 'Stickers'
  );
  const unconfiguredWeightCount = weightDispensedSkus.filter(
    (it) => !weightConfiguredSkuSet.has(String(it.n || '').toLowerCase())
  ).length;

  // Dedicated side navigation bar for Packing Materials Godown Staff (U-GODOWN-PACK — Weight-Dispensed Categories: Caps, Stickers, Sleeves, Pouches & Sacks; Bottles & Outer Boxes excluded)
  const activeWeightPackCount = PK_ITEMS_FULL.filter(
    (it) => it.c !== 'Bottles' && it.c !== 'Outer Boxes'
  ).length;
  const packingMaterialsSidebarItems = [
    { id: 'pack-monitor', subTab: 'monitor', label: 'Packing Monitor', icon: LayoutGrid, count: null },
    { id: 'pack-register', subTab: 'register', label: 'Packing Materials', icon: Package, count: activeWeightPackCount },
    { id: 'pack-calculator', subTab: 'calculator', label: 'Smart Packing Allocation', icon: Scale, count: null },
    {
      id: 'pack-stickers',
      subTab: 'stickers',
      label: 'Sticker Batch Selector',
      icon: Tag,
      count: '5 Brands'
    },
    {
      id: 'pack-weights',
      subTab: 'weights',
      label: 'Unit Weight Master',
      icon: SlidersHorizontal,
      count: unconfiguredWeightCount > 0 ? `${unconfiguredWeightCount} Setup` : null,
      isWarningBadge: unconfiguredWeightCount > 0
    },
    { id: 'pack-kits', subTab: 'kits', label: 'Packaging Journal Studio', icon: Layers, count: null },
    { id: 'pack-daybook', subTab: 'daybook', label: 'Godown Daybook & Ledger', icon: ClipboardList, count: null },
    { id: 'pack-reorder', subTab: 'reorder', label: 'Packing Materials Reorder', icon: Flame, count: null },
    ...(canViewVendorDir
      ? [{ id: 'pack-vendor-dir', subTab: 'vendor-dir', label: 'Vendor Directory', icon: Building2, count: (data.packingVendors || []).length || 14 }]
      : []),
    // The Packing team is granted the Finished Goods Log by the planner RBAC; this is the entry
    // that finally reaches it.
    { id: 'pp-fg-logs', label: 'Finished Goods Log', icon: ClipboardList, count: null }
  ];

  const pendingQcCount = data.grns.filter((g) => g.qc_status === 'Pending QC Inspection').length;

  // Dedicated side navigation bars for single-module Chemical roles (Vendors & POs, MRP & Reorder, Safety & Audit)
  const singleChemModuleSidebarItems = lockedChemSubTab === 'mrp'
    ? [{ id: 'chem-mrp', label: 'Ingredients Reorder', icon: Flame, count: null }]
    : lockedChemSubTab === 'reports'
      ? [{ id: 'chem-reports', label: 'Safety & Audit', icon: Shield, count: null }]
      : lockedChemSubTab === 'vendors'
        ? [{ id: 'chem-vendors', label: 'Vendors & POs', icon: ShoppingCart, count: 14 }]
        : [];

  // Dedicated side navigation bar for Purchase Manager (Chemicals + Packing Procurement; excludes Safety Audit)
  const pendingPurchaseRequestsCount =
    (data.ingredientPurchaseRequests || []).filter((r) => !r.status || r.status === 'Pending' || r.status === 'Submitted').length +
    (data.packingPurchaseRequests || []).filter((r) => !r.status || r.status === 'Pending' || r.status === 'Submitted').length;

  const uniquePurchaseVendorCount =
    new Set((data.chemicalVendors || []).map((v) => String(v.vendor || '').trim().toLowerCase()).filter(Boolean)).size +
    new Set((data.packingVendors || []).map((v) => String(v.vendor || '').trim().toLowerCase()).filter(Boolean)).size;

  const purchaseManagerSidebarItems = [
    { id: 'pm-overview', label: 'Purchase Dashboard', icon: LayoutGrid, count: null },
    { id: 'pm-purchase-requests', label: 'Purchase Requests', icon: ClipboardList, count: pendingPurchaseRequestsCount > 0 ? pendingPurchaseRequestsCount : (data.ingredientPurchaseRequests || []).length + (data.packingPurchaseRequests || []).length || null },
    { id: 'pm-vendors-directory', label: 'Vendors Directory', icon: Building2, count: uniquePurchaseVendorCount || 18 },
    { id: 'pm-chem-monitor', label: 'Chemical Monitor', icon: FlaskConical, count: (data.chemicalCatalog || []).length || 72 },
    { id: 'pm-chem-vendors', label: 'Chemical POs', icon: ShoppingCart, count: (data.chemicalVendors || []).length || 14 },
    { id: 'pm-pack-monitor', label: 'Packing Monitor', icon: Package, count: (data.packingCatalog || []).length || 174 },
    { id: 'pm-pack-vendors', label: 'Packing Materials POs', icon: Truck, count: (data.packingVendors || []).length || 14 }
  ];

  const subGodownStaffSidebarItems = [
    { id: 'Sub-Godowns', label: currentUser?.unit_name || 'My Sub-Godown', icon: Warehouse, count: null }
  ];

  const baseScopedSidebarItems = isSubGodownStaffUser
    ? subGodownStaffSidebarItems
    : isPurchaseManagerUser
    ? purchaseManagerSidebarItems
    : isProductionTeamUser
      ? productionPlannerSidebarItems
      : isSingleChemModuleUser
        ? singleChemModuleSidebarItems
        : isMainGodownFgUser
          ? mainGodownFgSidebarItems
          : isChemicalOnlyUser
            ? chemicalSidebarItems
            : isPackingOnlyUser
              ? packingMaterialsSidebarItems
              : allSidebarItems;

  // Dedicated Read-Only voucher monitoring pages accessible to ALL user accounts EXCEPT Admin, Super Admin & Production Planner
  const readOnlyVoucherSidebarItems = canAccessReadOnlyVouchers
    ? [
      {
        id: RO_ISSUED_PROD_NAV,
        label: 'Issued Production Voucher',
        icon: FlaskConical,
        count: activeTodayProdCount || null
      },
      {
        id: RO_ISSUED_PACK_NAV,
        label: 'Issued Packing Voucher',
        icon: Package,
        count: issuedPackingPendingCount || null
      }
    ]
    : [];

  // Studio terminology rules (e.g. Godown -> Warehouse) apply to every team's menu, not
  // only the Super Admin one. allSidebarItems is already translated above, and
  // translating twice would re-apply a rule whose replacement contains the original.
  const translateNavLabels = (items) =>
    translateTerm ? items.map((item) => ({ ...item, label: translateTerm(item.label) })) : items;
  const translatedScopedSidebarItems =
    baseScopedSidebarItems === allSidebarItems ? baseScopedSidebarItems : translateNavLabels(baseScopedSidebarItems);

  const scopedSidebarWithReadOnlyVouchers =
    readOnlyVoucherSidebarItems.length > 0
      ? [...translatedScopedSidebarItems, ...translateNavLabels(readOnlyVoucherSidebarItems)]
      : translatedScopedSidebarItems;

  // Apply Super Admin per-role saved module visibility & order to the active user's sidebar
  const roleOrderedSidebarItems = applyRoleModuleLayoutToSidebar(
    activeDashboardRoleKey,
    scopedSidebarWithReadOnlyVouchers,
    activeRoleDashboardLayout
  );

  // Keep Hyper Jump accessible from any impersonated restricted sidebar so Super Admin can switch or exit anytime
  const sidebarItems =
    isSessionSuperAdmin && !roleOrderedSidebarItems.some((item) => item.id === 'Hyper Jump')
      ? [
        ...roleOrderedSidebarItems,
        { id: 'Hyper Jump', label: 'Hyper Jump', icon: Zap, count: isHyperJumped ? 'LIVE' : 'SMART', isWarningBadge: isHyperJumped }
      ]
      : roleOrderedSidebarItems;

  const getHeaderTitle = (nav) => {
    if (nav === 'Dashboard') return isCurrentUserSuperAdmin ? 'Super Admin Monitoring Dashboard' : 'Admin Monitoring Dashboard';
    if (nav === 'Sub-Godowns') return isSubGodownStaffUser ? (currentUser?.unit_name || 'Sub-Godown Inventory & Ledger') : 'Sub-Godowns — Decoupled Multi-Godown Inventory & Ledger';
    if (nav === 'Hyper Jump') return 'Hyper Jump — Dynamic Perspective Switcher';
    if (nav === 'Logs' || nav === 'Reports') return 'System Audit & Activity Logs';
    if (nav === 'Advanced Export') return 'Advanced Export Dashboard (Excel & Google Sheets)';
    if (nav === 'Brand & Product Master') return translateTerm('Brand & Product Master (Relational BOM Hub)');
    if (nav === 'Catalog Setup') return translateTerm('Catalog Setup Studio (Super Admin Exclusive)');
    if (nav === 'System Customizer') return 'Enterprise Configuration Studio';
    if (nav === ROLE_LAYOUT_EDITOR_NAV_ID) return 'Enterprise Configuration Studio — Role Canvas';
    if (nav === 'Main Godown FG Ledger') return 'Main Godown FG Ledger';
    if (nav === 'fg-ledger-fg-ledger') return 'Main Godown FG Ledger — Finished Goods Ledger';
    if (nav === 'fg-ledger-brand') return 'Main Godown FG Ledger — Brand';
    if (nav === 'fg-ledger-register') return 'Main Godown FG Ledger — Finished Goods Stock Register';
    if (nav === 'fg-ledger-catalog') return 'Main Godown FG Ledger — Brands & Products Master';
    if (nav === 'fg-ledger-channels') return 'Main Godown FG Ledger — Hypermarket, Distributor & Branch Dispatches';
    if (nav === 'fg-ledger-daybook') return isProductionPlannerAccount ? 'Main Godown — FG Ledger' : 'Main Godown FG Ledger — Finished Goods Daybook';
    if (nav === 'fg-ledger-batches') return 'Main Godown FG Ledger — Factory Floor → FG Batch Receipts';
    if (nav === 'Critical & Current FG Stock') return translateTerm('Critical & Current Finished Goods Stock (Quick & Smart View)');
    if (nav === 'Log FG Damage') return 'Finished Goods Damage & Breakage Incident Management';
    if (nav === 'pm-overview') return 'Purchase Manager Dashboard';
    if (nav === 'pm-purchase-requests') return 'Purchase Requests';
    if (nav === 'pm-vendors-directory') return 'Vendors Directory';
    if (nav === 'pm-chem-monitor') return 'Chemical Monitor Dashboard';
    if (nav === 'pm-chem-vendors') return 'Chemical POs';
    if (nav === 'pm-pack-monitor') return 'Packing Materials Monitor Dashboard';
    if (nav === 'pm-pack-vendors') return 'Packing Materials POs';
    if (nav === 'chem-dashboard') return 'Chemical Monitor Dashboard';
    if (nav === 'chem-register') return 'Chemical Master Stock Register';
    if (nav === 'chem-daybook') return 'Chemical Daybook & Stock Movements';
    if (nav === 'chem-extra-issued') return 'Chemical Daybook & Stock Movements — Extra Issued';
    if (nav === 'chem-vendors') return 'Approved Chemical Vendors & POs';
    if (nav === 'chem-vendor-dir') return 'Chemical Approved Vendor Directory';
    if (nav === 'chem-mrp') return 'Ingredients Reorder';
    if (nav === 'chem-reports') return 'Chemical Safety Data (MSDS) & Audit';
    if (nav === 'pack-monitor') return 'Packing Materials Monitor Dashboard';
    if (nav === 'pack-register' || nav === 'Packing Materials') return 'Packaging Inventory & Precision Dispensing Suite';
    if (nav === 'pack-calculator') return 'Smart Packing Allocation';
    if (nav === 'pack-stickers') return 'Brand-Based Single & Combo Batch Sticker Selector';
    if (nav === 'pack-weights') return 'Unit Weight Master';
    if (nav === 'pack-kits') return 'Packaging Journal Studio';
    if (nav === 'pack-daybook' || nav === 'pack-extra-issued') return 'Godown Daybook & Ledger';
    if (nav === 'pack-reorder') return 'Packing Materials Reorder';
    if (nav === 'pack-vendor-dir') return 'Packing Approved Vendor Directory';
    if (nav === 'Production Planner') return 'Production Planner — Monitoring & Operations Suite';
    if (nav === 'pp-monitor') return 'Production Planner — Monitoring Dashboard';
    if (nav === 'pp-today') return 'Production Planner — Issued Production';
    if (nav === 'pp-voucher') return 'Production Planner — Production Voucher';
    if (nav === 'pp-issued-packing') return 'Production Planner — Issued Packing';
    if (nav === 'pp-packing') return 'Production Planner — Packing Journal';
    if (nav === 'pp-logs') return 'Production Planner — Finished Production Register';
    if (nav === 'pp-packing-logs') return 'Production Planner — Packing Journal Voucher Logs';
    if (nav === 'pp-fg-logs') return 'Finished Goods Log — Packed & Stocked Batches';
    if (nav === RO_ISSUED_PROD_NAV) return 'Issued Production Voucher';
    if (nav === RO_ISSUED_PACK_NAV) return 'Issued Packing Voucher';
    return nav;
  };

  const isWidePage =
    effectiveActiveNav === 'Dashboard' ||
    effectiveActiveNav === 'Sub-Godowns' ||
    effectiveActiveNav === 'Main Godown FG' ||
    isFgLedgerNavId(effectiveActiveNav) ||
    effectiveActiveNav === 'Main Godown (Finished Goods)' ||
    effectiveActiveNav === 'Critical & Current FG Stock' ||
    effectiveActiveNav === 'Log FG Damage' ||
    effectiveActiveNav === 'Factory & Godowns' ||
    effectiveActiveNav === 'Despatch & Return' ||
    effectiveActiveNav === 'Despatch & Receiving' ||
    effectiveActiveNav === 'Chemicals Inventory' ||
    effectiveActiveNav.startsWith('chem-') ||
    effectiveActiveNav.startsWith('pm-') ||
    effectiveActiveNav === 'Packing Materials' ||
    effectiveActiveNav.startsWith('pack-') ||
    effectiveActiveNav === 'Production & Formulas' ||
    effectiveActiveNav === 'Production Planner' ||
    effectiveActiveNav.startsWith('pp-') ||
    isReadOnlyVoucherNav(effectiveActiveNav) ||
    effectiveActiveNav === 'Brand & Product Master' ||
    effectiveActiveNav === 'Catalog Setup' ||
    effectiveActiveNav === 'Hyper Jump' ||
    effectiveActiveNav === 'System Customizer' ||
    effectiveActiveNav === ROLE_LAYOUT_EDITOR_NAV_ID ||
    effectiveActiveNav === 'Advanced Export';

  const activeLogoUrl =
    (themeMode === 'dark' || themeMode === 'oled') && sysConfig?.branding?.logoDarkUrl
      ? sysConfig.branding.logoDarkUrl
      : sysConfig?.branding?.logoLightUrl || '';

  const effectiveSidebarCollapsed = isMobileMenuOpen ? false : isSidebarCollapsed;
  const mobileBottomNavItems = sidebarItems.slice(0, 4);

  // A Super Admin set this account's password and asked for it to be replaced: nothing else is
  // usable until it is (the server refuses other writes with PASSWORD_CHANGE_REQUIRED).
  if (Number(authenticatedUser?.must_change_password) === 1) {
    return <ForcedPasswordChange user={authenticatedUser} onDone={fetchBootstrap} onSignOut={handleSignOut} />;
  }

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip flex bg-[#F8FAFC] text-slate-900 print:bg-white">
      {/* Mobile Off-Canvas Backdrop (<768px) */}
      {isMobileMenuOpen && (
        <div
          role="presentation"
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-[1px] md:hidden print:hidden"
        />
      )}

      {/* Adaptive Left Navigation: Mobile Slide-Over Drawer (<768px) | Tablet Icon Rail (768–1023px) | Desktop Full Sidebar (>=1024px) */}
      <aside
        className={`${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
          } ${effectiveSidebarCollapsed ? 'w-20' : 'w-[82vw] max-w-[280px] md:w-60'
          } fixed md:sticky top-0 left-0 z-50 md:z-30 h-dvh overflow-y-auto bg-white border-r border-slate-200/80 flex flex-col justify-between shrink-0 select-none transition-all duration-200 print:hidden`}
      >
        <div>
          {/* Top Brand Header (Live White-Label Connected) */}
          <div
            className={`h-16 ${effectiveSidebarCollapsed ? 'px-2 justify-center gap-1' : 'px-5 justify-between'
              } flex items-center border-b border-slate-100`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {activeLogoUrl ? (
                <img
                  src={activeLogoUrl}
                  alt={sysConfig?.branding?.appName || 'ERP Logo'}
                  className="w-9 h-9 rounded-xl object-contain bg-slate-50 border border-slate-200/80 p-0.5 shrink-0"
                />
              ) : (
                <div
                  className="w-9 h-9 rounded-xl border border-[#0F3460]/20 dark:border-blue-400/35 bg-[#0F3460]/10 dark:bg-blue-500/20 flex flex-col items-center justify-center shrink-0"
                >
                  <span className="text-xs font-black leading-none text-[#0F3460] dark:text-blue-200">
                    {(sysConfig?.branding?.monogram || 'NY').slice(0, 3)}
                  </span>
                  <span className="text-[7px] font-bold text-slate-700 dark:text-slate-300">ERP</span>
                </div>
              )}
              {!effectiveSidebarCollapsed && (
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 tracking-tight truncate">
                    {sysConfig?.branding?.appName || 'NYGRA'}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-400 truncate">
                    {isPurchaseManagerUser
                      ? translateTerm('Purchase Manager Scope')
                      : isProductionTeamUser
                        ? translateTerm('Production Team Scope')
                        : isLabQcOnlyUser
                          ? translateTerm('Lab & QC Release Scope')
                          : isMrpOnlyUser
                            ? translateTerm('Ingredients Reorder Scope')
                            : isSafetyAuditOnlyUser
                              ? translateTerm('Safety & Audit Scope')
                              : isVendorsPoOnlyUser
                                ? translateTerm('Vendors & POs Scope')
                                : isMainGodownFgUser
                                  ? translateTerm('Main Godown FG Scope')
                                  : isChemicalOnlyUser
                                    ? translateTerm('Chemical Godown Scope')
                                    : isPackingOnlyUser
                                      ? translateTerm('Packing Godown Scope')
                                      : translateTerm(sysConfig?.branding?.appTagline || 'Manufacturing & Depots')}
                  </div>
                </div>
              )}
            </div>
            {/* Mobile Close Drawer Button */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(false)}
              title="Close Navigation Menu"
              className="md:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            {/* Tablet/Desktop Collapse Toggle */}
            <button
              type="button"
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              title={effectiveSidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
              className="hidden md:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {effectiveSidebarCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Nav Links */}
          <nav className="p-3 space-y-1">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const isNonRestricted = !isPurchaseManagerUser && !isProductionTeamUser && !isMainGodownFgUser && !isChemicalOnlyUser && !isPackingOnlyUser;

              const isFgParent = isNonRestricted && item.id === 'Main Godown FG';
              const isFgLedgerTopParent = isMainGodownFgUser && item.id === 'Main Godown FG Ledger';
              const isChemParent = isNonRestricted && item.id === 'Chemicals Inventory';
              const isPackParent = isNonRestricted && item.id === 'Packing Materials';
              const isCollapsibleParent = isFgParent || isFgLedgerTopParent || isChemParent || isPackParent;

              const isFgLedgerChildActive = isFgLedgerNavId(effectiveActiveNav);
              const isFgChildActive =
                isFgLedgerChildActive ||
                effectiveActiveNav === 'Critical & Current FG Stock' ||
                effectiveActiveNav === 'Log FG Damage' ||
                effectiveActiveNav === 'Despatch & Return';
              const isChemChildActive =
                effectiveActiveNav.startsWith('chem-') && effectiveActiveNav !== 'chem-dashboard';
              const isPackChildActive =
                effectiveActiveNav.startsWith('pack-') && effectiveActiveNav !== 'pack-register';

              const isGroupExpanded = isFgParent
                ? expandedNavGroups.fg
                : isFgLedgerTopParent
                  ? expandedNavGroups.fgLedger
                  : isChemParent
                    ? expandedNavGroups.chem
                    : isPackParent
                      ? expandedNavGroups.pack
                      : false;

              const isChildActiveInGroup = isFgParent
                ? isFgChildActive
                : isFgLedgerTopParent
                  ? isFgLedgerChildActive
                  : isChemParent
                    ? isChemChildActive
                    : isPackParent
                      ? isPackChildActive
                      : false;

              const isActive = isPackParent
                ? effectiveActiveNav === 'Packing Materials' || effectiveActiveNav === 'pack-register'
                : isChemParent
                  ? effectiveActiveNav === 'Chemicals Inventory' || effectiveActiveNav === 'chem-dashboard'
                  : isFgLedgerTopParent
                    ? effectiveActiveNav === 'Main Godown FG Ledger'
                    : effectiveActiveNav === item.id;

              return (
                <React.Fragment key={item.id}>
                  <button
                    type="button"
                    title={effectiveSidebarCollapsed ? item.label : undefined}
                    onClick={() => handleNavClick(item.id, { fromSidebarParent: isCollapsibleParent })}
                    className={`w-full flex items-center ${effectiveSidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3.5'
                      } py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${isActive
                        ? 'bg-[#EFF6FF] text-[#1D4ED8] font-bold shadow-2xs'
                        : isChildActiveInGroup
                          ? 'bg-slate-50/90 text-slate-900 font-bold'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${isActive
                        ? 'text-[#2563EB]'
                        : isChildActiveInGroup
                          ? 'text-slate-700'
                          : 'text-slate-500'
                        }`}
                    />
                    {!effectiveSidebarCollapsed && (
                      <div className="flex-1 flex items-center justify-between gap-1.5 text-left min-w-0">
                        <span className="truncate">{item.label}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.count !== undefined && item.count !== null && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${item.isWarningBadge
                                ? isActive
                                  ? 'bg-amber-100 text-amber-800 border border-amber-300/80'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200/90'
                                : isActive
                                  ? 'bg-[#2563EB] text-white'
                                  : 'bg-slate-100 text-slate-500'
                                }`}
                            >
                              {item.count}
                            </span>
                          )}
                          {isCollapsibleParent && (
                            isGroupExpanded ? (
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform duration-150 ${isActive ? 'text-[#2563EB]' : 'text-slate-400'
                                  }`}
                              />
                            ) : (
                              <ChevronRight
                                className={`w-3.5 h-3.5 transition-transform duration-150 ${isActive ? 'text-[#2563EB]' : 'text-slate-400'
                                  }`}
                              />
                            )
                          )}
                        </div>
                      </div>
                    )}
                  </button>

                  {/* Collapsible Main Godown FG Sub-Navigation Group for Non-Restricted / Super Admin Roles */}
                  {isFgParent && isGroupExpanded && !effectiveSidebarCollapsed && (
                    <div className="pl-3 pr-0.5 py-1 space-y-1 border-l border-slate-200/90 ml-5 my-0.5">
                      {mainGodownFgSidebarItems.slice(1).map((sub) => {
                        const SubIcon = sub.icon;
                        const isNestedFgLedgerParent = sub.id === 'Main Godown FG Ledger';
                        const isSubActive = isNestedFgLedgerParent
                          ? effectiveActiveNav === 'Main Godown FG Ledger'
                          : effectiveActiveNav === sub.id;
                        const isNestedLedgerHighlight = isNestedFgLedgerParent && isFgLedgerChildActive;
                        return (
                          <React.Fragment key={sub.id}>
                            <button
                              type="button"
                              onClick={() => handleNavClick(sub.id, { fromSidebarParent: isNestedFgLedgerParent })}
                              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${isSubActive
                                ? 'bg-[#EFF6FF] text-[#1D4ED8] font-bold shadow-2xs'
                                : isNestedLedgerHighlight
                                  ? 'bg-slate-50/90 text-slate-900 font-bold'
                                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                }`}
                            >
                              <SubIcon
                                className={`w-4 h-4 shrink-0 ${isSubActive
                                  ? 'text-[#2563EB]'
                                  : isNestedLedgerHighlight
                                    ? 'text-slate-700'
                                    : 'text-slate-400'
                                  }`}
                              />
                              <div className="flex-1 flex items-center justify-between gap-1.5 text-left min-w-0">
                                <span className="truncate">{translateTerm ? translateTerm(sub.label) : sub.label}</span>
                                {isNestedFgLedgerParent && (
                                  <div className="flex items-center gap-1 shrink-0">
                                    <span
                                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${isNestedLedgerHighlight
                                        ? 'bg-[#2563EB] text-white'
                                        : 'bg-slate-100 text-slate-500'
                                        }`}
                                    >
                                      {mainGodownFgLedgerSubItems.length}
                                    </span>
                                    {expandedNavGroups.fgLedger ? (
                                      <ChevronDown className={`w-3.5 h-3.5 ${isNestedLedgerHighlight ? 'text-[#2563EB]' : 'text-slate-400'}`} />
                                    ) : (
                                      <ChevronRight className={`w-3.5 h-3.5 ${isNestedLedgerHighlight ? 'text-[#2563EB]' : 'text-slate-400'}`} />
                                    )}
                                  </div>
                                )}
                              </div>
                            </button>

                            {isNestedFgLedgerParent && expandedNavGroups.fgLedger && (
                              <div className="pl-2.5 pr-0.5 py-1 space-y-0.5 border-l border-blue-200/90 ml-4 my-0.5">
                                {mainGodownFgLedgerSubItems.map((ledgerSub) => {
                                  const LedgerSubIcon = ledgerSub.icon;
                                  const isLedgerSubActive = effectiveActiveNav === ledgerSub.id;
                                  return (
                                    <button
                                      key={ledgerSub.id}
                                      type="button"
                                      title={ledgerSub.label}
                                      onClick={() => handleNavClick(ledgerSub.id)}
                                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${isLedgerSubActive
                                        ? 'bg-[#EFF6FF] text-[#1D4ED8] font-bold shadow-2xs'
                                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                        }`}
                                    >
                                      <LedgerSubIcon
                                        className={`w-3.5 h-3.5 shrink-0 ${isLedgerSubActive ? 'text-[#2563EB]' : 'text-slate-400'
                                          }`}
                                      />
                                      <div className="flex-1 flex items-center justify-between gap-1 text-left min-w-0">
                                        <span className="truncate">{ledgerSub.label}</span>
                                        {ledgerSub.count !== null && ledgerSub.count !== undefined && (
                                          <span
                                            className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold shrink-0 ${isLedgerSubActive
                                              ? 'bg-[#2563EB] text-white'
                                              : 'bg-slate-100 text-slate-500'
                                              }`}
                                          >
                                            {ledgerSub.count}
                                          </span>
                                        )}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  )}

                  {/* Collapsible Main Godown FG Ledger Sub-Navigation Group for Main Godown FG Staff */}
                  {isFgLedgerTopParent && isGroupExpanded && !effectiveSidebarCollapsed && (
                    <div className="pl-3 pr-0.5 py-1 space-y-0.5 border-l border-blue-200/90 ml-5 my-0.5">
                      {mainGodownFgLedgerSubItems.map((ledgerSub) => {
                        const LedgerSubIcon = ledgerSub.icon;
                        const isLedgerSubActive = effectiveActiveNav === ledgerSub.id;
                        return (
                          <button
                            key={ledgerSub.id}
                            type="button"
                            title={ledgerSub.label}
                            onClick={() => handleNavClick(ledgerSub.id)}
                            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${isLedgerSubActive
                              ? 'bg-[#EFF6FF] text-[#1D4ED8] font-bold shadow-2xs'
                              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                              }`}
                          >
                            <LedgerSubIcon
                              className={`w-3.5 h-3.5 shrink-0 ${isLedgerSubActive ? 'text-[#2563EB]' : 'text-slate-400'
                                }`}
                            />
                            <div className="flex-1 flex items-center justify-between gap-1 text-left min-w-0">
                              <span className="truncate">{ledgerSub.label}</span>
                              {ledgerSub.count !== null && ledgerSub.count !== undefined && (
                                <span
                                  className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold shrink-0 ${isLedgerSubActive
                                    ? 'bg-[#2563EB] text-white'
                                    : 'bg-slate-100 text-slate-500'
                                    }`}
                                >
                                  {ledgerSub.count}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Collapsible Chemicals Inventory Sub-Navigation Group for Non-Restricted / Super Admin Roles */}
                  {isChemParent && isGroupExpanded && !effectiveSidebarCollapsed && (
                    <div className="pl-3 pr-0.5 py-1 space-y-1 border-l border-slate-200/90 ml-5 my-0.5">
                      {chemicalSidebarItems.slice(1).map((sub) => {
                        const SubIcon = sub.icon;
                        const subTabKey = sub.id.replace('chem-', '');
                        const activeChemSub = effectiveActiveNav.startsWith('chem-')
                          ? effectiveActiveNav.replace('chem-', '')
                          : effectiveActiveNav === 'Chemicals Inventory'
                            ? chemActiveSubTab
                            : null;
                        const isSubActive = activeChemSub === subTabKey;
                        const displayCount =
                          sub.id === 'chem-register'
                            ? (data.chemicalCatalog || []).length || sub.count
                            : sub.count;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              setChemActiveSubTab(subTabKey);
                              setExpandedNavGroups((prev) => ({ ...prev, chem: true }));
                              setActiveNav(sub.id);
                              setIsMobileMenuOpen(false);
                            }}
                            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${isSubActive
                              ? 'bg-[#EFF6FF] text-[#1D4ED8] font-bold shadow-2xs'
                              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                              }`}
                          >
                            <SubIcon
                              className={`w-4 h-4 shrink-0 ${isSubActive ? 'text-[#2563EB]' : 'text-slate-400'
                                }`}
                            />
                            <div className="flex-1 flex items-center justify-between gap-1.5 text-left min-w-0">
                              <span className="truncate">{translateTerm ? translateTerm(sub.label) : sub.label}</span>
                              {displayCount !== null && displayCount !== undefined && (
                                <span
                                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${isSubActive
                                    ? 'bg-[#2563EB] text-white'
                                    : 'bg-slate-100 text-slate-500'
                                    }`}
                                >
                                  {displayCount}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Collapsible Packing Materials Sub-Navigation Group for Non-Restricted / Super Admin Roles */}
                  {isPackParent && isGroupExpanded && !effectiveSidebarCollapsed && (
                    <div className="pl-3 pr-0.5 py-1 space-y-1 border-l border-slate-200/90 ml-5 my-0.5">
                      {packingMaterialsSidebarItems.map((sub) => {
                        const SubIcon = sub.icon;
                        const activePackSub = effectiveActiveNav.startsWith('pack-')
                          ? effectiveActiveNav.replace('pack-', '')
                          : effectiveActiveNav === 'Packing Materials'
                            ? packActiveSubTab
                            : null;
                        const isSubActive = sub.subTab
                          ? activePackSub === sub.subTab
                          : effectiveActiveNav === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              if (sub.subTab) {
                                setPackActiveSubTab(sub.subTab);
                              }
                              setExpandedNavGroups((prev) => ({ ...prev, pack: true }));
                              setActiveNav(sub.id);
                              setIsMobileMenuOpen(false);
                            }}
                            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${isSubActive
                              ? 'bg-[#EFF6FF] text-[#1D4ED8] font-bold shadow-2xs'
                              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                              }`}
                          >
                            <SubIcon
                              className={`w-4 h-4 shrink-0 ${isSubActive ? 'text-[#2563EB]' : 'text-slate-400'
                                }`}
                            />
                            <div className="flex-1 flex items-center justify-between gap-1.5 text-left min-w-0">
                              <span className="truncate">{translateTerm ? translateTerm(sub.label) : sub.label}</span>
                              {sub.count !== null && sub.count !== undefined && (
                                <span
                                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${sub.isWarningBadge
                                    ? isSubActive
                                      ? 'bg-amber-100 text-amber-800 border border-amber-300/80'
                                      : 'bg-amber-50 text-amber-700 border border-amber-200/90'
                                    : isSubActive
                                      ? 'bg-[#2563EB] text-white'
                                      : 'bg-slate-100 text-slate-500'
                                    }`}
                                >
                                  {sub.count}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </nav>

          {/* Dedicated Scope Badge in Sidebar for Single-Module Chemical Roles (Lab QC / MRP / Safety Audit) */}
          {isSingleChemModuleUser && !effectiveSidebarCollapsed && (
            <div className="mx-3 mt-2 p-3 rounded-xl bg-indigo-50/90 border border-indigo-200 text-[11px] space-y-1">
              <div className="font-extrabold text-indigo-950 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-700" />
                <span>
                  {isLabQcOnlyUser
                    ? 'Lab & QC Release Scope'
                    : isMrpOnlyUser
                      ? 'Ingredients Reorder Scope'
                      : isVendorsPoOnlyUser
                        ? 'Vendors & POs Scope'
                        : 'Safety & Audit Scope'}
                </span>
              </div>
              <p className="text-indigo-800 text-[10px] leading-tight">
                {isLabQcOnlyUser
                  ? 'Restricted exclusively to Inbound Chemical GRN Inspection & Lab QC Release.'
                  : isMrpOnlyUser
                    ? 'Restricted exclusively to Factory Burn-Rate MRP & Automated Reorder Queue.'
                    : isVendorsPoOnlyUser
                      ? 'Restricted exclusively to Approved Chemical Vendors & Purchase Orders.'
                      : 'Restricted exclusively to Chemical Safety Data (MSDS) & Official Audit Ledger.'}
              </p>
              <div className="pt-1.5 text-[10px] text-indigo-900 font-bold border-t border-indigo-200/80 truncate">
                User: {currentUser.full_name} ({currentUser.role_title})
              </div>
            </div>
          )}

          {/* Dedicated Scope Badge in Sidebar for Main Godown FG Staff */}
          {isMainGodownFgUser && !effectiveSidebarCollapsed && (
            <div className="mx-3 mt-2 p-3 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/40 text-[11px] space-y-1">
              <div className="font-extrabold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                <Factory className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                <span>Main Godown FG Scope</span>
              </div>
              <p className="text-emerald-800 dark:text-emerald-100/90 text-[10px] leading-tight">
                Restricted to Finished Goods Inventory, Inter-Godown Despatch &amp; Inbound Returns.
              </p>
              <div className="pt-1.5 text-[10px] text-emerald-900 dark:text-emerald-200 font-bold border-t border-emerald-200/80 dark:border-emerald-500/30 truncate">
                User: {currentUser.full_name} ({currentUser.role_title})
              </div>
            </div>
          )}

          {/* Dedicated Scope Badge in Sidebar for Chemical Godown Staff */}
          {isChemicalOnlyUser && !effectiveSidebarCollapsed && (
            <div className="mx-3 mt-2 p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-500/40 text-[11px] space-y-1">
              <div className="font-extrabold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
                <span>Chemical Godown Scope</span>
              </div>
              <p className="text-amber-800 dark:text-amber-100/90 text-[10px] leading-tight">
                Restricted to Raw Chemicals, Fragrances, Dyes, Daybook &amp; Lab QC.
              </p>
              <div className="pt-1.5 text-[10px] text-amber-900 dark:text-amber-200 font-bold border-t border-amber-200/80 dark:border-amber-500/30 truncate">
                User: {currentUser.full_name} ({currentUser.role_title})
              </div>
            </div>
          )}

          {/* Dedicated Scope Badge in Sidebar for Packing Materials Godown Staff */}
          {isPackingOnlyUser && !effectiveSidebarCollapsed && (
            <div className="mx-3 mt-2 p-3 rounded-xl bg-teal-50/80 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-500/40 text-[11px] space-y-1">
              <div className="font-extrabold text-teal-950 dark:text-teal-200 flex items-center gap-1.5">
                <Boxes className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
                <span>Packing Materials Scope</span>
              </div>
              <p className="text-teal-800 dark:text-teal-100/90 text-[10px] leading-tight">
                Restricted to 174-SKU Packing Materials, Packaging Journal Studio, Inward/Outward Daybook &amp; QC Gate.
              </p>
              <div className="pt-1.5 text-[10px] text-teal-900 dark:text-teal-200 font-bold border-t border-teal-200/80 dark:border-teal-500/30 truncate">
                User: {currentUser.full_name} ({currentUser.role_title})
              </div>
            </div>
          )}
        </div>

        {/* Bottom Impersonation Return Pill (when Hyper Jump Active), Battery Saver Toggle & Sign Out */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          {isSessionSuperAdmin && isHyperJumped && (
            effectiveSidebarCollapsed ? (
              <button
                type="button"
                onClick={handleExitHyperJump}
                title={`Exit Hyper Jump (Viewing as ${currentUser.full_name})`}
                className="w-full flex items-center justify-center p-2 rounded-xl border bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-500/50 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition cursor-pointer"
              >
                <Zap className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <div className="p-2.5 rounded-xl border bg-indigo-50/90 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-500/45 space-y-1.5">
                <div className="flex items-center justify-between gap-1 text-[10px] font-black text-indigo-900 dark:text-indigo-100">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Zap className="w-3 h-3 text-indigo-600 dark:text-indigo-300 shrink-0" />
                    <span className="truncate">{currentUser.full_name}</span>
                  </span>
                  <span className="px-1.5 py-0.2 rounded-full text-[8px] font-black uppercase bg-amber-100 dark:bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-400/50 shrink-0">
                    LIVE
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleExitHyperJump}
                  className="w-full py-1 px-2 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-[10px] font-extrabold text-center transition cursor-pointer"
                >
                  ↩ Exit Hyper Jump
                </button>
              </div>
            )
          )}

          <button
            type="button"
            title={
              themeMode === 'oled'
                ? 'OLED Battery Saver Active (Click to switch to Light Mode • Alt+D)'
                : themeMode === 'dark'
                  ? 'Dark Mode Active (Click for True-Black OLED Battery Saver • Alt+D)'
                  : 'Switch to Dark Mode / OLED Battery Saver (Alt+D)'
            }
            onClick={cycleThemeMode}
            className={`w-full flex items-center ${effectiveSidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
              } py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${themeMode === 'oled'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : themeMode === 'dark'
                  ? 'bg-blue-50 border-blue-200 text-blue-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              {themeMode === 'oled' ? (
                <BatteryCharging className="w-4 h-4 shrink-0 text-emerald-600" />
              ) : themeMode === 'dark' ? (
                <Moon className="w-4 h-4 shrink-0 text-blue-500" />
              ) : (
                <Sun className="w-4 h-4 shrink-0 text-amber-500" />
              )}
              {!effectiveSidebarCollapsed && (
                <span className="truncate">
                  {themeMode === 'oled'
                    ? 'OLED Eco Saver'
                    : themeMode === 'dark'
                      ? 'Dark Mode'
                      : 'Light Mode'}
                </span>
              )}
            </span>
            {!effectiveSidebarCollapsed && (
              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700">
                {themeMode === 'oled' ? 'ECO' : themeMode === 'dark' ? 'DARK' : 'DAY'}
              </span>
            )}
          </button>

          <button
            type="button"
            title={effectiveSidebarCollapsed ? 'Sign Out' : undefined}
            onClick={handleSignOut}
            className={`w-full flex items-center ${effectiveSidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3.5'
              } py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-rose-600 transition-colors cursor-pointer`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!effectiveSidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 w-full">
        {/* Adaptive Sticky Top Header Bar */}
        <header
          className="min-h-14 sm:h-16 bg-[var(--header-bg,#F8FAFC)] backdrop-blur-xs border-b border-slate-200/70 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-30 print:hidden transition-all"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Open Navigation Menu"
              className="md:hidden p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-[#0F3460] shadow-2xs shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-extrabold text-slate-900 dark:text-white truncate">{getHeaderTitle(effectiveActiveNav)}</h1>
            {isMainGodownFgUser && (
              <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200 text-[11px] font-black shadow-2xs">
                <Factory className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                <span>📦 Main Godown FG &amp; Despatch Scope Authorized</span>
              </span>
            )}
            {isChemicalOnlyUser && (
              <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/70 border border-amber-200 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 text-[11px] font-black shadow-2xs">
                <FlaskConical className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                <span>🧪 Chemical Godown Scope Authorized</span>
              </span>
            )}
            {isPackingOnlyUser && (
              <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-500/40 text-teal-900 dark:text-teal-200 text-[11px] font-black shadow-2xs">
                <Boxes className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
                <span>📦 Packing Materials Godown Scope Authorized</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {/* Theme & OLED Battery Saver Segmented Switcher (Light / Dark / OLED Eco) */}
            <div
              className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-full p-0.5 shadow-2xs"
              title="Appearance & Battery Saver Mode (Shortcut: Alt + D)"
            >
              <button
                type="button"
                onClick={() => setThemeMode('light')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${themeMode === 'light'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white'
                  }`}
                title="Daylight Mode (Bright warehouse lighting)"
              >
                <Sun className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Light</span>
              </button>
              <button
                type="button"
                onClick={() => setThemeMode('dark')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${themeMode === 'dark'
                  ? 'bg-[#1D4ED8] text-white shadow-2xs'
                  : 'text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white'
                  }`}
                title="Industrial Dark Mode (Low eye-strain • ~45% OLED power saved)"
              >
                <Moon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Dark</span>
              </button>
              <button
                type="button"
                onClick={() => setThemeMode('oled')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${themeMode === 'oled'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white'
                  }`}
                title="OLED Eco Battery Saver — True Black #000000 + reduced GPU blur/shadows for maximum battery life"
              >
                <Zap className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Eco Battery</span>
                {batteryInfo && (
                  <span className="text-[9px] font-mono font-black opacity-90">
                    {batteryInfo.levelPct}%
                  </span>
                )}
              </button>
            </div>

            {/* Mobile Quick Search Button (<640px) */}
            <button
              type="button"
              onClick={() => setShowCommandCenter(true)}
              aria-label="Smart ERP Search"
              className="sm:hidden p-2 rounded-full bg-white border border-slate-200 text-[#1D4ED8] shadow-2xs cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Interactive Global Smart ERP Command Center Trigger (Ctrl+K) */}
            <button
              type="button"
              onClick={() => setShowCommandCenter(true)}
              className="hidden sm:flex items-center justify-between gap-2 w-48 lg:w-60 rounded-full border border-slate-200 bg-white hover:border-blue-400 px-3.5 py-1.5 text-xs text-slate-500 shadow-2xs transition cursor-pointer"
              title="Open Global Smart ERP Search & Command Center (Ctrl + K)"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                <span className="truncate">
                  {isMrpOnlyUser
                    ? 'Search Ingredients Reorder...'
                    : isSafetyAuditOnlyUser
                      ? 'Search Safety & Audit...'
                      : isVendorsPoOnlyUser
                        ? 'Search Vendors & POs...'
                        : isMainGodownFgUser
                          ? 'Search FG, despatch, returns...'
                          : isChemicalOnlyUser
                            ? 'Search chemicals, POs, stock...'
                            : isPackingOnlyUser
                              ? 'Search packing SKUs, BOMs...'
                              : 'Smart ERP Search...'}
                </span>
              </span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[9px] font-mono font-black text-slate-500 shrink-0">
                Ctrl K
              </kbd>
            </button>

            {/* Notification Bell with Live Smart ERP Operational Radar */}
            <div className="relative">
              <button
                onClick={() => setShowNotifPopover(!showNotifPopover)}
                className="relative p-2 rounded-full hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {pendingSaDeletionCount > 0 ? (
                  <span
                    className="min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-black leading-4 text-center absolute -top-0.5 -right-0.5"
                    data-sa-deletion-badge={pendingSaDeletionCount}
                    title="Super Admin deletion request waiting for your decision"
                  >
                    {pendingSaDeletionCount}
                  </span>
                ) : (
                  <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-1.5 right-1.5" />
                )}
              </button>

              {showNotifPopover && (
                <div className="absolute right-0 mt-2 w-[calc(100vw-1.5rem)] sm:w-88 max-w-sm bg-white rounded-2xl shadow-xl border border-slate-200 z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                    <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      <span>Smart ERP Radar &amp; Alerts</span>
                    </span>
                    <button
                      onClick={() => setShowNotifPopover(false)}
                      className="text-[11px] font-semibold text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      Close
                    </button>
                  </div>

                  {/* Live Actionable Operational Radar */}
                  <div className="p-2.5 bg-blue-50/40 border-b border-slate-100 space-y-1.5">
                    {pendingSaDeletionCount > 0 && (
                      <button
                        type="button"
                        data-sa-deletion-radar
                        onClick={() => {
                          setShowNotifPopover(false);
                          document.querySelector('[data-sa-deletion-center]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-black text-rose-800 hover:bg-rose-100 cursor-pointer"
                      >
                        {pendingSaDeletionCount === 1
                          ? 'A request to delete your Super Admin account is waiting for your decision.'
                          : `${pendingSaDeletionCount} requests to delete your Super Admin account are waiting for your decision.`}
                      </button>
                    )}
                    {unconfiguredWeightCount > 0 && !isSingleChemModuleUser && !isMainGodownFgUser && !isChemicalOnlyUser && !isPurchaseManagerUser && !isProductionTeamUser && (
                      <button
                        type="button"
                        onClick={() => {
                          handleNavClick('pack-weights');
                          setShowNotifPopover(false);
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-white hover:bg-blue-50 border border-blue-200 text-left flex items-center justify-between gap-2 text-[11px] cursor-pointer"
                      >
                        <span className="font-bold text-blue-900">
                          {unconfiguredWeightCount} Packing SKU(s) need Unit Weight calibration
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                      </button>
                    )}
                    {isCurrentUserSuperAdmin && unlinkedFgCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          handleNavClick('Catalog Setup');
                          setShowNotifPopover(false);
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-200 text-left flex items-center justify-between gap-2 text-[11px] cursor-pointer"
                      >
                        <span className="font-bold text-indigo-900">
                          {unlinkedFgCount} FG SKU(s) ready to sync in Catalog Setup
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {(data.notifications || [])
                      .filter((n) => {
                        if (isCurrentUserSuperAdmin) return true;
                        const target = String(n.target_roles || 'All').toLowerCase();
                        if (!target || target.includes('all')) return true;
                        const myRole = `${currentUser?.role_title || ''} ${currentUser?.role_category || ''} ${currentUser?.unit_name || ''}`.toLowerCase();
                        return target.split(',').some((tok) => {
                          const t = tok.trim();
                          return t && myRole.includes(t);
                        });
                      })
                      .map((n) => (
                        <div key={n.id} className="p-3.5 hover:bg-slate-50 flex gap-3">
                          <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-800 truncate">
                                {n.title}
                              </span>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {n.time_ago}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                              {n.message}
                            </p>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Top Navigation Bar User Avatar (Reacts immediately to currentUser.profile_photo changes) */}
            <button
              type="button"
              onClick={() => setActiveNav('Profile')}
              title={`${currentUser.full_name} — Open User Profile`}
              className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center shadow-xs ring-2 ring-white hover:ring-blue-200 transition-all cursor-pointer shrink-0"
            >
              <UserAvatar
                src={currentUser.profile_photo}
                name={currentUser.full_name}
                sizeClass="w-9 h-9"
                textClass="text-xs"
                fallbackClassName="bg-[#0F3460] text-white hover:bg-blue-950"
                borderClass=""
              />
            </button>
          </div>
        </header>

        {/* Main Workspace Container (Fluid padding + safe bottom clearance for Mobile Bottom Navigation Bar) */}
        <main
          className={`flex-1 min-w-0 w-full ${isWidePage
            ? 'px-3 sm:px-6 max-w-full 2xl:max-w-[1850px] mx-auto'
            : 'px-3 sm:px-6 lg:px-8 max-w-7xl mx-auto'
            } pb-24 md:pb-12 pt-3 space-y-5 sm:space-y-6 print:px-0 print:py-0 print:max-w-none transition-all`}
        >
          {/* Two-step Super Admin deletion: banner for the target, status card for the requester */}
          <SuperAdminDeletionRequests
            enabled={isCurrentUserSuperAdmin}
            refreshKey={data}
            userId={currentUser?.id || ''}
            onIncomingChange={setPendingSaDeletionCount}
            onAccountDeleted={(message) => {
              handleSignOut();
              setSignedOutNotice(message || 'Your Super Admin account has been deleted. You have been signed out on every device.');
            }}
          />
          {canAccessReadOnlyVouchers && isReadOnlyVoucherNav(effectiveActiveNav) ? (
            <>
              {effectiveActiveNav === RO_ISSUED_PROD_NAV && (
                <IssuedProductionVoucherReadOnlyPage
                  data={data}
                  currentUser={currentUser}
                />
              )}
              {effectiveActiveNav === RO_ISSUED_PACK_NAV && (
                <IssuedPackingVoucherReadOnlyPage
                  data={data}
                  currentUser={currentUser}
                />
              )}
            </>
          ) : (
            <>
              {!isSubGodownStaffUser && !isSingleChemModuleUser && !isChemicalOnlyUser && !isMainGodownFgUser && !isPackingOnlyUser && !isProductionTeamUser && effectiveActiveNav === 'Dashboard' && (
                <ExecutiveAdminDashboardView
                  data={data}
                  currentUser={currentUser}
                  pendingQcCount={pendingQcCount}
                  realtimeSyncStatus={realtimeSyncStatus}
                  dashboardLayout={activeRoleDashboardLayout}
                  dashboardRoleKey={activeDashboardRoleKey}
                  onNavigateNav={handleNavClick}
                  onRefresh={fetchBootstrap}
                  onOpenCommandCenter={() => setShowCommandCenter(true)}
                />
              )}

              {(isCurrentUserAdminOrSuperAdmin || isSubGodownStaffUser) && effectiveActiveNav === 'Sub-Godowns' && (
                <SubGodownsView
                  currentUser={currentUser}
                  sessionUser={authenticatedUser}
                  users={data.users || []}
                  fgCatalog={data.fgCatalog || []}
                  lockedGodownId={isSubGodownStaffUser ? assignedSubGodownId : null}
                  initialGodownId={isCurrentUserAdminOrSuperAdmin ? subGodownFocusId : null}
                  onInitialGodownOpened={clearSubGodownFocus}
                  onDataMutated={fetchBootstrap}
                />
              )}

              {!isSubGodownStaffUser && !isSingleChemModuleUser && !isChemicalOnlyUser && !isPackingOnlyUser && (effectiveActiveNav === 'Main Godown FG' || isFgLedgerNavId(effectiveActiveNav) || effectiveActiveNav === 'Main Godown (Finished Goods)' || effectiveActiveNav === 'Factory & Godowns') && (
                <FactoryAndGodownView
                  userPermissions={data.userPermissions || []}
                  isLedgerView={isFgLedgerNavId(effectiveActiveNav)}
                  daybookLedgerOnly={isProductionPlannerAccount}
                  activeSubTab={
                    isProductionPlannerAccount
                      ? 'daybook'
                      : FG_LEDGER_NAV_TO_SUBTAB[effectiveActiveNav] ||
                      (effectiveActiveNav === 'Main Godown FG Ledger' ? 'ledger' : fgActiveSubTab)
                  }
                  onSubTabChange={(nextTab) => {
                    if (isProductionPlannerAccount) return;
                    setFgActiveSubTab(nextTab);
                    const targetNav = FG_SUBTAB_TO_LEDGER_NAV[nextTab];
                    if (targetNav) {
                      setExpandedNavGroups((prev) => ({ ...prev, fg: true, fgLedger: true }));
                      setActiveNav(targetNav);
                    }
                  }}
                  inventory={data.inventory}
                  grns={data.grns}
                  batches={data.batches}
                  productionBatchesV2={data.productionBatchesV2 || []}
                  productionVouchers={data.productionVouchers || []}
                  packingJournals={data.packingJournals || []}
                  godownOps={data.godownOps || []}
                  vans={data.vans || []}
                  vanInventory={data.vanInventory || []}
                  vanTx={data.vanTx || []}
                  vanPriceLists={data.vanPriceLists || []}
                  vanCustomers={data.vanCustomers || []}
                  vanRoutes={data.vanRoutes || []}
                  vanStockTransfers={data.vanStockTransfers || []}
                  vanOrders={data.vanOrders || []}
                  vanInvoices={data.vanInvoices || []}
                  vanPayments={data.vanPayments || []}
                  vanDeliveries={data.vanDeliveries || []}
                  vanReturns={data.vanReturns || []}
                  vanAttendance={data.vanAttendance || []}
                  vanLocations={data.vanLocations || []}
                  vanHubCredentials={data.vanHubCredentials || []}
                  fgChannelOptions={data.fgChannelOptions || []}
                  fgCatalog={data.fgCatalog || []}
                  fgBrands={data.fgBrands || []}
                  branchFgItems={data.branchFgItems || []}
                  stockThresholds={data.stockThresholds || []}
                  currentUser={currentUser}
                  users={data.users}
                  onSwitchRoleUser={isSessionSuperAdmin ? handleHyperJumpToUser : undefined}
                  onCreateGrn={handleCreateGrn}
                  onQcGrn={handleQcGrn}
                  onCreateBatch={handleCreateBatch}
                  onAdvanceBatch={handleAdvanceBatch}
                  onAddGodownOp={handleAddGodownOp}
                  onDeleteGodownOp={handleDeleteGodownOp}
                  onSaveStockThreshold={handleSaveStockThreshold}
                  onRefresh={fetchBootstrap}
                  onNavigateNav={handleNavClick}
                  dashboardLayout={activeRoleDashboardLayout}
                />
              )}

              {!isSingleChemModuleUser && !isChemicalOnlyUser && !isPackingOnlyUser && effectiveActiveNav === 'Critical & Current FG Stock' && (
                <CriticalAndCurrentFgStockView
                  userPermissions={data.userPermissions || []}
                  godownOps={data.godownOps || []}
                  fgCatalog={data.fgCatalog || []}
                  fgBrands={data.fgBrands || []}
                  stockThresholds={data.stockThresholds || []}
                  currentUser={currentUser}
                  users={data.users || []}
                  channelCatalog={data.fgChannelOptions || []}
                  onAddGodownOp={handleAddGodownOp}
                  onSaveStockThreshold={handleSaveStockThreshold}
                  onRefresh={fetchBootstrap}
                  onNavigateNav={handleNavClick}
                  dashboardLayout={activeRoleDashboardLayout}
                />
              )}

              {!isSingleChemModuleUser && !isChemicalOnlyUser && !isPackingOnlyUser && effectiveActiveNav === 'Log FG Damage' && (
                <LogFgDamageView
                  userPermissions={data.userPermissions || []}
                  godownOps={data.godownOps || []}
                  fgCatalog={data.fgCatalog || []}
                  fgBrands={data.fgBrands || []}
                  stockThresholds={data.stockThresholds || []}
                  currentUser={currentUser}
                  channelCatalog={data.fgChannelOptions || []}
                  onAddGodownOp={handleAddGodownOp}
                  onDeleteGodownOp={handleDeleteGodownOp}
                  onRefresh={fetchBootstrap}
                />
              )}

              {canAccessPurchaseModule && effectiveActiveNav !== 'Hyper Jump' && ((isPurchaseManagerUser && effectiveActiveNav !== 'Profile') || effectiveActiveNav.startsWith('pm-')) && (
                <PurchaseManagerWorkspaceView
                  activeView={effectiveActiveNav.startsWith('pm-') ? effectiveActiveNav : 'pm-overview'}
                  onSelectView={(v) => setActiveNav(v)}
                  data={data}
                  currentUser={currentUser}
                  onAddGodownOp={handleAddGodownOp}
                  onRefresh={fetchBootstrap}
                  dashboardLayout={activeRoleDashboardLayout}
                />
              )}

              {!isPurchaseManagerUser && !isMainGodownFgUser && !isPackingOnlyUser && effectiveActiveNav !== 'Hyper Jump' && (effectiveActiveNav === 'Chemicals Inventory' || effectiveActiveNav.startsWith('chem-') || ((isChemicalOnlyUser || isSingleChemModuleUser) && effectiveActiveNav !== 'Profile')) && (
                <ChemicalsInventoryView
                  chemicalCatalog={data.chemicalCatalog || []}
                  chemicalVendors={data.chemicalVendors || []}
                  ingredientPurchaseRequests={data.ingredientPurchaseRequests || []}
                  packingCatalog={data.packingCatalog || []}
                  fgCatalog={data.fgCatalog || []}
                  productMasterProfiles={data.productMasterProfiles || []}
                  godownOps={data.godownOps || []}
                  grns={data.grns || []}
                  productionFormulas={data.productionFormulas || []}
                  productionBatchesV2={data.productionBatchesV2 || []}
                  productionVouchers={data.productionVouchers || []}
                  extraMaterialIssues={data.extraMaterialIssues || []}
                  stockThresholds={data.stockThresholds || []}
                  currentUser={currentUser}
                  isLabQcOnly={isLabQcOnlyUser}
                  lockedChemSubTab={lockedChemSubTab}
                  userPermissions={data.userPermissions || []}
                  activeSubTab={
                    lockedChemSubTab
                      ? lockedChemSubTab
                      : effectiveActiveNav.startsWith('chem-')
                        ? effectiveActiveNav.replace('chem-', '')
                        : chemActiveSubTab
                  }
                  onSubTabChange={(subTab) => {
                    if (isSingleChemModuleUser) return;
                    setChemActiveSubTab(subTab);
                    setActiveNav(`chem-${subTab}`);
                    setExpandedNavGroups((prev) => ({ ...prev, chem: true }));
                  }}
                  onAddGodownOp={handleAddGodownOp}
                  onDeleteGodownOp={handleDeleteGodownOp}
                  onCreateGrn={handleCreateGrn}
                  onQcGrn={handleQcGrn}
                  onSaveStockThreshold={handleSaveStockThreshold}
                  onRefresh={fetchBootstrap}
                  onNavigateNav={handleNavClick}
                  focusContext={erpFocusContext}
                  onClearFocus={clearErpFocus}
                  dashboardLayout={activeRoleDashboardLayout}
                />
              )}

              {!isSingleChemModuleUser && !isChemicalOnlyUser && !isMainGodownFgUser && effectiveActiveNav === 'pack-monitor' && (
                <PackingMonitorDashboardView
                  chemicalCatalog={data.chemicalCatalog || []}
                  packingCatalog={data.packingCatalog || []}
                  fgCatalog={data.fgCatalog || []}
                  godownOps={data.godownOps || []}
                  stockThresholds={data.stockThresholds || []}
                  currentUser={currentUser}
                  dashboardLayout={activeRoleDashboardLayout}
                />
              )}

              {!isSingleChemModuleUser && !isChemicalOnlyUser && !isMainGodownFgUser && effectiveActiveNav === 'pack-reorder' && (
                <PackingMaterialsReorderView
                  chemicalCatalog={data.chemicalCatalog || []}
                  packingCatalog={data.packingCatalog || []}
                  fgCatalog={data.fgCatalog || []}
                  godownOps={data.godownOps || []}
                  stockThresholds={data.stockThresholds || []}
                  requests={data.packingPurchaseRequests || []}
                  currentUser={currentUser}
                  onRefresh={fetchBootstrap}
                />
              )}

              {!isSingleChemModuleUser && !isChemicalOnlyUser && !isMainGodownFgUser && canViewVendorDir && effectiveActiveNav === 'pack-vendor-dir' && (
                <RestrictedVendorDirectoryView
                  department="packing"
                  vendors={data.packingVendors || []}
                  currentUser={currentUser}
                  userPermissions={data.userPermissions || []}
                  onRefresh={fetchBootstrap}
                />
              )}

              {!isSingleChemModuleUser && !isChemicalOnlyUser && !isMainGodownFgUser && effectiveActiveNav !== 'Hyper Jump' && !effectiveActiveNav.startsWith('pp-') && effectiveActiveNav !== 'pack-monitor' && effectiveActiveNav !== 'pack-vendor-dir' && effectiveActiveNav !== 'pack-reorder' && (effectiveActiveNav === 'Packing Materials' || effectiveActiveNav.startsWith('pack-') || (isPackingOnlyUser && effectiveActiveNav !== 'Profile')) && (
                <PackingMaterialsInventoryView
                  userPermissions={data.userPermissions || []}
                  godownOps={data.godownOps || []}
                  grns={data.grns || []}
                  factoryBatches={data.batches || []}
                  stockThresholds={data.stockThresholds || []}
                  packingUnitWeights={data.packingUnitWeights || []}
                  packingCatalog={data.packingCatalog || []}
                  packagingBomKits={data.packagingBomKits || []}
                  productMasterProfiles={data.productMasterProfiles || []}
                  productionFormulas={data.productionFormulas || []}
                  productionBatchesV2={data.productionBatchesV2 || []}
                  productionVouchers={data.productionVouchers || []}
                  packingJournals={data.packingJournals || []}
                  extraMaterialIssues={data.extraMaterialIssues || []}
                  chemicalCatalog={data.chemicalCatalog || []}
                  fgCatalog={data.fgCatalog || []}
                  currentUser={currentUser}
                  activeSubTab={
                    effectiveActiveNav.startsWith('pack-')
                      ? effectiveActiveNav.replace('pack-', '')
                      : packActiveSubTab
                  }
                  onSubTabChange={(subTab) => {
                    setPackActiveSubTab(subTab);
                    setActiveNav(`pack-${subTab}`);
                    setExpandedNavGroups((prev) => ({ ...prev, pack: true }));
                  }}
                  onAddGodownOp={handleAddGodownOp}
                  onBatchIssuePacking={handleBatchIssuePacking}
                  onSavePackingUnitWeight={handleSavePackingUnitWeight}
                  onBulkSavePackingUnitWeights={handleBulkSavePackingUnitWeights}
                  onDeletePackingUnitWeight={handleDeletePackingUnitWeight}
                  onDeleteGodownOp={handleDeleteGodownOp}
                  onCreateGrn={handleCreateGrn}
                  onQcGrn={handleQcGrn}
                  onSaveStockThreshold={handleSaveStockThreshold}
                  onRefresh={fetchBootstrap}
                  onNavigateNav={handleNavClick}
                  focusContext={erpFocusContext}
                  onClearFocus={clearErpFocus}
                  dashboardLayout={activeRoleDashboardLayout}
                />
              )}

              {isCurrentUserSuperAdmin && !isChemicalOnlyUser && !isMainGodownFgUser && !isPackingOnlyUser && effectiveActiveNav === 'Catalog Setup' && (
                <CatalogSetupView
                  productMasterProfiles={data.productMasterProfiles || []}
                  fgBrands={data.fgBrands || []}
                  fgCatalog={data.fgCatalog || []}
                  chemicalCatalog={data.chemicalCatalog || []}
                  packingCatalog={data.packingCatalog || []}
                  productionFormulas={data.productionFormulas || []}
                  godownOps={data.godownOps || []}
                  currentUser={currentUser}
                  onRefresh={fetchBootstrap}
                  onNavigateNav={handleNavClick}
                />
              )}

              {isCurrentUserSuperAdmin && !isChemicalOnlyUser && !isMainGodownFgUser && !isPackingOnlyUser && effectiveActiveNav === 'Brand & Product Master' && (
                <BrandAndProductMasterView
                  productMasterProfiles={data.productMasterProfiles || []}
                  fgBrands={data.fgBrands || []}
                  fgCatalog={data.fgCatalog || []}
                  chemicalCatalog={data.chemicalCatalog || []}
                  packingCatalog={data.packingCatalog || []}
                  productionFormulas={data.productionFormulas || []}
                  productionBatchesV2={data.productionBatchesV2 || []}
                  godownOps={data.godownOps || []}
                  currentUser={currentUser}
                  onRefresh={fetchBootstrap}
                  onNavigateNav={handleNavClick}
                  focusContext={erpFocusContext}
                  onClearFocus={clearErpFocus}
                  dashboardLayout={activeRoleDashboardLayout}
                />
              )}

              {!isSingleChemModuleUser && !isChemicalOnlyUser && !isMainGodownFgUser && !isPackingOnlyUser && !isProductionTeamUser && effectiveActiveNav === 'Production & Formulas' && (
                <ProductionFormulaAndBatchView
                  data={data}
                  currentUser={currentUser}
                  activeRole={{ user: currentUser.full_name, role: currentUser.role_title }}
                  onRefresh={fetchBootstrap}
                  onNavigateNav={handleNavClick}
                  focusContext={erpFocusContext}
                  onClearFocus={clearErpFocus}
                  dashboardLayout={activeRoleDashboardLayout}
                />
              )}

              {(effectiveActiveNav === 'Production Planner' || effectiveActiveNav === 'pp-monitor' || effectiveActiveNav === 'pp-today' || effectiveActiveNav === 'pp-voucher' || effectiveActiveNav === 'pp-issued-packing' || effectiveActiveNav === 'pp-packing' || effectiveActiveNav === 'pp-logs' || effectiveActiveNav === 'pp-packing-logs' || effectiveActiveNav === 'pp-fg-logs') && (
                <ProductionPlannerView
                  data={data}
                  currentUser={currentUser}
                  initialTab={
                    effectiveActiveNav === 'pp-monitor'
                      ? 'monitor'
                      : effectiveActiveNav === 'pp-today'
                        ? 'today'
                        : effectiveActiveNav === 'pp-voucher'
                          ? 'voucher'
                          : effectiveActiveNav === 'pp-issued-packing'
                            ? 'issued_packing'
                            : effectiveActiveNav === 'pp-packing'
                              ? 'packing'
                              : effectiveActiveNav === 'pp-logs'
                                ? 'prod_logs'
                                : effectiveActiveNav === 'pp-packing-logs'
                                  ? 'packing_logs'
                                  : effectiveActiveNav === 'pp-fg-logs'
                                    ? 'fg_logs'
                                    : null
                  }
                  onRefresh={fetchBootstrap}
                  onAddGodownOp={handleAddGodownOp}
                  onNavigateNav={handleNavClick}
                  isSessionSuperAdmin={isSessionSuperAdmin}
                  onSwitchRoleUser={isSessionSuperAdmin ? handleHyperJumpToUser : undefined}
                  dashboardLayout={activeRoleDashboardLayout}
                />
              )}

              {!isSingleChemModuleUser && !isChemicalOnlyUser && !isPackingOnlyUser && (effectiveActiveNav === 'Despatch & Return' || effectiveActiveNav === 'Despatch & Receiving') && (
                <InterGodownDespatchFormView
                  despatchForms={data.despatchForms || []}
                  branchFgItems={data.branchFgItems || []}
                  godownOps={data.godownOps || []}
                  inventory={data.inventory || []}
                  vans={data.vans || []}
                  fgChannelOptions={data.fgChannelOptions || []}
                  fgCatalog={data.fgCatalog || []}
                  fgBrands={data.fgBrands || []}
                  currentUser={currentUser}
                  onRefresh={fetchBootstrap}
                  onAddGodownOp={handleAddGodownOp}
                  onDeleteGodownOp={handleDeleteGodownOp}
                  onNavigateNav={(navId) => handleNavClick(navId)}
                />
              )}

              {isCurrentUserSuperAdmin && !isChemicalOnlyUser && !isMainGodownFgUser && !isPackingOnlyUser && (effectiveActiveNav === 'Logs' || effectiveActiveNav === 'Reports') && (
                <SystemLogsView
                  logs={data.logs || []}
                  thresholdAuditLogs={data.thresholdAuditLogs || []}
                  users={data.users || []}
                  currentUser={currentUser}
                  onRefreshLogs={fetchBootstrap}
                />
              )}

              {isCurrentUserSuperAdmin && !isChemicalOnlyUser && !isMainGodownFgUser && !isPackingOnlyUser && effectiveActiveNav === 'Advanced Export' && (
                <AdvancedExportDashboardView
                  currentUser={currentUser}
                  godownOps={data.godownOps || []}
                  fgCatalog={data.fgCatalog || []}
                  chemicalCatalog={data.chemicalCatalog || []}
                  packingCatalog={data.packingCatalog || []}
                  stockThresholds={data.stockThresholds || []}
                  packingUnitWeights={data.packingUnitWeights || []}
                  batches={data.batches || []}
                  productionBatchesV2={data.productionBatchesV2 || []}
                />
              )}

              {isCurrentUserSuperAdmin && !isChemicalOnlyUser && !isMainGodownFgUser && !isPackingOnlyUser && effectiveActiveNav === 'Admin' && (
                <AdminConsoleView
                  users={data.users}
                  currentUser={currentUser}
                  godownOps={data.godownOps || []}
                  chemicalCatalog={data.chemicalCatalog || []}
                  fgCatalog={data.fgCatalog || []}
                  stockThresholds={data.stockThresholds || []}
                  thresholdAuditLogs={data.thresholdAuditLogs || []}
                  userPermissions={data.userPermissions || []}
                  subGodowns={data.subGodowns || []}
                  onRefreshPermissions={fetchBootstrap}
                  onOpenAddUser={() => setIsAddUserOpen(true)}
                  onOpenBroadcast={() => setIsBroadcastOpen(true)}
                  onUpdateUser={handleUpdateUser}
                  onDeleteUser={handleDeleteUser}
                  onToggleUserStatus={handleToggleUserStatus}
                  onSetUserStatus={handleSetUserStatus}
                  onSaveStockThreshold={handleSaveStockThreshold}
                />
              )}

              {isSessionSuperAdmin && effectiveActiveNav === 'Hyper Jump' && (
                <HyperJumpWorkspaceView
                  users={data.users || []}
                  userPermissions={data.userPermissions || {}}
                  authenticatedUser={authenticatedUser}
                  currentUser={currentUser}
                  activeRoleUserId={activeRoleUserId}
                  isHyperJumped={isHyperJumped}
                  getUserScope={getUserScope}
                  isSuperAdminUser={isSuperAdminUser}
                  onHyperJumpToUser={handleHyperJumpToUser}
                  onExitHyperJump={handleExitHyperJump}
                  subGodowns={data.subGodowns || []}
                  onOpenSubGodown={handleOpenSubGodownDirect}
                />
              )}

              {isCurrentUserSuperAdmin && effectiveActiveNav === 'Data Archive' && (
                <ArchiveAndDataRetentionView />
              )}

              {isCurrentUserSuperAdmin &&
                !isChemicalOnlyUser &&
                !isMainGodownFgUser &&
                !isPackingOnlyUser &&
                !isPurchaseManagerUser &&
                !isProductionTeamUser &&
                (effectiveActiveNav === 'System Customizer' || effectiveActiveNav === ROLE_LAYOUT_EDITOR_NAV_ID) && (
                  <EnterpriseConfigurationStudioView
                    currentUser={currentUser}
                    users={data.users || []}
                    userPermissions={data.userPermissions || []}
                    roleDashboardLayouts={data.roleDashboardLayouts || {}}
                    erpData={data}
                    getUserScope={getUserScope}
                    onNavigateNav={handleNavClick}
                    initialContext={effectiveActiveNav === ROLE_LAYOUT_EDITOR_NAV_ID ? 'role_canvas' : 'global'}
                    onStudioPublished={async (res) => {
                      if (res?.roleLayouts) {
                        setData((prev) => ({ ...prev, roleDashboardLayouts: res.roleLayouts }));
                      }
                      await refreshSystemConfig();
                      await fetchBootstrap();
                    }}
                  />
                )}

              {effectiveActiveNav === 'Profile' && (
                <ProfileView
                  currentUser={currentUser}
                  onUpdateUser={handleUpdateUser}
                  onSignOut={handleSignOut}
                />
              )}
            </>
          )}

          {/* Dynamic White-Label Footer Metadata */}
          {sysConfig?.branding?.footerText && (
            <footer className="pt-4 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 print:hidden">
              <span>{sysConfig.branding.footerText}</span>
              {sysConfig.branding.supportEmail && (
                <span>
                  Support: <strong className="text-slate-600">{sysConfig.branding.supportEmail}</strong>
                  {sysConfig.branding.supportPhone ? ` · ${sysConfig.branding.supportPhone}` : ''}
                </span>
              )}
            </footer>
          )}
        </main>
      </div>

      {/* Native Mobile Bottom Navigation Bar (<768px only) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-1.5 pt-1.5 pb-safe-bottom shadow-[0_-4px_16px_rgba(15,23,42,0.08)] print:hidden"
      >
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `repeat(${mobileBottomNavItems.length + 1}, minmax(0, 1fr))` }}
        >
          {mobileBottomNavItems.map((item) => {
            const Icon = item.icon;
            const isTabActive =
              effectiveActiveNav === item.id ||
              (item.id === 'Main Godown FG' && isFgLedgerNavId(effectiveActiveNav)) ||
              (item.id === 'Chemicals Inventory' && effectiveActiveNav.startsWith('chem-')) ||
              (item.id === 'Packing Materials' && effectiveActiveNav.startsWith('pack-'));
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[10px] font-bold transition cursor-pointer min-w-0 ${isTabActive
                  ? 'text-[#0F3460] bg-blue-50/90'
                  : 'text-slate-500 hover:text-slate-800'
                  }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isTabActive ? 'text-[#2563EB]' : 'text-slate-400'}`} />
                <span className="truncate w-full text-center leading-tight">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[10px] font-bold transition cursor-pointer min-w-0 ${isMobileMenuOpen ? 'text-[#0F3460] bg-blue-50/90' : 'text-slate-500 hover:text-slate-800'
              }`}
          >
            <Menu className="w-4 h-4 shrink-0 text-slate-500" />
            <span className="truncate w-full text-center leading-tight">Menu</span>
          </button>
        </div>
      </nav>

      {/* Global Smart ERP Command Center (Ctrl+K) */}
      <GlobalSmartCommandCenter
        open={showCommandCenter}
        onClose={(arg) => setShowCommandCenter(arg === '__OPEN__')}
        onNavigate={(navId, result) =>
          result?.targetGodownId ? handleOpenSubGodownDirect(result.targetGodownId) : handleNavClick(navId)
        }
        isSuperAdmin={isCurrentUserSuperAdmin}
        isSessionSuperAdmin={isSessionSuperAdmin}
        isAdminOrSuperAdmin={isCurrentUserAdminOrSuperAdmin}
        scope={{
          isFg: isMainGodownFgUser,
          isChem: isChemicalOnlyUser,
          isPack: isPackingOnlyUser,
          isSubGodownStaff: isSubGodownStaffUser,
          assignedSubGodownId,
          isPackingInCharge: isPackingInChargeAccount,
          isPurchaseManager: isPurchaseManagerUser,
          isProductionTeam: isProductionTeamUser,
          isProductionPlanner: isProductionPlannerAccount,
          isQc: isLabQcOnlyUser,
          isMrp: isMrpOnlyUser,
          isSafetyAudit: isSafetyAuditOnlyUser,
          isVendorsPo: isVendorsPoOnlyUser,
          canViewVendorDir,
          canAccessReadOnlyVouchers,
          lockedChemSubTab
        }}
        data={data}
      />

      {/* Modals */}
      <AddUserModal
        isOpen={isAddUserOpen}
        onClose={() => setIsAddUserOpen(false)}
        units={data.units}
        subGodowns={data.subGodowns || []}
        onSave={handleAddUser}
      />
      <BroadcastModal
        isOpen={isBroadcastOpen}
        onClose={() => setIsBroadcastOpen(false)}
        onBroadcast={handleBroadcast}
      />
    </div>
  );
}
