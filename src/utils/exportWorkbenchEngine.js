// =============================================================================
// NYGRA ERP — Advanced Export Workbench Core Engine
// Provides:
//   - Dynamic, reorderable, hideable column schema & format-specific mappers
//   - Pre-export Validation & Alerts Scanner (stock thresholds, negative raw
//     balances, in/out discrepancies, missing fields, DB sync staleness)
//   - Structured & schema-validated JSON payload builder
//   - Professional, multi-page A4 Landscape audit PDF report HTML builder
// =============================================================================

import { isSafeExportImageUrl } from './secureExportUtils.js';

export const DEFAULT_EXPORT_COLUMNS = [
  {
    id: 'group',
    label: 'Brand / Category',
    shortLabel: 'Brand / Cat',
    visible: true,
    align: 'left',
    excelWidth: 20,
    jsonKey: 'brandOrCategory'
  },
  {
    id: 'itemName',
    label: 'Item / Material SKU',
    shortLabel: 'Item / Material SKU',
    visible: true,
    align: 'left',
    excelWidth: 40,
    jsonKey: 'skuName'
  },
  {
    id: 'uom',
    label: 'Unit (UOM)',
    shortLabel: 'UOM',
    visible: true,
    align: 'center',
    excelWidth: 10,
    jsonKey: 'uom'
  },
  {
    id: 'opening',
    label: 'Opening Balance',
    shortLabel: 'Opening',
    visible: true,
    align: 'right',
    excelWidth: 13,
    jsonKey: 'openingQty'
  },
  {
    id: 'inQty',
    label: 'Inward (+In)',
    shortLabel: 'In (+)',
    visible: true,
    align: 'right',
    excelWidth: 13,
    jsonKey: 'inwardQty'
  },
  {
    id: 'outQty',
    label: 'Outward (-Out)',
    shortLabel: 'Out (-)',
    visible: true,
    align: 'right',
    excelWidth: 13,
    jsonKey: 'outwardQty'
  },
  {
    id: 'stock',
    label: 'Closing / Net Stock',
    shortLabel: 'Closing Stock',
    visible: true,
    align: 'right',
    excelWidth: 15,
    jsonKey: 'closingStock'
  },
  {
    id: 'limits',
    label: 'Critical & Reorder Limits',
    shortLabel: 'Crit / Reorder',
    visible: true,
    align: 'right',
    excelWidth: 16,
    jsonKey: 'thresholds'
  },
  {
    id: 'status',
    label: 'Stock Health Status',
    shortLabel: 'Status',
    visible: true,
    align: 'left',
    excelWidth: 14,
    jsonKey: 'stockStatus'
  },
  {
    id: 'unitRate',
    label: 'Unit Rate (INR)',
    shortLabel: 'Rate (INR)',
    visible: false,
    align: 'right',
    excelWidth: 14,
    jsonKey: 'unitRateInr'
  },
  {
    id: 'stockValue',
    label: 'Stock Value (INR)',
    shortLabel: 'Value (INR)',
    visible: true,
    align: 'right',
    excelWidth: 18,
    jsonKey: 'stockValueInr'
  },
  {
    id: 'batchRef',
    label: 'Latest Batch / Ref',
    shortLabel: 'Batches / Ref',
    visible: true,
    align: 'right',
    excelWidth: 24,
    jsonKey: 'latestBatchRef'
  }
];

export const EXPORT_COLUMN_PRESETS = [
  {
    id: 'executive',
    label: 'Executive Audit',
    description: 'Full ledger, thresholds, INR valuation & batch references',
    visibleIds: ['group', 'itemName', 'uom', 'opening', 'inQty', 'outQty', 'stock', 'limits', 'status', 'stockValue', 'batchRef']
  },
  {
    id: 'movement',
    label: 'Stock Movement',
    description: 'Opening, In (+), Out (-), Closing Stock & Batch Refs',
    visibleIds: ['group', 'itemName', 'uom', 'opening', 'inQty', 'outQty', 'stock', 'batchRef']
  },
  {
    id: 'alerts',
    label: 'Threshold Watch',
    description: 'SKU, Closing Stock, Critical/Reorder Limits & Health Status',
    visibleIds: ['group', 'itemName', 'uom', 'stock', 'limits', 'status', 'batchRef']
  },
  {
    id: 'valuation',
    label: 'Finance Valuation',
    description: 'SKU, Closing Stock, Unit Rate & Total Stock Value (INR)',
    visibleIds: ['group', 'itemName', 'uom', 'stock', 'unitRate', 'stockValue']
  }
];

export function cloneDefaultColumns() {
  return DEFAULT_EXPORT_COLUMNS.map((c) => ({ ...c }));
}

export function fmtExportNum(v, dec = 2) {
  const n = Number(v || 0);
  if (Number.isNaN(n)) return '0';
  const safeMax = Math.max(0, Math.min(20, Math.floor(Number(dec ?? 2) || 0)));
  if (safeMax === 0 || Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: Math.min(1, safeMax), maximumFractionDigits: safeMax });
}

export function fmtExportCurrency(v) {
  const n = Number(v || 0);
  if (Number.isNaN(n)) return '₹0';
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Extracts format-appropriate cell value(s) for a given column definition & inventory row.
 * Ensures zero truncation of SKU names or numeric precision across Excel, CSV, JSON, and PDF.
 */
export function extractRowColumnCells(row, colDef, mode = 'spreadsheet', groupLabelOverride = null) {
  switch (colDef.id) {
    case 'group':
      return {
        headers: [groupLabelOverride || colDef.label],
        widths: [colDef.excelWidth],
        values: [row.group || '']
      };
    case 'itemName':
      return {
        headers: [colDef.label],
        widths: [colDef.excelWidth],
        values: [row.itemName || '']
      };
    case 'uom':
      return {
        headers: [colDef.shortLabel],
        widths: [colDef.excelWidth],
        values: [row.uom || '']
      };
    case 'opening':
      return {
        headers: ['Opening'],
        widths: [colDef.excelWidth],
        values: [mode === 'pdf' ? fmtExportNum(row.opening) : Number(row.opening || 0)]
      };
    case 'inQty':
      return {
        headers: ['In (+)'],
        widths: [colDef.excelWidth],
        values: [mode === 'pdf' ? `+${fmtExportNum(row.inQty)}` : Number(row.inQty || 0)]
      };
    case 'outQty':
      return {
        headers: ['Out (-)'],
        widths: [colDef.excelWidth],
        values: [mode === 'pdf' ? `-${fmtExportNum(row.outQty)}` : Number(row.outQty || 0)]
      };
    case 'stock':
      return {
        headers: ['Closing / Net Stock'],
        widths: [colDef.excelWidth],
        values: [mode === 'pdf' ? `${fmtExportNum(row.stock)} ${row.uom || ''}`.trim() : Number(row.stock || 0)]
      };
    case 'limits':
      if (mode === 'pdf') {
        return {
          headers: ['Crit / Reorder'],
          widths: [colDef.excelWidth],
          values: [`${fmtExportNum(row.criticalLimit, 0)} / ${fmtExportNum(row.reorderLimit, 0)}`]
        };
      }
      return {
        headers: ['Critical Limit', 'Reorder Limit'],
        widths: [13, 13],
        values: [Number(row.criticalLimit || 0), Number(row.reorderLimit || 0)]
      };
    case 'status':
      return {
        headers: ['Stock Status'],
        widths: [colDef.excelWidth],
        values: [row.status || 'Healthy']
      };
    case 'unitRate':
      return {
        headers: ['Unit Rate (INR)'],
        widths: [colDef.excelWidth],
        values: [mode === 'pdf' ? fmtExportCurrency(row.unitRate) : Number(row.unitRate || 0)]
      };
    case 'stockValue':
      return {
        headers: ['Stock Value (INR)'],
        widths: [colDef.excelWidth],
        values: [mode === 'pdf' ? fmtExportCurrency(row.stockValue) : Number(row.stockValue || 0)]
      };
    case 'batchRef':
      return {
        headers: ['Latest Batch / Ref'],
        widths: [colDef.excelWidth],
        values: [row.lastBatchRef || '—']
      };
    default:
      return { headers: [colDef.label], widths: [16], values: [''] };
  }
}

/**
 * Builds an ordered spreadsheet AOA (headers, widths, data rows) strictly honoring
 * the user's visible & reordered columns.
 */
export function buildOrderedSheetAoa({
  title,
  rows,
  visibleColumns,
  groupLabel = 'Brand / Category',
  includeDepartmentCol = false,
  departmentLabel = '',
  exportedBy = 'Super Admin',
  filterSummary = 'All SKUs'
}) {
  const exportedAt = new Date().toLocaleString('en-IN');
  const headers = includeDepartmentCol ? ['Department / Godown'] : ['#'];
  const colWidths = includeDepartmentCol ? [22] : [6];

  const sampleRow = rows[0] || {
    group: '',
    itemName: '',
    uom: '',
    opening: 0,
    inQty: 0,
    outQty: 0,
    stock: 0,
    criticalLimit: 0,
    reorderLimit: 0,
    status: 'Healthy',
    unitRate: 0,
    stockValue: 0,
    lastBatchRef: ''
  };

  visibleColumns.forEach((colDef) => {
    const meta = extractRowColumnCells(sampleRow, colDef, 'spreadsheet', colDef.id === 'group' ? groupLabel : null);
    headers.push(...meta.headers);
    colWidths.push(...meta.widths);
  });

  const dataRows = rows.map((r, idx) => {
    const out = includeDepartmentCol ? [departmentLabel || r.department || ''] : [idx + 1];
    visibleColumns.forEach((colDef) => {
      const cell = extractRowColumnCells(r, colDef, 'spreadsheet', colDef.id === 'group' ? groupLabel : null);
      out.push(...cell.values);
    });
    return out;
  });

  return {
    headers,
    colWidths,
    dataRows,
    aoa: [
      [title],
      [`Generated: ${exportedAt}`, `Authorized By: ${exportedBy}`, `Filters: ${filterSummary}`, `Rows: ${rows.length}`],
      headers,
      ...dataRows
    ]
  };
}

/**
 * Runs a comprehensive Pre-Export Validation & Alerts Audit across selected godowns:
 *  - DB sync delay / fallback notification
 *  - Negative raw balances & inward/outward movement discrepancies
 *  - Critical stockout & low-stock threshold alerts
 *  - Missing required metadata fields (SKU, UOM, Brand/Category, zero valuation rate)
 *  - Incomplete/filtered dataset notifications
 */
export function runExportValidationAudit({
  sources,
  visibleColumns,
  fgRows = [],
  chemRows = [],
  packRows = [],
  batchRows = [],
  unfilteredCounts = { fg: 0, chem: 0, pack: 0 },
  syncError = '',
  lastSyncedEpoch = 0,
  isSyncing = false,
  filtersActive = false
}) {
  const issues = [];
  const negativeBalanceItems = [];
  const discrepancyItems = [];
  const missingFieldItems = [];
  const criticalItems = [];
  const lowStockItems = [];

  const selectedGodownCount = ['fg', 'chem', 'pack', 'batches'].filter((k) => sources[k]).length;
  const visibleColCount = visibleColumns.length;

  if (selectedGodownCount === 0) {
    issues.push({
      id: 'no-godown',
      severity: 'blocker',
      category: 'CONFIGURATION',
      title: 'No Godown or Data Source Selected',
      detail: 'Select at least one godown (Main Godown FG, Chemicals, Packing, or Batches) in Step 1 before executing an export.'
    });
  }

  if (visibleColCount === 0) {
    issues.push({
      id: 'no-columns',
      severity: 'blocker',
      category: 'SCHEMA',
      title: 'Zero Export Columns Visible',
      detail: 'Enable at least one column in Step 2 (Customize Export Columns) so exported reports contain valid fields.'
    });
  }

  // Sync health & freshness checks
  const now = Date.now();
  const syncAgeMinutes = lastSyncedEpoch > 0 ? Math.floor((now - lastSyncedEpoch) / 60000) : null;
  if (syncError) {
    issues.push({
      id: 'sync-fallback',
      severity: 'warning',
      category: 'SYNC',
      title: 'Live Database Sync Fallback Active',
      detail: `${syncError} Click "Refresh Live Data" to synchronize authoritative SQLite balances before auditing.`
    });
  } else if (!isSyncing && syncAgeMinutes !== null && syncAgeMinutes >= 5) {
    issues.push({
      id: 'sync-stale',
      severity: 'warning',
      category: 'SYNC',
      title: `Database Snapshot Is ${syncAgeMinutes} Minutes Old`,
      detail: 'Refresh Live Data in Step 1 to capture the latest factory receipts, issues, and dispatches.'
    });
  }

  // Scan every selected godown's rows for anomalies
  const inspectGodown = (deptKey, deptLabel, rows) => {
    rows.forEach((r) => {
      const rawBal = Number(r.rawBalance ?? r.stock ?? 0);
      const totalAvailable = Number(r.opening || 0) + Number(r.inQty || 0);
      const totalOutflow = Number(r.outQty || 0) + Number(r.damageQty || 0);

      if (rawBal < -0.001) {
        negativeBalanceItems.push({
          deptKey,
          deptLabel,
          sku: r.itemName,
          group: r.group,
          rawBalance: rawBal,
          opening: r.opening,
          inQty: r.inQty,
          outQty: r.outQty,
          uom: r.uom
        });
      }

      if (totalOutflow > totalAvailable + 0.001) {
        discrepancyItems.push({
          deptKey,
          deptLabel,
          sku: r.itemName,
          group: r.group,
          delta: +(totalOutflow - totalAvailable).toFixed(2),
          opening: r.opening,
          inQty: r.inQty,
          outQty: totalOutflow,
          uom: r.uom
        });
      }

      const missing = [];
      if (!String(r.itemName || '').trim()) missing.push('SKU Name');
      if (!String(r.uom || '').trim()) missing.push('UOM');
      if (!String(r.group || '').trim()) missing.push('Brand/Category');
      if (!Number.isFinite(Number(r.unitRate)) || Number(r.unitRate) <= 0) missing.push('Unit Rate');
      if (missing.length > 0) {
        missingFieldItems.push({
          deptKey,
          deptLabel,
          sku: r.itemName || '(Unnamed SKU)',
          missingFields: missing
        });
      }

      if (r.status === 'Critical') {
        criticalItems.push({ deptKey, deptLabel, sku: r.itemName, stock: r.stock, limit: r.criticalLimit, uom: r.uom });
      } else if (r.status === 'Low Stock') {
        lowStockItems.push({ deptKey, deptLabel, sku: r.itemName, stock: r.stock, limit: r.reorderLimit, uom: r.uom });
      }
    });
  };

  if (sources.fg) inspectGodown('fg', 'Main Godown FG', fgRows);
  if (sources.chem) inspectGodown('chem', 'Chemical Inventory', chemRows);
  if (sources.pack) inspectGodown('pack', 'Packing Section', packRows);

  if (negativeBalanceItems.length > 0) {
    issues.push({
      id: 'negative-balances',
      severity: 'critical',
      category: 'DISCREPANCY',
      title: `${negativeBalanceItems.length} Negative Ledger Balance${negativeBalanceItems.length === 1 ? '' : 's'} Detected`,
      detail: `Raw balance (Opening + In - Out) drops below 0 for ${negativeBalanceItems.slice(0, 3).map((x) => x.sku).join(', ')}${negativeBalanceItems.length > 3 ? ` +${negativeBalanceItems.length - 3} more` : ''}.`
    });
  }

  if (discrepancyItems.length > 0 && discrepancyItems.length !== negativeBalanceItems.length) {
    issues.push({
      id: 'inout-discrepancy',
      severity: 'warning',
      category: 'DISCREPANCY',
      title: `${discrepancyItems.length} Inward/Outward Movement Discrepanc${discrepancyItems.length === 1 ? 'y' : 'ies'}`,
      detail: 'Outward + damage quantities exceed Opening + Inward receipts on flagged SKUs.'
    });
  }

  if (criticalItems.length > 0) {
    issues.push({
      id: 'critical-stock',
      severity: 'critical',
      category: 'THRESHOLD',
      title: `${criticalItems.length} Critical Stockout Alert${criticalItems.length === 1 ? '' : 's'}`,
      detail: `SKUs at or below critical threshold: ${criticalItems.slice(0, 3).map((x) => `${x.sku} (${fmtExportNum(x.stock)} ${x.uom})`).join(', ')}${criticalItems.length > 3 ? ` +${criticalItems.length - 3} more` : ''}.`
    });
  }

  if (lowStockItems.length > 0) {
    issues.push({
      id: 'low-stock',
      severity: 'warning',
      category: 'THRESHOLD',
      title: `${lowStockItems.length} Low Stock Reorder Alert${lowStockItems.length === 1 ? '' : 's'}`,
      detail: 'Items are below configured reorder limits and queued for procurement/production review.'
    });
  }

  if (missingFieldItems.length > 0) {
    issues.push({
      id: 'missing-fields',
      severity: 'warning',
      category: 'DATA_QUALITY',
      title: `${missingFieldItems.length} SKU${missingFieldItems.length === 1 ? '' : 's'} Missing Required Fields`,
      detail: `Check missing UOM, Brand/Category, or Unit Rate on: ${missingFieldItems.slice(0, 3).map((x) => `${x.sku} (${x.missingFields.join('/')})`).join(', ')}.`
    });
  }

  const totalUnfilteredSelected =
    (sources.fg ? unfilteredCounts.fg : 0) +
    (sources.chem ? unfilteredCounts.chem : 0) +
    (sources.pack ? unfilteredCounts.pack : 0);
  const totalFilteredSelected =
    (sources.fg ? fgRows.length : 0) +
    (sources.chem ? chemRows.length : 0) +
    (sources.pack ? packRows.length : 0);

  if (filtersActive && totalFilteredSelected < totalUnfilteredSelected) {
    issues.push({
      id: 'filtered-subset',
      severity: 'info',
      category: 'SEGMENTATION',
      title: `Exporting Filtered Subset (${totalFilteredSelected} of ${totalUnfilteredSelected} SKUs)`,
      detail: 'Active brand/category, status, search, or item filters are narrowing the export scope. Clear filters if you need the complete catalog.'
    });
  }

  if (selectedGodownCount > 0 && totalFilteredSelected === 0 && (!sources.batches || batchRows.length === 0)) {
    issues.push({
      id: 'empty-result',
      severity: 'blocker',
      category: 'SEGMENTATION',
      title: 'Zero Records Match Active Filters',
      detail: 'Adjust or clear your Category/Brand, Status, or Search filter so the export contains data rows.'
    });
  }

  const blockerCount = issues.filter((i) => i.severity === 'blocker').length;
  const criticalCount = issues.filter((i) => i.severity === 'critical').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return {
    status: blockerCount > 0 ? 'BLOCKED' : criticalCount > 0 || warningCount > 0 ? 'WARNINGS' : 'READY',
    canExport: blockerCount === 0,
    syncHealthy: !syncError && (syncAgeMinutes === null || syncAgeMinutes < 5),
    syncAgeMinutes,
    blockerCount,
    criticalCount,
    warningCount,
    counts: {
      selectedGodowns: selectedGodownCount,
      visibleColumns: visibleColCount,
      exportedSkus: totalFilteredSelected,
      unfilteredSkus: totalUnfilteredSelected,
      exportedBatches: sources.batches ? batchRows.length : 0,
      criticalSkus: criticalItems.length,
      lowStockSkus: lowStockItems.length,
      negativeBalances: negativeBalanceItems.length,
      discrepancies: discrepancyItems.length,
      missingFields: missingFieldItems.length
    },
    issues,
    negativeBalanceItems,
    discrepancyItems,
    missingFieldItems,
    criticalItems,
    lowStockItems
  };
}

/**
 * Projects an inventory row into a clean, ordered JSON object strictly honoring
 * the operator's selected & reordered columns.
 */
function projectRowToJson(row, visibleColumns) {
  const projected = {};
  visibleColumns.forEach((col) => {
    switch (col.id) {
      case 'group':
        projected[col.jsonKey] = row.group || '';
        break;
      case 'itemName':
        projected[col.jsonKey] = row.itemName || '';
        break;
      case 'uom':
        projected[col.jsonKey] = row.uom || '';
        break;
      case 'opening':
        projected[col.jsonKey] = Number(row.opening || 0);
        break;
      case 'inQty':
        projected[col.jsonKey] = Number(row.inQty || 0);
        break;
      case 'outQty':
        projected[col.jsonKey] = Number(row.outQty || 0);
        break;
      case 'stock':
        projected[col.jsonKey] = Number(row.stock || 0);
        if (Number(row.rawBalance ?? row.stock) < 0) {
          projected.rawLedgerBalance = Number(row.rawBalance);
        }
        break;
      case 'limits':
        projected.criticalLimit = Number(row.criticalLimit || 0);
        projected.reorderLimit = Number(row.reorderLimit || 0);
        break;
      case 'status':
        projected[col.jsonKey] = row.status || 'Healthy';
        break;
      case 'unitRate':
        projected[col.jsonKey] = Number(row.unitRate || 0);
        break;
      case 'stockValue':
        projected[col.jsonKey] = Number(row.stockValue || 0);
        break;
      case 'batchRef':
        projected[col.jsonKey] = row.lastBatchRef || '';
        break;
      default:
        break;
    }
  });
  return projected;
}

/**
 * Generates & self-validates a structured JSON export payload reflecting
 * filtered multi-godown hierarchies, active column mapping, and audit findings.
 */
export function buildValidatedJsonPayload({
  brandAppName,
  brandDocHeader,
  authorizedBy,
  sources,
  filters,
  visibleColumns,
  aggregated,
  validationAudit,
  lastSyncedAt
}) {
  const godowns = {};
  if (sources.fg) {
    godowns.mainGodownFG = {
      godownCode: 'U-GODOWN-FG',
      label: 'Main Godown FG',
      skuCount: aggregated.fgRows.length,
      totalNetQty: +Number(aggregated.totals.fgQty || 0).toFixed(2),
      totalValuationInr: +Number(aggregated.totals.fgValue || 0).toFixed(2),
      criticalAlerts: aggregated.totals.fgCrit,
      lowStockAlerts: aggregated.totals.fgLow,
      items: aggregated.fgRows.map((r) => projectRowToJson(r, visibleColumns))
    };
  }
  if (sources.chem) {
    godowns.chemicalInventory = {
      godownCode: 'U-GODOWN-CHEM',
      label: 'Chemical Inventory',
      skuCount: aggregated.chemRows.length,
      totalNetQty: +Number(aggregated.totals.chemQty || 0).toFixed(2),
      totalValuationInr: +Number(aggregated.totals.chemValue || 0).toFixed(2),
      criticalAlerts: aggregated.totals.chemCrit,
      lowStockAlerts: aggregated.totals.chemLow,
      items: aggregated.chemRows.map((r) => projectRowToJson(r, visibleColumns))
    };
  }
  if (sources.pack) {
    godowns.packingSection = {
      godownCode: 'U-GODOWN-PACK',
      label: 'Packing Section',
      skuCount: aggregated.packRows.length,
      totalNetQty: +Number(aggregated.totals.packQty || 0).toFixed(2),
      totalValuationInr: +Number(aggregated.totals.packValue || 0).toFixed(2),
      criticalAlerts: aggregated.totals.packCrit,
      lowStockAlerts: aggregated.totals.packLow,
      items: aggregated.packRows.map((r) => projectRowToJson(r, visibleColumns))
    };
  }

  const payload = {
    schemaVersion: '2.0.0',
    metadata: {
      system: brandAppName,
      organization: brandDocHeader,
      exportedAt: new Date().toISOString(),
      authorizedBy,
      syncStatus: validationAudit.syncHealthy ? 'LIVE_SYNCED' : 'FALLBACK_OR_STALE',
      lastSyncedAt: lastSyncedAt || null
    },
    filtersApplied: {
      godowns: Object.keys(sources).filter((k) => sources[k]),
      categoryOrBrand: filters.categoryFilter || 'ALL',
      stockStatus: filters.statusFilter || 'ALL',
      searchQuery: filters.searchQuery || '',
      selectedItemCount: filters.selectedSkusCount || 0,
      includeBottlesAndBoxes: Boolean(filters.includeBottlesAndBoxes)
    },
    activeColumnSchema: visibleColumns.map((c, idx) => ({
      order: idx + 1,
      id: c.id,
      label: c.label,
      jsonKey: c.jsonKey
    })),
    validationSummary: {
      status: validationAudit.status,
      counts: validationAudit.counts,
      alerts: validationAudit.issues.map((i) => ({
        severity: i.severity,
        category: i.category,
        title: i.title,
        detail: i.detail
      }))
    },
    grandSummary: {
      totalSkusExported: validationAudit.counts.exportedSkus,
      totalBatchesExported: validationAudit.counts.exportedBatches,
      grandValuationInr: +Number(aggregated.totals.grandValue || 0).toFixed(2)
    },
    godowns,
    batches: sources.batches ? aggregated.batchRows : []
  };

  const jsonString = JSON.stringify(payload, null, 2);

  // Strict schema & JSON parse round-trip verification
  const validationIssues = [];
  try {
    const reparsed = JSON.parse(jsonString);
    if (reparsed.schemaVersion !== '2.0.0') validationIssues.push('Schema version mismatch');
    if (!reparsed.metadata?.exportedAt) validationIssues.push('Missing ISO exportedAt timestamp');
    if (!Array.isArray(reparsed.activeColumnSchema) || reparsed.activeColumnSchema.length === 0) {
      validationIssues.push('Active column schema is empty');
    }
  } catch (err) {
    validationIssues.push(`Serialization failed: ${err.message}`);
  }

  const byteSize =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(jsonString).byteLength
      : jsonString.length;

  return {
    payload,
    jsonString,
    validation: {
      valid: validationIssues.length === 0,
      sizeBytes: byteSize,
      totalRecords: validationAudit.counts.exportedSkus + validationAudit.counts.exportedBatches,
      issues: validationIssues
    }
  };
}

/**
 * Generates a self-contained, audit-grade A4 Landscape HTML document suitable
 * for crisp PDF saving/printing with official company header, multi-godown
 * executive summary, alerts callout, custom column ordering, and clean pagination.
 */
export function buildAuditPdfHtml({
  brandAppName,
  brandDocHeader,
  brandTagline = '',
  brandMonogram = 'NY',
  brandPrimaryColor = '#0F3460',
  brandLogoUrl = '',
  authorizedBy,
  lastSyncedAt,
  sources,
  filters,
  visibleColumns,
  aggregated,
  validationAudit
}) {
  const generatedAt = new Date().toLocaleString('en-IN');
  const safePrimary = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(brandPrimaryColor) ? brandPrimaryColor : '#0F3460';

  const renderGodownSection = (title, code, rows, groupHeader) => {
    const headerCells = visibleColumns
      .map((col) => {
        const lbl = col.id === 'group' ? groupHeader : col.shortLabel;
        const alignCls = col.align === 'right' ? 'num' : col.align === 'center' ? 'ctr' : '';
        return `<th class="${alignCls}">${escapeHtml(lbl)}</th>`;
      })
      .join('');

    const bodyRows =
      rows.length === 0
        ? `<tr><td colspan="${visibleColumns.length + 1}" class="empty">No matching records in this godown for the active filters.</td></tr>`
        : rows
            .map((r, idx) => {
              const cells = visibleColumns
                .map((col) => {
                  const { values } = extractRowColumnCells(r, col, 'pdf', groupHeader);
                  const val = values[0];
                  const alignCls = col.align === 'right' ? 'num' : col.align === 'center' ? 'ctr' : '';
                  if (col.id === 'status') {
                    const cls =
                      r.status === 'Critical' ? 'pill-crit' : r.status === 'Low Stock' ? 'pill-low' : 'pill-ok';
                    return `<td><span class="pill ${cls}">${escapeHtml(val)}</span></td>`;
                  }
                  if (col.id === 'itemName') {
                    const negTag =
                      Number(r.rawBalance ?? r.stock) < -0.001
                        ? ` <span class="pill pill-crit">NEG RAW: ${fmtExportNum(r.rawBalance)}</span>`
                        : '';
                    return `<td class="sku-cell">${escapeHtml(val)}${negTag}</td>`;
                  }
                  return `<td class="${alignCls}">${escapeHtml(val)}</td>`;
                })
                .join('');
              return `<tr><td class="ctr muted">${idx + 1}</td>${cells}</tr>`;
            })
            .join('');

    const sectionValue = rows.reduce((s, r) => s + Number(r.stockValue || 0), 0);
    const sectionCrit = rows.filter((r) => r.status === 'Critical').length;
    const sectionLow = rows.filter((r) => r.status === 'Low Stock').length;

    return `
      <section class="section">
        <div class="section-head">
          <div>
            <span class="code">${escapeHtml(code)}</span>
            <h3>${escapeHtml(title)}</h3>
          </div>
          <div class="section-meta">
            <span><strong>${rows.length}</strong> SKUs</span>
            <span>Valuation: <strong>${escapeHtml(fmtExportCurrency(sectionValue))}</strong></span>
            ${sectionCrit > 0 ? `<span class="crit-txt">${sectionCrit} Critical</span>` : ''}
            ${sectionLow > 0 ? `<span class="low-txt">${sectionLow} Low Stock</span>` : ''}
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th class="ctr" style="width:28px">#</th>
              ${headerCells}
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>
      </section>
    `;
  };

  const batchesSection = sources.batches
    ? `
      <section class="section">
        <div class="section-head">
          <div>
            <span class="code">PRODUCTION</span>
            <h3>Batch Traceability Register</h3>
          </div>
          <div class="section-meta"><span><strong>${aggregated.batchRows.length}</strong> Batches</span></div>
        </div>
        <table>
          <thead>
            <tr>
              <th class="ctr" style="width:28px">#</th>
              <th>Batch Code</th>
              <th>Product / Formula</th>
              <th>Brand</th>
              <th class="num">Quantity</th>
              <th>Status</th>
              <th class="num">Date</th>
            </tr>
          </thead>
          <tbody>
            ${
              aggregated.batchRows.length === 0
                ? '<tr><td colspan="7" class="empty">No production batches match active filters.</td></tr>'
                : aggregated.batchRows
                    .map(
                      (b, i) => `
                  <tr>
                    <td class="ctr muted">${i + 1}</td>
                    <td class="mono">${escapeHtml(b.batchNo)}</td>
                    <td class="sku-cell">${escapeHtml(b.productName)}</td>
                    <td>${escapeHtml(b.brand)}</td>
                    <td class="num">${escapeHtml(`${fmtExportNum(b.quantity)} ${b.uom}`)}</td>
                    <td><span class="pill pill-ok">${escapeHtml(b.status)}</span></td>
                    <td class="num mono">${escapeHtml(b.date)}</td>
                  </tr>
                `
                    )
                    .join('')
            }
          </tbody>
        </table>
      </section>
    `
    : '';

  const alertsBlock =
    validationAudit.issues.length > 0
      ? `
      <div class="alerts-box">
        <div class="alerts-title">Pre-Export Validation &amp; Stock Threshold Findings (${validationAudit.issues.length})</div>
        <ul>
          ${validationAudit.issues
            .map(
              (iss) =>
                `<li><span class="sev sev-${escapeHtml(iss.severity)}">${escapeHtml(iss.severity.toUpperCase())}</span> <strong>${escapeHtml(iss.title)}:</strong> ${escapeHtml(iss.detail)}</li>`
            )
            .join('')}
        </ul>
      </div>
    `
      : `
      <div class="alerts-box ok-box">
        <div class="alerts-title">Pre-Export Integrity Check: PASSED</div>
        <div>All selected godowns passed sync freshness, required-field, and balance reconciliation checks.</div>
      </div>
    `;

  const logoBlock = isSafeExportImageUrl(brandLogoUrl)
    ? `<img src="${escapeHtml(brandLogoUrl)}" alt="${escapeHtml(brandAppName)}" class="brand-logo" />`
    : `<div class="monogram">${escapeHtml(brandMonogram)}</div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(brandAppName)} — Official Multi-Godown Inventory Audit Report</title>
  <style>
    @page { size: A4 landscape; margin: 10mm 10mm 12mm 10mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #0F172A;
      background: #FFFFFF;
      margin: 0;
      padding: 16px;
      font-size: 10px;
      line-height: 1.4;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2.5px solid ${safePrimary};
      padding-bottom: 10px;
      margin-bottom: 12px;
      gap: 16px;
    }
    .brand-left { display: flex; align-items: center; gap: 10px; }
    .monogram {
      width: 38px; height: 38px; border-radius: 9px; background: ${safePrimary}; color: #fff;
      display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 13px;
    }
    .brand-logo { width: 38px; height: 38px; object-fit: contain; border-radius: 6px; }
    .org-title { font-size: 15px; font-weight: 900; color: ${safePrimary}; letter-spacing: -0.02em; }
    .org-sub { font-size: 10px; color: #475569; font-weight: 600; }
    .meta-right { text-align: right; font-size: 9.5px; color: #334155; }
    .meta-right strong { color: #0F172A; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 8px;
      margin-bottom: 12px;
    }
    .kpi {
      border: 1px solid #CBD5E1;
      border-radius: 8px;
      padding: 8px 10px;
      background: #F8FAFC;
      page-break-inside: avoid;
    }
    .kpi-lbl { font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #64748B; letter-spacing: 0.04em; }
    .kpi-val { font-size: 14px; font-weight: 900; color: ${safePrimary}; margin-top: 2px; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 8.5px; color: #475569; margin-top: 2px; }
    .alerts-box {
      border: 1px solid #FCD34D;
      background: #FFFBEB;
      border-radius: 8px;
      padding: 8px 12px;
      margin-bottom: 14px;
      page-break-inside: avoid;
    }
    .ok-box { border-color: #6EE7B7; background: #ECFDF5; color: #065F46; }
    .alerts-title { font-weight: 900; font-size: 10px; text-transform: uppercase; margin-bottom: 4px; color: #78350F; }
    .ok-box .alerts-title { color: #065F46; }
    .alerts-box ul { margin: 0; padding-left: 16px; }
    .alerts-box li { margin-bottom: 2px; font-size: 9.5px; }
    .sev { display: inline-block; padding: 1px 5px; border-radius: 4px; font-size: 8px; font-weight: 900; margin-right: 4px; }
    .sev-critical, .sev-blocker { background: #FEE2E2; color: #991B1B; }
    .sev-warning { background: #FEF3C7; color: #92400E; }
    .sev-info { background: #DBEAFE; color: #1E40AF; }
    .section { margin-bottom: 16px; }
    .section-head {
      display: flex; justify-content: space-between; align-items: center;
      background: #F1F5F9; border: 1px solid #CBD5E1; border-bottom: none;
      border-radius: 8px 8px 0 0; padding: 6px 10px;
      page-break-after: avoid;
    }
    .section-head h3 { margin: 2px 0 0; font-size: 11.5px; font-weight: 900; color: #0F172A; }
    .code { font-family: monospace; font-size: 8.5px; font-weight: 800; color: ${safePrimary}; letter-spacing: 0.05em; }
    .section-meta { display: flex; gap: 10px; font-size: 9.5px; color: #334155; }
    .crit-txt { color: #B91C1C; font-weight: 800; }
    .low-txt { color: #B45309; font-weight: 800; }
    table { width: 100%; border-collapse: collapse; border: 1px solid #CBD5E1; font-size: 9.2px; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th {
      background: ${safePrimary}; color: #FFFFFF; font-weight: 800; text-transform: uppercase;
      font-size: 8.2px; letter-spacing: 0.03em; padding: 5px 6px; border: 1px solid #1E293B; text-align: left;
    }
    td {
      padding: 4.5px 6px; border: 1px solid #E2E8F0; vertical-align: top; color: #0F172A;
      word-break: break-word;
    }
    tbody tr:nth-child(even) { background: #F8FAFC; }
    .sku-cell { font-weight: 700; min-width: 145px; }
    .num { text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .ctr { text-align: center; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; white-space: nowrap; }
    .muted { color: #64748B; }
    .empty { text-align: center; padding: 14px; color: #64748B; font-style: italic; }
    .pill { display: inline-block; padding: 1px 6px; border-radius: 999px; font-size: 8px; font-weight: 800; white-space: nowrap; }
    .pill-crit { background: #FEE2E2; color: #991B1B; border: 1px solid #FCA5A5; }
    .pill-low { background: #FEF3C7; color: #92400E; border: 1px solid #FCD34D; }
    .pill-ok { background: #D1FAE5; color: #065F46; border: 1px solid #6EE7B7; }
    .signoff {
      margin-top: 18px; padding-top: 10px; border-top: 1.5px solid #CBD5E1;
      display: flex; justify-content: space-between; align-items: flex-end; gap: 16px;
      page-break-inside: avoid;
    }
    .sig-box { width: 220px; text-align: center; font-size: 9px; color: #475569; }
    .sig-line { border-top: 1px solid #64748B; margin-top: 26px; padding-top: 4px; font-weight: 800; color: #0F172A; }
    @media print {
      body { padding: 0; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <header class="doc-header">
    <div class="brand-left">
      ${logoBlock}
      <div>
        <div class="org-title">${escapeHtml(brandDocHeader)}</div>
        <div class="org-sub">${escapeHtml(brandAppName)}${brandTagline ? ` · ${escapeHtml(brandTagline)}` : ''} — Official Multi-Godown Inventory &amp; Valuation Audit Report</div>
      </div>
    </div>
    <div class="meta-right">
      <div><strong>Generated:</strong> ${escapeHtml(generatedAt)}</div>
      <div><strong>Authorized By:</strong> ${escapeHtml(authorizedBy)}</div>
      <div><strong>DB Sync:</strong> ${escapeHtml(lastSyncedAt || 'Live ERP State')} · <strong>Filter:</strong> ${escapeHtml(filters.categoryFilter || 'ALL')} / ${escapeHtml(filters.statusFilter || 'ALL')}</div>
    </div>
  </header>

  <div class="kpi-grid">
    <div class="kpi">
      <div class="kpi-lbl">Grand Valuation (INR)</div>
      <div class="kpi-val">${escapeHtml(fmtExportCurrency(aggregated.totals.grandValue))}</div>
      <div class="kpi-sub">${validationAudit.counts.exportedSkus} SKUs across ${validationAudit.counts.selectedGodowns} sources</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Main Godown FG</div>
      <div class="kpi-val">${sources.fg ? escapeHtml(fmtExportCurrency(aggregated.totals.fgValue)) : 'Excluded'}</div>
      <div class="kpi-sub">${sources.fg ? `${aggregated.fgRows.length} SKUs · ${aggregated.totals.fgCrit} Crit` : 'Not selected'}</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Chemical Inventory</div>
      <div class="kpi-val">${sources.chem ? escapeHtml(fmtExportCurrency(aggregated.totals.chemValue)) : 'Excluded'}</div>
      <div class="kpi-sub">${sources.chem ? `${aggregated.chemRows.length} SKUs · ${aggregated.totals.chemCrit} Crit` : 'Not selected'}</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Packing Section</div>
      <div class="kpi-val">${sources.pack ? escapeHtml(fmtExportCurrency(aggregated.totals.packValue)) : 'Excluded'}</div>
      <div class="kpi-sub">${sources.pack ? `${aggregated.packRows.length} SKUs · ${aggregated.totals.packCrit} Crit` : 'Not selected'}</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Threshold &amp; Audit Alerts</div>
      <div class="kpi-val">${validationAudit.counts.criticalSkus + validationAudit.counts.lowStockSkus}</div>
      <div class="kpi-sub">${validationAudit.counts.criticalSkus} Critical · ${validationAudit.counts.lowStockSkus} Low · ${validationAudit.counts.negativeBalances} Neg</div>
    </div>
  </div>

  ${alertsBlock}

  ${sources.fg ? renderGodownSection('Main Godown Finished Goods', 'U-GODOWN-FG', aggregated.fgRows, 'Brand') : ''}
  ${sources.chem ? renderGodownSection('Chemical Inventory Godown', 'U-GODOWN-CHEM', aggregated.chemRows, 'Category') : ''}
  ${sources.pack ? renderGodownSection('Packing Materials Section', 'U-GODOWN-PACK', aggregated.packRows, 'Category') : ''}
  ${batchesSection}

  <footer class="signoff">
    <div style="font-size:8.5px;color:#64748B;">
      <strong>Audit Statement:</strong> Generated directly from ${escapeHtml(brandAppName)} Advanced Export Workbench.<br />
      Columns included (${visibleColumns.length}): ${escapeHtml(visibleColumns.map((c) => c.shortLabel).join(' → '))}
    </div>
    <div style="display:flex;gap:24px;">
      <div class="sig-box"><div class="sig-line">Inventory Operations In-Charge</div></div>
      <div class="sig-box"><div class="sig-line">Super Admin / Management Approval</div></div>
    </div>
  </footer>
</body>
</html>`;
}

/**
 * Collects and normalizes ONLY Critical and Low Stock alert rows across active
 * godowns (Chemicals / Raw Materials, Packing Materials, and Finished Goods),
 * sorted with CRITICAL items first, then LOW items, then alphabetically.
 */
export function collectCriticalAndLowAlertRows({
  sources = { fg: true, chem: true, pack: true },
  fgRows = [],
  chemRows = [],
  packRows = [],
  scopeFilter = 'ALL' // 'ALL' | 'chem' | 'pack' | 'fg'
}) {
  const rows = [];

  const isAlertStatus = (status) => {
    const s = String(status || '').trim().toLowerCase();
    return s === 'critical' || s === 'low stock' || s === 'low';
  };

  const normalizeStatus = (status) => {
    const s = String(status || '').trim().toLowerCase();
    return s === 'critical' ? 'Critical' : 'Low';
  };

  const pushRows = (list, deptKey, categoryPrefix) => {
    list.forEach((r) => {
      if (!isAlertStatus(r?.status)) return;
      const subCat = String(r.group || '').trim();
      const categoryLabel = subCat ? `${categoryPrefix} — ${subCat}` : categoryPrefix;
      const uom = String(r.uom || '').trim() || 'Units';
      const critLim = Number(r.criticalLimit ?? 0);
      const reordLim = Number(r.reorderLimit ?? 0);
      const thresholdText =
        critLim > 0 || reordLim > 0
          ? `Min: ${fmtExportNum(critLim, 0)} / Reorder: ${fmtExportNum(reordLim, 0)} ${uom}`
          : '—';

      rows.push({
        deptKey,
        itemName: String(r.itemName || '(Unnamed Material)'),
        category: categoryLabel,
        availableQty: Number(r.stock || 0),
        availableQtyText: `${fmtExportNum(r.stock)} ${uom}`,
        uom,
        criticalLimit: critLim,
        reorderLimit: reordLim,
        thresholdText,
        status: normalizeStatus(r.status)
      });
    });
  };

  const wantChem = scopeFilter === 'chem' || (scopeFilter === 'ALL' && sources.chem !== false);
  const wantPack = scopeFilter === 'pack' || (scopeFilter === 'ALL' && sources.pack !== false);
  const wantFg = scopeFilter === 'fg' || (scopeFilter === 'ALL' && sources.fg !== false);

  if (wantChem) pushRows(chemRows, 'chem', 'Chemical / Raw Material');
  if (wantPack) pushRows(packRows, 'pack', 'Packing Material');
  if (wantFg) pushRows(fgRows, 'fg', 'Finished Goods (Main Godown)');

  rows.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'Critical' ? -1 : 1;
    if (a.deptKey !== b.deptKey) {
      const order = { chem: 0, pack: 1, fg: 2 };
      return (order[a.deptKey] ?? 9) - (order[b.deptKey] ?? 9);
    }
    return a.itemName.localeCompare(b.itemName);
  });

  return rows;
}

/**
 * Generates a minimalist, clean, high-contrast black-and-white A4 printable HTML
 * report containing ONLY the Critical & Low stock reorder alerts list:
 *  - Simple report title ("Critical & Low Stock Reorder Alerts") + generated date/time
 *  - Followed directly by a crisp 4-column B&W table:
 *      Sl. No. | Item Name | Current Stock | Status
 *  - Zero dashboard UI, zero sidebars, zero buttons, zero colored/dark backgrounds.
 */
export function buildCriticalAlertsPdfHtml({
  alertRows = [],
  generatedAt = null
}) {
  const exportTimestamp =
    generatedAt ||
    new Date().toLocaleString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

  const tableRowsHtml =
    alertRows.length === 0
      ? `<tr><td colspan="4" class="empty-cell">No Critical or Low stock reorder alerts found.</td></tr>`
      : alertRows
          .map(
            (r, idx) => `
          <tr>
            <td class="col-sl">${idx + 1}</td>
            <td class="col-item">${escapeHtml(r.itemName)}</td>
            <td class="col-qty">${escapeHtml(r.availableQtyText)}</td>
            <td class="col-status">
              <span class="status-badge ${r.status === 'Critical' ? 'status-critical' : 'status-low'}">${escapeHtml(r.status)}</span>
            </td>
          </tr>
        `
          )
          .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Critical &amp; Low Stock Reorder Alerts</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 12mm 14mm 12mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #FFFFFF !important;
      color: #000000 !important;
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
      font-size: 10pt;
      line-height: 1.4;
    }
    .report-page {
      width: 100%;
      background: #FFFFFF !important;
      color: #000000 !important;
      padding: 16px;
    }
    .report-header {
      border-bottom: 2px solid #000000;
      padding-bottom: 8px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
    }
    .report-title {
      margin: 0;
      font-size: 15pt;
      font-weight: 900;
      color: #000000;
    }
    .report-date {
      font-size: 9pt;
      font-weight: 600;
      color: #111111;
      white-space: nowrap;
    }
    table.alerts-table {
      width: 100%;
      border-collapse: collapse;
      border: 1.5px solid #000000;
      background: #FFFFFF;
      font-size: 9.5pt;
    }
    table.alerts-table thead {
      display: table-header-group;
    }
    table.alerts-table tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    table.alerts-table th {
      background: #FFFFFF !important;
      color: #000000 !important;
      font-weight: 900;
      text-transform: uppercase;
      font-size: 8.5pt;
      letter-spacing: 0.03em;
      padding: 8px 8px;
      border: 1.5px solid #000000;
      text-align: left;
    }
    table.alerts-table td {
      padding: 6.5px 8px;
      border: 1px solid #000000;
      color: #000000 !important;
      background: #FFFFFF !important;
      vertical-align: top;
      word-break: break-word;
    }
    .col-sl {
      width: 56px;
      text-align: center !important;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-weight: 700;
    }
    .col-item {
      font-weight: 600;
    }
    .col-qty {
      width: 135px;
      text-align: right !important;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-weight: 700;
      white-space: nowrap;
    }
    .col-status {
      width: 96px;
      text-align: center !important;
      white-space: nowrap;
    }
    .status-badge {
      display: inline-block;
      padding: 2px 8px;
      font-size: 8pt;
      font-weight: 900;
      letter-spacing: 0.04em;
      border-radius: 3px;
    }
    .status-critical {
      background: #000000 !important;
      color: #FFFFFF !important;
      border: 1.5px solid #000000;
    }
    .status-low {
      background: #FFFFFF !important;
      color: #000000 !important;
      border: 1.5px solid #000000;
    }
    .empty-cell {
      text-align: center;
      padding: 20px 10px !important;
      font-style: italic;
    }
    @media print {
      .report-page {
        padding: 0;
      }
    }
  </style>
</head>
<body>
  <div class="report-page">
    <header class="report-header">
      <h1 class="report-title">Critical &amp; Low Stock Reorder Alerts</h1>
      <div class="report-date">Generated: ${escapeHtml(exportTimestamp)}</div>
    </header>

    <table class="alerts-table">
      <thead>
        <tr>
          <th class="col-sl">Sl. No.</th>
          <th>Item Name</th>
          <th class="col-qty">Current Stock</th>
          <th class="col-status">Status</th>
        </tr>
      </thead>
      <tbody>
        ${tableRowsHtml}
      </tbody>
    </table>
  </div>
</body>
</html>`;
}
