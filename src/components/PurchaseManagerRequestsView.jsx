import React, { useMemo, useState, useEffect } from 'react';
import {
  ClipboardList,
  FlaskConical,
  Package,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  User,
  Calendar
} from 'lucide-react';
import { apiFetch } from '../utils/apiClient.js';

const fmtNum = (v, dec = 3) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '0';
  const n = Number(v);
  if (Math.abs(n - Math.round(n)) < 0.001) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: dec });
};

const normalizeStatus = (status) => {
  const s = String(status || '').trim();
  if (s === 'Approved' || s === 'Not Approved' || s === 'Pending') return s;
  return 'Pending';
};

const getInitials = (name) => {
  const parts = String(name || 'U').trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
};

const STATUS_OPTIONS = [
  {
    value: 'Approved',
    label: 'Approved',
    Icon: CheckCircle2,
    activeCls: 'bg-emerald-600 text-white border-emerald-600 shadow-2xs',
    idleCls: 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
  },
  {
    value: 'Not Approved',
    label: 'Not Approved',
    Icon: XCircle,
    activeCls: 'bg-rose-600 text-white border-rose-600 shadow-2xs',
    idleCls: 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
  },
  {
    value: 'Pending',
    label: 'Pending',
    Icon: Clock,
    activeCls: 'bg-amber-500 text-white border-amber-500 shadow-2xs',
    idleCls: 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50'
  }
];

function RequestSectionTable({
  title,
  subtitle,
  icon: SectionIcon,
  accentClass,
  department,
  rows,
  updatingKey,
  onChangeStatus
}) {
  const pendingCount = rows.filter((r) => normalizeStatus(r.status) === 'Pending').length;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
      <div className="px-5 py-4 sm:px-6 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${accentClass}`}>
            <SectionIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">{title}</h3>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-slate-700">
                {rows.length} Total
              </span>
              {pendingCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 font-mono text-[11px] font-black text-amber-800">
                  {pendingCount} Pending
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
            <tr>
              <th className="py-3 px-4 sm:px-5 whitespace-nowrap">Request &amp; Date</th>
              <th className="py-3 px-4 min-w-[200px]">Submitting Account</th>
              <th className="py-3 px-4 min-w-[220px]">Requested Item</th>
              <th className="py-3 px-4 text-right whitespace-nowrap">Requested Qty</th>
              <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap min-w-[270px]">
                Approval Decision
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 px-4 text-center text-xs font-semibold text-slate-400">
                  No {title.toLowerCase()} match your current filters.
                </td>
              </tr>
            ) : (
              rows.map((req) => {
                const st = normalizeStatus(req.status);
                const isCrit = req.stock_status === 'Critical';
                const rowKey = `${department}:${req.id}`;
                const isUpdating = updatingKey === rowKey;

                return (
                  <tr key={req.id} className="hover:bg-slate-50/80 transition-colors">
                    {/* Request ID & Submission Date */}
                    <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap">
                      <div className="font-mono font-extrabold text-[#0F3460]">{req.id}</div>
                      <div className="flex items-center gap-1 text-[11px] font-mono text-slate-500 mt-0.5">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span>{req.request_date}</span>
                      </div>
                    </td>

                    {/* Submitting Account Details */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#EFF6FF] border border-blue-200/80 text-[#0F3460] flex items-center justify-center text-[11px] font-black shrink-0">
                          {getInitials(req.requested_by_name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-extrabold text-slate-900 truncate">
                              {req.requested_by_name}
                            </span>
                            <span className="px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 font-mono text-[9px] font-bold text-slate-600">
                              {req.requested_by_id}
                            </span>
                          </div>
                          {req.requested_by_role && (
                            <div className="text-[10px] font-semibold text-slate-500 truncate max-w-[200px]">
                              {req.requested_by_role}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Requested Item */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-extrabold text-slate-900 text-xs sm:text-sm">
                          {req.item_name}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[9px] font-black border ${
                            isCrit
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {req.stock_status || 'Alert'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                        {req.category && <span className="font-semibold text-slate-500">{req.category}</span>}
                        <span className="font-mono">
                          Stock at request: {fmtNum(req.current_qty, 3)} {req.uom}
                        </span>
                      </div>
                      {req.notes && (
                        <div className="text-[11px] text-slate-600 mt-1 italic">“{req.notes}”</div>
                      )}
                    </td>

                    {/* Requested Qty */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="font-mono font-black text-slate-900 text-xs sm:text-sm">
                        {Number(req.requested_qty || 0) > 0 ? fmtNum(req.requested_qty, 3) : '—'}
                      </div>
                      <div className="text-[10px] font-mono font-bold text-slate-500">{req.uom}</div>
                    </td>

                    {/* Status Decision Controls */}
                    <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {STATUS_OPTIONS.map((opt) => {
                          const OptIcon = opt.Icon;
                          const isSelected = st === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              disabled={isUpdating}
                              onClick={() => onChangeStatus(department, req, opt.value)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-60 ${
                                isSelected ? opt.activeCls : opt.idleCls
                              }`}
                            >
                              <OptIcon className="w-3.5 h-3.5" />
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      {req.reviewed_by_name && (
                        <div className="text-[10px] text-slate-400 mt-1">
                          Last set to <strong className="text-slate-600">{st}</strong> by {req.reviewed_by_name}
                        </div>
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
  );
}

export function PurchaseManagerRequestsView({
  chemicalRequests = [],
  packingRequests = [],
  currentUser = null,
  onRefresh = null
}) {
  const [localChemReqs, setLocalChemReqs] = useState(() => (Array.isArray(chemicalRequests) ? chemicalRequests : []));
  const [localPackReqs, setLocalPackReqs] = useState(() => (Array.isArray(packingRequests) ? packingRequests : []));
  const [sectionFilter, setSectionFilter] = useState('ALL'); // 'ALL' | 'CHEM' | 'PACK'
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'Pending' | 'Approved' | 'Not Approved'
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingKey, setUpdatingKey] = useState('');
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    setLocalChemReqs(Array.isArray(chemicalRequests) ? chemicalRequests : []);
  }, [chemicalRequests]);

  useEffect(() => {
    setLocalPackReqs(Array.isArray(packingRequests) ? packingRequests : []);
  }, [packingRequests]);

  const showBanner = (ok, text) => {
    setBanner({ ok, text });
    setTimeout(() => setBanner(null), 5000);
  };

  const allAccounts = useMemo(() => {
    const map = new Map();
    [...localChemReqs, ...localPackReqs].forEach((r) => {
      if (r?.requested_by_id && !map.has(r.requested_by_id)) {
        map.set(r.requested_by_id, {
          id: r.requested_by_id,
          name: r.requested_by_name || r.requested_by_id,
          role: r.requested_by_role || ''
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [localChemReqs, localPackReqs]);

  const kpi = useMemo(() => {
    const all = [...localChemReqs, ...localPackReqs];
    const pending = all.filter((r) => normalizeStatus(r.status) === 'Pending').length;
    const approved = all.filter((r) => normalizeStatus(r.status) === 'Approved').length;
    const rejected = all.filter((r) => normalizeStatus(r.status) === 'Not Approved').length;
    return {
      total: all.length,
      pending,
      approved,
      rejected,
      chemTotal: localChemReqs.length,
      packTotal: localPackReqs.length
    };
  }, [localChemReqs, localPackReqs]);

  const filterList = (list) => {
    const q = searchQuery.trim().toLowerCase();
    return list.filter((r) => {
      const st = normalizeStatus(r.status);
      if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      if (accountFilter !== 'ALL' && r.requested_by_id !== accountFilter) return false;
      if (
        q &&
        !`${r.id} ${r.item_name} ${r.category || ''} ${r.requested_by_name} ${r.requested_by_id} ${r.requested_by_role || ''} ${r.request_date} ${r.notes || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  };

  const filteredChem = useMemo(() => filterList(localChemReqs), [localChemReqs, statusFilter, accountFilter, searchQuery]);
  const filteredPack = useMemo(() => filterList(localPackReqs), [localPackReqs, statusFilter, accountFilter, searchQuery]);

  const handleStatusChange = async (department, req, nextStatus) => {
    const rowKey = `${department}:${req.id}`;
    setUpdatingKey(rowKey);
    const endpoint =
      department === 'chemical'
        ? `/api/ingredient-purchase-requests/${encodeURIComponent(req.id)}/status`
        : `/api/packing-purchase-requests/${encodeURIComponent(req.id)}/status`;

    try {
      const res = await apiFetch(endpoint, {
        method: 'PATCH',
        headers: {
          'x-actor-user-id': currentUser?.id || 'USR-18',
          'x-actor-name': currentUser?.full_name || 'Nikhil Menon',
          'x-actor-role': currentUser?.role_title || 'Purchase Manager'
        },
        body: {
          status: nextStatus,
          ...(req.updated_at ? { expected_updated_at: req.updated_at } : {}),
          reviewed_by_id: currentUser?.id || 'USR-18',
          reviewed_by_name: currentUser?.full_name || 'Nikhil Menon',
          reviewed_by_role: currentUser?.role_title || 'Purchase Manager'
        }
      });

      if (res?.request) {
        if (department === 'chemical') {
          setLocalChemReqs((prev) => prev.map((r) => (r.id === res.request.id ? res.request : r)));
        } else {
          setLocalPackReqs((prev) => prev.map((r) => (r.id === res.request.id ? res.request : r)));
        }
        showBanner(
          true,
          `Updated ${req.id} ("${req.item_name}" by ${req.requested_by_name}) to "${nextStatus}". Reflected live in user Purchase Request Logs.`
        );
      }
      if (onRefresh) await onRefresh();
    } catch (err) {
      showBanner(false, err.message || 'Unable to update purchase request status.');
    } finally {
      setUpdatingKey('');
    }
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-10">
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 ${
            banner.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.ok ? (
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

      {/* Top Header & KPI Overview */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] border border-blue-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Purchase Requests Approval Queue
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Review and authorize Chemical and Packing Material purchase requests submitted across store accounts. Status updates sync dynamically to each user’s Purchase Request Logs.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 self-start lg:self-auto">
            <User className="w-3.5 h-3.5 text-[#0F3460]" />
            <span>Reviewer: {currentUser?.full_name || 'Nikhil Menon'}</span>
          </div>
        </div>

        {/* Metric Overview Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl p-3.5 bg-slate-50 border border-slate-200/80">
            <div className="text-[11px] font-bold text-slate-500">Total Requests</div>
            <div className="text-2xl font-black text-slate-900 mt-1 font-mono">{kpi.total}</div>
            <div className="text-[10px] font-semibold text-slate-500 mt-1">
              {kpi.chemTotal} Chemical · {kpi.packTotal} Packing
            </div>
          </div>
          <div className="rounded-xl p-3.5 bg-amber-50/70 border border-amber-200/80">
            <div className="text-[11px] font-bold text-amber-800">Pending Review</div>
            <div className="text-2xl font-black text-amber-900 mt-1 font-mono">{kpi.pending}</div>
            <div className="text-[10px] font-semibold text-amber-700 mt-1">Awaiting decision</div>
          </div>
          <div className="rounded-xl p-3.5 bg-emerald-50/70 border border-emerald-200/80">
            <div className="text-[11px] font-bold text-emerald-800">Approved</div>
            <div className="text-2xl font-black text-emerald-900 mt-1 font-mono">{kpi.approved}</div>
            <div className="text-[10px] font-semibold text-emerald-700 mt-1">Ready for PO / sourcing</div>
          </div>
          <div className="rounded-xl p-3.5 bg-rose-50/70 border border-rose-200/80">
            <div className="text-[11px] font-bold text-rose-800">Not Approved</div>
            <div className="text-2xl font-black text-rose-900 mt-1 font-mono">{kpi.rejected}</div>
            <div className="text-[10px] font-semibold text-rose-700 mt-1">Declined / on hold</div>
          </div>
        </div>

        {/* Unified Filters Bar */}
        <div className="pt-4 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Section Switcher */}
            <div className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 border border-slate-200">
              {[
                { id: 'ALL', label: `All (${kpi.total})` },
                { id: 'CHEM', label: `Chemical (${kpi.chemTotal})` },
                { id: 'PACK', label: `Packing Material (${kpi.packTotal})` }
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSectionFilter(s.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    sectionFilter === s.id ? 'bg-[#0F3460] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Status Filter */}
            <div className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 border border-slate-200">
              {['ALL', 'Pending', 'Approved', 'Not Approved'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    statusFilter === st ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'ALL' ? 'All Statuses' : st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
            >
              <option value="ALL">All Accounts ({allAccounts.length})</option>
              {allAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.id})
                </option>
              ))}
            </select>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item, ID, account..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0F3460] focus:outline-none pl-8 pr-3 py-1.5 text-xs font-semibold text-slate-900"
              />
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 1: CHEMICAL PURCHASE REQUESTS */}
      {(sectionFilter === 'ALL' || sectionFilter === 'CHEM') && (
        <RequestSectionTable
          title="Chemical Purchase Requests"
          subtitle="Ingredient & raw chemical reorder requests submitted from store custodian accounts."
          icon={FlaskConical}
          accentClass="bg-blue-50 border-blue-200 text-blue-700"
          department="chemical"
          rows={filteredChem}
          updatingKey={updatingKey}
          onChangeStatus={handleStatusChange}
        />
      )}

      {/* SECTION 2: PACKING MATERIAL PURCHASE REQUESTS */}
      {(sectionFilter === 'ALL' || sectionFilter === 'PACK') && (
        <RequestSectionTable
          title="Packing Material Purchase Requests"
          subtitle="Caps, stickers, shrink sleeves, pouches, bottles & carton reorder requests submitted across accounts."
          icon={Package}
          accentClass="bg-indigo-50 border-indigo-200 text-indigo-700"
          department="packing"
          rows={filteredPack}
          updatingKey={updatingKey}
          onChangeStatus={handleStatusChange}
        />
      )}
    </div>
  );
}

export default PurchaseManagerRequestsView;
