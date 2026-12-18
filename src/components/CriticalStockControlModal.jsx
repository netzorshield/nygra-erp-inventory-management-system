import React, { useState, useEffect } from 'react';
import {
  Sliders,
  X,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Lock,
  ArrowRight,
  History
} from 'lucide-react';
import { isSuperAdminUser } from './SystemLogsView.jsx';

export const CATEGORY_META = {
  fg: {
    code: 'fg',
    label: 'Finished Goods (Main FG)',
    shortLabel: 'Finished Goods',
    godown: 'Finished Items Main Godown'
  },
  ch: {
    code: 'ch',
    label: 'Chemicals Raw Materials',
    shortLabel: 'Chemicals RM',
    godown: 'Chemicals Raw Material Godown'
  },
  pk: {
    code: 'pk',
    label: 'Packing Raw Materials',
    shortLabel: 'Packing RM',
    godown: 'Packing Raw Material Godown'
  }
};

/**
 * Resolves a user's RBAC permissions for Critical Stock Threshold Management.
 * - Super Admin: Global control across all categories ('fg', 'ch', 'pk').
 * - Managers & In-Charges: Filter, view, and adjust limits SOLELY within assigned category.
 * - Admin / Others: View & filter; editing only if explicitly granted by Super Admin.
 */
export function getUserThresholdPermissions(user) {
  if (!user) {
    return {
      isSuperAdmin: false,
      isGlobal: false,
      canEditAny: false,
      allowedCategories: [],
      scopeLabel: 'Read-Only Access',
      canEditCategory: () => false
    };
  }

  if (isSuperAdminUser(user)) {
    return {
      isSuperAdmin: true,
      isGlobal: true,
      canEditAny: true,
      allowedCategories: ['fg', 'ch', 'pk'],
      scopeLabel: 'Global Control (All Categories)',
      canEditCategory: () => true
    };
  }

  // Respect explicit DB-configured RBAC fields when present
  const explicitScope = String(user.threshold_scope || '').trim();
  const hasExplicitFlag = user.can_edit_thresholds !== undefined && user.can_edit_thresholds !== null;

  if (explicitScope && hasExplicitFlag) {
    if (Number(user.can_edit_thresholds) === 0 || explicitScope === 'NONE' || explicitScope === 'ALL_READ') {
      return {
        isSuperAdmin: false,
        isGlobal: false,
        canEditAny: false,
        allowedCategories: [],
        scopeLabel: 'View & Filter Only (Read-Only)',
        canEditCategory: () => false
      };
    }
    if (explicitScope === 'GLOBAL') {
      return {
        isSuperAdmin: false,
        isGlobal: true,
        canEditAny: true,
        allowedCategories: ['fg', 'ch', 'pk'],
        scopeLabel: 'Delegated Global Editor',
        canEditCategory: () => true
      };
    }
    const cats = explicitScope
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => ['fg', 'ch', 'pk'].includes(s));

    const labelList = cats.map((c) => CATEGORY_META[c]?.shortLabel || c.toUpperCase()).join(' + ');
    return {
      isSuperAdmin: false,
      isGlobal: false,
      canEditAny: cats.length > 0,
      allowedCategories: cats,
      scopeLabel: cats.length > 0 ? `Assigned Category: ${labelList}` : 'View & Filter Only',
      canEditCategory: (cat) => cats.includes(String(cat || '').toLowerCase())
    };
  }

  // Fallback inference from role & unit if DB columns not yet populated
  const role = String(user.role_title || '').toLowerCase();
  const unit = String(user.unit_name || '').toLowerCase();
  const isMgrOrInCharge = role.includes('manager') || role.includes('in-charge') || role.includes('incharge');

  if (isMgrOrInCharge) {
    if (role.includes('chemical') || unit.includes('chemical')) {
      return {
        isSuperAdmin: false,
        isGlobal: false,
        canEditAny: true,
        allowedCategories: ['ch'],
        scopeLabel: 'Assigned Category: Chemicals RM',
        canEditCategory: (cat) => cat === 'ch'
      };
    }
    if (role.includes('packing') || unit.includes('packing')) {
      return {
        isSuperAdmin: false,
        isGlobal: false,
        canEditAny: true,
        allowedCategories: ['pk'],
        scopeLabel: 'Assigned Category: Packing RM',
        canEditCategory: (cat) => cat === 'pk'
      };
    }
    if (role.includes('main godown') || role.includes('fg') || unit.includes('finished')) {
      return {
        isSuperAdmin: false,
        isGlobal: false,
        canEditAny: true,
        allowedCategories: ['fg'],
        scopeLabel: 'Assigned Category: Finished Goods',
        canEditCategory: (cat) => cat === 'fg'
      };
    }
  }

  return {
    isSuperAdmin: false,
    isGlobal: false,
    canEditAny: false,
    allowedCategories: [],
    scopeLabel: 'View & Filter Only (Read-Only)',
    canEditCategory: () => false
  };
}

export function buildThresholdMap(stockThresholds = []) {
  const map = new Map();
  (stockThresholds || []).forEach((t) => {
    const key = `${String(t.category || '').toLowerCase()}::${String(t.item_name || '').trim().toLowerCase()}`;
    map.set(key, t);
  });
  return map;
}

export function getItemThreshold(thresholdMap, category, itemName, defaultCritical, defaultReorder) {
  const key = `${String(category || '').toLowerCase()}::${String(itemName || '').trim().toLowerCase()}`;
  const custom = thresholdMap?.get(key);
  if (custom) {
    const crit = Math.max(0, Number(custom.critical_limit ?? defaultCritical));
    const reord = Math.max(crit, Number(custom.reorder_limit ?? defaultReorder));
    return {
      criticalLimit: crit,
      reorderLimit: reord,
      isCustom: true,
      updatedBy: custom.updated_by_name,
      updatedAt: custom.updated_at
    };
  }
  const crit = Math.max(0, Number(defaultCritical || 0));
  const reord = Math.max(crit, Number(defaultReorder || 0));
  return {
    criticalLimit: crit,
    reorderLimit: reord,
    isCustom: false,
    updatedBy: null,
    updatedAt: null
  };
}

/**
 * Unified Inventory Status Classifier:
 * - stock <= criticalLimit => 'Critical'
 * - criticalLimit < stock <= reorderLimit => 'Low Stock'
 * - stock > reorderLimit => 'Healthy'
 */
export function classifyStockStatus(stock, criticalLimit, reorderLimit) {
  const s = Number(stock || 0);
  const c = Math.max(0, Number(criticalLimit || 0));
  const r = Math.max(c, Number(reorderLimit || 0));
  if (s <= 0 || s <= c) return 'Critical';
  if (s <= r) return 'Low Stock';
  return 'Healthy';
}

export function getStatusBadgeClasses(status) {
  if (status === 'Critical') {
    return 'bg-rose-50 text-rose-700 border border-rose-200';
  }
  if (status === 'Low Stock') {
    return 'bg-amber-50 text-amber-800 border border-amber-200';
  }
  return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
}

export function ThresholdEditModal({
  isOpen,
  onClose,
  item, // { category: 'fg'|'ch'|'pk', itemName, uom, currentStock, criticalLimit, reorderLimit, currentStatus, isCustom }
  currentUser,
  onSaveThreshold
}) {
  const [criticalLimit, setCriticalLimit] = useState('');
  const [reorderLimit, setReorderLimit] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const perms = getUserThresholdPermissions(currentUser);
  const canEdit = item ? perms.canEditCategory(item.category) : false;

  useEffect(() => {
    if (isOpen && item) {
      setCriticalLimit(String(item.criticalLimit ?? 0));
      setReorderLimit(String(item.reorderLimit ?? 0));
      setReason('');
      setError('');
    }
  }, [isOpen, item]);

  if (!isOpen || !item) return null;

  const numCrit = Math.max(0, parseFloat(criticalLimit) || 0);
  const numReord = Math.max(0, parseFloat(reorderLimit) || 0);
  const invalidRange = numReord < numCrit;
  const projectedStatus = classifyStockStatus(item.currentStock, numCrit, Math.max(numCrit, numReord));
  const currentStatus = classifyStockStatus(item.currentStock, item.criticalLimit, item.reorderLimit);
  const catInfo = CATEGORY_META[item.category] || { label: item.category, godown: 'Central Godown' };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!canEdit) {
      setError('Access Denied: You are only authorized to adjust thresholds within your assigned category.');
      return;
    }
    if (Number.isNaN(parseFloat(criticalLimit)) || parseFloat(criticalLimit) < 0) {
      setError('Critical limit must be 0 or greater.');
      return;
    }
    if (Number.isNaN(parseFloat(reorderLimit)) || parseFloat(reorderLimit) < numCrit) {
      setError('Healthy / Reorder threshold must be greater than or equal to the Critical limit.');
      return;
    }

    setSaving(true);
    try {
      const res = await onSaveThreshold({
        category: item.category,
        item_name: item.itemName,
        critical_limit: numCrit,
        reorder_limit: numReord,
        old_critical_limit: Number(item.criticalLimit ?? 0),
        old_reorder_limit: Number(item.reorderLimit ?? 0),
        current_stock: Number(item.currentStock ?? 0),
        uom: item.uom || 'Units',
        reason: reason.trim() || 'Manual threshold adjustment by authorized custodian'
      });
      if (res && res.error) {
        setError(res.error);
        return;
      }
      onClose();
    } catch (err) {
      setError(err?.message || 'Failed to save critical stock limit.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200/90 shadow-2xl w-full max-w-lg overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-semibold uppercase tracking-wider">
                  {catInfo.label}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[#0F3460] text-[10px] font-semibold">
                  <ShieldCheck className="w-3 h-3" /> {perms.scopeLabel}
                </span>
              </div>
              <h3 className="text-base font-bold text-slate-900 mt-1 leading-snug">
                Adjust Critical &amp; Healthy Stock Limits
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Target SKU Summary Box */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Target Inventory SKU
                </div>
                <div className="text-sm font-bold text-slate-900 truncate mt-0.5">{item.itemName}</div>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${getStatusBadgeClasses(currentStatus)}`}>
                {currentStatus}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 text-xs">
              <div>
                <div className="text-[10px] text-slate-500 font-medium">Current Stock</div>
                <div className="font-mono font-bold text-slate-900">
                  {Number(item.currentStock || 0).toLocaleString('en-IN')} {item.uom || 'Units'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-medium">Current Critical ≤</div>
                <div className="font-mono font-bold text-rose-600">
                  {Number(item.criticalLimit || 0).toLocaleString('en-IN')} {item.uom || 'Units'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-medium">Current Healthy &gt;</div>
                <div className="font-mono font-bold text-emerald-700">
                  {Number(item.reorderLimit || 0).toLocaleString('en-IN')} {item.uom || 'Units'}
                </div>
              </div>
            </div>
          </div>

          {!canEdit ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Read-Only Threshold Scope</div>
                <p className="mt-0.5 text-amber-800 leading-relaxed">
                  Your account ({currentUser?.role_title}) can view and filter stock statuses here, but manual critical limit adjustments are restricted to Super Admins or Managers/In-Charges assigned to <strong>{catInfo.label}</strong>.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Threshold Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Critical Stock Limit ({item.uom || 'Units'}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={criticalLimit}
                    onChange={(e) => {
                      setCriticalLimit(e.target.value);
                      if (error) setError('');
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono font-bold text-rose-700 focus:border-[#0F3460] focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Stock ≤ this limit is flagged <strong className="text-rose-600">Critical</strong>.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Healthy / Reorder Limit ({item.uom || 'Units'}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={reorderLimit}
                    onChange={(e) => {
                      setReorderLimit(e.target.value);
                      if (error) setError('');
                    }}
                    className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-mono font-bold focus:outline-none ${
                      invalidRange
                        ? 'border-rose-400 text-rose-700 focus:border-rose-500'
                        : 'border-slate-300 text-emerald-800 focus:border-[#0F3460]'
                    }`}
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Stock &gt; this limit is classified <strong className="text-emerald-700">Healthy</strong>.
                  </p>
                </div>
              </div>

              {/* Live Projected Status Preview */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-slate-600">Projected Status Impact</span>
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${getStatusBadgeClasses(currentStatus)}`}>
                    {currentStatus}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${getStatusBadgeClasses(projectedStatus)}`}>
                    {projectedStatus}
                  </span>
                </div>
              </div>

              {/* Audit Reason / Justification */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Modification Reason (Audit Traceability)
                  </label>
                </div>
                <input
                  type="text"
                  placeholder="e.g. Increased safety stock ahead of festival production schedule"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 focus:border-[#0F3460] focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {[
                    'Seasonal Demand Surge',
                    'Supplier Lead-Time Extended',
                    'Batch Schedule Update',
                    'Cycle Audit Recalibration'
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setReason(preset)}
                      className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-[10px] font-semibold text-slate-600 cursor-pointer"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Audit Traceability Notice */}
              <div className="px-3.5 py-2.5 rounded-xl bg-blue-50/60 border border-blue-200/70 text-[11px] text-slate-700 flex items-center gap-2">
                <History className="w-4 h-4 text-[#0F3460] shrink-0" />
                <span>
                  This modification will be logged automatically in the <strong>Critical Stock Threshold Audit Log</strong> for Super Admin traceability.
                </span>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          {canEdit && (
            <button
              type="submit"
              disabled={saving || invalidRange}
              className="px-5 py-2 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving Limit...' : 'Save Critical Limit'}</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
