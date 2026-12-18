import React, { useMemo, useState } from 'react';
import {
  Zap,
  Search,
  X,
  ShieldCheck,
  Shield,
  Users,
  Factory,
  FlaskConical,
  Package,
  ShoppingCart,
  ArrowRight,
  RotateCcw,
  LayoutGrid,
  List,
  Clock,
  Lock,
  CheckCircle2,
  Building2,
  Eye,
  Sparkles,
  UserCheck,
  Warehouse
} from 'lucide-react';
import { UserAvatar } from './UserAvatar.jsx';

const RECENT_JUMPS_KEY = 'nygra_hyper_jump_recent_v1';

function loadRecentJumps() {
  try {
    const raw = localStorage.getItem(RECENT_JUMPS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveRecentJump(userId) {
  try {
    const prev = loadRecentJumps().filter((id) => id !== userId);
    const next = [userId, ...prev].slice(0, 6);
    localStorage.setItem(RECENT_JUMPS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [userId];
  }
}

function getScopePresentation(user, scope, isSuperAdminFn) {
  const isSuper = isSuperAdminFn(user);
  const isDeactivated = user.is_active === 0 && !isSuper;

  if (isDeactivated) {
    return {
      groupKey: 'deactivated',
      badge: 'Deactivated',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      accentClass: 'border-rose-200/80',
      landingModule: 'Account Suspended',
      modules: ['Access Revoked'],
      icon: Lock
    };
  }
  if (isSuper) {
    return {
      groupKey: 'executive',
      badge: 'Super Admin',
      badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      accentClass: 'border-indigo-200/80',
      landingModule: 'Super Admin Monitoring Dashboard',
      modules: [
        'Monitoring Dashboard',
        'Brand & Product Master',
        'Catalog Setup',
        'Main Godown FG',
        'Chemicals Inventory',
        'Packing Materials',
        'Production & Formulas',
        'Admin & System Customizer'
      ],
      icon: Shield
    };
  }
  if (scope.isPurchaseManager) {
    return {
      groupKey: 'procurement',
      badge: 'Purchase Manager',
      badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
      accentClass: 'border-violet-200/80',
      landingModule: 'Purchase Dashboard',
      modules: [
        'Purchase Dashboard',
        'Purchase Requests',
        'Vendors Directory',
        'Chemical Monitor & POs',
        'Packing Monitor & POs'
      ],
      icon: ShoppingCart
    };
  }
  if (scope.lockedChemSubTab === 'mrp') {
    return {
      groupKey: 'chemicals',
      badge: 'MRP Reorder',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      accentClass: 'border-amber-200/80',
      landingModule: 'Ingredients Reorder',
      modules: ['Ingredients Reorder (MRP)'],
      icon: FlaskConical
    };
  }
  if (scope.lockedChemSubTab === 'vendors') {
    return {
      groupKey: 'procurement',
      badge: 'Vendors & POs',
      badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
      accentClass: 'border-violet-200/80',
      landingModule: 'Approved Chemical Vendors & POs',
      modules: ['Chemical Vendors & POs'],
      icon: ShoppingCart
    };
  }
  if (scope.lockedChemSubTab === 'reports') {
    return {
      groupKey: 'chemicals',
      badge: 'Safety & Audit',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      accentClass: 'border-amber-200/80',
      landingModule: 'Chemical Safety & Audit Ledger',
      modules: ['MSDS & Safety Audit Ledger'],
      icon: ShieldCheck
    };
  }
  if (scope.isSubGodownStaff) {
    return {
      groupKey: 'subgodown',
      badge: scope.subGodownRole === 'manager' ? 'Sub-Godown Manager' : 'Sub-Godown In-Charge',
      badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
      accentClass: 'border-sky-200/80',
      landingModule: user.unit_name || 'Assigned Sub-Godown',
      modules: [
        `${user.unit_name || 'Sub-Godown'} — FG Stock Register`,
        'Receive from Main Godown',
        'Dispatch to Van (van, driver, crew, destination)',
        'Own Sub-Godown Only (RBAC Locked)'
      ],
      icon: Warehouse
    };
  }
  if (scope.isFg) {
    return {
      groupKey: 'fg',
      badge: 'Main Godown FG',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      accentClass: 'border-emerald-200/80',
      landingModule: 'Main Godown FG Monitor',
      modules: [
        'Main Godown FG Monitor',
        'Main Godown FG Ledger (7 Views)',
        'Despatch & Return (IGDF)',
        'Critical & Current FG Stock',
        'Log FG Damage'
      ],
      icon: Factory
    };
  }
  if (scope.isChem) {
    return {
      groupKey: 'chemicals',
      badge: 'Chemical Godown',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      accentClass: 'border-amber-200/80',
      landingModule: 'Chemical Monitor Dashboard',
      modules: [
        'Chemical Monitor Dashboard',
        'Chemical Stock Register',
        'Chemical Daybook & Movements',
        'Ingredients Reorder',
        'Chemical Safety & Audit'
      ],
      icon: FlaskConical
    };
  }
  if (scope.isProductionTeam) {
    return {
      groupKey: 'production',
      badge: scope.isProductionPlanner ? 'Production Planner' : 'Production Team',
      badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
      accentClass: 'border-blue-200/80',
      landingModule: 'Production Planner Monitoring Dashboard',
      modules: scope.isProductionPlanner
        ? [
            'Production Monitor Dashboard',
            'Issued Production (Daily Tracker)',
            'Production Voucher (Editable)',
            'Issued Packing (Pending Confirm)',
            'Packing Journal (Editable)',
            'Finished Production Register (Completed)',
            'Packing Journal Voucher Logs',
            'FG Ledger (Main Godown Daybook)'
          ]
        : [
            'Production Monitor Dashboard',
            'Issued Production (Daily Tracker)',
            'Production Voucher (Editable)',
            'Finished Production Register (Completed)'
          ],
      icon: Factory
    };
  }
  if (scope.isPack) {
    return {
      groupKey: 'packing',
      badge: 'Packing Materials',
      badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
      accentClass: 'border-teal-200/80',
      landingModule: 'Packing Materials Monitor',
      modules: [
        'Packing Materials Monitor',
        'Packing Stock Register (174 SKUs)',
        'Extra Issued Materials',
        'Smart Packing Allocation',
        'Sticker Batch Selector',
        'Unit Weight Master & Daybook'
      ],
      icon: Package
    };
  }
  return {
    groupKey: 'executive',
    badge: 'Executive / Admin',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    accentClass: 'border-blue-200/80',
    landingModule: 'Admin Monitoring Dashboard',
    modules: [
      'Admin Monitoring Dashboard',
      'Main Godown FG',
      'Chemicals Inventory',
      'Packing Materials',
      'Production & Formulas'
    ],
    icon: ShieldCheck
  };
}

/**
 * Dynamic Smart Hyper Jump Page (Super Admin Exclusive)
 * Allows instant, searchable, filterable perspective switching across all ERP staff roles
 * with live scope inspection, recent jump shortcuts, and 1-click return to Super Admin.
 */
export function HyperJumpWorkspaceView({
  users = [],
  userPermissions = {},
  authenticatedUser,
  currentUser,
  activeRoleUserId,
  isHyperJumped = false,
  getUserScope,
  isSuperAdminUser,
  onHyperJumpToUser,
  onExitHyperJump,
  subGodowns = [],
  onOpenSubGodown = null
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState('all'); // 'all' | 'fg' | 'chemicals' | 'packing' | 'procurement' | 'executive' | 'deactivated'
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'
  const [hideDeactivated, setHideDeactivated] = useState(false);
  const [inspectedUserId, setInspectedUserId] = useState(activeRoleUserId || authenticatedUser?.id || '');
  const [recentJumpIds, setRecentJumpIds] = useState(() => loadRecentJumps());

  const enrichedUsers = useMemo(() => {
    return (users || []).map((u) => {
      const scope = getUserScope(u, userPermissions);
      const isSuper = isSuperAdminUser(u);
      const isDeactivated = u.is_active === 0 && !isSuper;
      const pres = getScopePresentation(u, scope, isSuperAdminUser);
      const permRecord = Array.isArray(userPermissions)
        ? userPermissions.find((p) => p.user_id === u.id)
        : userPermissions?.[u.id];
      const hasCustomOverride = Boolean(permRecord?.override_enabled);
      return {
        ...u,
        scope,
        isSuper,
        isDeactivated,
        pres,
        hasCustomOverride,
        isCurrentActive: u.id === activeRoleUserId,
        isOriginAccount: u.id === authenticatedUser?.id
      };
    });
  }, [users, userPermissions, getUserScope, isSuperAdminUser, activeRoleUserId, authenticatedUser?.id]);

  // Summary Telemetry Metrics
  const stats = useMemo(() => {
    let activeCount = 0;
    let deactivatedCount = 0;
    let fgCount = 0;
    let chemCount = 0;
    let packCount = 0;
    let prodCount = 0;
    let procCount = 0;
    let execCount = 0;
    let sgCount = 0;

    enrichedUsers.forEach((u) => {
      if (u.isDeactivated) {
        deactivatedCount += 1;
        return;
      }
      activeCount += 1;
      if (u.pres.groupKey === 'fg') fgCount += 1;
      else if (u.pres.groupKey === 'chemicals') chemCount += 1;
      else if (u.pres.groupKey === 'packing') packCount += 1;
      else if (u.pres.groupKey === 'production') prodCount += 1;
      else if (u.pres.groupKey === 'procurement') procCount += 1;
      else if (u.pres.groupKey === 'subgodown') sgCount += 1;
      else execCount += 1;
    });

    return {
      total: enrichedUsers.length,
      activeCount,
      deactivatedCount,
      godownCount: fgCount + chemCount + packCount + prodCount + sgCount,
      fgCount,
      chemCount,
      packCount,
      prodCount,
      procCount,
      execCount,
      sgCount
    };
  }, [enrichedUsers]);

  // Recent Jumps resolved against live users
  const recentUsers = useMemo(() => {
    return recentJumpIds
      .map((id) => enrichedUsers.find((u) => u.id === id))
      .filter((u) => u && !u.isDeactivated);
  }, [recentJumpIds, enrichedUsers]);

  const subGodownIdSet = useMemo(() => new Set((subGodowns || []).map((g) => String(g.id))), [subGodowns]);

  // Filtered list based on search, scope pill, and deactivated toggle
  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedUsers
      .filter((u) => {
        if (hideDeactivated && u.isDeactivated) return false;
        if (scopeFilter !== 'all' && u.pres.groupKey !== scopeFilter) return false;
        // Sub-godown staff live in their own Sub-Godowns section, never mixed into the main staff list.
        if (scopeFilter === 'all' && u.pres.groupKey === 'subgodown' && subGodownIdSet.has(String(u.unit_id || ''))) return false;
        if (q) {
          const hay = `${u.full_name} ${u.username || ''} ${u.id} ${u.role_title} ${u.unit_name || ''} ${u.pres.badge} ${u.pres.landingModule}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isCurrentActive !== b.isCurrentActive) return a.isCurrentActive ? -1 : 1;
        if (a.isDeactivated !== b.isDeactivated) return a.isDeactivated ? 1 : -1;
        return String(a.full_name || '').localeCompare(String(b.full_name || ''));
      });
  }, [enrichedUsers, searchQuery, scopeFilter, hideDeactivated, subGodownIdSet]);

  const inspectedUser = useMemo(() => {
    return (
      enrichedUsers.find((u) => u.id === inspectedUserId) ||
      filteredUsers[0] ||
      enrichedUsers[0] ||
      null
    );
  }, [enrichedUsers, filteredUsers, inspectedUserId]);

  // Each sub-godown with its staff, read from the user list itself so a new account shows at once.
  const subGodownPanels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (subGodowns || [])
      .map((g) => {
        const staff = enrichedUsers
          .filter((u) => String(u.unit_id || '') === String(g.id) && u.scope?.isSubGodownStaff)
          .sort((a, b) => {
            if (a.isDeactivated !== b.isDeactivated) return a.isDeactivated ? 1 : -1;
            const am = a.scope.subGodownRole === 'manager' ? 0 : 1;
            const bm = b.scope.subGodownRole === 'manager' ? 0 : 1;
            return am - bm || String(a.full_name || '').localeCompare(String(b.full_name || ''));
          });
        return { ...g, staff };
      })
      .filter((g) => {
        if (!q) return true;
        const hay = `${g.name} ${g.code} ${g.location || ''} ${g.staff.map((u) => `${u.full_name} ${u.username || ''}`).join(' ')}`.toLowerCase();
        return hay.includes(q);
      });
  }, [subGodowns, enrichedUsers, searchQuery]);
  const showSubGodownPanel =
    (scopeFilter === 'all' || scopeFilter === 'subgodown') && (subGodowns || []).length > 0;

  const isAuthorizedSuperAdmin = Boolean(isSuperAdminUser && isSuperAdminUser(authenticatedUser));

  const triggerJump = (targetUser) => {
    if (!isAuthorizedSuperAdmin || !targetUser || targetUser.isDeactivated) return;
    setRecentJumpIds(saveRecentJump(targetUser.id));
    onHyperJumpToUser(targetUser.id);
  };

  // Defense-in-depth RBAC guard (strictly after all hooks): never render Hyper Jump for non-Super-Admin sessions
  if (!isAuthorizedSuperAdmin) {
    return null;
  }

  const scopePills = [
    { id: 'all', label: 'All Staff', count: stats.total },
    { id: 'fg', label: 'Main Godown FG', count: stats.fgCount },
    { id: 'subgodown', label: 'Sub-Godowns', count: stats.sgCount },
    { id: 'chemicals', label: 'Chemicals', count: stats.chemCount },
    { id: 'packing', label: 'Packing Materials', count: stats.packCount },
    { id: 'production', label: 'Production Team', count: stats.prodCount },
    { id: 'procurement', label: 'Procurement & POs', count: stats.procCount },
    { id: 'executive', label: 'Executive & Admin', count: stats.execCount },
    ...(stats.deactivatedCount > 0 ? [{ id: 'deactivated', label: 'Deactivated', count: stats.deactivatedCount }] : [])
  ];

  return (
    <div className="space-y-4 sm:space-y-5 max-w-7xl mx-auto w-full">
      {/* =====================================================================
          1. SMART HYPER JUMP COMMAND HEADER & ACTIVE SESSION BANNER
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                isHyperJumped
                  ? 'bg-indigo-600 border-indigo-700 text-white shadow-sm'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-700'
              }`}
            >
              <Zap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-xl font-black tracking-tight text-slate-900 leading-tight">
                  Hyper Jump — Dynamic Perspective Switcher
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-50 text-indigo-800 border border-indigo-200">
                  Super Admin Exclusive
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                    isHyperJumped
                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                      isHyperJumped ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                  />
                  <span>{isHyperJumped ? 'Impersonation Active' : 'Direct Super Admin Mode'}</span>
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                Inspect permissions and instantly jump into any authorized staff workspace without signing out.
              </p>
            </div>
          </div>

          {/* Active Perspective Context Pill + Instant Return */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/90">
              <UserAvatar
                src={currentUser?.profile_photo}
                name={currentUser?.full_name}
                sizeClass="w-7 h-7"
                textClass="text-[10px]"
                fallbackClassName="bg-[#0F3460] text-white"
              />
              <div className="leading-tight min-w-0">
                <div className="text-[10px] font-bold uppercase text-slate-400">Active View</div>
                <div className="text-xs font-extrabold text-slate-900 truncate max-w-[180px]">
                  {currentUser?.full_name}
                </div>
              </div>
            </div>

            {isHyperJumped && (
              <button
                type="button"
                onClick={onExitHyperJump}
                className="px-3.5 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Return to Super Admin</span>
              </button>
            )}
          </div>
        </div>

        {/* Recent Quick-Jump Chips (if any) */}
        {recentUsers.length > 0 && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-slate-400 shrink-0">
              <Clock className="w-3 h-3" />
              <span>Recent Jumps:</span>
            </span>
            {recentUsers.map((ru) => (
              <button
                key={ru.id}
                type="button"
                onClick={() => triggerJump(ru)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                  ru.isCurrentActive
                    ? 'bg-indigo-600 text-white border-indigo-700'
                    : 'bg-slate-50 hover:bg-indigo-50 text-slate-700 hover:text-indigo-800 border-slate-200 hover:border-indigo-300'
                }`}
              >
                <UserAvatar
                  src={ru.profile_photo}
                  name={ru.full_name}
                  sizeClass="w-4 h-4"
                  textClass="text-[8px]"
                  fallbackClassName="bg-[#0F3460] text-white"
                />
                <span>{ru.full_name}</span>
                <span className={`text-[9px] font-extrabold ${ru.isCurrentActive ? 'text-indigo-100' : 'text-slate-400'}`}>
                  ({ru.pres.badge})
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* =====================================================================
          2. 4-CARD DYNAMIC TELEMETRY STRIP (2×2 MOBILE / 4-COL DESKTOP)
         ===================================================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setScopeFilter('all');
            setHideDeactivated(true);
          }}
          className="text-left bg-white rounded-2xl border border-slate-200/90 hover:border-indigo-300 p-3.5 sm:p-4 shadow-xs transition cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              Active Staff Profiles
            </span>
            <span className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
              <Users className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-slate-900 mt-1.5">
            {stats.activeCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Ready for 1-click Hyper Jump</div>
        </button>

        <button
          type="button"
          onClick={() => setScopeFilter('fg')}
          className="text-left bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-300 p-3.5 sm:p-4 shadow-xs transition cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
              Godown Custodians
            </span>
            <span className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <Factory className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-emerald-700 mt-1.5">
            {stats.godownCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {stats.fgCount} FG · {stats.chemCount} Chem · {stats.packCount} Pack · {stats.prodCount} Prod · {stats.sgCount} Sub-Godown
          </div>
        </button>

        <button
          type="button"
          onClick={() => setScopeFilter('procurement')}
          className="text-left bg-white rounded-2xl border border-slate-200/90 hover:border-violet-300 p-3.5 sm:p-4 shadow-xs transition cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-violet-700">
              Procurement &amp; Exec
            </span>
            <span className="w-7 h-7 rounded-lg bg-violet-50 border border-violet-200 text-violet-700 flex items-center justify-center shrink-0">
              <ShoppingCart className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-violet-800 mt-1.5">
            {stats.procCount + stats.execCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {stats.procCount} Purchase · {stats.execCount} Admin/Exec
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setHideDeactivated(false);
            setScopeFilter(stats.deactivatedCount > 0 ? 'deactivated' : 'all');
          }}
          className="text-left bg-white rounded-2xl border border-slate-200/90 hover:border-rose-300 p-3.5 sm:p-4 shadow-xs transition cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-rose-600">
              Locked / Deactivated
            </span>
            <span className="w-7 h-7 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <Lock className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-rose-600 mt-1.5">
            {stats.deactivatedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Blocked from perspective jump</div>
        </button>
      </div>

      {/* =====================================================================
          2B. SUB-GODOWNS: GO STRAIGHT IN AS SUPER ADMIN, OR JUMP INTO A STAFF VIEW
         ===================================================================== */}
      {showSubGodownPanel && (
        <div data-testid="hyper-jump-sub-godowns" className="bg-white rounded-2xl border border-sky-200/90 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
                <Warehouse className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900">Sub-Godowns</h3>
                <p className="text-[11px] text-slate-500">
                  Open a sub-godown as yourself, or jump into its Manager / In-Charge view.
                </p>
              </div>
            </div>
            <span className="text-[10px] font-black uppercase text-sky-700">
              {(subGodowns || []).length} godowns · {stats.sgCount} staff
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {subGodownPanels.map((g) => (
              <div key={g.id} data-sg-panel={g.id} className="rounded-xl border border-slate-200 p-3 space-y-2.5 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 truncate">{g.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {g.code}
                      {g.location ? ` · ${g.location}` : ''}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-black border shrink-0 ${
                      g.status === 'Active'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border-slate-300'
                    }`}
                  >
                    {g.status || 'Active'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500">
                  {Number(g.skuCount || 0)} items · {Number(g.totalQty || 0).toLocaleString('en-IN')} units · {Number(g.ledgerCount || 0)} entries
                </div>
                <div className="space-y-1 flex-1">
                  {g.staff.length === 0 ? (
                    <div className="text-[11px] text-slate-400 italic">No Manager or In-Charge yet</div>
                  ) : (
                    g.staff.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        disabled={u.isDeactivated}
                        onClick={() => triggerJump(u)}
                        title={u.isDeactivated ? 'Deactivated account' : `Jump into ${u.full_name}'s view`}
                        className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-left transition ${
                          u.isDeactivated
                            ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                            : u.isCurrentActive
                              ? 'border-indigo-300 bg-indigo-50 cursor-pointer'
                              : 'border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/60 cursor-pointer'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block text-[11px] font-bold text-slate-900 truncate">{u.full_name}</span>
                          <span className="block text-[10px] text-slate-500 truncate">
                            {u.scope.subGodownRole === 'manager' ? 'Manager' : 'In-Charge'}
                            {u.username ? ` · @${u.username}` : ''}
                            {u.isDeactivated ? ' · deactivated' : ''}
                          </span>
                        </span>
                        {!u.isDeactivated && <ArrowRight className="w-3.5 h-3.5 text-indigo-500 shrink-0" />}
                      </button>
                    ))
                  )}
                </div>
                {typeof onOpenSubGodown === 'function' && (
                  <button
                    type="button"
                    data-testid={`open-sub-godown-${g.id}`}
                    onClick={() => onOpenSubGodown(g.id)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Warehouse className="w-3.5 h-3.5" />
                    <span>Open {g.name} as Super Admin</span>
                  </button>
                )}
              </div>
            ))}
            {subGodownPanels.length === 0 && (
              <div className="text-[11px] text-slate-400 italic">No sub-godown matches the search.</div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          3. SMART SEARCH, SCOPE FILTER & VIEW MODE TOOLBAR
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search staff by name, USR ID, role, godown, or module..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/80 focus:bg-white focus:border-[#0F3460] focus:outline-none pl-9 pr-8 py-2 text-xs font-semibold text-slate-900"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right Controls: Hide Deactivated + View Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hideDeactivated}
                onChange={(e) => setHideDeactivated(e.target.checked)}
                className="rounded border-slate-300 accent-[#0F3460]"
              />
              <span>Active Only</span>
            </label>

            <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/80">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                  viewMode === 'cards' ? 'bg-[#0F3460] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                  viewMode === 'table' ? 'bg-[#0F3460] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>
            </div>
          </div>
        </div>

        {/* Dynamic Scope Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {scopePills.map((pill) => {
            const active = scopeFilter === pill.id;
            return (
              <button
                key={pill.id}
                data-scope-pill={pill.id}
                type="button"
                onClick={() => setScopeFilter(pill.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? 'bg-[#0F3460] text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`px-1.5 rounded-full text-[10px] font-mono font-extrabold ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          4. DYNAMIC SMART SPLIT WORKSPACE (STAFF CARDS/TABLE + LIVE INSPECTOR)
         ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* Left 8 Cols: User Perspective Directory */}
        <div className="lg:col-span-8 space-y-3 min-w-0">
          {filteredUsers.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center space-y-2 shadow-xs">
              <Users className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-extrabold text-slate-700">No Matching Staff Perspectives</div>
              <p className="text-xs text-slate-400">
                Try clearing your search query or switching to All Staff.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setScopeFilter('all');
                  setHideDeactivated(false);
                }}
                className="mt-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : viewMode === 'cards' ? (
            <div data-testid="hyper-jump-staff-list" className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredUsers.map((u) => {
                const ScopeIcon = u.pres.icon;
                const isInspected = inspectedUser?.id === u.id;
                return (
                  <div
                    key={u.id}
                    onClick={() => setInspectedUserId(u.id)}
                    className={`bg-white rounded-2xl border p-4 shadow-xs transition-all cursor-pointer flex flex-col justify-between gap-3.5 ${
                      u.isCurrentActive
                        ? 'border-indigo-400 ring-2 ring-indigo-500/15 bg-indigo-50/20'
                        : isInspected
                          ? 'border-[#0F3460] ring-2 ring-[#0F3460]/10'
                          : u.isDeactivated
                            ? 'border-slate-200/80 bg-slate-50/60 opacity-75'
                            : 'border-slate-200/90 hover:border-indigo-300 hover:shadow-sm'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            src={u.profile_photo}
                            name={u.full_name}
                            sizeClass="w-10 h-10"
                            textClass="text-xs"
                            fallbackClassName={u.isDeactivated ? 'bg-slate-400 text-white' : 'bg-[#0F3460] text-white'}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h3 className="text-sm font-black text-slate-900 truncate">
                                {u.full_name}
                              </h3>
                              {u.isCurrentActive && (
                                <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase bg-indigo-600 text-white shrink-0">
                                  Active
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-semibold text-slate-500 truncate">
                              {u.role_title}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
                          {u.id}
                        </span>
                      </div>

                      {/* Scope & Unit Chips */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${u.pres.badgeClass}`}>
                          <ScopeIcon className="w-3 h-3 shrink-0" />
                          <span>{u.pres.badge}</span>
                        </span>
                        {u.unit_name && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 truncate max-w-full">
                            <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{u.unit_name}</span>
                          </span>
                        )}
                        {u.hasCustomOverride && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>Custom Policy</span>
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-500 bg-slate-50/90 border border-slate-100 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase text-slate-400 shrink-0">Lands On</span>
                        <span className="font-bold text-slate-700 truncate">{u.pres.landingModule}</span>
                      </div>
                    </div>

                    {/* Action Row */}
                    <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectedUserId(u.id);
                        }}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-400" />
                        <span>Inspect</span>
                      </button>

                      {u.isCurrentActive ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isHyperJumped) onExitHyperJump();
                            else triggerJump(u);
                          }}
                          className="flex-1 py-1.5 px-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-indigo-100"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isHyperJumped ? 'Exit to Super Admin' : 'Current Perspective'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={u.isDeactivated}
                          onClick={(e) => {
                            e.stopPropagation();
                            triggerJump(u);
                          }}
                          className={`flex-1 py-1.5 px-3 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                            u.isDeactivated
                              ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                              : 'bg-[#0F3460] hover:bg-[#0B2545] text-white shadow-2xs cursor-pointer'
                          }`}
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>{u.isDeactivated ? 'Account Locked' : 'Hyper Jump'}</span>
                          {!u.isDeactivated && <ArrowRight className="w-3.5 h-3.5" />}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Compact Table View */
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Staff Member</th>
                      <th className="py-3 px-3">Scope</th>
                      <th className="py-3 px-3">Landing Workspace</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUsers.map((u) => (
                      <tr
                        key={u.id}
                        onClick={() => setInspectedUserId(u.id)}
                        className={`cursor-pointer transition-colors ${
                          inspectedUser?.id === u.id ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar
                              src={u.profile_photo}
                              name={u.full_name}
                              sizeClass="w-8 h-8"
                              textClass="text-[10px]"
                              fallbackClassName={u.isDeactivated ? 'bg-slate-400 text-white' : 'bg-[#0F3460] text-white'}
                            />
                            <div className="min-w-0">
                              <div className="font-extrabold text-slate-900 truncate">
                                {u.full_name}{' '}
                                <span className="font-mono text-[10px] text-slate-400 font-semibold">({u.id})</span>
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">{u.role_title}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${u.pres.badgeClass}`}>
                            {u.pres.badge}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[11px] font-semibold text-slate-700">
                          {u.pres.landingModule}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={u.isDeactivated || u.isCurrentActive}
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerJump(u);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 transition ${
                              u.isCurrentActive
                                ? 'bg-indigo-100 text-indigo-800 cursor-default'
                                : u.isDeactivated
                                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                  : 'bg-[#0F3460] hover:bg-[#0B2545] text-white cursor-pointer'
                            }`}
                          >
                            <Zap className="w-3 h-3" />
                            <span>{u.isCurrentActive ? 'Active' : u.isDeactivated ? 'Locked' : 'Jump'}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right 4 Cols: Sticky Live Perspective Inspector Panel */}
        <div className="lg:col-span-4 lg:sticky lg:top-20">
          {inspectedUser ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
              <div className="px-4 py-3.5 bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#0F3460]" />
                  <span>Live Perspective Preview</span>
                </span>
                <span className="font-mono text-[10px] font-bold text-slate-500">{inspectedUser.id}</span>
              </div>

              <div className="p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    src={inspectedUser.profile_photo}
                    name={inspectedUser.full_name}
                    sizeClass="w-12 h-12"
                    textClass="text-sm"
                    fallbackClassName={inspectedUser.isDeactivated ? 'bg-slate-400 text-white' : 'bg-[#0F3460] text-white'}
                  />
                  <div className="min-w-0">
                    <div className="text-base font-black text-slate-900 truncate">
                      {inspectedUser.full_name}
                    </div>
                    <div className="text-xs font-semibold text-slate-600 truncate">
                      {inspectedUser.role_title}
                    </div>
                    {inspectedUser.username && (
                      <div className="text-[11px] font-mono text-slate-400">@{inspectedUser.username}</div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="text-[9px] font-bold uppercase text-slate-400">Access Scope</div>
                    <div className="font-extrabold text-slate-900 mt-0.5 truncate">
                      {inspectedUser.pres.badge}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="text-[9px] font-bold uppercase text-slate-400">Assigned Unit</div>
                    <div className="font-extrabold text-slate-900 mt-0.5 truncate">
                      {inspectedUser.unit_name || 'Central ERP'}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Authorized Modules &amp; Sidebar Preview
                  </div>
                  <div className="space-y-1.5">
                    {inspectedUser.pres.modules.map((mod) => (
                      <div
                        key={mod}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-100 text-xs font-semibold text-slate-700"
                      >
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            inspectedUser.isDeactivated ? 'text-rose-400' : 'text-emerald-500'
                          }`}
                        />
                        <span className="truncate">{mod}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/80 text-[11px] text-indigo-900 space-y-1">
                  <div className="font-extrabold flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                    <span>Audit &amp; Session Guardrail</span>
                  </div>
                  <p className="text-[10px] text-indigo-800 leading-relaxed">
                    {inspectedUser.isSuper
                      ? 'Super Admin sessions remain private and are never logged to standard staff audit trails.'
                      : 'Jumping into this account opens their exact restricted sidebar and records a Super Admin Hyper Jump audit event.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={inspectedUser.isDeactivated || inspectedUser.isCurrentActive}
                  onClick={() => triggerJump(inspectedUser)}
                  className={`w-full py-2.5 px-4 rounded-xl text-xs font-black inline-flex items-center justify-center gap-2 transition ${
                    inspectedUser.isCurrentActive
                      ? 'bg-indigo-100 text-indigo-800 cursor-default'
                      : inspectedUser.isDeactivated
                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                        : 'bg-[#0F3460] hover:bg-[#0B2545] text-white shadow-sm cursor-pointer'
                  }`}
                >
                  <Zap className="w-4 h-4" />
                  <span>
                    {inspectedUser.isCurrentActive
                      ? `Viewing as ${inspectedUser.full_name}`
                      : inspectedUser.isDeactivated
                        ? 'Account Deactivated'
                        : `Launch Hyper Jump → ${inspectedUser.full_name}`}
                  </span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
