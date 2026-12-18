import React, { useMemo, useState, useEffect } from 'react';
import {
  Package,
  Search,
  Send,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Calendar,
  UserCheck,
  Clock,
  Lock,
  ClipboardList,
  Edit3,
  X,
  Save
} from 'lucide-react';
import { computeCanonicalInventory } from '../utils/erpSmartEngine.js';
import {
  buildThresholdMap,
  getItemThreshold,
  classifyStockStatus
} from './CriticalStockControlModal.jsx';
import { apiFetch } from '../utils/apiClient.js';

const fmtNum = (v, dec = 3) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '0';
  const n = Number(v);
  if (Math.abs(n - Math.round(n)) < 0.001) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: dec });
};

const MAX_REQUESTS_PER_MONTH = 2;

const normalizePrStatus = (status) => {
  const s = String(status || '').trim();
  if (s === 'Approved' || s === 'Not Approved' || s === 'Pending') return s;
  return 'Pending';
};

const getPrStatusBadge = (status) => {
  const s = normalizePrStatus(status);
  if (s === 'Approved') {
    return {
      label: 'Approved',
      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      Icon: CheckCircle2
    };
  }
  if (s === 'Not Approved') {
    return {
      label: 'Not Approved',
      cls: 'bg-rose-50 text-rose-800 border-rose-200',
      Icon: XCircle
    };
  }
  return {
    label: 'Pending',
    cls: 'bg-amber-50 text-amber-900 border-amber-200',
    Icon: Clock
  };
};

const getDefaultPackingRequestedQty = (it) => {
  const reorder = Number(it?.reorderLimit || it?.reorderLevel || 250);
  const stock = Number(it?.stock || 0);
  const suggested = Math.ceil(Math.max(reorder * 2 - stock, reorder, 100));
  return Math.max(1, suggested);
};

export function PackingMaterialsReorderView({
  chemicalCatalog = [],
  packingCatalog = [],
  fgCatalog = [],
  godownOps = [],
  stockThresholds = [],
  requests = [],
  currentUser = null,
  onRefresh = null
}) {
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'Critical' | 'Low Stock'
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [logScope, setLogScope] = useState('ALL'); // 'ALL' | 'MINE' | 'THIS_MONTH'
  const [logSearch, setLogSearch] = useState('');
  const [reqQtyDrafts, setReqQtyDrafts] = useState({});
  const [submittingItem, setSubmittingItem] = useState('');
  const [confirmModal, setConfirmModal] = useState({
    open: false,
    item: null,
    requested_qty: '',
    notes: '',
    usedThisMonth: 0,
    error: ''
  });
  const [localRequests, setLocalRequests] = useState(() => (Array.isArray(requests) ? requests : []));
  const [banner, setBanner] = useState(null);
  const [editModal, setEditModal] = useState({
    open: false,
    id: '',
    item_name: '',
    category: 'Packing Material',
    requested_qty: '',
    uom: 'NOS',
    current_qty: 0,
    stock_status: 'Critical',
    notes: '',
    saving: false,
    error: ''
  });

  useEffect(() => {
    setLocalRequests(Array.isArray(requests) ? requests : []);
  }, [requests]);

  const activeUserId = currentUser?.id || '';
  const activeUserName = currentUser?.full_name || 'Authorized Personnel';
  const activeUserRole = currentUser?.role_title || '';
  const isAdminOrProc = useMemo(() => {
    const r = String(activeUserRole || '').toLowerCase();
    return (
      activeUserId === 'USR-18' ||
      r.includes('super admin') ||
      r.includes('director') ||
      r.includes('purchase manager') ||
      r.includes('procurement')
    );
  }, [activeUserId, activeUserRole]);
  const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM

  const showBanner = (ok, text) => {
    setBanner({ ok, text });
    setTimeout(() => setBanner(null), 5000);
  };

  // Compute live canonical packing inventory
  const { allPackItems, alertItems } = useMemo(() => {
    const thresholdMap = buildThresholdMap(stockThresholds);
    const canonical = computeCanonicalInventory({
      chemicalCatalog,
      packingCatalog,
      fgCatalog,
      godownOps
    });

    const mapped = (canonical.packList || []).map((it) => {
      const defaultCrit = Math.max(0, Number(it.minReorder || 0));
      const defaultReord = Math.max(defaultCrit, Number(it.reorderLevel || 250));
      const th = getItemThreshold(thresholdMap, 'pk', it.name, defaultCrit, defaultReord);
      const status = classifyStockStatus(it.stock, th.criticalLimit, th.reorderLimit);
      return {
        ...it,
        criticalLimit: th.criticalLimit,
        reorderLimit: th.reorderLimit,
        status
      };
    });

    const alerts = mapped
      .filter((it) => it.status === 'Critical' || it.status === 'Low Stock')
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'Critical' ? -1 : 1;
        return Number(a.stock || 0) - Number(b.stock || 0);
      });

    return { allPackItems: mapped, alertItems: alerts };
  }, [chemicalCatalog, packingCatalog, fgCatalog, godownOps, stockThresholds]);

  const allPackByName = useMemo(() => {
    const map = new Map();
    allPackItems.forEach((it) => {
      if (it?.name) map.set(it.name, it);
    });
    return map;
  }, [allPackItems]);

  const counts = useMemo(() => {
    const critical = alertItems.filter((i) => i.status === 'Critical').length;
    const low = alertItems.filter((i) => i.status === 'Low Stock').length;
    return { total: alertItems.length, critical, low };
  }, [alertItems]);

  const categories = useMemo(() => {
    const set = new Set(alertItems.map((i) => i.category).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [alertItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alertItems.filter((it) => {
      if (statusFilter !== 'ALL' && it.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && it.category !== categoryFilter) return false;
      if (q && !`${it.name} ${it.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [alertItems, statusFilter, categoryFilter, searchQuery]);

  // Per-item monthly usage for active account + latest submission across all accounts
  const requestStatsByItem = useMemo(() => {
    const myMonthCount = new Map();
    const latestByItem = new Map();

    const sorted = [...localRequests].sort((a, b) =>
      String(b.created_at || b.request_date || '').localeCompare(String(a.created_at || a.request_date || ''))
    );

    sorted.forEach((req) => {
      const key = String(req.item_name || '').trim().toLowerCase();
      if (!key) return;
      if (!latestByItem.has(key)) {
        latestByItem.set(key, req);
      }
      const reqMonth = String(req.request_month || String(req.request_date || '').slice(0, 7));
      if (req.requested_by_id === activeUserId && reqMonth === currentMonth) {
        myMonthCount.set(key, (myMonthCount.get(key) || 0) + 1);
      }
    });

    return { myMonthCount, latestByItem };
  }, [localRequests, activeUserId, currentMonth]);

  // Sequential monthly occurrence (1/2, 2/2) for each log record
  const enrichedLogs = useMemo(() => {
    const asc = [...localRequests].sort((a, b) =>
      String(a.created_at || a.request_date || '').localeCompare(String(b.created_at || b.request_date || ''))
    );
    const tracker = new Map();
    const withSeq = asc.map((r) => {
      const m = String(r.request_month || String(r.request_date || '').slice(0, 7));
      const k = `${r.requested_by_id}::${m}::${String(r.item_name || '').trim().toLowerCase()}`;
      const seq = (tracker.get(k) || 0) + 1;
      tracker.set(k, seq);
      return { ...r, monthlySeq: seq, request_month: m, status: normalizePrStatus(r.status) };
    });
    return withSeq.reverse();
  }, [localRequests]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return enrichedLogs.filter((r) => {
      if (logScope === 'MINE' && r.requested_by_id !== activeUserId) return false;
      if (logScope === 'THIS_MONTH' && r.request_month !== currentMonth) return false;
      if (
        q &&
        !`${r.id} ${r.item_name} ${r.category || ''} ${r.requested_by_name} ${r.requested_by_role || ''} ${r.request_date} ${r.status || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [enrichedLogs, logScope, logSearch, activeUserId, currentMonth]);

  const openConfirmPurchaseRequest = (it) => {
    const key = String(it.name || '').trim().toLowerCase();
    const used = requestStatsByItem.myMonthCount.get(key) || 0;
    if (used >= MAX_REQUESTS_PER_MONTH) {
      showBanner(
        false,
        `Monthly limit reached: ${activeUserName} has already submitted ${MAX_REQUESTS_PER_MONTH} purchase requests for "${it.name}" in ${currentMonth}.`
      );
      return;
    }

    const rawDraft = reqQtyDrafts[it.name];
    const requestedQty = Number(rawDraft !== undefined && rawDraft !== '' ? rawDraft : getDefaultPackingRequestedQty(it));
    if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
      showBanner(false, `Please enter a valid requested quantity greater than 0 for "${it.name}".`);
      return;
    }

    setConfirmModal({
      open: true,
      item: it,
      requested_qty: String(requestedQty),
      notes: '',
      usedThisMonth: used,
      error: ''
    });
  };

  const handleConfirmPurchaseRequest = async (e) => {
    e.preventDefault();
    const it = confirmModal.item;
    if (!it) return;

    const requestedQty = Number(confirmModal.requested_qty);
    if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
      setConfirmModal((p) => ({ ...p, error: 'Please enter a valid requested quantity greater than 0.' }));
      return;
    }

    setSubmittingItem(it.name);
    setConfirmModal((p) => ({ ...p, error: '' }));
    try {
      const res = await apiFetch('/api/packing-purchase-requests', {
        method: 'POST',
        headers: {
          'x-actor-user-id': activeUserId,
          'x-actor-name': activeUserName,
          'x-actor-role': activeUserRole
        },
        body: {
          item_name: it.name,
          category: it.category || 'Packing Material',
          current_qty: Number(it.stock || 0),
          requested_qty: requestedQty,
          uom: it.uom || 'NOS',
          stock_status: it.status,
          notes: String(confirmModal.notes || '').trim(),
          requested_by_id: activeUserId,
          requested_by_name: activeUserName,
          requested_by_role: activeUserRole
        }
      });

      if (res?.request) {
        setLocalRequests((prev) => [res.request, ...prev.filter((r) => r.id !== res.request.id)]);
        setConfirmModal({ open: false, item: null, requested_qty: '', notes: '', usedThisMonth: 0, error: '' });
        showBanner(
          true,
          `Confirmed & submitted Purchase Request for "${it.name}" (${fmtNum(requestedQty, 2)} ${it.uom || 'NOS'}) on ${res.request.request_date} — Authorized by ${res.request.requested_by_name} (${res.monthlyCount}/${MAX_REQUESTS_PER_MONTH} this month).`
        );
      }
      if (onRefresh) await onRefresh();
    } catch (err) {
      setConfirmModal((p) => ({ ...p, error: err.message || 'Unable to submit packing purchase request.' }));
    } finally {
      setSubmittingItem('');
    }
  };

  const openEditRequestModal = (log) => {
    const matched = allPackByName.get(log.item_name);
    setEditModal({
      open: true,
      id: log.id,
      // Version the editor loaded: the server refuses the save if someone else changed it since.
      updated_at: log.updated_at || '',
      item_name: log.item_name,
      category: matched?.category || log.category || 'Packing Material',
      requested_qty: String(Number(log.requested_qty || 0) > 0 ? log.requested_qty : getDefaultPackingRequestedQty(matched || { stock: log.current_qty })),
      uom: log.uom || matched?.uom || 'NOS',
      current_qty: Number(matched ? matched.stock : log.current_qty || 0),
      stock_status: matched?.status || log.stock_status || 'Critical',
      notes: log.notes || '',
      saving: false,
      error: ''
    });
  };

  const handleSaveEditedRequest = async (e) => {
    e.preventDefault();
    const qty = Number(editModal.requested_qty);
    if (!editModal.item_name) {
      setEditModal((p) => ({ ...p, error: 'Please select a packing material item.' }));
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setEditModal((p) => ({ ...p, error: 'Requested quantity must be greater than 0.' }));
      return;
    }

    setEditModal((p) => ({ ...p, saving: true, error: '' }));
    try {
      const res = await apiFetch(`/api/packing-purchase-requests/${encodeURIComponent(editModal.id)}`, {
        method: 'PUT',
        headers: {
          'x-actor-user-id': activeUserId,
          'x-actor-name': activeUserName,
          'x-actor-role': activeUserRole
        },
        body: {
          item_name: editModal.item_name,
          category: editModal.category,
          requested_qty: qty,
          uom: editModal.uom,
          current_qty: editModal.current_qty,
          stock_status: editModal.stock_status,
          notes: editModal.notes,
          ...(editModal.updated_at ? { expected_updated_at: editModal.updated_at } : {})
        }
      });

      if (res?.request) {
        setLocalRequests((prev) => prev.map((r) => (r.id === res.request.id ? res.request : r)));
        setEditModal((p) => ({ ...p, open: false, saving: false }));
        showBanner(
          true,
          `Updated Purchase Request ${res.request.id}: ${res.request.item_name} (${fmtNum(res.request.requested_qty, 2)} ${res.request.uom}).`
        );
      }
      if (onRefresh) await onRefresh();
    } catch (err) {
      setEditModal((p) => ({ ...p, saving: false, error: err.message || 'Unable to update packing purchase request.' }));
    }
  };

  const editableItemOptions = useMemo(() => {
    const list = alertItems.length > 0 ? alertItems : allPackItems;
    const hasCur = list.some((x) => x.name === editModal.item_name);
    if (!editModal.item_name || hasCur) return list;
    return [
      {
        name: editModal.item_name,
        category: editModal.category,
        uom: editModal.uom,
        stock: editModal.current_qty,
        status: editModal.stock_status
      },
      ...list
    ];
  }, [alertItems, allPackItems, editModal.item_name, editModal.category, editModal.uom, editModal.current_qty, editModal.stock_status]);

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-10">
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

      {/* =====================================================================
          1. PACKING MATERIALS REORDER — CRITICAL & LOW STOCK ITEMS ONLY
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 sm:px-6 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  Packing Materials Reorder
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 font-mono text-[11px] font-black">
                  {counts.total} Items
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Exclusively displays critical and low stock packing materials. Monthly quota: max <strong>2 purchase requests</strong> per account, per month, per item ({currentMonth}).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px]">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 font-bold text-slate-700">
              <UserCheck className="w-3.5 h-3.5 text-[#0F3460]" />
              <span>Authorizing: {activeUserName}</span>
            </span>
          </div>
        </div>

        {/* Filters & Search */}
        <div className="px-5 py-3 sm:px-6 bg-slate-50/70 border-b border-slate-200/80 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="inline-flex items-center rounded-xl bg-slate-200/70 p-0.5 border border-slate-200 w-full sm:w-auto">
              {[
                { id: 'ALL', label: `All (${counts.total})` },
                { id: 'Critical', label: `Critical (${counts.critical})` },
                { id: 'Low Stock', label: `Low Stock (${counts.low})` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-[#0F3460] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search packing material..."
                className="w-full rounded-xl border border-slate-200 bg-white focus:border-[#0F3460] focus:outline-none pl-8 pr-3 py-1.5 text-xs font-semibold text-slate-900"
              />
            </div>
          </div>

          {categories.length > 2 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-[#0F3460] text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Critical & Low Stock Packing Materials Table */}
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-3 px-4 sm:px-5 min-w-[220px]">Item Name</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Current Qty</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">UOM</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Request Qty</th>
                <th className="py-3 px-4 whitespace-nowrap min-w-[200px]">Last Submission &amp; Authorization</th>
                <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 px-4 text-center text-xs font-semibold text-slate-400">
                    No critical or low stock packing materials match your filter.
                  </td>
                </tr>
              ) : (
                filteredItems.map((it) => {
                  const key = String(it.name || '').trim().toLowerCase();
                  const isCrit = it.status === 'Critical';
                  const usedThisMonth = requestStatsByItem.myMonthCount.get(key) || 0;
                  const limitReached = usedThisMonth >= MAX_REQUESTS_PER_MONTH;
                  const latestReq = requestStatsByItem.latestByItem.get(key);
                  const isSubmitting = submittingItem === it.name;
                  const qtyValue =
                    reqQtyDrafts[it.name] !== undefined
                      ? reqQtyDrafts[it.name]
                      : String(getDefaultPackingRequestedQty(it));

                  return (
                    <tr key={it.name} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 sm:px-5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-slate-900 text-xs sm:text-sm">{it.name}</span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${
                              isCrit
                                ? 'bg-rose-100 text-rose-800 border-rose-200'
                                : 'bg-amber-100 text-amber-900 border-amber-200'
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${isCrit ? 'bg-rose-500' : 'bg-amber-500'}`} />
                            <span>{isCrit ? 'Critical' : 'Low Stock'}</span>
                          </span>
                        </div>
                        <div className="text-[10px] font-semibold text-slate-400 mt-0.5">{it.category}</div>
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono font-black text-slate-900 text-xs sm:text-sm whitespace-nowrap">
                        {fmtNum(it.stock, 3)}
                      </td>

                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <span className="px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-mono font-bold text-[11px]">
                          {it.uom || 'NOS'}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <input
                          type="number"
                          min="1"
                          step="any"
                          disabled={limitReached}
                          value={qtyValue}
                          onChange={(e) => setReqQtyDrafts((prev) => ({ ...prev, [it.name]: e.target.value }))}
                          className="w-24 text-right rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono font-bold text-slate-900 focus:border-[#0F3460] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                        />
                      </td>

                      <td className="py-3.5 px-4">
                        {latestReq ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
                              <Calendar className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span className="font-mono">{latestReq.request_date}</span>
                              <span className="text-slate-300">·</span>
                              <span className="truncate max-w-[160px]" title={latestReq.requested_by_name}>
                                {latestReq.requested_by_name}
                              </span>
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500">
                              Your monthly quota:{' '}
                              <span className={limitReached ? 'text-rose-600 font-extrabold' : 'text-[#0F3460] font-bold'}>
                                {usedThisMonth}/{MAX_REQUESTS_PER_MONTH} used ({currentMonth})
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400">
                            No request yet · <span className="font-mono font-semibold text-slate-500">0/{MAX_REQUESTS_PER_MONTH} this month</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                        {limitReached ? (
                          <span
                            title={`Monthly limit reached (${MAX_REQUESTS_PER_MONTH}/${MAX_REQUESTS_PER_MONTH}) for ${activeUserName} in ${currentMonth}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-500 border border-slate-200 text-[11px] font-extrabold cursor-not-allowed"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Limit Reached (2/2)</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => openConfirmPurchaseRequest(it)}
                            className="px-3.5 py-1.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer disabled:opacity-60"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>
                              {isSubmitting
                                ? 'Submitting...'
                                : usedThisMonth === 1
                                  ? 'Purchase Request (1/2)'
                                  : 'Purchase Request'}
                            </span>
                          </button>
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

      {/* =====================================================================
          2. PURCHASE REQUEST LOGS SECTION (LIVE APPROVAL STATUS + EDIT)
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-5 py-4 sm:px-6 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-black text-slate-900">Purchase Request Logs</h3>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-slate-700">
                  {filteredLogs.length} Entries
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Track submission dates, requested quantities, authorizing personnel, and live Purchase Manager approval statuses. You can edit requests submitted from your account.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 border border-slate-200">
              {[
                { id: 'ALL', label: 'All Logs' },
                { id: 'MINE', label: 'My Account' },
                { id: 'THIS_MONTH', label: currentMonth }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLogScope(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    logScope === opt.id ? 'bg-[#0F3460] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search logs..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#0F3460] focus:outline-none pl-8 pr-3 py-1.5 text-xs font-semibold text-slate-900"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-3 px-4 sm:px-5 whitespace-nowrap">Request ID</th>
                <th className="py-3 px-3 whitespace-nowrap">Date</th>
                <th className="py-3 px-3 min-w-[190px]">Item Name</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Requested Qty</th>
                <th className="py-3 px-3 whitespace-nowrap">Authorizing Personnel</th>
                <th className="py-3 px-3 whitespace-nowrap">Approval Status</th>
                <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center text-xs font-semibold text-slate-400">
                    No packing purchase requests recorded yet. Click "Purchase Request" on any critical or low stock item above to log one.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const isCrit = log.stock_status === 'Critical';
                  const badge = getPrStatusBadge(log.status);
                  const StatusIcon = badge.Icon;
                  const canEdit = log.requested_by_id === activeUserId || isAdminOrProc;

                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 sm:px-5 font-mono font-bold text-[#0F3460] whitespace-nowrap">
                        <div>{log.id}</div>
                        <div className="text-[10px] text-slate-400 font-semibold">
                          Quota {log.monthlySeq}/{MAX_REQUESTS_PER_MONTH} · {log.request_month}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5">
                          <Clock className="w-3 h-3 text-slate-400" />
                          <span>{log.request_date}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-extrabold text-slate-900">{log.item_name}</span>
                          <span
                            className={`px-1.5 py-0.2 rounded-full text-[9px] font-black border ${
                              isCrit
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {log.stock_status || 'Alert'}
                          </span>
                        </div>
                        {log.notes && (
                          <div className="text-[10px] text-slate-500 mt-0.5">{log.notes}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="font-mono font-black text-slate-900">
                          {Number(log.requested_qty || 0) > 0 ? fmtNum(log.requested_qty, 3) : '—'}{' '}
                          <span className="text-[10px] font-bold text-slate-500">{log.uom || 'NOS'}</span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          Stock: {fmtNum(log.current_qty, 3)} {log.uom || 'NOS'}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-bold text-slate-900">{log.requested_by_name}</div>
                        {log.requested_by_role && (
                          <div className="text-[10px] text-slate-400">{log.requested_by_role}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${badge.cls}`}
                        >
                          <StatusIcon className="w-3 h-3" />
                          <span>{badge.label}</span>
                        </span>
                        {log.reviewed_by_name && (
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            By {log.reviewed_by_name}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => openEditRequestModal(log)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#1D4ED8] border border-slate-200 hover:border-blue-200 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-300">—</span>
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

      {/* =====================================================================
          3. MANDATORY CONFIRM PACKING PURCHASE REQUEST MODAL (PREVENTS ACCIDENTAL ORDERS)
         ===================================================================== */}
      {confirmModal.open && confirmModal.item && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmPurchaseRequest}
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                    CONFIRMATION REQUIRED
                  </div>
                  <h3 className="text-sm font-black text-slate-900">Confirm Packing Purchase Request</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmModal((p) => ({ ...p, open: false }))}
                className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {confirmModal.error && (
              <div className="px-5 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs font-bold">
                {confirmModal.error}
              </div>
            )}

            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Packing Material</span>
                  <span className="font-black text-slate-900 text-right">{confirmModal.item.name}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Category</span>
                  <span className="font-bold text-slate-700">{confirmModal.item.category}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Current Stock</span>
                  <span className="font-mono font-bold text-slate-800">
                    {fmtNum(confirmModal.item.stock, 3)} {confirmModal.item.uom || 'NOS'} ({confirmModal.item.status})
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Authorizing Account</span>
                  <span className="font-bold text-slate-800">
                    {activeUserName} ({activeUserId})
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Monthly Quota After Confirm</span>
                  <span className="font-mono font-black text-[#0F3460]">
                    {confirmModal.usedThisMonth + 1}/{MAX_REQUESTS_PER_MONTH} ({currentMonth})
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Requested Quantity ({confirmModal.item.uom || 'NOS'}) *
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  value={confirmModal.requested_qty}
                  onChange={(e) => setConfirmModal((p) => ({ ...p, requested_qty: e.target.value, error: '' }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono font-black text-slate-900 focus:border-[#0F3460] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Notes / Urgency Remarks (Optional)</label>
                <textarea
                  rows={2}
                  value={confirmModal.notes}
                  onChange={(e) => setConfirmModal((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Optional procurement note for the Purchase Manager..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-[#0F3460] focus:outline-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500">
                Status will start as <strong>Pending</strong> for Purchase Manager review.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmModal((p) => ({ ...p, open: false }))}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingItem === confirmModal.item.name}
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{submittingItem === confirmModal.item.name ? 'Confirming...' : 'Confirm'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          4. EDIT PACKING PURCHASE REQUEST MODAL
         ===================================================================== */}
      {editModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditedRequest}
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-[#0F3460]">
                  EDIT PACKING PURCHASE REQUEST • {editModal.id}
                </div>
                <h3 className="text-sm font-black text-slate-900 mt-0.5">Modify Requested Item &amp; Quantity</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditModal((p) => ({ ...p, open: false }))}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editModal.error && (
              <div className="px-5 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs font-bold">
                {editModal.error}
              </div>
            )}

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Packing Material Item *</label>
                <select
                  value={editModal.item_name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    const matched = allPackByName.get(nextName);
                    setEditModal((p) => ({
                      ...p,
                      item_name: nextName,
                      category: matched?.category || p.category || 'Packing Material',
                      uom: matched?.uom || p.uom || 'NOS',
                      current_qty: Number(matched ? matched.stock : p.current_qty || 0),
                      stock_status: matched?.status || p.stock_status || 'Critical',
                      error: ''
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                >
                  {editableItemOptions.map((opt) => (
                    <option key={opt.name} value={opt.name}>
                      [{opt.category}] {opt.name} ({opt.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Requested Quantity ({editModal.uom}) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    required
                    value={editModal.requested_qty}
                    onChange={(e) => setEditModal((p) => ({ ...p, requested_qty: e.target.value, error: '' }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono font-black text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Current Stock</label>
                  <div className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono font-bold text-slate-700">
                    {fmtNum(editModal.current_qty, 3)} {editModal.uom}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Remarks / Notes</label>
                <textarea
                  rows={2}
                  value={editModal.notes}
                  onChange={(e) => setEditModal((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Optional procurement notes or urgency reason..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditModal((p) => ({ ...p, open: false }))}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editModal.saving}
                className="px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{editModal.saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default PackingMaterialsReorderView;
