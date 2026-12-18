import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  Search,
  Lock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Clock,
  FlaskConical,
  Package,
  UserCheck,
  FilePlus2,
  X,
  Save,
  Sparkles,
  Layers
} from 'lucide-react';
import { apiUrl, subscribeErpEvents } from '../utils/apiClient.js';
import { canManageExtraMaterialIssue } from '../utils/productionPlannerRbac.js';
import {
  NEGATIVE_STOCK_ERROR,
  NEGATIVE_STOCK_FIELD_ERROR,
  STOCK_STEP,
  validateAggregateDeductions
} from '../utils/stockValidation.js';
import { normKey } from '../utils/erpSmartEngine.js';

const nowTimestampStr = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const fmtNum = (n, dec = 2) => {
  const v = Number(n || 0);
  if (!Number.isFinite(v)) return '0';
  return v.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(v) ? 0 : Math.min(2, dec),
    maximumFractionDigits: dec
  });
};

/**
 * Dynamic Voucher Material Breakdown Component
 * Surfaces:
 *   1. Standard Formula / Planned Quantities
 *   2. Extra Issued Materials (clearly flagged with amber badge + detailed log with reason, issuer & timestamp)
 *   3. Total Consumed (Standard + Extra)
 * Works identically for both Production Vouchers (chemicals) and Packing Journals (packing materials).
 */
export function VoucherMaterialConsumptionBreakdown({
  voucherType = 'production', // 'production' | 'packing'
  standardLines = [],
  extraIssues = [],
  varianceBreakdown = null
}) {
  const isPacking = voucherType === 'packing';
  const defaultUom = isPacking ? 'NOS' : 'KG';
  const extras = Array.isArray(extraIssues) ? extraIssues : [];

  const breakdownRows = useMemo(() => {
    if (Array.isArray(varianceBreakdown) && varianceBreakdown.length > 0) {
      return varianceBreakdown;
    }
    const map = new Map();
    const order = [];
    const ensure = (name, uom) => {
      const k = normKey(name);
      if (!k) return null;
      if (!map.has(k)) {
        map.set(k, {
          material: String(name || '').trim(),
          uom: String(uom || defaultUom).trim() || defaultUom,
          standard_qty: 0,
          extra_qty: 0,
          total_consumed: 0
        });
        order.push(k);
      }
      return map.get(k);
    };
    for (const l of Array.isArray(standardLines) ? standardLines : []) {
      const e = ensure(l?.material || l?.name, l?.uom || defaultUom);
      if (e) e.standard_qty = +(e.standard_qty + Number(l?.qty || 0)).toFixed(4);
    }
    for (const ex of extras) {
      for (const it of Array.isArray(ex?.items) ? ex.items : []) {
        const e = ensure(it?.material || it?.name, it?.uom || defaultUom);
        if (e) e.extra_qty = +(e.extra_qty + Number(it?.qty || 0)).toFixed(4);
      }
    }
    return order.map((k) => {
      const e = map.get(k);
      e.total_consumed = +(e.standard_qty + e.extra_qty).toFixed(4);
      return e;
    });
  }, [varianceBreakdown, standardLines, extras, defaultUom]);

  const hasExtras = extras.length > 0 || breakdownRows.some((r) => Number(r.extra_qty || 0) > 0);

  return (
    <div className="space-y-3">
      {/* Consolidated Variance Table: Standard Planned vs Extra Issued vs Total Consumed */}
      <div className="rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            {isPacking ? (
              <Package className="w-3.5 h-3.5 text-teal-600" />
            ) : (
              <FlaskConical className="w-3.5 h-3.5 text-indigo-600" />
            )}
            <span>
              {isPacking
                ? 'Packing Materials Consumption — Standard vs. Extra Issued'
                : 'Raw Materials Consumption — Standard Formula vs. Extra Issued'}
            </span>
          </div>
          {hasExtras ? (
            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase">
              +{extras.length} Extra Issued {extras.length === 1 ? 'Entry' : 'Entries'}
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
              Standard Allocation (0 Extra Issued)
            </span>
          )}
        </div>

        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50/70 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200">
            <tr>
              <th className="py-2 px-3">#</th>
              <th className="py-2 px-3">
                {isPacking ? 'Packing Material' : 'Raw Material / Chemical'}
              </th>
              <th className="py-2 px-3 text-right">Standard Planned</th>
              <th className="py-2 px-3 text-right">Extra Issued</th>
              <th className="py-2 px-3 text-right">Total Consumed</th>
              <th className="py-2 px-3">UOM</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {breakdownRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-4 px-3 text-center text-slate-400 italic">
                  No material lines recorded.
                </td>
              </tr>
            ) : (
              breakdownRows.map((row, idx) => {
                const isExtraOnly = Number(row.standard_qty || 0) <= 0 && Number(row.extra_qty || 0) > 0;
                const rowHasExtra = Number(row.extra_qty || 0) > 0;
                return (
                  <tr key={idx} className={rowHasExtra ? 'bg-amber-50/35' : ''}>
                    <td className="py-2 px-3 font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-2 px-3 font-semibold text-slate-800">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{row.material}</span>
                        {isExtraOnly && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[9px] font-black uppercase">
                            Extra Only
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-700">
                      {Number(row.standard_qty || 0) > 0 ? fmtNum(row.standard_qty) : '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {rowHasExtra ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 font-black">
                          +{fmtNum(row.extra_qty)}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-black text-slate-900">
                      {fmtNum(row.total_consumed)}
                    </td>
                    <td className="py-2 px-3 text-slate-600">{row.uom}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Detailed Extra Issued Audit Breakdown (Shown whenever Extra Issued records exist for this batch/packing run) */}
      {extras.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50/80 via-white to-orange-50/30 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-200/70">
            <div className="text-[11px] font-black text-amber-950 flex items-center gap-1.5">
              <FilePlus2 className="w-3.5 h-3.5 text-amber-600" />
              <span>Extra Issued Materials Log ({extras.length})</span>
            </div>
            <span className="text-[10px] font-bold text-amber-800">
              Deducted from {isPacking ? 'Packing Materials' : 'Chemicals'} Godown Stock
            </span>
          </div>

          <div className="space-y-2">
            {extras.map((ex) => (
              <div
                key={ex.id}
                className="rounded-lg border border-amber-200/70 bg-white px-3 py-2.5 text-[11px] space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-amber-600 text-white font-mono text-[10px] font-black">
                      {ex.issue_no}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase">
                      Extra Issued
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-slate-600">
                      <Clock className="w-3 h-3 text-amber-600" />
                      {ex.issued_at}
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1 text-slate-700">
                    <UserCheck className="w-3 h-3 text-indigo-600" />
                    <strong className="font-bold text-slate-900">{ex.issued_by_name}</strong>
                    <span className="text-[10px] text-slate-500">({ex.issued_by_role})</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(ex.items || []).map((it, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-950 font-semibold text-[11px]"
                    >
                      {it.material}: <strong className="font-mono ml-1">+{fmtNum(it.qty)} {it.uom}</strong>
                    </span>
                  ))}
                </div>

                {ex.reason && (
                  <div className="text-[11px] text-slate-600 italic">
                    <strong className="not-italic text-slate-800">Reason:</strong> {ex.reason}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Extra Issued Materials Section / Tab for Chemical Inventory & Packing Inventory
 * - Strictly writable ONLY by Chemical Manager / In-Charge (chemical) and Packing Manager / In-Charge (packing)
 * - Read-only view for all other authorized viewers (Production Planner, Admin, etc.)
 * - Atomically syncs with godown_ops stock ledger + real-time SSE updates
 */
export function ExtraIssuedMaterialsSection({
  moduleType = 'chemical', // 'chemical' | 'packing'
  stockItems = [],          // [{ name, closing / balance, uom / unit, category }]
  productionVouchers = [],
  packingJournals = [],
  initialExtraIssues = [],
  currentUser,
  onRefresh
}) {
  const isPacking = moduleType === 'packing';
  const defaultUom = isPacking ? 'NOS' : 'KG';
  const canManage = canManageExtraMaterialIssue(currentUser, moduleType);

  const [extraIssues, setExtraIssues] = useState(() =>
    (Array.isArray(initialExtraIssues) ? initialExtraIssues : []).filter((e) => e.module_type === moduleType)
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState(null);
  const [formError, setFormError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Form state
  const [editingId, setEditingId] = useState(null);
  const [editingUpdatedAt, setEditingUpdatedAt] = useState('');
  const [selectedRefKey, setSelectedRefKey] = useState('');
  const [customBatchNo, setCustomBatchNo] = useState('');
  const [issuedAt, setIssuedAt] = useState(nowTimestampStr);
  const [reason, setReason] = useState('');
  const [rows, setRows] = useState([{ material: '', qty: '', uom: defaultUom }]);

  const actorHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      'x-actor-user-id': String(currentUser?.id || ''),
      'x-actor-name': String(currentUser?.full_name || ''),
      'x-actor-role': String(currentUser?.role_title || '')
    }),
    [currentUser?.id, currentUser?.full_name, currentUser?.role_title]
  );

  // Normalized stock lookup (name -> { name, balance, uom })
  const normalizedStockList = useMemo(() => {
    return (Array.isArray(stockItems) ? stockItems : [])
      .map((item) => ({
        name: String(item?.name || item?.n || '').trim(),
        balance: Number(item?.closing ?? item?.balance ?? item?.stock ?? 0),
        uom: String(item?.uom || item?.unit || item?.u || defaultUom).trim() || defaultUom,
        category: String(item?.category || item?.c || '').trim()
      }))
      .filter((item) => item.name)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [stockItems, defaultUom]);

  const stockBalanceMap = useMemo(() => {
    const map = new Map();
    for (const s of normalizedStockList) {
      map.set(normKey(s.name), s);
    }
    return map;
  }, [normalizedStockList]);

  // Selectable Batch / Packing Runs
  const runOptions = useMemo(() => {
    if (!isPacking) {
      return (Array.isArray(productionVouchers) ? productionVouchers : []).map((v) => ({
        key: `pv:${v.id}`,
        reference_id: v.id,
        reference_no: v.voucher_no || '',
        batch_no: v.batch_no || '',
        packing_no: '',
        finished_product: v.finished_product || '',
        date: v.voucher_date || '',
        status: v.is_completed ? 'Finished' : 'Active Issued',
        label: `${v.batch_no} · ${v.voucher_no} — ${v.finished_product} (${v.voucher_date})`
      }));
    }
    const opts = [];
    const seenKeys = new Set();
    for (const j of Array.isArray(packingJournals) ? packingJournals : []) {
      const k = `pj:${j.id}`;
      seenKeys.add(k);
      opts.push({
        key: k,
        reference_id: j.id,
        reference_no: j.journal_no || '',
        batch_no: j.batch_no || '',
        packing_no: j.journal_no || '',
        finished_product: j.finished_product || '',
        date: j.packing_date || '',
        status: j.is_confirmed ? 'Confirmed' : 'Active Packing',
        label: `${j.journal_no} · Batch ${j.batch_no} — ${j.finished_product} (${j.packing_date})`
      });
    }
    // Also allow selecting a Production Batch that hasn't had a Packing Journal created yet
    for (const v of Array.isArray(productionVouchers) ? productionVouchers : []) {
      const k = `pv-batch:${v.batch_no}`;
      if (seenKeys.has(k)) continue;
      seenKeys.add(k);
      opts.push({
        key: k,
        reference_id: '',
        reference_no: v.voucher_no || '',
        batch_no: v.batch_no || '',
        packing_no: '',
        finished_product: v.finished_product || '',
        date: v.voucher_date || '',
        status: v.is_completed ? 'Batch Finished' : 'Batch Active',
        label: `Batch ${v.batch_no} (${v.voucher_no}) — ${v.finished_product} (${v.voucher_date})`
      });
    }
    return opts;
  }, [isPacking, productionVouchers, packingJournals]);

  const fetchExtraIssues = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch(apiUrl(`/api/extra-issues?module_type=${encodeURIComponent(moduleType)}`), {
          cache: 'no-store',
          headers: actorHeaders
        });
        const json = await res.json();
        if (res.ok && json.success) {
          setExtraIssues(Array.isArray(json.extraIssues) ? json.extraIssues : []);
        }
      } catch {
        // fallback gracefully
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [moduleType, actorHeaders]
  );

  useEffect(() => {
    fetchExtraIssues(false);
    return subscribeErpEvents((payload) => {
      if (payload?.domain === 'extra_material_issue' || payload?.domain === 'production-planner') {
        fetchExtraIssues(true);
      }
    });
  }, [fetchExtraIssues]);

  const showBanner = (ok, text) => {
    setBanner({ ok, text });
    setTimeout(() => setBanner(null), 6000);
  };

  const resetForm = () => {
    setEditingId(null);
    setSelectedRefKey(runOptions[0]?.key || '');
    setCustomBatchNo('');
    setIssuedAt(nowTimestampStr());
    setReason('');
    setRows([{ material: normalizedStockList[0]?.name || '', qty: '', uom: normalizedStockList[0]?.uom || defaultUom }]);
    setFormError('');
  };

  useEffect(() => {
    if (!editingId && !selectedRefKey && runOptions.length > 0) {
      setSelectedRefKey(runOptions[0].key);
    }
  }, [runOptions, editingId, selectedRefKey]);

  // Real-time client-side stock validation (accounts for prior qty when editing)
  const editingOriginal = useMemo(
    () => (editingId ? extraIssues.find((e) => e.id === editingId) || null : null),
    [editingId, extraIssues]
  );

  // Stock this voucher is already holding, released back when it is edited.
  const restoredMap = useMemo(() => {
    const map = new Map();
    for (const it of editingOriginal?.items || []) {
      const k = normKey(it.material);
      map.set(k, (map.get(k) || 0) + Number(it.qty || 0));
    }
    return map;
  }, [editingOriginal]);

  // Availability a given row may draw on, used by both the inline row warning and the
  // aggregate submit guard so the two can never disagree.
  const effectiveAvailable = useCallback(
    (material) => {
      const k = normKey(material);
      return Number(stockBalanceMap.get(k)?.balance ?? 0) + Number(restoredMap.get(k) || 0);
    },
    [stockBalanceMap, restoredMap]
  );

  const stockValidation = useMemo(() => {
    // validateAggregateDeductions takes ONE array of { key, label, available, requested }.
    // This used to pass { material, qty } plus a resolver callback, so every entry was
    // skipped for having no `requested` and the guard silently reported valid for any
    // quantity. Only the server was actually blocking over-issues.
    const entries = rows
      .map((r) => {
        const material = String(r.material || '').trim();
        return {
          key: normKey(material),
          label: material,
          // When editing, the quantities already issued by this voucher are released
          // back before the new ones are checked.
          available: effectiveAvailable(material),
          requested: Number(r.qty || 0)
        };
      })
      .filter((r) => r.label && Number.isFinite(r.requested) && r.requested > 0);
    if (entries.length === 0) return { valid: true, violations: [] };
    return validateAggregateDeductions(entries);
  }, [rows, effectiveAvailable]);

  const handleRowChange = (idx, field, val) => {
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (field === 'material') {
          const found = stockBalanceMap.get(normKey(val));
          return { ...row, material: val, uom: found?.uom || row.uom || defaultUom };
        }
        return { ...row, [field]: val };
      })
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canManage) return;
    setFormError('');

    const selectedOpt = runOptions.find((o) => o.key === selectedRefKey) || null;
    const batchNo = selectedOpt ? selectedOpt.batch_no : customBatchNo.trim().toUpperCase();
    const packingNo = selectedOpt ? selectedOpt.packing_no : '';
    const referenceId = selectedOpt ? selectedOpt.reference_id : '';
    const referenceNo = selectedOpt ? selectedOpt.reference_no : '';
    const finishedProduct = selectedOpt ? selectedOpt.finished_product : '';

    if (!batchNo && !packingNo) {
      setFormError(
        isPacking
          ? 'Please select an active Packing / Batch Number or enter a Batch Number.'
          : 'Please select an active Production Batch Number or enter a Batch Number.'
      );
      return;
    }

    const cleanedItems = rows
      .map((r) => ({
        material: String(r.material || '').trim(),
        qty: Number(r.qty || 0),
        uom: String(r.uom || defaultUom).trim() || defaultUom
      }))
      .filter((r) => r.material && Number.isFinite(r.qty) && r.qty > 0);

    if (cleanedItems.length === 0) {
      setFormError('Please add at least one material with a positive Extra Issued quantity.');
      return;
    }

    if (!stockValidation.valid) {
      setFormError(NEGATIVE_STOCK_ERROR);
      return;
    }

    setSaving(true);
    try {
      const url = editingId ? `/api/extra-issues/${encodeURIComponent(editingId)}` : '/api/extra-issues';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(apiUrl(url), {
        method,
        headers: actorHeaders,
        body: JSON.stringify({
          module_type: moduleType,
          reference_id: referenceId,
          reference_no: referenceNo,
          batch_no: batchNo,
          packing_no: packingNo,
          finished_product: finishedProduct,
          items: cleanedItems,
          reason: reason.trim(),
          issued_at: issuedAt.trim() || nowTimestampStr(),
          ...(editingId && editingUpdatedAt ? { expected_updated_at: editingUpdatedAt } : {})
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setFormError(json.error || 'Could not save Extra Issued record.');
        return;
      }

      showBanner(
        true,
        editingId
          ? `Updated Extra Issued ${json.extraIssue?.issue_no} for Batch ${json.extraIssue?.batch_no} — inventory stock re-synced.`
          : `Recorded Extra Issued ${json.extraIssue?.issue_no} for ${json.extraIssue?.packing_no ? `${json.extraIssue.packing_no} / ` : ''}Batch ${json.extraIssue?.batch_no} — stock deducted & synced to vouchers.`
      );
      resetForm();
      await fetchExtraIssues(false);
      if (onRefresh) await onRefresh();
    } catch (err) {
      setFormError(err?.message || 'Network error while saving Extra Issued entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (entry) => {
    if (!canManage) return;
    setEditingId(entry.id);
    setEditingUpdatedAt(entry.updated_at || '');
    const matchOpt = runOptions.find(
      (o) =>
        (entry.reference_id && o.reference_id === entry.reference_id) ||
        (entry.packing_no && o.packing_no && o.packing_no.toLowerCase() === entry.packing_no.toLowerCase()) ||
        (entry.batch_no && o.batch_no.toLowerCase() === entry.batch_no.toLowerCase())
    );
    if (matchOpt) {
      setSelectedRefKey(matchOpt.key);
      setCustomBatchNo('');
    } else {
      setSelectedRefKey('__custom__');
      setCustomBatchNo(entry.batch_no || entry.packing_no || '');
    }
    setIssuedAt(entry.issued_at || nowTimestampStr());
    setReason(entry.reason || '');
    setRows(
      (entry.items || []).length > 0
        ? entry.items.map((it) => ({ material: it.material, qty: String(it.qty), uom: it.uom || defaultUom }))
        : [{ material: normalizedStockList[0]?.name || '', qty: '', uom: defaultUom }]
    );
    setFormError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (entry) => {
    if (!canManage) return;
    if (
      !window.confirm(
        `Delete Extra Issued ${entry.issue_no} (Batch ${entry.batch_no})? This will restore all deducted stock balances.`
      )
    ) {
      return;
    }
    try {
      const res = await fetch(apiUrl(`/api/extra-issues/${encodeURIComponent(entry.id)}`), {
        method: 'DELETE',
        headers: actorHeaders
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        showBanner(false, json.error || 'Could not delete Extra Issued record.');
        return;
      }
      showBanner(true, `Deleted Extra Issued ${entry.issue_no} and restored inventory stock.`);
      if (editingId === entry.id) resetForm();
      await fetchExtraIssues(false);
      if (onRefresh) await onRefresh();
    } catch (err) {
      showBanner(false, err?.message || 'Network error while deleting record.');
    }
  };

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return extraIssues;
    return extraIssues.filter((ex) => {
      const inItems = (ex.items || []).some((it) => String(it.material || '').toLowerCase().includes(q));
      return (
        inItems ||
        String(ex.issue_no || '').toLowerCase().includes(q) ||
        String(ex.batch_no || '').toLowerCase().includes(q) ||
        String(ex.packing_no || '').toLowerCase().includes(q) ||
        String(ex.finished_product || '').toLowerCase().includes(q) ||
        String(ex.reason || '').toLowerCase().includes(q) ||
        String(ex.issued_by_name || '').toLowerCase().includes(q)
      );
    });
  }, [extraIssues, searchQuery]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div
        className={`rounded-2xl border p-4 md:p-5 shadow-xs ${
          isPacking
            ? 'border-teal-200/80 bg-gradient-to-r from-teal-50/90 via-white to-amber-50/40'
            : 'border-indigo-200/80 bg-gradient-to-r from-indigo-50/90 via-white to-amber-50/40'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`p-2.5 rounded-xl text-white shadow-sm shrink-0 ${
                isPacking ? 'bg-teal-600' : 'bg-indigo-600'
              }`}
            >
              <FilePlus2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base md:text-lg font-black text-slate-900">
                  {isPacking ? 'Extra Issued — Packing Materials' : 'Extra Issued — Chemical Raw Materials'}
                </h2>
                {canManage ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-black uppercase">
                    Authorized Custodian
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-900 text-amber-300 text-[10px] font-black uppercase">
                    <Lock className="w-3 h-3" /> Read-Only Access
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {isPacking
                  ? 'Record additional packing materials issued beyond standard BOM allocations for an active Packing or Batch run. Automatically deducts from Packing Godown stock and updates Packing Issue Vouchers.'
                  : 'Record additional chemicals issued beyond standard formula quantities for an active Production Batch. Automatically deducts from Chemical Godown stock and updates Production Issue Vouchers.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => fetchExtraIssues(false)}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer self-start md:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold flex items-center justify-between gap-2 ${
            banner.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            {banner.text}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="p-0.5 hover:opacity-75 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Entry Form (STRICTLY Chemical Manager/In-Charge OR Packing Manager/In-Charge) */}
      {canManage ? (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Sparkles className={`w-4 h-4 ${isPacking ? 'text-teal-600' : 'text-indigo-600'}`} />
              <h3 className="text-sm font-black text-slate-900">
                {editingId ? 'Edit Extra Issued Record' : 'Record New Extra Issued Entry'}
              </h3>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Cancel Edit
              </button>
            )}
          </div>

          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Row 1: Linked Batch / Packing Run + Timestamp */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                {isPacking ? 'Select Active / Existing Packing No. or Batch No. *' : 'Select Active / Existing Batch Number *'}
              </label>
              <select
                value={selectedRefKey}
                onChange={(e) => setSelectedRefKey(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {runOptions.length === 0 && (
                  <option value="__custom__">No vouchers issued yet — enter Batch No. manually</option>
                )}
                {runOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    [{opt.status}] {opt.label}
                  </option>
                ))}
                <option value="__custom__">Other / Manual Batch Number…</option>
              </select>

              {(selectedRefKey === '__custom__' || runOptions.length === 0) && (
                <input
                  type="text"
                  value={customBatchNo}
                  onChange={(e) => setCustomBatchNo(e.target.value)}
                  placeholder="Enter Batch Number (e.g., BCH-20261211-101)"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                Issue Timestamp (YYYY-MM-DD HH:MM:SS) *
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={issuedAt}
                  onChange={(e) => setIssuedAt(e.target.value)}
                  placeholder="YYYY-MM-DD HH:MM:SS"
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3 py-2.5 text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  onClick={() => setIssuedAt(nowTimestampStr())}
                  className="px-2.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer shrink-0"
                  title="Set to current timestamp"
                >
                  Now
                </button>
              </div>
            </div>
          </div>

          {/* Row 2: Multi-item Material Lines */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                {isPacking ? 'Extra Packing Materials Issued *' : 'Extra Chemicals Issued *'}
              </label>
              <button
                type="button"
                onClick={() =>
                  setRows((prev) => [
                    ...prev,
                    { material: normalizedStockList[0]?.name || '', qty: '', uom: normalizedStockList[0]?.uom || defaultUom }
                  ])
                }
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer border ${
                  isPacking
                    ? 'bg-teal-50 hover:bg-teal-100 text-teal-700 border-teal-200'
                    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                }`}
              >
                <Plus className="w-3.5 h-3.5" /> Add Material Row
              </button>
            </div>

            <div className="space-y-2">
              {rows.map((row, idx) => {
                const avail = effectiveAvailable(row.material);
                const requested = Number(row.qty || 0);
                const overStock = Boolean(row.material) && requested > avail;
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80"
                  >
                    <div className="sm:col-span-6">
                      <select
                        value={row.material}
                        onChange={(e) => handleRowChange(idx, 'material', e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 focus:outline-none"
                      >
                        <option value="">Select {isPacking ? 'Packing Material' : 'Chemical'}…</option>
                        {normalizedStockList.map((s) => (
                          <option key={s.name} value={s.name}>
                            {s.name} (Stock: {fmtNum(s.balance)} {s.uom})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="number"
                        step={STOCK_STEP}
                        min={STOCK_STEP}
                        max={row.material ? avail : undefined}
                        value={row.qty}
                        onChange={(e) => handleRowChange(idx, 'qty', e.target.value)}
                        placeholder="Extra Qty"
                        aria-label={`Extra quantity to issue${row.material ? ` for ${row.material}` : ''}`}
                        aria-invalid={overStock || undefined}
                        aria-describedby={overStock ? `extra-issue-qty-error-${idx}` : undefined}
                        className={`w-full rounded-lg border px-2.5 py-2 text-xs font-mono font-bold focus:outline-none ${
                          overStock
                            ? 'border-rose-400 bg-rose-50 text-rose-800'
                            : 'border-slate-200 bg-white text-slate-900'
                        }`}
                      />
                      {overStock && (
                        <p
                          id={`extra-issue-qty-error-${idx}`}
                          role="alert"
                          className="mt-1 text-[10px] font-bold text-rose-700 leading-snug"
                        >
                          {NEGATIVE_STOCK_FIELD_ERROR} — {fmtNum(avail)} available
                        </p>
                      )}
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="text"
                        value={row.uom}
                        onChange={(e) => handleRowChange(idx, 'uom', e.target.value)}
                        placeholder="UOM"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={rows.length === 1}
                        onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                        title="Remove row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {!stockValidation.valid && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {NEGATIVE_STOCK_ERROR} (
                  {stockValidation.violations
                    .map((v) => `${v.sku}: available ${fmtNum(v.available)}, requested ${fmtNum(v.requested)}`)
                    .join('; ')}
                  )
                </span>
              </div>
            )}
          </div>

          {/* Row 3: Reason / Remark + Submit */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end pt-1">
            <div className="lg:col-span-9">
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                Reason / Remark (Optional)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  isPacking
                    ? 'e.g., Damaged bottle caps replacement, extra shrink sleeve wastage, re-labelling'
                    : 'e.g., Viscosity correction, pH balancing top-up, drum spillage replacement'
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div className="lg:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={saving || !stockValidation.valid}
                className={`w-full px-4 py-2.5 rounded-xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50 ${
                  isPacking ? 'bg-teal-600 hover:bg-teal-700' : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Syncing Stock…' : editingId ? 'Update Extra Issued' : 'Issue Extra Material'}</span>
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            <strong>View-Only Mode:</strong> Creating or editing Extra Issued {isPacking ? 'packing' : 'chemical'} records
            is restricted strictly to the{' '}
            <strong>{isPacking ? 'Packing Manager / Packing In-Charge' : 'Chemical Manager / Chemical In-Charge'}</strong>.
          </span>
        </div>
      )}

      {/* Extra Issued Register Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Layers className={`w-4 h-4 ${isPacking ? 'text-teal-600' : 'text-indigo-600'}`} />
            <h3 className="text-sm font-black text-slate-900">Extra Issued Register</h3>
            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black">
              {filteredIssues.length} {filteredIssues.length === 1 ? 'Record' : 'Records'}
            </span>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search issue no, batch, material, reason…"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none"
            />
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <div className="p-10 text-center">
            <FilePlus2 className="w-9 h-9 text-slate-300 mx-auto mb-2" />
            <div className="text-sm font-bold text-slate-700">No Extra Issued records found</div>
            <p className="text-xs text-slate-500 mt-1">
              {canManage
                ? 'Use the form above to issue extra materials for any active batch or packing run.'
                : 'No extra materials have been issued beyond standard allocations yet.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Issue No &amp; Timestamp</th>
                  <th className="py-3 px-4">{isPacking ? 'Packing / Batch No' : 'Linked Batch No'}</th>
                  <th className="py-3 px-4">Extra Materials Issued</th>
                  <th className="py-3 px-4">Reason / Remark</th>
                  <th className="py-3 px-4">Issued By</th>
                  {canManage && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredIssues.map((ex) => (
                  <tr key={ex.id} className="hover:bg-amber-50/30 transition-colors">
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <div className="font-mono font-black text-amber-800">{ex.issue_no}</div>
                      <div className="font-mono text-[11px] text-slate-500 mt-0.5">{ex.issued_at}</div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="flex flex-wrap items-center gap-1">
                        {ex.packing_no && (
                          <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 font-mono font-bold text-[11px]">
                            {ex.packing_no}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono font-bold text-[11px]">
                          {ex.batch_no}
                        </span>
                      </div>
                      {ex.finished_product && (
                        <div className="text-[11px] text-slate-600 font-semibold mt-1">{ex.finished_product}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="flex flex-wrap gap-1">
                        {(ex.items || []).map((it, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-950 text-[11px] font-semibold"
                          >
                            {it.material}: <strong className="font-mono ml-1">+{fmtNum(it.qty)} {it.uom}</strong>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top max-w-[240px] text-slate-600">
                      {ex.reason || <span className="text-slate-400 italic">—</span>}
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <div className="font-bold text-slate-900">{ex.issued_by_name}</div>
                      <div className="text-[10px] text-slate-500">{ex.issued_by_role}</div>
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEdit(ex)}
                            className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                            title="Edit Extra Issued Record"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(ex)}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                            title="Delete & Restore Stock"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
