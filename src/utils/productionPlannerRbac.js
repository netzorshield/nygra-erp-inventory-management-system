// Strict Role-Based Access Control (RBAC) for the Production Planner Module
// Shared between Express API (server.js) and React UI (App.jsx, ProductionPlannerView.jsx)

function norm(v) {
  return String(v || '').trim().toLowerCase();
}

export function isPlannerSuperAdminOrAdmin(user) {
  if (!user) return false;
  const id = String(user.id || '').trim().toUpperCase();
  const role = norm(user.role_title || user.role);
  const cat = norm(user.role_category);

  if (
    id === 'USR-01' ||
    id === 'USR-02' ||
    role.includes('super admin') ||
    role.includes('managing director') ||
    cat.includes('super admin')
  ) {
    return true;
  }

  if (user.is_active === 0) return false;

  const isDepartmentRole =
    role.includes('production') ||
    role.includes('packing') ||
    role.includes('chemical') ||
    role.includes('godown') ||
    role.includes('purchase') ||
    role.includes('procurement') ||
    role.includes('in-charge') ||
    role.includes('incharge') ||
    role.includes('lab') ||
    role.includes('qc') ||
    role.includes('branch') ||
    role.includes('van') ||
    role.includes('sales');

  return !isDepartmentRole && (role.includes('admin') || role.includes('ceo') || cat === 'admin');
}

export function isProductionTeamUser(user) {
  if (!user || user.is_active === 0) return false;
  if (isPlannerSuperAdminOrAdmin(user)) return false;

  const id = String(user.id || '').trim().toUpperCase();
  const role = norm(user.role_title || user.role);
  const cat = norm(user.role_category);
  const unitId = String(user.unit_id || '').trim().toUpperCase();
  const unitName = norm(user.unit_name);

  if (id === 'USR-19') return true;

  // Exclude Packing, Chemical Godown, Main FG Godown, and Procurement staff before unit checks
  if (
    role.includes('packing') ||
    role.includes('packaging') ||
    role.includes('chemical') ||
    role.includes('main godown') ||
    role.includes('purchase') ||
    role.includes('procurement')
  ) {
    return false;
  }

  if (unitId === 'U-DEPT-PRODUCTION' || unitId === 'U-DEPT-MIX' || unitId === 'U-DEPT-FILL') return true;

  return (
    role.includes('production planner') ||
    role.includes('production manager') ||
    role.includes('production supervisor') ||
    role.includes('production in-charge') ||
    role.includes('production incharge') ||
    role.includes('production operator') ||
    role.includes('production team') ||
    role.includes('mixing shift') ||
    role.includes('filling line') ||
    cat.includes('production') ||
    unitName.includes('production department')
  );
}

export function isPackingTeamUser(user) {
  if (!user || user.is_active === 0) return false;
  if (isPlannerSuperAdminOrAdmin(user)) return false;

  const id = String(user.id || '').trim().toUpperCase();
  const role = norm(user.role_title || user.role);
  const cat = norm(user.role_category);
  const unitId = String(user.unit_id || '').trim().toUpperCase();

  if (role.includes('purchase') || role.includes('procurement')) return false;
  if (id === 'USR-16' || id === 'USR-17') return true;
  if (unitId === 'U-GODOWN-PACK' || unitId === 'U-DEPT-PACK') return true;

  return (
    role.includes('packing') ||
    role.includes('packaging') ||
    cat.includes('packing')
  );
}

export function isProductionPlannerUser(user) {
  if (!user || user.is_active === 0) return false;
  if (isPlannerSuperAdminOrAdmin(user)) return false;
  const id = String(user.id || '').trim().toUpperCase();
  const role = norm(user.role_title || user.role);
  return id === 'USR-19' || role.includes('production planner');
}

export function isPackingInChargeUser(user) {
  if (!user || user.is_active === 0) return false;
  if (isPlannerSuperAdminOrAdmin(user)) return false;
  const id = String(user.id || '').trim().toUpperCase();
  const role = norm(user.role_title || user.role);
  const cat = norm(user.role_category);
  if (role.includes('purchase') || role.includes('procurement') || role.includes('chemical')) return false;
  if (id === 'USR-17') return true;
  return (
    (role.includes('packing') || role.includes('packaging')) &&
    (role.includes('in-charge') || role.includes('incharge') || cat.includes('in-charge') || cat.includes('incharge'))
  );
}

export function canEditPackingJournalActor(user) {
  return isProductionPlannerUser(user);
}

export function isMainGodownFgTeamUser(user) {
  if (!user || user.is_active === 0) return false;
  if (isPlannerSuperAdminOrAdmin(user)) return false;
  const id = String(user.id || '').trim().toUpperCase();
  const role = norm(user.role_title || user.role);
  const unitId = String(user.unit_id || '').trim().toUpperCase();
  return (
    id === 'USR-11' ||
    id === 'USR-12' ||
    unitId === 'U-GODOWN-FG' ||
    role.includes('main godown fg') ||
    role.includes('fg manager') ||
    role.includes('fg in-charge') ||
    role.includes('fg incharge')
  );
}

export function isChemicalCustodianUser(user) {
  if (!user || user.is_active === 0) return false;
  if (isPlannerSuperAdminOrAdmin(user)) return false;
  const id = String(user.id || '').trim().toUpperCase();
  const role = norm(user.role_title || user.role);
  const unitId = String(user.unit_id || '').trim().toUpperCase();
  if (role.includes('purchase') || role.includes('procurement') || role.includes('packing')) return false;
  if (id === 'USR-14' || id === 'USR-15') return true;
  return (
    (role.includes('chemical') || unitId === 'U-GODOWN-CHEM') &&
    (role.includes('manager') || role.includes('in-charge') || role.includes('incharge'))
  );
}

export function isPackingCustodianUser(user) {
  if (!user || user.is_active === 0) return false;
  if (isPlannerSuperAdminOrAdmin(user)) return false;
  const id = String(user.id || '').trim().toUpperCase();
  const role = norm(user.role_title || user.role);
  const unitId = String(user.unit_id || '').trim().toUpperCase();
  if (role.includes('purchase') || role.includes('procurement') || role.includes('chemical')) return false;
  if (id === 'USR-16' || id === 'USR-17') return true;
  return (
    (role.includes('packing') || role.includes('packaging') || unitId === 'U-GODOWN-PACK' || unitId === 'U-DEPT-PACK') &&
    (role.includes('manager') || role.includes('in-charge') || role.includes('incharge'))
  );
}

export function canManageExtraMaterialIssue(user, moduleType) {
  const mod = norm(moduleType);
  if (mod === 'chemical') return isChemicalCustodianUser(user);
  if (mod === 'packing') return isPackingCustodianUser(user);
  return false;
}

export function isSubGodownUser(user) {
  if (!user) return false;
  const role = norm(user.role_title || user.role);
  const cat = norm(user.role_category);
  const unitId = String(user.unit_id || '').trim().toUpperCase();
  return Boolean(
    unitId.startsWith('SG-') &&
      (role.includes('sub-godown manager') ||
        role.includes('sub-godown in-charge') ||
        role.includes('sub-godown incharge') ||
        cat.includes('sub-godown'))
  );
}

export function canAccessReadOnlyIssuedVouchers(user) {
  if (!user || user.is_active === 0) return false;
  if (isPlannerSuperAdminOrAdmin(user)) return false;
  if (isProductionPlannerUser(user)) return false;
  if (isSubGodownUser(user)) return false;
  return true;
}

/**
 * Computes strict page-level View & Edit capabilities for the Production Planner module:
 * - Production Voucher: Visible to Production Team (+ Admin/Super Admin audit); Editable ONLY by Production Team.
 * - Packing Journal: Visible & Editable by Packing Team and Production Planner (+ Admin/Super Admin audit).
 * - Finished Goods Log: Auto-populated post-packing (always read-only); Visible to Production, Packing, Main Godown FG, and Admin/Super Admin.
 */
export function getProductionPlannerAccess(user) {
  const isAdmin = isPlannerSuperAdminOrAdmin(user);
  const isProductionPlanner = isProductionPlannerUser(user);
  const isProductionTeam = isProductionTeamUser(user);
  const isPackingTeam = isPackingTeamUser(user);
  const isPackingInCharge = isPackingInChargeUser(user);
  const isFgTeam = isMainGodownFgTeamUser(user);

  const canViewMonitorDashboard = isProductionTeam || isAdmin;
  const canViewProductionVoucher = isProductionTeam || isAdmin;
  const canEditProductionVoucher = isProductionTeam;
  // STRICT RBAC: Only the Production Planner role can modify/edit/delete issued production & packing vouchers
  const canModifyIssuedProductionVoucher = isProductionPlanner;
  const canModifyIssuedPackingVoucher = isProductionPlanner;

  const canViewTodayProduction = isProductionTeam || isAdmin;
  const canViewProductionLogs = isProductionTeam || isAdmin;

  // Packing Materials Manager & Packing Materials In-Charge are excluded from Packing Journal, Issued Packing & Packing Journal Voucher Logs
  const canViewPackingJournal = isProductionPlanner || isAdmin;
  const canEditPackingJournal = isProductionPlanner;
  const canViewIssuedPacking = isProductionPlanner || isAdmin;
  const canViewPackingJournalLogs = isProductionPlanner || isAdmin;

  const canViewFinishedGoodsLog = (isProductionTeam && !isProductionPlanner) || isPackingTeam || isFgTeam || isAdmin;

  const allowedTabs = [];
  if (canViewMonitorDashboard) allowedTabs.push('monitor');
  if (canViewTodayProduction) allowedTabs.push('today');
  if (canViewProductionVoucher) allowedTabs.push('voucher');
  if (canViewIssuedPacking) allowedTabs.push('issued_packing');
  if (canViewPackingJournal) allowedTabs.push('packing');
  if (canViewProductionLogs) allowedTabs.push('prod_logs');
  if (canViewPackingJournalLogs) allowedTabs.push('packing_logs');
  // canViewFinishedGoodsLog was granted to the Packing and Main Godown FG teams but no tab ever
  // exposed it, so allowedTabs stayed empty for them, canAccessModule was false and the API
  // answered 403 — the capability could never take effect. The log now has a tab of its own.
  if (canViewFinishedGoodsLog) allowedTabs.push('fg_logs');

  return {
    isAdmin,
    isProductionPlanner,
    isProductionTeam,
    isPackingTeam,
    isPackingInCharge,
    isFgTeam,
    canViewMonitorDashboard,
    canViewTodayProduction,
    canViewProductionLogs,
    canViewProductionVoucher,
    canEditProductionVoucher,
    canModifyIssuedProductionVoucher,
    canModifyIssuedPackingVoucher,
    canViewIssuedPacking,
    canViewPackingJournal,
    canEditPackingJournal,
    canViewPackingJournalLogs,
    canViewFinishedGoodsLog,
    canAccessModule: allowedTabs.length > 0,
    allowedTabs,
    defaultTab: allowedTabs[0] || 'monitor',
    teamLabel: isProductionPlanner
      ? 'Production Planner'
      : isProductionTeam
        ? 'Production Team'
        : isPackingTeam
          ? 'Packing Team'
          : isFgTeam
            ? 'Main Godown FG Team'
            : isAdmin
              ? 'Executive Oversight (Read-Only)'
              : 'Restricted'
  };
}

// -----------------------------------------------------------------------------
// Stock registers an account may post movements to (in / out / damage / delete).
// Used by the API (enforcement) and the godown screens (hide entry actions), so both agree.
//   Super Admin           -> all three registers
//   Admin (CEO)           -> none: read-only oversight; entries are made by the godown teams
//   Godown custodians     -> their own register
//   Permission matrix     -> override_enabled + <section>.can_write adds that register
// permissionRecords: [{ user_id, override_enabled, permissions }] (bootstrap userPermissions)
// -----------------------------------------------------------------------------
function isTopSuperAdmin(user) {
  const id = String(user?.id || '').trim().toUpperCase();
  const role = norm(user?.role_title || user?.role);
  const cat = norm(user?.role_category);
  return id === 'USR-01' || role.includes('super admin') || role.includes('managing director') || cat.includes('super admin');
}

export function stockRegistersFor(user, permissionRecords = []) {
  const mods = new Set();
  if (!user) return mods;
  if (isTopSuperAdmin(user)) return new Set(['ch', 'pk', 'fg']);
  if (user.is_active === 0) return mods;
  if (!isPlannerSuperAdminOrAdmin(user)) {
    if (isChemicalCustodianUser(user)) mods.add('ch');
    if (isPackingCustodianUser(user)) mods.add('pk');
    if (isMainGodownFgTeamUser(user)) mods.add('fg');
  }
  const rec = Array.isArray(permissionRecords) ? permissionRecords.find((p) => p?.user_id === user.id) : null;
  if (rec?.override_enabled) {
    const p = rec.permissions || {};
    if (p.chemicals?.can_write) mods.add('ch');
    if (p.packing?.can_write) mods.add('pk');
    if (p.finished_goods?.can_write) mods.add('fg');
  }
  return mods;
}

export function canPostStock(user, permissionRecords, module) {
  return stockRegistersFor(user, permissionRecords).has(String(module || '').toLowerCase());
}

export const READ_ONLY_STOCK_MESSAGE =
  'Your account has view-only access to this stock register. Entries are made by the godown team.';
