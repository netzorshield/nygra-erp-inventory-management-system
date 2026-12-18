import {
  FG_ITEMS_FULL
} from './nygraFullWorkbookData.js';
import {
  FG_MASTER_ITEMS,
  FG_DAYBOOK,
  FG_DAMAGES,
  FG_BRAND_SUMMARY
} from './nygraGodownRegistersData.js';
import {
  buildThresholdMap,
  getItemThreshold,
  classifyStockStatus
} from '../components/CriticalStockControlModal.jsx';
import { lowerKey, normKey } from '../utils/erpSmartEngine.js';
import { resolvePcsPerBox, pcsToBoxStats } from '../utils/pcsBoxUtils.js';

export const fmtNum = (n) =>
  Number(n || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2
  });

export const CAUSE_TAXONOMY = [
  { id: 'TRANSIT_LEAK', label: 'In-Transit Leakage & Bottle Puncturing', icon: '🚚', desc: 'Seal rupture or bottle burst during lorry transport' },
  { id: 'STACK_CRUSH', label: 'In-Storage Stacking Collapse / Carton Crush', icon: '📦', desc: 'Corrugated 3-ply carton crushed under pallet load' },
  { id: 'CAP_BREACH', label: 'Seal, Induction Wad or Cap Breach', icon: '🧴', desc: 'Defective induction seal or loose pull-push cap' },
  { id: 'LABEL_DEFECT', label: 'Torn, Smudged or Defective Labeling', icon: '🏷️', desc: 'Moisture peeled sticker or missing barcode batch info' },
  { id: 'FACTORY_DEFECT', label: 'Factory Fill Underfill / Contamination', icon: '🏭', desc: 'Sub-volume fill or particulate foreign material' },
  { id: 'HANDLING_DROP', label: 'Loading / Unloading Physical Drop & Shatter', icon: '💥', desc: 'Forklift or manual porter handling drop on floor' },
  { id: 'WEATHER_WATER', label: 'Warehouse Moisture / Monsoon Seepage', icon: '🌧️', desc: 'Rain water intrusion causing carton softness & mold' },
  { id: 'EXPIRY_DEGRADE', label: 'Batch Expiry / Chemical Degradation', icon: '⏳', desc: 'Phase separation, discoloration or expired shelf life' }
];

export const DISPOSITION_STRATEGIES = [
  { id: '100% Complete Scrap & Write-off', label: '100% Scrap & Complete Write-Off', color: 'rose', desc: 'Zero recovery. Deduct 100% from physical stock & book to CFO Scrap Loss ledger.' },
  { id: 'Salvage & Re-pack Intact Bottles', label: 'Salvage & Repack Intact Units', color: 'amber', desc: 'Intact bottles saved into fresh outer cartons. Only physically broken units deducted.' },
  { id: 'Return to Factory Floor for Reprocessing', label: 'Return to Wayanad Plant Floor', color: 'blue', desc: 'Pump usable chemical liquid back into factory reactor vessel for re-compounding.' },
  { id: 'Secondary Clearance / Institutional Scrap Sale', label: 'Secondary Clearance Outlet', color: 'violet', desc: 'Liquidation at steep discount to secondary institutional buyers (B-grade).' },
  { id: 'Insurance Surveyor Quarantine Hold', label: 'Insurance Quarantine Bay Hold', color: 'emerald', desc: 'Segregate damaged stock in locked quarantine bay pending insurance surveyor inspection.' }
];

export const GODOWN_LOCATIONS = [
  'Main Wayanad Central Godown',
  'Malappuram Regional Godown',
  'Calicut Transit Depot',
  'Kottayam Hub',
  'Route Delivery Van (In-Transit)',
  'Factory Floor Packing Line',
  '__CUSTOM__'
];

/**
 * Computes live Finished Goods Main Godown Inventory + Daybook + Damages + Channel Analytics
 */
export function computeFgGodownData({
  godownOps = [],
  channelCatalog = [],
  fgCatalog = [],
  fgBrands = [],
  stockThresholds = []
} = {}) {
  const itemMap = new Map();
  const normToKey = new Map();
  const masterMetaMap = new Map();
  FG_MASTER_ITEMS.forEach((m) => masterMetaMap.set((m.product || '').toLowerCase(), m));

  const usingDbCatalog = Array.isArray(fgCatalog) && fgCatalog.length > 0;

  if (usingDbCatalog) {
    fgCatalog.forEach((c) => {
      if (c.is_active === 0) return;
      const key = lowerKey(c.name);
      if (!key) return;
      const pcsPerBox = resolvePcsPerBox(c);
      itemMap.set(key, {
        id: c.id,
        n: c.name,
        name: c.name,
        c: c.brand || 'NYGRA',
        brand: c.brand || 'NYGRA',
        category: c.category || 'General',
        u: c.uom || 'pcs',
        uom: c.uom || 'pcs',
        b: pcsPerBox,
        packSize: pcsPerBox,
        pcs_per_box: pcsPerBox,
        carton_packing: pcsPerBox || 0,
        o: Number(c.opening_stock || 0),
        in: 0,
        out: 0,
        dmg: 0,
        unitPrice: Number(c.unit_price || 165),
        masterReorder: Number(c.reorder_level || 30)
      });
      normToKey.set(normKey(c.name), key);
    });
  } else {
    FG_ITEMS_FULL.forEach((it) => {
      const key = lowerKey(it.n);
      if (!key) return;
      const meta = masterMetaMap.get(it.n.toLowerCase());
      const defaultPrice =
        it.c === 'BULK' ? 95 :
          it.n.includes('5kg') || it.n.includes('5 Kg') ? 510 :
            it.n.includes('4kg') ? 390 :
              it.n.includes('3kg') ? 295 :
                it.n.includes('Combo') || it.n.includes('combo') ? 175 : 120;

      const pcsPerBox = resolvePcsPerBox(it);
      itemMap.set(key, {
        ...it,
        name: it.n,
        brand: it.c,
        uom: it.u,
        b: pcsPerBox,
        packSize: pcsPerBox,
        pcs_per_box: pcsPerBox,
        carton_packing: pcsPerBox || 0,
        in: 0,
        out: 0,
        dmg: 0,
        unitPrice: defaultPrice,
        masterReorder: meta?.reorder || 30
      });
      normToKey.set(normKey(it.n), key);
    });
  }

  const resolveItemKey = (name) => {
    const lk = lowerKey(name);
    if (!lk) return '';
    if (itemMap.has(lk)) return lk;
    return normToKey.get(normKey(name)) || lk;
  };

  const userTx = godownOps
    .filter((op) => op.k === 'tx' && op.m === 'fg')
    .map((op) => ({
      id: op.id,
      d: op.d || '',
      i: op.i,
      o: Number(op.o || 0),
      n: Number(op.n || 0),
      p: op.p || '',
      r: op.r || '',
      production_batch_no: op.production_batch_no || '',
      packing_no: op.packing_no || '',
      notes: op.notes || '',
      by: `${op.by_user || 'User'} (${op.by_role || 'Main FG Godown'})`,
      _u: true
    }));

  const allRawTx = [...FG_DAYBOOK, ...userTx];

  const legacyToCurrentName = new Map();
  (channelCatalog || []).forEach((c) => {
    legacyToCurrentName.set((c.legacyKey || c.name).toUpperCase(), c.name);
    legacyToCurrentName.set(c.name.toUpperCase(), c.name);
  });

  const allTx = allRawTx.map((t) => {
    const rawP = (t.p || '').trim();
    const mappedP = legacyToCurrentName.get(rawP.toUpperCase()) || rawP;
    return { ...t, p: mappedP };
  });

  allTx.forEach((t) => {
    const k = resolveItemKey(t.i);
    if (!k) return;
    if (!itemMap.has(k)) {
      itemMap.set(k, {
        n: t.i,
        name: t.i,
        c: 'NYGRA',
        brand: 'NYGRA',
        u: 'pcs',
        uom: 'pcs',
        o: 0,
        b: 12,
        packSize: 12,
        carton_packing: 12,
        in: 0,
        out: 0,
        dmg: 0,
        unitPrice: 165,
        masterReorder: 30
      });
      normToKey.set(normKey(t.i), k);
    }
    const rec = itemMap.get(k);
    rec.in += Number(t.n || 0);
    rec.out += Number(t.o || 0);
  });

  const userDmg = godownOps
    .filter((op) => op.k === 'dmg' && (!op.m || op.m === 'fg'))
    .map((op, idx) => ({
      id: op.id,
      d: op.d,
      i: op.i,
      q: Number(op.q || op.o || 0),
      p: op.p || 'Main Wayanad Central Godown',
      c: op.c || 'In-Storage Stacking Collapse / Carton Crush',
      t: op.t || '100% Complete Scrap & Write-off',
      s: op.s || 'Deducted from Net Stock',
      r: op.r || (op.id ? `DMG-${op.id.slice(-6)}` : `DMG-AUDIT-${1000 + idx}`),
      pr: Number(op.pr || 0),
      by_role: op.by_role || 'Main Godown In-Charge',
      by_user: op.by_user || 'Anandakrishnan P.',
      ts: op.ts,
      _u: true
    }));

  const damagesList = [
    ...(FG_DAMAGES || []).map((dm, idx) => {
      const fallbackSku = dm.i && !dm.i.toLowerCase().includes('godown') ? dm.i : 'Nygra Floor cleaner combo 500Mlx2';
      const qtyVal = Number(dm.q || dm.p || 0);
      return {
        id: `STATIC-DMG-${idx}`,
        d: dm.d || '2026-07-11',
        i: fallbackSku,
        q: qtyVal,
        p: typeof dm.p === 'string' && dm.p ? dm.p : dm.i?.toLowerCase().includes('godown') ? dm.i.toUpperCase() : 'MALAPPURAM GODOWN',
        c: dm.c || 'Transit leakage / carton crush',
        t: dm.t || '100% Complete Scrap & Write-off',
        s: dm.s || 'Audited & Deducted',
        r: `DMG-LEGACY-${1001 + idx}`,
        pr: Math.round(qtyVal * 165),
        by_role: 'Regional Logistics Audit',
        by_user: 'Manoj K. P.',
        _u: false
      };
    }),
    ...userDmg
  ];

  damagesList.forEach((dm) => {
    const rec = itemMap.get(resolveItemKey(dm.i));
    if (rec) rec.dmg += Number(dm.q || 0);
  });

  const totDamagedUnits = damagesList.reduce((s, dm) => s + Number(dm.q || 0), 0);
  const totDamagedLoss = damagesList.reduce((s, dm) => {
    const rec = itemMap.get(resolveItemKey(dm.i));
    const rate = Number(dm.pr) > 0 ? Number(dm.pr) : Math.round(Number(dm.q || 0) * Number(rec?.unitPrice || 165));
    return s + rate;
  }, 0);
  const totDamagedBoxes = damagesList.reduce((s, dm) => {
    const rec = itemMap.get(resolveItemKey(dm.i));
    const pk = rec ? resolvePcsPerBox(rec) : null;
    return s + (pk && pk > 0 ? Number(dm.q || 0) / pk : 0);
  }, 0);

  const thresholdMap = buildThresholdMap(stockThresholds);

  const items = [...itemMap.values()].map((x) => {
    const rawStock = +(Number(x.o || 0) + x.in - x.out - x.dmg).toFixed(2);
    const stock = +Math.max(0, rawStock).toFixed(2);
    const pcsPerBox = resolvePcsPerBox(x);
    const openingBoxStats = pcsToBoxStats(x.o || 0, pcsPerBox);
    const inBoxStats = pcsToBoxStats(x.in || 0, pcsPerBox);
    const outBoxStats = pcsToBoxStats(x.out || 0, pcsPerBox);
    const dmgBoxStats = pcsToBoxStats(x.dmg || 0, pcsPerBox);
    const closingBoxStats = pcsToBoxStats(stock, pcsPerBox);
    const boxes = closingBoxStats.applicable ? closingBoxStats.decimal : 0;
    const defaultLvl = x.out > 1000 ? 100 : x.out > 100 ? 30 : 10;
    const th = getItemThreshold(thresholdMap, 'fg', x.n, 0, defaultLvl);
    const criticalLimit = th.criticalLimit;
    const lvl = th.reorderLimit;
    const status = classifyStockStatus(stock, criticalLimit, lvl);
    const sug = Math.max(0, Math.ceil(2 * lvl - stock));
    const stockValue = Math.round(Math.max(0, stock) * Number(x.unitPrice || 165));

    return {
      ...x,
      stock,
      boxes,
      pcs_per_box: pcsPerBox,
      packSize: pcsPerBox,
      carton_packing: pcsPerBox || 0,
      openingBoxes: openingBoxStats.decimal,
      inBoxes: inBoxStats.decimal,
      outBoxes: outBoxStats.decimal,
      dmgBoxes: dmgBoxStats.decimal,
      closingBoxes: closingBoxStats.decimal,
      openingBoxStats,
      inBoxStats,
      outBoxStats,
      dmgBoxStats,
      closingBoxStats,
      criticalLimit,
      lvl,
      isCustomThreshold: th.isCustom,
      thresholdUpdatedBy: th.updatedBy,
      sug,
      status,
      stockValue
    };
  });

  const allKnownBrands = Array.from(new Set([
    ...(fgBrands || []).map((b) => b.code),
    ...items.map((i) => i.c).filter(Boolean)
  ]));

  const byBrand = {};
  allKnownBrands.forEach((bCode) => {
    const bItems = items.filter((i) => i.c === bCode);
    const brandMeta = (fgBrands || []).find((b) => b.code === bCode);
    byBrand[bCode] = {
      brand: bCode,
      code: bCode,
      id: brandMeta?.id,
      name: brandMeta?.name || bCode,
      description: brandMeta?.description || '',
      skuCount: bItems.length,
      totIn: bItems.reduce((s, i) => s + i.in, 0),
      totOut: bItems.reduce((s, i) => s + i.out, 0),
      totClosing: bItems.reduce((s, i) => s + Math.max(0, i.stock), 0),
      totBoxes: bItems.reduce((s, i) => s + i.boxes, 0),
      crit: bItems.filter((i) => i.status === 'Critical').length
    };
  });

  const partyMap = new Map();
  allTx.forEach((t) => {
    const pName = (t.p || 'UNSPECIFIED').trim() || 'INTERNAL / BRANCH';
    if (!partyMap.has(pName)) {
      partyMap.set(pName, { party: pName, totalOut: 0, totalIn: 0, txCount: 0 });
    }
    const pRec = partyMap.get(pName);
    pRec.totalOut += Number(t.o || 0);
    pRec.totalIn += Number(t.n || 0);
    pRec.txCount += 1;
  });

  let totProdIn = 0;
  let totReturnIn = 0;
  allTx.forEach((t) => {
    const inQty = Number(t.n || 0);
    if (inQty > 0) {
      const pUpper = String(t.p || '').toUpperCase();
      const rUpper = String(t.r || '').toUpperCase();
      const isProd =
        pUpper.includes('MAIN GODOWN') ||
        pUpper.includes('PRODUCTION') ||
        pUpper.includes('FACTORY') ||
        pUpper.includes('PLANT') ||
        rUpper.includes('PRODUCTION') ||
        rUpper.includes('BATCH') ||
        rUpper.includes('MFG');
      if (isProd) {
        totProdIn += inQty;
      } else {
        totReturnIn += inQty;
      }
    }
  });

  const outboundChannels = [...partyMap.values()]
    .filter((p) => p.totalOut > 0)
    .sort((a, b) => b.totalOut - a.totalOut);

  return {
    items,
    tx: allTx,
    damages: damagesList,
    byBrand,
    outboundChannels,
    totOpening: items.reduce((s, i) => s + Number(i.o || 0), 0),
    totIn: items.reduce((s, i) => s + i.in, 0),
    totProdIn,
    totReturnIn,
    totOut: items.reduce((s, i) => s + i.out, 0),
    totDmg: items.reduce((s, i) => s + i.dmg, 0),
    totDamagedUnits,
    totDamagedLoss,
    totDamagedBoxes: +totDamagedBoxes.toFixed(1),
    totClosing: items.reduce((s, i) => s + Math.max(0, i.stock), 0),
    totBoxes: items.reduce((s, i) => s + i.boxes, 0),
    totValue: items.reduce((s, i) => s + i.stockValue, 0),
    critCount: items.filter((i) => i.status === 'Critical').length,
    lowCount: items.filter((i) => i.status === 'Low Stock').length,
    okCount: items.filter((i) => i.status === 'Healthy').length
  };
}

