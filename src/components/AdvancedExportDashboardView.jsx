import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { apiUrl } from '../utils/apiClient.js';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Download,
  Copy,
  ExternalLink,
  CheckCircle2,
  ShieldCheck,
  Factory,
  Droplets,
  Boxes,
  Layers,
  Search,
  TrendingUp,
  AlertTriangle,
  RefreshCw,
  Loader2,
  X,
  FileJson,
  Printer,
  Clock,
  SlidersHorizontal,
  Trash2,
  GripVertical,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Eye,
  Filter,
  ShieldAlert,
  FileText,
  Sparkles,
  CheckSquare
} from 'lucide-react';
import {
  FG_DAYBOOK,
  FG_DAMAGES,
  CH_DAYBOOK,
  PK_DAYBOOK
} from '../data/nygraGodownRegistersData.js';
import {
  FG_ITEMS_FULL,
  CH_ITEMS_FULL,
  PK_ITEMS_FULL
} from '../data/nygraFullWorkbookData.js';
import {
  buildThresholdMap,
  getItemThreshold,
  classifyStockStatus
} from './CriticalStockControlModal.jsx';
import { useSystemConfig } from '../context/SystemConfigContext.jsx';
import { canExportCsv } from '../utils/granularPermissions.js';
import {
  EXPORT_COLUMN_PRESETS,
  cloneDefaultColumns,
  fmtExportNum,
  fmtExportCurrency,
  buildOrderedSheetAoa,
  runExportValidationAudit,
  buildValidatedJsonPayload,
  buildAuditPdfHtml,
  collectCriticalAndLowAlertRows,
  buildCriticalAlertsPdfHtml
} from '../utils/exportWorkbenchEngine.js';
import {
  sanitizeSpreadsheetCell,
  sanitizeWorksheetName,
  downloadCsvChunked,
  triggerSafeBlobDownload
} from '../utils/secureExportUtils.js';

const estimateFgUnitRate = (name = '') => {
  const s = String(name).toLowerCase();
  if (s.includes('5l') || s.includes('5 l') || s.includes('5kg') || s.includes('5 kg') || s.includes('5000')) return 445;
  if (s.includes('4kg') || s.includes('4 kg')) return 360;
  if (s.includes('2.5')) return 245;
  if (s.includes('1l') || s.includes('1 l') || s.includes('1000') || s.includes('1kg')) return 115;
  if (s.includes('500')) return 78;
  return 165;
};

const estimateChemUnitRate = (name = '') => {
  const s = String(name).toLowerCase();
  if (s.includes('perfume') || s.includes('fragrance') || s.includes('essence')) return 1450;
  if (s.includes('colour') || s.includes('color') || s.includes('dye') || s.includes('acid blue')) return 980;
  if (s.includes('sles') || s.includes('slurry') || s.includes('labsa') || s.includes('aos')) return 138;
  if (s.includes('caustic') || s.includes('soda')) return 64;
  if (s.includes('pine') || s.includes('emulsifier')) return 240;
  return 125;
};

const estimatePackUnitRate = (name = '', cat = '') => {
  const s = String(name).toLowerCase();
  if (cat === 'Bottles') {
    if (s.includes('5000') || s.includes('5ltr') || s.includes('5 l')) return 39.5;
    if (s.includes('1000')) return 9.5;
    return 6.4;
  }
  if (cat === 'Outer Boxes') return 26.0;
  if (cat === 'Caps') return s.includes('inner') ? 0.48 : s.includes('pull push') ? 0.92 : 0.78;
  if (cat === 'Sleeves') return 185.0;
  if (cat === 'Pouches & Sacks') return s.includes('sack') ? 14.5 : 168.0;
  return 0.62;
};

function triggerBlobDownload(blob, filename) {
  triggerSafeBlobDownload(blob, filename);
}

const CLEAN_PRINT_FRAME_ID = 'nygra-clean-print-frame';
/** Set on <body> while this view is mounted; index.css uses it to strip every
 *  non-report element from a direct browser print (Ctrl+P) of this page. */
const PRINT_ISOLATION_BODY_CLASS = 'nygra-print-alerts-isolated';

/**
 * Prints a self-contained HTML report through an isolated same-origin iframe, so the
 * output carries ZERO dashboard chrome (no sidebar, header, cards, buttons or dark
 * background) regardless of what the host page looks like on screen.
 *
 * Hard-won details this relies on:
 *  - The frame is given a REAL A4 box parked off-screen. A 0x0 (or display:none)
 *    frame has no layout box, and browsers then either print a blank sheet or fall
 *    back to printing the top-level dashboard document — which is exactly the bug
 *    this replaces.
 *  - document.write() into the src-less frame keeps it on the parent's origin and
 *    inherits the page CSP (which allows 'unsafe-inline' styles), so the report's
 *    embedded <style> block is never dropped.
 *  - print() is fired only once the frame document reports readyState 'complete',
 *    has a laid-out body, and its webfonts have settled — never on a blind timer.
 *  - The frame is reclaimed on 'afterprint' (with a long fallback for browsers that
 *    never fire it for frames), not while the print preview may still be rendering.
 */
function printHtmlAsPdf(htmlContent) {
  if (!htmlContent || typeof htmlContent !== 'string' || !htmlContent.trim()) {
    throw new Error('Printable report content is empty.');
  }
  if (typeof document === 'undefined' || !document.body) {
    throw new Error('Browser print frame unavailable.');
  }

  // Drop any frame left behind by a previous aborted print.
  const stale = document.getElementById(CLEAN_PRINT_FRAME_ID);
  if (stale) stale.remove();

  const iframe = document.createElement('iframe');
  iframe.id = CLEAN_PRINT_FRAME_ID;
  iframe.title = 'Clean print document';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.setAttribute('tabindex', '-1');
  iframe.style.cssText =
    'position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;opacity:0;pointer-events:none;z-index:-1;';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    throw new Error('Browser print frame unavailable.');
  }

  let settled = false;
  const dispose = () => {
    if (settled) return;
    settled = true;
    setTimeout(() => {
      try {
        iframe.remove();
      } catch {
        // ignore cleanup error
      }
    }, 800);
  };

  doc.open();
  doc.write(htmlContent);
  doc.close();

  const fire = () => {
    const frameWin = iframe.contentWindow;
    if (!frameWin) {
      dispose();
      return;
    }
    try {
      frameWin.addEventListener('afterprint', dispose, { once: true });
    } catch {
      // ignore unsupported listener options
    }
    try {
      frameWin.focus();
      frameWin.print();
    } catch {
      dispose();
      return;
    }
    // Safari/WebKit never raise afterprint for a frame — reclaim the node regardless.
    setTimeout(dispose, 60000);
  };

  const waitForFrameLayout = (attempt = 0) => {
    if (settled) return;
    const frameDoc = iframe.contentDocument;
    const laidOut = Boolean(
      frameDoc &&
        frameDoc.readyState === 'complete' &&
        frameDoc.body &&
        frameDoc.body.scrollHeight > 0
    );
    if (!laidOut && attempt < 40) {
      setTimeout(() => waitForFrameLayout(attempt + 1), 50);
      return;
    }
    const frameFonts = frameDoc?.fonts;
    if (frameFonts && typeof frameFonts.ready?.then === 'function') {
      frameFonts.ready.then(fire, fire);
    } else {
      fire();
    }
  };

  waitForFrameLayout();
}

class ExportErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
          <h3 className="text-base font-extrabold text-slate-900">Advanced Export Recovery Mode</h3>
          <p className="text-xs text-slate-500">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-4 py-2 rounded-xl bg-[#0F3460] text-white text-xs font-bold cursor-pointer"
          >
            Reload Export Workbench
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function AdvancedExportStudioInner({
  currentUser,
  godownOps = [],
  fgCatalog = [],
  chemicalCatalog = [],
  packingCatalog = [],
  stockThresholds = [],
  packingUnitWeights = [],
  batches = [],
  productionBatchesV2 = []
}) {
  const { config: sysConfig, t: translateTerm } = useSystemConfig();
  const brandAppName = sysConfig?.branding?.appName || 'NYGRA ERP';
  const brandTagline = sysConfig?.branding?.appTagline || '';
  const brandMonogram = sysConfig?.branding?.monogram || 'NY';
  const brandPrimaryColor = sysConfig?.theme?.primaryColor || '#0F3460';
  const brandLogoUrl = sysConfig?.branding?.logoLightUrl || '';
  const brandDocHeader =
    sysConfig?.branding?.companyLegalName ||
    sysConfig?.branding?.invoiceHeaderNote ||
    'MALABAR MYLEGACY LLP — NYGRA ERP';
  const brandFilePrefix = brandAppName.replace(/[^A-Za-z0-9]+/g, '_').toUpperCase() || 'NYGRA_ERP';

  // Step 1: Godowns & Data Source Selection
  const [sources, setSources] = useState({
    fg: true,
    chem: true,
    pack: true,
    batches: true
  });
  const [includeBottlesAndBoxes, setIncludeBottlesAndBoxes] = useState(true);

  // Step 2: Filtering, Segmentation & Dynamic Reorderable Column Schema
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'Critical' | 'Low Stock' | 'Healthy' | 'Discrepancy'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSkuKeys, setSelectedSkuKeys] = useState([]); // optional cherry-picked SKUs ('fg::Name')
  const [columns, setColumns] = useState(() => cloneDefaultColumns());
  const [dragColIdx, setDragColIdx] = useState(null);

  // Step 3: Validation & Alerts Monitoring State
  const [lastValidatedAt, setLastValidatedAt] = useState('');
  const [showAlertsDetail, setShowAlertsDetail] = useState(false);

  // Step 4: Preview Modals (Structured JSON Inspector + Dedicated Alerts / Audit PDF Preview)
  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfReportKind, setPdfReportKind] = useState('alerts'); // 'alerts' (Critical & Low ONLY) | 'full_audit'
  const [alertsPdfScope, setAlertsPdfScope] = useState('ALL'); // 'ALL' | 'chem' | 'pack' | 'fg'

  // Preview Tab & Live SQLite Sync States
  const [previewTab, setPreviewTab] = useState('fg');
  const [liveSnapshot, setLiveSnapshot] = useState(null);
  const [isSyncing, setIsSyncing] = useState(true);
  const [syncError, setSyncError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [lastSyncedEpoch, setLastSyncedEpoch] = useState(0);
  const [syncLatencyMs, setSyncLatencyMs] = useState(null);
  const [exportingKey, setExportingKey] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [exportHistory, setExportHistory] = useState([]);

  const visibleColumns = useMemo(() => columns.filter((c) => c.visible), [columns]);
  const selectedSkuSet = useMemo(() => new Set(selectedSkuKeys), [selectedSkuKeys]);

  // Load persisted Export Activity Log
  useEffect(() => {
    let active = true;
    fetch(apiUrl('/api/settings/export_history'), { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (active && Array.isArray(json?.value)) {
          setExportHistory(json.value);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const recordHistory = useCallback(
    (entry) => {
      setExportHistory((prev) => {
        const next = [
          {
            id: `EXP-${Date.now()}`,
            timestamp: new Date().toLocaleString('en-IN'),
            actor: currentUser?.full_name || 'Super Admin',
            ...entry
          },
          ...prev
        ].slice(0, 15);
        fetch(apiUrl('/api/settings/export_history'), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ value: next, updated_by: currentUser?.full_name || 'ERP User' })
        }).catch(() => {});
        return next;
      });
    },
    [currentUser?.full_name]
  );

  const showToast = useCallback((msg) => {
    setErrorMsg('');
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return undefined;
    const t = setTimeout(() => setToastMsg(''), 5500);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // =========================================================================
  // CLEAN PRINT ISOLATION
  // The printable Critical & Low alerts report is portalled to <body> and this
  // class is flagged on <body> for as long as this view is mounted. index.css
  // then hides every OTHER direct child of <body> under @media print, so even a
  // plain browser Ctrl+P on this page yields the bare A4 report — no shell, no
  // sidebar, no cards, no dark background.
  // =========================================================================
  useEffect(() => {
    document.body.classList.add(PRINT_ISOLATION_BODY_CLASS);
    return () => document.body.classList.remove(PRINT_ISOLATION_BODY_CLASS);
  }, []);

  // Stamp the printed report with the moment printing actually started, not the
  // moment React last rendered. Written straight to the DOM node because React
  // state would not flush before the browser snapshots the page for print.
  const printStampRef = useRef(null);
  const stampPrintTimestamp = useCallback(() => {
    if (printStampRef.current) {
      printStampRef.current.textContent = `Generated: ${new Date().toLocaleString('en-IN')}`;
    }
  }, []);
  useEffect(() => {
    window.addEventListener('beforeprint', stampPrintTimestamp);
    return () => window.removeEventListener('beforeprint', stampPrintTimestamp);
  }, [stampPrintTimestamp]);

  // Step 1: Authoritative Live SQLite Snapshot Sync with Latency Telemetry
  const fetchLiveSnapshot = useCallback(async () => {
    setIsSyncing(true);
    setSyncError('');
    const t0 = performance.now();
    try {
      const res = await fetch(apiUrl('/api/export/snapshot'), {
        cache: 'no-store',
        headers: {
          'x-actor-user-id': currentUser?.id || '',
          'x-actor-name': currentUser?.full_name || 'Super Admin',
          'x-actor-role': currentUser?.role_title || 'Super Admin (MD)'
        }
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      const elapsed = Math.max(1, Math.round(performance.now() - t0));
      setLiveSnapshot(json.data || null);
      setSyncLatencyMs(elapsed);
      setLastSyncedEpoch(Date.now());
      setLastSyncedAt(new Date(json.generatedAt || Date.now()).toLocaleTimeString('en-IN'));
    } catch (err) {
      setSyncError(`Backend snapshot sync fallback active (${err.message}). Using live in-memory ERP state.`);
    } finally {
      setIsSyncing(false);
    }
  }, [currentUser?.id, currentUser?.full_name, currentUser?.role_title]);

  useEffect(() => {
    fetchLiveSnapshot();
  }, [fetchLiveSnapshot]);

  // =========================================================================
  // REAL-TIME MULTI-GODOWN AGGREGATION ENGINE (FG + CHEMICALS + PACKING + BATCHES)
  // Computes rawBalance BEFORE clamping so discrepancies & negative balances are surfaced!
  // =========================================================================
  const aggregated = useMemo(() => {
    const safeOps = Array.isArray(liveSnapshot?.godownOps)
      ? liveSnapshot.godownOps
      : Array.isArray(godownOps)
        ? godownOps
        : [];
    const safeFgCat = Array.isArray(liveSnapshot?.fgCatalog)
      ? liveSnapshot.fgCatalog
      : Array.isArray(fgCatalog)
        ? fgCatalog
        : [];
    const safeChemCat = Array.isArray(liveSnapshot?.chemicalCatalog)
      ? liveSnapshot.chemicalCatalog
      : Array.isArray(chemicalCatalog)
        ? chemicalCatalog
        : [];
    const safePackCat = Array.isArray(liveSnapshot?.packingCatalog)
      ? liveSnapshot.packingCatalog
      : Array.isArray(packingCatalog)
        ? packingCatalog
        : [];
    const safeThresholds = Array.isArray(liveSnapshot?.stockThresholds)
      ? liveSnapshot.stockThresholds
      : Array.isArray(stockThresholds)
        ? stockThresholds
        : [];
    const safeWeights = Array.isArray(liveSnapshot?.packingUnitWeights)
      ? liveSnapshot.packingUnitWeights
      : Array.isArray(packingUnitWeights)
        ? packingUnitWeights
        : [];
    const safeBatches = Array.isArray(liveSnapshot?.batches)
      ? liveSnapshot.batches
      : Array.isArray(batches)
        ? batches
        : [];
    const safeBatchesV2 = Array.isArray(liveSnapshot?.productionBatchesV2)
      ? liveSnapshot.productionBatchesV2
      : Array.isArray(productionBatchesV2)
        ? productionBatchesV2
        : [];

    const thresholdMap = buildThresholdMap(safeThresholds);
    const weightMap = new Map();
    safeWeights.forEach((w) => {
      if (w?.sku_name) weightMap.set(String(w.sku_name).toLowerCase(), Number(w.unit_weight_grams || 0));
    });

    // 1. Main Godown FG (Canonical lower(trim(name)) keying matches SQLite stock_balances — zero duplicate rows)
    const fgMap = new Map();
    const normKey = (v) => String(v || '').trim().toLowerCase();
    (FG_ITEMS_FULL || []).forEach((it) => {
      if (!it?.n) return;
      const k = normKey(it.n);
      fgMap.set(k, {
        deptKey: 'fg',
        itemName: String(it.n).trim(),
        group: it.c || 'NYGRA',
        uom: it.u || 'Units',
        opening: Number(it.o || 0) || 0,
        inQty: 0,
        outQty: 0,
        damageQty: 0,
        unitRate: estimateFgUnitRate(it.n),
        lastBatchRef: 'Opening Ledger'
      });
    });
    safeFgCat.forEach((p) => {
      if (!p?.name) return;
      const k = normKey(p.name);
      if (Number(p.is_active) === 0) {
        fgMap.delete(k);
        return;
      }
      const ex = fgMap.get(k);
      fgMap.set(k, {
        deptKey: 'fg',
        itemName: String(p.name).trim(),
        group: p.brand || ex?.group || 'NYGRA',
        uom: p.uom || ex?.uom || 'Units',
        opening:
          p.opening_stock !== undefined && p.opening_stock !== null
            ? Number(p.opening_stock) || 0
            : (ex?.opening ?? 0),
        inQty: ex?.inQty || 0,
        outQty: ex?.outQty || 0,
        damageQty: ex?.damageQty || 0,
        unitRate: Number(p.unit_price || p.mrp || p.rate || ex?.unitRate || estimateFgUnitRate(p.name)) || 0,
        lastBatchRef: ex?.lastBatchRef || 'Catalog Master'
      });
    });
    const fgUserTx = safeOps.filter((op) => op && op.k === 'tx' && op.m === 'fg');
    [...(FG_DAYBOOK || []), ...fgUserTx].forEach((t) => {
      if (!t?.i) return;
      const k = normKey(t.i);
      if (!fgMap.has(k)) {
        fgMap.set(k, {
          deptKey: 'fg',
          itemName: String(t.i).trim(),
          group: 'NYGRA',
          uom: 'Units',
          opening: 0,
          inQty: 0,
          outQty: 0,
          damageQty: 0,
          unitRate: estimateFgUnitRate(t.i),
          lastBatchRef: t.r || t.d || 'Daybook'
        });
      }
      const rec = fgMap.get(k);
      rec.inQty += Number(t.n || 0) || 0;
      rec.outQty += Number(t.o || 0) || 0;
      if (t.r || t.d) rec.lastBatchRef = `${t.r || 'TX'} (${t.d || 'Live'})`;
    });
    const fgUserDmg = safeOps.filter((op) => op && op.k === 'dmg' && (!op.m || op.m === 'fg'));
    [...(FG_DAMAGES || []), ...fgUserDmg].forEach((dm) => {
      if (!dm?.i) return;
      const rec = fgMap.get(normKey(dm.i));
      const dmgQty = Number(dm.q || 0) || Number(dm.o || 0) || 0;
      if (rec) rec.damageQty += dmgQty;
    });
    const fgAllRows = [...fgMap.values()].map((x) => {
      const rawBalance = +(x.opening + x.inQty - x.outQty - x.damageQty).toFixed(3);
      const stock = Math.max(0, rawBalance);
      const defaultReord = x.outQty > 1000 ? 100 : x.outQty > 100 ? 30 : 10;
      const th = getItemThreshold(thresholdMap, 'fg', x.itemName, 0, defaultReord);
      const status = classifyStockStatus(stock, th.criticalLimit, th.reorderLimit);
      const stockValue = +(stock * x.unitRate).toFixed(2);
      const hasDiscrepancy = rawBalance < -0.001 || x.outQty + x.damageQty > x.opening + x.inQty + 0.001;
      return {
        ...x,
        rowKey: `fg::${x.itemName}`,
        rawBalance,
        stock,
        criticalLimit: th.criticalLimit,
        reorderLimit: th.reorderLimit,
        status,
        stockValue,
        hasDiscrepancy
      };
    });

    // 2. Chemical Inventory (Canonical lower(trim(name)) keying + deducts k='dmg' matching SQLite stock_balances)
    const chemMap = new Map();
    (CH_ITEMS_FULL || []).forEach((it) => {
      if (!it?.n) return;
      chemMap.set(normKey(it.n), {
        deptKey: 'chem',
        itemName: String(it.n).trim(),
        group: it.c || 'Chemicals',
        uom: it.u || 'KG',
        opening: Number(it.o || 0) || 0,
        inQty: 0,
        outQty: 0,
        damageQty: 0,
        minLvl: Number(it.m || 25) || 25,
        reord: null,
        unitRate: estimateChemUnitRate(it.n),
        lastBatchRef: 'Opening Ledger'
      });
    });
    safeChemCat.forEach((c) => {
      if (!c?.name) return;
      const k = normKey(c.name);
      if (Number(c.is_active) === 0) {
        chemMap.delete(k);
        return;
      }
      const ex = chemMap.get(k);
      chemMap.set(k, {
        deptKey: 'chem',
        itemName: String(c.name).trim(),
        group: c.category || ex?.group || 'Chemicals',
        uom: c.uom || ex?.uom || 'KG',
        opening: Number(c.opening_stock ?? ex?.opening ?? 0) || 0,
        inQty: ex?.inQty || 0,
        outQty: ex?.outQty || 0,
        damageQty: ex?.damageQty || 0,
        minLvl: Number(c.min_reorder_level ?? ex?.minLvl ?? 25) || 25,
        reord: Number(c.reorder_level ?? ex?.reord ?? 0) || null,
        unitRate: Number(c.unit_price || c.unit_cost || c.rate || ex?.unitRate || estimateChemUnitRate(c.name)) || 0,
        lastBatchRef: ex?.lastBatchRef || 'Catalog Master'
      });
    });
    const chUserTx = safeOps.filter((op) => op && op.k === 'tx' && op.m === 'ch');
    [...(CH_DAYBOOK || []), ...chUserTx].forEach((t) => {
      if (!t?.i) return;
      const k = normKey(t.i);
      if (!chemMap.has(k)) {
        chemMap.set(k, {
          deptKey: 'chem',
          itemName: String(t.i).trim(),
          group: 'Chemicals',
          uom: 'KG',
          opening: 0,
          inQty: 0,
          outQty: 0,
          damageQty: 0,
          minLvl: 25,
          reord: null,
          unitRate: estimateChemUnitRate(t.i),
          lastBatchRef: t.r || t.d || 'Daybook'
        });
      }
      const rec = chemMap.get(k);
      rec.inQty += Number(t.n || 0) || 0;
      rec.outQty += Number(t.o || 0) || 0;
      if (t.r || t.d) rec.lastBatchRef = `${t.r || 'LOT'} (${t.d || 'Live'})`;
    });
    const chUserDmg = safeOps.filter((op) => op && op.k === 'dmg' && op.m === 'ch');
    chUserDmg.forEach((dm) => {
      if (!dm?.i) return;
      const rec = chemMap.get(normKey(dm.i));
      const dmgQty = Number(dm.q || 0) || Number(dm.o || 0) || 0;
      if (rec) rec.damageQty += dmgQty;
    });
    const chemAllRows = [...chemMap.values()].map((x) => {
      const rawBalance = +(x.opening + x.inQty - x.outQty - x.damageQty).toFixed(3);
      const stock = Math.max(0, rawBalance);
      const dailyBurn = +(x.outQty / 34).toFixed(2);
      const defaultReord = Number(x.reord || Math.max(x.minLvl, Math.round(x.minLvl + 7 * dailyBurn)));
      const th = getItemThreshold(thresholdMap, 'ch', x.itemName, x.minLvl, defaultReord);
      const status = classifyStockStatus(stock, th.criticalLimit, th.reorderLimit);
      const stockValue = +(stock * x.unitRate).toFixed(2);
      const hasDiscrepancy = rawBalance < -0.001 || x.outQty + x.damageQty > x.opening + x.inQty + 0.001;
      return {
        ...x,
        rowKey: `chem::${x.itemName}`,
        rawBalance,
        stock,
        criticalLimit: th.criticalLimit,
        reorderLimit: th.reorderLimit,
        status,
        stockValue,
        hasDiscrepancy
      };
    });

    // 3. Packing Section (Canonical lower(trim(name)) keying + deducts k='dmg' matching SQLite stock_balances)
    const packMap = new Map();
    const packLowerToKey = new Map();
    const setPackEntry = (name, entry) => {
      const cleanName = String(name).trim();
      packMap.set(cleanName, entry);
      packLowerToKey.set(normKey(cleanName), cleanName);
    };
    (PK_ITEMS_FULL || []).forEach((it) => {
      if (!it?.n) return;
      if (!includeBottlesAndBoxes && (it.c === 'Bottles' || it.c === 'Outer Boxes')) return;
      setPackEntry(it.n, {
        deptKey: 'pack',
        itemName: String(it.n).trim(),
        group: it.c || 'Packing',
        uom: it.u || 'NOS',
        opening: Number(it.o || 0) || 0,
        inQty: 0,
        outQty: 0,
        damageQty: 0,
        unitRate: estimatePackUnitRate(it.n, it.c),
        unitWeightGrams: weightMap.get(normKey(it.n)) || 0,
        lastBatchRef: 'Opening Ledger'
      });
    });
    safePackCat.forEach((pc) => {
      if (!pc?.name) return;
      const lower = normKey(pc.name);
      const exKey = packLowerToKey.get(lower);
      if (Number(pc.is_active) === 0) {
        if (exKey) {
          packMap.delete(exKey);
          packLowerToKey.delete(lower);
        }
        return;
      }
      if (!includeBottlesAndBoxes && (pc.category === 'Bottles' || pc.category === 'Outer Boxes')) return;
      const ex = exKey ? packMap.get(exKey) : null;
      setPackEntry(exKey || pc.name, {
        deptKey: 'pack',
        itemName: exKey || String(pc.name).trim(),
        group: pc.category || ex?.group || 'Packing',
        uom: pc.uom || ex?.uom || 'NOS',
        opening:
          pc.opening_stock !== undefined && pc.opening_stock !== null
            ? Number(pc.opening_stock) || 0
            : (ex?.opening ?? 0),
        inQty: ex?.inQty || 0,
        outQty: ex?.outQty || 0,
        damageQty: ex?.damageQty || 0,
        unitRate:
          Number(
            pc.unit_price || pc.unit_cost || pc.rate || ex?.unitRate || estimatePackUnitRate(pc.name, pc.category)
          ) || 0,
        unitWeightGrams: weightMap.get(lower) || ex?.unitWeightGrams || 0,
        lastBatchRef: ex?.lastBatchRef || 'Catalog Master'
      });
    });
    const pkUserTx = safeOps.filter((op) => op && op.k === 'tx' && op.m === 'pk');
    [...(PK_DAYBOOK || []), ...pkUserTx].forEach((t) => {
      if (!t?.i) return;
      const key = packLowerToKey.get(normKey(t.i)) || String(t.i).trim();
      const rec = packMap.get(key);
      if (rec) {
        rec.inQty += Number(t.n || 0) || 0;
        rec.outQty += Number(t.o || 0) || 0;
        if (t.r || t.d) rec.lastBatchRef = `${t.r || 'BOM'} (${t.d || 'Live'})`;
      }
    });
    const pkUserDmg = safeOps.filter((op) => op && op.k === 'dmg' && op.m === 'pk');
    pkUserDmg.forEach((dm) => {
      if (!dm?.i) return;
      const key = packLowerToKey.get(normKey(dm.i)) || String(dm.i).trim();
      const rec = packMap.get(key);
      const dmgQty = Number(dm.q || 0) || Number(dm.o || 0) || 0;
      if (rec) rec.damageQty += dmgQty;
    });
    const packAllRows = [...packMap.values()].map((x) => {
      const rawBalance = +(x.opening + x.inQty - x.outQty - x.damageQty).toFixed(3);
      const stock = Math.max(0, rawBalance);
      const defaultCrit = x.uom === 'KGS' ? 20 : 500;
      const defaultReord = x.uom === 'KGS' ? 60 : 1500;
      const th = getItemThreshold(thresholdMap, 'pk', x.itemName, defaultCrit, defaultReord);
      const status = classifyStockStatus(stock, th.criticalLimit, th.reorderLimit);
      const stockValue = +(stock * x.unitRate).toFixed(2);
      const hasDiscrepancy = rawBalance < -0.001 || x.outQty + x.damageQty > x.opening + x.inQty + 0.001;
      return {
        ...x,
        rowKey: `pack::${x.itemName}`,
        rawBalance,
        stock,
        criticalLimit: th.criticalLimit,
        reorderLimit: th.reorderLimit,
        status,
        stockValue,
        hasDiscrepancy
      };
    });

    // 4. Production Batches
    const batchAllRows = [
      ...safeBatchesV2.map((b) => ({
        batchNo: b?.batch_code || b?.id || 'BCH',
        productName: b?.product_name || b?.formula_name || 'Production Batch',
        brand: b?.brand || 'NYGRA',
        quantity: Number(b?.target_volume || b?.batch_size || 0),
        uom: b?.unit || 'KG',
        status: b?.status || 'Active',
        date: b?.created_at || b?.batch_date || 'Live'
      })),
      ...safeBatches.map((b) => ({
        batchNo: b?.batch_number || b?.id || 'BCH',
        productName: b?.product_name || 'Manufacturing Batch',
        brand: b?.brand || 'NYGRA',
        quantity: Number(b?.quantity || b?.batch_size || 0),
        uom: b?.uom || 'L',
        status: b?.status || 'Completed',
        date: b?.started_date || b?.mfg_date || b?.created_at || 'Live'
      }))
    ];

    // Collect dynamic unique Categories & Brands across active godowns for segmentation dropdown
    const categorySet = new Set();
    fgAllRows.forEach((r) => r.group && categorySet.add(r.group));
    chemAllRows.forEach((r) => r.group && categorySet.add(r.group));
    packAllRows.forEach((r) => r.group && categorySet.add(r.group));
    const availableCategories = [...categorySet].sort((a, b) => a.localeCompare(b));

    const q = searchQuery.trim().toLowerCase();
    const applyRowFilters = (list) =>
      list.filter((r) => {
        if (categoryFilter !== 'ALL' && r.group !== categoryFilter) return false;
        if (statusFilter === 'Discrepancy') {
          if (!r.hasDiscrepancy) return false;
        } else if (statusFilter !== 'ALL' && r.status !== statusFilter) {
          return false;
        }
        if (
          q &&
          !String(r.itemName || '').toLowerCase().includes(q) &&
          !String(r.group || '').toLowerCase().includes(q) &&
          !String(r.lastBatchRef || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        if (selectedSkuSet.size > 0 && !selectedSkuSet.has(r.rowKey)) {
          return false;
        }
        return true;
      });

    // Source list for the Critical & Low reorder-alerts report. Honours category,
    // search and hand-picked SKUs, but deliberately IGNORES the Step 2 status
    // dropdown: the report is defined by its own Critical/Low filter, and a
    // screen filter of "Healthy" or "Discrepancy" must not silently empty it.
    const applyAlertScopeFilters = (list) =>
      list.filter((r) => {
        if (categoryFilter !== 'ALL' && r.group !== categoryFilter) return false;
        if (
          q &&
          !String(r.itemName || '').toLowerCase().includes(q) &&
          !String(r.group || '').toLowerCase().includes(q) &&
          !String(r.lastBatchRef || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        if (selectedSkuSet.size > 0 && !selectedSkuSet.has(r.rowKey)) {
          return false;
        }
        return true;
      });

    // Display list for preview table (keeps rows visible when hand-picking checkboxes)
    const applyPreviewFilters = (list) =>
      list.filter((r) => {
        if (categoryFilter !== 'ALL' && r.group !== categoryFilter) return false;
        if (statusFilter === 'Discrepancy') {
          if (!r.hasDiscrepancy) return false;
        } else if (statusFilter !== 'ALL' && r.status !== statusFilter) {
          return false;
        }
        if (
          q &&
          !String(r.itemName || '').toLowerCase().includes(q) &&
          !String(r.group || '').toLowerCase().includes(q) &&
          !String(r.lastBatchRef || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });

    const fFg = applyRowFilters(fgAllRows);
    const fChem = applyRowFilters(chemAllRows);
    const fPack = applyRowFilters(packAllRows);

    const previewFg = applyPreviewFilters(fgAllRows);
    const previewChem = applyPreviewFilters(chemAllRows);
    const previewPack = applyPreviewFilters(packAllRows);

    const fBatches = batchAllRows.filter((b) => {
      if (categoryFilter !== 'ALL' && b.brand !== categoryFilter) return false;
      if (
        q &&
        !String(b.batchNo || '').toLowerCase().includes(q) &&
        !String(b.productName || '').toLowerCase().includes(q) &&
        !String(b.brand || '').toLowerCase().includes(q) &&
        !String(b.status || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const sum = (arr, k) => arr.reduce((s, r) => s + Number(r[k] || 0), 0);
    const fgVal = sum(fFg, 'stockValue');
    const chemVal = sum(fChem, 'stockValue');
    const packVal = sum(fPack, 'stockValue');
    const totals = {
      fgQty: sum(fFg, 'stock'),
      fgValue: fgVal,
      fgCrit: fFg.filter((r) => r.status === 'Critical').length,
      fgLow: fFg.filter((r) => r.status === 'Low Stock').length,
      chemQty: sum(fChem, 'stock'),
      chemValue: chemVal,
      chemCrit: fChem.filter((r) => r.status === 'Critical').length,
      chemLow: fChem.filter((r) => r.status === 'Low Stock').length,
      packQty: sum(fPack, 'stock'),
      packValue: packVal,
      packCrit: fPack.filter((r) => r.status === 'Critical').length,
      packLow: fPack.filter((r) => r.status === 'Low Stock').length,
      grandValue:
        (sources.fg ? fgVal : 0) +
        (sources.chem ? chemVal : 0) +
        (sources.pack ? packVal : 0)
    };

    return {
      fgRows: fFg,
      chemRows: fChem,
      packRows: fPack,
      alertFgRows: applyAlertScopeFilters(fgAllRows),
      alertChemRows: applyAlertScopeFilters(chemAllRows),
      alertPackRows: applyAlertScopeFilters(packAllRows),
      previewFg,
      previewChem,
      previewPack,
      batchRows: fBatches,
      availableCategories,
      unfilteredCounts: {
        fg: fgAllRows.length,
        chem: chemAllRows.length,
        pack: packAllRows.length
      },
      totals
    };
  }, [
    liveSnapshot,
    godownOps,
    fgCatalog,
    chemicalCatalog,
    packingCatalog,
    stockThresholds,
    packingUnitWeights,
    batches,
    productionBatchesV2,
    includeBottlesAndBoxes,
    sources.fg,
    sources.chem,
    sources.pack,
    categoryFilter,
    statusFilter,
    searchQuery,
    selectedSkuSet
  ]);

  const filtersActive = Boolean(
    categoryFilter !== 'ALL' ||
      statusFilter !== 'ALL' ||
      searchQuery.trim() ||
      selectedSkuKeys.length > 0 ||
      !includeBottlesAndBoxes
  );

  // Step 3: Live Pre-Export Validation & Alerts Engine
  const validationAudit = useMemo(
    () =>
      runExportValidationAudit({
        sources,
        visibleColumns,
        fgRows: aggregated.fgRows,
        chemRows: aggregated.chemRows,
        packRows: aggregated.packRows,
        batchRows: aggregated.batchRows,
        unfilteredCounts: aggregated.unfilteredCounts,
        syncError,
        lastSyncedEpoch,
        isSyncing,
        filtersActive
      }),
    [
      sources,
      visibleColumns,
      aggregated.fgRows,
      aggregated.chemRows,
      aggregated.packRows,
      aggregated.batchRows,
      aggregated.unfilteredCounts,
      syncError,
      lastSyncedEpoch,
      isSyncing,
      filtersActive
    ]
  );

  const filterSummaryText = useMemo(() => {
    const parts = [];
    if (categoryFilter !== 'ALL') parts.push(`Brand/Cat=${categoryFilter}`);
    if (statusFilter !== 'ALL') parts.push(`Status=${statusFilter}`);
    if (searchQuery.trim()) parts.push(`Search="${searchQuery.trim()}"`);
    if (selectedSkuKeys.length > 0) parts.push(`Selected=${selectedSkuKeys.length} SKUs`);
    return parts.length > 0 ? parts.join(' · ') : 'Complete Catalog';
  }, [categoryFilter, statusFilter, searchQuery, selectedSkuKeys.length]);

  // Dynamic Column Reorder & Visibility Handlers (Step 2)
  const toggleColumnVisible = useCallback((colId) => {
    setColumns((prev) => prev.map((c) => (c.id === colId ? { ...c, visible: !c.visible } : c)));
  }, []);

  const moveColumn = useCallback((fromIdx, toIdx) => {
    if (toIdx < 0 || fromIdx === toIdx) return;
    setColumns((prev) => {
      if (fromIdx < 0 || fromIdx >= prev.length || toIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
  }, []);

  const applyColumnPreset = useCallback(
    (preset) => {
      const visibleSet = new Set(preset.visibleIds);
      setColumns((prev) => prev.map((c) => ({ ...c, visible: visibleSet.has(c.id) })));
      showToast(`Applied "${preset.label}" column layout (${preset.visibleIds.length} active columns).`);
    },
    [showToast]
  );

  const handleRunValidationScan = useCallback(() => {
    const stamp = new Date().toLocaleTimeString('en-IN');
    setLastValidatedAt(stamp);
    setShowAlertsDetail(true);
    if (validationAudit.blockerCount > 0) {
      setErrorMsg(`Validation scan (${stamp}) found ${validationAudit.blockerCount} blocking issue(s). Resolve before exporting.`);
    } else if (validationAudit.criticalCount > 0 || validationAudit.warningCount > 0) {
      showToast(
        `Validation scan complete (${stamp}): ${validationAudit.counts.criticalSkus} Critical, ${validationAudit.counts.lowStockSkus} Low Stock, ${validationAudit.counts.negativeBalances} Negative Balance flags.`
      );
    } else {
      showToast(`Validation scan PASSED (${stamp}): ${validationAudit.counts.exportedSkus} SKUs verified ready for export.`);
    }
  }, [validationAudit, showToast]);

  const toggleRowSelection = useCallback((rowKey) => {
    setSelectedSkuKeys((prev) =>
      prev.includes(rowKey) ? prev.filter((k) => k !== rowKey) : [...prev, rowKey]
    );
  }, []);

  // =========================================================================
  // STEP 4: FORMAT-SPECIFIC EXPORT HANDLERS (.xlsx, CSV/Sheets, JSON, PDF)
  // =========================================================================
  const executeExcelExport = async (sheetsPayload, filename, summaryLabel, rowCount, key) => {
    setExportingKey(key);
    setErrorMsg('');
    try {
      let downloadedViaServer = false;
      let serverClientError = '';
      try {
        const res = await fetch(apiUrl('/api/export/excel'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-actor-user-id': currentUser?.id || '',
            'x-actor-name': currentUser?.full_name || 'Super Admin',
            'x-actor-role': currentUser?.role_title || 'Super Admin (MD)'
          },
          body: JSON.stringify({ sheets: sheetsPayload, filename })
        });
        if (res.ok) {
          const blob = await res.blob();
          triggerBlobDownload(blob, filename);
          downloadedViaServer = true;
        } else if (res.status === 400 || res.status === 401 || res.status === 403) {
          // NEVER silently bypass server authorization or schema validation failures!
          const errBody = await res.json().catch(() => ({}));
          serverClientError = errBody?.error || `Server rejected export (HTTP ${res.status}).`;
        }
      } catch {
        downloadedViaServer = false;
      }

      if (serverClientError) {
        throw new Error(serverClientError);
      }

      if (!downloadedViaServer) {
        if (!XLSX || !XLSX.utils) {
          throw new Error('Excel engine unavailable. Please reload the page.');
        }
        const wb = XLSX.utils.book_new();
        const usedSheetNames = new Set();
        sheetsPayload.forEach((sh, idx) => {
          const safeName = sanitizeWorksheetName(sh.name, usedSheetNames, `Sheet${idx + 1}`);
          const sanitizedAoa = (Array.isArray(sh.aoa) ? sh.aoa : [[]]).map((row) =>
            Array.isArray(row) ? row.map(sanitizeSpreadsheetCell) : []
          );
          const ws = XLSX.utils.aoa_to_sheet(sanitizedAoa);
          if (sh.colWidths) ws['!cols'] = sh.colWidths.map((wch) => ({ wch }));
          XLSX.utils.book_append_sheet(wb, ws, safeName);
        });
        const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        const blob = new Blob([wbout], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
        triggerBlobDownload(blob, filename);
      }

      recordHistory({
        format: 'XLSX',
        filename,
        sheets: summaryLabel,
        rows: rowCount,
        valuation: aggregated.totals.grandValue
      });
      showToast(`Downloaded Excel workbook "${filename}" (${sheetsPayload.length} sheet${sheetsPayload.length === 1 ? '' : 's'}, ${rowCount} rows).`);
    } catch (err) {
      setErrorMsg(`Excel export failed: ${err.message}`);
    } finally {
      setExportingKey('');
    }
  };

  const handleExportExcel = async (singleDept = null) => {
    const wantFg = singleDept ? singleDept === 'fg' : sources.fg;
    const wantChem = singleDept ? singleDept === 'chem' : sources.chem;
    const wantPack = singleDept ? singleDept === 'pack' : sources.pack;
    const wantBatches = singleDept ? singleDept === 'batches' : sources.batches;

    if (!wantFg && !wantChem && !wantPack && !wantBatches) {
      setErrorMsg('Select at least one godown or data source in Step 1 before exporting.');
      return;
    }
    if (visibleColumns.length === 0) {
      setErrorMsg('Enable at least one column in Step 2 before exporting.');
      return;
    }

    const sheetsPayload = [];
    const exportedAt = new Date().toLocaleString('en-IN');
    const exportedBy = currentUser?.full_name || 'Super Admin';

    if (!singleDept) {
      sheetsPayload.push({
        name: 'Executive Summary',
        colWidths: [34, 14, 18, 14, 15, 24],
        aoa: [
          [`${brandDocHeader} — ${brandAppName.toUpperCase()} CONSOLIDATED INVENTORY & VALUATION SUMMARY`],
          [`Generated: ${exportedAt}`, `Super Admin: ${exportedBy}`, `Filters: ${filterSummaryText}`],
          [translateTerm('Department / Godown'), 'SKUs', 'Net Stock Qty', 'Critical', 'Low Stock', 'Est. Value (INR)'],
          [translateTerm('Main Godown FG'), aggregated.fgRows.length, aggregated.totals.fgQty, aggregated.totals.fgCrit, aggregated.totals.fgLow, aggregated.totals.fgValue],
          ['Chemical Inventory', aggregated.chemRows.length, aggregated.totals.chemQty, aggregated.totals.chemCrit, aggregated.totals.chemLow, aggregated.totals.chemValue],
          ['Packing Section', aggregated.packRows.length, aggregated.totals.packQty, aggregated.totals.packCrit, aggregated.totals.packLow, aggregated.totals.packValue],
          [
            'ERP GRAND TOTAL',
            aggregated.fgRows.length + aggregated.chemRows.length + aggregated.packRows.length,
            +(aggregated.totals.fgQty + aggregated.totals.chemQty + aggregated.totals.packQty).toFixed(2),
            aggregated.totals.fgCrit + aggregated.totals.chemCrit + aggregated.totals.packCrit,
            aggregated.totals.fgLow + aggregated.totals.chemLow + aggregated.totals.packLow,
            +aggregated.totals.grandValue.toFixed(2)
          ]
        ]
      });
    }

    let totalRows = 0;
    if (wantFg) {
      const sh = buildOrderedSheetAoa({
        title: `${brandDocHeader} — ${translateTerm('MAIN GODOWN FINISHED GOODS (U-GODOWN-FG)')}`,
        rows: aggregated.fgRows,
        visibleColumns,
        groupLabel: 'Brand',
        exportedBy,
        filterSummary: filterSummaryText
      });
      sheetsPayload.push({ name: translateTerm('Main Godown FG').slice(0, 31), aoa: sh.aoa, colWidths: sh.colWidths });
      totalRows += aggregated.fgRows.length;
    }
    if (wantChem) {
      const sh = buildOrderedSheetAoa({
        title: `${brandDocHeader} — ${translateTerm('CHEMICAL INVENTORY (U-GODOWN-CHEM)')}`,
        rows: aggregated.chemRows,
        visibleColumns,
        groupLabel: 'Category',
        exportedBy,
        filterSummary: filterSummaryText
      });
      sheetsPayload.push({ name: 'Chemical Inventory', aoa: sh.aoa, colWidths: sh.colWidths });
      totalRows += aggregated.chemRows.length;
    }
    if (wantPack) {
      const sh = buildOrderedSheetAoa({
        title: `${brandDocHeader} — ${translateTerm('PACKING SECTION (U-GODOWN-PACK)')}`,
        rows: aggregated.packRows,
        visibleColumns,
        groupLabel: 'Category',
        exportedBy,
        filterSummary: filterSummaryText
      });
      sheetsPayload.push({ name: 'Packing Section', aoa: sh.aoa, colWidths: sh.colWidths });
      totalRows += aggregated.packRows.length;
    }
    if (wantBatches) {
      sheetsPayload.push({
        name: 'Batch Details',
        colWidths: [6, 20, 36, 14, 14, 10, 16, 20],
        aoa: [
          [`${brandDocHeader} — PRODUCTION BATCHES & TRACEABILITY`],
          [`Generated: ${exportedAt}`, `Super Admin: ${exportedBy}`],
          ['#', 'Batch Code', 'Product / Formula', 'Brand', 'Quantity', 'UOM', 'Status', 'Date'],
          ...aggregated.batchRows.map((b, i) => [i + 1, b.batchNo, b.productName, b.brand, b.quantity, b.uom, b.status, b.date])
        ]
      });
      totalRows += aggregated.batchRows.length;
    }

    const dateTag = new Date().toISOString().slice(0, 10);
    const filename = `${brandFilePrefix}_${singleDept ? singleDept.toUpperCase() : 'CONSOLIDATED'}_${dateTag}.xlsx`;
    await executeExcelExport(
      sheetsPayload,
      filename,
      sheetsPayload.map((s) => s.name).join(', '),
      totalRows,
      singleDept ? `xlsx_${singleDept}` : 'xlsx_all'
    );
  };

  const handleExportReorderAlerts = async () => {
    const alertRows = [
      ...aggregated.fgRows
        .filter((r) => r.status === 'Critical' || r.status === 'Low Stock' || r.hasDiscrepancy)
        .map((r) => ['Main Godown FG', r.group, r.itemName, r.stock, r.rawBalance, r.uom, r.criticalLimit, r.reorderLimit, r.status, Math.max(0, r.reorderLimit - r.stock), r.unitRate]),
      ...aggregated.chemRows
        .filter((r) => r.status === 'Critical' || r.status === 'Low Stock' || r.hasDiscrepancy)
        .map((r) => ['Chemical Inventory', r.group, r.itemName, r.stock, r.rawBalance, r.uom, r.criticalLimit, r.reorderLimit, r.status, Math.max(0, r.reorderLimit - r.stock), r.unitRate]),
      ...aggregated.packRows
        .filter((r) => r.status === 'Critical' || r.status === 'Low Stock' || r.hasDiscrepancy)
        .map((r) => ['Packing Section', r.group, r.itemName, r.stock, r.rawBalance, r.uom, r.criticalLimit, r.reorderLimit, r.status, Math.max(0, r.reorderLimit - r.stock), r.unitRate])
    ];
    if (alertRows.length === 0) {
      showToast('Zero Critical, Low Stock, or Discrepancy alerts — all selected SKUs are Healthy.');
      return;
    }
    const sheetsPayload = [
      {
        name: 'Alerts & Discrepancies',
        colWidths: [20, 16, 38, 14, 14, 10, 14, 14, 13, 18, 16],
        aoa: [
          [`${brandDocHeader} — STOCK THRESHOLD ALERTS & DISCREPANCY PACK`],
          [`Generated: ${new Date().toLocaleString('en-IN')}`, `Flagged Items: ${alertRows.length}`],
          ['Department', 'Brand / Category', 'Item SKU', 'Net Stock', 'Raw Balance', 'UOM', 'Critical Limit', 'Reorder Limit', 'Status', 'Suggested Order Qty', 'Est. Rate (INR)'],
          ...alertRows
        ]
      }
    ];
    await executeExcelExport(
      sheetsPayload,
      `${brandFilePrefix}_Stock_Alerts_${new Date().toISOString().slice(0, 10)}.xlsx`,
      'Alerts & Discrepancies Pack',
      alertRows.length,
      'xlsx_alerts'
    );
  };

  const buildFlatTableForSheets = useCallback(() => {
    const combinedRows = [];
    if (sources.fg) aggregated.fgRows.forEach((r) => combinedRows.push({ ...r, department: 'Main Godown FG' }));
    if (sources.chem) aggregated.chemRows.forEach((r) => combinedRows.push({ ...r, department: 'Chemical Inventory' }));
    if (sources.pack) aggregated.packRows.forEach((r) => combinedRows.push({ ...r, department: 'Packing Section' }));

    const built = buildOrderedSheetAoa({
      title: `${brandDocHeader} — Consolidated Export`,
      rows: combinedRows,
      visibleColumns,
      groupLabel: 'Brand / Category',
      includeDepartmentCol: true,
      exportedBy: currentUser?.full_name || 'Super Admin',
      filterSummary: filterSummaryText
    });
    return { headers: built.headers, rows: built.dataRows };
  }, [
    sources.fg,
    sources.chem,
    sources.pack,
    aggregated.fgRows,
    aggregated.chemRows,
    aggregated.packRows,
    brandDocHeader,
    visibleColumns,
    currentUser?.full_name,
    filterSummaryText
  ]);

  const handleExportCsv = async () => {
    if (!canExportCsv(currentUser)) {
      setErrorMsg('Access Denied: Export CSV is restricted exclusively to Super Admin and Admin roles.');
      return;
    }
    if (!validationAudit.canExport) {
      setErrorMsg('Resolve blocking validation issues in Step 3 before exporting CSV.');
      return;
    }
    setExportingKey('csv');
    setErrorMsg('');
    try {
      const { headers, rows } = buildFlatTableForSheets();
      if (rows.length === 0) {
        setErrorMsg('No rows matched active filters for CSV export.');
        return;
      }
      const filename = `${brandFilePrefix}_Consolidated_${new Date().toISOString().slice(0, 10)}.csv`;
      downloadCsvChunked(filename, headers, rows);
      recordHistory({
        format: 'CSV',
        filename,
        sheets: `CSV (${visibleColumns.length} custom cols)`,
        rows: rows.length,
        valuation: aggregated.totals.grandValue
      });
      showToast(`Downloaded "${filename}" (${rows.length} rows, ${visibleColumns.length} ordered columns).`);
    } catch (err) {
      setErrorMsg(`CSV export failed: ${err.message}`);
    } finally {
      setExportingKey('');
    }
  };

  // Large-dataset chunked server streaming download (GET /api/export/stream)
  const handleStreamServerExport = async (dataset = 'godown_ops', format = 'csv') => {
    if (!canExportCsv(currentUser)) {
      setErrorMsg('Access Denied: Streaming export is restricted to authorized Admin and Super Admin roles.');
      return;
    }
    setExportingKey(`stream_${dataset}`);
    setErrorMsg('');
    try {
      const res = await fetch(
        apiUrl(`/api/export/stream?dataset=${encodeURIComponent(dataset)}&format=${encodeURIComponent(format)}`),
        { cache: 'no-store' }
      );
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson?.error || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const dateTag = new Date().toISOString().slice(0, 10);
      const filename = `${brandFilePrefix}_${dataset.toUpperCase()}_STREAM_${dateTag}.${format === 'ndjson' ? 'ndjson' : 'csv'}`;
      triggerBlobDownload(blob, filename);
      recordHistory({
        format: format === 'ndjson' ? 'NDJSON' : 'STREAM CSV',
        filename,
        sheets: `Server Stream (${dataset})`,
        rows: aggregated.totals ? (aggregated.fgRows.length + aggregated.chemRows.length + aggregated.packRows.length) : 0,
        valuation: aggregated.totals.grandValue
      });
      showToast(`Streamed "${filename}" directly from SQLite (${(blob.size / 1024).toFixed(1)} KB).`);
    } catch (err) {
      setErrorMsg(`Streaming export failed: ${err.message}`);
    } finally {
      setExportingKey('');
    }
  };

  const handleCopyAndOpenGoogleSheets = async () => {
    if (!validationAudit.canExport) {
      setErrorMsg('Resolve blocking validation issues in Step 3 before copying to Google Sheets.');
      return;
    }
    setExportingKey('sheets');
    setErrorMsg('');
    try {
      const { headers, rows } = buildFlatTableForSheets();
      if (rows.length === 0) {
        setErrorMsg('No rows selected to copy.');
        return;
      }
      const tsv = [
        headers.join('\t'),
        ...rows.map((r) =>
          r
            .map((v) => {
              let s = String(v ?? '').replace(/\t|\n/g, ' ');
              if (/^[=+\-@\r]/.test(s)) s = `'${s}`;
              return s;
            })
            .join('\t')
        )
      ].join('\n');
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(tsv);
      } else {
        const ta = document.createElement('textarea');
        ta.value = tsv;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      window.open('https://sheets.new', '_blank', 'noopener,noreferrer');
      recordHistory({
        format: 'SHEETS',
        filename: 'Clipboard TSV → sheets.new',
        sheets: `Google Sheets (${visibleColumns.length} cols)`,
        rows: rows.length,
        valuation: aggregated.totals.grandValue
      });
      showToast(`Copied ${rows.length} rows in custom column order & opened Google Sheets — press Ctrl+V in A1.`);
    } catch {
      await handleExportCsv();
    } finally {
      setExportingKey('');
    }
  };

  // Structured & Schema-Validated JSON Payload (computed lazily ONLY when inspector opens or download/copy runs — zero per-keystroke overhead!)
  const buildCurrentJsonBundle = useCallback(
    () =>
      buildValidatedJsonPayload({
        brandAppName,
        brandDocHeader,
        authorizedBy: currentUser?.full_name || 'Super Admin',
        sources,
        filters: {
          categoryFilter,
          statusFilter,
          searchQuery,
          selectedSkusCount: selectedSkuKeys.length,
          includeBottlesAndBoxes
        },
        visibleColumns,
        aggregated,
        validationAudit,
        lastSyncedAt
      }),
    [
      brandAppName,
      brandDocHeader,
      currentUser?.full_name,
      sources,
      categoryFilter,
      statusFilter,
      searchQuery,
      selectedSkuKeys.length,
      includeBottlesAndBoxes,
      visibleColumns,
      aggregated,
      validationAudit,
      lastSyncedAt
    ]
  );

  const validatedJsonBundle = useMemo(
    () => (jsonModalOpen ? buildCurrentJsonBundle() : null),
    [jsonModalOpen, buildCurrentJsonBundle]
  );

  const handleDownloadJson = useCallback(() => {
    if (!validationAudit.canExport) {
      setErrorMsg('Resolve blocking validation issues in Step 3 before exporting JSON.');
      return;
    }
    const bundle = validatedJsonBundle || buildCurrentJsonBundle();
    if (!bundle.validation.valid) {
      setErrorMsg(`JSON schema validation failed: ${bundle.validation.issues.join('; ')}`);
      return;
    }
    try {
      const filename = `${brandFilePrefix}_Structured_Inventory_${new Date().toISOString().slice(0, 10)}.json`;
      triggerBlobDownload(
        new Blob([bundle.jsonString], { type: 'application/json;charset=utf-8' }),
        filename
      );
      recordHistory({
        format: 'JSON',
        filename,
        sheets: `Validated JSON v2 (${visibleColumns.length} cols)`,
        rows: bundle.validation.totalRecords,
        valuation: aggregated.totals.grandValue
      });
      showToast(
        `Downloaded validated JSON payload "${filename}" (${bundle.validation.totalRecords} records, ${(bundle.validation.sizeBytes / 1024).toFixed(1)} KB).`
      );
    } catch (err) {
      setErrorMsg(`JSON export failed: ${err.message}`);
    }
  }, [
    validationAudit.canExport,
    validatedJsonBundle,
    buildCurrentJsonBundle,
    brandFilePrefix,
    recordHistory,
    visibleColumns.length,
    aggregated.totals.grandValue,
    showToast
  ]);

  const handleCopyJsonPayload = useCallback(async () => {
    try {
      const bundle = validatedJsonBundle || buildCurrentJsonBundle();
      await navigator.clipboard.writeText(bundle.jsonString);
      showToast('Copied validated JSON payload to clipboard.');
    } catch {
      setErrorMsg('Clipboard access unavailable in this browser context.');
    }
  }, [validatedJsonBundle, buildCurrentJsonBundle, showToast]);

  // Dedicated Critical & Low Stock Alerts dataset (ONLY Critical & Low items — excludes Healthy)
  const criticalAndLowAlertRows = useMemo(
    () =>
      collectCriticalAndLowAlertRows({
        sources,
        fgRows: aggregated.alertFgRows,
        chemRows: aggregated.alertChemRows,
        packRows: aggregated.alertPackRows,
        scopeFilter: alertsPdfScope
      }),
    [sources, aggregated.alertFgRows, aggregated.alertChemRows, aggregated.alertPackRows, alertsPdfScope]
  );

  // Dedicated minimalist 4-column B&W Critical & Low Stock Reorder Alerts PDF HTML
  const generateCriticalAlertsPdfHtml = useCallback(
    () =>
      buildCriticalAlertsPdfHtml({
        alertRows: criticalAndLowAlertRows
      }),
    [criticalAndLowAlertRows]
  );

  // Full Multi-Godown Audit PDF HTML (optional toggle inside PDF Preview modal)
  const generateFullAuditPdfHtml = useCallback(
    () =>
      buildAuditPdfHtml({
        brandAppName,
        brandDocHeader,
        brandTagline,
        brandMonogram,
        brandPrimaryColor,
        brandLogoUrl,
        authorizedBy: currentUser?.full_name || 'Super Admin',
        lastSyncedAt: lastSyncedAt || 'Live ERP State',
        sources,
        filters: {
          categoryFilter,
          statusFilter,
          searchQuery
        },
        visibleColumns,
        aggregated,
        validationAudit
      }),
    [
      brandAppName,
      brandDocHeader,
      brandTagline,
      brandMonogram,
      brandPrimaryColor,
      brandLogoUrl,
      currentUser?.full_name,
      lastSyncedAt,
      sources,
      categoryFilter,
      statusFilter,
      searchQuery,
      visibleColumns,
      aggregated,
      validationAudit
    ]
  );

  const activePdfPreviewHtml = useMemo(() => {
    if (!pdfModalOpen) return '';
    return pdfReportKind === 'full_audit' ? generateFullAuditPdfHtml() : generateCriticalAlertsPdfHtml();
  }, [pdfModalOpen, pdfReportKind, generateFullAuditPdfHtml, generateCriticalAlertsPdfHtml]);

  const handleOpenAlertsPdfPreview = useCallback(() => {
    setPdfReportKind('alerts');
    setPdfModalOpen(true);
  }, []);

  const handleExecutePdfPrint = useCallback(
    (kindOverride = null) => {
      const resolvedKind = kindOverride || pdfReportKind;
      if (resolvedKind === 'full_audit' && !validationAudit.canExport) {
        setErrorMsg('Resolve blocking validation issues in Step 3 before generating a full catalog PDF report.');
        return;
      }
      setExportingKey('pdf');
      try {
        const html = resolvedKind === 'full_audit' ? generateFullAuditPdfHtml() : generateCriticalAlertsPdfHtml();
        printHtmlAsPdf(html);
        const isAlertsOnly = resolvedKind !== 'full_audit';
        const dateTag = new Date().toISOString().slice(0, 10);
        const filename = isAlertsOnly
          ? `${brandFilePrefix}_Critical_Low_Stock_Alerts_${dateTag}.pdf`
          : `${brandFilePrefix}_Full_Inventory_Audit_${dateTag}.pdf`;
        const rowCount = isAlertsOnly
          ? criticalAndLowAlertRows.length
          : validationAudit.counts.exportedSkus + validationAudit.counts.exportedBatches;
        recordHistory({
          format: 'PDF',
          filename,
          sheets: isAlertsOnly ? 'Critical & Low Stock Alerts (B&W Print)' : `Full Audit PDF (${visibleColumns.length} cols)`,
          rows: rowCount,
          valuation: aggregated.totals.grandValue
        });
        showToast(
          isAlertsOnly
            ? `Prepared clean print-ready Critical & Low Stock Alerts PDF (${criticalAndLowAlertRows.length} items) — select "Save as PDF" or your printer.`
            : `Prepared full multi-godown audit PDF "${filename}" — choose "Save as PDF" in the print dialog.`
        );
      } catch (err) {
        setErrorMsg(`PDF generation failed: ${err.message}`);
      } finally {
        setExportingKey('');
      }
    },
    [
      pdfReportKind,
      validationAudit.canExport,
      validationAudit.counts.exportedSkus,
      validationAudit.counts.exportedBatches,
      generateFullAuditPdfHtml,
      generateCriticalAlertsPdfHtml,
      brandFilePrefix,
      criticalAndLowAlertRows.length,
      recordHistory,
      visibleColumns.length,
      aggregated.totals.grandValue,
      showToast
    ]
  );

  const activePreviewList =
    previewTab === 'fg'
      ? aggregated.previewFg
      : previewTab === 'chem'
        ? aggregated.previewChem
        : previewTab === 'pack'
          ? aggregated.previewPack
          : aggregated.batchRows;

  const selectedSkuTotal = validationAudit.counts.exportedSkus;
  const totalAlertsCount =
    validationAudit.counts.criticalSkus +
    validationAudit.counts.lowStockSkus +
    validationAudit.counts.negativeBalances +
    validationAudit.counts.missingFields;

  const renderPreviewCell = (row, col) => {
    switch (col.id) {
      case 'group':
        return <span className="text-slate-600 font-semibold whitespace-nowrap">{row.group}</span>;
      case 'itemName':
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-slate-900">{row.itemName}</span>
            {row.hasDiscrepancy && (
              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 text-[9px] font-black">
                RAW {fmtExportNum(row.rawBalance)}
              </span>
            )}
          </div>
        );
      case 'uom':
        return <span className="font-mono text-slate-600">{row.uom}</span>;
      case 'opening':
        return <span className="font-mono text-slate-600">{fmtExportNum(row.opening)}</span>;
      case 'inQty':
        return <span className="font-mono text-emerald-700 font-bold">+{fmtExportNum(row.inQty)}</span>;
      case 'outQty':
        return <span className="font-mono text-rose-700 font-bold">-{fmtExportNum(row.outQty)}</span>;
      case 'stock':
        return (
          <span className="font-mono font-black text-slate-900 whitespace-nowrap">
            {fmtExportNum(row.stock)} {row.uom}
          </span>
        );
      case 'limits':
        return (
          <span className="font-mono text-slate-500 whitespace-nowrap">
            {fmtExportNum(row.criticalLimit, 0)} / {fmtExportNum(row.reorderLimit, 0)}
          </span>
        );
      case 'status':
        return (
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${
              row.status === 'Critical'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : row.status === 'Low Stock'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            {row.status}
          </span>
        );
      case 'unitRate':
        return <span className="font-mono text-slate-700 whitespace-nowrap">{fmtExportCurrency(row.unitRate)}</span>;
      case 'stockValue':
        return (
          <span className="font-mono font-bold text-slate-900 whitespace-nowrap">
            {fmtExportCurrency(row.stockValue)}
          </span>
        );
      case 'batchRef':
        return <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap">{row.lastBatchRef}</span>;
      default:
        return null;
    }
  };

  return (
    <div data-testid="advanced-export-workbench" className="space-y-5 pb-10">
      {/* =====================================================================
          EXECUTIVE HEADER BAR
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-black uppercase tracking-wider">
                <ShieldCheck className="w-3 h-3" /> Super Admin Export Operations
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-bold">
                Header: {brandDocHeader}
              </span>
              <span
                data-testid="export-sync-badge"
                className={`text-[11px] font-bold inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border ${
                  syncError
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isSyncing ? 'bg-blue-500 animate-ping' : syncError ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse'
                  }`}
                />
                {isSyncing
                  ? 'Syncing Live SQLite...'
                  : syncError
                    ? 'Fallback Sync Mode'
                    : lastSyncedAt
                      ? `Live DB Synced (${lastSyncedAt}${syncLatencyMs ? ` · ${syncLatencyMs}ms` : ''})`
                      : 'Live ERP State'}
              </span>
            </div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight mt-0.5">
              Advanced Export Workbench
            </h2>
            <p className="text-xs text-slate-500">
              Multi-godown data configuration, drag-and-drop column mapping, real-time threshold &amp; discrepancy validation, and Excel (.xlsx), CSV, validated JSON, and formatted audit PDF generation.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={fetchLiveSnapshot}
            disabled={isSyncing}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-blue-600' : ''}`} />
            <span>{isSyncing ? 'Syncing...' : 'Refresh Live Data'}</span>
          </button>
          <button
            type="button"
            data-testid="run-validation-btn"
            onClick={handleRunValidationScan}
            className="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Run Validation Checks</span>
          </button>
          <button
            type="button"
            disabled={Boolean(exportingKey) || !validationAudit.canExport}
            onClick={() => handleExportExcel(null)}
            className="px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
          >
            {exportingKey === 'xlsx_all' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span>{exportingKey === 'xlsx_all' ? 'Building .xlsx...' : `Export Excel (${selectedSkuTotal} SKUs)`}</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          4-STEP STANDARD OPERATING PROCEDURE (SOP) STATUS STRIP
         ===================================================================== */}
      <div
        data-testid="export-sop-strip"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
      >
        {/* SOP Step 1 */}
        <div
          className={`p-3.5 rounded-2xl border bg-white shadow-2xs flex items-start gap-3 ${
            validationAudit.syncHealthy && validationAudit.counts.selectedGodowns > 0
              ? 'border-emerald-200'
              : 'border-amber-300 bg-amber-50/40'
          }`}
        >
          <span
            className={`w-7 h-7 rounded-xl text-xs font-black flex items-center justify-center shrink-0 ${
              validationAudit.syncHealthy && validationAudit.counts.selectedGodowns > 0
                ? 'bg-emerald-600 text-white'
                : 'bg-amber-500 text-white'
            }`}
          >
            1
          </span>
          <div className="min-w-0">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-800">
              Initialize &amp; Verify
            </div>
            <div className="text-xs font-bold text-slate-700 mt-0.5 truncate">
              {validationAudit.counts.selectedGodowns}/4 Sources · {validationAudit.syncHealthy ? 'DB Sync Healthy' : 'Check Sync'}
            </div>
          </div>
        </div>

        {/* SOP Step 2 */}
        <div
          className={`p-3.5 rounded-2xl border bg-white shadow-2xs flex items-start gap-3 ${
            visibleColumns.length > 0 ? 'border-blue-200' : 'border-rose-300 bg-rose-50/40'
          }`}
        >
          <span
            className={`w-7 h-7 rounded-xl text-xs font-black flex items-center justify-center shrink-0 ${
              visibleColumns.length > 0 ? 'bg-blue-600 text-white' : 'bg-rose-600 text-white'
            }`}
          >
            2
          </span>
          <div className="min-w-0">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-800">
              Configure Parameters
            </div>
            <div className="text-xs font-bold text-slate-700 mt-0.5 truncate">
              {visibleColumns.length}/{columns.length} Columns · {filterSummaryText}
            </div>
          </div>
        </div>

        {/* SOP Step 3 */}
        <button
          type="button"
          onClick={() => setShowAlertsDetail((v) => !v)}
          className={`p-3.5 rounded-2xl border bg-white shadow-2xs flex items-start gap-3 text-left cursor-pointer transition ${
            validationAudit.status === 'BLOCKED'
              ? 'border-rose-300 bg-rose-50/50'
              : validationAudit.status === 'WARNINGS'
                ? 'border-amber-300 bg-amber-50/40'
                : 'border-emerald-200'
          }`}
        >
          <span
            className={`w-7 h-7 rounded-xl text-xs font-black flex items-center justify-center shrink-0 ${
              validationAudit.status === 'BLOCKED'
                ? 'bg-rose-600 text-white'
                : validationAudit.status === 'WARNINGS'
                  ? 'bg-amber-500 text-white'
                  : 'bg-emerald-600 text-white'
            }`}
          >
            3
          </span>
          <div className="min-w-0">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-800">
              Validation Checks
            </div>
            <div className="text-xs font-bold text-slate-700 mt-0.5 truncate">
              {validationAudit.status === 'BLOCKED'
                ? `${validationAudit.blockerCount} Blocker(s)`
                : totalAlertsCount > 0
                  ? `${totalAlertsCount} Alert Flags${lastValidatedAt ? ` · ${lastValidatedAt}` : ''}`
                  : `All Clear${lastValidatedAt ? ` · ${lastValidatedAt}` : ''}`}
            </div>
          </div>
        </button>

        {/* SOP Step 4 */}
        <div className="p-3.5 rounded-2xl border border-indigo-200 bg-white shadow-2xs flex items-start gap-3">
          <span className="w-7 h-7 rounded-xl bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
            4
          </span>
          <div className="min-w-0">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-800">
              Execute Export
            </div>
            <div className="text-xs font-bold text-slate-700 mt-0.5 truncate">
              .xlsx · CSV · JSON · Audit PDF ({selectedSkuTotal} SKUs)
            </div>
          </div>
        </div>
      </div>

      {/* Status & Feedback Banners */}
      {syncError && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{syncError}</span>
          </div>
          <button
            type="button"
            onClick={fetchLiveSnapshot}
            className="px-2.5 py-1 rounded-lg bg-amber-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
          >
            Retry Sync
          </button>
        </div>
      )}
      {toastMsg && (
        <div
          data-testid="export-toast-banner"
          className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button type="button" onClick={() => setToastMsg('')} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg('')} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* =====================================================================
          STEP 3: PROACTIVE ALERTS & PRE-EXPORT VALIDATION MONITORING PANEL
         ===================================================================== */}
      <div
        data-testid="export-validation-panel"
        className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert
              className={`w-4 h-4 ${
                validationAudit.status === 'BLOCKED'
                  ? 'text-rose-600'
                  : validationAudit.status === 'WARNINGS'
                    ? 'text-amber-600'
                    : 'text-emerald-600'
              }`}
            />
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
              3. Pre-Export Alerts &amp; Integrity Monitor
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                validationAudit.status === 'BLOCKED'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : validationAudit.status === 'WARNINGS'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              {validationAudit.status}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'Critical' ? 'ALL' : 'Critical')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black border cursor-pointer transition ${
                statusFilter === 'Critical'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
              }`}
            >
              Critical: {validationAudit.counts.criticalSkus}
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'Low Stock' ? 'ALL' : 'Low Stock')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black border cursor-pointer transition ${
                statusFilter === 'Low Stock'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              }`}
            >
              Low Stock: {validationAudit.counts.lowStockSkus}
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'Discrepancy' ? 'ALL' : 'Discrepancy')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black border cursor-pointer transition ${
                statusFilter === 'Discrepancy'
                  ? 'bg-purple-700 text-white border-purple-700'
                  : 'bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-100'
              }`}
            >
              Neg / Discrepancies: {validationAudit.counts.negativeBalances}
            </button>
            <span className="px-2.5 py-1 rounded-lg text-[10px] font-black bg-slate-100 text-slate-700 border border-slate-200">
              Missing Fields: {validationAudit.counts.missingFields}
            </span>
            <button
              type="button"
              onClick={() => setShowAlertsDetail((v) => !v)}
              className="px-2.5 py-1 rounded-lg text-[10px] font-black bg-slate-900 text-white cursor-pointer"
            >
              {showAlertsDetail ? 'Hide Findings' : `Inspect Findings (${validationAudit.issues.length})`}
            </button>
          </div>
        </div>

        {showAlertsDetail && (
          <div className="pt-2 border-t border-slate-100 space-y-2">
            {validationAudit.issues.length === 0 ? (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>All pre-export integrity checks passed: zero stockout flags, zero discrepancies, and fresh database sync.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {validationAudit.issues.map((iss) => (
                  <div
                    key={iss.id}
                    className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                      iss.severity === 'blocker' || iss.severity === 'critical'
                        ? 'bg-rose-50/70 border-rose-200 text-rose-950'
                        : iss.severity === 'warning'
                          ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                          : 'bg-blue-50/70 border-blue-200 text-blue-950'
                    }`}
                  >
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        iss.severity === 'blocker' || iss.severity === 'critical'
                          ? 'text-rose-600'
                          : iss.severity === 'warning'
                            ? 'text-amber-600'
                            : 'text-blue-600'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-black leading-tight flex flex-wrap items-center gap-1.5">
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-white/80 border border-current/15">
                          {iss.category}
                        </span>
                        <span>{iss.title}</span>
                      </div>
                      <p className="text-[11px] opacity-85 mt-0.5 leading-snug">{iss.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* =====================================================================
          2-COLUMN WORKBENCH: LEFT (GODOWNS + REORDERABLE COLUMNS) / RIGHT (EXPORTS + PREVIEW)
         ===================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (4 cols): Step 1 & Step 2 Controls */}
        <div className="xl:col-span-4 space-y-4">
          {/* Card A: Multi-Godown & Data Selection */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                1. Godowns &amp; Data Sources
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSources({ fg: true, chem: true, pack: true, batches: true })}
                  className="text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer"
                >
                  All
                </button>
                <span className="text-slate-300">|</span>
                <span className="text-[11px] font-black text-emerald-700">
                  {fmtExportCurrency(aggregated.totals.grandValue)}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              {[
                {
                  key: 'fg',
                  label: translateTerm('Main Godown FG'),
                  sub: `${aggregated.fgRows.length} SKUs · ${fmtExportCurrency(aggregated.totals.fgValue)}`,
                  crit: aggregated.totals.fgCrit,
                  icon: Factory,
                  color: 'text-purple-600'
                },
                {
                  key: 'chem',
                  label: 'Chemical Inventory',
                  sub: `${aggregated.chemRows.length} SKUs · ${fmtExportCurrency(aggregated.totals.chemValue)}`,
                  crit: aggregated.totals.chemCrit,
                  icon: Droplets,
                  color: 'text-blue-600'
                },
                {
                  key: 'pack',
                  label: 'Packing Section',
                  sub: `${aggregated.packRows.length} SKUs · ${fmtExportCurrency(aggregated.totals.packValue)}`,
                  crit: aggregated.totals.packCrit,
                  icon: Boxes,
                  color: 'text-teal-600'
                },
                {
                  key: 'batches',
                  label: 'Batch Traceability',
                  sub: `${aggregated.batchRows.length} Production Batches`,
                  crit: 0,
                  icon: Layers,
                  color: 'text-indigo-600'
                }
              ].map((d) => {
                const Icon = d.icon;
                const checked = sources[d.key];
                return (
                  <label
                    key={d.key}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition ${
                      checked ? 'bg-blue-50/70 border-blue-200' : 'bg-slate-50 border-slate-200 opacity-75'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => setSources((prev) => ({ ...prev, [d.key]: e.target.checked }))}
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                      />
                      <Icon className={`w-4 h-4 shrink-0 ${d.color}`} />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 truncate">{d.label}</div>
                        <div className="text-[10px] text-slate-500 truncate">{d.sub}</div>
                      </div>
                    </div>
                    {d.crit > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                        {d.crit} Crit
                      </span>
                    )}
                  </label>
                );
              })}
            </div>

            <label className="pt-2 border-t border-slate-100 flex items-center gap-2 text-[11px] font-bold text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={includeBottlesAndBoxes}
                onChange={(e) => setIncludeBottlesAndBoxes(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 cursor-pointer"
              />
              <span>Include Bottles &amp; Outer Boxes in Packing Sheet</span>
            </label>
          </div>

          {/* Card B: Dynamic Column Mapping (Select, Hide, Drag/Arrow Reorder + Presets) */}
          <div
            data-testid="export-column-customizer"
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  2. Customize &amp; Order Columns
                </span>
              </div>
              <button
                type="button"
                onClick={() => setColumns(cloneDefaultColumns())}
                title="Reset default column order & visibility"
                className="text-[10px] font-bold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            {/* Quick Schema Presets */}
            <div className="flex flex-wrap gap-1.5">
              {EXPORT_COLUMN_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyColumnPreset(preset)}
                  title={preset.description}
                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-800 border border-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer transition"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Reorderable & Hideable Column Rows */}
            <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-0.5">
              {columns.map((col, idx) => (
                <div
                  key={col.id}
                  data-export-col={col.id}
                  draggable
                  onDragStart={() => setDragColIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragColIdx !== null && dragColIdx !== idx) moveColumn(dragColIdx, idx);
                    setDragColIdx(null);
                  }}
                  onDragEnd={() => setDragColIdx(null)}
                  className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-2 transition ${
                    col.visible
                      ? 'bg-emerald-50/60 border-emerald-200 text-slate-900'
                      : 'bg-slate-50 border-slate-200 text-slate-400 opacity-75'
                  }`}
                >
                  <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                    <GripVertical className="w-3.5 h-3.5 text-slate-400 cursor-grab shrink-0" />
                    <input
                      type="checkbox"
                      checked={col.visible}
                      onChange={() => toggleColumnVisible(col.id)}
                      className="rounded border-slate-300 text-emerald-600 cursor-pointer shrink-0"
                    />
                    <span className="font-mono text-[9px] text-slate-400 w-4 shrink-0">{idx + 1}.</span>
                    <span className={`truncate ${col.visible ? 'text-slate-900' : 'line-through text-slate-400'}`}>
                      {col.label}
                    </span>
                  </label>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      data-move-col-up={col.id}
                      disabled={idx === 0}
                      onClick={() => moveColumn(idx, idx - 1)}
                      title={`Move ${col.label} left/up`}
                      className="p-1 rounded hover:bg-white text-slate-500 disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      data-move-col-down={col.id}
                      disabled={idx === columns.length - 1}
                      onClick={() => moveColumn(idx, idx + 1)}
                      title={`Move ${col.label} right/down`}
                      className="p-1 rounded hover:bg-white text-slate-500 disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="text-[10px] text-slate-500">
              Drag rows or use arrows to reorder columns across Preview, Excel, CSV, JSON &amp; PDF.
            </div>
          </div>

          {/* Card C: Single-Godown Quick Excel Downloads */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800 block">
              Single-Godown Quick Excel (.xlsx)
            </span>
            <div className="grid grid-cols-1 gap-2">
              {[
                { key: 'fg', label: `${translateTerm('Main Godown FG')} Only (.xlsx)` },
                { key: 'chem', label: 'Chemical Inventory Only (.xlsx)' },
                { key: 'pack', label: 'Packing Section Only (.xlsx)' }
              ].map((btn) => (
                <button
                  key={btn.key}
                  type="button"
                  disabled={Boolean(exportingKey) || visibleColumns.length === 0}
                  onClick={() => handleExportExcel(btn.key)}
                  className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-between cursor-pointer transition disabled:opacity-60"
                >
                  <span>{btn.label}</span>
                  {exportingKey === `xlsx_${btn.key}` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (8 cols): Step 4 — Export Launchpad & Live Dynamic Preview */}
        <div className="xl:col-span-8 space-y-4">
          {/* 4-Format Export Execution Launchpad */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {/* Format 1: Microsoft Excel */}
            <div className="bg-white rounded-2xl border border-blue-200 p-4 shadow-2xs flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-blue-50 text-blue-800 border border-blue-200">
                    .XLSX WORKBOOK
                  </span>
                  <FileSpreadsheet className="w-4 h-4 text-blue-600" />
                </div>
                <h3 className="text-sm font-extrabold text-slate-900 mt-2">Excel Multi-Sheet</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Executive Summary + Godown sheets mapped to your custom column order.
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(exportingKey) || !validationAudit.canExport}
                onClick={() => handleExportExcel(null)}
                className="w-full py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {exportingKey === 'xlsx_all' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>Export .xlsx</span>
              </button>
            </div>

            {/* Format 2: CSV / Google Sheets */}
            <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                    CSV / SHEETS
                  </span>
                  <ExternalLink className="w-4 h-4 text-emerald-600" />
                </div>
                <h3 className="text-sm font-extrabold text-slate-900 mt-2">CSV &amp; Google Sheets</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  UTF-8 CSV download or 1-click clipboard sync straight to sheets.new.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className={`grid ${canExportCsv(currentUser) ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5`}>
                  {canExportCsv(currentUser) && (
                    <button
                      type="button"
                      disabled={Boolean(exportingKey) || !validationAudit.canExport}
                      onClick={handleExportCsv}
                      className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {exportingKey === 'csv' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                      <span>CSV</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={Boolean(exportingKey) || !validationAudit.canExport}
                    onClick={handleCopyAndOpenGoogleSheets}
                    className="py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {exportingKey === 'sheets' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Copy className="w-3 h-3" />}
                    <span>Sheets</span>
                  </button>
                </div>
                {canExportCsv(currentUser) && (
                  <button
                    type="button"
                    data-testid="stream-godown-ops-csv-btn"
                    disabled={Boolean(exportingKey)}
                    onClick={() => handleStreamServerExport('godown_ops', 'csv')}
                    title="Stream full raw godown movement ledger directly from SQLite in constant memory"
                    className="w-full py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {exportingKey === 'stream_godown_ops' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                    <span>Stream Raw Ledger CSV (Large)</span>
                  </button>
                )}
              </div>
            </div>

            {/* Format 3: Structured & Validated JSON */}
            <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-2xs flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-indigo-50 text-indigo-800 border border-indigo-200">
                    VALIDATED JSON
                  </span>
                  <FileJson className="w-4 h-4 text-indigo-600" />
                </div>
                <h3 className="text-sm font-extrabold text-slate-900 mt-2">Structured JSON</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Schema-validated hierarchy ({validationAudit.counts.exportedSkus + validationAudit.counts.exportedBatches} records) for APIs &amp; archiving.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="inspect-json-btn"
                  disabled={!validationAudit.canExport}
                  onClick={() => setJsonModalOpen(true)}
                  className="py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Eye className="w-3 h-3" />
                  <span>Inspect</span>
                </button>
                <button
                  type="button"
                  data-testid="download-json-btn"
                  disabled={!validationAudit.canExport}
                  onClick={handleDownloadJson}
                  className="py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3 h-3" />
                  <span>.JSON</span>
                </button>
              </div>
            </div>

            {/* Format 4: SPECIALTY PACKS — Alerts & PDF */}
            <div className="bg-white rounded-2xl border border-rose-200 p-4 shadow-2xs flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-rose-50 text-rose-700 border border-rose-200">
                    SPECIALTY PACKS
                  </span>
                  <FileText className="w-4 h-4 text-rose-600" />
                </div>
                <h3 className="text-sm font-extrabold text-slate-900 mt-2">Alerts, Excel &amp; PDF</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Clean A4 B&amp;W table of ONLY Critical &amp; Low reorder alerts ({criticalAndLowAlertRows.length} items).
                </p>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={Boolean(exportingKey)}
                  onClick={handleExportReorderAlerts}
                  className="py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  title="Download Critical & Low Stock Reorder Alerts (.xlsx)"
                >
                  <TrendingUp className="w-3 h-3" />
                  <span>Alerts</span>
                </button>
                <button
                  type="button"
                  data-testid="direct-print-alerts-pdf-btn"
                  disabled={Boolean(exportingKey)}
                  onClick={() => handleExecutePdfPrint('alerts')}
                  title="Print / Save Clean A4 B&W Critical & Low Stock Reorder Alerts PDF"
                  className="py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-3 h-3" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  data-testid="preview-pdf-btn"
                  onClick={handleOpenAlertsPdfPreview}
                  title="Preview Clean A4 Critical & Low Stock Reorder Alerts Report"
                  className="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-[10px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3 h-3" />
                  <span>View</span>
                </button>
              </div>
            </div>
          </div>

          {/* Live Filtered & Segmented Data Preview (Exact Custom Column Order!) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-3.5 border-b border-slate-100 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'fg', label: translateTerm('Main Godown FG'), count: aggregated.fgRows.length },
                    { id: 'chem', label: 'Chemicals', count: aggregated.chemRows.length },
                    { id: 'pack', label: 'Packing', count: aggregated.packRows.length },
                    { id: 'batches', label: 'Batches', count: aggregated.batchRows.length }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPreviewTab(tab.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                        previewTab === tab.id
                          ? 'bg-[#0F3460] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-white/20">{tab.count}</span>
                    </button>
                  ))}
                </div>

                {/* Segmentation Filters: Category/Brand + Status + Search */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      data-testid="export-search-input"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search SKU or batch..."
                      className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-600 w-40"
                    />
                  </div>
                  <div className="inline-flex items-center gap-1">
                    <Filter className="w-3.5 h-3.5 text-slate-400" />
                    <select
                      data-testid="export-category-filter"
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 max-w-[165px]"
                    >
                      <option value="ALL">All Brands / Categories</option>
                      {aggregated.availableCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <select
                    data-testid="export-status-filter"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="Critical">Critical Only</option>
                    <option value="Low Stock">Low Stock Only</option>
                    <option value="Healthy">Healthy Only</option>
                    <option value="Discrepancy">Neg / Discrepancies</option>
                  </select>
                </div>
              </div>

              {/* Active Segmentation & Manual SKU Selection Bar */}
              {(filtersActive || selectedSkuKeys.length > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2 text-slate-600 font-semibold">
                    <CheckSquare className="w-3.5 h-3.5 text-indigo-600" />
                    <span>
                      Active Scope: <strong className="text-slate-900">{filterSummaryText}</strong>
                    </span>
                    {selectedSkuKeys.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 font-black text-[10px]">
                        {selectedSkuKeys.length} Hand-Picked SKU{selectedSkuKeys.length === 1 ? '' : 's'} Locked for Export
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('ALL');
                      setStatusFilter('ALL');
                      setSearchQuery('');
                      setSelectedSkuKeys([]);
                      setIncludeBottlesAndBoxes(true);
                    }}
                    className="text-rose-600 hover:underline font-black cursor-pointer"
                  >
                    Clear All Filters &amp; Selection
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto max-h-[450px]">
              {previewTab === 'batches' ? (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="py-2.5 px-4">Batch Code</th>
                      <th className="py-2.5 px-4">Product / Formula</th>
                      <th className="py-2.5 px-4">Brand</th>
                      <th className="py-2.5 px-4 text-right">Quantity</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {aggregated.batchRows.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="py-10 text-center text-slate-400">
                          No production batches match active filters.
                        </td>
                      </tr>
                    ) : (
                      aggregated.batchRows.map((b, i) => (
                        <tr key={`${b.batchNo}-${i}`} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{b.batchNo}</td>
                          <td className="py-2.5 px-4 font-semibold text-slate-800">{b.productName}</td>
                          <td className="py-2.5 px-4 text-slate-600">{b.brand}</td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                            {fmtExportNum(b.quantity)} {b.uom}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {b.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-slate-500">{b.date}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : visibleColumns.length === 0 ? (
                <div className="py-12 text-center text-xs text-rose-600 font-bold">
                  All columns are hidden. Enable at least one column in Step 2 to preview and export data.
                </div>
              ) : (
                <table data-testid="export-preview-table" className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 z-10">
                    <tr>
                      <th className="py-2.5 px-3 w-8 text-center" title="Optionally select specific SKUs to export">
                        ✓
                      </th>
                      {visibleColumns.map((col) => (
                        <th
                          key={col.id}
                          data-preview-col-header={col.id}
                          className={`py-2.5 px-3 whitespace-nowrap ${
                            col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                          }`}
                        >
                          {col.shortLabel}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activePreviewList.length === 0 ? (
                      <tr>
                        <td colSpan={visibleColumns.length + 1} className="py-10 text-center text-slate-400">
                          No matching SKUs for current filters.
                        </td>
                      </tr>
                    ) : (
                      activePreviewList.slice(0, 150).map((r) => {
                        const isPicked = selectedSkuSet.has(r.rowKey);
                        return (
                          <tr
                            key={r.rowKey}
                            className={`hover:bg-slate-50 ${isPicked ? 'bg-indigo-50/50' : ''}`}
                          >
                            <td className="py-2 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={isPicked}
                                onChange={() => toggleRowSelection(r.rowKey)}
                                title="Select this SKU for segmented export"
                                className="rounded border-slate-300 text-indigo-600 cursor-pointer"
                              />
                            </td>
                            {visibleColumns.map((col) => (
                              <td
                                key={`${r.rowKey}-${col.id}`}
                                className={`py-2 px-3 ${
                                  col.align === 'right'
                                    ? 'text-right'
                                    : col.align === 'center'
                                      ? 'text-center'
                                      : 'text-left'
                                }`}
                              >
                                {renderPreviewCell(r, col)}
                              </td>
                            ))}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Export Activity History Log */}
          {exportHistory.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-500" />
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    Recent Export Log ({exportHistory.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setExportHistory([]);
                    fetch(apiUrl('/api/settings/export_history'), {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ value: [], updated_by: currentUser?.full_name || 'ERP User' })
                    }).catch(() => {});
                  }}
                  className="text-[11px] font-bold text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Clear
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                      <th className="py-2 px-2.5">Time</th>
                      <th className="py-2 px-2.5">Format</th>
                      <th className="py-2 px-2.5">File</th>
                      <th className="py-2 px-2.5 text-right">Rows</th>
                      <th className="py-2 px-2.5 text-right">Valuation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {exportHistory.map((h) => (
                      <tr key={h.id}>
                        <td className="py-1.5 px-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {h.timestamp}
                        </td>
                        <td className="py-1.5 px-2.5">
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {h.format}
                          </span>
                        </td>
                        <td className="py-1.5 px-2.5 font-mono font-bold text-slate-900">{h.filename}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-slate-700">
                          {fmtExportNum(h.rows, 0)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono font-bold text-emerald-700">
                          {fmtExportCurrency(h.valuation)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =====================================================================
          MODAL 1: STRUCTURED & VALIDATED JSON PAYLOAD INSPECTOR
         ===================================================================== */}
      {jsonModalOpen && validatedJsonBundle && (
        <div
          data-testid="json-inspector-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setJsonModalOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0">
                  <FileJson className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-black truncate">Structured JSON Payload Inspector (v2.0.0)</h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        validatedJsonBundle.validation.valid
                          ? 'bg-emerald-500 text-white'
                          : 'bg-rose-500 text-white'
                      }`}
                    >
                      {validatedJsonBundle.validation.valid ? 'SCHEMA VALIDATED' : 'INVALID'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    {validatedJsonBundle.validation.totalRecords} total records ·{' '}
                    {(validatedJsonBundle.validation.sizeBytes / 1024).toFixed(1)} KB ·{' '}
                    {visibleColumns.length} mapped columns
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setJsonModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-slate-950 text-emerald-300 font-mono text-[11px] overflow-auto flex-1 max-h-[58vh] leading-relaxed">
              <pre>{validatedJsonBundle.jsonString.slice(0, 60000)}{validatedJsonBundle.jsonString.length > 60000 ? '\n\n... (preview truncated for display; full validated JSON is included in download/copy)' : ''}</pre>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-slate-600 font-semibold inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>Reflects active godowns, category/status filters, and exact custom column order.</span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyJsonPayload}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Validated .JSON</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: DEDICATED PRINT-READY CRITICAL & LOW ALERTS PDF PREVIEW
         ===================================================================== */}
      {pdfModalOpen && (
        <div
          data-testid="pdf-preview-modal"
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPdfModalOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-6xl w-full h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-600 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black truncate">
                    {pdfReportKind === 'alerts'
                      ? 'Critical & Low Stock Inventory Alerts Report (Ink-Friendly B&W Print)'
                      : 'Full Multi-Godown Inventory Audit Report (A4 Landscape)'}
                  </h3>
                  <p className="text-[11px] text-slate-300 truncate">
                    {pdfReportKind === 'alerts'
                      ? `${criticalAndLowAlertRows.length} Critical & Low alert items · Pure white background · Crisp B&W borders`
                      : `${validationAudit.counts.exportedSkus} SKUs · ${visibleColumns.length} custom columns`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {/* Report Type Toggle */}
                <div className="inline-flex rounded-xl bg-white/10 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    data-pdf-mode="alerts"
                    onClick={() => setPdfReportKind('alerts')}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                      pdfReportKind === 'alerts' ? 'bg-white text-slate-900 font-black' : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    Critical &amp; Low Alerts ({criticalAndLowAlertRows.length})
                  </button>
                  <button
                    type="button"
                    data-pdf-mode="full_audit"
                    onClick={() => setPdfReportKind('full_audit')}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                      pdfReportKind === 'full_audit' ? 'bg-white text-slate-900 font-black' : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    Full Catalog Audit
                  </button>
                </div>

                {/* Scope Filter for Critical & Low Alerts */}
                {pdfReportKind === 'alerts' && (
                  <select
                    data-testid="alerts-pdf-scope-select"
                    value={alertsPdfScope}
                    onChange={(e) => setAlertsPdfScope(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-600 text-white text-[11px] font-bold"
                  >
                    <option value="ALL">All Selected Godowns</option>
                    <option value="chem">Chemicals &amp; Raw Materials Only</option>
                    <option value="pack">Packing Materials Only</option>
                    <option value="fg">Finished Goods Only</option>
                  </select>
                )}

                <button
                  type="button"
                  data-testid="confirm-print-pdf-btn"
                  onClick={() => handleExecutePdfPrint(pdfReportKind)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save as PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPdfModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-200 p-4 overflow-hidden">
              <iframe
                title="Print-Ready Alerts & Inventory PDF Preview"
                srcDoc={activePdfPreviewHtml}
                className="w-full h-full bg-white rounded-xl shadow-md border border-slate-300"
              />
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          CLEAN A4 PRINT DOCUMENT — portalled to <body>
          Hidden on screen. Under @media print, index.css hides every other
          direct child of <body>, so a direct browser print of this page emits
          ONLY the title, the generated timestamp and the 4-column B&W table.
          The "PDF" button does not depend on this: it prints an isolated
          iframe document. This is the Ctrl+P safety net.
         ===================================================================== */}
      {createPortal(
        <div
          id="printable-critical-alerts-report"
          data-testid="printable-critical-alerts-report"
          className="hidden print:block"
        >
          <div className="print-alerts-header">
            <h1 className="print-alerts-title">Critical &amp; Low Stock Reorder Alerts</h1>
            <div className="print-alerts-meta" ref={printStampRef}>
              Generated: {new Date().toLocaleString('en-IN')}
            </div>
          </div>

          <table className="print-alerts-table">
            <thead>
              <tr>
                <th style={{ width: '56px', textAlign: 'center' }}>Sl. No.</th>
                <th>Item Name</th>
                <th style={{ width: '135px', textAlign: 'right' }}>Current Stock</th>
                <th style={{ width: '96px', textAlign: 'center' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {criticalAndLowAlertRows.length === 0 ? (
                <tr>
                  <td colSpan="4" style={{ textAlign: 'center', padding: '16px' }}>
                    No Critical or Low stock reorder alerts found.
                  </td>
                </tr>
              ) : (
                criticalAndLowAlertRows.map((r, idx) => (
                  <tr key={`print-alert-${r.deptKey}-${r.itemName}-${idx}`}>
                    <td style={{ textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>{idx + 1}</td>
                    <td>{r.itemName}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>{r.availableQtyText}</td>
                    <td style={{ textAlign: 'center' }}>
                      <span className={r.status === 'Critical' ? 'print-status-critical' : 'print-status-low'}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>,
        document.body
      )}
    </div>
  );
}

export default function AdvancedExportDashboardView(props) {
  return (
    <ExportErrorBoundary>
      <AdvancedExportStudioInner {...props} />
    </ExportErrorBoundary>
  );
}
