// =============================================================================
// NYGRA ERP — Shared Pcs <-> Box Conversion & Formatting Engine
//
// Single source of truth for Product Master `pcs_per_box` inference, safe
// division (zero-division protection for Bulk/Kg/Pet 5Kg items), decimal +
// "Full Boxes + Loose Pcs" formatting, and bidirectional Box <-> Pcs math.
// =============================================================================

const BULK_BRANDS = new Set(['BULK', 'PET 5KG', 'OTHERS (PET / BULK)']);
const BULK_UOMS = new Set(['kg', 'bag', 'bags', 'ltr', 'litre', 'litres', 'l']);

export function isBulkOrNoBoxSku(name = '', brand = '', uom = '') {
  const n = String(name || '').toLowerCase();
  const b = String(brand || '').trim().toUpperCase();
  const u = String(uom || '').trim().toLowerCase();
  if (BULK_BRANDS.has(b)) return true;
  if (BULK_UOMS.has(u)) return true;
  if (/\bpet\s*5\s*kg\b/i.test(n)) return true;
  if (/\(\s*kg\s*\)/i.test(n)) return true;
  if (/\b25\s*kg\s*bag\b/i.test(n)) return true;
  return false;
}

/**
 * Infers the standard Pcs-per-Box conversion for a Finished Good SKU.
 * Returns `null` (N/A) for Bulk / Kg / Pet 5Kg items so box math never divides by zero.
 */
export function inferDefaultPcsPerBox(name = '', brand = '', uom = '') {
  if (isBulkOrNoBoxSku(name, brand, uom)) return null;
  const n = String(name || '').toLowerCase().replace(/\s+/g, ' ').trim();

  // Explicit pack-count suffixes in SKU names
  if (/125\s*g\s*x\s*144|x\s*144\s*nos/i.test(n)) return 144;
  if (/500\s*gm?\s*x\s*2\s*x\s*18|x\s*18\b/i.test(n)) return 18;
  if (/500\s*gm?\s*x\s*36|x\s*36\b/i.test(n)) return 36;
  if (/120\s*ml\s*[*x]\s*50|500\s*g\b.*powder|powder.*\b500\s*g\b/i.test(n)) return 50;
  if (/250\s*ml\s*[*x]\s*30|\b1\s*kg\b.*powder|powder.*\b1\s*kg\b/i.test(n)) return 30;
  if (/125\s*gm?\s*x\s*[45]\s*x\s*24|250\s*gm?\s*x\s*24|washing soap xl\s*1\s*kg|x\s*24\b/i.test(n)) return 24;
  if (/200\s*gm?\s*x\s*3|washing soap\s*200\s*g/i.test(n)) return 20;

  // 6 Kg powder (Shilah 6kg = 5 pcs/box)
  if (/(?:^|[^0-9.])6\s*kg\b/i.test(n)) return 5;

  // 2.5 Kg & 3 Kg Powders (check before 4kg/5kg so "2.5kg" never matches "5kg")
  if (/(?:^|[^0-9.])(2\.5|3)\s*kg\b/i.test(n) && /powder/i.test(n)) return 10;

  // 5 Kg / 5 Ltr Liquids (Nygra Matic 5kg, Nygra Plus Matic 5kg, Shilah Liquid 5kg, Perinna Matic 5kg, Omos, Seren, Eezyclean 5 Ltr)
  if (/(?:^|[^0-9.])5\s*(kg|ltr|l)\b/i.test(n) && /(matic|liquid|front load|top load)/i.test(n) && !/powder/i.test(n)) {
    return 4;
  }

  // 4 Kg & 5 Kg Powders + 1 Ltr * 2 / 2 x 1 Ltr Combos
  if (/(?:^|[^0-9.])[45]\s*kg\b/i.test(n) && /powder/i.test(n)) return 6;
  if (/(1\s*ltr\s*[*x]\s*2|2\s*[*x]\s*1\s*ltr|1\s*l\s*[*x]\s*2)/i.test(n)) return 6;

  // 500ml x 2 / 500g x 2 Combos & 1 Ltr / 1000ml single bottles
  if (/(500\s*(ml|gm?)\s*[*x]\s*2|2\s*[*x]\s*500\s*(ml|gm?))/i.test(n)) return 12;
  if (/\b(1\s*ltr|1000\s*ml)\b/i.test(n)) return 12;

  return 12;
}

/**
 * Resolves `pcs_per_box` for any catalog / inventory item.
 * - Explicit `pcs_per_box === null || '' || 0` => `null` (N/A / Bulk)
 * - Positive finite `pcs_per_box` => positive number
 * - Legacy rows lacking `pcs_per_box`: returns `null` for Bulk/Kg/Pet 5Kg, else positive `carton_packing` / `units_per_carton` / `packSize`
 */
export function resolvePcsPerBox(item) {
  if (!item || typeof item !== 'object') return null;

  if (Object.prototype.hasOwnProperty.call(item, 'pcs_per_box') && item.pcs_per_box !== undefined) {
    if (item.pcs_per_box === null || item.pcs_per_box === '') return null;
    const n = Number(item.pcs_per_box);
    return Number.isFinite(n) && n > 0 ? +n.toFixed(3) : null;
  }

  const name = item.name || item.product_name || item.n || '';
  const brand = item.brand || item.c || '';
  const uom = item.uom || item.u || '';
  if (isBulkOrNoBoxSku(name, brand, uom)) return null;

  const fallback = Number(item.carton_packing ?? item.units_per_carton ?? item.packSize ?? item.b ?? 0);
  if (Number.isFinite(fallback) && fallback > 0) return +fallback.toFixed(3);

  return inferDefaultPcsPerBox(name, brand, uom);
}

/**
 * Safely converts Pieces (Pcs) to Box figures, handling:
 *  - Bulk / N/A (`pcsPerBox` null/0) without division-by-zero
 *  - Loose pieces: returns both decimal boxes (e.g. 2.5) and integer breakdown (e.g. "2 Bx + 6 Pcs")
 *  - Signed quantities (for negative adjustments)
 */
export function pcsToBoxStats(pcs, pcsPerBox) {
  const ppb = Number(pcsPerBox);
  const raw = Number(pcs || 0);
  if (!Number.isFinite(ppb) || ppb <= 0 || !Number.isFinite(raw)) {
    return {
      applicable: false,
      decimal: null,
      fullBoxes: null,
      loosePcs: null,
      decimalLabel: 'N/A',
      breakdownLabel: null
    };
  }

  const sign = raw < 0 ? -1 : 1;
  const absPcs = Math.abs(raw);
  const decimal = +(raw / ppb).toFixed(2);
  const absFull = Math.floor((absPcs + 1e-9) / ppb);
  const rawLoose = +(absPcs - absFull * ppb).toFixed(3);
  const loosePcs = rawLoose < 0.001 ? 0 : rawLoose;
  const fullBoxes = absFull * sign;

  const formatDec = (v) => {
    if (Math.abs(v - Math.round(v)) < 0.005) return Math.round(v).toLocaleString('en-IN');
    return v.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  };
  const formatLoose = (v) =>
    Math.abs(v - Math.round(v)) < 0.005 ? Math.round(v).toLocaleString('en-IN') : v.toLocaleString('en-IN', { maximumFractionDigits: 2 });

  const decimalLabel = formatDec(decimal);
  let breakdownLabel = null;
  if (loosePcs > 0) {
    const prefix = sign < 0 ? '−' : '';
    breakdownLabel =
      absFull > 0
        ? `${prefix}${absFull.toLocaleString('en-IN')} Bx + ${formatLoose(loosePcs)} Pcs`
        : `${prefix}0 Bx + ${formatLoose(loosePcs)} Pcs`;
  }

  return {
    applicable: true,
    decimal,
    fullBoxes,
    loosePcs: loosePcs * sign,
    decimalLabel,
    breakdownLabel
  };
}

/**
 * Safely converts Boxes to Pieces. Returns 0 when `pcsPerBox` is unset (N/A).
 */
export function boxesToPcs(boxes, pcsPerBox) {
  const ppb = Number(pcsPerBox);
  const bx = Number(boxes);
  if (!Number.isFinite(ppb) || ppb <= 0 || !Number.isFinite(bx)) return 0;
  return +(bx * ppb).toFixed(3);
}

/**
 * Formats a concise human-readable Pcs/Box ratio pill text.
 */
export function formatPcsPerBoxBadge(pcsPerBox) {
  const ppb = Number(pcsPerBox);
  if (!Number.isFinite(ppb) || ppb <= 0) return 'N/A (Bulk)';
  const label = Math.abs(ppb - Math.round(ppb)) < 0.005 ? Math.round(ppb) : +ppb.toFixed(2);
  return `${label} Pcs/Bx`;
}
