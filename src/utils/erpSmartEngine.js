// =============================================================================
// NYGRA ERP — Canonical Smart Manufacturing, Inventory & Cross-Module BOM Engine
// Single source of truth shared across:
//   1. Brand & Product Master
//   2. Production & Formulas (BOM + Live 5-Stage Batch Execution)
//   3. Chemicals Inventory (RM Godown + MRP)
//   4. Packing Materials Inventory (Packing Godown + BOM Kits + Weight Master)
// =============================================================================

import { FG_ITEMS_FULL, CH_ITEMS_FULL, PK_ITEMS_FULL } from '../data/nygraFullWorkbookData.js';
import { USE_STATIC_WORKBOOK_BASELINE, staticTx, staticOpening } from '../data/staticBaselineGate.js';
import {
  CHEMICAL_MASTER_ITEMS,
  CHEMICAL_VENDORS,
  CH_DAYBOOK,
  CH_VENDORS,
  PK_DAYBOOK,
  FG_DAYBOOK,
  FG_DAMAGES
} from '../data/nygraGodownRegistersData.js';
import {
  PHENYLE_STICKER_VARIANTS,
  PHENYLE_COMBO_STICKERS
} from '../data/phenyleStickerMaster.js';

export const normKey = (s) =>
  String(s || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

export const lowerKey = (s) => String(s || '').trim().toLowerCase();

export const DEFAULT_CHEM_COSTS = {
  'sles paste 70%': 94.5,
  'acid slurry( labsa)- hmw': 138.0,
  'acid slurry labsa (lmw)': 132.0,
  'caustic soda flakes': 58.0,
  'cocoamidopropyl betaine(capb)': 112.0,
  'coco diethanolamide (cdea)': 145.0,
  salt: 14.0,
  'soda ash light': 34.0,
  'precipitated calcuim carbonate-pcc': 22.0,
  'a o s sulphonate powder alpha olefin': 155.0,
  stpp: 96.0,
  'colour salt speckles': 28.0,
  'h c l (hydrocloric acid)': 18.5,
  'acid thickner': 245.0,
  'sulphamic acid': 88.0,
  'hpmc - polymer powder': 340.0,
  'phenyle compound lead st046': 145.0,
  'phenyl emulsifier (pe-52755)': 168.0,
  'benzalkonium chloride b k c': 285.0,
  'sodium hypochlorite': 24.0,
  'e d t a': 185.0,
  'citric acid monohydrate': 86.0,
  'emulsifier alphox 200': 160.0
};

export function inferDefaultChemCost(name, category = '') {
  const l = lowerKey(name);
  if (DEFAULT_CHEM_COSTS[l] !== undefined) return DEFAULT_CHEM_COSTS[l];
  if (category === 'Perfumes' || l.includes('perfume')) return 1220.0;
  if (category === 'Colours' || l.includes('colour') || l.includes('color')) return 850.0;
  return 95.0;
}

export function inferDefaultPackCost(name, category = '') {
  const n = lowerKey(name);
  const c = lowerKey(category);
  if (c.includes('bottle') || n.includes('bottle')) {
    if (n.includes('5000') || n.includes('5ltr') || n.includes('5 l') || n.includes('5l')) return 38.0;
    if (n.includes('1000') || n.includes('1 ltr') || n.includes('1 l')) return 8.4;
    if (n.includes('500')) return 6.8;
    return 4.8;
  }
  if (c.includes('cap') || n.includes('cap')) return 1.05;
  if (c.includes('box') || n.includes('outer box')) return 34.0;
  if (c.includes('sleeve') || n.includes('film')) return 162.0;
  if (c.includes('pouch') || c.includes('sack') || n.includes('sack') || n.includes('pouch')) {
    return n.includes('sack') ? 18.5 : 210.0;
  }
  if (c.includes('sticker') || n.includes('sticker')) return 1.25;
  return 2.5;
}

export function detectPackBrandTag(name) {
  const lower = lowerKey(name);
  if (lower.includes('nygra')) return 'NYGRA';
  if (lower.includes('perinna')) return 'PERINNA';
  if (lower.includes('shilah') || lower.includes('shila')) return 'SHILAH';
  if (lower.includes('omos')) return 'OMOS';
  if (lower.includes('spotex')) return 'SPOTEX';
  if (lower.includes('rubiz') || lower.includes('eezy') || lower.includes('nikshan')) return 'RUBIZ / EEZY';
  return 'COMMON / MULTI-BRAND';
}

export function parseJsonArraySafe(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Normalize any Chemical BOM line (from either Production Formulas or Brand & Product Master)
 * so both `material`/`name`, `qty`/`qtyPerBaseBatch`, `stage`/`role`, and `unitCost`/`rate` are always populated.
 */
export function normalizeChemBomLine(raw, inventory = null) {
  const mat = String(raw?.material || raw?.name || raw?.chemical || '').trim();
  if (!mat) return null;
  const qty = Number(raw?.qty ?? raw?.qtyPerBaseBatch ?? raw?.quantity ?? 0);
  const liveItem = inventory ? inventory.findChem(mat) : null;
  const explicitCost = Number(raw?.unitCost ?? raw?.rate ?? raw?.cost ?? 0);
  const unitCost =
    liveItem && Number(liveItem.unitPrice) > 0
      ? Number(liveItem.unitPrice)
      : explicitCost > 0
      ? explicitCost
      : inferDefaultChemCost(mat, raw?.category);
  const stage = String(raw?.stage || raw?.role || raw?.purpose || 'Compounding').trim();
  return {
    material: mat,
    name: mat,
    category: raw?.category || liveItem?.category || 'Chemicals',
    qty: Number.isFinite(qty) ? qty : 0,
    qtyPerBaseBatch: Number.isFinite(qty) ? qty : 0,
    uom: String(raw?.uom || raw?.unit || liveItem?.uom || 'KG').toUpperCase(),
    stage,
    role: stage,
    unitCost: +Number(unitCost || 0).toFixed(2),
    rate: +Number(unitCost || 0).toFixed(2)
  };
}

/**
 * Normalize any Packing BOM line (from either Production Formulas or Brand & Product Master).
 */
export function normalizePackBomLine(raw, inventory = null, baseUnits = 1000, unitsPerCarton = 12) {
  const mat = String(raw?.material || raw?.name || raw?.sku || '').trim();
  if (!mat) return null;
  const liveItem = inventory ? inventory.findPack(mat) : null;
  const category = String(raw?.category || raw?.type || liveItem?.category || 'Packing Material').trim();
  const uom = String(raw?.uom || raw?.unit || liveItem?.uom || 'NOS').toUpperCase();
  const sharePct = Math.max(1, Number(raw?.sharePct ?? 100));
  const isBox = category.toLowerCase().includes('box');
  const safeUnits = Math.max(1, Number(baseUnits || 1));
  const safeUpc = Math.max(1, Number(unitsPerCarton || 12));

  let qty = Number(raw?.qty ?? 0);
  let ratioPerUnit = Number(raw?.ratioPerUnit ?? raw?.perUnit ?? 0);

  if (qty <= 0 && ratioPerUnit > 0) {
    qty = isBox
      ? Math.ceil((safeUnits * (sharePct / 100)) / safeUpc)
      : uom === 'NOS'
      ? Math.ceil(safeUnits * (sharePct / 100) * ratioPerUnit)
      : +(safeUnits * (sharePct / 100) * ratioPerUnit).toFixed(3);
  } else if (qty > 0 && ratioPerUnit <= 0) {
    ratioPerUnit = isBox ? 1 : +(qty / safeUnits).toFixed(4);
  } else if (qty <= 0 && ratioPerUnit <= 0) {
    ratioPerUnit = 1;
    qty = isBox ? Math.ceil(safeUnits / safeUpc) : safeUnits;
  }

  const explicitCost = Number(raw?.unitCost ?? raw?.rate ?? raw?.cost ?? 0);
  const unitCost =
    liveItem && Number(liveItem.unitPrice) > 0
      ? Number(liveItem.unitPrice)
      : explicitCost > 0
      ? explicitCost
      : inferDefaultPackCost(mat, category);

  return {
    material: mat,
    name: mat,
    category,
    qty: Number.isFinite(qty) ? qty : 0,
    ratioPerUnit: Number.isFinite(ratioPerUnit) && ratioPerUnit > 0 ? ratioPerUnit : 1,
    sharePct,
    uom,
    unitCost: +Number(unitCost || 0).toFixed(2),
    rate: +Number(unitCost || 0).toFixed(2)
  };
}

/**
 * Compute 100% IDENTICAL Canonical Live Stock & Unit Prices across all 4 ERP modules:
 * Chemicals, Packing Materials, Finished Goods (combining workbook baselines, DB catalogs,
 * historical daybooks, and live DB godown_ops transactions).
 */
// =============================================================================
// STATIC WORKBOOK BASELINE — DISABLED FOR STOCK BALANCES
//
// src/data/*.js ships the original Excel migration: per-item opening quantities plus 2,234
// hardcoded daybook rows (CH 949, PK 628, FG 657). Those constants used to be summed into
// live stock alongside the database, which meant stock could not be reset, corrected,
// audited or reconciled — the numbers lived partly in the source bundle. Twelve items were
// already carrying negative balances from this data, masked by the Math.max(0, ...) clamp.
//
// Stock balances are now sourced ONLY from the database (catalog opening_stock + the
// godown_ops ledger), which is also what server/stockLedger.js materialises and enforces a
// zero floor on. The workbook constants remain exported and are still used for item
// metadata (names, UOM, vendors, lead times, price inference) and for historical
// reconciliation reports; scripts/migrations/001_zero_baseline.mjs can replay them into the
// ledger as real, auditable opening entries when a site wants to keep the old figures.
//
// The single switch now lives in src/data/staticBaselineGate.js, which the data modules
// themselves apply, so a view that reads CH_DAYBOOK or CH_ITEMS_FULL directly (several do)
// cannot reintroduce phantom stock. The guards below are belt-and-braces for this engine.
//
// Set to true ONLY to reproduce pre-migration numbers for comparison. Never in production.
// =============================================================================
export { USE_STATIC_WORKBOOK_BASELINE };
const STATIC_TX = staticTx;
const STATIC_OPENING = staticOpening;

export function computeCanonicalInventory({
  chemicalCatalog = [],
  packingCatalog = [],
  fgCatalog = [],
  godownOps = []
} = {}) {
  // ---------------- 1. CHEMICALS ----------------
  const chemMap = new Map();
  const chemNormMap = new Map();
  const masterMetaMap = new Map();
  (CHEMICAL_MASTER_ITEMS || []).forEach((m) => masterMetaMap.set(lowerKey(m.name), m));

  (CH_ITEMS_FULL || []).forEach((it) => {
    const key = lowerKey(it.n);
    const vendorMatch =
      (CHEMICAL_VENDORS || []).find((v) => lowerKey(v.material) === key) ||
      (CH_VENDORS || []).find((v) => lowerKey(v.m) === key);
    const cat =
      it.c === 'Perfumes' || it.c === 'Perfume'
        ? 'Perfumes'
        : it.c === 'Colours' || it.c === 'Colour'
        ? 'Colours'
        : 'Chemicals';
    const rec = {
      id: `BASE-${it.n}`,
      name: it.n,
      category: cat,
      uom: it.u || 'KG',
      opening: STATIC_OPENING(it.o),
      inQty: 0,
      outQty: 0,
      minReorder: Number(it.m || 25),
      reorderLevel: Number(it.m || 50),
      unitPrice: Number(vendorMatch?.unitPrice || vendorMatch?.r || inferDefaultChemCost(it.n, cat)),
      vendor: vendorMatch?.vendor || vendorMatch?.c || 'Approved Chemical Supplier',
      leadTime: vendorMatch?.leadTime || `${vendorMatch?.l || (cat === 'Perfumes' ? 7 : 4)} Days`
    };
    chemMap.set(key, rec);
  });

  (chemicalCatalog || []).forEach((c) => {
    const key = lowerKey(c.name);
    if (!key) return;
    if (c.is_active === 0) {
      chemMap.delete(key);
      return;
    }
    const prev = chemMap.get(key);
    const cat =
      c.category === 'Perfumes' || c.category === 'Perfume'
        ? 'Perfumes'
        : c.category === 'Colours' || c.category === 'Colour'
        ? 'Colours'
        : c.category || prev?.category || 'Chemicals';
    chemMap.set(key, {
      ...(prev || { inQty: 0, outQty: 0, dmgQty: 0 }),
      id: c.id,
      name: c.name,
      category: cat,
      subCategory: c.sub_category || '',
      uom: c.uom || prev?.uom || 'KG',
      opening: Number(c.opening_stock ?? prev?.opening ?? 0),
      minReorder: Number(c.min_reorder_level ?? prev?.minReorder ?? 25),
      reorderLevel: Number(c.reorder_level ?? prev?.reorderLevel ?? 50),
      unitPrice: Number(c.unit_price ?? prev?.unitPrice ?? inferDefaultChemCost(c.name, cat)),
      vendor: c.preferred_vendor || prev?.vendor || 'Approved Chemical Supplier',
      leadTime: c.lead_time || prev?.leadTime || '4 Days',
      hazardClass: c.hazard_class || 'Non-Hazardous',
      storageSpec: c.storage_spec || 'HDPE Carboy / Drum',
      notes: c.notes || ''
    });
  });

  const chemNormToKey = new Map();
  chemMap.forEach((rec, k) => chemNormToKey.set(normKey(rec.name), k));

  const chAllTx = [
    ...STATIC_TX(CH_DAYBOOK),
    ...(godownOps || []).filter((op) => op.k === 'tx' && op.m === 'ch')
  ];
  chAllTx.forEach((tx) => {
    const rawKey = lowerKey(tx.i);
    if (!rawKey) return;
    const matchedKey = chemMap.has(rawKey) ? rawKey : chemNormToKey.get(normKey(tx.i)) || rawKey;
    if (!chemMap.has(matchedKey)) {
      chemMap.set(matchedKey, {
        id: `TX-${tx.i}`,
        name: tx.i,
        category: 'Chemicals',
        uom: 'KG',
        opening: 0,
        inQty: 0,
        outQty: 0,
        dmgQty: 0,
        minReorder: 25,
        reorderLevel: 50,
        unitPrice: inferDefaultChemCost(tx.i),
        vendor: 'Approved Chemical Supplier',
        leadTime: '4 Days'
      });
      chemNormToKey.set(normKey(tx.i), matchedKey);
    }
    const rec = chemMap.get(matchedKey);
    rec.inQty += Number(tx.n || 0);
    rec.outQty += Number(tx.o || 0);
  });

  (godownOps || [])
    .filter((op) => op.k === 'dmg' && op.m === 'ch')
    .forEach((dm) => {
      const rawKey = lowerKey(dm.i);
      if (!rawKey) return;
      const matchedKey = chemMap.has(rawKey) ? rawKey : chemNormToKey.get(normKey(dm.i));
      if (matchedKey && chemMap.has(matchedKey)) {
        const rec = chemMap.get(matchedKey);
        rec.dmgQty = (rec.dmgQty || 0) + Number(dm.q || dm.o || 0);
      }
    });

  const chemList = [...chemMap.values()].map((rec) => {
    const dmgQty = Number(rec.dmgQty || 0);
    const rawBalance = +(Number(rec.opening || 0) + rec.inQty - rec.outQty - dmgQty).toFixed(3);
    const stock = +Math.max(0, rawBalance).toFixed(3);
    const out = { ...rec, dmgQty, stock, rawBalance };
    chemMap.set(lowerKey(rec.name), out);
    chemNormMap.set(normKey(rec.name), out);
    return out;
  });

  // ---------------- 2. PACKING MATERIALS ----------------
  const packMap = new Map();
  const packNormMap = new Map();

  (PK_ITEMS_FULL || []).forEach((it) => {
    const key = lowerKey(it.n);
    packMap.set(key, {
      id: `BASE-PK-${it.n}`,
      name: it.n,
      category: it.c || 'Packing Material',
      brandTag: detectPackBrandTag(it.n),
      uom: it.u || 'NOS',
      opening: STATIC_OPENING(it.o),
      inQty: 0,
      outQty: 0,
      minReorder: 0,
      reorderLevel: (it.u || '').toUpperCase().includes('KG') ? 15 : 250,
      unitPrice: inferDefaultPackCost(it.n, it.c),
      vendor: 'Approved Packaging Supplier',
      leadTime: '5 Days'
    });
  });

  (PHENYLE_STICKER_VARIANTS || []).forEach((v) => {
    const key = lowerKey(v.skuName);
    if (!packMap.has(key)) {
      packMap.set(key, {
        id: `STK-${v.skuName}`,
        name: v.skuName,
        category: 'Stickers',
        brandTag: v.brand || detectPackBrandTag(v.skuName),
        uom: 'NOS',
        opening: STATIC_OPENING(v.defaultOpeningStock || 4800),
        inQty: 0,
        outQty: 0,
        minReorder: 0,
        reorderLevel: 500,
        unitPrice: 1.25,
        vendor: 'Approved Label Printer',
        leadTime: '5 Days'
      });
    }
  });

  Object.values(PHENYLE_COMBO_STICKERS || {}).forEach((cs) => {
    const key = lowerKey(cs.skuName);
    if (!packMap.has(key)) {
      packMap.set(key, {
        id: `CSTK-${cs.skuName}`,
        name: cs.skuName,
        category: 'Stickers',
        brandTag: cs.brand || detectPackBrandTag(cs.skuName),
        uom: 'NOS',
        opening: STATIC_OPENING(cs.defaultOpeningStock || 8500),
        inQty: 0,
        outQty: 0,
        minReorder: 0,
        reorderLevel: 500,
        unitPrice: 1.35,
        vendor: 'Approved Label Printer',
        leadTime: '5 Days'
      });
    }
  });

  // Overlay database packing_catalog (custom SKUs, updated prices, vendors, opening stock)
  (packingCatalog || []).forEach((p) => {
    const key = lowerKey(p.name);
    if (!key) return;
    if (p.is_active === 0) {
      packMap.delete(key);
      return;
    }
    const prev = packMap.get(key);
    packMap.set(key, {
      ...(prev || { inQty: 0, outQty: 0, dmgQty: 0 }),
      id: p.id,
      name: p.name,
      category: p.category || prev?.category || 'Packing Material',
      brandTag: p.brand_tag || prev?.brandTag || detectPackBrandTag(p.name),
      uom: p.uom || prev?.uom || 'NOS',
      opening: Number(p.opening_stock ?? prev?.opening ?? 0),
      minReorder: Number(p.min_reorder_level ?? prev?.minReorder ?? 0),
      reorderLevel: Number(p.reorder_level ?? prev?.reorderLevel ?? 250),
      unitPrice: Number(p.unit_price ?? prev?.unitPrice ?? inferDefaultPackCost(p.name, p.category)),
      vendor: p.preferred_vendor || prev?.vendor || 'Approved Packaging Supplier',
      leadTime: p.lead_time || prev?.leadTime || '5 Days',
      notes: p.notes || '',
      isDbBacked: true
    });
  });

  const packNormToKey = new Map();
  packMap.forEach((rec, k) => packNormToKey.set(normKey(rec.name), k));

  const pkAllTx = [
    ...STATIC_TX(PK_DAYBOOK),
    ...(godownOps || []).filter((op) => op.k === 'tx' && op.m === 'pk')
  ];
  pkAllTx.forEach((tx) => {
    const rawKey = lowerKey(tx.i);
    if (!rawKey) return;
    const matchedKey = packMap.has(rawKey) ? rawKey : packNormToKey.get(normKey(tx.i)) || rawKey;
    if (!packMap.has(matchedKey)) {
      packMap.set(matchedKey, {
        id: `TX-PK-${tx.i}`,
        name: tx.i,
        category: 'Stickers',
        brandTag: detectPackBrandTag(tx.i),
        uom: 'NOS',
        opening: 0,
        inQty: 0,
        outQty: 0,
        dmgQty: 0,
        minReorder: 0,
        reorderLevel: 250,
        unitPrice: inferDefaultPackCost(tx.i),
        vendor: 'Approved Packaging Supplier',
        leadTime: '5 Days'
      });
      packNormToKey.set(normKey(tx.i), matchedKey);
    }
    const rec = packMap.get(matchedKey);
    rec.inQty += Number(tx.n || 0);
    rec.outQty += Number(tx.o || 0);
  });

  (godownOps || [])
    .filter((op) => op.k === 'dmg' && op.m === 'pk')
    .forEach((dm) => {
      const rawKey = lowerKey(dm.i);
      if (!rawKey) return;
      const matchedKey = packMap.has(rawKey) ? rawKey : packNormToKey.get(normKey(dm.i));
      if (matchedKey && packMap.has(matchedKey)) {
        const rec = packMap.get(matchedKey);
        rec.dmgQty = (rec.dmgQty || 0) + Number(dm.q || dm.o || 0);
      }
    });

  const packList = [...packMap.values()].map((rec) => {
    const dmgQty = Number(rec.dmgQty || 0);
    const rawBalance = +(Number(rec.opening || 0) + rec.inQty - rec.outQty - dmgQty).toFixed(3);
    const stock = +Math.max(0, rawBalance).toFixed(3);
    const out = { ...rec, dmgQty, stock, rawBalance };
    packMap.set(lowerKey(rec.name), out);
    packNormMap.set(normKey(rec.name), out);
    return out;
  });

  // ---------------- 3. FINISHED GOODS ----------------
  const fgMap = new Map();
  const fgNormMap = new Map();

  (FG_ITEMS_FULL || []).forEach((it) => {
    const key = lowerKey(it.n);
    fgMap.set(key, {
      id: `BASE-FG-${it.n}`,
      name: it.n,
      brand: it.c || 'NYGRA',
      uom: it.u || 'pcs',
      cartonPacking: Number(it.b || 12),
      opening: STATIC_OPENING(it.o),
      inQty: 0,
      outQty: 0,
      unitPrice: 180
    });
  });

  (fgCatalog || []).forEach((fg) => {
    const key = lowerKey(fg.name);
    if (!key) return;
    if (fg.is_active === 0) {
      fgMap.delete(key);
      return;
    }
    const prev = fgMap.get(key);
    fgMap.set(key, {
      ...(prev || { inQty: 0, outQty: 0, dmgQty: 0 }),
      id: fg.id,
      name: fg.name,
      brand: fg.brand || prev?.brand || 'NYGRA',
      category: fg.category || '',
      uom: fg.uom || prev?.uom || 'pcs',
      cartonPacking: Number(fg.carton_packing ?? prev?.cartonPacking ?? 12),
      opening: Number(fg.opening_stock ?? prev?.opening ?? 0),
      unitPrice: Number(fg.unit_price ?? prev?.unitPrice ?? 180)
    });
  });

  const fgNormToKey = new Map();
  fgMap.forEach((rec, k) => fgNormToKey.set(normKey(rec.name), k));

  const fgAllTx = [
    ...STATIC_TX(FG_DAYBOOK),
    ...(godownOps || []).filter((op) => op.k === 'tx' && op.m === 'fg')
  ];
  fgAllTx.forEach((tx) => {
    const rawKey = lowerKey(tx.i);
    if (!rawKey) return;
    const matchedKey = fgMap.has(rawKey) ? rawKey : fgNormToKey.get(normKey(tx.i)) || rawKey;
    if (!fgMap.has(matchedKey)) {
      fgMap.set(matchedKey, {
        id: `TX-FG-${tx.i}`,
        name: tx.i,
        brand: 'NYGRA',
        uom: 'pcs',
        cartonPacking: 12,
        opening: 0,
        inQty: 0,
        outQty: 0,
        dmgQty: 0,
        unitPrice: 180
      });
      fgNormToKey.set(normKey(tx.i), matchedKey);
    }
    const rec = fgMap.get(matchedKey);
    rec.inQty += Number(tx.n || 0);
    rec.outQty += Number(tx.o || 0);
  });

  // Account for FG damage records (baseline FG_DAMAGES + live godownOps k='dmg' scoped to FG)
  const addFgDamageQty = (skuName, qty) => {
    const q = Number(qty || 0);
    if (!skuName || !(q > 0)) return;
    const rawKey = lowerKey(skuName);
    const matchedKey = fgMap.has(rawKey) ? rawKey : fgNormToKey.get(normKey(skuName));
    if (matchedKey && fgMap.has(matchedKey)) {
      const rec = fgMap.get(matchedKey);
      rec.dmgQty = (rec.dmgQty || 0) + q;
    }
  };
  STATIC_TX(FG_DAMAGES).forEach((dm) => {
    const fallbackSku =
      dm.i && !String(dm.i).toLowerCase().includes('godown')
        ? dm.i
        : 'Nygra Floor cleaner combo 500Mlx2';
    addFgDamageQty(fallbackSku, Number(dm.q || dm.p || 0));
  });
  (godownOps || [])
    .filter((op) => op.k === 'dmg' && (!op.m || op.m === 'fg'))
    .forEach((op) => addFgDamageQty(op.i, Number(op.q || op.o || 0)));

  const fgList = [...fgMap.values()].map((rec) => {
    const dmgQty = Number(rec.dmgQty || 0);
    const rawBalance = +(Number(rec.opening || 0) + rec.inQty - rec.outQty - dmgQty).toFixed(2);
    const stock = +Math.max(0, rawBalance).toFixed(2);
    const out = { ...rec, dmgQty, stock, rawBalance };
    fgMap.set(lowerKey(rec.name), out);
    fgNormMap.set(normKey(rec.name), out);
    return out;
  });

  const findChem = (name) => chemMap.get(lowerKey(name)) || chemNormMap.get(normKey(name)) || null;
  const findPack = (name) => packMap.get(lowerKey(name)) || packNormMap.get(normKey(name)) || null;
  const findFg = (name) => fgMap.get(lowerKey(name)) || fgNormMap.get(normKey(name)) || null;

  return {
    chemMap,
    chemNormMap,
    chemList,
    packMap,
    packNormMap,
    packList,
    fgMap,
    fgNormMap,
    fgList,
    findChem,
    findPack,
    findFg,
    getChemStock: (name) => Number(findChem(name)?.stock ?? 0),
    getChemPrice: (name) => Number(findChem(name)?.unitPrice ?? inferDefaultChemCost(name)),
    getPackStock: (name) => Number(findPack(name)?.stock ?? 0),
    getPackPrice: (name) => Number(findPack(name)?.unitPrice ?? inferDefaultPackCost(name)),
    getFgStock: (name) => Number(findFg(name)?.stock ?? 0)
  };
}

/**
 * Evaluate BOM readiness, live COGS, Gross Margin, Bottleneck Material, and Max Buildable Batch
 * for either a Master Product Profile or a Production Formula.
 */
export function evaluateMasterProfileBom(profile, inventory, customVol = null, customDmg = null, customSmp = null) {
  const stdBatch = Math.max(1, Number(profile?.standard_batch_size || 1000));
  const batchVol = Math.max(1, Number(customVol ?? stdBatch));
  const packSize = Math.max(0.05, Number(profile?.pack_size || 1));
  const baseUnits = Math.ceil(batchVol / packSize);
  const dmgPct = Math.max(0, Number(customDmg ?? profile?.damage_buffer_pct ?? 2));
  const smpPct = Math.max(0, Number(customSmp ?? profile?.sample_buffer_pct ?? 1));
  const scaleFactor = batchVol / stdBatch;
  const upc = Math.max(1, Number(profile?.units_per_carton || 12));

  const rawChem = parseJsonArraySafe(profile?.chemical_bom ?? profile?.chemical_bom_json);
  const rawPack = parseJsonArraySafe(profile?.packing_bom ?? profile?.packing_bom_json);

  const chemLines = rawChem
    .map((c) => normalizeChemBomLine(c, inventory))
    .filter(Boolean)
    .map((c, idx) => {
      const avail = inventory ? inventory.getChemStock(c.material) : 0;
      const rate = inventory ? inventory.getChemPrice(c.material) : c.unitCost;
      const reqQty = +(Number(c.qtyPerBaseBatch || 0) * scaleFactor).toFixed(2);
      const short = Math.max(0, +(reqQty - avail).toFixed(2));
      const maxBatchVol = reqQty > 0 ? Math.floor((avail / reqQty) * batchVol) : Infinity;
      return {
        key: `C-${idx}-${c.material}`,
        type: 'chemical',
        material: c.material,
        uom: c.uom || 'KG',
        role: c.role || 'Active / Base',
        reqQty,
        avail,
        short,
        rate,
        lineCost: +(reqQty * rate).toFixed(2),
        maxBatchVol
      };
    });

  const packLines = rawPack
    .map((p) => normalizePackBomLine(p, inventory, baseUnits, upc))
    .filter(Boolean)
    .map((p, idx) => {
      const avail = inventory ? inventory.getPackStock(p.material) : 0;
      const rate = inventory ? inventory.getPackPrice(p.material) : p.unitCost;
      const sharePct = Math.max(1, Number(p.sharePct ?? 100));
      const ratio = Number(p.ratioPerUnit || 1);
      const isBox = String(p.category || '').toLowerCase().includes('box');
      const isKg = String(p.uom || '').toUpperCase().includes('KG');
      const baseQty = isBox
        ? Math.ceil((baseUnits * (sharePct / 100)) / upc)
        : isKg
        ? +(baseUnits * (sharePct / 100) * ratio).toFixed(2)
        : Math.ceil(baseUnits * (sharePct / 100) * ratio);
      const dmgQty = isKg ? +(baseQty * (dmgPct / 100)).toFixed(2) : Math.ceil(baseQty * (dmgPct / 100));
      const smpQty = isKg ? +(baseQty * (smpPct / 100)).toFixed(2) : Math.ceil(baseQty * (smpPct / 100));
      const reqQty = isKg ? +(baseQty + dmgQty + smpQty).toFixed(2) : baseQty + dmgQty + smpQty;
      const short = Math.max(0, +(reqQty - avail).toFixed(2));
      const maxBatchVol = reqQty > 0 ? Math.floor((avail / reqQty) * batchVol) : Infinity;
      return {
        key: `P-${idx}-${p.material}`,
        type: 'packing',
        category: p.category || 'Packing',
        material: p.material,
        uom: p.uom || 'NOS',
        sharePct,
        baseQty,
        dmgQty,
        smpQty,
        reqQty,
        avail,
        short,
        rate,
        lineCost: +(reqQty * rate).toFixed(2),
        maxBatchVol
      };
    });

  const allLines = [...chemLines, ...packLines];
  const shortages = allLines.filter((l) => l.short > 0);
  const bottleneck = allLines.reduce(
    (min, l) => (!min || l.maxBatchVol < min.maxBatchVol ? l : min),
    null
  );
  const maxBuildableBatch =
    bottleneck && Number.isFinite(bottleneck.maxBatchVol) ? bottleneck.maxBatchVol : 0;
  const totalChemCost = +chemLines.reduce((s, l) => s + l.lineCost, 0).toFixed(2);
  const totalPackCost = +packLines.reduce((s, l) => s + l.lineCost, 0).toFixed(2);
  const totalBatchCost = +(totalChemCost + totalPackCost).toFixed(2);
  const unitCost = baseUnits > 0 ? +(totalBatchCost / baseUnits).toFixed(2) : 0;
  const unitMrp = Number(profile?.unit_mrp || 0);
  const marginPct = unitMrp > 0 ? +(((unitMrp - unitCost) / unitMrp) * 100).toFixed(1) : 0;

  return {
    batchVol,
    baseUnits,
    chemLines,
    packLines,
    shortages,
    chemShortages: chemLines.filter((l) => l.short > 0),
    packShortages: packLines.filter((l) => l.short > 0),
    bottleneck,
    maxBuildableBatch,
    totalChemCost,
    totalPackCost,
    totalBatchCost,
    unitCost,
    unitMrp,
    marginPct,
    hasBom: chemLines.length > 0 || packLines.length > 0,
    isReady: (chemLines.length > 0 || packLines.length > 0) && shortages.length === 0
  };
}

/**
 * Evaluate a Production Formula for any scaled output quantity using live canonical inventory.
 */
export function evaluateFormulaBom(formula, inventory, customTargetQty = null, linkedProfile = null) {
  const baseQty = Math.max(1, Number(formula?.base_batch_qty || 500));
  const targetQty = Math.max(1, Number(customTargetQty ?? baseQty));
  const ratio = targetQty / baseQty;

  const rawChem = parseJsonArraySafe(formula?.chemical_ingredients ?? formula?.chemical_ingredients_json);
  const rawPack = parseJsonArraySafe(formula?.packing_materials ?? formula?.packing_materials_json);

  const chemLines = rawChem
    .map((c) => normalizeChemBomLine(c, inventory))
    .filter(Boolean)
    .map((c, idx) => {
      const avail = inventory ? inventory.getChemStock(c.material) : 0;
      const rate = inventory ? inventory.getChemPrice(c.material) : c.unitCost;
      const reqQty = +(Number(c.qty || 0) * ratio).toFixed(2);
      const short = Math.max(0, +(reqQty - avail).toFixed(2));
      const maxOutputQty = reqQty > 0 ? Math.floor((avail / reqQty) * targetQty) : Infinity;
      return {
        key: `FC-${idx}-${c.material}`,
        type: 'chemical',
        material: c.material,
        category: c.category,
        stage: c.stage,
        uom: c.uom || 'KG',
        baseQty: c.qty,
        reqQty,
        avail,
        short,
        rate,
        lineCost: +(reqQty * rate).toFixed(2),
        maxOutputQty
      };
    });

  const packLines = rawPack
    .map((p) => normalizePackBomLine(p, inventory, baseQty, linkedProfile?.units_per_carton || 12))
    .filter(Boolean)
    .map((p, idx) => {
      const avail = inventory ? inventory.getPackStock(p.material) : 0;
      const rate = inventory ? inventory.getPackPrice(p.material) : p.unitCost;
      const isNos = String(p.uom || '').toUpperCase() === 'NOS';
      const reqQty = isNos
        ? Math.ceil(Number(p.qty || 0) * ratio)
        : +(Number(p.qty || 0) * ratio).toFixed(2);
      const short = Math.max(0, +(reqQty - avail).toFixed(2));
      const maxOutputQty = reqQty > 0 ? Math.floor((avail / reqQty) * targetQty) : Infinity;
      return {
        key: `FP-${idx}-${p.material}`,
        type: 'packing',
        material: p.material,
        category: p.category,
        uom: p.uom || 'NOS',
        baseQty: p.qty,
        reqQty,
        avail,
        short,
        rate,
        lineCost: +(reqQty * rate).toFixed(2),
        maxOutputQty
      };
    });

  const allLines = [...chemLines, ...packLines];
  const shortages = allLines.filter((l) => l.short > 0);
  const bottleneck = allLines.reduce(
    (min, l) => (!min || l.maxOutputQty < min.maxOutputQty ? l : min),
    null
  );
  const maxBuildableQty =
    bottleneck && Number.isFinite(bottleneck.maxOutputQty) ? bottleneck.maxOutputQty : 0;
  const totalChemCost = +chemLines.reduce((s, l) => s + l.lineCost, 0).toFixed(2);
  const totalPackCost = +packLines.reduce((s, l) => s + l.lineCost, 0).toFixed(2);
  const totalBatchCost = +(totalChemCost + totalPackCost).toFixed(2);
  const unitCost = targetQty > 0 ? +(totalBatchCost / targetQty).toFixed(2) : 0;
  const unitMrp = Number(linkedProfile?.unit_mrp || 0);
  const marginPct = unitMrp > 0 ? +(((unitMrp - unitCost) / unitMrp) * 100).toFixed(1) : null;

  return {
    baseQty,
    targetQty,
    ratio,
    chemLines,
    packLines,
    shortages,
    chemShortages: chemLines.filter((l) => l.short > 0),
    packShortages: packLines.filter((l) => l.short > 0),
    bottleneck,
    maxBuildableQty,
    totalChemCost,
    totalPackCost,
    totalBatchCost,
    unitCost,
    unitMrp,
    marginPct,
    hasBom: chemLines.length > 0 || packLines.length > 0,
    isReady: (chemLines.length > 0 || packLines.length > 0) && shortages.length === 0
  };
}

/**
 * Build the complete Cross-Module Dependency & Intelligence Graph connecting:
 * Brand & Product Master <-> Production & Formulas <-> Chemicals Inventory <-> Packing Materials
 */
export function buildErpSmartGraph({
  productMasterProfiles = [],
  productionFormulas = [],
  productionBatchesV2 = [],
  inventory
} = {}) {
  const chemWhereUsed = new Map();
  const packWhereUsed = new Map();
  const profileByFormulaId = new Map();
  const profileByProductNorm = new Map();
  const formulaById = new Map();
  const formulaByProductNorm = new Map();

  const ensureChemEntry = (mat) => {
    const k = normKey(mat);
    if (!k) return null;
    if (!chemWhereUsed.has(k)) {
      chemWhereUsed.set(k, {
        material: mat,
        formulas: [],
        profiles: [],
        activeBatches: [],
        blockedProducts: [],
        committedDemandQty: 0
      });
    }
    return chemWhereUsed.get(k);
  };

  const ensurePackEntry = (mat) => {
    const k = normKey(mat);
    if (!k) return null;
    if (!packWhereUsed.has(k)) {
      packWhereUsed.set(k, {
        material: mat,
        formulas: [],
        profiles: [],
        activeBatches: [],
        blockedProducts: [],
        committedDemandQty: 0
      });
    }
    return packWhereUsed.get(k);
  };

  (productionFormulas || []).forEach((f) => {
    formulaById.set(f.id, f);
    if (f.product_name) formulaByProductNorm.set(normKey(f.product_name), f);
  });

  (productMasterProfiles || []).forEach((p) => {
    if (p.linked_formula_id) profileByFormulaId.set(p.linked_formula_id, p);
    if (p.product_name) profileByProductNorm.set(normKey(p.product_name), p);
  });

  // Index Formulas -> Chemicals & Packing
  const formulaEvaluations = new Map();
  (productionFormulas || []).forEach((f) => {
    const linkedProfile =
      profileByFormulaId.get(f.id) || profileByProductNorm.get(normKey(f.product_name)) || null;
    const ev = evaluateFormulaBom(f, inventory, f.base_batch_qty, linkedProfile);
    formulaEvaluations.set(f.id, { ...ev, linkedProfile });

    ev.chemLines.forEach((c) => {
      const rec = ensureChemEntry(c.material);
      if (!rec) return;
      rec.formulas.push({
        formulaId: f.id,
        bomCode: f.bom_code,
        formulaName: f.formula_name,
        productName: f.product_name,
        brand: f.brand,
        stage: c.stage,
        qty: c.reqQty,
        uom: c.uom,
        unitCost: c.rate,
        short: c.short
      });
    });

    ev.packLines.forEach((p) => {
      const rec = ensurePackEntry(p.material);
      if (!rec) return;
      rec.formulas.push({
        formulaId: f.id,
        bomCode: f.bom_code,
        formulaName: f.formula_name,
        productName: f.product_name,
        brand: f.brand,
        category: p.category,
        qty: p.reqQty,
        uom: p.uom,
        unitCost: p.rate,
        short: p.short
      });
    });
  });

  // Index Master Product Profiles -> Chemicals & Packing + Blocked Products
  const profileEvaluations = new Map();
  let readyToProduce = 0;
  let blockedByChem = 0;
  let blockedByPack = 0;
  let linkedPairs = 0;

  (productMasterProfiles || []).forEach((p) => {
    const ev = evaluateMasterProfileBom(p, inventory);
    const linkedFormula =
      (p.linked_formula_id && formulaById.get(p.linked_formula_id)) ||
      formulaByProductNorm.get(normKey(p.product_name)) ||
      null;
    if (linkedFormula) linkedPairs += 1;
    if (ev.isReady) readyToProduce += 1;
    if (ev.chemShortages.length > 0) blockedByChem += 1;
    if (ev.packShortages.length > 0) blockedByPack += 1;
    profileEvaluations.set(p.id, { ...ev, linkedFormula });

    ev.chemLines.forEach((c) => {
      const rec = ensureChemEntry(c.material);
      if (!rec) return;
      rec.profiles.push({
        profileId: p.id,
        skuCode: p.sku_code,
        productName: p.product_name,
        brand: p.brand_code,
        reqQty: c.reqQty,
        uom: c.uom,
        short: c.short
      });
      if (c.short > 0) {
        rec.blockedProducts.push({
          profileId: p.id,
          productName: p.product_name,
          brand: p.brand_code,
          deficit: c.short,
          uom: c.uom
        });
      }
    });

    ev.packLines.forEach((pk) => {
      const rec = ensurePackEntry(pk.material);
      if (!rec) return;
      rec.profiles.push({
        profileId: p.id,
        skuCode: p.sku_code,
        productName: p.product_name,
        brand: p.brand_code,
        category: pk.category,
        reqQty: pk.reqQty,
        uom: pk.uom,
        short: pk.short
      });
      if (pk.short > 0) {
        rec.blockedProducts.push({
          profileId: p.id,
          productName: p.product_name,
          brand: p.brand_code,
          deficit: pk.short,
          uom: pk.uom
        });
      }
    });
  });

  // Index Active Production Batches -> Chemicals & Packing
  const activeBatches = (productionBatchesV2 || []).filter((b) => Number(b.stage_index || 1) < 5);
  (productionBatchesV2 || []).forEach((b) => {
    const isActive = Number(b.stage_index || 1) < 5;
    const chemUsed = parseJsonArraySafe(b.chemical_used ?? b.chemical_used_json);
    const packUsed = parseJsonArraySafe(b.packing_used ?? b.packing_used_json);

    chemUsed.forEach((c) => {
      const mat = String(c?.material || c?.name || '').trim();
      if (!mat) return;
      const rec = ensureChemEntry(mat);
      if (!rec) return;
      rec.activeBatches.push({
        batchId: b.id,
        batchNo: b.batch_no,
        productName: b.product_name,
        brand: b.brand,
        stage: b.current_stage,
        stageIndex: Number(b.stage_index || 1),
        date: b.started_date,
        qty: Number(c.qty || 0),
        uom: c.uom || 'KG',
        isActive
      });
      if (isActive && !b.rm_deducted) {
        rec.committedDemandQty += Number(c.qty || 0);
      }
    });

    packUsed.forEach((p) => {
      const mat = String(p?.material || p?.name || '').trim();
      if (!mat) return;
      const rec = ensurePackEntry(mat);
      if (!rec) return;
      rec.activeBatches.push({
        batchId: b.id,
        batchNo: b.batch_no,
        productName: b.product_name,
        brand: b.brand,
        stage: b.current_stage,
        stageIndex: Number(b.stage_index || 1),
        date: b.started_date,
        qty: Number(p.qty || 0),
        uom: p.uom || 'NOS',
        isActive
      });
      if (isActive && !b.rm_deducted) {
        rec.committedDemandQty += Number(p.qty || 0);
      }
    });
  });

  // Build Unified Smart MRP Bottleneck Queue (Chemicals + Packing blocking production)
  const smartMrpBottlenecks = [];
  chemWhereUsed.forEach((rec) => {
    if (rec.blockedProducts.length > 0) {
      const live = inventory?.findChem(rec.material);
      const maxDeficit = Math.max(...rec.blockedProducts.map((bp) => bp.deficit));
      smartMrpBottlenecks.push({
        domain: 'chemical',
        material: rec.material,
        category: live?.category || 'Chemicals',
        uom: live?.uom || 'KG',
        currentStock: live?.stock ?? 0,
        maxDeficit,
        blockedCount: rec.blockedProducts.length,
        blockedProducts: rec.blockedProducts,
        vendor: live?.vendor || 'Approved Supplier',
        unitPrice: live?.unitPrice || 0
      });
    }
  });
  packWhereUsed.forEach((rec) => {
    if (rec.blockedProducts.length > 0) {
      const live = inventory?.findPack(rec.material);
      const maxDeficit = Math.max(...rec.blockedProducts.map((bp) => bp.deficit));
      smartMrpBottlenecks.push({
        domain: 'packing',
        material: rec.material,
        category: live?.category || 'Packing Material',
        uom: live?.uom || 'NOS',
        currentStock: live?.stock ?? 0,
        maxDeficit,
        blockedCount: rec.blockedProducts.length,
        blockedProducts: rec.blockedProducts,
        vendor: live?.vendor || 'Approved Packaging Supplier',
        unitPrice: live?.unitPrice || 0
      });
    }
  });
  smartMrpBottlenecks.sort((a, b) => b.blockedCount - a.blockedCount || b.maxDeficit - a.maxDeficit);

  return {
    chemWhereUsed,
    packWhereUsed,
    profileByFormulaId,
    profileByProductNorm,
    formulaById,
    formulaByProductNorm,
    profileEvaluations,
    formulaEvaluations,
    smartMrpBottlenecks,
    summary: {
      totalProfiles: (productMasterProfiles || []).length,
      totalFormulas: (productionFormulas || []).length,
      linkedPairs,
      readyToProduce,
      blockedByChem,
      blockedByPack,
      activeBatchesCount: activeBatches.length,
      bottleneckMaterialCount: smartMrpBottlenecks.length
    },
    getChemImpact: (name) => chemWhereUsed.get(normKey(name)) || null,
    getPackImpact: (name) => packWhereUsed.get(normKey(name)) || null
  };
}
