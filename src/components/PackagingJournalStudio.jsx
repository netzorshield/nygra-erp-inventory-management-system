import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Scale,
  Edit3,
  Plus,
  Trash2,
  Check,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Zap,
  Copy,
  Save,
  Tag,
  Calculator,
  ArrowLeft,
  SlidersHorizontal,
  Layers,
  Package,
  Weight,
  ShieldCheck,
  IndianRupee,
  Eye,
  X,
  Lock
} from 'lucide-react';
import {
  getPhenyleVariantsByBrand,
  getPhenyleComboStickerByBrand,
  findPhenyleStickerBySku
} from '../data/phenyleStickerMaster.js';
import { inferDefaultPackCost } from '../utils/erpSmartEngine.js';
import { parseBottleWeightGrams } from './BrandBatchComponentSelector.jsx';
import NygraGeometricLogo from './NygraGeometricLogo.jsx';

const fmtNum = (v, dec = 2) => {
  const n = Number(v || 0);
  if (Number.isNaN(n)) return '0';
  return Number.isInteger(n)
    ? n.toLocaleString('en-IN')
    : n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: dec });
};

const fmtCurrency = (v, dec = 2) => {
  const n = Number(v || 0);
  if (Number.isNaN(n)) return '₹0.00';
  return `₹${n.toLocaleString('en-IN', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec
  })}`;
};

const estimateItemUnitCost = (category, skuName, liveItem) => {
  const explicit = Number(liveItem?.unitCost || liveItem?.rate || liveItem?.cost || 0);
  if (explicit > 0) return explicit;
  const lower = String(skuName || '').toLowerCase();
  if (category === 'Bottle') {
    if (lower.includes('5000') || lower.includes('5ltr') || lower.includes('5 l')) return 38.5;
    if (lower.includes('1000') || lower.includes('1 ltr') || lower.includes('1 l')) return 9.5;
    if (lower.includes('500')) return 6.2;
    return 7.5;
  }
  if (category === 'Outer Box') {
    if (lower.includes('printed')) return 24.0;
    return 18.5;
  }
  if (category === 'Outer Cap') return 1.15;
  if (category === 'Inner Cap') return 0.55;
  if (category === 'Sticker' || category === 'Combo Sticker') return 0.75;
  if (category === 'Shrink Sleeve') return 1.1;
  return Number(inferDefaultPackCost?.(skuName, category) || 1.25);
};

const estimateItemUnitWeightGrams = (category, skuName, liveItem, unitWeightMasterMap = null) => {
  const fromMaster = unitWeightMasterMap?.get(String(skuName || '').toLowerCase().trim());
  if (Number(fromMaster || 0) > 0) return Number(fromMaster);
  const explicit = Number(liveItem?.unitWeightGrams || 0);
  if (explicit > 0) return explicit;
  if (category === 'Bottle') return parseBottleWeightGrams(skuName);
  if (category === 'Outer Cap') return String(skuName || '').toLowerCase().includes('pull push') ? 3.8 : 3.2;
  if (category === 'Inner Cap') return 2.15;
  if (category === 'Sticker' || category === 'Combo Sticker') return 2.3;
  if (category === 'Shrink Sleeve') return 2.5;
  if (category === 'Outer Box') return 420;
  return 0;
};

export default function PackagingJournalStudio({
  bomKits = [],
  selectedKitId,
  packItems = [],
  bottleItems = [],
  outerBoxItems = [],
  packingUnitWeights = [],
  kitEditorModal,
  setKitEditorModal,
  onOpenKitEditor,
  onOpenNewKit,
  onSaveKit,
  inferClosureSystemFromKit,
  CLOSURE_SYSTEM_META = {},
  CAP_SKU_METADATA = {},
  isBottleOrOuterBoxSku,
  notify
}) {
  const [kitSearchQuery, setKitSearchQuery] = useState('');
  const [kitBrandFilter, setKitBrandFilter] = useState('ALL');
  const [kitTypeFilter, setKitTypeFilter] = useState('ALL');
  const [previewKitId, setPreviewKitId] = useState(null);
  const [previewBatchVol, setPreviewBatchVol] = useState(1000);

  const previewKit = useMemo(() => {
    if (!previewKitId) return null;
    return (bomKits || []).find((k) => k.id === previewKitId) || null;
  }, [bomKits, previewKitId]);

  // Unit Weight Master lookup map (matches Batch Packaging Allocation single source of truth)
  const unitWeightMasterMap = useMemo(() => {
    const map = new Map();
    (packingUnitWeights || []).forEach((w) => {
      const k = String(w?.sku_name || '').toLowerCase().trim();
      const g = Number(w?.unit_weight_grams || 0);
      if (k && g > 0) map.set(k, g);
    });
    return map;
  }, [packingUnitWeights]);

  // Compute Read-Only Batch Requirement Preview from the persisted Packaging Journal Studio kit
  const previewCalc = useMemo(() => {
    if (!previewKit) return null;
    const pSize = Math.max(0.05, Number(previewKit.packSize || 1));
    const vol = Math.max(1, Number(previewBatchVol || 1000));
    const baseUnits = Math.ceil(vol / pSize);
    const unitsPerCarton = Math.max(1, Number(previewKit.unitsPerCarton || 12));
    const totalBoxes = Math.ceil(baseUnits / unitsPerCarton);
    const dmgPct = Math.max(0, Number(previewKit.damageBufferPct ?? previewKit.defaultBufferPct ?? 2));
    const smpPct = Math.max(0, Number(previewKit.sampleDiffPct ?? 1));
    const smpFixed = Math.max(0, Math.round(Number(previewKit.sampleFixedQty ?? 0)));
    const totalBufPct = +(dmgPct + smpPct).toFixed(2);
    const comps = Array.isArray(previewKit.components) ? previewKit.components : [];
    const cs = inferClosureSystemFromKit ? inferClosureSystemFromKit(previewKit) : (previewKit.closureSystem || 'INTEGRATED_LID');
    const isPouch = cs === 'POUCH_HEAT_SEAL' || previewKit.includeBottle === false;

    const rows = [];
    const pushRow = ({ layer, category, skuName, ratioText, sharePct = 100, baseQty, applyBuf = true }) => {
      if (!skuName || skuName === 'NONE') return;
      const dmgQty = applyBuf ? Math.ceil(baseQty * (dmgPct / 100)) : 0;
      const smpQty = applyBuf ? Math.ceil(baseQty * (smpPct / 100)) + smpFixed : 0;
      const totalNos = baseQty + dmgQty + smpQty;
      const liveItem =
        category === 'Bottle'
          ? bottleItems.find((x) => x.n.toLowerCase() === skuName.toLowerCase())
          : category === 'Outer Box'
            ? outerBoxItems.find((x) => x.n.toLowerCase() === skuName.toLowerCase())
            : packItems.find((x) => x.n.toLowerCase() === skuName.toLowerCase());
      const avail = Number(liveItem?.stock || 0);
      const unitWtGrams = estimateItemUnitWeightGrams(category, skuName, liveItem, unitWeightMasterMap);
      const weightKg = unitWtGrams > 0 ? +((totalNos * unitWtGrams) / 1000).toFixed(3) : 0;
      const unitCost = estimateItemUnitCost(category, skuName, liveItem);
      const lineCost = +(totalNos * unitCost).toFixed(2);
      rows.push({
        layer,
        category,
        skuName,
        ratioText,
        sharePct,
        bufferLabel: applyBuf ? `+${totalBufPct}%${smpFixed > 0 ? ` +${smpFixed} QC` : ''}` : '0% (Exact)',
        baseQty,
        bufferQty: dmgQty + smpQty,
        totalNos,
        unitWtGrams,
        weightKg,
        unitCost,
        lineCost,
        avail,
        short: Math.max(0, totalNos - avail)
      });
    };

    // Layer 1: Primary Bottle or Laminated Pouch
    if (!isPouch && previewKit.defaultBottleSku) {
      pushRow({
        layer: 'Layer 1 • Primary Container',
        category: 'Bottle',
        skuName: previewKit.defaultBottleSku,
        ratioText: '1 : 1 / Unit',
        baseQty: baseUnits,
        applyBuf: true
      });
    }
    comps
      .filter((c) => c.type === 'PRIMARY_CONTAINER')
      .forEach((c) => {
        const perU = Number(c.perUnit || 1);
        pushRow({
          layer: 'Layer 1 • Primary Container',
          category: 'Pouch',
          skuName: c.material,
          ratioText: `${perU} : 1`,
          baseQty: Math.ceil(baseUnits * perU),
          applyBuf: c.applyBuffer !== false
        });
      });

    // Layer 2: Closure System (Outer Cap & Inner Plug)
    comps
      .filter((c) => c.type === 'CLOSURE_CAP')
      .forEach((c) => {
        const perU = Math.max(0.1, Number(c.perUnit || 1));
        pushRow({
          layer: 'Layer 2 • Closure (Outer Cap)',
          category: 'Outer Cap',
          skuName: c.material,
          ratioText: `${perU} : 1`,
          baseQty: Math.ceil(baseUnits * perU),
          applyBuf: c.applyBuffer !== false
        });
      });
    comps
      .filter((c) => c.type === 'CLOSURE_INNER_CAP')
      .forEach((c) => {
        const perU = Math.max(0.1, Number(c.perUnit || 1));
        pushRow({
          layer: 'Layer 2 • Closure (Inner Plug)',
          category: 'Inner Cap',
          skuName: c.material,
          ratioText: `${perU} : 1`,
          baseQty: Math.ceil(baseUnits * perU),
          applyBuf: c.applyBuffer !== false
        });
      });

    // Layer 3: Stickers & Labels (exact parity with Batch Packaging Allocation)
    const explicitLabelComps = comps.filter((c) => c.type === 'LABEL_STICKER' && c.material && c.material !== 'NONE');
    const explicitComboStickers = comps.filter((c) => c.type === 'COMBO_STICKER' && c.material && c.material !== 'NONE');
    const famLowerPreview = `${previewKit.productFamily || ''} ${previewKit.product || ''}`.toLowerCase();
    const isPhenylePreview = cs === 'PHENYL_DUAL_CAP' || famLowerPreview.includes('phenyl');
    const previewStickerMode =
      previewKit.stickerMode === 'SINGLE' || previewKit.stickerMode === 'MULTI_FLAVOUR'
        ? previewKit.stickerMode
        : isPhenylePreview
          ? 'MULTI_FLAVOUR'
          : 'SINGLE';

    if (explicitLabelComps.length > 0 && !(explicitLabelComps.length === 1 && previewStickerMode === 'MULTI_FLAVOUR' && isPhenylePreview)) {
      explicitLabelComps.forEach((c) => {
        const sh = Math.max(1, Number(c.sharePct ?? 100));
        const perU = Number(c.perUnit || previewKit.labelRatio || 1);
        const bQty = Math.ceil(baseUnits * (sh / 100) * perU);
        pushRow({
          layer: 'Layer 3 • Stickers & Labels',
          category: 'Sticker',
          skuName: c.material,
          ratioText: sh < 100 ? `${perU}:1 (${sh}%)` : `${perU} : 1`,
          sharePct: sh,
          baseQty: bQty,
          applyBuf: c.applyBuffer !== false
        });
      });
    } else if (previewStickerMode === 'MULTI_FLAVOUR' && isPhenylePreview) {
      const bUpper = String(previewKit.brand || 'NYGRA').toUpperCase();
      const bKey = bUpper.includes('PERINNA')
        ? 'PERINNA'
        : bUpper.includes('OMOS')
          ? 'OMOS'
          : bUpper.includes('SPOTEX')
            ? 'SPOTEX'
            : bUpper.includes('RUBIZ')
              ? 'RUBIZ'
              : 'NYGRA';
      const allVars = getPhenyleVariantsByBrand(bKey);
      const selectedCodes = Array.isArray(previewKit.selectedFlavourCodes) && previewKit.selectedFlavourCodes.length > 0
        ? previewKit.selectedFlavourCodes
        : allVars.map((v) => v.fragranceCode);
      const varsToUse = allVars.filter((v) => selectedCodes.includes(v.fragranceCode));
      const list = varsToUse.length > 0 ? varsToUse : allVars;
      const sharePct = +(100 / Math.max(1, list.length)).toFixed(1);
      list.forEach((v) => {
        pushRow({
          layer: `Layer 3 • Flavour Sticker (${v.variant})`,
          category: 'Sticker',
          skuName: v.skuName,
          ratioText: `1 : ${list.length} (${sharePct}%)`,
          sharePct,
          baseQty: Math.round((baseUnits * sharePct) / 100),
          applyBuf: true
        });
      });
    }

    explicitComboStickers.forEach((c) => {
      const bundle = Math.max(1, Number(c.bundleSize || previewKit.comboBundleSize || 2));
      pushRow({
        layer: 'Layer 3 • Combo Offer Sticker',
        category: 'Combo Sticker',
        skuName: c.material,
        ratioText: `1 : ${bundle} Units`,
        sharePct: 100,
        baseQty: Math.ceil(baseUnits / bundle),
        applyBuf: c.applyBuffer !== false
      });
    });

    // Layer 4A: Combo Shrink Sleeves
    if (previewKit.isComboSKU) {
      comps
        .filter((c) => c.type === 'SHRINK_SLEEVE')
        .forEach((c) => {
          const sh = Math.max(1, Number(c.allocationPct ?? 100));
          const bundle = Math.max(1, Number(c.bundleSize || previewKit.comboBundleSize || 2));
          const qPerB = Math.max(1, Number(c.qtyPerBundle || 1));
          const bQty = Math.ceil((baseUnits * (sh / 100)) / bundle) * qPerB;
          pushRow({
            layer: 'Layer 4 • Combo Shrink Sleeve',
            category: 'Shrink Sleeve',
            skuName: c.material,
            ratioText: `${qPerB} / ${bundle} Units`,
            sharePct: sh,
            baseQty: bQty,
            applyBuf: c.applyBuffer !== false
          });
        });
    }

    // Layer 4B: Master Cartons / Outer Boxes
    const masterBoxes =
      Array.isArray(previewKit.masterOuterBoxes) && previewKit.masterOuterBoxes.length > 0
        ? previewKit.masterOuterBoxes
        : comps.filter((c) => c.type === 'OUTER_CARTON');
    masterBoxes.forEach((box) => {
      const sh = Math.max(1, Number(box.allocationPct ?? 100));
      const upc = Math.max(1, Number(box.unitsPerCarton || unitsPerCarton));
      const bQty = Math.ceil((baseUnits * (sh / 100)) / upc);
      pushRow({
        layer: 'Layer 4 • Master Carton',
        category: 'Outer Box',
        skuName: box.material,
        ratioText: `1 Box / ${upc} Units`,
        sharePct: sh,
        baseQty: bQty,
        applyBuf: box.applyBuffer !== false
      });
    });

    const totalCost = +rows.reduce((s, r) => s + r.lineCost, 0).toFixed(2);
    const costPerUnit = baseUnits > 0 ? +(totalCost / baseUnits).toFixed(2) : 0;
    const totalTareKg = +rows.reduce((s, r) => s + r.weightKg, 0).toFixed(3);
    const unitTareGrams = baseUnits > 0 ? +((totalTareKg * 1000) / baseUnits).toFixed(1) : 0;
    const shortageCount = rows.filter((r) => r.short > 0).length;

    const hasPrimaryLayer = rows.some((r) => r.category === 'Bottle' || r.category === 'Pouch');
    const hasOuterCap = rows.some((r) => r.category === 'Outer Cap');
    const hasInnerCap = rows.some((r) => r.category === 'Inner Cap');
    const stickerCount = rows.filter((r) => r.category === 'Sticker' || r.category === 'Combo Sticker').length;
    const sleeveCount = rows.filter((r) => r.category === 'Shrink Sleeve').length;
    const cartonCount = rows.filter((r) => r.category === 'Outer Box').length;

    const layerStatuses = [
      {
        id: 'primary',
        label: 'Primary Container',
        configured: hasPrimaryLayer,
        detail: hasPrimaryLayer
          ? isPouch
            ? 'Pouch Saved'
            : 'Bottle Saved'
          : 'Not Configured'
      },
      {
        id: 'closure',
        label: 'Closure System',
        configured: true,
        detail:
          hasOuterCap && hasInnerCap
            ? 'Dual-Cap Saved'
            : hasOuterCap
              ? 'Outer Cap Saved'
              : cs === 'POUCH_HEAT_SEAL' || isPouch
                ? 'Heat-Seal Pouch'
                : 'Integrated Lid'
      },
      {
        id: 'stickers',
        label: 'Labels & Stickers',
        configured: stickerCount > 0 || isPouch,
        detail: stickerCount > 0 ? `${stickerCount} Saved` : isPouch ? 'Pre-Printed' : 'Missing'
      },
      {
        id: 'sleeve',
        label: 'Shrink Sleeve',
        configured: !previewKit.isComboSKU || sleeveCount > 0,
        detail: previewKit.isComboSKU
          ? sleeveCount > 0
            ? `Combo (${sleeveCount} Saved)`
            : 'Missing Sleeve'
          : 'Standard (Off)'
      },
      {
        id: 'carton',
        label: 'Master Carton',
        configured: cartonCount > 0,
        detail: cartonCount > 0 ? `${cartonCount} Box Saved` : 'Not Configured'
      }
    ];

    return {
      vol,
      pSize,
      baseUnits,
      unitsPerCarton,
      totalBoxes,
      dmgPct,
      smpPct,
      smpFixed,
      closureSystem: cs,
      rows,
      totalCost,
      costPerUnit,
      totalTareKg,
      unitTareGrams,
      shortageCount,
      layerStatuses,
      allLayersConfigured: layerStatuses.every((ls) => ls.configured)
    };
  }, [previewKit, previewBatchVol, bottleItems, outerBoxItems, packItems, unitWeightMasterMap, inferClosureSystemFromKit]);

  const kitsTableFiltered = useMemo(() => {
    const q = kitSearchQuery.trim().toLowerCase();
    return (bomKits || []).filter((k) => {
      if (kitBrandFilter !== 'ALL' && String(k.brand || '').toUpperCase() !== kitBrandFilter) {
        return false;
      }
      if (kitTypeFilter === 'COMBO' && !k.isComboSKU) return false;
      if (kitTypeFilter === 'STANDARD' && k.isComboSKU) return false;
      if (q) {
        const hay = `${k.id || ''} ${k.product || ''} ${k.brand || ''} ${k.productFamily || ''} ${k.packSize || ''}${k.packUnit || ''} ${k.defaultBottleSku || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bomKits, kitSearchQuery, kitBrandFilter, kitTypeFilter]);

  const capSkus = useMemo(() => packItems.filter((i) => i.c === 'Caps'), [packItems]);
  const stickerSkus = useMemo(() => packItems.filter((i) => i.c === 'Stickers'), [packItems]);
  const sleeveSkus = useMemo(() => packItems.filter((i) => i.c === 'Sleeves'), [packItems]);

  // =========================================================================
  // VIEW A: PACKAGING JOURNAL STUDIO — MASTER SKU CATALOG
  // =========================================================================
  if (!kitEditorModal?.open) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0F3460] to-[#1D4ED8] text-white flex items-center justify-center shrink-0 shadow-xs">
              <NygraGeometricLogo className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-black text-slate-900">
                  Packaging Journal Studio
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#1D4ED8] border border-blue-200 text-[10px] font-black">
                  {bomKits.length} Finished Goods Kits
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                All-in-one packaging definition workspace — unify Bottle, Outer/Inner Cap, Multi-Variant Stickers, Shrink Sleeves, Master Cartons, BOM Ratios, Tare Weights &amp; Live MRP Simulation.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={kitSearchQuery}
              onChange={(e) => setKitSearchQuery(e.target.value)}
              placeholder="Search product, brand, pack size, SKU..."
              className="w-64 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:bg-white focus:border-blue-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                const targetKit =
                  kitsTableFiltered.find((k) => k.id === selectedKitId) ||
                  kitsTableFiltered[0] ||
                  bomKits[0];
                if (targetKit) onOpenKitEditor(targetKit);
              }}
              disabled={bomKits.length === 0}
              className="px-3.5 py-2 rounded-xl bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] border border-blue-200 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Open Studio Editor</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewKit}
              className="px-3.5 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ New Packaging Kit</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {['ALL', 'NYGRA', 'PERINNA', 'SHILAH', 'OMOS', 'RUBIZ / EEZY', 'SPOTEX'].map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setKitBrandFilter(b)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition ${
                  kitBrandFilter === b
                    ? 'bg-[#0F3460] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {b}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {[
              { id: 'ALL', label: `All Kits (${bomKits.length})` },
              { id: 'STANDARD', label: `Standard Single-Unit (${bomKits.filter((k) => !k.isComboSKU).length})` },
              { id: 'COMBO', label: `Combo Offer Packs (${bomKits.filter((k) => k.isComboSKU).length})` }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setKitTypeFilter(t.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                  kitTypeFilter === t.id
                    ? t.id === 'COMBO'
                      ? 'bg-purple-50 text-purple-800 border-purple-300'
                      : 'bg-[#EFF6FF] text-[#1D4ED8] border-blue-200'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Kit ID &amp; Finished Product Variant</th>
                <th className="py-3 px-3">Brand / Closure &amp; Pack Policy</th>
                <th className="py-3 px-3 text-center">Pack Size</th>
                <th className="py-3 px-3 text-center">Carton &amp; Buffer</th>
                <th className="py-3 px-4">Linked Packaging BOM Components &amp; Unit Weights</th>
                <th className="py-3 px-4 text-right">Studio Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {kitsTableFiltered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400 text-xs">
                    No Packaging Journal Kits match your filter. Click <strong>&ldquo;+ New Packaging Kit&rdquo;</strong> to define one.
                  </td>
                </tr>
              ) : (
                kitsTableFiltered.map((kit) => {
                  const cs = inferClosureSystemFromKit(kit);
                  const csMeta = CLOSURE_SYSTEM_META[cs] || CLOSURE_SYSTEM_META.INTEGRATED_LID || {};
                  const bottleMatch = kit.defaultBottleSku
                    ? bottleItems.find((b) => b.n.toLowerCase() === kit.defaultBottleSku.toLowerCase())
                    : null;
                  const bottleTare = kit.defaultBottleSku ? parseBottleWeightGrams(kit.defaultBottleSku) : 0;
                  const masterBoxes = Array.isArray(kit.masterOuterBoxes) ? kit.masterOuterBoxes : [];
                  return (
                    <tr key={kit.id} className="hover:bg-slate-50/80 align-top">
                      <td className="py-3 px-4">
                        <div className="font-mono text-[10px] font-bold text-slate-400">{kit.id}</div>
                        <div className="font-extrabold text-slate-900 text-xs mt-0.5">{kit.product}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Family: {kit.productFamily} • Density: {kit.density} kg/L
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-col items-start gap-1">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border border-blue-200 text-[10px] font-extrabold">
                            {kit.brand}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[9px] font-black whitespace-nowrap ${csMeta.pillClass || 'bg-slate-100 text-slate-700 border-slate-200'}`}
                          >
                            {csMeta.shortPill || cs}
                          </span>
                          {kit.isComboSKU ? (
                            <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200 text-[9px] font-black whitespace-nowrap">
                              COMBO {kit.comboBundleSize || 2}× • Sleeve ON
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[9px] font-bold whitespace-nowrap">
                              Standard • No Sleeve
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center font-mono font-black text-slate-900">
                        {kit.packSize} {kit.packUnit}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-mono font-bold text-[11px] text-slate-800">
                          {kit.unitsPerCarton} / Box
                        </span>
                        <div className="text-[10px] text-slate-500 mt-0.5">Labels: {kit.labelRatio}:1</div>
                        <div className="text-[10px] text-rose-600 font-semibold mt-0.5">
                          Buf: +{kit.damageBufferPct ?? kit.defaultBufferPct ?? 2}%
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          {kit.includeBottle !== false && kit.defaultBottleSku && (
                            <div className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1 rounded border bg-blue-50/60 border-blue-200">
                              <div className="truncate">
                                <span className="font-bold text-blue-700">Primary Bottle: </span>
                                <span className="font-extrabold text-slate-900">{kit.defaultBottleSku}</span>
                              </div>
                              <div className="shrink-0 flex items-center gap-2 font-mono text-[10px]">
                                <span className="px-1.5 py-0.2 rounded bg-white text-blue-800 border border-blue-200 font-bold">
                                  {bottleTare}g
                                </span>
                                <span
                                  className={
                                    (bottleMatch?.stock || 0) <= 0
                                      ? 'text-rose-600 font-bold'
                                      : 'text-emerald-700 font-bold'
                                  }
                                >
                                  {fmtNum(bottleMatch?.stock || 0)} NOS
                                </span>
                              </div>
                            </div>
                          )}
                          {(kit.components || []).map((c, idx) => {
                            const match = packItems.find(
                              (it) => it.n.toLowerCase() === String(c.material || '').toLowerCase()
                            );
                            const stock = match ? match.stock : 0;
                            const wt = match?.unitWeightGrams || 0;
                            return (
                              <div
                                key={idx}
                                className={`flex items-center justify-between gap-2 text-[11px] px-2.5 py-1 rounded border ${
                                  c.type === 'SHRINK_SLEEVE'
                                    ? 'bg-purple-50/70 border-purple-200'
                                    : c.type === 'CLOSURE_CAP' || c.type === 'CLOSURE_INNER_CAP'
                                      ? c.material === '28 MM Pull Push Cap Yellow'
                                        ? 'bg-amber-50/60 border-amber-200'
                                        : 'bg-teal-50/60 border-teal-200'
                                      : 'bg-slate-50 border-slate-200/70'
                                }`}
                              >
                                <div className="truncate">
                                  <span className="font-bold text-slate-600">{c.role}: </span>
                                  <span className="font-extrabold text-slate-900">{c.material}</span>
                                </div>
                                <div className="shrink-0 flex items-center gap-2 font-mono text-[10px]">
                                  {wt > 0 && (
                                    <span className="px-1.5 py-0.2 rounded bg-[#EFF6FF] text-[#1D4ED8] font-bold">
                                      {wt}g
                                    </span>
                                  )}
                                  <span className={stock <= 0 ? 'text-rose-600 font-bold' : 'text-emerald-700 font-bold'}>
                                    {fmtNum(stock)} {c.uom}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                          {masterBoxes.map((mb, mIdx) => {
                            const mbMatch = outerBoxItems.find(
                              (ob) => ob.n.toLowerCase() === String(mb.material || '').toLowerCase()
                            );
                            return (
                              <div
                                key={`mb-${mIdx}`}
                                className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1 rounded border bg-amber-50/50 border-amber-200"
                              >
                                <div className="truncate">
                                  <span className="font-bold text-amber-800">Master Carton ({mb.unitsPerCarton || kit.unitsPerCarton}/Box): </span>
                                  <span className="font-extrabold text-slate-900">{mb.material}</span>
                                </div>
                                <span
                                  className={`shrink-0 font-mono text-[10px] font-bold ${
                                    (mbMatch?.stock || 0) <= 0 ? 'text-rose-600' : 'text-emerald-700'
                                  }`}
                                >
                                  {fmtNum(mbMatch?.stock || 0)} NOS
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex flex-col items-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenKitEditor(kit)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs transition"
                            title="Open Unified Packaging Journal Studio (Components + BOM Ratios + Live Simulation)"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit in Studio</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewBatchVol(1000);
                              setPreviewKitId(kit.id);
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition"
                            title="Inspect read-only batch packaging requirements for this saved kit"
                          >
                            <Eye className="w-3.5 h-3.5 text-slate-600" />
                            <span>Preview</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ===================================================================
            READ-ONLY BATCH REQUIREMENT PREVIEW MODAL (SAVED KIT INSPECTION)
           =================================================================== */}
        {previewKit && previewCalc && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setPreviewKitId(null)}
          >
            <div
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Dark/Slate ERP Preview Header */}
              <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-[#0F3460] to-slate-900 text-white flex flex-wrap items-start justify-between gap-3 shrink-0">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-white/15 border border-white/20 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 text-blue-100">
                      <Lock className="w-3 h-3" />
                      <span>Read-Only Batch Preview</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-300 font-bold">{previewKit.id}</span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-500/25 border border-blue-400/40 text-[10px] font-black text-blue-100">
                      {previewKit.brand}
                    </span>
                    {previewKit.isComboSKU && (
                      <span className="px-2 py-0.5 rounded-full bg-purple-500/25 border border-purple-400/40 text-[10px] font-black text-purple-100">
                        COMBO {previewKit.comboBundleSize || 2}×
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-black tracking-tight text-white truncate">
                    {previewKit.product}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Category: <strong className="text-white">{previewKit.productFamily || 'General Care'}</strong> • Pack:{' '}
                    <strong className="text-white">{previewKit.packSize} {previewKit.packUnit || 'L'}</strong> ({previewKit.density || 1} kg/L) • Carton Ratio:{' '}
                    <strong className="text-white">{previewCalc.unitsPerCarton} Units / Box</strong> • Closure Policy:{' '}
                    <strong className="text-emerald-300">
                      {CLOSURE_SYSTEM_META[previewCalc.closureSystem]?.shortPill || previewCalc.closureSystem}
                    </strong>{' '}
                    • Saved Buffer: <strong className="text-amber-200">+{previewCalc.dmgPct}% Dmg / +{previewCalc.smpPct}% QC</strong>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const kitToEdit = previewKit;
                      setPreviewKitId(null);
                      onOpenKitEditor(kitToEdit);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit in Studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewKitId(null)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer transition"
                    title="Close Preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Saved Packaging Layer Configuration Status Strip (Strictly Read-Only) */}
              <div className="px-5 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black border inline-flex items-center gap-1 ${
                      previewCalc.allLayersConfigured
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-300'
                    }`}
                  >
                    {previewCalc.allLayersConfigured ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        <span>All Required Layers Saved</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3 h-3" />
                        <span>Incomplete Layer Setup</span>
                      </>
                    )}
                  </span>
                  {(previewCalc.layerStatuses || []).map((ls) => (
                    <span
                      key={ls.id}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                        ls.configured
                          ? 'bg-slate-50 text-slate-700 border-slate-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {ls.configured ? '✓' : '⚠'} {ls.label}: <strong className="font-extrabold">{ls.detail}</strong>
                    </span>
                  ))}
                </div>
              </div>

              {/* Strictly Read-Only Batch Scale Inspection Strip (Zero Editable Inputs) */}
              <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                    Base Batch Reference:
                  </span>
                  <input
                    type="text"
                    readOnly
                    disabled
                    value={`${fmtNum(previewCalc.vol)} ${previewKit.packUnit || 'L'}`}
                    className="w-28 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-mono font-black text-slate-800 cursor-not-allowed text-center"
                  />
                  <div className="flex flex-wrap items-center gap-1">
                    {[200, 500, 1000, 2000, 5000].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setPreviewBatchVol(v)}
                        className={`px-2 py-1 rounded-md text-[10px] font-black border cursor-pointer transition ${
                          Number(previewBatchVol) === v
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {v >= 1000 ? `${v / 1000}K` : v} {previewKit.packUnit || 'L'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-mono font-black text-slate-900">
                    {fmtNum(previewCalc.baseUnits)} Retail Units
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 font-mono font-black text-amber-900">
                    {fmtNum(previewCalc.totalBoxes)} Boxes
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-black ${
                      previewCalc.shortageCount === 0
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-rose-50 text-rose-800 border-rose-200'
                    }`}
                  >
                    {previewCalc.shortageCount === 0
                      ? '✓ All Components In Stock'
                      : `⚠ ${previewCalc.shortageCount} Stock Shortage(s)`}
                  </span>
                </div>
              </div>

              {/* Structured Read-Only Material Breakdown Table */}
              <div className="flex-1 overflow-y-auto p-5">
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-600">
                        <th className="py-2.5 px-3.5">Component Name &amp; SKU</th>
                        <th className="py-2.5 px-3">Packaging Layer / Category</th>
                        <th className="py-2.5 px-3">BOM Ratio &amp; Buffer</th>
                        <th className="py-2.5 px-3 text-right">Batch Req. (NOS)</th>
                        <th className="py-2.5 px-3 text-right">Weight (KG)</th>
                        <th className="py-2.5 px-3.5 text-right">Est. Cost &amp; Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewCalc.rows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                            No packaging components mapped in this saved kit yet. Click <strong>Edit in Studio</strong> below to configure components.
                          </td>
                        </tr>
                      ) : (
                        previewCalc.rows.map((row, idx) => (
                          <tr key={`${row.category}-${row.skuName}-${idx}`} className="hover:bg-slate-50/80">
                            <td className="py-2.5 px-3.5">
                              <div className="font-extrabold text-slate-900">{row.skuName}</div>
                              <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                                Unit Weight Master: {row.unitWtGrams} g/pc • Unit Rate: {fmtCurrency(row.unitCost, 2)}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-bold whitespace-nowrap">
                                {row.layer}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-mono font-bold text-slate-800">{row.ratioText}</div>
                              <div className="text-[10px] text-rose-700 font-semibold">{row.bufferLabel}</div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                              <div className="font-black text-slate-900 text-xs">
                                {fmtNum(row.totalNos)} <span className="text-[10px] text-slate-500 font-bold">NOS</span>
                              </div>
                              <div className="text-[10px] text-slate-500">
                                Base {fmtNum(row.baseQty)} + {fmtNum(row.bufferQty)} buf
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                              <div className="font-black text-indigo-900 text-xs">
                                {row.weightKg.toFixed(3)} <span className="text-[10px] text-indigo-600 font-bold">KG</span>
                              </div>
                              <div className="text-[10px] text-slate-400">
                                ({row.unitWtGrams}g × {fmtNum(row.totalNos)})
                              </div>
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-mono whitespace-nowrap">
                              <div className="font-black text-emerald-800">{fmtCurrency(row.lineCost, 2)}</div>
                              <div className="mt-0.5">
                                {row.short > 0 ? (
                                  <span className="px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black">
                                    Short -{fmtNum(row.short)} NOS
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                    Avail {fmtNum(row.avail)}
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Preview Footer: Total Cost & Tare Weight Summary + Edit in Studio Shortcut */}
              <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div>
                    <div className="text-[9px] uppercase tracking-wider text-slate-400 font-bold">
                      Total Est. Packaging Cost
                    </div>
                    <div className="font-mono font-black text-emerald-300 text-sm">
                      {fmtCurrency(previewCalc.totalCost, 2)}{' '}
                      <span className="text-[11px] text-slate-300 font-semibold">
                        ({fmtCurrency(previewCalc.costPerUnit, 2)} / unit)
                      </span>
                    </div>
                  </div>
                  <div className="h-7 w-px bg-slate-700 hidden sm:block" />
                  <div>
                    <div className="text-[9px] uppercase tracking-wider text-slate-400 font-bold">
                      Total Batch Tare Weight
                    </div>
                    <div className="font-mono font-black text-blue-300 text-sm">
                      {previewCalc.totalTareKg.toFixed(3)} KG{' '}
                      <span className="text-[11px] text-slate-300 font-semibold">
                        ({previewCalc.unitTareGrams} g / unit)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const kitToEdit = previewKit;
                      setPreviewKitId(null);
                      onOpenKitEditor(kitToEdit);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition shadow-sm"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit in Studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewKitId(null)}
                    className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold cursor-pointer transition"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW B: UNIFIED SINGLE-SCREEN SMART PACKAGING JOURNAL STUDIO
  // =========================================================================
  const modalBrandKey = (() => {
    const b = String(kitEditorModal.brand || 'NYGRA').toUpperCase();
    if (b.includes('PERINNA')) return 'PERINNA';
    if (b.includes('OMOS')) return 'OMOS';
    if (b.includes('SPOTEX')) return 'SPOTEX';
    if (b.includes('RUBIZ')) return 'RUBIZ';
    return 'NYGRA';
  })();

  const modalPhenyleVariants = getPhenyleVariantsByBrand(modalBrandKey);
  const modalPhenyleComboSticker = getPhenyleComboStickerByBrand(modalBrandKey);
  const selectedStickerMaterials = new Set(
    (kitEditorModal.labelEntries || []).map((l) => String(l.material || '').toLowerCase())
  );

  // Brand-prioritized bottles (reusing Brand Batch Component Selector sorting intelligence)
  const brandPrioritizedBottles = (() => {
    const brandToken = String(kitEditorModal.brand || '').toLowerCase().split(' ')[0];
    return [...bottleItems].sort((a, b) => {
      if (a.n === kitEditorModal.bottleSku) return -1;
      if (b.n === kitEditorModal.bottleSku) return 1;
      const aMatch = brandToken && a.n.toLowerCase().includes(brandToken) ? 1 : 0;
      const bMatch = brandToken && b.n.toLowerCase().includes(brandToken) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return a.n.localeCompare(b.n);
    });
  })();

  const rebalanceFlavourShares = (entries) => {
    const flavourRows = entries.filter((e) => e.variantType === 'FLAVOUR_VARIANT');
    if (flavourRows.length === 0) return entries;
    const equalShare = +(100 / flavourRows.length).toFixed(1);
    return entries.map((e) =>
      e.variantType === 'FLAVOUR_VARIANT' ? { ...e, sharePct: equalShare } : e
    );
  };

  const toggleQuickStickerVariant = (skuName, variantType = 'FLAVOUR_VARIANT', roleLabel = '') => {
    const lower = String(skuName || '').toLowerCase();
    const current = kitEditorModal.labelEntries || [];
    const exists = current.some((l) => String(l.material || '').toLowerCase() === lower);
    let next;
    if (exists) {
      next = current.filter((l) => String(l.material || '').toLowerCase() !== lower);
    } else {
      next = [
        ...current,
        {
          id: `LBL-${Date.now()}-${Math.floor(Math.random() * 999)}`,
          material: skuName,
          variantType,
          role:
            roleLabel ||
            (variantType === 'COMBO_STICKER'
              ? `Combo Offer Sticker (1 per ${kitEditorModal.comboBundleSize || 2} Bottles)`
              : `Variant Sticker — ${skuName}`),
          perUnit: variantType === 'COMBO_STICKER' ? 0.5 : Number(kitEditorModal.labelRatio || 1),
          sharePct: 100,
          bundleSize: Number(kitEditorModal.comboBundleSize || 2),
          applyBuffer: true
        }
      ];
    }
    setKitEditorModal((p) => ({
      ...p,
      labelEntries: rebalanceFlavourShares(next)
    }));
  };

  // =========================================================================
  // LIVE RATIO, TARE WEIGHT, COST & BATCH MRP INTELLIGENCE ENGINE
  // =========================================================================
  const simVol = Math.max(1, Number(kitEditorModal.simBatchVolume || 1000));
  const pSize = Math.max(0.05, Number(kitEditorModal.packSize || 1));
  const baseUnits = Math.ceil(simVol / pSize);
  const dmgPct = Math.max(0, Number(kitEditorModal.damageBufferPct ?? 2));
  const smpPct = Math.max(0, Number(kitEditorModal.sampleDiffPct ?? 1));
  const smpFixed = Math.max(0, Math.round(Number(kitEditorModal.sampleFixedQty ?? 0)));

  const calcBomSimRow = (category, skuName, sharePct, baseQty, applyBuf = true, ratioText = '1:1') => {
    const dmgQty = applyBuf ? Math.ceil(baseQty * (dmgPct / 100)) : 0;
    const smpQty = applyBuf ? Math.ceil(baseQty * (smpPct / 100)) + smpFixed : 0;
    const totalQty = baseQty + dmgQty + smpQty;
    const liveItem =
      category === 'Bottle'
        ? bottleItems.find((x) => x.n === skuName)
        : category === 'Outer Box'
          ? outerBoxItems.find((x) => x.n === skuName)
          : packItems.find((x) => x.n.toLowerCase() === String(skuName || '').toLowerCase());
    const avail = Number(liveItem?.stock || 0);
    const unitWtGrams = estimateItemUnitWeightGrams(category, skuName, liveItem, unitWeightMasterMap);
    const dispensedKg = unitWtGrams > 0 ? +((totalQty * unitWtGrams) / 1000).toFixed(3) : 0;
    const unitCost = estimateItemUnitCost(category, skuName, liveItem);
    const lineCost = +(totalQty * unitCost).toFixed(2);
    const maxBatchVol = totalQty > 0 ? Math.floor((avail / totalQty) * simVol) : Infinity;
    return {
      category,
      skuName,
      sharePct,
      ratioText,
      baseQty,
      dmgQty,
      smpQty,
      totalQty,
      avail,
      unitWtGrams,
      dispensedKg,
      unitCost,
      lineCost,
      maxBatchVol,
      short: Math.max(0, totalQty - avail)
    };
  };

  const simRows = [];
  if (kitEditorModal.includeBottle !== false && kitEditorModal.bottleSku) {
    simRows.push(calcBomSimRow('Bottle', kitEditorModal.bottleSku, 100, baseUnits, true, '1 : 1'));
  } else if (
    kitEditorModal.primarySku &&
    kitEditorModal.primarySku !== 'NONE' &&
    !isBottleOrOuterBoxSku?.(kitEditorModal.primarySku)
  ) {
    simRows.push(calcBomSimRow('Pouch', kitEditorModal.primarySku, 100, baseUnits, true, '1 : 1'));
  }

  if (kitEditorModal.includeOuterCap && kitEditorModal.outerCapSku) {
    const ocRatio = Number(kitEditorModal.outerCapPerUnit || 1);
    simRows.push(
      calcBomSimRow(
        'Outer Cap',
        kitEditorModal.outerCapSku,
        100,
        Math.ceil(baseUnits * ocRatio),
        kitEditorModal.outerCapApplyBuffer !== false,
        `${ocRatio} : 1`
      )
    );
  }
  if (kitEditorModal.includeInnerCap && kitEditorModal.innerCapSku) {
    const icRatio = Number(kitEditorModal.innerCapPerUnit || 1);
    simRows.push(
      calcBomSimRow(
        'Inner Cap',
        kitEditorModal.innerCapSku,
        100,
        Math.ceil(baseUnits * icRatio),
        kitEditorModal.innerCapApplyBuffer !== false,
        `${icRatio} : 1`
      )
    );
  }
  (kitEditorModal.labelEntries || []).forEach((lbl) => {
    if (!lbl?.material || lbl.material === 'NONE') return;
    const isComboStk = lbl.variantType === 'COMBO_STICKER';
    const sh = isComboStk ? 100 : Math.max(1, Number(lbl.sharePct ?? 100));
    const bundle = Math.max(1, Number(lbl.bundleSize || kitEditorModal.comboBundleSize || 2));
    const perU = Number(lbl.perUnit || 1);
    const bQty = isComboStk
      ? Math.ceil(baseUnits / bundle)
      : Math.ceil(baseUnits * (sh / 100) * perU);
    const rText = isComboStk ? `1 : ${bundle}` : `${perU} : 1`;
    simRows.push(
      calcBomSimRow(isComboStk ? 'Combo Sticker' : 'Sticker', lbl.material, sh, bQty, lbl.applyBuffer !== false, rText)
    );
  });
  if (kitEditorModal.isComboSKU) {
    (kitEditorModal.sleeveEntries || []).forEach((slv) => {
      if (!slv?.material || slv.material === 'NONE') return;
      const sh = Math.max(1, Number(slv.allocationPct ?? 100));
      const bSize = Math.max(1, Number(slv.bundleSize || 2));
      const qPerB = Math.max(1, Number(slv.qtyPerBundle || 1));
      const bQty = Math.ceil((baseUnits * (sh / 100)) / bSize) * qPerB;
      simRows.push(
        calcBomSimRow('Shrink Sleeve', slv.material, sh, bQty, slv.applyBuffer !== false, `${qPerB} / ${bSize} Btl`)
      );
    });
  }
  if (kitEditorModal.includeOuterBoxes !== false) {
    (kitEditorModal.cartonEntries || []).forEach((box) => {
      if (!box?.material || box.material === 'NONE') return;
      const sh = Math.max(1, Number(box.allocationPct ?? 100));
      const upc = Math.max(1, Number(box.unitsPerCarton || kitEditorModal.unitsPerCarton || 12));
      const bQty = Math.ceil((baseUnits * (sh / 100)) / upc);
      simRows.push(
        calcBomSimRow('Outer Box', box.material, sh, bQty, box.applyBuffer !== false, `1 / ${upc} Units`)
      );
    });
  }

  const shortageRows = simRows.filter((r) => r.short > 0);
  const totalBatchTareKg = +simRows.reduce((acc, r) => acc + (r.dispensedKg || 0), 0).toFixed(2);
  const totalUnitTareGrams = baseUnits > 0 ? +((totalBatchTareKg * 1000) / baseUnits).toFixed(1) : 0;
  const totalEstimatedBatchCost = +simRows.reduce((acc, r) => acc + (r.lineCost || 0), 0).toFixed(2);
  const estimatedCostPerUnit = baseUnits > 0 ? +(totalEstimatedBatchCost / baseUnits).toFixed(2) : 0;

  const bottleneckRow = simRows.reduce(
    (minRow, r) => (!minRow || r.maxBatchVol < minRow.maxBatchVol ? r : minRow),
    null
  );
  const maxBuildableBatch =
    bottleneckRow && Number.isFinite(bottleneckRow.maxBatchVol) ? bottleneckRow.maxBatchVol : 0;

  const flavourStickerRows = (kitEditorModal.labelEntries || []).filter(
    (l) => l.variantType === 'FLAVOUR_VARIANT'
  );
  const flavourShareSum = +flavourStickerRows
    .reduce((acc, l) => acc + Number(l.sharePct || 0), 0)
    .toFixed(1);
  const boxShareSum = +(kitEditorModal.cartonEntries || [])
    .reduce((acc, b) => acc + Number(b.allocationPct || 0), 0)
    .toFixed(1);

  // =========================================================================
  // REAL-TIME SMART DIAGNOSTICS & BRAND COMPATIBILITY GUARD
  // =========================================================================
  const famLower = `${kitEditorModal.productFamily || ''} ${kitEditorModal.product || ''}`.toLowerCase();
  const isPhenyle = kitEditorModal.closureSystem === 'PHENYL_DUAL_CAP' || famLower.includes('phenyl');
  const isDishwash = kitEditorModal.closureSystem === 'DISHWASH_PULL_PUSH' || famLower.includes('dishwash');
  const isPouchMode = kitEditorModal.includeBottle === false;

  const diagnostics = [];
  if (!String(kitEditorModal.product || '').trim()) {
    diagnostics.push({
      id: 'missing-product',
      level: 'error',
      msg: 'Finished Product Variant Name is required before saving.'
    });
  }
  if (!isPouchMode && !kitEditorModal.bottleSku) {
    diagnostics.push({
      id: 'missing-bottle',
      level: 'error',
      msg: 'Primary Bottle SKU is missing. Select a bottle or switch to Pouch / No Bottle mode.'
    });
  }
  if (isPhenyle && kitEditorModal.includeOuterCap && kitEditorModal.outerCapSku === '28 MM Pull Push Cap Yellow') {
    diagnostics.push({
      id: 'cap-mismatch-phenyl',
      level: 'error',
      msg: 'Closure Mismatch: 28 MM Pull Push Cap Yellow is for 500mL Dishwash — Phenyle requires 28 MM PCO Long Neck Cap.'
    });
  }
  if (isPhenyle && kitEditorModal.includeOuterCap && !kitEditorModal.includeInnerCap) {
    diagnostics.push({
      id: 'phenyl-inner-plug',
      level: 'warn',
      msg: 'Phenyle Leak-Proof Alert: 1L Phenyle PET requires 28 MM Inner Cap (Plug) paired 1:1 with PCO Outer Cap.'
    });
  }
  if (isDishwash && kitEditorModal.includeOuterCap && kitEditorModal.outerCapSku === '28 MM PCO Long Neck Cap') {
    diagnostics.push({
      id: 'cap-mismatch-dishwash',
      level: 'error',
      msg: 'Closure Mismatch: 500mL Dishwash uses 28 MM Pull Push Cap Yellow, not PCO Long Neck Cap.'
    });
  }
  if (!isPouchMode && (kitEditorModal.labelEntries || []).length === 0) {
    diagnostics.push({
      id: 'missing-stickers',
      level: 'warn',
      msg: 'No brand sticker / label configured for this bottled SKU.'
    });
  }
  if (flavourStickerRows.length > 0 && Math.abs(flavourShareSum - 100) > 0.5) {
    diagnostics.push({
      id: 'flavour-share',
      level: 'warn',
      msg: `Flavour sticker shares total ${flavourShareSum}% (expected 100%).`
    });
  }
  if (
    kitEditorModal.includeOuterBoxes !== false &&
    (kitEditorModal.cartonEntries || []).length > 0 &&
    Math.abs(boxShareSum - 100) > 0.5
  ) {
    diagnostics.push({
      id: 'box-share',
      level: 'warn',
      msg: `Master Carton box shares total ${boxShareSum}% (expected 100%).`
    });
  }
  if (shortageRows.length > 0) {
    diagnostics.push({
      id: 'stock-short',
      level: 'warn',
      msg: `${shortageRows.length} component SKU(s) have a Godown stock shortage for a ${fmtNum(simVol)} ${kitEditorModal.packUnit || 'L'} batch (${shortageRows.map((s) => s.category).join(', ')}).`
    });
  }

  const errorCount = diagnostics.filter((d) => d.level === 'error').length;

  const normalizeAllShares = () => {
    setKitEditorModal((p) => {
      const labels = p.labelEntries || [];
      const flvIdx = labels
        .map((l, idx) => (l.variantType === 'FLAVOUR_VARIANT' ? idx : -1))
        .filter((idx) => idx >= 0);
      let nextLabels = labels;
      if (flvIdx.length > 0) {
        const base = Math.floor(1000 / flvIdx.length) / 10;
        const rem = +(100 - base * flvIdx.length).toFixed(1);
        nextLabels = labels.map((l, idx) => {
          if (l.variantType !== 'FLAVOUR_VARIANT') return l;
          return { ...l, sharePct: idx === flvIdx[0] ? +(base + rem).toFixed(1) : base };
        });
      }
      const boxes = p.cartonEntries || [];
      let nextBoxes = boxes;
      if (boxes.length > 0) {
        const baseB = Math.floor(100 / boxes.length);
        const remB = 100 - baseB * boxes.length;
        nextBoxes = boxes.map((b, idx) => ({
          ...b,
          allocationPct: idx === 0 ? baseB + remB : baseB
        }));
      }
      return { ...p, labelEntries: nextLabels, cartonEntries: nextBoxes };
    });
  };

  const runSmartAutoDetect = () => {
    const prodLower = `${kitEditorModal.product || ''} ${kitEditorModal.productFamily || ''}`.toLowerCase();
    const brandUpper = String(kitEditorModal.brand || '').toUpperCase();
    const sz = Number(kitEditorModal.packSize || 1);

    let matchedBottle = kitEditorModal.bottleSku || '';
    if (sz >= 4.5 && brandUpper.includes('SHILAH')) {
      matchedBottle =
        bottleItems.find((b) => b.n.toLowerCase().includes('iris') && b.n.toLowerCase().includes('5000'))?.n ||
        bottleItems.find((b) => b.n.toLowerCase().includes('5ltr') || b.n.toLowerCase().includes('5000'))?.n ||
        matchedBottle;
    } else if (sz >= 4.5 && brandUpper.includes('NYGRA')) {
      matchedBottle =
        bottleItems.find((b) => b.n.toLowerCase().includes('mario') && b.n.toLowerCase().includes('5ltr'))?.n ||
        bottleItems.find((b) => b.n.toLowerCase().includes('5ltr') || b.n.toLowerCase().includes('5000'))?.n ||
        matchedBottle;
    } else if (sz >= 0.9 && sz <= 1.2) {
      matchedBottle =
        bottleItems.find((b) => b.n.toLowerCase().includes('1 ltr') || b.n.toLowerCase().includes('1000'))?.n ||
        bottleItems[0]?.n ||
        matchedBottle;
    } else if (sz <= 0.6) {
      matchedBottle =
        bottleItems.find((b) => b.n.toLowerCase().includes('500'))?.n ||
        bottleItems[0]?.n ||
        matchedBottle;
    }

    const isDish = prodLower.includes('dishwash') || prodLower.includes('dish wash');
    const isPhen = prodLower.includes('phenyl');
    const isLargeCan = sz >= 4.5;

    const matchedBox =
      outerBoxItems.find((ob) => {
        const l = ob.n.toLowerCase();
        if (isPhen && l.includes('phenyl')) return true;
        if (isDish && l.includes('dish')) return true;
        if (brandUpper && l.includes(brandUpper.toLowerCase().split(' ')[0])) return true;
        return false;
      })?.n ||
      outerBoxItems[0]?.n ||
      'Outer Box - Phenyl Plain';

    setKitEditorModal((p) => ({
      ...p,
      includeBottle: true,
      bottleSku: matchedBottle || p.bottleSku,
      closureSystem: isLargeCan ? 'INTEGRATED_LID' : isDish ? 'DISHWASH_PULL_PUSH' : 'PHENYL_DUAL_CAP',
      includeOuterCap: !isLargeCan,
      outerCapSku: isDish ? '28 MM Pull Push Cap Yellow' : '28 MM PCO Long Neck Cap',
      includeInnerCap: !isLargeCan && !isDish,
      innerCapSku: '28 MM Inner Cap',
      includeOuterBoxes: true,
      cartonEntries:
        (p.cartonEntries || []).length > 0
          ? p.cartonEntries
          : [
              {
                id: `BOX-AUTO-${Date.now()}`,
                material: matchedBox,
                boxStyle: matchedBox.toLowerCase().includes('plain') ? 'PLAIN_BOX' : 'PRINTED_BOX',
                role: `Outer Master Carton (${p.unitsPerCarton || 12} Units/Box)`,
                unitsPerCarton: Number(p.unitsPerCarton || 12),
                allocationPct: 100,
                applyBuffer: true
              }
            ],
      damageBufferPct: p.damageBufferPct ?? 2,
      sampleDiffPct: p.sampleDiffPct ?? 1
    }));
    if (notify) notify(`⚡ Auto-detected matching Bottle, Closure System & Master Carton for ${kitEditorModal.brand}.`);
  };

  const copyBomSpecToClipboard = () => {
    const lines = [
      `NYGRA ERP — PACKAGING JOURNAL STUDIO SPECIFICATION`,
      `Product: ${kitEditorModal.product || 'Untitled Variant'} (${kitEditorModal.brand || 'NYGRA'})`,
      `Simulated Batch: ${fmtNum(simVol)} ${kitEditorModal.packUnit || 'L'} ÷ ${pSize} ${kitEditorModal.packUnit || 'L'} = ${fmtNum(baseUnits)} Base Units`,
      `Est. Packaging Cost: ${fmtCurrency(totalEstimatedBatchCost)} (${fmtCurrency(estimatedCostPerUnit)} / unit) | Unit Tare: ${totalUnitTareGrams}g (${totalBatchTareKg} KG/batch)`,
      `Buffers: +${dmgPct}% Damage | +${smpPct}% Sample${smpFixed > 0 ? ` + ${smpFixed} Fixed QC` : ''}`,
      `Max Buildable Batch (Live Stock): ${fmtNum(maxBuildableBatch)} ${kitEditorModal.packUnit || 'L'}`,
      `------------------------------------------------------------`,
      ...simRows.map(
        (r) =>
          `[${r.category}] ${r.skuName} (${r.ratioText}): Base ${fmtNum(r.baseQty)} + Dmg ${fmtNum(r.dmgQty)} + Smp ${fmtNum(r.smpQty)} = ${fmtNum(r.totalQty)} NOS (${r.dispensedKg} KG | ${fmtCurrency(r.lineCost)}) | ${r.short > 0 ? `SHORT ${fmtNum(r.short)}` : `OK (${fmtNum(r.avail)} avail)`}`
      )
    ];
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(lines.join('\n')).catch(() => {});
    }
    setKitEditorModal((p) => ({ ...p, copiedAt: Date.now() }));
  };

  const isRecentlyCopied = Boolean(kitEditorModal.copiedAt && Date.now() - kitEditorModal.copiedAt < 3000);

  // Bidirectional Carton Ratio Sync Handler
  const handleHeaderUnitsPerCartonChange = (rawVal) => {
    const nextUpc = Math.max(1, Number(rawVal || 1));
    setKitEditorModal((p) => ({
      ...p,
      unitsPerCarton: nextUpc,
      cartonEntries: (p.cartonEntries || []).map((row, idx) =>
        idx === 0
          ? {
              ...row,
              unitsPerCarton: nextUpc,
              role: `Outer Master Carton (${nextUpc} Units/Box)`
            }
          : row
      )
    }));
  };

  // Bidirectional Label Ratio Sync Handler
  const handleHeaderLabelRatioChange = (nextRatio) => {
    const r = Math.max(1, Number(nextRatio || 1));
    setKitEditorModal((p) => ({
      ...p,
      labelRatio: r,
      labelEntries: (p.labelEntries || []).map((row) =>
        row.variantType === 'PRIMARY_LABEL' ? { ...row, perUnit: r } : row
      )
    }));
  };

  const outerCapState = kitEditorModal.includeOuterCap
    ? 'INCLUDED'
    : kitEditorModal.closureSystem === 'INTEGRATED_LID'
      ? 'INTEGRATED'
      : 'EXCLUDED';

  const innerCapState = kitEditorModal.includeInnerCap ? 'INCLUDED' : 'EXCLUDED';

  const closurePolicySummary =
    kitEditorModal.includeOuterCap && kitEditorModal.includeInnerCap
      ? 'Dual-Cap (Outer + Inner Plug)'
      : kitEditorModal.includeOuterCap
        ? 'Single Outer Cap'
        : kitEditorModal.closureSystem === 'POUCH_HEAT_SEAL' || isPouchMode
          ? 'Heat-Sealed Pouch'
          : 'Integrated Factory Lid';

  return (
    <form
      onSubmit={(e) =>
        onSaveKit(e, {
          estimatedUnitCost: estimatedCostPerUnit,
          totalUnitTareGrams
        })
      }
      className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col"
    >
      {/* =====================================================================
          TOP STUDIO HEADER & EDITABLE AUTO-SYNCING CONTEXT SUMMARY BAR
         ===================================================================== */}
      <div className="px-5 py-3.5 bg-gradient-to-r from-slate-900 via-[#0F3460] to-slate-900 text-white space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setKitEditorModal((p) => ({ ...p, open: false }))}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Kits</span>
            </button>
            <div className="w-8 h-8 rounded-lg bg-blue-500/20 border border-blue-400/40 text-blue-100 flex items-center justify-center shrink-0">
              <NygraGeometricLogo className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-black tracking-tight truncate">
                  Packaging Journal Studio — {kitEditorModal.isEdit ? 'Unified BOM & Component Editor' : 'New Packaging Kit'}
                </h3>
                {diagnostics.length === 0 ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 text-[10px] font-black inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Studio Ready</span>
                  </span>
                ) : (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 border ${
                      errorCount > 0
                        ? 'bg-rose-500/25 text-rose-200 border-rose-400/50'
                        : 'bg-amber-500/25 text-amber-200 border-amber-400/50'
                    }`}
                  >
                    <AlertTriangle className="w-3 h-3" />
                    <span>
                      {diagnostics.length} Diagnostic{diagnostics.length > 1 ? 's' : ''}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Quick-Switch Kit Dropdown + Smart Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {bomKits.length > 0 && (
              <select
                value={kitEditorModal.isEdit ? kitEditorModal.id : ''}
                onChange={(e) => {
                  const chosen = bomKits.find((k) => k.id === e.target.value);
                  if (chosen) onOpenKitEditor(chosen);
                }}
                className="max-w-[230px] rounded-lg bg-slate-800 border border-slate-600 text-white px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                title="Quick-switch to another Finished Goods SKU kit"
              >
                <option value="">Switch Kit...</option>
                {bomKits.map((k) => (
                  <option key={k.id} value={k.id}>
                    [{k.brand}] {k.product}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={runSmartAutoDetect}
              className="px-2.5 py-1.5 rounded-lg bg-indigo-500/25 hover:bg-indigo-500/40 text-indigo-100 border border-indigo-400/40 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Auto-Detect</span>
            </button>
            <button
              type="button"
              onClick={normalizeAllShares}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-100 border border-emerald-400/40 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition"
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Balance 100%</span>
            </button>
            <button
              type="button"
              onClick={copyBomSpecToClipboard}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
            >
              {isRecentlyCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Spec</span>
                </>
              )}
            </button>
            <button
              type="submit"
              disabled={errorCount > 0}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-slate-600 disabled:cursor-not-allowed text-white text-[11px] font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save &amp; Sync Kit</span>
            </button>
          </div>
        </div>

        {/* Auto-Syncing Live Context Summary Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-white/10 text-[11px]">
          <div className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/10 min-w-0">
            <div className="text-[9px] uppercase tracking-wider text-blue-200 font-bold">Finished Goods SKU</div>
            <div className="font-extrabold text-white truncate">
              {kitEditorModal.product || 'Untitled Variant'}
            </div>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/10">
            <div className="text-[9px] uppercase tracking-wider text-blue-200 font-bold">Brand &amp; Family</div>
            <div className="font-extrabold text-white truncate">
              {kitEditorModal.brand || 'NYGRA'} • {kitEditorModal.productFamily || 'General'}
            </div>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/10">
            <div className="text-[9px] uppercase tracking-wider text-blue-200 font-bold">Pack Size &amp; Density</div>
            <div className="font-mono font-extrabold text-white">
              {kitEditorModal.packSize || 1} {kitEditorModal.packUnit || 'L'} • {kitEditorModal.density || 1} kg/L
            </div>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/10">
            <div className="text-[9px] uppercase tracking-wider text-blue-200 font-bold">Closure &amp; Pack Policy</div>
            <div className="font-extrabold text-emerald-300 truncate">
              {closurePolicySummary} {kitEditorModal.isComboSKU ? `• COMBO ${kitEditorModal.comboBundleSize || 2}×` : ''}
            </div>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/10">
            <div className="text-[9px] uppercase tracking-wider text-blue-200 font-bold">Carton Ratio &amp; Tare</div>
            <div className="font-mono font-extrabold text-amber-200">
              {kitEditorModal.unitsPerCarton || 12} Units/Box • {totalUnitTareGrams}g/u
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          UNIFIED SPLIT-PANE STUDIO WORKSPACE (LEFT: 4 LAYERS | RIGHT: LIVE ENGINE)
         ===================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12">
        {/* LEFT 7 COLUMNS: Interactive Component Selection & BOM Ratio Binding */}
        <div className="xl:col-span-7 p-5 space-y-4 border-b xl:border-b-0 xl:border-r border-slate-200 bg-white">
          {/* Editable SKU Identity & Master Ratios */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Finished Product SKU / Variant Name *
                </label>
                <input
                  type="text"
                  required
                  value={kitEditorModal.product || ''}
                  onChange={(e) => setKitEditorModal((p) => ({ ...p, product: e.target.value }))}
                  placeholder="e.g. Perinna Disinfectant Phenyle — 1 L (12 Units/Box)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Brand *</label>
                <select
                  value={kitEditorModal.brand || 'NYGRA'}
                  onChange={(e) => setKitEditorModal((p) => ({ ...p, brand: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                >
                  <option value="NYGRA">NYGRA</option>
                  <option value="PERINNA">PERINNA</option>
                  <option value="OMOS">OMOS</option>
                  <option value="RUBIZ / EEZY">RUBIZ / EEZY</option>
                  <option value="SPOTEX">SPOTEX</option>
                  <option value="SHILAH">SHILAH</option>
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Product Family</label>
                <input
                  type="text"
                  value={kitEditorModal.productFamily || ''}
                  onChange={(e) => setKitEditorModal((p) => ({ ...p, productFamily: e.target.value }))}
                  placeholder="e.g. Disinfectant Phenyle"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">Pack Size *</label>
                <input
                  type="number"
                  step="0.05"
                  min="0.05"
                  required
                  value={kitEditorModal.packSize ?? 1}
                  onChange={(e) => setKitEditorModal((p) => ({ ...p, packSize: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">Pack Unit</label>
                <select
                  value={kitEditorModal.packUnit || 'L'}
                  onChange={(e) => setKitEditorModal((p) => ({ ...p, packUnit: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                >
                  <option value="L">Liters (L)</option>
                  <option value="KG">Kilograms (KG)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">Density (kg/L)</label>
                <input
                  type="number"
                  step="0.01"
                  value={kitEditorModal.density ?? 1}
                  onChange={(e) => setKitEditorModal((p) => ({ ...p, density: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-blue-700 mb-1">Carton Ratio (Units/Box)</label>
                <input
                  type="number"
                  min="1"
                  value={kitEditorModal.unitsPerCarton ?? 12}
                  onChange={(e) => handleHeaderUnitsPerCartonChange(e.target.value)}
                  className="w-full rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 text-xs font-mono font-black text-blue-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-emerald-700 mb-1">Labels / Bottle</label>
                <select
                  value={kitEditorModal.labelRatio ?? 1}
                  onChange={(e) => handleHeaderLabelRatioChange(e.target.value)}
                  className="w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-bold text-emerald-900"
                >
                  <option value={1}>1:1 Single Sticker</option>
                  <option value={2}>2:1 Front + Back</option>
                  <option value={3}>3:1 Front + Back + Neck</option>
                </select>
              </div>
            </div>
          </div>

          {/* ===============================================================
              LAYER 1: PRIMARY BOTTLE / CONTAINER
             =============================================================== */}
          <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-700 text-white text-[10px] font-black inline-flex items-center justify-center">
                  1
                </span>
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                  Primary Bottle / Container
                </h4>
              </div>
              <div className="inline-flex rounded-lg border border-blue-200 overflow-hidden text-[10px] font-black bg-white">
                <button
                  type="button"
                  onClick={() =>
                    setKitEditorModal((p) => ({
                      ...p,
                      includeBottle: true,
                      bottleSku: p.bottleSku || brandPrioritizedBottles[0]?.n || ''
                    }))
                  }
                  className={`px-2.5 py-1 cursor-pointer transition ${
                    kitEditorModal.includeBottle !== false
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  INCLUDED (Bottle 1:1)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setKitEditorModal((p) => ({
                      ...p,
                      includeBottle: false,
                      closureSystem: 'POUCH_HEAT_SEAL',
                      includeOuterCap: false,
                      includeInnerCap: false
                    }))
                  }
                  className={`px-2.5 py-1 cursor-pointer transition ${
                    kitEditorModal.includeBottle === false
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  POUCH / NO BOTTLE
                </button>
              </div>
            </div>

            {kitEditorModal.includeBottle !== false ? (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-9">
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">
                    Primary Bottle SKU ({kitEditorModal.brand || 'Brand'} Prioritized) *
                  </label>
                  <select
                    value={kitEditorModal.bottleSku || ''}
                    onChange={(e) => setKitEditorModal((p) => ({ ...p, bottleSku: e.target.value }))}
                    className="w-full rounded-xl border border-blue-300 px-3 py-2 text-xs font-bold text-slate-900 bg-white"
                  >
                    <option value="">— Select Master Bottle SKU —</option>
                    {brandPrioritizedBottles.map((b) => (
                      <option key={b.n} value={b.n}>
                        {b.n} • {parseBottleWeightGrams(b.n)}g Tare • Stock: {fmtNum(b.stock)} NOS
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <div className="p-2 rounded-xl bg-white border border-blue-200 text-center">
                    <div className="text-[9px] font-bold uppercase text-slate-500">Bottle Tare Weight</div>
                    <div className="text-sm font-black font-mono text-blue-900">
                      {kitEditorModal.bottleSku ? `${parseBottleWeightGrams(kitEditorModal.bottleSku)} g` : '—'}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Primary Laminated Pouch / Woven Sack SKU
                </label>
                <select
                  value={isBottleOrOuterBoxSku?.(kitEditorModal.primarySku) ? 'NONE' : kitEditorModal.primarySku || 'NONE'}
                  onChange={(e) => setKitEditorModal((p) => ({ ...p, primarySku: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 bg-white"
                >
                  <option value="NONE">— Select Laminated Pouch / Sack —</option>
                  {packItems
                    .filter((i) => i.c === 'Pouches & Sacks')
                    .map((i) => (
                      <option key={i.n} value={i.n}>
                        [{i.c}] {i.n} (Stock: {fmtNum(i.stock)} {i.u})
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>

          {/* ===============================================================
              LAYER 2: CLOSURE SYSTEM (OUTER CAP & INNER LEAK-PROOF PLUG)
             =============================================================== */}
          <div className="p-4 rounded-xl border border-teal-200 bg-teal-50/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-teal-700 text-white text-[10px] font-black inline-flex items-center justify-center">
                  2
                </span>
                <h4 className="text-xs font-black text-teal-950 uppercase tracking-wide">
                  Closure System — Outer Cap &amp; Inner Leak-Proof Plug
                </h4>
              </div>
              <select
                value={kitEditorModal.closureSystem || 'PHENYL_DUAL_CAP'}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'PHENYL_DUAL_CAP') {
                    setKitEditorModal((p) => ({
                      ...p,
                      closureSystem: val,
                      includeOuterCap: true,
                      outerCapSku: '28 MM PCO Long Neck Cap',
                      outerCapPerUnit: 1,
                      outerCapRole: 'Phenyle Outer Screw Cap (1:1)',
                      includeInnerCap: true,
                      innerCapSku: '28 MM Inner Cap',
                      innerCapPerUnit: 1,
                      innerCapRole: 'Phenyle Inner Leak-Proof Plug (1:1)'
                    }));
                  } else if (val === 'DISHWASH_PULL_PUSH') {
                    setKitEditorModal((p) => ({
                      ...p,
                      closureSystem: val,
                      includeOuterCap: true,
                      outerCapSku: '28 MM Pull Push Cap Yellow',
                      outerCapPerUnit: 1,
                      outerCapRole: 'Dishwash Pull-Push Dispenser Cap Yellow (1:1)',
                      includeInnerCap: false
                    }));
                  } else {
                    setKitEditorModal((p) => ({
                      ...p,
                      closureSystem: val,
                      includeOuterCap: false,
                      includeInnerCap: false
                    }));
                  }
                }}
                className="rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-[11px] font-extrabold text-teal-950"
              >
                <option value="PHENYL_DUAL_CAP">Preset: Phenyle Dual-Cap (Outer PCO + Inner Plug)</option>
                <option value="DISHWASH_PULL_PUSH">Preset: Dishwash Dispenser (Pull-Push Yellow)</option>
                <option value="INTEGRATED_LID">Preset: Integrated Factory Lid (0 Loose Caps)</option>
                <option value="POUCH_HEAT_SEAL">Preset: Heat-Sealed Pouch (Excluded)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Outer Screw / Dispenser Cap */}
              <div
                className={`p-3 rounded-xl border space-y-2.5 transition ${
                  outerCapState === 'INCLUDED'
                    ? 'bg-white border-teal-400 shadow-2xs'
                    : 'bg-slate-50/80 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs font-black text-slate-900">A. Outer Screw / Dispenser Cap</span>
                  <div className="inline-flex rounded-md border border-slate-200 overflow-hidden text-[9px] font-black bg-slate-100">
                    {['INCLUDED', 'INTEGRATED', 'EXCLUDED'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          setKitEditorModal((p) => ({
                            ...p,
                            includeOuterCap: st === 'INCLUDED',
                            closureSystem:
                              st === 'INTEGRATED'
                                ? 'INTEGRATED_LID'
                                : st === 'EXCLUDED' && !p.includeInnerCap
                                  ? 'POUCH_HEAT_SEAL'
                                  : p.closureSystem,
                            outerCapSku:
                              st === 'INCLUDED'
                                ? p.outerCapSku || '28 MM PCO Long Neck Cap'
                                : p.outerCapSku
                          }))
                        }
                        className={`px-1.5 py-0.5 cursor-pointer transition ${
                          outerCapState === st
                            ? st === 'INCLUDED'
                              ? 'bg-teal-700 text-white'
                              : st === 'INTEGRATED'
                                ? 'bg-blue-700 text-white'
                                : 'bg-slate-700 text-white'
                            : 'text-slate-600 hover:bg-white'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {outerCapState === 'INCLUDED' ? (
                  <div className="space-y-2">
                    <select
                      value={kitEditorModal.outerCapSku || '28 MM PCO Long Neck Cap'}
                      onChange={(e) => {
                        const sku = e.target.value;
                        setKitEditorModal((p) => ({
                          ...p,
                          outerCapSku: sku,
                          outerCapRole: CAP_SKU_METADATA[sku]?.roleLabel || 'Outer Screw Cap (1:1)'
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                    >
                      {capSkus.map((c) => (
                        <option key={c.n} value={c.n}>
                          {c.n} (Stock: {fmtNum(c.stock)} • {c.unitWeightGrams || 3.2}g)
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-4">
                        <label className="block text-[9px] font-bold text-slate-500 mb-0.5">Qty / Bottle</label>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={kitEditorModal.outerCapPerUnit ?? 1}
                          onChange={(e) =>
                            setKitEditorModal((p) => ({
                              ...p,
                              outerCapPerUnit: Math.max(1, Number(e.target.value || 1))
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-mono font-bold text-center"
                        />
                      </div>
                      <div className="col-span-8 pt-3">
                        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={kitEditorModal.outerCapApplyBuffer !== false}
                            onChange={(e) =>
                              setKitEditorModal((p) => ({ ...p, outerCapApplyBuffer: e.target.checked }))
                            }
                            className="rounded text-teal-600"
                          />
                          <span>Apply Wastage Buffer %</span>
                        </label>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    {outerCapState === 'INTEGRATED'
                      ? 'Bottle/Can includes a factory-matched integrated lid (0 loose caps deducted).'
                      : 'Loose outer cap excluded from BOM.'}
                  </p>
                )}
              </div>

              {/* Inner Leak-Proof Plug */}
              <div
                className={`p-3 rounded-xl border space-y-2.5 transition ${
                  innerCapState === 'INCLUDED'
                    ? 'bg-white border-cyan-400 shadow-2xs'
                    : 'bg-slate-50/80 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs font-black text-slate-900">B. Inner Leak-Proof Plug</span>
                  <div className="inline-flex rounded-md border border-slate-200 overflow-hidden text-[9px] font-black bg-slate-100">
                    {['INCLUDED', 'EXCLUDED'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          setKitEditorModal((p) => ({
                            ...p,
                            includeInnerCap: st === 'INCLUDED',
                            innerCapSku: st === 'INCLUDED' ? p.innerCapSku || '28 MM Inner Cap' : p.innerCapSku
                          }))
                        }
                        className={`px-2 py-0.5 cursor-pointer transition ${
                          innerCapState === st
                            ? st === 'INCLUDED'
                              ? 'bg-cyan-700 text-white'
                              : 'bg-slate-700 text-white'
                            : 'text-slate-600 hover:bg-white'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {innerCapState === 'INCLUDED' ? (
                  <div className="space-y-2">
                    <select
                      value={kitEditorModal.innerCapSku || '28 MM Inner Cap'}
                      onChange={(e) => {
                        const sku = e.target.value;
                        setKitEditorModal((p) => ({
                          ...p,
                          innerCapSku: sku,
                          innerCapRole: CAP_SKU_METADATA[sku]?.roleLabel || 'Inner Leak-Proof Plug (1:1)'
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                    >
                      {capSkus.map((c) => (
                        <option key={c.n} value={c.n}>
                          {c.n} (Stock: {fmtNum(c.stock)} • {c.unitWeightGrams || 2.15}g)
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-4">
                        <label className="block text-[9px] font-bold text-slate-500 mb-0.5">Qty / Bottle</label>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={kitEditorModal.innerCapPerUnit ?? 1}
                          onChange={(e) =>
                            setKitEditorModal((p) => ({
                              ...p,
                              innerCapPerUnit: Math.max(1, Number(e.target.value || 1))
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-mono font-bold text-center"
                        />
                      </div>
                      <div className="col-span-8 pt-3">
                        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={kitEditorModal.innerCapApplyBuffer !== false}
                            onChange={(e) =>
                              setKitEditorModal((p) => ({ ...p, innerCapApplyBuffer: e.target.checked }))
                            }
                            className="rounded text-cyan-600"
                          />
                          <span>Apply Wastage Buffer %</span>
                        </label>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    No inner leak-proof plug deducted for this closure configuration.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* ===============================================================
              LAYER 3: STICKERS & LABELS (MULTI-VARIANT / QUICK PRESETS)
             =============================================================== */}
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-700 text-white text-[10px] font-black inline-flex items-center justify-center">
                  3
                </span>
                <h4 className="text-xs font-black text-emerald-950 uppercase tracking-wide">
                  Stickers &amp; Labels ({(kitEditorModal.labelEntries || []).length} Selected)
                </h4>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const all5 = modalPhenyleVariants.map((v, idx) => ({
                      id: `LBL-5F-${idx}-${Date.now()}`,
                      material: v.skuName,
                      variantType: 'FLAVOUR_VARIANT',
                      role: `${v.brandLabel} Phenyle 1L — ${v.variant} (20% Drum Share)`,
                      perUnit: 1,
                      sharePct: 20,
                      bundleSize: 2,
                      applyBuffer: true
                    }));
                    const existingCombos = (kitEditorModal.labelEntries || []).filter(
                      (l) => l.variantType === 'COMBO_STICKER'
                    );
                    setKitEditorModal((p) => ({ ...p, labelEntries: [...all5, ...existingCombos] }));
                  }}
                  className="px-2 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-black cursor-pointer"
                >
                  + All 5 {modalBrandKey} Flavours
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const core4 = modalPhenyleVariants
                      .filter((v) => v.isCoreFlavour)
                      .map((v, idx) => ({
                        id: `LBL-4F-${idx}-${Date.now()}`,
                        material: v.skuName,
                        variantType: 'FLAVOUR_VARIANT',
                        role: `${v.brandLabel} Phenyle 1L — ${v.variant} (25% Core)`,
                        perUnit: 1,
                        sharePct: 25,
                        bundleSize: 2,
                        applyBuffer: true
                      }));
                    const existingCombos = (kitEditorModal.labelEntries || []).filter(
                      (l) => l.variantType === 'COMBO_STICKER'
                    );
                    setKitEditorModal((p) => ({ ...p, labelEntries: [...core4, ...existingCombos] }));
                  }}
                  className="px-2 py-1 rounded-lg bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-black cursor-pointer"
                >
                  + Core 4 (25%)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setKitEditorModal((p) => ({
                      ...p,
                      labelEntries: [
                        ...(p.labelEntries || []),
                        {
                          id: `LBL-ADD-${Date.now()}`,
                          material: stickerSkus[0]?.n || 'Sticker - Nygra Phenyle Jasmine 1 Ltr',
                          variantType: 'PRIMARY_LABEL',
                          role: 'Primary Brand Sticker',
                          perUnit: Number(p.labelRatio || 1),
                          sharePct: 100,
                          bundleSize: Number(p.comboBundleSize || 2),
                          applyBuffer: true
                        }
                      ]
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Sticker</span>
                </button>
              </div>
            </div>

            {/* Quick Multi-Select Flavour & Combo Chips */}
            <div className="p-2.5 rounded-xl bg-white border border-emerald-200/90 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                  Quick-Toggle {modalBrandKey} Flavour &amp; Combo Offer Stickers:
                </span>
                {(kitEditorModal.labelEntries || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setKitEditorModal((p) => ({ ...p, labelEntries: [] }))}
                    className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {modalPhenyleVariants.map((v) => {
                  const isChecked = selectedStickerMaterials.has(v.skuName.toLowerCase());
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        toggleQuickStickerVariant(v.skuName, 'FLAVOUR_VARIANT', `${v.brandLabel} Phenyle 1L — ${v.variant}`)
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                        isChecked
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-slate-50 hover:bg-emerald-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/60"
                        style={{ backgroundColor: v.colorHex }}
                      />
                      <span>{v.variant}</span>
                      {isChecked && <Check className="w-3 h-3" />}
                    </button>
                  );
                })}
                {modalPhenyleComboSticker && (
                  <button
                    type="button"
                    onClick={() =>
                      toggleQuickStickerVariant(
                        modalPhenyleComboSticker.skuName,
                        'COMBO_STICKER',
                        `${modalPhenyleComboSticker.brandLabel} Combo Offer Sticker (1 per ${kitEditorModal.comboBundleSize || 2} Bottles)`
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                      selectedStickerMaterials.has(modalPhenyleComboSticker.skuName.toLowerCase())
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                    }`}
                  >
                    <Tag className="w-3 h-3" />
                    <span>{modalBrandKey} Combo Sticker (1:2)</span>
                    {selectedStickerMaterials.has(modalPhenyleComboSticker.skuName.toLowerCase()) && (
                      <Check className="w-3 h-3" />
                    )}
                  </button>
                )}
              </div>
            </div>

            {(kitEditorModal.labelEntries || []).length === 0 ? (
              <div className="p-3 rounded-xl bg-white/80 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                No adhesive stickers selected. Click <strong>&ldquo;+ Add Sticker&rdquo;</strong> or toggle flavour chips above.
              </div>
            ) : (
              <div className="space-y-2">
                {(kitEditorModal.labelEntries || []).map((entry, idx) => {
                  const matchedStk = packItems.find(
                    (it) => it.n.toLowerCase() === String(entry.material || '').toLowerCase()
                  );
                  return (
                    <div
                      key={entry.id || idx}
                      className="p-2.5 rounded-xl bg-white border border-emerald-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <div className="sm:col-span-5">
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                          Sticker SKU #{idx + 1} (Stock: {fmtNum(matchedStk?.stock || 0)} NOS)
                        </label>
                        <select
                          value={entry.material}
                          onChange={(e) => {
                            const nextMat = e.target.value;
                            const pMeta = findPhenyleStickerBySku(nextMat);
                            setKitEditorModal((p) => ({
                              ...p,
                              labelEntries: p.labelEntries.map((row, rIdx) =>
                                rIdx === idx
                                  ? {
                                      ...row,
                                      material: nextMat,
                                      role: pMeta ? `${pMeta.brandLabel} Phenyle 1L — ${pMeta.variant}` : row.role
                                    }
                                  : row
                              )
                            }));
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-900"
                        >
                          {stickerSkus.map((s) => (
                            <option key={s.n} value={s.n}>
                              {s.n} (Stock: {fmtNum(s.stock)})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Type</label>
                        <select
                          value={entry.variantType || 'PRIMARY_LABEL'}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            setKitEditorModal((p) => ({
                              ...p,
                              labelEntries: p.labelEntries.map((row, rIdx) =>
                                rIdx === idx
                                  ? {
                                      ...row,
                                      variantType: nextType,
                                      perUnit: nextType === 'COMBO_STICKER' ? 0.5 : Number(p.labelRatio || 1)
                                    }
                                  : row
                              )
                            }));
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold"
                        >
                          <option value="PRIMARY_LABEL">Primary Label</option>
                          <option value="FLAVOUR_VARIANT">Flavour Variant (%)</option>
                          <option value="COMBO_STICKER">Combo Offer (1:N)</option>
                          <option value="SECONDARY_LABEL">Secondary / Neck</option>
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        {entry.variantType === 'COMBO_STICKER' ? (
                          <div>
                            <label className="block text-[10px] font-bold text-amber-800 mb-0.5">1 per N Bottles</label>
                            <input
                              type="number"
                              min="1"
                              max="12"
                              value={entry.bundleSize || kitEditorModal.comboBundleSize || 2}
                              onChange={(e) => {
                                const bVal = Math.max(1, Number(e.target.value || 2));
                                setKitEditorModal((p) => ({
                                  ...p,
                                  labelEntries: p.labelEntries.map((row, rIdx) =>
                                    rIdx === idx ? { ...row, bundleSize: bVal, perUnit: +(1 / bVal).toFixed(4) } : row
                                  )
                                }));
                              }}
                              className="w-full rounded-lg border border-amber-300 px-2 py-1 text-xs font-mono font-black text-center"
                            />
                          </div>
                        ) : entry.variantType === 'FLAVOUR_VARIANT' ? (
                          <div>
                            <label className="block text-[10px] font-bold text-emerald-800 mb-0.5">Batch Share %</label>
                            <input
                              type="number"
                              min="1"
                              max="100"
                              step="0.5"
                              value={entry.sharePct ?? 100}
                              onChange={(e) => {
                                const sh = Math.max(1, Math.min(100, Number(e.target.value || 0)));
                                setKitEditorModal((p) => ({
                                  ...p,
                                  labelEntries: p.labelEntries.map((row, rIdx) =>
                                    rIdx === idx ? { ...row, sharePct: sh } : row
                                  )
                                }));
                              }}
                              className="w-full rounded-lg border border-emerald-300 px-2 py-1 text-xs font-mono font-black text-center"
                            />
                          </div>
                        ) : (
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Ratio / Bottle</label>
                            <select
                              value={entry.perUnit || 1}
                              onChange={(e) => {
                                const rVal = Number(e.target.value || 1);
                                setKitEditorModal((p) => ({
                                  ...p,
                                  labelRatio: entry.variantType === 'PRIMARY_LABEL' ? rVal : p.labelRatio,
                                  labelEntries: p.labelEntries.map((row, rIdx) =>
                                    rIdx === idx ? { ...row, perUnit: rVal } : row
                                  )
                                }));
                              }}
                              className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
                            >
                              <option value={1}>1:1 (Single)</option>
                              <option value={2}>2:1 (Front+Back)</option>
                              <option value={3}>3:1 (Front+Back+Neck)</option>
                            </select>
                          </div>
                        )}
                      </div>
                      <div className="sm:col-span-1 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            setKitEditorModal((p) => ({
                              ...p,
                              labelEntries: rebalanceFlavourShares(p.labelEntries.filter((_, rIdx) => rIdx !== idx))
                            }))
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ===============================================================
              LAYER 4: COMBO SHRINK SLEEVE & MASTER CARTON
             =============================================================== */}
          <div className="grid grid-cols-1 gap-3.5">
            {/* 4A. Combo Shrink Sleeve */}
            <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-black text-purple-950 uppercase tracking-wide cursor-pointer">
                  <span className="w-5 h-5 rounded-full bg-purple-700 text-white text-[10px] font-black inline-flex items-center justify-center">
                    4
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(kitEditorModal.isComboSKU)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setKitEditorModal((p) => ({
                        ...p,
                        isComboSKU: checked,
                        sleeveEntries:
                          checked && (!p.sleeveEntries || p.sleeveEntries.length === 0)
                            ? [
                                {
                                  id: `SLV-1-${Date.now()}`,
                                  material: sleeveSkus[0]?.n || 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
                                  sleeveType: 'TWIN_BIND',
                                  role: `Combo Twin-Pack Binding Shrink Sleeve (1 per ${p.comboBundleSize || 2} Bottles)`,
                                  bundleSize: p.comboBundleSize || 2,
                                  qtyPerBundle: 1,
                                  allocationPct: 100,
                                  applyBuffer: true
                                }
                              ]
                            : p.sleeveEntries
                      }));
                    }}
                    className="w-4 h-4 rounded border-purple-400 text-purple-700 cursor-pointer"
                  />
                  <span>Combo Shrink Sleeve ({kitEditorModal.isComboSKU ? `${kitEditorModal.sleeveEntries?.length || 0} Active` : 'Standard Single-Unit'})</span>
                </label>

                {kitEditorModal.isComboSKU && (
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-purple-200 text-[10px] font-bold">
                      <span>Btl/Combo:</span>
                      <input
                        type="number"
                        min="2"
                        max="12"
                        value={kitEditorModal.comboBundleSize || 2}
                        onChange={(e) =>
                          setKitEditorModal((p) => ({
                            ...p,
                            comboBundleSize: Math.max(2, Number(e.target.value || 2))
                          }))
                        }
                        className="w-10 rounded border border-purple-300 px-1 text-center font-mono font-black"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setKitEditorModal((p) => ({
                          ...p,
                          sleeveEntries: [
                            ...(p.sleeveEntries || []),
                            {
                              id: `SLV-ADD-${Date.now()}`,
                              material: sleeveSkus[1]?.n || sleeveSkus[0]?.n || 'PVC HS FILM ROLLS 160MMX50MIC',
                              sleeveType: 'FULL_BODY_OR_NECK',
                              role: 'Secondary Shrink Sleeve / Neck Band',
                              bundleSize: Number(p.comboBundleSize || 2),
                              qtyPerBundle: 1,
                              allocationPct: 100,
                              applyBuffer: true
                            }
                          ]
                        }))
                      }
                      className="px-2 py-1 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Sleeve</span>
                    </button>
                  </div>
                )}
              </div>

              {kitEditorModal.isComboSKU && (
                <div className="space-y-2">
                  {(kitEditorModal.sleeveEntries || []).map((slv, sIdx) => (
                    <div
                      key={slv.id || sIdx}
                      className="p-2.5 rounded-xl bg-white border border-purple-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <div className="sm:col-span-5">
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Sleeve Roll SKU</label>
                        <select
                          value={slv.material}
                          onChange={(e) =>
                            setKitEditorModal((p) => ({
                              ...p,
                              sleeveEntries: p.sleeveEntries.map((row, rIdx) =>
                                rIdx === sIdx ? { ...row, material: e.target.value } : row
                              )
                            }))
                          }
                          className="w-full rounded-lg border border-purple-300 bg-white px-2 py-1.5 text-xs font-bold"
                        >
                          {sleeveSkus.map((s) => (
                            <option key={s.n} value={s.n}>
                              {s.n} (Stock: {fmtNum(s.stock)} {s.u})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Btl / Bundle</label>
                        <input
                          type="number"
                          min="1"
                          value={slv.bundleSize || 2}
                          onChange={(e) =>
                            setKitEditorModal((p) => ({
                              ...p,
                              sleeveEntries: p.sleeveEntries.map((row, rIdx) =>
                                rIdx === sIdx ? { ...row, bundleSize: Math.max(1, Number(e.target.value || 1)) } : row
                              )
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-mono font-bold text-center"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Slv / Bundle</label>
                        <input
                          type="number"
                          min="1"
                          value={slv.qtyPerBundle || 1}
                          onChange={(e) =>
                            setKitEditorModal((p) => ({
                              ...p,
                              sleeveEntries: p.sleeveEntries.map((row, rIdx) =>
                                rIdx === sIdx ? { ...row, qtyPerBundle: Math.max(1, Number(e.target.value || 1)) } : row
                              )
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-mono font-bold text-center"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold text-purple-800 mb-0.5">Share %</label>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={slv.allocationPct ?? 100}
                          onChange={(e) =>
                            setKitEditorModal((p) => ({
                              ...p,
                              sleeveEntries: p.sleeveEntries.map((row, rIdx) =>
                                rIdx === sIdx
                                  ? { ...row, allocationPct: Math.max(1, Math.min(100, Number(e.target.value || 100))) }
                                  : row
                              )
                            }))
                          }
                          className="w-full rounded-lg border border-purple-300 px-2 py-1 text-xs font-mono font-black text-center"
                        />
                      </div>
                      <div className="sm:col-span-1 flex items-center justify-end">
                        <button
                          type="button"
                          disabled={(kitEditorModal.sleeveEntries || []).length <= 1}
                          onClick={() =>
                            setKitEditorModal((p) => ({
                              ...p,
                              sleeveEntries: p.sleeveEntries.filter((_, rIdx) => rIdx !== sIdx)
                            }))
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 disabled:text-slate-200 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 4B. Master Carton / Outer Box */}
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-black text-amber-950 uppercase tracking-wide cursor-pointer">
                  <input
                    type="checkbox"
                    checked={kitEditorModal.includeOuterBoxes !== false}
                    onChange={(e) =>
                      setKitEditorModal((p) => ({
                        ...p,
                        includeOuterBoxes: e.target.checked,
                        cartonEntries:
                          e.target.checked && (!p.cartonEntries || p.cartonEntries.length === 0)
                            ? [
                                {
                                  id: `BOX-1-${Date.now()}`,
                                  material: outerBoxItems[0]?.n || 'Outer Box - Phenyl Plain',
                                  boxStyle: 'PRINTED_BOX',
                                  role: `Outer Master Carton (${p.unitsPerCarton || 12} Units/Box)`,
                                  unitsPerCarton: Number(p.unitsPerCarton || 12),
                                  allocationPct: 100,
                                  applyBuffer: true
                                }
                              ]
                            : p.cartonEntries
                      }))
                    }
                    className="w-4 h-4 rounded border-amber-400 text-amber-700 cursor-pointer"
                  />
                  <span>
                    Master Carton / Outer Box ({kitEditorModal.includeOuterBoxes !== false ? `${kitEditorModal.cartonEntries?.length || 0} Box Type(s)` : 'Disabled'})
                  </span>
                </label>
                {kitEditorModal.includeOuterBoxes !== false && (
                  <button
                    type="button"
                    onClick={() =>
                      setKitEditorModal((p) => {
                        const curr = p.cartonEntries || [];
                        const eq = +(100 / (curr.length + 1)).toFixed(1);
                        return {
                          ...p,
                          cartonEntries: [
                            ...curr.map((row) => ({ ...row, allocationPct: eq })),
                            {
                              id: `BOX-ADD-${Date.now()}`,
                              material: 'Outer Box - Phenyl Plain',
                              boxStyle: 'PLAIN_BOX',
                              role: `Secondary Plain Outer Box (${p.unitsPerCarton || 12} Units/Box)`,
                              unitsPerCarton: Number(p.unitsPerCarton || 12),
                              allocationPct: eq,
                              applyBuffer: true
                            }
                          ]
                        };
                      })
                    }
                    className="px-2 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Box Type</span>
                  </button>
                )}
              </div>

              {kitEditorModal.includeOuterBoxes !== false && (
                <div className="space-y-2">
                  {(kitEditorModal.cartonEntries || []).map((box, bIdx) => {
                    const matchedBox = outerBoxItems.find((x) => x.n === box.material);
                    return (
                      <div
                        key={box.id || bIdx}
                        className="p-2.5 rounded-xl bg-white border border-amber-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <div className="sm:col-span-5">
                          <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                            Carton SKU #{bIdx + 1} (Stock: {fmtNum(matchedBox?.stock || 0)} NOS)
                          </label>
                          <select
                            value={box.material}
                            onChange={(e) => {
                              const nextMat = e.target.value;
                              setKitEditorModal((p) => ({
                                ...p,
                                cartonEntries: p.cartonEntries.map((row, rIdx) =>
                                  rIdx === bIdx
                                    ? {
                                        ...row,
                                        material: nextMat,
                                        boxStyle: nextMat.toLowerCase().includes('plain') ? 'PLAIN_BOX' : 'PRINTED_BOX'
                                      }
                                    : row
                                )
                              }));
                            }}
                            className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-xs font-bold"
                          >
                            {outerBoxItems.map((ob) => (
                              <option key={ob.n} value={ob.n}>
                                {ob.n} (Stock: {fmtNum(ob.stock)})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Style</label>
                          <select
                            value={box.boxStyle || 'PRINTED_BOX'}
                            onChange={(e) =>
                              setKitEditorModal((p) => ({
                                ...p,
                                cartonEntries: p.cartonEntries.map((row, rIdx) =>
                                  rIdx === bIdx ? { ...row, boxStyle: e.target.value } : row
                                )
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold bg-white"
                          >
                            <option value="PRINTED_BOX">Printed</option>
                            <option value="PLAIN_BOX">Plain</option>
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-amber-800 mb-0.5">Units / Box</label>
                          <input
                            type="number"
                            min="1"
                            value={box.unitsPerCarton || kitEditorModal.unitsPerCarton || 12}
                            onChange={(e) => {
                              const nextUpc = Math.max(1, Number(e.target.value || 1));
                              setKitEditorModal((p) => ({
                                ...p,
                                // Bidirectional sync: Row #1 Carton Ratio updates header unitsPerCarton
                                unitsPerCarton: bIdx === 0 ? nextUpc : p.unitsPerCarton,
                                cartonEntries: p.cartonEntries.map((row, rIdx) =>
                                  rIdx === bIdx
                                    ? {
                                        ...row,
                                        unitsPerCarton: nextUpc,
                                        role: `Outer Master Carton (${nextUpc} Units/Box)`
                                      }
                                    : row
                                )
                              }));
                            }}
                            className="w-full rounded-lg border border-amber-300 px-2 py-1 text-xs font-mono font-black text-center"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Share %</label>
                          <input
                            type="number"
                            min="1"
                            max="100"
                            value={box.allocationPct ?? 100}
                            onChange={(e) =>
                              setKitEditorModal((p) => ({
                                ...p,
                                cartonEntries: p.cartonEntries.map((row, rIdx) =>
                                  rIdx === bIdx
                                    ? { ...row, allocationPct: Math.max(1, Math.min(100, Number(e.target.value || 100))) }
                                    : row
                                )
                              }))
                            }
                            className="w-full rounded-lg border border-amber-300 px-2 py-1 text-xs font-mono font-black text-center"
                          />
                        </div>
                        <div className="sm:col-span-1 flex items-center justify-end">
                          <button
                            type="button"
                            disabled={(kitEditorModal.cartonEntries || []).length <= 1}
                            onClick={() =>
                              setKitEditorModal((p) => ({
                                ...p,
                                cartonEntries: p.cartonEntries.filter((_, rIdx) => rIdx !== bIdx)
                              }))
                            }
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 disabled:text-slate-200 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ===================================================================
            RIGHT 5 COLUMNS: LIVE RATIO, COST, WEIGHT & SMART DIAGNOSTICS ENGINE
           =================================================================== */}
        <div className="xl:col-span-5 p-5 bg-slate-50/90 space-y-4">
          {/* 6-Card Live Intelligence KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Base Batch Units</div>
              <div className="text-lg font-black font-mono text-slate-900 mt-0.5">
                {fmtNum(baseUnits)} <span className="text-[11px] font-bold text-slate-500">NOS</span>
              </div>
              <div className="text-[10px] text-slate-500 font-mono">
                {fmtNum(simVol)} {kitEditorModal.packUnit || 'L'} ÷ {pSize} {kitEditorModal.packUnit || 'L'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white border border-emerald-200 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1">
                <IndianRupee className="w-3 h-3" />
                <span>Est. Packaging Cost</span>
              </div>
              <div className="text-lg font-black font-mono text-emerald-900 mt-0.5">
                {fmtCurrency(totalEstimatedBatchCost, 0)}
              </div>
              <div className="text-[10px] text-emerald-700 font-mono font-bold">
                {fmtCurrency(estimatedCostPerUnit, 2)} / retail unit
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white border border-indigo-200 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-1">
                <Weight className="w-3 h-3" />
                <span>Total Tare / Unit Wt</span>
              </div>
              <div className="text-lg font-black font-mono text-indigo-900 mt-0.5">
                {totalUnitTareGrams} <span className="text-[11px] font-bold">g/unit</span>
              </div>
              <div className="text-[10px] text-indigo-700 font-mono font-semibold">
                {totalBatchTareKg.toFixed(2)} KG / simulated batch
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white border border-blue-200 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">Max Buildable Batch</div>
              <div className="text-lg font-black font-mono text-[#1D4ED8] mt-0.5">
                {fmtNum(maxBuildableBatch)} <span className="text-[11px] font-bold">{kitEditorModal.packUnit || 'L'}</span>
              </div>
              <div className="text-[10px] text-slate-500 truncate" title={bottleneckRow?.skuName || ''}>
                {bottleneckRow ? `Limit: ${bottleneckRow.category}` : 'Add components'}
              </div>
            </div>

            <div
              className={`p-3 rounded-xl border shadow-2xs col-span-2 ${
                shortageRows.length === 0
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-rose-50/70 border-rose-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <div
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      shortageRows.length === 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    Live Godown Stock Readiness
                  </div>
                  <div
                    className={`text-sm font-black mt-0.5 ${
                      shortageRows.length === 0 ? 'text-emerald-800' : 'text-rose-800'
                    }`}
                  >
                    {shortageRows.length === 0
                      ? `100% Ready — All ${simRows.length} Linked Components In Stock`
                      : `${shortageRows.length} Component Shortage(s) Flagged`}
                  </div>
                </div>
                <ShieldCheck
                  className={`w-6 h-6 shrink-0 ${
                    shortageRows.length === 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Real-Time Smart Diagnostics & Validation Panel */}
          {diagnostics.length > 0 && (
            <div
              className={`p-3.5 rounded-xl border space-y-2 ${
                errorCount > 0 ? 'bg-rose-50 border-rose-300' : 'bg-amber-50 border-amber-300'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`text-[11px] font-black uppercase flex items-center gap-1.5 ${
                    errorCount > 0 ? 'text-rose-900' : 'text-amber-950'
                  }`}
                >
                  {errorCount > 0 ? (
                    <AlertCircle className="w-4 h-4 text-rose-600" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                  )}
                  <span>Real-Time Smart Diagnostics ({diagnostics.length})</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={runSmartAutoDetect}
                    className="text-[10px] font-black text-indigo-700 hover:underline cursor-pointer"
                  >
                    Auto-Fix Policy
                  </button>
                  <button
                    type="button"
                    onClick={normalizeAllShares}
                    className="text-[10px] font-black text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    Balance Shares → 100%
                  </button>
                </div>
              </div>
              <ul className="space-y-1 text-[11px] list-disc pl-4">
                {diagnostics.map((d) => (
                  <li
                    key={d.id}
                    className={d.level === 'error' ? 'text-rose-900 font-bold' : 'text-amber-900 font-medium'}
                  >
                    {d.msg}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Live Batch Simulator & Buffer Controls */}
          <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                <Calculator className="w-4 h-4 text-[#1D4ED8]" />
                <span>Batch Simulator &amp; Wastage Buffers</span>
              </h4>
              <div className="flex flex-wrap items-center gap-1">
                {[500, 1000, 2000, 5000, 10000].map((presetVol) => (
                  <button
                    key={presetVol}
                    type="button"
                    onClick={() => setKitEditorModal((p) => ({ ...p, simBatchVolume: presetVol }))}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black border cursor-pointer transition ${
                      Number(kitEditorModal.simBatchVolume) === presetVol
                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {presetVol >= 1000 ? `${presetVol / 1000}K` : presetVol}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                  Batch Size ({kitEditorModal.packUnit || 'L'})
                </label>
                <input
                  type="number"
                  min="1"
                  step="100"
                  value={kitEditorModal.simBatchVolume ?? 1000}
                  onChange={(e) =>
                    setKitEditorModal((p) => ({ ...p, simBatchVolume: Math.max(1, Number(e.target.value || 1)) }))
                  }
                  className="w-full rounded-lg border border-blue-300 px-2.5 py-1.5 text-xs font-mono font-black text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-rose-700 mb-0.5">Damage / Wastage %</label>
                <input
                  type="number"
                  min="0"
                  max="25"
                  step="0.5"
                  value={kitEditorModal.damageBufferPct ?? 2}
                  onChange={(e) =>
                    setKitEditorModal((p) => ({ ...p, damageBufferPct: Math.max(0, Number(e.target.value || 0)) }))
                  }
                  className="w-full rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-mono font-black text-rose-700"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-amber-800 mb-0.5">Sample / QC Buffer %</label>
                <input
                  type="number"
                  min="0"
                  max="15"
                  step="0.5"
                  value={kitEditorModal.sampleDiffPct ?? 1}
                  onChange={(e) =>
                    setKitEditorModal((p) => ({ ...p, sampleDiffPct: Math.max(0, Number(e.target.value || 0)) }))
                  }
                  className="w-full rounded-lg border border-amber-300 px-2.5 py-1.5 text-xs font-mono font-black text-amber-800"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-indigo-800 mb-0.5">Fixed QC Samples</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={kitEditorModal.sampleFixedQty ?? 0}
                  onChange={(e) =>
                    setKitEditorModal((p) => ({ ...p, sampleFixedQty: Math.max(0, Number(e.target.value || 0)) }))
                  }
                  className="w-full rounded-lg border border-indigo-300 px-2.5 py-1.5 text-xs font-mono font-black text-indigo-800"
                />
              </div>
            </div>
          </div>

          {/* Live Linked Packaging BOM Components, Weights & Cost Sheet */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="px-3.5 py-2.5 bg-slate-900 text-white text-[11px] font-bold flex flex-wrap items-center justify-between gap-2">
              <span>Linked Packaging BOM Components &amp; Unit Weights</span>
              <span className="font-mono text-emerald-300">
                {fmtCurrency(totalEstimatedBatchCost, 0)} • {totalBatchTareKg.toFixed(2)} KG
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <th className="py-2 px-2.5">Component &amp; Ratio</th>
                    <th className="py-2 px-2 text-right">Total</th>
                    <th className="py-2 px-2 text-right">Cost</th>
                    <th className="py-2 px-2.5 text-right">Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {simRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-400 text-xs">
                        Configure components on the left to compute live requirements.
                      </td>
                    </tr>
                  ) : (
                    simRows.map((sr, sIdx) => (
                      <tr key={`${sr.category}-${sr.skuName}-${sIdx}`} className="hover:bg-slate-50">
                        <td className="py-2 px-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[9px] font-black uppercase">
                              {sr.category}
                            </span>
                            <span className="text-[10px] font-mono text-blue-700 font-bold">{sr.ratioText}</span>
                            {sr.sharePct < 100 && (
                              <span className="text-[10px] font-mono text-slate-400">({sr.sharePct}%)</span>
                            )}
                          </div>
                          <div className="font-bold text-slate-900 text-[11px] leading-tight mt-0.5">
                            {sr.skuName}
                          </div>
                          <div className="text-[10px] font-mono text-indigo-700">
                            {sr.unitWtGrams}g/pc • {sr.dispensedKg} KG
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono align-top whitespace-nowrap">
                          <div className="font-black text-slate-900">{fmtNum(sr.totalQty)}</div>
                          <div className="text-[9px] text-slate-400">
                            Base {fmtNum(sr.baseQty)} +{fmtNum(sr.dmgQty + sr.smpQty)}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-emerald-800 font-bold align-top whitespace-nowrap">
                          {fmtCurrency(sr.lineCost, 0)}
                        </td>
                        <td className="py-2 px-2.5 text-right align-top whitespace-nowrap">
                          {sr.short > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black">
                              -{fmtNum(sr.short)}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              ✓ {fmtNum(sr.avail)}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          STICKY BOTTOM ACTION BAR (SINGLE-ACTION ATOMIC SAVE & DOWNSTREAM SYNC)
         ===================================================================== */}
      <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-2">
          {kitEditorModal.includeBottle !== false && kitEditorModal.bottleSku && (
            <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-bold">
              Bottle: {kitEditorModal.bottleSku}
            </span>
          )}
          <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-900 font-bold">
            Closure: {closurePolicySummary}
          </span>
          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold">
            {(kitEditorModal.labelEntries || []).length} Sticker(s)
          </span>
          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
            {kitEditorModal.unitsPerCarton || 12} Units/Box
          </span>
          <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-mono font-bold">
            {fmtCurrency(estimatedCostPerUnit, 2)}/u • {totalUnitTareGrams}g tare
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setKitEditorModal((p) => ({ ...p, open: false }))}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Back to Catalog
          </button>
          <button
            type="submit"
            disabled={errorCount > 0}
            className="px-5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 disabled:cursor-not-allowed text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Packaging Kit &amp; Sync to Allocation</span>
          </button>
        </div>
      </div>
    </form>
  );
}
