// Independent Granular Permissions Schema & Resolver (Operates independently of standard RBAC)

export const PERMISSION_DEPARTMENTS = [
  {
    key: 'chemicals',
    label: 'Chemicals Raw Materials',
    shortLabel: 'Chemicals',
    color: 'blue',
    description: 'Central Chemicals Godown stock register, GRNs, Lab QC assays, vendor POs, and costing.',
    crud: [
      { key: 'can_read', label: 'Read', desc: 'View chemical stock register & ledger' },
      { key: 'can_write', label: 'Write', desc: 'Create new inward GRNs & production issues' },
      { key: 'can_edit', label: 'Edit', desc: 'Modify existing chemical specs, limits & POs' },
      { key: 'can_delete', label: 'Delete', desc: 'Remove chemical daybook or catalog entries' }
    ],
    fieldsAndActions: [
      { key: 'post_inward_grn', label: 'Post Inward GRN (+In)', type: 'action', risk: 'medium' },
      { key: 'issue_to_production', label: 'Issue Chemicals to Batch (-Out)', type: 'action', risk: 'medium' },
      { key: 'approve_lab_qc', label: 'Approve / Reject Lab QC Release', type: 'action', risk: 'high' },
      { key: 'edit_reorder_thresholds', label: 'Edit Critical & Reorder Thresholds', type: 'field', risk: 'high' },
      { key: 'edit_vendor_po', label: 'Create & Modify Vendor Purchase Orders', type: 'action', risk: 'high' },
      { key: 'edit_cost_pricing', label: 'View / Edit Unit Cost & Valuation Fields', type: 'field', risk: 'high' },
      { key: 'edit_chemical_master', label: 'Edit Chemical Master Specifications', type: 'field', risk: 'medium' },
      { key: 'delete_daybook_entries', label: 'Delete Chemical Daybook Transactions', type: 'action', risk: 'critical' }
    ]
  },
  {
    key: 'finished_goods',
    label: 'Finished Goods (Main Godown FG)',
    shortLabel: 'Finished Goods',
    color: 'purple',
    description: 'Main Godown FG inventory, branch despatches, damage/breakage logs, and MRP valuation.',
    crud: [
      { key: 'can_read', label: 'Read', desc: 'View FG stock balances & branch movement' },
      { key: 'can_write', label: 'Write', desc: 'Record FG inward receipts & despatches' },
      { key: 'can_edit', label: 'Edit', desc: 'Modify FG catalog, thresholds & damage logs' },
      { key: 'can_delete', label: 'Delete', desc: 'Delete FG ledger or damage records' }
    ],
    fieldsAndActions: [
      { key: 'post_fg_inward', label: 'Post Finished Goods Inward (+In)', type: 'action', risk: 'medium' },
      { key: 'post_fg_despatch', label: 'Post Inter-Godown / Branch Despatch (-Out)', type: 'action', risk: 'medium' },
      { key: 'log_fg_damage', label: 'Log FG Damage & Breakage Incidents', type: 'action', risk: 'medium' },
      { key: 'approve_branch_returns', label: 'Approve Inbound Branch Returns', type: 'action', risk: 'high' },
      { key: 'edit_critical_limits', label: 'Edit FG Critical Stock Limits', type: 'field', risk: 'high' },
      { key: 'edit_mrp_valuation', label: 'Edit MRP, Rate & Stock Valuation Fields', type: 'field', risk: 'high' },
      { key: 'export_fg_reports', label: 'Export FG Stock & Valuation CSVs (Admin / Super Admin Only)', type: 'action', risk: 'critical' },
      { key: 'delete_fg_entries', label: 'Delete FG Movement / Damage Records', type: 'action', risk: 'critical' }
    ]
  },
  {
    key: 'packing',
    label: 'Packing Materials & Batch BOM',
    shortLabel: 'Packing',
    color: 'teal',
    description: 'Weight-based BOM dispensing, brand bottle/cap/sticker selection, kit ratios, and unit weights.',
    crud: [
      { key: 'can_read', label: 'Read', desc: 'View packing stock, BOM kits & weights' },
      { key: 'can_write', label: 'Write', desc: 'Issue batch packing kits & inward entries' },
      { key: 'can_edit', label: 'Edit', desc: 'Modify BOM kit ratios, weights & defaults' },
      { key: 'can_delete', label: 'Delete', desc: 'Delete packing daybook or weight records' }
    ],
    fieldsAndActions: [
      { key: 'issue_batch_bom', label: 'Issue Packing Materials to Shop Floor', type: 'action', risk: 'medium' },
      { key: 'edit_bom_kit_ratios', label: 'Edit Packaging BOM Kit Ratios', type: 'field', risk: 'high' },
      { key: 'override_bottle_cap_sticker', label: 'Override Brand Bottle / Cap / Sticker Defaults', type: 'field', risk: 'high' },
      { key: 'edit_unit_weights', label: 'Calibrate Unit & Sheet Gram Weights', type: 'field', risk: 'high' },
      { key: 'edit_wastage_allowance', label: 'Modify Batch Wastage % Allowance Field', type: 'field', risk: 'medium' },
      { key: 'edit_critical_limits', label: 'Edit Packing Critical Stock Thresholds', type: 'field', risk: 'high' },
      { key: 'manage_packing_vendors_po', label: 'Create & Modify Packing Vendor Purchase Orders', type: 'action', risk: 'high' },
      { key: 'release_qa_hold_lots', label: 'Release QA-Hold Packaging Lots', type: 'action', risk: 'high' },
      { key: 'delete_packing_entries', label: 'Delete Packing Daybook Entries', type: 'action', risk: 'critical' }
    ]
  },
  {
    key: 'procurement',
    label: 'Procurement, Vendors & Purchase Orders',
    shortLabel: 'Procurement & POs',
    color: 'sky',
    description: 'Vendor master management, rate contracts, and Purchase Order workflows across Chemicals and Packing Materials.',
    crud: [
      { key: 'can_read', label: 'Read', desc: 'View vendor directories, shortage queues & PO status' },
      { key: 'can_write', label: 'Write', desc: 'Create Chemical & Packing Purchase Orders and add vendors' },
      { key: 'can_edit', label: 'Edit', desc: 'Modify vendor contracts, rates, lead times & PO stages' },
      { key: 'can_delete', label: 'Delete', desc: 'Deactivate suppliers or cancel PO records' }
    ],
    fieldsAndActions: [
      { key: 'rename_vendor_names', label: 'Edit Vendor Name Field (Approved Vendor Directory)', type: 'field', risk: 'medium' },
      { key: 'manage_chemical_vendors', label: 'Manage Chemical Approved Vendors & Contracts', type: 'action', risk: 'high' },
      { key: 'create_track_chemical_pos', label: 'Create, Track & Receive Chemical Purchase Orders', type: 'action', risk: 'high' },
      { key: 'manage_packing_vendors', label: 'Manage Packing Approved Suppliers & Contracts', type: 'action', risk: 'high' },
      { key: 'create_track_packing_pos', label: 'Create, Track & Receive Packing Purchase Orders', type: 'action', risk: 'high' },
      { key: 'view_chemical_shortage_monitor', label: 'Access Chemical Monitor & Shortage Alerts', type: 'action', risk: 'low' },
      { key: 'view_packing_shortage_monitor', label: 'Access Packing Monitor & Shortage Alerts', type: 'action', risk: 'low' },
      { key: 'edit_contract_unit_rates', label: 'Edit Vendor Contract Unit Rates & Payment Terms', type: 'field', risk: 'high' },
      { key: 'delete_vendor_or_po_records', label: 'Delete Vendor Master or PO History Records', type: 'action', risk: 'critical' }
    ]
  },
  {
    key: 'operations',
    label: 'Production, Despatch & Audit Governance',
    shortLabel: 'Ops & Governance',
    color: 'indigo',
    description: 'Master production formulas, batch scheduling, digital signatures on challans, and exports.',
    crud: [
      { key: 'can_read', label: 'Read', desc: 'View production batches & despatch challans' },
      { key: 'can_write', label: 'Write', desc: 'Create new batches & despatch notes' },
      { key: 'can_edit', label: 'Edit', desc: 'Edit formulas, challans & batch targets' },
      { key: 'can_delete', label: 'Delete', desc: 'Cancel or delete operational records' }
    ],
    fieldsAndActions: [
      { key: 'create_production_batch', label: 'Schedule & Launch Production Batches', type: 'action', risk: 'medium' },
      { key: 'edit_master_formulas', label: 'Modify Master Chemical Formulas', type: 'field', risk: 'critical' },
      { key: 'create_despatch_challan', label: 'Create Inter-Godown Despatch Challans', type: 'action', risk: 'medium' },
      { key: 'affix_digital_signature', label: 'Affix Official Digital Signature & Seal', type: 'action', risk: 'high' },
      { key: 'view_system_audit_logs', label: 'View System Audit & Activity Logs', type: 'action', risk: 'medium' },
      { key: 'export_erp_csv', label: 'Export ERP Data & Audit Reports (CSV — Admin / Super Admin Only)', type: 'action', risk: 'critical' }
    ]
  }
];

/**
 * Strict RBAC Guard for Export CSV across the entire ERP:
 * Exclusively permitted for Super Admin and Admin roles only.
 * Removed from all standard user tiers (Godown Managers, In-Charges, Purchase, Lab QC, MRP, Sales, Branch, Van, Production).
 */
export function canExportCsv(user) {
  if (!user) return false;
  const role = String(user.role_title || '').toLowerCase();
  const cat = String(user.role_category || '').toLowerCase();
  const fullName = String(user.full_name || '').toLowerCase();

  const isSuperAdmin =
    String(user.id || '').trim().toUpperCase() === 'USR-01' ||
    role.includes('super admin') ||
    role.includes('managing director') ||
    role.includes('ceo') ||
    cat.includes('super admin');

  if (isSuperAdmin) return true;

  const isExcludedDeptRole =
    role.includes('chemical') ||
    role.includes('packing') ||
    role.includes('godown') ||
    role.includes('purchase') ||
    role.includes('procurement') ||
    role.includes('vendor') ||
    role.includes('lab') ||
    role.includes('qc') ||
    role.includes('safety') ||
    role.includes('mrp') ||
    role.includes('in-charge') ||
    role.includes('incharge') ||
    role.includes('branch') ||
    role.includes('van') ||
    role.includes('sales') ||
    role.includes('production') ||
    role.includes('driver');

  if (isExcludedDeptRole) return false;

  return (
    role.includes('admin') ||
    cat.includes('admin') ||
    role.includes('director')
  );
}

/**
 * Canonical Segregation-of-Duties (SoD) resolver for Store Managers & Store In-Charges:
 * Chemical Managers, Chemical Raw Materials In-Charges, Packing Managers, and Packing Materials In-Charges:
 *  - CANNOT view 'Vendors & POs', create/generate/edit Purchase Orders, or initiate purchases.
 *  - CAN view their department's approved vendor list and edit vendor names ONLY.
 */
export function isStoreCustodianRole(user) {
  if (!user) return false;
  const role = String(user.role_title || '').toLowerCase();
  const cat = String(user.role_category || '').toLowerCase();
  const unitId = String(user.unit_id || '').toUpperCase();
  const fullName = String(user.full_name || '').toLowerCase();

  const isSuperOrAdmin =
    String(user.id || '').trim().toUpperCase() === 'USR-01' ||
    String(user.id || '').trim().toUpperCase() === 'USR-02' ||
    role.includes('super admin') ||
    role.includes('managing director') ||
    role.includes('ceo') ||
    role.includes('director') ||
    cat.includes('super admin') ||
    (role.includes('admin') && !role.includes('chemical') && !role.includes('packing'));
  if (isSuperOrAdmin) return false;

  const isPurchaseMgr =
    user.id === 'USR-18' ||
    unitId === 'U-DEPT-PROC' ||
    role.includes('purchase manager') ||
    role.includes('procurement manager') ||
    role.includes('vendor & po') ||
    role.includes('vendors & po') ||
    role.includes('chemical procurement') ||
    role.includes('procurement & po') ||
    cat.includes('procurement & purchase');
  if (isPurchaseMgr) return false;

  if (['USR-14', 'USR-15', 'USR-16', 'USR-17'].includes(user.id)) return true;

  const isChemCustodian =
    (role.includes('chemical') || unitId === 'U-GODOWN-CHEM') &&
    (role.includes('manager') || role.includes('in-charge') || role.includes('incharge'));
  const isPackCustodian =
    (role.includes('packing') || unitId === 'U-GODOWN-PACK') &&
    (role.includes('manager') || role.includes('in-charge') || role.includes('incharge'));

  return Boolean(isChemCustodian || isPackCustodian);
}

export function getStoreProcurementRestriction(user, savedPermissionsList = []) {
  if (!user) {
    return {
      isRestrictedCustodian: true,
      canManagePurchaseOrders: false,
      canManageVendorsFull: false,
      canRenameVendorOnly: false,
      canEditVendorName: false
    };
  }
  const role = String(user.role_title || '').toLowerCase();
  const cat = String(user.role_category || '').toLowerCase();
  const unitId = String(user.unit_id || '').toUpperCase();
  const uid = String(user.id || '').trim().toUpperCase();

  // Explicit allowlist: Super Admin, Admin/CEO/Director, or dedicated Purchase/Procurement Officer
  const isAuthorizedBuyerOrAdmin =
    uid === 'USR-01' ||
    uid === 'USR-02' ||
    uid === 'USR-18' ||
    unitId === 'U-DEPT-PROC' ||
    role.includes('super admin') ||
    role.includes('managing director') ||
    role.includes('ceo') ||
    role.includes('director') ||
    cat.includes('super admin') ||
    role.includes('purchase manager') ||
    role.includes('procurement manager') ||
    role.includes('vendor & po') ||
    role.includes('vendors & po') ||
    role.includes('chemical procurement') ||
    role.includes('procurement & po') ||
    cat.includes('procurement & purchase') ||
    (role.includes('admin') && !role.includes('chemical') && !role.includes('packing') && !role.includes('in-charge') && !role.includes('incharge'));

  if (isAuthorizedBuyerOrAdmin) {
    return {
      isRestrictedCustodian: false,
      canManagePurchaseOrders: true,
      canManageVendorsFull: true,
      canRenameVendorOnly: false,
      canEditVendorName: true
    };
  }

  // Respect explicit Super Admin granular override only if PO/vendor management was intentionally granted
  const customRecord = (savedPermissionsList || []).find((p) => p?.user_id === user?.id);
  if (customRecord && customRecord.override_enabled) {
    const p = customRecord.permissions || {};
    const explicitPoAccess = Boolean(
      p.procurement?.create_track_chemical_pos ||
      p.procurement?.create_track_packing_pos ||
      p.chemicals?.edit_vendor_po ||
      p.packing?.manage_packing_vendors_po
    );
    const explicitFullVendor = Boolean(
      p.procurement?.manage_chemical_vendors || p.procurement?.manage_packing_vendors
    );
    const explicitVendorNameEdit = Boolean(p.procurement?.rename_vendor_names);
    if (explicitPoAccess || explicitFullVendor || explicitVendorNameEdit) {
      return {
        isRestrictedCustodian: !explicitPoAccess && !explicitFullVendor,
        canManagePurchaseOrders: explicitPoAccess,
        canManageVendorsFull: explicitFullVendor,
        canRenameVendorOnly: !explicitFullVendor && explicitVendorNameEdit,
        canEditVendorName: explicitFullVendor || explicitVendorNameEdit
      };
    }
  }

  return {
    isRestrictedCustodian: true,
    canManagePurchaseOrders: false,
    canManageVendorsFull: false,
    canRenameVendorOnly: false,
    canEditVendorName: false
  };
}

/**
 * Field-level permission check for Vendor Name on the Approved Vendor Directory DocType:
 *  - Read-Only (false) for Packing Manager, Packing Incharge, Chemical Manager, and Chemical Incharge
 *  - Full Edit Access (true) for Purchase Manager, Admin, and Super Admin
 */
export function canEditVendorNameField(user, savedPermissionsList = []) {
  if (!user) return false;
  const id = String(user.id || '').trim().toUpperCase();
  const role = String(user.role_title || '').toLowerCase();
  const cat = String(user.role_category || '').toLowerCase();
  const unitId = String(user.unit_id || '').toUpperCase();
  const fullName = String(user.full_name || '').toLowerCase();

  // 1. Admin / Super Admin / Director / MD / CEO -> Full Edit Access
  const isAdminOrSuperAdmin =
    id === 'USR-01' ||
    id === 'USR-02' ||
    role.includes('super admin') ||
    role.includes('managing director') ||
    role.includes('ceo') ||
    role.includes('director') ||
    cat.includes('super admin') ||
    (role.includes('admin') &&
      !role.includes('lab') &&
      !role.includes('safety') &&
      !role.includes('mrp') &&
      !role.includes('in-charge') &&
      !role.includes('incharge'));
  if (isAdminOrSuperAdmin) return true;

  // 2. Purchase Manager -> Full Edit Access
  const isPurchaseManager =
    id === 'USR-18' ||
    unitId === 'U-DEPT-PROC' ||
    role.includes('purchase manager') ||
    role.includes('procurement manager') ||
    cat.includes('procurement & purchase');
  if (isPurchaseManager) return true;

  // 3. Store Managers & In-Charges (Packing Manager, Packing Incharge, Chemical Manager, Chemical Incharge) -> Read-Only by default
  const customRecord = (savedPermissionsList || []).find((p) => p?.user_id === user?.id);
  if (customRecord && customRecord.override_enabled) {
    const p = customRecord.permissions || {};
    return Boolean(
      p.procurement?.rename_vendor_names ||
      p.procurement?.manage_chemical_vendors ||
      p.procurement?.manage_packing_vendors
    );
  }

  return false;
}

/**
 * Vendor Directory visibility guard:
 * Strictly visible ONLY to:
 *  - Admin / Super Admin accounts
 *  - Purchase Manager accounts
 *  - Chemical Manager accounts (NOT Chemical In-Charge)
 *  - Packing Manager accounts (NOT Packing In-Charge)
 */
export function canAccessVendorDirectory(user, savedPermissionsList = []) {
  if (!user) return false;
  const id = String(user.id || '').trim().toUpperCase();
  const role = String(user.role_title || '').toLowerCase();
  const cat = String(user.role_category || '').toLowerCase();
  const unitId = String(user.unit_id || '').toUpperCase();
  const fullName = String(user.full_name || '').toLowerCase();

  // 1. Admin / Super Admin / Director / MD / CEO
  const isAdminAccount =
    id === 'USR-01' ||
    id === 'USR-02' ||
    role.includes('super admin') ||
    role.includes('managing director') ||
    role.includes('ceo') ||
    role.includes('director') ||
    cat.includes('super admin') ||
    (role.includes('admin') &&
      !role.includes('lab') &&
      !role.includes('safety') &&
      !role.includes('mrp') &&
      !role.includes('in-charge') &&
      !role.includes('incharge'));
  if (isAdminAccount) return true;

  // 2. Purchase Manager
  const isPurchaseManager =
    id === 'USR-18' ||
    unitId === 'U-DEPT-PROC' ||
    role.includes('purchase manager') ||
    role.includes('procurement manager') ||
    cat.includes('procurement & purchase');
  if (isPurchaseManager) return true;

  // Explicitly exclude In-Charge accounts (USR-15, USR-17, or any in-charge role/category)
  const isInCharge =
    id === 'USR-15' ||
    id === 'USR-17' ||
    role.includes('in-charge') ||
    role.includes('incharge') ||
    cat.includes('in-charge') ||
    cat.includes('incharge');
  if (isInCharge) return false;

  // 3. Chemical Manager (USR-14 or Chemical Godown Manager)
  const isChemicalManager =
    id === 'USR-14' ||
    ((role.includes('chemical') || unitId === 'U-GODOWN-CHEM') &&
      (role.includes('manager') || cat.includes('manager')));
  if (isChemicalManager) return true;

  // 4. Packing Manager (USR-16 or Packing Godown Manager)
  const isPackingManager =
    id === 'USR-16' ||
    ((role.includes('packing') || unitId === 'U-GODOWN-PACK') &&
      (role.includes('manager') || cat.includes('manager')));
  if (isPackingManager) return true;

  return false;
}

// Generate a sensible baseline matrix from a user's department/role (used when initializing overrides)
export function buildBaselinePermissionsForUser(user) {
  const role = String(user?.role_title || '').toLowerCase();
  const cat = String(user?.role_category || '').toLowerCase();
  const unitId = String(user?.unit_id || '').toUpperCase();
  const isSuper =
    String(user?.id || '').trim().toUpperCase() === 'USR-01' ||
    role.includes('super admin') ||
    role.includes('managing director') ||
    cat.includes('super admin');
  const isPurchaseManager =
    !isSuper &&
    (user?.id === 'USR-18' ||
      unitId === 'U-DEPT-PROC' ||
      role.includes('purchase manager') ||
      role.includes('procurement manager') ||
      cat.includes('procurement & purchase'));
  const isCustodian = isStoreCustodianRole(user);
  const isChem = !isPurchaseManager && (role.includes('chemical') || unitId === 'U-GODOWN-CHEM');
  const isFg = !isPurchaseManager && (role.includes('main godown') || role.includes('fg'));
  const isPack = !isPurchaseManager && (role.includes('packing') || unitId === 'U-GODOWN-PACK');
  const isManager = role.includes('manager') || role.includes('admin') || role.includes('director') || role.includes('cfo');

  if (isPurchaseManager) {
    return buildPresetPermissions('PURCHASE_MANAGER');
  }

  const matrix = {};
  PERMISSION_DEPARTMENTS.forEach((dept) => {
    if (isCustodian && dept.key === 'procurement') {
      const procObj = {
        can_read: true,
        can_write: false,
        can_edit: false,
        can_delete: false
      };
      dept.fieldsAndActions.forEach((fa) => {
        procObj[fa.key] =
          (isChem && fa.key === 'view_chemical_shortage_monitor') ||
          (isPack && fa.key === 'view_packing_shortage_monitor');
      });
      matrix[dept.key] = procObj;
      return;
    }

    const inScope =
      isSuper ||
      (dept.key === 'chemicals' && isChem) ||
      (dept.key === 'finished_goods' && isFg) ||
      (dept.key === 'packing' && isPack) ||
      (dept.key === 'procurement' && !isCustodian && isManager) ||
      (dept.key === 'operations' && (isManager || isFg)) ||
      (!isChem && !isFg && !isPack);

    const deptObj = {
      can_read: inScope,
      can_write: isSuper || (inScope && true),
      can_edit: isSuper || (inScope && isManager),
      can_delete: isSuper
    };

    dept.fieldsAndActions.forEach((fa) => {
      if (fa.key === 'export_fg_reports' || fa.key === 'export_erp_csv') {
        deptObj[fa.key] = canExportCsv(user);
      } else if (isSuper) {
        deptObj[fa.key] = true;
      } else if (!inScope) {
        deptObj[fa.key] = false;
      } else if (
        isCustodian &&
        (fa.key === 'edit_vendor_po' || fa.key === 'manage_packing_vendors_po')
      ) {
        deptObj[fa.key] = false;
      } else if (fa.risk === 'critical') {
        deptObj[fa.key] = false;
      } else if (fa.risk === 'high') {
        deptObj[fa.key] = isManager;
      } else {
        deptObj[fa.key] = true;
      }
    });

    matrix[dept.key] = deptObj;
  });

  return matrix;
}

export function buildPresetPermissions(presetName) {
  const matrix = {};
  PERMISSION_DEPARTMENTS.forEach((dept) => {
    const deptObj = {};
    if (presetName === 'READ_ONLY') {
      deptObj.can_read = true;
      deptObj.can_write = false;
      deptObj.can_edit = false;
      deptObj.can_delete = false;
      dept.fieldsAndActions.forEach((fa) => {
        deptObj[fa.key] = fa.risk === 'low';
      });
    } else if (presetName === 'OPERATOR_NO_EDIT') {
      deptObj.can_read = true;
      deptObj.can_write = true;
      deptObj.can_edit = false;
      deptObj.can_delete = false;
      dept.fieldsAndActions.forEach((fa) => {
        deptObj[fa.key] = fa.type === 'action' && fa.risk !== 'critical' && fa.risk !== 'high';
      });
    } else if (presetName === 'FULL_MANAGER') {
      deptObj.can_read = true;
      deptObj.can_write = true;
      deptObj.can_edit = true;
      deptObj.can_delete = false;
      dept.fieldsAndActions.forEach((fa) => {
        deptObj[fa.key] = fa.risk !== 'critical';
      });
    } else if (presetName === 'PURCHASE_MANAGER') {
      if (dept.key === 'procurement') {
        deptObj.can_read = true;
        deptObj.can_write = true;
        deptObj.can_edit = true;
        deptObj.can_delete = false;
        dept.fieldsAndActions.forEach((fa) => {
          deptObj[fa.key] = fa.risk !== 'critical';
        });
      } else if (dept.key === 'chemicals') {
        deptObj.can_read = true;
        deptObj.can_write = true;
        deptObj.can_edit = true;
        deptObj.can_delete = false;
        dept.fieldsAndActions.forEach((fa) => {
          deptObj[fa.key] =
            fa.key === 'edit_vendor_po' ||
            fa.key === 'edit_cost_pricing' ||
            fa.key === 'post_inward_grn';
        });
      } else if (dept.key === 'packing') {
        deptObj.can_read = true;
        deptObj.can_write = true;
        deptObj.can_edit = true;
        deptObj.can_delete = false;
        dept.fieldsAndActions.forEach((fa) => {
          deptObj[fa.key] = fa.key === 'manage_packing_vendors_po';
        });
      } else {
        deptObj.can_read = false;
        deptObj.can_write = false;
        deptObj.can_edit = false;
        deptObj.can_delete = false;
        dept.fieldsAndActions.forEach((fa) => {
          deptObj[fa.key] = false;
        });
      }
    } else if (presetName === 'LOCK_ALL') {
      deptObj.can_read = false;
      deptObj.can_write = false;
      deptObj.can_edit = false;
      deptObj.can_delete = false;
      dept.fieldsAndActions.forEach((fa) => {
        deptObj[fa.key] = false;
      });
    }
    matrix[dept.key] = deptObj;
  });
  return matrix;
}

// Runtime Resolver: Checks independent per-user granular overrides FIRST, then falls back to baseline
export function resolveGranularPermission(user, savedPermissionsList, deptKey, permKey) {
  if (!user) return false;
  // Strict global policy: Export CSV is exclusively restricted to Super Admin and Admin roles
  if (permKey === 'export_fg_reports' || permKey === 'export_erp_csv') {
    return canExportCsv(user);
  }
  const role = String(user.role_title || '').toLowerCase();
  if (role.includes('super admin') || role.includes('managing director')) return true;

  const customRecord = (savedPermissionsList || []).find((p) => p.user_id === user.id);
  if (customRecord && customRecord.override_enabled && customRecord.permissions?.[deptKey]) {
    if (typeof customRecord.permissions[deptKey][permKey] === 'boolean') {
      return customRecord.permissions[deptKey][permKey];
    }
  }
  const baseline = buildBaselinePermissionsForUser(user);
  return Boolean(baseline?.[deptKey]?.[permKey]);
}
