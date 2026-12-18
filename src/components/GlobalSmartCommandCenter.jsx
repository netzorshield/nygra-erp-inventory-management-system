import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  X,
  ArrowRight,
  Sparkles,
  Layers,
  Factory,
  Droplets,
  Package,
  FlaskConical,
  Shield,
  History,
  FileSpreadsheet,
  LayoutGrid,
  Scale,
  Tag,
  Activity,
  ShieldAlert,
  FileText,
  Zap,
  BookOpen,
  Truck,
  ClipboardList,
  Warehouse
} from 'lucide-react';
import { PK_ITEMS_FULL } from '../data/nygraFullWorkbookData.js';
import { ROLE_LAYOUT_EDITOR_NAV_ID } from '../utils/roleDashboardLayouts.js';

export default function GlobalSmartCommandCenter({
  open,
  onClose,
  onNavigate,
  isSuperAdmin = false,
  isSessionSuperAdmin = false,
  isAdminOrSuperAdmin = false,
  scope = { isFg: false, isChem: false, isPack: false, isQc: false, isMrp: false, isSafetyAudit: false, isVendorsPo: false, lockedChemSubTab: null },
  data = {}
}) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
        else onClose('__OPEN__');
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Role-scoped navigation targets (Strictly enforces RBAC & SoD)
  const allowedModules = useMemo(() => {
    const readOnlyVoucherEntries = scope.canAccessReadOnlyVouchers
      ? [
          {
            id: 'ro-issued-production-voucher',
            label: 'Issued Production Voucher',
            group: 'Read-Only Vouchers',
            icon: FlaskConical
          },
          {
            id: 'ro-issued-packing-voucher',
            label: 'Issued Packing Voucher',
            group: 'Read-Only Vouchers',
            icon: Package
          }
        ]
      : [];
    const withSuperAdminHyperJump = (items) =>
      isSessionSuperAdmin
        ? [...items, { id: 'Hyper Jump', label: 'Hyper Jump — Dynamic Perspective Switcher', group: 'Super Admin', icon: Zap }]
        : items;
    const withReadOnly = (items) => withSuperAdminHyperJump([...items, ...readOnlyVoucherEntries]);

    if (scope.isSubGodownStaff) {
      return withSuperAdminHyperJump([
        { id: 'Sub-Godowns', label: 'My Sub-Godown Inventory & Ledger', group: 'Sub-Godown', icon: Warehouse }
      ]);
    }

    if (scope.isPurchaseManager) {
      return withReadOnly([
        { id: 'pm-overview', label: 'Purchase Dashboard', group: 'Procurement', icon: LayoutGrid },
        { id: 'pm-purchase-requests', label: 'Purchase Requests', group: 'Procurement', icon: ClipboardList },
        { id: 'pm-vendors-directory', label: 'Approved Vendors Directory', group: 'Procurement', icon: Package },
        { id: 'pm-chem-monitor', label: 'Chemical Stock Monitor', group: 'Chemicals', icon: Droplets },
        { id: 'pm-chem-vendors', label: 'Chemical Vendors & POs', group: 'Chemicals', icon: FileText },
        { id: 'pm-pack-monitor', label: 'Packing Stock Monitor', group: 'Packing', icon: Package },
        { id: 'pm-pack-vendors', label: 'Packing Vendors & POs', group: 'Packing', icon: FileText }
      ]);
    }
    if (scope.isProductionTeam) {
      return withReadOnly([
        { id: 'pp-monitor', label: 'Production Monitor', group: 'Production', icon: LayoutGrid },
        { id: 'pp-today', label: 'Issued Production', group: 'Production', icon: ClipboardList },
        { id: 'pp-voucher', label: 'Production Voucher', group: 'Production', icon: FlaskConical },
        ...(scope.isProductionPlanner
          ? [
              { id: 'pp-issued-packing', label: 'Issued Packing', group: 'Packing', icon: Package },
              { id: 'pp-packing', label: 'Packing Journal', group: 'Packing', icon: ClipboardList },
              { id: 'pp-packing-logs', label: 'Packing Journal Voucher Logs', group: 'Packing', icon: FileText },
              { id: 'fg-ledger-daybook', label: 'FG Ledger (Read-Only)', group: 'Finished Goods', icon: BookOpen }
            ]
          : []),
        { id: 'pp-logs', label: 'Finished Production Register', group: 'Production', icon: History }
      ]);
    }
    if (scope.isMrp || scope.lockedChemSubTab === 'mrp') {
      return withReadOnly([
        { id: 'chem-mrp', label: 'Ingredients Reorder', group: 'Navigation', icon: Zap }
      ]);
    }
    if (scope.isSafetyAudit || scope.lockedChemSubTab === 'reports') {
      return withReadOnly([
        { id: 'chem-reports', label: 'Safety & Audit', group: 'Navigation', icon: Shield }
      ]);
    }
    if (scope.isVendorsPo || scope.lockedChemSubTab === 'vendors') {
      return withReadOnly([
        { id: 'chem-vendors', label: 'Vendors & POs', group: 'Navigation', icon: Package }
      ]);
    }
    if (scope.isFg) {
      return withReadOnly([
        { id: 'Main Godown FG', label: 'Main Godown FG', group: 'Navigation', icon: Factory },
        { id: 'Main Godown FG Ledger', label: 'Main Godown FG Ledger', group: 'Main Godown FG', icon: BookOpen },
        { id: 'fg-ledger-fg-ledger', label: 'Finished Goods Ledger', group: 'Main Godown FG Ledger', icon: BookOpen },
        { id: 'fg-ledger-brand', label: 'Brand', group: 'Main Godown FG Ledger', icon: Tag },
        { id: 'fg-ledger-register', label: 'Finished Goods Stock Register', group: 'Main Godown FG Ledger', icon: Package },
        { id: 'fg-ledger-catalog', label: 'Brands & Products Master', group: 'Main Godown FG Ledger', icon: Layers },
        { id: 'fg-ledger-channels', label: 'Hypermarket, Distributor & Branch Dispatches', group: 'Main Godown FG Ledger', icon: Truck },
        { id: 'fg-ledger-daybook', label: 'Finished Goods Daybook', group: 'Main Godown FG Ledger', icon: ClipboardList },
        { id: 'fg-ledger-batches', label: 'Factory Floor → FG Batch Receipts', group: 'Main Godown FG Ledger', icon: Factory },
        { id: 'Critical & Current FG Stock', label: 'Critical & Current FG Stock', group: 'Navigation', icon: Activity },
        { id: 'Log FG Damage', label: 'Log FG Damage', group: 'Navigation', icon: ShieldAlert },
        { id: 'Despatch & Return', label: 'Despatch & Return', group: 'Navigation', icon: FileText }
      ]);
    }
    if (scope.isChem) {
      return withReadOnly([
        { id: 'chem-dashboard', label: 'Chemical Monitor Dashboard', group: 'Navigation', icon: LayoutGrid },
        { id: 'chem-register', label: 'Chemical Stock Register', group: 'Navigation', icon: Droplets },
        { id: 'chem-daybook', label: 'Chemical Daybook & Movements', group: 'Navigation', icon: FileText },
        { id: 'chem-extra-issued', label: 'Chemical Extra Issued', group: 'Navigation', icon: ClipboardList },
        ...(scope.canViewVendorDir
          ? [{ id: 'chem-vendor-dir', label: 'Chemical Vendor Directory', group: 'Navigation', icon: Package }]
          : []),
        { id: 'chem-mrp', label: 'Ingredients Reorder', group: 'Navigation', icon: Zap },
        { id: 'chem-reports', label: 'Safety & Audit', group: 'Navigation', icon: Shield }
      ]);
    }
    if (scope.isPack) {
      return withReadOnly([
        { id: 'pack-monitor', label: 'Packing Materials Monitor Dashboard', group: 'Navigation', icon: LayoutGrid },
        { id: 'pack-register', label: 'Packaging Inventory & Precision Dispensing Suite', group: 'Navigation', icon: Package },
        { id: 'pack-calculator', label: 'Smart Packing Allocation', group: 'Navigation', icon: Scale },
        { id: 'pack-stickers', label: 'Sticker Batch Selector', group: 'Navigation', icon: Tag },
        { id: 'pack-weights', label: 'Unit Weight Master', group: 'Navigation', icon: Layers },
        { id: 'pack-kits', label: 'Packaging Journal Studio', group: 'Navigation', icon: Layers },
        { id: 'pack-daybook', label: 'Godown Daybook & Ledger', group: 'Navigation', icon: FileText },
        { id: 'pack-reorder', label: 'Packing Materials Reorder', group: 'Navigation', icon: Zap },
        ...(scope.canViewVendorDir
          ? [{ id: 'pack-vendor-dir', label: 'Packing Vendor Directory', group: 'Navigation', icon: Package }]
          : [])
      ]);
    }

    const base = [
      { id: 'Dashboard', label: 'Executive Dashboard', group: 'Modules', icon: LayoutGrid },
      ...(isSuperAdmin
        ? [
            { id: 'Brand & Product Master', label: 'Brand & Product Master (Relational BOM Hub)', group: 'Super Admin', icon: Layers },
            { id: 'Catalog Setup', label: 'Catalog Setup (New Brand & Product Profile)', group: 'Super Admin', icon: Sparkles }
          ]
        : []),
      { id: 'Main Godown FG', label: 'Main Godown FG', group: 'Modules', icon: Factory },
      ...(isSuperAdmin || isAdminOrSuperAdmin
        ? [{ id: 'Sub-Godowns', label: 'Sub-Godowns (Multi-Godown Ledgers & Approvals)', group: isSuperAdmin ? 'Super Admin' : 'Admin', icon: Warehouse }]
        : []),
      { id: 'Main Godown FG Ledger', label: 'Main Godown FG Ledger', group: 'Main Godown FG', icon: BookOpen },
      { id: 'fg-ledger-fg-ledger', label: 'Finished Goods Ledger', group: 'Main Godown FG Ledger', icon: BookOpen },
      { id: 'fg-ledger-brand', label: 'Brand', group: 'Main Godown FG Ledger', icon: Tag },
      { id: 'fg-ledger-register', label: 'Finished Goods Stock Register', group: 'Main Godown FG Ledger', icon: Package },
      { id: 'fg-ledger-catalog', label: 'Brands & Products Master', group: 'Main Godown FG Ledger', icon: Layers },
      { id: 'fg-ledger-channels', label: 'Hypermarket, Distributor & Branch Dispatches', group: 'Main Godown FG Ledger', icon: Truck },
      { id: 'fg-ledger-daybook', label: 'Finished Goods Daybook', group: 'Main Godown FG Ledger', icon: ClipboardList },
      { id: 'fg-ledger-batches', label: 'Factory Floor → FG Batch Receipts', group: 'Main Godown FG Ledger', icon: Factory },
      { id: 'Critical & Current FG Stock', label: 'Critical & Current FG Stock', group: 'Main Godown FG', icon: Activity },
      { id: 'Log FG Damage', label: 'Log FG Damage', group: 'Main Godown FG', icon: ShieldAlert },
      { id: 'Despatch & Return', label: 'Despatch & Return', group: 'Main Godown FG', icon: FileText },
      { id: 'Chemicals Inventory', label: 'Chemicals Inventory', group: 'Modules', icon: Droplets },
      { id: 'chem-register', label: 'Chemical Stock Register', group: 'Chemicals', icon: Droplets },
      { id: 'chem-mrp', label: 'Ingredients Reorder', group: 'Chemicals', icon: Zap },
      { id: 'Packing Materials', label: 'Packaging Inventory & Precision Dispensing Suite', group: 'Modules', icon: Package },
      { id: 'pack-monitor', label: 'Packing Materials Monitor Dashboard', group: 'Packing', icon: LayoutGrid },
      { id: 'pack-calculator', label: 'Smart Packing Allocation', group: 'Packing', icon: Scale },
      { id: 'pack-stickers', label: 'Sticker Batch Selector', group: 'Packing', icon: Tag },
      { id: 'pack-kits', label: 'Packaging Journal Studio', group: 'Packing', icon: Layers },
      { id: 'pack-reorder', label: 'Packing Materials Reorder', group: 'Packing', icon: Zap },
      { id: 'Production & Formulas', label: 'Production & Formulas', group: 'Modules', icon: FlaskConical },
      ...readOnlyVoucherEntries,
      ...(isSuperAdmin
        ? [
            { id: 'Logs', label: 'System Audit Logs', group: 'Super Admin', icon: History },
            { id: 'Advanced Export', label: 'Advanced Export Dashboard (Excel & Sheets)', group: 'Super Admin', icon: FileSpreadsheet },
            { id: 'Admin', label: 'Admin Console & Granular Permissions', group: 'Super Admin', icon: Shield },
            { id: 'System Customizer', label: 'Enterprise Configuration Studio (Branding & Settings)', group: 'Super Admin', icon: Sparkles },
            { id: ROLE_LAYOUT_EDITOR_NAV_ID, label: 'Enterprise Configuration Studio — Role Dashboard Canvas', group: 'Super Admin', icon: LayoutGrid }
          ]
        : []),
      ...(isSessionSuperAdmin
        ? [{ id: 'Hyper Jump', label: 'Hyper Jump — Dynamic Perspective Switcher', group: 'Super Admin', icon: Zap }]
        : [])
    ];
    return base;
  }, [isSuperAdmin, isSessionSuperAdmin, isAdminOrSuperAdmin, scope]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = [];

    // 1. Modules & Quick Navigation
    allowedModules.forEach((m) => {
      if (!q || m.label.toLowerCase().includes(q) || m.group.toLowerCase().includes(q)) {
        out.push({
          key: `mod-${m.id}`,
          title: m.label,
          subtitle: m.group,
          badge: m.group === 'Super Admin' ? 'SUPER ADMIN' : 'MODULE',
          icon: m.icon,
          targetNav: m.id
        });
      }
    });

    if (q.length >= 2 && !scope.isSubGodownStaff && !scope.isQc && !scope.isMrp && !scope.isSafetyAudit && !scope.lockedChemSubTab) {
      // 1B. Sub-Godowns (Admin & Super Admin)
      if ((isSuperAdmin || isAdminOrSuperAdmin) && Array.isArray(data.subGodowns)) {
        data.subGodowns
          .filter((g) => `${g.name || ''} ${g.code || ''} ${g.location || ''}`.toLowerCase().includes(q))
          .slice(0, 6)
          .forEach((g) => {
            out.push({
              key: `sg-${g.id}`,
              title: g.name,
              subtitle: `${g.code} • ${g.location || 'Sub-Godown'} • Decoupled FG Ledger`,
              badge: isSuperAdmin ? 'SUPER ADMIN' : 'ADMIN',
              icon: Warehouse,
              targetNav: 'Sub-Godowns',
              targetGodownId: g.id
            });
          });
      }

      // 2. Master Product Profiles (Super Admin ONLY)
      if (isSuperAdmin && !scope.isFg && !scope.isChem && !scope.isPack && !scope.isPurchaseManager && !scope.isProductionTeam) {
        (data.productMasterProfiles || [])
          .filter(
            (p) =>
              String(p.product_name || '').toLowerCase().includes(q) ||
              String(p.sku_code || '').toLowerCase().includes(q) ||
              String(p.brand_code || '').toLowerCase().includes(q)
          )
          .slice(0, 6)
          .forEach((p) => {
            out.push({
              key: `pm-${p.id}`,
              title: p.product_name,
              subtitle: `${p.brand_code} • ${p.sku_code} • Std Batch: ${p.standard_batch_size} ${p.pack_unit}`,
              badge: 'PRODUCT MASTER',
              icon: Layers,
              targetNav: 'Brand & Product Master'
            });
          });
      }

      // 3. Main Godown FG Catalog (Excluded for Chem, Pack, Purchase Manager, and Production Team)
      if (!scope.isChem && !scope.isPack && !scope.isPurchaseManager && !scope.isProductionTeam) {
        (data.fgCatalog || [])
          .filter(
            (fg) =>
              String(fg.name || '').toLowerCase().includes(q) ||
              String(fg.brand || '').toLowerCase().includes(q)
          )
          .slice(0, 6)
          .forEach((fg) => {
            out.push({
              key: `fg-${fg.id}`,
              title: fg.name,
              subtitle: `Brand: ${fg.brand} • Carton: ${fg.carton_packing || 12} pcs • ₹${fg.unit_price || 0}`,
              badge: 'MAIN GODOWN FG',
              icon: Factory,
              targetNav: 'Main Godown FG'
            });
          });
      }

      // 4. Chemical Catalog (Visible to Admin, Chem, Purchase Manager)
      if (!scope.isFg && !scope.isPack && !scope.isProductionTeam) {
        (data.chemicalCatalog || [])
          .filter(
            (ch) =>
              String(ch.name || '').toLowerCase().includes(q) ||
              String(ch.category || '').toLowerCase().includes(q)
          )
          .slice(0, 6)
          .forEach((ch) => {
            out.push({
              key: `ch-${ch.id}`,
              title: ch.name,
              subtitle: `Category: ${ch.category} • Unit: ${ch.uom}`,
              badge: 'CHEMICAL',
              icon: Droplets,
              targetNav: scope.isPurchaseManager ? 'pm-chem-monitor' : 'chem-register'
            });
          });
      }

      // 5. Packing Materials (Visible to Admin, Pack, Purchase Manager)
      if (!scope.isFg && !scope.isChem && !scope.isProductionTeam) {
        const packList = (data.packingCatalog && data.packingCatalog.length > 0)
          ? data.packingCatalog.map((p) => ({ n: p.name, c: p.category, u: p.uom }))
          : PK_ITEMS_FULL;
        packList.filter(
          (pk) =>
            String(pk.n || '').toLowerCase().includes(q) ||
            String(pk.c || '').toLowerCase().includes(q)
        )
          .slice(0, 6)
          .forEach((pk, idx) => {
            out.push({
              key: `pk-${idx}-${pk.n}`,
              title: pk.n,
              subtitle: `Category: ${pk.c} • UOM: ${pk.u}`,
              badge: 'PACKING',
              icon: Package,
              targetNav: scope.isPurchaseManager ? 'pm-pack-monitor' : 'pack-register'
            });
          });
      }
    }

    return out.slice(0, 24);
  }, [query, allowedModules, data, scope, isSuperAdmin, isAdminOrSuperAdmin]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-start justify-center pt-16 px-4"
      onClick={() => onClose()}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center gap-3 bg-slate-50/70">
          <Search className="w-4 h-4 text-[#1D4ED8] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ERP modules, Master Products, Brands, Chemicals, Packing SKUs..."
            className="flex-1 bg-transparent text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px] font-mono font-bold">
            ESC
          </kbd>
          <button
            type="button"
            onClick={() => onClose()}
            className="p-1 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-100">
          {results.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              No matching ERP modules, SKUs, or materials found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((r) => {
              const Icon = r.icon;
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => {
                    onNavigate(r.targetNav, r);
                    onClose();
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 text-left transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{r.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">{r.subtitle}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                        r.badge === 'SUPER ADMIN'
                          ? 'bg-slate-900 text-amber-300'
                          : r.badge === 'PRODUCT MASTER'
                            ? 'bg-blue-100 text-[#1D4ED8]'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {r.badge}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[10px] font-semibold text-slate-500">
          <span>NYGRA Smart ERP Command Center • RBAC Scoped Search</span>
          <span>Shortcut: Ctrl + K</span>
        </div>
      </div>
    </div>
  );
}
