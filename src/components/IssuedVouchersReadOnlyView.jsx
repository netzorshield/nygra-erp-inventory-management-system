import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FlaskConical,
  Package,
  Calendar,
  Search,
  RefreshCw,
  Eye,
  Lock,
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  Clock,
  Printer,
  X,
  FileText,
  Layers,
  Boxes,
  History,
  BellRing,
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Radio,
  UserCheck
} from 'lucide-react';
import { apiUrl, subscribeErpEvents } from '../utils/apiClient.js';
import { canAccessReadOnlyIssuedVouchers } from '../utils/productionPlannerRbac.js';
import { OfficialPhysicalVerificationBlock } from './OfficialPhysicalVerificationBlock.jsx';
import { VoucherMaterialConsumptionBreakdown } from './ExtraIssuedMaterialsSection.jsx';

const todayStr = () => new Date().toISOString().slice(0, 10);

const shiftDateStr = (isoDate, deltaDays) => {
  const base = isoDate ? new Date(`${isoDate}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return todayStr();
  base.setDate(base.getDate() + deltaDays);
  return base.toISOString().slice(0, 10);
};

const fmtNum = (n, decimals = 2) => {
  const num = Number(n || 0);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(num) ? 0 : Math.min(2, decimals),
    maximumFractionDigits: decimals
  });
};

/**
 * Reusable Immutable Audit History & Field-Level Diff Inspector
 * Renders exact timestamp (YYYY-MM-DD HH:MM:SS), editor identity (Production Planner name & ID),
 * and structured Previous Value -> Updated Value diffs.
 */
export function ImmutableEditHistoryPanel({ editHistory = [], compact = false }) {
  const entries = Array.isArray(editHistory) ? editHistory : [];
  if (entries.length === 0) return null;

  return (
    <div
      className={`rounded-xl border border-amber-200/90 bg-gradient-to-br from-amber-50/80 via-white to-orange-50/40 ${
        compact ? 'p-3' : 'p-4'
      } space-y-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-200/70">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-amber-500 text-white shadow-2xs">
            <History className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-xs font-black text-slate-900 flex items-center gap-2">
              <span>Immutable Post-Issue Edit Audit Log</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                {entries.length} {entries.length === 1 ? 'Revision' : 'Revisions'}
              </span>
            </div>
            <div className="text-[10px] text-slate-500">
              Append-only audit trail — locked against tampering or deletion
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900 text-amber-300">
          <Lock className="w-2.5 h-2.5" /> Immutable Record
        </span>
      </div>

      <div className="space-y-2.5">
        {entries.map((entry, idx) => (
          <div
            key={entry.id || idx}
            className="rounded-xl border border-amber-200/70 bg-white overflow-hidden shadow-2xs"
          >
            <div className="px-3 py-2 bg-amber-50/70 border-b border-amber-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-amber-600 text-white font-mono text-[10px] font-black">
                  REV #{entries.length - idx}
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-800">
                  <Clock className="w-3 h-3 text-amber-600" />
                  {entry.edited_at}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-slate-700">
                <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                <strong className="font-bold text-slate-900">{entry.editor_name}</strong>
                {entry.editor_id && (
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                    {entry.editor_id}
                  </span>
                )}
                <span className="text-[10px] text-slate-500">({entry.editor_role || 'Production Planner'})</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="bg-slate-50/80 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="py-1.5 px-3 w-[28%]">Modified Field</th>
                    <th className="py-1.5 px-3 w-[34%]">Previous Value</th>
                    <th className="py-1.5 px-2 w-[4%] text-center"></th>
                    <th className="py-1.5 px-3 w-[34%]">Updated Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(entry.changes || []).map((chg, cIdx) => (
                    <tr key={cIdx} className="hover:bg-slate-50/60">
                      <td className="py-2 px-3 font-bold text-slate-800">{chg.label}</td>
                      <td className="py-2 px-3">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200/80 line-through font-mono text-[11px] break-all">
                          {chg.previousValue}
                        </span>
                      </td>
                      <td className="py-2 px-1 text-center text-slate-400">
                        <ArrowRight className="w-3.5 h-3.5 inline" />
                      </td>
                      <td className="py-2 px-3">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80 font-mono font-bold text-[11px] break-all">
                          {chg.updatedValue}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function useReadOnlyIssuedVouchers(voucherType, currentUser, initialVouchers = [], initialJournals = []) {
  const isAllowed = canAccessReadOnlyIssuedVouchers(currentUser);
  const [productionVouchers, setProductionVouchers] = useState(() =>
    Array.isArray(initialVouchers) ? initialVouchers : []
  );
  const [packingJournals, setPackingJournals] = useState(() =>
    Array.isArray(initialJournals) ? initialJournals : []
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [sseStatus, setSseStatus] = useState('connecting');
  const [liveEditAlerts, setLiveEditAlerts] = useState([]);

  useEffect(() => {
    if (Array.isArray(initialVouchers) && initialVouchers.length > 0 && productionVouchers.length === 0) {
      setProductionVouchers(initialVouchers);
    }
  }, [initialVouchers, productionVouchers.length]);

  useEffect(() => {
    if (Array.isArray(initialJournals) && initialJournals.length > 0 && packingJournals.length === 0) {
      setPackingJournals(initialJournals);
    }
  }, [initialJournals, packingJournals.length]);

  const fetchReadOnlyData = useCallback(
    async (silent = false) => {
      if (!isAllowed || !currentUser?.id) return;
      if (!silent) setLoading(true);
      setError('');
      try {
        const res = await fetch(apiUrl('/api/issued-vouchers/readonly'), {
          method: 'GET',
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache',
            'x-actor-user-id': String(currentUser.id || ''),
            'x-actor-name': String(currentUser.full_name || ''),
            'x-actor-role': String(currentUser.role_title || '')
          }
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Unable to load issued vouchers.');
        }
        setProductionVouchers(Array.isArray(json.productionVouchers) ? json.productionVouchers : []);
        setPackingJournals(Array.isArray(json.packingJournals) ? json.packingJournals : []);
        setLastSyncedAt(
          new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
          })
        );
      } catch (err) {
        if (!silent) setError(err?.message || 'Failed to sync issued vouchers.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isAllowed, currentUser?.id, currentUser?.full_name, currentUser?.role_title]
  );

  // Real-time SSE subscription: auto-refreshes immediately on any backend voucher mutation + surfaces live edit alerts
  useEffect(() => {
    if (!isAllowed) return undefined;
    fetchReadOnlyData(false);

    const unsubscribe = subscribeErpEvents(
      (payload) => {
        const domain = String(payload?.domain || '');
        const path = String(payload?.path || '');
        if (domain === 'issued_voucher_edited') {
          fetchReadOnlyData(true);
          if (payload.voucher_type === voucherType) {
            setLiveEditAlerts((prev) => {
              const alertObj = {
                alertKey: `${payload.voucher_id}-${payload.edited_at}-${payload.ts || Date.now()}`,
                voucher_id: payload.voucher_id,
                voucher_no: payload.voucher_no,
                batch_no: payload.batch_no,
                finished_product: payload.finished_product,
                edited_at: payload.edited_at,
                editor_id: payload.editor_id,
                editor_name: payload.editor_name || 'Production Planner',
                change_count: Number(payload.change_count || 0),
                summary: payload.summary || ''
              };
              const deduped = prev.filter((a) => a.voucher_id !== alertObj.voucher_id);
              return [alertObj, ...deduped].slice(0, 5);
            });
          }
        } else if (
          domain === 'production-planner' ||
          domain === 'extra_material_issue' ||
          path.includes('/api/production-planner/') ||
          path.includes('/api/extra-issues')
        ) {
          fetchReadOnlyData(true);
        }
      },
      (status) => setSseStatus(status)
    );

    const fallbackPoll = setInterval(() => fetchReadOnlyData(true), 45000);
    return () => {
      unsubscribe();
      clearInterval(fallbackPoll);
    };
  }, [isAllowed, voucherType, fetchReadOnlyData]);

  const dismissAlert = useCallback((alertKey) => {
    setLiveEditAlerts((prev) => prev.filter((a) => a.alertKey !== alertKey));
  }, []);

  return {
    isAllowed,
    productionVouchers,
    packingJournals,
    loading,
    error,
    lastSyncedAt,
    sseStatus,
    liveEditAlerts,
    dismissAlert,
    refresh: () => fetchReadOnlyData(false)
  };
}

function AccessRestrictedBanner({ pageTitle }) {
  return (
    <div className="max-w-2xl mx-auto my-12 rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-center shadow-xs">
      <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-3">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <h2 className="text-lg font-black text-slate-900">{pageTitle} — Access Restricted</h2>
      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
        This dedicated read-only monitoring page is excluded for Admin, Super Admin, and Production Planner
        accounts.
      </p>
    </div>
  );
}

/**
 * Reusable Read-Only Printable Production Voucher Modal
 * Shared with exact UI & data parity between:
 *  - Issued Production Voucher page
 *  - Nested "View" modal inside Post Chemical Godown Movement (-Out)
 */
export function ProductionVoucherReadOnlyModal({ voucher, onClose, zIndexClass = 'z-50' }) {
  useEffect(() => {
    if (!voucher) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [voucher, onClose]);

  if (!voucher) return null;

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px] p-4`}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90dvh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              MALABAR MYLEGACY LLP · NYGRA ERP · READ-ONLY COPY
            </div>
            <h3 className="text-base font-black text-slate-900 flex flex-wrap items-center gap-2">
              <span>Production Voucher — {voucher.voucher_no}</span>
              {Number(voucher.edit_count || 0) > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase">
                  Edited ({voucher.edit_count})
                </span>
              )}
            </h3>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              title="Close Production Voucher View"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-3.5 border border-slate-200/80">
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Voucher Date</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">{voucher.voucher_date}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Batch Number</div>
              <div className="font-mono font-bold text-indigo-800 mt-0.5">{voucher.batch_no}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Planned Output</div>
              <div className="font-mono font-black text-emerald-700 mt-0.5">
                {fmtNum(voucher.planned_qty, 0)} {voucher.uom || 'Units'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Status</div>
              <div className="font-bold text-slate-900 mt-0.5">{voucher.status}</div>
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Formula &amp; Finished Product
            </div>
            <div className="text-sm font-black text-slate-900 mt-0.5">{voucher.finished_product}</div>
            {voucher.formula_name && (
              <div className="text-[11px] text-slate-500 mt-0.5">Formula: {voucher.formula_name}</div>
            )}
          </div>

          <VoucherMaterialConsumptionBreakdown
            voucherType="production"
            standardLines={voucher.raw_materials || []}
            extraIssues={voucher.extra_issues || []}
            varianceBreakdown={voucher.material_variance_breakdown || null}
          />

          {voucher.notes && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-700">
              <strong>Remarks:</strong> {voucher.notes}
            </div>
          )}

          <OfficialPhysicalVerificationBlock
            voucherType="production"
            referenceNo={voucher.voucher_no}
            batchNo={voucher.batch_no}
            finishedProduct={voucher.finished_product}
            value={voucher}
            readOnly={true}
          />

          {Number(voucher.edit_count || 0) > 0 && (
            <ImmutableEditHistoryPanel editHistory={voucher.edit_history} />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
            <span>
              Prepared By:{' '}
              <strong className="text-slate-800">{voucher.created_by_name || 'Production Team'}</strong>{' '}
              ({voucher.created_by_role || 'Production Planner'})
            </span>
            <span className="inline-flex items-center gap-1 text-slate-600 font-bold">
              <Lock className="w-3.5 h-3.5 text-slate-400" /> Read-Only Monitoring Slip
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Non-Blocking Inline Read-Only Production Voucher Panel
 * Renders directly inside a split-screen pane (e.g., right column of Full-Viewport
 * Post Chemical Godown Movement (-Out)) without any overlay, backdrop blur, or focus trap.
 */
export function ProductionVoucherInlinePanel({ voucher, onBack }) {
  if (!voucher) return null;

  return (
    <div className="rounded-2xl bg-white border border-indigo-200/90 shadow-xs overflow-hidden">
      {/* Sticky Inline Header with Back to Voucher List & Print */}
      <div className="px-4 py-3 border-b border-slate-200 bg-gradient-to-r from-indigo-50/80 via-white to-slate-50 flex flex-wrap items-center justify-between gap-2 sticky top-0 z-10">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Voucher List</span>
            </button>
          )}
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900 text-amber-300 text-[10px] font-black uppercase shrink-0">
            <Lock className="w-2.5 h-2.5" /> Read-Only
          </span>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="px-2.5 py-1.5 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer print:hidden shrink-0"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print</span>
        </button>
      </div>

      {/* Inline Voucher Details Body */}
      <div className="p-4 sm:p-5 space-y-4 text-xs">
        <div>
          <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
            MALABAR MYLEGACY LLP · NYGRA ERP · PRODUCTION VOUCHER
          </div>
          <h3 className="text-base font-black text-slate-900 flex flex-wrap items-center gap-2 mt-0.5">
            <span>Production Voucher — {voucher.voucher_no}</span>
            {Number(voucher.edit_count || 0) > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase">
                Edited ({voucher.edit_count})
              </span>
            )}
          </h3>
        </div>

        {/* Metadata Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 rounded-xl p-3 border border-slate-200/80">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Voucher Date</div>
            <div className="font-mono font-bold text-slate-900 mt-0.5">{voucher.voucher_date}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Batch Number</div>
            <div className="font-mono font-bold text-indigo-800 mt-0.5">{voucher.batch_no}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Planned Output</div>
            <div className="font-mono font-black text-emerald-700 mt-0.5">
              {fmtNum(voucher.planned_qty, 0)} {voucher.uom || 'Units'}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Status</div>
            <div className="font-bold text-slate-900 mt-0.5">{voucher.status}</div>
          </div>
        </div>

        {/* Target Finished Product & Formula */}
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Target Finished Product &amp; Formula
          </div>
          <div className="text-sm font-black text-slate-900 mt-0.5">{voucher.finished_product}</div>
          {voucher.formula_name && (
            <div className="text-[11px] text-slate-500 mt-0.5">Formula: {voucher.formula_name}</div>
          )}
        </div>

        {/* Raw Material Consumption Table (Standard Formula vs. Extra Issued vs. Total Consumed) */}
        <VoucherMaterialConsumptionBreakdown
          voucherType="production"
          standardLines={voucher.raw_materials || []}
          extraIssues={voucher.extra_issues || []}
          varianceBreakdown={voucher.material_variance_breakdown || null}
        />

        {voucher.notes && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-700">
            <strong>Remarks:</strong> {voucher.notes}
          </div>
        )}

        {/* Official Verification and Confirmation of Production Planner (Read-Only) */}
        <OfficialPhysicalVerificationBlock
          voucherType="production"
          referenceNo={voucher.voucher_no}
          batchNo={voucher.batch_no}
          finishedProduct={voucher.finished_product}
          value={voucher}
          readOnly={true}
        />

        {Number(voucher.edit_count || 0) > 0 && (
          <ImmutableEditHistoryPanel editHistory={voucher.edit_history} compact />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
          <span>
            Prepared By:{' '}
            <strong className="text-slate-800">{voucher.created_by_name || 'Production Team'}</strong>{' '}
            ({voucher.created_by_role || 'Production Planner'})
          </span>
          <span className="inline-flex items-center gap-1 text-slate-600 font-bold">
            <Lock className="w-3.5 h-3.5 text-slate-400" /> Side-by-Side Read-Only Preview
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Dedicated Read-Only Page: Issued Production Voucher
 * Accessible to all operational user accounts EXCEPT Admin, Super Admin, and Production Planner.
 * Strictly view-only — real-time SSE sync + live edit alerts + immutable edit audit history inspector.
 */
export function IssuedProductionVoucherReadOnlyPage({ data, currentUser }) {
  const {
    isAllowed,
    productionVouchers,
    loading,
    error,
    lastSyncedAt,
    sseStatus,
    liveEditAlerts,
    dismissAlert,
    refresh
  } = useReadOnlyIssuedVouchers(
    'production',
    currentUser,
    data?.productionVouchers || [],
    data?.packingJournals || []
  );

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [showAllDates, setShowAllDates] = useState(true);
  const [onlyEditedFilter, setOnlyEditedFilter] = useState(false);
  const [statusFilter, setStatusFilter] = useState('active'); // 'active' | 'completed' | 'all'
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedAuditIds, setExpandedAuditIds] = useState(() => new Set());
  const [previewSlip, setPreviewSlip] = useState(null);

  const toggleExpandAudit = (id) => {
    setExpandedAuditIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const inspectEditedVoucher = (voucherId) => {
    setStatusFilter('all');
    setShowAllDates(true);
    setOnlyEditedFilter(true);
    setExpandedAuditIds((prev) => new Set(prev).add(voucherId));
  };

  const editedCountAll = useMemo(
    () => (productionVouchers || []).filter((v) => Number(v.edit_count || 0) > 0).length,
    [productionVouchers]
  );

  const filteredVouchers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (productionVouchers || []).filter((v) => {
      if (statusFilter === 'active' && v.is_completed) return false;
      if (statusFilter === 'completed' && !v.is_completed) return false;
      if (onlyEditedFilter && !(Number(v.edit_count || 0) > 0)) return false;
      if (!showAllDates && selectedDate && String(v.voucher_date || '') !== selectedDate) return false;
      if (!q) return true;
      const inRaw = (v.raw_materials || []).some((rm) =>
        String(rm.material || '').toLowerCase().includes(q)
      );
      return (
        inRaw ||
        String(v.voucher_no || '').toLowerCase().includes(q) ||
        String(v.batch_no || '').toLowerCase().includes(q) ||
        String(v.finished_product || '').toLowerCase().includes(q) ||
        String(v.formula_name || '').toLowerCase().includes(q) ||
        String(v.verifier_name || '').toLowerCase().includes(q) ||
        String(v.created_by_name || '').toLowerCase().includes(q) ||
        String(v.last_edited_by || '').toLowerCase().includes(q) ||
        String(v.notes || '').toLowerCase().includes(q)
      );
    });
  }, [productionVouchers, statusFilter, onlyEditedFilter, showAllDates, selectedDate, searchQuery]);

  const kpis = useMemo(() => {
    const activeAll = (productionVouchers || []).filter((v) => !v.is_completed);
    const completedAll = (productionVouchers || []).filter((v) => Boolean(v.is_completed));
    const verifiedInView = filteredVouchers.filter((v) => Boolean(v.is_verified)).length;
    const totalUnitsInView = filteredVouchers.reduce((s, v) => s + Number(v.planned_qty || 0), 0);
    return {
      activeCount: activeAll.length,
      completedCount: completedAll.length,
      totalUnitsInView,
      verifiedInView
    };
  }, [productionVouchers, filteredVouchers]);

  if (!isAllowed) {
    return <AccessRestrictedBanner pageTitle="Issued Production Voucher" />;
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header Banner */}
      <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-indigo-50/90 via-white to-slate-50 p-4 md:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-600 text-white shadow-sm shrink-0">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base md:text-lg font-black text-slate-900 tracking-tight">
                  Issued Production Voucher
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-900 text-white">
                  <Lock className="w-3 h-3 text-amber-300" />
                  Read-Only View
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                    sseStatus === 'connected'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  <Radio className={`w-3 h-3 ${sseStatus === 'connected' ? 'animate-pulse text-emerald-600' : ''}`} />
                  {sseStatus === 'connected' ? 'Live Sync Active' : 'Syncing'}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                  {filteredVouchers.length} Showing
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Live view-only register of issued production vouchers, batch allocations, Production Planner
                verifications, and immutable post-issue edit logs. Editing is restricted exclusively to the Production Planner.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {lastSyncedAt && (
              <span className="text-[11px] font-mono text-slate-500 hidden sm:inline">
                Synced {lastSyncedAt}
              </span>
            )}
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Syncing…' : 'Refresh'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Real-Time Live Edit Alert Banners (Broadcasted via SSE when Production Planner modifies an issued voucher) */}
      {liveEditAlerts.length > 0 && (
        <div className="space-y-2">
          {liveEditAlerts.map((alert) => (
            <div
              key={alert.alertKey}
              className="rounded-xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50/70 to-white px-4 py-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <div className="p-1.5 rounded-lg bg-amber-500 text-white shrink-0 mt-0.5">
                  <BellRing className="w-4 h-4 animate-bounce" />
                </div>
                <div className="text-xs">
                  <div className="font-black text-amber-950 flex flex-wrap items-center gap-1.5">
                    <span>Live Edit Alert: {alert.voucher_no}</span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950 font-mono text-[10px]">
                      Batch {alert.batch_no}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white border border-amber-300 text-amber-800 text-[10px] font-bold">
                      {alert.change_count} {alert.change_count === 1 ? 'Field' : 'Fields'} Updated
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-700 mt-0.5">
                    Modified by <strong>{alert.editor_name}</strong> ({alert.editor_id || 'Production Planner'}) at{' '}
                    <span className="font-mono font-bold">{alert.edited_at}</span>
                    {alert.summary ? ` — ${alert.summary}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => inspectEditedVoucher(alert.voucher_id)}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Inspect Diff</span>
                </button>
                <button
                  type="button"
                  onClick={() => dismissAlert(alert.alertKey)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-amber-100 cursor-pointer"
                  title="Dismiss Alert"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter Toolbar: Date Tabs + Prominent Edited Badge Filter + Status Pills + Search */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 gap-1">
            <button
              type="button"
              onClick={() => {
                setSelectedDate(todayStr());
                setShowAllDates(false);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                !showAllDates && selectedDate === todayStr()
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDate(shiftDateStr(todayStr(), -1));
                setShowAllDates(false);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                !showAllDates && selectedDate === shiftDateStr(todayStr(), -1)
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => setShowAllDates(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                showAllDates
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Scheduled Days
            </button>
          </div>

          {/* Prominent Edited Status Badge / Filter right alongside time filters */}
          <button
            type="button"
            onClick={() => {
              setOnlyEditedFilter((prev) => {
                const next = !prev;
                if (next) setStatusFilter('all');
                return next;
              });
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition cursor-pointer ${
              onlyEditedFilter
                ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                : editedCountAll > 0
                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
            }`}
            title="Filter to vouchers edited after issuance by the Production Planner"
          >
            {editedCountAll > 0 && (
              <span className="relative flex h-2 w-2">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    onlyEditedFilter ? 'bg-white' : 'bg-amber-500'
                  }`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    onlyEditedFilter ? 'bg-white' : 'bg-amber-600'
                  }`}
                />
              </span>
            )}
            <History className="w-3.5 h-3.5" />
            <span>Edited</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black font-mono ${
                onlyEditedFilter
                  ? 'bg-white/20 text-white'
                  : editedCountAll > 0
                    ? 'bg-amber-200 text-amber-950'
                    : 'bg-slate-200 text-slate-600'
              }`}
            >
              {editedCountAll}
            </span>
          </button>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setShowAllDates(false);
              }}
              className="bg-transparent font-mono text-xs font-bold text-slate-700 focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 gap-1">
            {[
              { id: 'active', label: `Active Issued (${kpis.activeCount})` },
              { id: 'completed', label: `Finished (${kpis.completedCount})` },
              { id: 'all', label: `All (${productionVouchers.length})` }
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  statusFilter === pill.id
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full xl:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search voucher, batch, product, material…"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
          />
        </div>
      </div>

      {/* Main Read-Only Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            <h2 className="text-sm font-black text-slate-900">Issued Production Vouchers</h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
              {filteredVouchers.length} {filteredVouchers.length === 1 ? 'Voucher' : 'Vouchers'}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
            <Lock className="w-3 h-3 text-slate-400" />
            View &amp; Print Only — No Edit Privileges
          </span>
        </div>

        {filteredVouchers.length === 0 ? (
          <div className="p-10 text-center">
            <Layers className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
            <div className="text-sm font-bold text-slate-700">No production vouchers match your filter</div>
            <p className="text-xs text-slate-500 mt-1">
              Try switching to <strong>All Scheduled Days</strong> or clearing the <strong>Edited</strong> filter to view
              all vouchers.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Voucher &amp; Date</th>
                  <th className="py-3 px-4">Batch &amp; Status</th>
                  <th className="py-3 px-4">Target Finished Product</th>
                  <th className="py-3 px-4 text-right">Planned Qty</th>
                  <th className="py-3 px-4">Raw Material Allocation</th>
                  <th className="py-3 px-4">Planner Verification</th>
                  <th className="py-3 px-4 text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredVouchers.map((v) => {
                  const hasEdits = Number(v.edit_count || 0) > 0;
                  const isExpanded = expandedAuditIds.has(v.id);
                  return (
                    <React.Fragment key={v.id}>
                      <tr
                        className={`transition-colors ${
                          hasEdits ? 'bg-amber-50/25 hover:bg-amber-50/60' : 'hover:bg-indigo-50/30'
                        }`}
                      >
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <div className="font-mono font-black text-indigo-800">{v.voucher_no}</div>
                          <div className="font-mono text-[11px] text-slate-500 mt-0.5">{v.voucher_date}</div>
                          {hasEdits && (
                            <button
                              type="button"
                              onClick={() => toggleExpandAudit(v.id)}
                              className="mt-1.5 px-2 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer transition"
                              title={`Last edited ${v.last_edited_at} by ${v.last_edited_by}. Click to inspect full field diff.`}
                            >
                              <History className="w-3 h-3 text-amber-700" />
                              <span>Edited ({v.edit_count})</span>
                              {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <div className="font-mono font-bold text-slate-900">{v.batch_no}</div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {v.is_completed ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" /> {v.status || 'Production Completed'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                <Clock className="w-3 h-3" /> {v.status || 'Issued — In Production'}
                              </span>
                            )}
                          </div>
                          {hasEdits && v.last_edited_at && (
                            <div className="text-[10px] font-mono text-amber-800 mt-1">
                              Mod: {v.last_edited_at}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top max-w-[260px]">
                          <div className="font-bold text-slate-900">{v.finished_product}</div>
                          {v.formula_name && (
                            <div className="text-[11px] text-slate-500 mt-0.5 truncate" title={v.formula_name}>
                              Formula: {v.formula_name}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <span className="font-mono font-black text-slate-900">
                            {fmtNum(v.planned_qty, 0)}
                          </span>{' '}
                          <span className="text-[11px] text-slate-500 font-semibold">{v.uom || 'Units'}</span>
                        </td>
                        <td className="py-3 px-4 align-top max-w-[260px]">
                          <div className="flex flex-wrap gap-1">
                            {(v.raw_materials || []).slice(0, 3).map((rm, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold"
                              >
                                {rm.material}: {fmtNum(rm.qty)} {rm.uom}
                              </span>
                            ))}
                            {(v.raw_materials || []).length > 3 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                                +{(v.raw_materials || []).length - 3} more
                              </span>
                            )}
                            {(v.raw_materials || []).length === 0 && (v.extra_issues || []).length === 0 && (
                              <span className="text-[11px] text-slate-400 italic">No material lines</span>
                            )}
                            {(v.extra_issues || []).length > 0 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-100 text-amber-950 border border-amber-300 text-[10px] font-black">
                                +{v.extra_issues.length} Extra Issued
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          {v.is_verified ? (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <ShieldCheck className="w-3 h-3" /> Verified
                              </span>
                              <div className="text-[11px] font-semibold text-slate-700 mt-0.5">
                                {v.verifier_name || 'Production Planner'}
                              </div>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">
                              <Clock className="w-3 h-3" /> Pending Sign-Off
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {hasEdits && (
                              <button
                                type="button"
                                onClick={() => toggleExpandAudit(v.id)}
                                className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                                  isExpanded
                                    ? 'bg-amber-600 text-white border-amber-700'
                                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                                }`}
                                title="Inspect immutable edit history"
                              >
                                <History className="w-3.5 h-3.5" />
                                <span>Audit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPreviewSlip(v)}
                              className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View Slip</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                      {hasEdits && isExpanded && (
                        <tr>
                          <td colSpan={7} className="p-3.5 bg-amber-50/40 border-b border-amber-200/70">
                            <ImmutableEditHistoryPanel editHistory={v.edit_history} compact />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* READ-ONLY PRINTABLE PRODUCTION VOUCHER SLIP MODAL */}
      <ProductionVoucherReadOnlyModal
        voucher={previewSlip}
        onClose={() => setPreviewSlip(null)}
        zIndexClass="z-50"
      />
    </div>
  );
}

/**
 * Dedicated Read-Only Page: Issued Packing Voucher
 * Accessible to all operational user accounts EXCEPT Admin, Super Admin, and Production Planner.
 * Strictly view-only — real-time SSE sync + live edit alerts + immutable edit audit history inspector.
 */
export function IssuedPackingVoucherReadOnlyPage({ data, currentUser }) {
  const {
    isAllowed,
    packingJournals,
    loading,
    error,
    lastSyncedAt,
    sseStatus,
    liveEditAlerts,
    dismissAlert,
    refresh
  } = useReadOnlyIssuedVouchers(
    'packing',
    currentUser,
    data?.productionVouchers || [],
    data?.packingJournals || []
  );

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [showAllDates, setShowAllDates] = useState(true);
  const [onlyEditedFilter, setOnlyEditedFilter] = useState(false);
  const [statusFilter, setStatusFilter] = useState('active'); // 'active' | 'confirmed' | 'all'
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedAuditIds, setExpandedAuditIds] = useState(() => new Set());
  const [previewSlip, setPreviewSlip] = useState(null);

  const toggleExpandAudit = (id) => {
    setExpandedAuditIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const inspectEditedJournal = (journalId) => {
    setStatusFilter('all');
    setShowAllDates(true);
    setOnlyEditedFilter(true);
    setExpandedAuditIds((prev) => new Set(prev).add(journalId));
  };

  const editedCountAll = useMemo(
    () => (packingJournals || []).filter((j) => Number(j.edit_count || 0) > 0).length,
    [packingJournals]
  );

  const filteredJournals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (packingJournals || []).filter((j) => {
      if (statusFilter === 'active' && j.is_confirmed) return false;
      if (statusFilter === 'confirmed' && !j.is_confirmed) return false;
      if (onlyEditedFilter && !(Number(j.edit_count || 0) > 0)) return false;
      if (!showAllDates && selectedDate && String(j.packing_date || '') !== selectedDate) return false;
      if (!q) return true;
      const inMats = (j.packing_materials || []).some((pm) =>
        String(pm.material || '').toLowerCase().includes(q)
      );
      return (
        inMats ||
        String(j.journal_no || '').toLowerCase().includes(q) ||
        String(j.batch_no || '').toLowerCase().includes(q) ||
        String(j.finished_product || '').toLowerCase().includes(q) ||
        String(j.verifier_name || '').toLowerCase().includes(q) ||
        String(j.created_by_name || '').toLowerCase().includes(q) ||
        String(j.last_edited_by || '').toLowerCase().includes(q) ||
        String(j.notes || '').toLowerCase().includes(q)
      );
    });
  }, [packingJournals, statusFilter, onlyEditedFilter, showAllDates, selectedDate, searchQuery]);

  const kpis = useMemo(() => {
    const activeAll = (packingJournals || []).filter((j) => !j.is_confirmed);
    const confirmedAll = (packingJournals || []).filter((j) => Boolean(j.is_confirmed));
    const totalUnitsInView = filteredJournals.reduce((s, j) => s + Number(j.finished_qty || 0), 0);
    const totalBoxesInView = filteredJournals.reduce((s, j) => s + Number(j.boxes || 0), 0);
    const verifiedInView = filteredJournals.filter((j) => Boolean(j.is_verified)).length;
    return {
      activeCount: activeAll.length,
      confirmedCount: confirmedAll.length,
      totalUnitsInView,
      totalBoxesInView,
      verifiedInView
    };
  }, [packingJournals, filteredJournals]);

  if (!isAllowed) {
    return <AccessRestrictedBanner pageTitle="Issued Packing Voucher" />;
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header Banner */}
      <div className="rounded-2xl border border-teal-200/80 bg-gradient-to-r from-teal-50/90 via-white to-slate-50 p-4 md:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-teal-600 text-white shadow-sm shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base md:text-lg font-black text-slate-900 tracking-tight">
                  Issued Packing Voucher
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-900 text-white">
                  <Lock className="w-3 h-3 text-amber-300" />
                  Read-Only View
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                    sseStatus === 'connected'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  <Radio className={`w-3 h-3 ${sseStatus === 'connected' ? 'animate-pulse text-emerald-600' : ''}`} />
                  {sseStatus === 'connected' ? 'Live Sync Active' : 'Syncing'}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800 border border-teal-200">
                  {filteredJournals.length} Showing
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Live view-only register of issued packing vouchers, packing material allocations, carton counts,
                Production Planner verifications, and immutable post-issue edit logs. Editing is restricted exclusively to the Production Planner.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {lastSyncedAt && (
              <span className="text-[11px] font-mono text-slate-500 hidden sm:inline">
                Synced {lastSyncedAt}
              </span>
            )}
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Syncing…' : 'Refresh'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Real-Time Live Edit Alert Banners */}
      {liveEditAlerts.length > 0 && (
        <div className="space-y-2">
          {liveEditAlerts.map((alert) => (
            <div
              key={alert.alertKey}
              className="rounded-xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50/70 to-white px-4 py-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <div className="p-1.5 rounded-lg bg-amber-500 text-white shrink-0 mt-0.5">
                  <BellRing className="w-4 h-4 animate-bounce" />
                </div>
                <div className="text-xs">
                  <div className="font-black text-amber-950 flex flex-wrap items-center gap-1.5">
                    <span>Live Edit Alert: {alert.voucher_no}</span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950 font-mono text-[10px]">
                      Batch {alert.batch_no}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white border border-amber-300 text-amber-800 text-[10px] font-bold">
                      {alert.change_count} {alert.change_count === 1 ? 'Field' : 'Fields'} Updated
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-700 mt-0.5">
                    Modified by <strong>{alert.editor_name}</strong> ({alert.editor_id || 'Production Planner'}) at{' '}
                    <span className="font-mono font-bold">{alert.edited_at}</span>
                    {alert.summary ? ` — ${alert.summary}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => inspectEditedJournal(alert.voucher_id)}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Inspect Diff</span>
                </button>
                <button
                  type="button"
                  onClick={() => dismissAlert(alert.alertKey)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-amber-100 cursor-pointer"
                  title="Dismiss Alert"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter Toolbar: Date Tabs + Prominent Edited Badge Filter + Status Pills + Search */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 gap-1">
            <button
              type="button"
              onClick={() => {
                setSelectedDate(todayStr());
                setShowAllDates(false);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                !showAllDates && selectedDate === todayStr()
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDate(shiftDateStr(todayStr(), -1));
                setShowAllDates(false);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                !showAllDates && selectedDate === shiftDateStr(todayStr(), -1)
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => setShowAllDates(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                showAllDates
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Scheduled Days
            </button>
          </div>

          {/* Prominent Edited Status Badge / Filter right alongside time filters */}
          <button
            type="button"
            onClick={() => {
              setOnlyEditedFilter((prev) => {
                const next = !prev;
                if (next) setStatusFilter('all');
                return next;
              });
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition cursor-pointer ${
              onlyEditedFilter
                ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                : editedCountAll > 0
                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
            }`}
            title="Filter to packing vouchers edited after issuance by the Production Planner"
          >
            {editedCountAll > 0 && (
              <span className="relative flex h-2 w-2">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    onlyEditedFilter ? 'bg-white' : 'bg-amber-500'
                  }`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    onlyEditedFilter ? 'bg-white' : 'bg-amber-600'
                  }`}
                />
              </span>
            )}
            <History className="w-3.5 h-3.5" />
            <span>Edited</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black font-mono ${
                onlyEditedFilter
                  ? 'bg-white/20 text-white'
                  : editedCountAll > 0
                    ? 'bg-amber-200 text-amber-950'
                    : 'bg-slate-200 text-slate-600'
              }`}
            >
              {editedCountAll}
            </span>
          </button>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setShowAllDates(false);
              }}
              className="bg-transparent font-mono text-xs font-bold text-slate-700 focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 gap-1">
            {[
              { id: 'active', label: `Active Issued (${kpis.activeCount})` },
              { id: 'confirmed', label: `Confirmed (${kpis.confirmedCount})` },
              { id: 'all', label: `All (${packingJournals.length})` }
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  statusFilter === pill.id
                    ? 'bg-white text-teal-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full xl:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search journal, batch, product, packing item…"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
          />
        </div>
      </div>

      {/* Main Read-Only Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Boxes className="w-4 h-4 text-teal-600" />
            <h2 className="text-sm font-black text-slate-900">Issued Packing Vouchers</h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
              {filteredJournals.length} {filteredJournals.length === 1 ? 'Voucher' : 'Vouchers'}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
            <Lock className="w-3 h-3 text-slate-400" />
            View &amp; Print Only — No Edit Privileges
          </span>
        </div>

        {filteredJournals.length === 0 ? (
          <div className="p-10 text-center">
            <Package className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
            <div className="text-sm font-bold text-slate-700">No packing vouchers match your filter</div>
            <p className="text-xs text-slate-500 mt-1">
              Try switching to <strong>All Scheduled Days</strong> or clearing the <strong>Edited</strong> filter to view
              all packing vouchers.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Journal &amp; Date</th>
                  <th className="py-3 px-4">Batch &amp; Status</th>
                  <th className="py-3 px-4">Finished Product &amp; Cartons</th>
                  <th className="py-3 px-4 text-right">Output Qty</th>
                  <th className="py-3 px-4">Packing Material Allocation</th>
                  <th className="py-3 px-4">Planner Verification</th>
                  <th className="py-3 px-4 text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredJournals.map((j) => {
                  const hasEdits = Number(j.edit_count || 0) > 0;
                  const isExpanded = expandedAuditIds.has(j.id);
                  return (
                    <React.Fragment key={j.id}>
                      <tr
                        className={`transition-colors ${
                          hasEdits ? 'bg-amber-50/25 hover:bg-amber-50/60' : 'hover:bg-teal-50/30'
                        }`}
                      >
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <div className="font-mono font-black text-teal-800">{j.journal_no}</div>
                          <div className="font-mono text-[11px] text-slate-500 mt-0.5">{j.packing_date}</div>
                          {hasEdits && (
                            <button
                              type="button"
                              onClick={() => toggleExpandAudit(j.id)}
                              className="mt-1.5 px-2 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer transition"
                              title={`Last edited ${j.last_edited_at} by ${j.last_edited_by}. Click to inspect full field diff.`}
                            >
                              <History className="w-3 h-3 text-amber-700" />
                              <span>Edited ({j.edit_count})</span>
                              {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <div className="font-mono font-bold text-slate-900">{j.batch_no}</div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {j.is_confirmed ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" /> Packing Confirmed
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                <Clock className="w-3 h-3" /> Issued — Pending Packing
                              </span>
                            )}
                          </div>
                          {hasEdits && j.last_edited_at && (
                            <div className="text-[10px] font-mono text-amber-800 mt-1">
                              Mod: {j.last_edited_at}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top max-w-[260px]">
                          <div className="font-bold text-slate-900">{j.finished_product}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                            {fmtNum(j.boxes, 1)} Cartons ({j.units_per_box || 12}/box)
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <span className="font-mono font-black text-emerald-700">
                            +{fmtNum(j.finished_qty, 0)}
                          </span>{' '}
                          <span className="text-[11px] text-slate-500 font-semibold">{j.uom || 'Units'}</span>
                        </td>
                        <td className="py-3 px-4 align-top max-w-[260px]">
                          <div className="flex flex-wrap gap-1">
                            {(j.packing_materials || []).slice(0, 3).map((pm, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold"
                              >
                                {pm.material}: {fmtNum(pm.qty)} {pm.uom}
                              </span>
                            ))}
                            {(j.packing_materials || []).length > 3 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 text-[10px] font-bold">
                                +{(j.packing_materials || []).length - 3} more
                              </span>
                            )}
                            {(j.packing_materials || []).length === 0 && (j.extra_issues || []).length === 0 && (
                              <span className="text-[11px] text-slate-400 italic">No material lines</span>
                            )}
                            {(j.extra_issues || []).length > 0 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-100 text-amber-950 border border-amber-300 text-[10px] font-black">
                                +{j.extra_issues.length} Extra Issued
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          {j.is_verified ? (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <ShieldCheck className="w-3 h-3" /> Verified
                              </span>
                              <div className="text-[11px] font-semibold text-slate-700 mt-0.5">
                                {j.verifier_name || 'Production Planner'}
                              </div>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">
                              <Clock className="w-3 h-3" /> Pending Sign-Off
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {hasEdits && (
                              <button
                                type="button"
                                onClick={() => toggleExpandAudit(j.id)}
                                className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                                  isExpanded
                                    ? 'bg-amber-600 text-white border-amber-700'
                                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                                }`}
                                title="Inspect immutable edit history"
                              >
                                <History className="w-3.5 h-3.5" />
                                <span>Audit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPreviewSlip(j)}
                              className="px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View Slip</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                      {hasEdits && isExpanded && (
                        <tr>
                          <td colSpan={7} className="p-3.5 bg-amber-50/40 border-b border-amber-200/70">
                            <ImmutableEditHistoryPanel editHistory={j.edit_history} compact />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* READ-ONLY PRINTABLE PACKING VOUCHER SLIP MODAL */}
      {previewSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px] p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90dvh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  MALABAR MYLEGACY LLP · NYGRA ERP · READ-ONLY COPY
                </div>
                <h3 className="text-base font-black text-slate-900 flex flex-wrap items-center gap-2">
                  <span>Packing Journal Voucher — {previewSlip.journal_no}</span>
                  {Number(previewSlip.edit_count || 0) > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase">
                      Edited ({previewSlip.edit_count})
                    </span>
                  )}
                </h3>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewSlip(null)}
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
                  <div className="font-mono font-bold text-slate-900 mt-0.5">{previewSlip.packing_date}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Batch Number</div>
                  <div className="font-mono font-bold text-teal-800 mt-0.5">{previewSlip.batch_no}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Output Packed</div>
                  <div className="font-mono font-black text-emerald-700 mt-0.5">
                    +{fmtNum(previewSlip.finished_qty, 0)} {previewSlip.uom || 'Units'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Master Cartons</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">
                    {fmtNum(previewSlip.boxes, 1)} ({previewSlip.units_per_box || 12}/box)
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Finished Product</div>
                <div className="text-sm font-black text-slate-900 mt-0.5">{previewSlip.finished_product}</div>
              </div>

              <VoucherMaterialConsumptionBreakdown
                voucherType="packing"
                standardLines={previewSlip.packing_materials || []}
                extraIssues={previewSlip.extra_issues || []}
                varianceBreakdown={previewSlip.material_variance_breakdown || null}
              />

              {previewSlip.notes && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-700">
                  <strong>Remarks:</strong> {previewSlip.notes}
                </div>
              )}

              <OfficialPhysicalVerificationBlock
                voucherType="packing"
                referenceNo={previewSlip.journal_no}
                batchNo={previewSlip.batch_no}
                finishedProduct={previewSlip.finished_product}
                value={previewSlip}
                readOnly={true}
              />

              {Number(previewSlip.edit_count || 0) > 0 && (
                <ImmutableEditHistoryPanel editHistory={previewSlip.edit_history} />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
                <span>
                  Prepared By:{' '}
                  <strong className="text-slate-800">{previewSlip.created_by_name || 'Packing Team'}</strong>{' '}
                  ({previewSlip.created_by_role || 'Packing'})
                </span>
                <span className="inline-flex items-center gap-1 text-slate-600 font-bold">
                  <Lock className="w-3.5 h-3.5 text-slate-400" /> Read-Only Monitoring Slip
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
