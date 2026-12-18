// =============================================================================
// NYGRA ERP — Global Non-Negative Stock Validation Utility (Shared FE & BE)
// Single source of truth enforcing: Available Stock - Entered Quantity >= 0
// =============================================================================

export const NEGATIVE_STOCK_ERROR =
  'Invalid Entry: Insufficient stock. Stock quantity cannot go below 0.';

/** Shown inline next to a quantity field in the UI. */
export const NEGATIVE_STOCK_FIELD_ERROR = 'Invalid Entry: Stock cannot be negative';

export const INVALID_QUANTITY_ERROR =
  'Invalid Entry: Quantity must be a number greater than 0.';

const EPSILON = 1e-6;

/**
 * Stock is stored as exact integer milli-units (quantity x 1000); anything finer than
 * 0.001 is not representable, so reject it rather than silently rounding a movement.
 */
export const STOCK_DECIMALS = 3;
export const STOCK_STEP = 0.001;

/**
 * Strict quantity gate for every stock-moving endpoint and form.
 * Rejects negatives, zero, NaN, Infinity, blanks and non-numeric strings, so a negative
 * stock-out can never be flipped into a stock-in.
 */
export function parseStockQuantity(value) {
  if (value === null || value === undefined || value === '') {
    return { valid: false, error: INVALID_QUANTITY_ERROR, qty: 0 };
  }
  if (typeof value === 'boolean') {
    return { valid: false, error: INVALID_QUANTITY_ERROR, qty: 0 };
  }
  // Reject strings that are not a clean numeric literal ('5abc', '1e', '  ', '0x10')
  if (typeof value === 'string' && !/^-?\d*\.?\d+$/.test(value.trim())) {
    return { valid: false, error: INVALID_QUANTITY_ERROR, qty: 0 };
  }
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) {
    return { valid: false, error: INVALID_QUANTITY_ERROR, qty: 0 };
  }
  const rounded = Number(n.toFixed(STOCK_DECIMALS));
  if (Math.abs(rounded - n) > Number.EPSILON * Math.max(1, Math.abs(n))) {
    return {
      valid: false,
      error: `Invalid Entry: Quantity supports at most ${STOCK_DECIMALS} decimal places.`,
      qty: 0
    };
  }
  return { valid: true, error: '', qty: rounded };
}

export function toSafeAvailableStock(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n;
}

export function isNegativeStockDeduction(availableStock, requestedQty) {
  const req = Number(requestedQty || 0);
  if (!Number.isFinite(req) || req <= 0) return false;
  const avail = toSafeAvailableStock(availableStock);
  return avail - req < -EPSILON;
}

export function validateSingleDeduction(availableStock, requestedQty) {
  const avail = toSafeAvailableStock(availableStock);
  const req = Number(requestedQty || 0);
  if (!Number.isFinite(req) || req <= 0) {
    return {
      valid: true,
      error: '',
      available: avail,
      requested: 0,
      remaining: avail
    };
  }
  const remaining = +(avail - req).toFixed(4);
  if (avail - req < -EPSILON) {
    return {
      valid: false,
      error: NEGATIVE_STOCK_ERROR,
      available: avail,
      requested: req,
      remaining
    };
  }
  return {
    valid: true,
    error: '',
    available: avail,
    requested: req,
    remaining: Math.max(0, remaining)
  };
}

/**
 * Validates an array of outward/deduction lines, aggregating duplicate SKUs
 * so multiple rows referencing the same item cannot collectively exceed available stock.
 * Each entry: { key: string, label?: string, available: number, requested: number }
 */
export function validateAggregateDeductions(entries = []) {
  const buckets = new Map();
  for (const raw of entries || []) {
    if (!raw) continue;
    const req = Number(raw.requested || 0);
    if (!Number.isFinite(req) || req <= 0) continue;
    const key = String(raw.key || raw.label || '').trim().toLowerCase();
    if (!key) continue;
    if (!buckets.has(key)) {
      buckets.set(key, {
        key,
        label: raw.label || raw.key || 'Item',
        available: toSafeAvailableStock(raw.available),
        requested: 0
      });
    }
    const b = buckets.get(key);
    b.requested = +(b.requested + req).toFixed(4);
  }

  const violations = [];
  for (const b of buckets.values()) {
    if (b.available - b.requested < -EPSILON) {
      violations.push({
        ...b,
        remaining: +(b.available - b.requested).toFixed(4),
        error: NEGATIVE_STOCK_ERROR
      });
    }
  }

  return {
    valid: violations.length === 0,
    error: violations.length > 0 ? NEGATIVE_STOCK_ERROR : '',
    violations
  };
}
