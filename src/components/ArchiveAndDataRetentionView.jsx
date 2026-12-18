// =============================================================================
// NYGRA ERP — Data & Archive (Super Admin only)
//
//  * Storage health: live database size, threshold warning, biggest tables
//  * Year-end close: closing stock becomes opening stock, older history moves
//    into a separate archive database (preview first, typed confirmation, and
//    an automatic verified backup before anything is touched)
//  * Archive browser: read-only view of archived history with filters, search
//    and CSV/Excel export. The archive is opened read-only by the server, so
//    history can never be edited from the app.
// =============================================================================
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Database, HardDrive, Archive, AlertTriangle, CheckCircle2, Search, Download,
  RefreshCw, Calendar, Eye, Lock, ChevronLeft, ChevronRight, Loader2, ShieldCheck
} from 'lucide-react';
import { apiUrl } from '../utils/apiClient.js';

const fmtBytes = (b) => {
  const n = Number(b || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
};

const num = (v) => (typeof v === 'number' ? v.toLocaleString() : v ?? '—');

const LEVEL_STYLE = {
  ok: { ring: 'border-emerald-200 dark:border-emerald-800/60', bg: 'bg-emerald-50 dark:bg-emerald-950/30', text: 'text-emerald-700 dark:text-emerald-300', Icon: CheckCircle2 },
  warning: { ring: 'border-amber-300 dark:border-amber-800/60', bg: 'bg-amber-50 dark:bg-amber-950/30', text: 'text-amber-800 dark:text-amber-300', Icon: AlertTriangle },
  critical: { ring: 'border-rose-300 dark:border-rose-800/60', bg: 'bg-rose-50 dark:bg-rose-950/30', text: 'text-rose-800 dark:text-rose-300', Icon: AlertTriangle }
};

export default function ArchiveAndDataRetentionView() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // --- year-end close state ---
  const [cutoff, setCutoff] = useState('');
  const [label, setLabel] = useState('');
  const [includeAudit, setIncludeAudit] = useState(false);
  const [plan, setPlan] = useState(null);
  const [planning, setPlanning] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState(null);

  // --- browser state ---
  const [activeFile, setActiveFile] = useState('');
  const [activeTable, setActiveTable] = useState('');
  const [filters, setFilters] = useState({ from: '', to: '', item: '', location: '', module: '', search: '' });
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState(null);
  const [loadingRows, setLoadingRows] = useState(false);
  const PAGE = 50;

  const json = useCallback(async (path, init) => {
    const res = await fetch(apiUrl(path), {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) }
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`);
    return body;
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await json('/api/archive/overview');
      setOverview(res);
      setActiveFile((prev) => prev || res?.archives?.[0]?.file || '');
    } catch (err) {
      setError(err.message || 'Could not read storage information.');
    } finally {
      setLoading(false);
    }
  }, [json]);

  useEffect(() => { loadOverview(); }, [loadOverview]);

  const selectedArchive = useMemo(
    () => (overview?.archives || []).find((a) => a.file === activeFile) || null,
    [overview, activeFile]
  );

  const archiveTables = selectedArchive?.tables;
  useEffect(() => {
    if (!archiveTables) return;
    if (!archiveTables.includes(activeTable)) {
      setActiveTable(archiveTables[0] || '');
      setPage(0);
    }
  }, [archiveTables, activeTable]);

  const tableLabel = useCallback(
    (t) => (overview?.archivableTables || []).find((x) => x.table === t)?.label || t,
    [overview]
  );

  const queryString = useCallback((extra = {}) => {
    const p = new URLSearchParams({ table: activeTable, limit: String(PAGE), offset: String(page * PAGE) });
    for (const [k, v] of Object.entries(filters)) if (v) p.set(k, v);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    return p.toString();
  }, [activeTable, page, filters]);

  const loadRows = useCallback(async () => {
    if (!activeFile || !activeTable) { setRows(null); return; }
    setLoadingRows(true);
    try {
      const res = await json(`/api/archive/${encodeURIComponent(activeFile)}/query?${queryString()}`);
      setRows(res);
    } catch (err) {
      setRows({ error: err.message });
    } finally {
      setLoadingRows(false);
    }
  }, [activeFile, activeTable, queryString, json]);

  useEffect(() => { loadRows(); }, [loadRows]);

  const runPreview = async () => {
    setPlanning(true); setPlan(null); setRunResult(null);
    try {
      const res = await json('/api/archive/preview', {
        method: 'POST',
        body: JSON.stringify({ cutoff, includeAudit })
      });
      setPlan(res.plan);
    } catch (err) {
      setPlan({ error: err.message });
    } finally {
      setPlanning(false);
    }
  };

  const runClose = async () => {
    setRunning(true); setRunResult(null);
    try {
      const res = await json('/api/archive/run', {
        method: 'POST',
        body: JSON.stringify({
          cutoff,
          label: label.trim() || `upto-${cutoff}`,
          includeAudit,
          confirm: 'ARCHIVE'
        })
      });
      setRunResult(res);
      setConfirmText('');
      setPlan(null);
      await loadOverview();
    } catch (err) {
      setRunResult({ success: false, error: err.message });
    } finally {
      setRunning(false);
    }
  };

  const size = overview?.size;
  const lvl = LEVEL_STYLE[size?.level || 'ok'];
  const LevelIcon = lvl.Icon;
  const pct = size ? Math.min(100, (size.totalMb / Math.max(size.thresholds.criticalMb, 1)) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* ------------------------------- header ------------------------------ */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-extrabold flex items-center gap-2 text-slate-900 dark:text-white">
            <Database className="w-5 h-5 text-[#0F3460] dark:text-sky-300" />
            Data &amp; Archive
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-3xl">
            Daily entries across the three inventories make the database grow without end. A year-end close carries each
            item&apos;s closing stock forward as its new opening stock and moves older history into a separate archive file
            that stays fully readable here.
          </p>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* --------------------------- storage health -------------------------- */}
      {size && (
        <div className={`rounded-2xl border ${lvl.ring} ${lvl.bg} p-4 space-y-3`}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <LevelIcon className={`w-4 h-4 ${lvl.text}`} />
              <span className={`text-sm font-extrabold ${lvl.text}`}>{size.message}</span>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              warn {size.thresholds.warnMb} MB · limit {size.thresholds.criticalMb} MB
            </span>
          </div>

          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className={`h-full ${size.level === 'critical' ? 'bg-rose-500' : size.level === 'warning' ? 'bg-amber-500' : 'bg-emerald-500'}`}
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <Stat label="Database file" value={fmtBytes(size.mainBytes)} />
            <Stat label="Write-ahead log" value={fmtBytes(size.walBytes)} />
            <Stat label="Archives on disk" value={`${fmtBytes(size.archives.bytes)} · ${size.archives.files} file(s)`} />
            <Stat label="Backups on disk" value={`${fmtBytes(size.backups.bytes)} · ${size.backups.files} file(s)`} />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <Stat label="Stock ledger rows" value={num(size.rowCounts.godown_ops)} />
            <Stat label="Audit trail rows" value={num(size.rowCounts.audit_trail)} />
            <Stat label="Activity log rows" value={num(size.rowCounts.system_logs)} />
            <Stat label="Stock balances" value={num(size.rowCounts.stock_balances)} />
          </div>

          {size.biggestObjects?.length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer font-bold text-slate-600 dark:text-slate-300">
                What is taking the space
              </summary>
              <div className="mt-2 space-y-1">
                {size.biggestObjects.map((o) => (
                  <div key={o.name} className="flex items-center justify-between gap-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="truncate">{o.name}</span>
                    <span>{fmtBytes(o.bytes)}</span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {/* --------------------------- year-end close -------------------------- */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1321] p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Archive className="w-4 h-4 text-[#0F3460] dark:text-sky-300" />
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Year-end close</h2>
          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
            Super Admin
          </span>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 p-3 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
          <p className="flex items-start gap-1.5"><ShieldCheck className="w-3.5 h-3.5 mt-0.5 text-emerald-600 shrink-0" />
            A verified backup is taken automatically before anything is changed, and the whole close runs as one transaction.</p>
          <p className="flex items-start gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 mt-0.5 text-emerald-600 shrink-0" />
            No on-hand figure changes: each item&apos;s closing stock becomes its new opening stock. The close is refused if any balance moves.</p>
          <p className="flex items-start gap-1.5"><Lock className="w-3.5 h-3.5 mt-0.5 text-slate-500 shrink-0" />
            Nothing is deleted — rows move into the archive file and stay readable below.</p>
        </div>

        <div className="grid md:grid-cols-3 gap-3">
          <Field label="Archive everything before">
            <input type="date" value={cutoff} onChange={(e) => { setCutoff(e.target.value); setPlan(null); }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white" />
          </Field>
          <Field label="Archive name">
            <input type="text" value={label} placeholder={cutoff ? `upto-${cutoff}` : 'fy2026'}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white" />
          </Field>
          <Field label="Include the audit trail">
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 cursor-pointer">
              <input type="checkbox" checked={includeAudit} onChange={(e) => { setIncludeAudit(e.target.checked); setPlan(null); }} className="cursor-pointer" />
              <span className="text-[11px] text-slate-700 dark:text-slate-200">Move audit rows too (largest table)</span>
            </label>
          </Field>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" disabled={!cutoff || planning} onClick={runPreview}
            className="px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-2 cursor-pointer">
            {planning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />} Preview what moves
          </button>
          {plan && !plan.error && (
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {plan.totalRows.toLocaleString()} row(s) would move
            </span>
          )}
        </div>

        {plan?.error && (
          <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">{plan.error}</div>
        )}

        {plan && !plan.error && (
          <div className="space-y-3">
            <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 dark:bg-slate-900/60 sticky top-0">
                  <tr><th className="text-left px-3 py-2 font-bold text-slate-600 dark:text-slate-300">What</th>
                      <th className="text-right px-3 py-2 font-bold text-slate-600 dark:text-slate-300">Rows</th></tr>
                </thead>
                <tbody>
                  {plan.tables.filter((t) => t.rows > 0).map((t) => (
                    <tr key={t.table} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-1.5 text-slate-700 dark:text-slate-200">{t.label}
                        <span className="font-mono text-slate-400 ml-1">({t.table})</span></td>
                      <td className="px-3 py-1.5 text-right font-mono text-slate-700 dark:text-slate-200">{t.rows.toLocaleString()}</td>
                    </tr>
                  ))}
                  {plan.tables.every((t) => t.rows === 0) && (
                    <tr><td colSpan={2} className="px-3 py-3 text-center text-slate-500">Nothing is old enough to archive at this date.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {plan.totalRows > 0 && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2">
                <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  Type ARCHIVE to confirm. A backup is taken first, and stock figures are checked before the change is kept.
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <input type="text" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="ARCHIVE"
                    className="px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-800 text-xs font-mono w-40 text-slate-900 dark:text-white" />
                  <button type="button" disabled={confirmText !== 'ARCHIVE' || running} onClick={runClose}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-2 cursor-pointer">
                    {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Archive className="w-3.5 h-3.5" />}
                    Run year-end close
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {runResult && (
          <div className={`rounded-xl border p-3 text-xs space-y-1 ${runResult.success
            ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/30'
            : 'border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30'}`}>
            {runResult.success ? (
              <>
                <p className="font-extrabold text-emerald-800 dark:text-emerald-300">
                  Year-end close complete — {runResult.totalRowsMoved?.toLocaleString()} row(s) archived.
                </p>
                <p className="text-emerald-700 dark:text-emerald-300">
                  Stock drift: {runResult.balanceDrift} · opening stock rolled forward for {runResult.openingStockAdjustments} item(s) ·
                  projection triggers {runResult.triggersRestored}
                </p>
                {runResult.backupFile && (
                  <p className="font-mono text-[10px] text-emerald-700/80 dark:text-emerald-300/80 break-all">
                    Backup: {runResult.backupFile}
                  </p>
                )}
              </>
            ) : (
              <p className="font-extrabold text-rose-700 dark:text-rose-300">
                {runResult.error || 'Year-end close failed — nothing was changed.'}
              </p>
            )}
          </div>
        )}
      </div>

      {/* ---------------------------- archive browser ------------------------ */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1321] p-4 space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          <HardDrive className="w-4 h-4 text-[#0F3460] dark:text-sky-300" />
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Archived history</h2>
          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 flex items-center gap-1">
            <Lock className="w-3 h-3" /> Read only
          </span>
        </div>

        {(overview?.archives || []).length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No archive files yet. After a year-end close they appear here and stay readable.
          </p>
        ) : (
          <>
            <div className="grid md:grid-cols-2 gap-3">
              <Field label="Archive file">
                <select value={activeFile} onChange={(e) => { setActiveFile(e.target.value); setPage(0); }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs cursor-pointer text-slate-900 dark:text-white">
                  {overview.archives.map((a) => (
                    <option key={a.file} value={a.file}>
                      {a.file} — {a.meta?.cutoff_date ? `up to ${a.meta.cutoff_date}` : 'unknown period'} ({fmtBytes(a.sizeBytes)})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="What to look at">
                <select value={activeTable} onChange={(e) => { setActiveTable(e.target.value); setPage(0); }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs cursor-pointer text-slate-900 dark:text-white">
                  {(selectedArchive?.tables || []).map((t) => (
                    <option key={t} value={t}>{tableLabel(t)}</option>
                  ))}
                </select>
              </Field>
            </div>

            {selectedArchive?.meta && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Closed on {String(selectedArchive.meta.created_at).slice(0, 10)} by{' '}
                {selectedArchive.meta.actor_name || 'Super Admin'} · {Number(selectedArchive.meta.total_rows || 0).toLocaleString()} row(s)
              </p>
            )}

            {/* filters */}
            <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
              <FilterInput type="date" icon={Calendar} value={filters.from} onChange={(v) => { setFilters((f) => ({ ...f, from: v })); setPage(0); }} placeholder="From" />
              <FilterInput type="date" icon={Calendar} value={filters.to} onChange={(v) => { setFilters((f) => ({ ...f, to: v })); setPage(0); }} placeholder="To" />
              <FilterInput value={filters.item} onChange={(v) => { setFilters((f) => ({ ...f, item: v })); setPage(0); }} placeholder="Item" />
              <FilterInput value={filters.location} onChange={(v) => { setFilters((f) => ({ ...f, location: v })); setPage(0); }} placeholder="Godown / branch" />
              <select value={filters.module} onChange={(e) => { setFilters((f) => ({ ...f, module: e.target.value })); setPage(0); }}
                className="px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[11px] cursor-pointer text-slate-900 dark:text-white">
                <option value="">All modules</option>
                <option value="ch">Chemicals</option>
                <option value="pk">Packing</option>
                <option value="fg">Finished goods</option>
              </select>
              <FilterInput icon={Search} value={filters.search} onChange={(v) => { setFilters((f) => ({ ...f, search: v })); setPage(0); }} placeholder="Search" />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button type="button" onClick={() => { setPage(0); loadRows(); }}
                className="px-3 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold flex items-center gap-2 cursor-pointer">
                <Search className="w-3.5 h-3.5" /> Apply filters
              </button>
              <a href={apiUrl(`/api/archive/${encodeURIComponent(activeFile)}/export?${queryString({ limit: '100000', offset: '0' })}`)}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer">
                <Download className="w-3.5 h-3.5" /> Export to Excel (CSV)
              </a>
              <button type="button" onClick={() => { setFilters({ from: '', to: '', item: '', location: '', module: '', search: '' }); setPage(0); }}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold cursor-pointer text-slate-700 dark:text-slate-200">
                Clear
              </button>
              {rows && !rows.error && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {rows.total.toLocaleString()} row(s) found
                  {!rows.dateFiltered && <span className="ml-1 text-amber-600">· no date column, date filter ignored</span>}
                </span>
              )}
            </div>

            {/* results */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-auto max-h-[28rem]">
              {loadingRows ? (
                <div className="p-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Reading the archive…
                </div>
              ) : rows?.error ? (
                <div className="p-4 text-xs font-semibold text-rose-600 dark:text-rose-400">{rows.error}</div>
              ) : !rows || rows.rows.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">Nothing matches these filters.</div>
              ) : (
                <table className="w-full text-[11px]">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 sticky top-0">
                    <tr>
                      {rows.columns.map((c) => (
                        <th key={c} className="text-left px-2 py-2 font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.rows.map((r, i) => (
                      <tr key={i} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/40">
                        {rows.columns.map((c) => (
                          <td key={c} className="px-2 py-1.5 text-slate-700 dark:text-slate-200 whitespace-nowrap max-w-[18rem] truncate"
                            title={r[c] === null || r[c] === undefined ? '' : String(r[c])}>
                            {r[c] === null || r[c] === undefined || r[c] === '' ? <span className="text-slate-300 dark:text-slate-600">—</span> : String(r[c])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {rows && !rows.error && rows.total > PAGE && (
              <div className="flex items-center justify-between gap-3">
                <button type="button" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer text-slate-700 dark:text-slate-200">
                  <ChevronLeft className="w-3.5 h-3.5" /> Previous
                </button>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Page {page + 1} of {Math.max(1, Math.ceil(rows.total / PAGE))}
                </span>
                <button type="button" disabled={(page + 1) * PAGE >= rows.total} onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer text-slate-700 dark:text-slate-200">
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl bg-white/70 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">{label}</div>
      <div className="text-sm font-extrabold text-slate-800 dark:text-white mt-0.5">{value}</div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 mb-1">{label}</label>
      {children}
    </div>
  );
}

function FilterInput({ value, onChange, placeholder, type = 'text', icon: Icon }) {
  return (
    <div className="relative">
      {Icon && <Icon className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full ${Icon ? 'pl-7' : 'pl-2'} pr-2 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[11px] text-slate-900 dark:text-white`}
      />
    </div>
  );
}
