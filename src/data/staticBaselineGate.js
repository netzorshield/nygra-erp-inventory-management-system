/**
 * Static workbook baseline gate.
 *
 * The spreadsheets this ERP was migrated from carried two things in the same rows:
 *   1. MASTER DATA  - item names, categories, UOM, reorder levels, vendors, prices.
 *   2. QUANTITIES   - opening stock and ~2,234 historical daybook/damage transactions.
 *
 * Master data is still the seed for the catalogs and must be kept. The quantities
 * were a second, parallel source of truth that the database never saw, so the UI
 * could show stock that the server would refuse to issue. Every stock figure now
 * comes from the database projection (`stock_balances`, see server/stockLedger.js);
 * real opening balances are entered as proper inward / opening-balance vouchers.
 *
 * Flipping USE_STATIC_WORKBOOK_BASELINE back to true restores the demo figures for
 * a sales walkthrough. It must stay false in production: it would make every screen
 * disagree with the database.
 *
 * This module imports nothing, so both the data modules and the smart engine can
 * depend on it without an import cycle.
 */

export const USE_STATIC_WORKBOOK_BASELINE = false;

/** Historical transaction rows: empty unless the demo baseline is switched on. */
export const staticTx = (rows) => (USE_STATIC_WORKBOOK_BASELINE ? rows || [] : []);

/** A workbook opening-stock quantity: zero unless the demo baseline is switched on. */
export const staticOpening = (qty) => (USE_STATIC_WORKBOOK_BASELINE ? Number(qty || 0) : 0);

/**
 * Keeps an item row's master data and zeroes only its opening-stock field.
 * `key` is the opening-stock property name on that row shape ('o' in the
 * workbook rows, 'opening'/'defaultOpeningStock' elsewhere).
 */
export const withZeroOpening = (rows, key = 'o') =>
  (Array.isArray(rows) ? rows : []).map((row) =>
    row && typeof row === 'object' && key in row ? { ...row, [key]: staticOpening(row[key]) } : row
  );
