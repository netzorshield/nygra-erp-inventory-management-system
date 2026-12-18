import React, { useState, useMemo, useEffect } from 'react';
import { NEGATIVE_STOCK_ERROR } from '../utils/stockValidation.js';
import { apiUrl } from '../utils/apiClient.js';
import {
  X,
  Tag,
  Layers,
  Scale,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Printer,
  Copy,
  Share2,
  RefreshCw,
  Sliders,
  ShieldAlert,
  Boxes,
  Sparkles,
  Check,
  Building2,
  AlertCircle
} from 'lucide-react';
import {
  PHENYLE_BRANDS,
  PHENYLE_STICKER_VARIANTS,
  PHENYLE_COMBO_STICKERS,
  PHENYLE_STANDARD_BATCH_PRESETS,
  getPhenyleVariantsByBrand,
  getPhenyleComboStickerByBrand,
  getPhenyleBrand
} from '../data/phenyleStickerMaster.js';

const fmtNum = (v, dec = 0) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '0';
  const n = Number(v);
  const safeMax = Math.max(0, Math.min(20, Math.floor(Number(dec ?? 0) || 0)));
  if (safeMax === 0 || Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: Math.min(1, safeMax), maximumFractionDigits: safeMax });
};

const fmtKg = (kg) => {
  if (!kg || Number.isNaN(Number(kg)) || Number(kg) <= 0) return '0.000 kg';
  const n = Number(kg);
  return `${n.toFixed(3)} kg (${Math.round(n * 1000).toLocaleString('en-IN')} g)`;
};

export default function PhenyleStickerBatchModal({
  open,
  onClose,
  packItems = [],
  packingUnitWeights = [],
  currentUser = {},
  onOrderDispatched = null,
  initialBrand = 'PERINNA',
  initialMode = 'COMBO',
  embeddedView = false
}) {
  // Brand selection
  const [selectedBrand, setSelectedBrand] = useState(initialBrand);
  // Mode: 'SINGLE' | 'COMBO'
  const [selectionMode, setSelectionMode] = useState(initialMode);
  // Single mode variant selection
  const [selectedSingleVariantId, setSelectedSingleVariantId] = useState('');
  const [singleQuantity, setSingleQuantity] = useState(500);

  // Combo mode batch quantity (Total KG / Liters -> Bottles, e.g. 1000 KG = 1000 Bottles = 500 Combos)
  const [comboBatchKg, setComboBatchKg] = useState(1000);
  const [flavourDrumsKg, setFlavourDrumsKg] = useState({
    JAS: 200,
    ROS: 200,
    LMG: 200,
    LAV: 200,
    LEM: 200
  });
  const [includeComboOfferSticker, setIncludeComboOfferSticker] = useState(true);
  const [comboBatchCount, setComboBatchCount] = useState(500);
  const [comboRatioPerVariant, setComboRatioPerVariant] = useState(1); // 1 sticker of each fragrance per combo unit

  // Dispatch details
  const [batchRef, setBatchRef] = useState(() => `BWO-2026-STK-${Math.floor(1100 + Math.random() * 8900)}`);
  const [productionLine, setProductionLine] = useState('Line #1: High-Speed Rotary Liquid Filling & Labeling');
  const [strictStockEnforced, setStrictStockEnforced] = useState(true);
  const [adminOverride, setAdminOverride] = useState(false);
  const [adminOverrideReason, setAdminOverrideReason] = useState('');
  const [notes, setNotes] = useState('');

  // Status & UI State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState('');
  const [successReceipt, setSuccessReceipt] = useState(null);
  const [copiedSlip, setCopiedSlip] = useState(false);

  // Sync initial brand when modal opens
  useEffect(() => {
    if (open) {
      setSelectedBrand(initialBrand || 'PERINNA');
      setSelectionMode(initialMode || 'COMBO');
      setApiError('');
      setSuccessReceipt(null);
    }
  }, [open, initialBrand, initialMode]);

  // Fast stock map from packItems
  const stockMap = useMemo(() => {
    const map = new Map();
    (packItems || []).forEach((it) => {
      if (it?.n) {
        map.set(it.n.toLowerCase().trim(), it);
      }
    });
    return map;
  }, [packItems]);

  // Fast unit weights map
  const weightMap = useMemo(() => {
    const map = new Map();
    (packingUnitWeights || []).forEach((w) => {
      if (w?.sku_name) {
        map.set(w.sku_name.toLowerCase().trim(), w);
      }
    });
    return map;
  }, [packingUnitWeights]);

  // Variants for selected brand
  const brandVariants = useMemo(() => {
    return getPhenyleVariantsByBrand(selectedBrand);
  }, [selectedBrand]);

  // Auto-select first variant for single mode when brand changes
  useEffect(() => {
    if (brandVariants.length > 0) {
      const exists = brandVariants.find((v) => v.id === selectedSingleVariantId);
      if (!exists) {
        setSelectedSingleVariantId(brandVariants[0].id);
      }
    }
  }, [brandVariants, selectedSingleVariantId]);

  // Exploded Combo Calculation Rows (Fully Reactive — 200 KG Flavour Drum Architecture + 500 Nos Combo Offer Sticker)
  const comboBreakdown = useMemo(() => {
    let totalFlavourBottles = 0;
    let totalReq = 0;
    let totalSheets = 0;
    let totalGrossKg = 0;
    let hasAnyShortfall = false;

    const flavourRows = brandVariants.map((v) => {
      const matchedStock = stockMap.get(v.skuName.toLowerCase().trim());
      const currentStock = matchedStock ? Math.max(0, Number(matchedStock.stock ?? matchedStock.closing ?? 0)) : 0;
      const matchedWeight = weightMap.get(v.skuName.toLowerCase().trim());

      const sheetWeightGrams = Number(matchedWeight?.sheet_weight_grams || v.defaultSheetWeightGrams || 13.8);
      const stickersPerSheet = Number(matchedWeight?.stickers_per_sheet || v.defaultStickersPerSheet || 6);
      const unitWeightGrams = Number(
        matchedWeight?.unit_weight_grams ||
        (sheetWeightGrams / stickersPerSheet) ||
        v.defaultUnitWeightGrams ||
        2.3
      );
      const tareWeightGrams = Number(matchedWeight?.tare_weight_grams || 0);

      const drumKg = Math.max(0, Number(flavourDrumsKg[v.fragranceCode] ?? 0));
      const requiredQty = Math.round(drumKg); // 1 KG = 1 Liter = 1 Bottle (1L) = 1 Flavour Sticker (200 KG = 200 Nos)
      const sheetCount = requiredQty > 0 ? Math.ceil(requiredQty / (stickersPerSheet || 6)) : 0;
      const targetWeightGrams = +(requiredQty * unitWeightGrams + (sheetCount > 0 ? tareWeightGrams : 0)).toFixed(1);
      const targetWeightKg = +(targetWeightGrams / 1000).toFixed(3);

      const balanceAfter = currentStock - requiredQty;
      const isShortfall = requiredQty > 0 && balanceAfter < 0;
      const shortfallQty = isShortfall ? Math.abs(balanceAfter) : 0;

      if (isShortfall) hasAnyShortfall = true;
      totalFlavourBottles += requiredQty;
      totalReq += requiredQty;
      totalSheets += sheetCount;
      totalGrossKg += targetWeightKg;

      return {
        rowType: 'FLAVOUR_STICKER',
        variantMeta: v,
        skuName: v.skuName,
        brand: v.brand,
        variant: v.variant,
        fragranceCode: v.fragranceCode,
        colorHex: v.colorHex,
        dotColor: v.dotColor,
        bgLight: v.bgLight,
        textDark: v.textDark,
        borderCol: v.borderCol,
        drumKg,
        availableStock: currentStock,
        requiredQty,
        stickersPerSheet,
        sheetWeightGrams,
        unitWeightGrams,
        sheetCount,
        targetWeightGrams,
        targetWeightKg,
        balanceAfter,
        isShortfall,
        shortfallQty
      };
    });

    // Phenyle Combo Offer Sticker (1 per 2 Bottles -> 500 Nos for 1,000 KG batch, 600 Nos for 1,200 KG batch)
    const comboStickerMeta = getPhenyleComboStickerByBrand(selectedBrand);
    const totalComboPacks = Math.ceil(totalFlavourBottles / 2);
    const totalComboBoxes = Math.ceil(totalComboPacks / 6); // 12 Bottles/Box -> 6 Combos/Box
    let comboStickerRow = null;

    if (includeComboOfferSticker && comboStickerMeta) {
      const matchedComboStock = stockMap.get(comboStickerMeta.skuName.toLowerCase().trim());
      const comboAvailStock = matchedComboStock
        ? Math.max(0, Number(matchedComboStock.stock ?? matchedComboStock.closing ?? 0))
        : 0;
      const matchedComboWt = weightMap.get(comboStickerMeta.skuName.toLowerCase().trim());
      const cSheetWeight = Number(matchedComboWt?.sheet_weight_grams || comboStickerMeta.defaultSheetWeightGrams || 14.4);
      const cStickersPerSheet = Number(matchedComboWt?.stickers_per_sheet || comboStickerMeta.defaultStickersPerSheet || 6);
      const cUnitWeight = Number(
        matchedComboWt?.unit_weight_grams ||
        (cSheetWeight / cStickersPerSheet) ||
        comboStickerMeta.defaultUnitWeightGrams ||
        2.4
      );
      const cReqQty = totalComboPacks;
      const cSheets = cReqQty > 0 ? Math.ceil(cReqQty / (cStickersPerSheet || 6)) : 0;
      const cTargetGrams = +(cReqQty * cUnitWeight).toFixed(1);
      const cTargetKg = +(cTargetGrams / 1000).toFixed(3);
      const cBalanceAfter = comboAvailStock - cReqQty;
      const cShortfall = cReqQty > 0 && cBalanceAfter < 0;

      if (cShortfall) hasAnyShortfall = true;
      totalReq += cReqQty;
      totalSheets += cSheets;
      totalGrossKg += cTargetKg;

      comboStickerRow = {
        rowType: 'COMBO_OFFER_STICKER',
        variantMeta: comboStickerMeta,
        skuName: comboStickerMeta.skuName,
        brand: selectedBrand,
        variant: 'Phenyle Combo Sticker (2×1L Twin-Pack)',
        fragranceCode: 'CMB-2X1L',
        colorHex: '#4F46E5',
        dotColor: 'bg-indigo-600',
        bgLight: 'bg-indigo-50',
        textDark: 'text-indigo-900',
        borderCol: 'border-indigo-200',
        drumKg: null,
        availableStock: comboAvailStock,
        requiredQty: cReqQty,
        stickersPerSheet: cStickersPerSheet,
        sheetWeightGrams: cSheetWeight,
        unitWeightGrams: cUnitWeight,
        sheetCount: cSheets,
        targetWeightGrams: cTargetGrams,
        targetWeightKg: cTargetKg,
        balanceAfter: cBalanceAfter,
        isShortfall: cShortfall,
        shortfallQty: cShortfall ? Math.abs(cBalanceAfter) : 0
      };
    }

    const activeFlavourRows = flavourRows.filter((r) => r.requiredQty > 0);
    const allDispatchRows = comboStickerRow && comboStickerRow.requiredQty > 0
      ? [...activeFlavourRows, comboStickerRow]
      : activeFlavourRows;

    return {
      rows: allDispatchRows,
      flavourRows,
      comboStickerRow,
      totalFlavourBottles,
      totalComboPacks,
      totalComboBoxes,
      totalStickers: totalReq,
      totalSheets,
      totalGrossKg: +totalGrossKg.toFixed(3),
      hasAnyShortfall,
      variantsCount: allDispatchRows.length,
      inStockCount: allDispatchRows.filter((r) => !r.isShortfall).length
    };
  }, [brandVariants, flavourDrumsKg, includeComboOfferSticker, selectedBrand, stockMap, weightMap]);

  // Single Mode Active Item Calculation (Fully Reactive)
  const singleItemCalculation = useMemo(() => {
    const variant = brandVariants.find((v) => v.id === selectedSingleVariantId) || brandVariants[0];
    if (!variant) return null;

    const matchedStock = stockMap.get(variant.skuName.toLowerCase().trim());
    const currentStock = matchedStock ? Number(matchedStock.stock ?? matchedStock.closing ?? 0) : 0;
    const matchedWeight = weightMap.get(variant.skuName.toLowerCase().trim());

    const sheetWeightGrams = Number(matchedWeight?.sheet_weight_grams || variant.defaultSheetWeightGrams || 13.8);
    const stickersPerSheet = Number(matchedWeight?.stickers_per_sheet || variant.defaultStickersPerSheet || 6);
    const unitWeightGrams = Number(
      matchedWeight?.unit_weight_grams ||
      (sheetWeightGrams / stickersPerSheet) ||
      variant.defaultUnitWeightGrams ||
      2.3
    );
    const tareWeightGrams = Number(matchedWeight?.tare_weight_grams || 0);

    const requiredQty = Math.max(0, Number(singleQuantity || 0));
    const sheetCount = Math.ceil(requiredQty / (stickersPerSheet || 6));
    const targetWeightGrams = +(requiredQty * unitWeightGrams + (sheetCount > 0 ? tareWeightGrams : 0)).toFixed(1);
    const targetWeightKg = +(targetWeightGrams / 1000).toFixed(3);

    const balanceAfter = currentStock - requiredQty;
    const isShortfall = balanceAfter < 0;
    const shortfallQty = isShortfall ? Math.abs(balanceAfter) : 0;

    return {
      variant,
      skuName: variant.skuName,
      availableStock: currentStock,
      requiredQty,
      stickersPerSheet,
      sheetWeightGrams,
      unitWeightGrams,
      sheetCount,
      targetWeightGrams,
      targetWeightKg,
      balanceAfter,
      isShortfall,
      shortfallQty
    };
  }, [brandVariants, selectedSingleVariantId, singleQuantity, stockMap, weightMap]);

  // Overall Dispatch Validation (Strict Global Non-Negative Stock Enforcement)
  const validationError = useMemo(() => {
    if (selectionMode === 'SINGLE') {
      if (!singleItemCalculation) return 'Please select a fragrance sticker variant.';
      if (singleItemCalculation.requiredQty <= 0) return 'Please enter a required sticker quantity greater than 0.';
      if (singleItemCalculation.isShortfall) {
        return NEGATIVE_STOCK_ERROR;
      }
    } else {
      if (comboBreakdown.totalFlavourBottles <= 0) return 'Please allocate at least one 200 KG flavour drum (e.g., 1,000 KG or 1,200 KG batch).';
      if (comboBreakdown.hasAnyShortfall) {
        return NEGATIVE_STOCK_ERROR;
      }
    }
    return '';
  }, [selectionMode, singleItemCalculation, comboBatchCount, comboBreakdown]);

  const canSubmit = !validationError;

  // Form Submission Handler (Submits to /api/stickers/batch-order)
  const handleSubmitOrder = async (e) => {
    if (e) e.preventDefault();
    if (!canSubmit) return;

    setIsSubmitting(true);
    setApiError('');

    try {
      let itemsToSubmit = [];
      let totalCount = 0;

      if (selectionMode === 'SINGLE') {
        itemsToSubmit = [
          {
            skuName: singleItemCalculation.skuName,
            brand: selectedBrand,
            productType: 'Phenyle',
            volume: '1 Ltr',
            variantName: singleItemCalculation.variant.variant,
            requiredQty: singleItemCalculation.requiredQty,
            stockBefore: singleItemCalculation.availableStock,
            stockAfter: singleItemCalculation.balanceAfter,
            uom: 'NOS',
            sheetCount: singleItemCalculation.sheetCount,
            unitWeightGrams: singleItemCalculation.unitWeightGrams,
            targetWeightKg: singleItemCalculation.targetWeightKg
          }
        ];
        totalCount = singleItemCalculation.requiredQty;
      } else {
        itemsToSubmit = comboBreakdown.rows.map((r) => ({
          skuName: r.skuName,
          brand: selectedBrand,
          productType: 'Phenyle',
          volume: '1 Ltr',
          variantName: r.variant,
          requiredQty: r.requiredQty,
          stockBefore: r.availableStock,
          stockAfter: r.balanceAfter,
          uom: 'NOS',
          sheetCount: r.sheetCount,
          unitWeightGrams: r.unitWeightGrams,
          targetWeightKg: r.targetWeightKg
        }));
        totalCount = comboBreakdown.totalStickers;
      }

      const payload = {
        brand: selectedBrand,
        productType: 'Phenyle',
        volume: '1 Ltr',
        selectionMode,
        batchRef,
        lineOrParty: productionLine,
        comboBatchCount: selectionMode === 'COMBO' ? Number(comboBreakdown.totalComboPacks) : null,
        unitsPerVariant:
          selectionMode === 'COMBO'
            ? Number(Math.round(comboBreakdown.totalFlavourBottles / Math.max(1, comboBreakdown.flavourRows.filter((r) => r.requiredQty > 0).length)))
            : Number(singleQuantity || 0),
        totalStickersCount: totalCount,
        strictStockEnforced,
        adminOverride,
        adminOverrideReason: adminOverride ? adminOverrideReason : null,
        notes: notes.trim() || null,
        by_user: currentUser?.full_name || 'Suresh Babu',
        by_role: currentUser?.role_title || 'Packing Materials Manager',
        items: itemsToSubmit
      };

      const res = await fetch(apiUrl('/api/stickers/batch-order'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to dispatch sticker batch order.');
      }

      setSuccessReceipt({
        orderNo: data.orderNo,
        brand: selectedBrand,
        selectionMode,
        batchRef,
        lineOrParty: productionLine,
        totalIssued: data.totalIssued,
        itemsCount: data.itemsCount,
        timestamp: new Date().toLocaleTimeString(),
        items: itemsToSubmit
      });

      if (onOrderDispatched) {
        onOrderDispatched(data);
      }
    } catch (err) {
      console.error('Sticker dispatch error:', err);
      setApiError(err.message || 'Error occurred during sticker dispatch.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentBrandMeta = getPhenyleBrand(selectedBrand);

  const handleCopySlip = () => {
    if (!successReceipt) return;
    const text = [
      `🏷️ *NYGRA ERP — PHENYLE STICKER DISPATCH SLIP*`,
      `Order Ref: ${successReceipt.orderNo} | Batch: ${successReceipt.batchRef}`,
      `Brand: ${successReceipt.brand} (Phenyle 1 Ltr)`,
      `Mode: ${successReceipt.selectionMode === 'COMBO' ? 'COMBO BATCH (Full Brand Explosion)' : 'SINGLE VARIANT'}`,
      `Production Line: ${successReceipt.lineOrParty}`,
      `Total Stickers Dispatched: ${successReceipt.totalIssued.toLocaleString('en-IN')} NOS`,
      `----------------------------------------`,
      ...successReceipt.items.map(
        (it) => `• ${it.variantName} (${it.skuName}): ${it.requiredQty.toLocaleString('en-IN')} NOS (${it.sheetCount || 0} sheets, ${it.targetWeightKg || 0} kg)`
      ),
      `----------------------------------------`,
      `Authorized By: ${currentUser?.full_name || 'Suresh Babu'} | ${new Date().toLocaleString('en-IN')}`
    ].join('\n');

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedSlip(true);
    setTimeout(() => setCopiedSlip(false), 3000);
  };

  const handleWhatsAppShare = () => {
    if (!successReceipt) return;
    const text = encodeURIComponent([
      `📦 *NYGRA ERP — PHENYLE STICKER PICKLIST & LINE ISSUE*`,
      `*Order No:* ${successReceipt.orderNo}`,
      `*Brand:* ${successReceipt.brand} Phenyle 1L`,
      `*Mode:* ${successReceipt.selectionMode === 'COMBO' ? `COMBO BATCH (${successReceipt.items.length}-Line Explosion)` : 'SINGLE VARIANT'}`,
      `*Line:* ${successReceipt.lineOrParty}`,
      `*Total:* ${successReceipt.totalIssued.toLocaleString('en-IN')} Stickers`,
      ``,
      ...successReceipt.items.map(
        (it) => `▫️ *${it.variantName}*: ${it.requiredQty.toLocaleString('en-IN')} NOS (${it.sheetCount || 0} sheets, ${it.targetWeightKg || 0} kg)`
      ),
      ``,
      `Issued from U-GODOWN-PACK by ${currentUser?.full_name || 'Suresh Babu'}`
    ].join('\n'));

    window.open(`https://wa.me/?text=${text}`, '_blank');
  };

  if (!open && !embeddedView) return null;

  return (
    <div className={embeddedView ? 'w-full' : 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto'}>
      <div className={`bg-white rounded-2xl border border-slate-200/90 shadow-2xl w-full ${embeddedView ? '' : 'max-w-4xl my-auto max-h-[92dvh] flex flex-col'}`}>
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0 bg-slate-50/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] flex items-center justify-center font-bold shadow-2xs">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  Phenyle Sticker Dispatch &amp; Combo Batch Manager
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-blue-100 text-blue-800 border border-blue-200">
                  U-GODOWN-PACK
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Standardized Brand-Based Selection for Perinna, Nygra, Omos, Rubiz &amp; Spotex Phenyle (Single vs. Exploded Combo)
              </p>
            </div>
          </div>
          {!embeddedView && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Modal / Card Body */}
        <div className={`p-4 sm:p-6 space-y-6 ${embeddedView ? '' : 'overflow-y-auto flex-1'}`}>
          {/* STEP 1: BRAND SELECTOR (5 Standardized Phenyle Brands) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>1. Select Phenyle Brand</span>
              </label>
              <span className="text-[11px] text-slate-500">
                Active Brand: <span className="font-bold text-slate-800">{currentBrandMeta.name} Phenyle (1 Ltr)</span>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {PHENYLE_BRANDS.map((b) => {
                const isSelected = selectedBrand === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBrand(b.id)}
                    className={`relative p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${isSelected
                      ? 'bg-[#EFF6FF] border-[#2563EB] shadow-xs ring-2 ring-[#2563EB]/20'
                      : 'bg-white border-slate-200/90 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className={`w-3 h-3 rounded-full ${b.dotClass}`} />
                      {isSelected && <Check className="w-4 h-4 text-[#1D4ED8]" />}
                    </div>
                    <div>
                      <div className={`text-xs font-black tracking-tight ${isSelected ? 'text-[#1D4ED8]' : 'text-slate-900'}`}>
                        {b.name}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        5 Flavours • 200 KG Drums • 1L
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 2: MODE SELECTION (Radio Segmented Toggle: Single vs. Combo) */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>2. Selection Mode (Single Variant vs. Full Combo Batch)</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-white p-1 rounded-xl border border-slate-200/90 shadow-2xs">
              <button
                type="button"
                onClick={() => setSelectionMode('SINGLE')}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${selectionMode === 'SINGLE'
                  ? 'bg-[#1D4ED8] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Single (Individual Variant)</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectionMode('COMBO')}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${selectionMode === 'COMBO'
                  ? 'bg-[#1D4ED8] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
              >
                <Boxes className="w-3.5 h-3.5" />
                <span>Combo (1,000 KG / 1,200 KG Drum Batch)</span>
                <span className={`px-1.5 py-0.2 rounded text-[10px] font-black uppercase ${selectionMode === 'COMBO' ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-800'
                  }`}>
                  200 Nos/Drum + 500 Combo
                </span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {selectionMode === 'SINGLE'
                ? `Single Mode: Select 1 specific fragrance variant for ${currentBrandMeta.name} Phenyle and enter its exact sticker requirement.`
                : `Combo Mode: Standard Phenyle batch (1,000 KG = 1,000 Bottles or 1,200 KG = 1,200 Bottles) mixed in 200 KG flavour drums (200 Nos sticker per flavour: Jasmine, Rose, Lemon Grass, Lavender, Lemon) + 500 Nos Phenyle Combo Sticker (12 Nos/Box → 6 Combos/Box).`}
            </p>
          </div>

          {/* STEP 3A: SINGLE MODE SELECTION & LIVE PREVIEW */}
          {selectionMode === 'SINGLE' && singleItemCalculation && (
            <div className="space-y-4 bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Variant Selector */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Select Fragrance / Color Variant ({brandVariants.length} Available)
                  </label>
                  <select
                    value={selectedSingleVariantId}
                    onChange={(e) => setSelectedSingleVariantId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-[#1D4ED8] focus:ring-1 focus:ring-[#1D4ED8] bg-white font-medium"
                  >
                    {brandVariants.map((v) => {
                      const st = stockMap.get(v.skuName.toLowerCase().trim());
                      const stk = st ? Number(st.stock ?? st.closing ?? 0) : 0;
                      return (
                        <option key={v.id} value={v.id}>
                          {v.variant} ({v.colorName}) — Stock: {fmtNum(stk)} NOS
                        </option>
                      );
                    })}
                  </select>
                  <div className="mt-1 text-[11px] text-slate-500 font-mono">
                    SKU: {singleItemCalculation.skuName}
                  </div>
                </div>

                {/* Required Quantity Input */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                    <span>Required Sticker Quantity (NOS)</span>
                    <span className="text-[11px] text-slate-500">
                      Available Stock: <strong className={singleItemCalculation.availableStock <= 0 ? 'text-red-600' : 'text-slate-800'}>{fmtNum(singleItemCalculation.availableStock)} NOS</strong>
                    </span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={singleQuantity}
                    onChange={(e) => setSingleQuantity(Math.max(1, parseInt(e.target.value, 10) || 0))}
                    className="w-full px-3 py-2 text-sm font-bold rounded-lg border border-slate-300 focus:border-[#1D4ED8] focus:ring-1 focus:ring-[#1D4ED8]"
                  />
                  {/* Quick Preset Buttons */}
                  <div className="flex items-center gap-1.5 mt-2">
                    <span className="text-[10px] text-slate-400 font-bold uppercase">Presets:</span>
                    {[120, 240, 500, 1000, 2000].map((qty) => (
                      <button
                        key={qty}
                        type="button"
                        onClick={() => setSingleQuantity(qty)}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                      >
                        {qty}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Live Scale & Sheet Calibration Summary for Single Item */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Sheet Calibration</div>
                  <div className="text-xs font-bold text-slate-900 mt-0.5">
                    {singleItemCalculation.sheetCount} Sheets
                  </div>
                  <div className="text-[10px] text-slate-500">
                    @{singleItemCalculation.stickersPerSheet}/sheet ({singleItemCalculation.sheetWeightGrams}g)
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Target Net Weight</div>
                  <div className="text-xs font-bold text-slate-900 mt-0.5">
                    {fmtKg(singleItemCalculation.targetWeightKg)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Unit: {singleItemCalculation.unitWeightGrams.toFixed(4)} g/pc
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Balance After Issue</div>
                  <div className={`text-xs font-black mt-0.5 ${singleItemCalculation.isShortfall ? 'text-red-600' : 'text-emerald-700'}`}>
                    {fmtNum(singleItemCalculation.balanceAfter)} NOS
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {singleItemCalculation.isShortfall ? `Shortfall: -${singleItemCalculation.shortfallQty} NOS` : 'Sufficient Stock'}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Variant Status</div>
                  <div className="mt-0.5">
                    {singleItemCalculation.isShortfall ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-red-100 text-red-800 border border-red-200 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Shortfall
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Ready
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3B: COMBO MODE SELECTION & LIVE BREAKDOWN TABLE */}
          {selectionMode === 'COMBO' && (
            <div className="space-y-4">
              {/* Factory Standard 200 KG Flavour Drum Presets & Batch Summary */}
              <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <label className="block text-xs font-black text-slate-800 uppercase tracking-wider">
                      Phenyle Batch Production Quantity &amp; 200 KG Flavour Drum Allocation
                    </label>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      1 Box = <strong className="text-slate-700">12 Nos Single (1L)</strong> → <strong className="text-indigo-700">6 Combos / Box</strong> • Each <strong className="text-slate-700">200 KG Drum = 200 Nos Bottle Stickers</strong> + <strong className="text-indigo-700">1 Combo Sticker per 2 Bottles</strong>
                    </p>
                  </div>

                  {/* Overall Combo Summary Pill */}
                  <div className="flex items-center gap-3 bg-indigo-50/70 p-2.5 rounded-xl border border-indigo-200/80">
                    <div className="text-right">
                      <div className="text-[10px] font-bold text-indigo-700 uppercase">
                        {fmtNum(comboBreakdown.totalFlavourBottles)} Bottles → {fmtNum(comboBreakdown.totalComboPacks)} Combos ({fmtNum(comboBreakdown.totalComboBoxes)} Boxes @ 6/Box)
                      </div>
                      <div className="text-sm font-black text-slate-900 leading-tight">
                        {fmtNum(comboBreakdown.totalFlavourBottles)} Flavour + {includeComboOfferSticker ? fmtNum(comboBreakdown.totalComboPacks) : 0} Combo = {fmtNum(comboBreakdown.totalStickers)} Total Stickers
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {comboBreakdown.totalSheets} Total Sheets • {fmtKg(comboBreakdown.totalGrossKg)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 1-Click Factory Standard Batch Presets (1000 KG / 1200 KG / 800 KG) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {PHENYLE_STANDARD_BATCH_PRESETS.map((preset) => {
                    const isCurrentPreset =
                      comboBreakdown.totalFlavourBottles === preset.totalKg &&
                      Object.entries(preset.flavourAllocationKg).every(
                        ([code, kg]) => Number(flavourDrumsKg[code] || 0) === Number(kg || 0)
                      );
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setComboBatchKg(preset.totalKg);
                          setComboBatchCount(preset.comboSets);
                          setFlavourDrumsKg({ ...preset.flavourAllocationKg });
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${isCurrentPreset
                          ? 'bg-[#EFF6FF] border-[#2563EB] ring-2 ring-[#2563EB]/15'
                          : 'bg-slate-50/80 border-slate-200 hover:bg-white hover:border-slate-300'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className={`text-[11px] font-black ${isCurrentPreset ? 'text-[#1D4ED8]' : 'text-slate-800'}`}>
                            {preset.label}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[9px] font-extrabold">
                            {preset.comboStickersRequired} Combo Stk
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1 leading-snug">
                          {preset.totalBottles} Bottles • {preset.masterBoxes6Combo} Boxes (6/Box)
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* 5-Flavour 200 KG Drum Stepper Cards (Jasmine, Rose, Lemon Grass, Lavender, Lemon) */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {brandVariants.map((v) => {
                    const kgVal = Number(flavourDrumsKg[v.fragranceCode] ?? 0);
                    const drumCount = +(kgVal / 200).toFixed(1);
                    return (
                      <div
                        key={v.id}
                        className={`p-2.5 rounded-xl border transition-all ${kgVal > 0 ? 'bg-white border-slate-200 shadow-2xs' : 'bg-slate-50/60 border-slate-200/60 opacity-65'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${v.dotColor}`} />
                            <span className="text-[11px] font-black text-slate-800 truncate">{v.variant}</span>
                          </div>
                          <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700">
                            {drumCount} Drum{drumCount === 1 ? '' : 's'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 mt-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setFlavourDrumsKg((prev) => ({
                                ...prev,
                                [v.fragranceCode]: Math.max(0, Number(prev[v.fragranceCode] || 0) - 200)
                              }))
                            }
                            className="px-1.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black cursor-pointer"
                          >
                            -200
                          </button>
                          <input
                            type="number"
                            min="0"
                            step="50"
                            value={kgVal}
                            onChange={(e) => {
                              const nextVal = Math.max(0, parseInt(e.target.value, 10) || 0);
                              setFlavourDrumsKg((prev) => ({
                                ...prev,
                                [v.fragranceCode]: nextVal
                              }));
                            }}
                            className="w-full px-1.5 py-1 text-center text-xs font-black text-slate-900 rounded border border-slate-200 focus:border-[#1D4ED8] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setFlavourDrumsKg((prev) => ({
                                ...prev,
                                [v.fragranceCode]: Number(prev[v.fragranceCode] || 0) + 200
                              }))
                            }
                            className="px-1.5 py-1 rounded bg-blue-50 hover:bg-blue-100 text-[#1D4ED8] text-[10px] font-black cursor-pointer"
                          >
                            +200
                          </button>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                          <span>{kgVal} KG / L</span>
                          <strong className="text-[#1D4ED8]">{kgVal} Nos</strong>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Phenyle Combo Offer Sticker Toggle (500 Nos for 1,000 KG Batch / 600 Nos for 1,200 KG Batch) */}
                <div className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200/80 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeComboOfferSticker}
                      onChange={(e) => setIncludeComboOfferSticker(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-black text-indigo-950">
                        Include Brand Phenyle Combo Offer Sticker (1 per 2 Bottles = {fmtNum(comboBreakdown.totalComboPacks)} Nos)
                      </span>
                      <span className="block text-[10px] text-indigo-700 font-mono">
                        SKU: {comboBreakdown.comboStickerRow?.skuName || getPhenyleComboStickerByBrand(selectedBrand)?.skuName} • Master Box: 12 Nos Single → 6 Combos / Box ({fmtNum(comboBreakdown.totalComboBoxes)} Boxes)
                      </span>
                    </div>
                  </label>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-black">
                    {includeComboOfferSticker ? `${fmtNum(comboBreakdown.totalComboPacks)} NOS Combo Sticker` : 'Excluded'}
                  </span>
                </div>
              </div>

              {/* Exploded 4-Variant Breakdown Table */}
              <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="p-3 bg-slate-50/80 border-b border-slate-200/80 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Boxes className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>Exploded Variant Requirement Breakdown ({currentBrandMeta.name} Phenyle 1L)</span>
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {comboBreakdown.inStockCount} / {comboBreakdown.variantsCount} Variants Fully Available
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-100/70 border-b border-slate-200/80 text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                        <th className="py-2.5 px-3">Variant / Fragrance</th>
                        <th className="py-2.5 px-3">Standardized SKU</th>
                        <th className="py-2.5 px-3 text-right">Available Stock</th>
                        <th className="py-2.5 px-3 text-right">Required (NOS)</th>
                        <th className="py-2.5 px-3 text-right">Sheets @ Rate</th>
                        <th className="py-2.5 px-3 text-right">Target Weight</th>
                        <th className="py-2.5 px-3 text-right">Balance After</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {comboBreakdown.rows.map((r) => {
                        return (
                          <tr
                            key={r.skuName}
                            className={`transition-colors ${r.isShortfall ? 'bg-red-50/60 hover:bg-red-50' : 'hover:bg-slate-50/80'
                              }`}
                          >
                            {/* Variant Identity */}
                            <td className="py-2.5 px-3 font-semibold text-slate-900">
                              <div className="flex items-center gap-2">
                                <span className={`w-3 h-3 rounded-full shrink-0 ${r.dotColor}`} />
                                <span className="font-bold text-slate-800">{r.variant}</span>
                                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                                  {r.fragranceCode}
                                </span>
                              </div>
                            </td>

                            {/* SKU Name & Structured Tags */}
                            <td className="py-2.5 px-3">
                              <div className="font-mono text-[11px] text-slate-700 font-medium">
                                {r.skuName}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                Brand: <strong className="text-slate-600">{r.brand}</strong> • Volume: <strong className="text-slate-600">1 Ltr</strong>
                              </div>
                            </td>

                            {/* Available Stock */}
                            <td className="py-2.5 px-3 text-right font-medium">
                              <span className={r.availableStock <= 0 ? 'text-red-600 font-bold' : 'text-slate-800 font-semibold'}>
                                {fmtNum(r.availableStock)} NOS
                              </span>
                            </td>

                            {/* Required Quantity */}
                            <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                              {fmtNum(r.requiredQty)} NOS
                            </td>

                            {/* Sheet Count */}
                            <td className="py-2.5 px-3 text-right text-slate-600 text-[11px]">
                              <strong>{r.sheetCount} Shts</strong>
                              <span className="text-[10px] text-slate-400 block">@{r.stickersPerSheet}/sht</span>
                            </td>

                            {/* Target Weight */}
                            <td className="py-2.5 px-3 text-right text-slate-700 text-[11px] font-mono">
                              <strong>{r.targetWeightKg.toFixed(3)} kg</strong>
                              <span className="text-[10px] text-slate-400 block">{r.targetWeightGrams} g</span>
                            </td>

                            {/* Projected Balance After */}
                            <td className="py-2.5 px-3 text-right font-black">
                              <span className={r.isShortfall ? 'text-red-600' : 'text-emerald-700'}>
                                {fmtNum(r.balanceAfter)} NOS
                              </span>
                              {r.isShortfall && (
                                <span className="text-[10px] text-red-500 font-bold block">
                                  Short: -{r.shortfallQty} NOS
                                </span>
                              )}
                            </td>

                            {/* Status Badge */}
                            <td className="py-2.5 px-3 text-center">
                              {r.isShortfall ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-red-100 text-red-800 border border-red-200 inline-flex items-center gap-0.5">
                                  <AlertTriangle className="w-3 h-3" /> Shortfall
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200 inline-flex items-center gap-0.5">
                                  <Check className="w-3 h-3" /> Ready
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100/80 border-t-2 border-slate-300/80 font-bold text-slate-900">
                        <td colSpan={3} className="py-2.5 px-3 uppercase text-[11px] tracking-wider text-slate-600">
                          Total Combo Batch Requirements ({fmtNum(comboBreakdown.totalComboPacks)} Combos · {fmtNum(comboBreakdown.totalFlavourBottles)} KG)
                        </td>
                        <td className="py-2.5 px-3 text-right text-xs font-black text-[#1D4ED8]">
                          {fmtNum(comboBreakdown.totalStickers)} NOS
                        </td>
                        <td className="py-2.5 px-3 text-right text-xs">
                          {comboBreakdown.totalSheets} Sheets
                        </td>
                        <td className="py-2.5 px-3 text-right text-xs font-mono">
                          {fmtKg(comboBreakdown.totalGrossKg)}
                        </td>
                        <td colSpan={2} className="py-2.5 px-3 text-center">
                          {comboBreakdown.hasAnyShortfall ? (
                            <span className="text-red-700 text-xs font-black">
                              ⚠ Shortfall Detected
                            </span>
                          ) : (
                            <span className="text-emerald-700 text-xs font-black">
                              ✓ 100% In Stock
                            </span>
                          )}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: STOCK VALIDATION & STRICT ENFORCEMENT CONTROLS */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/90 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={strictStockEnforced}
                  onChange={(e) => setStrictStockEnforced(e.target.checked)}
                  className="rounded text-[#1D4ED8] focus:ring-[#1D4ED8] w-4 h-4 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-800">
                  Strict Inventory Stock Enforcement
                </span>
              </label>
              <span className="text-[11px] text-slate-500">
                Blocks line dispatch if any sticker variant count exceeds current stock
              </span>
            </div>

            {/* Validation Banner */}
            {validationError ? (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <strong className="font-bold">Dispatch Blocked: </strong>
                  <span>{validationError}</span>
                  <div className="mt-2 flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-red-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={adminOverride}
                        onChange={(e) => setAdminOverride(e.target.checked)}
                        className="rounded text-red-600 focus:ring-red-500 w-3.5 h-3.5 cursor-pointer"
                      />
                      <span>Enable Authorized Admin Override</span>
                    </label>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs text-emerald-800 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>All selected sticker requirements pass godown stock validation and are ready for scale-verified dispatch.</span>
              </div>
            )}

            {/* Admin Override Reason Input */}
            {adminOverride && (
              <div className="space-y-1 pt-1">
                <label className="block text-xs font-bold text-red-800">
                  Mandatory Admin Override Reason (Audit Logged)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Approved emergency dispatch; replacement shipment arriving tomorrow"
                  value={adminOverrideReason}
                  onChange={(e) => setAdminOverrideReason(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-red-300 focus:border-red-500 focus:ring-1 focus:ring-red-500 bg-white"
                />
              </div>
            )}
          </div>

          {/* STEP 5: DISPATCH AUDIT & PRODUCTION LINE TARGETS */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-3.5 rounded-xl border border-slate-200/90 shadow-2xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Batch Work Order Ref (BWO)
              </label>
              <input
                type="text"
                value={batchRef}
                onChange={(e) => setBatchRef(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:border-[#1D4ED8] font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Target Production Line
              </label>
              <select
                value={productionLine}
                onChange={(e) => setProductionLine(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:border-[#1D4ED8] bg-white font-medium"
              >
                <option value="Line #1: High-Speed Rotary Liquid Filling & Labeling">Line #1: Rotary Liquid Filling</option>
                <option value="Line #2: Phenyl Dedicated Bottling Bay">Line #2: Dedicated Phenyl Bay</option>
                <option value="Line #3: Manual Packaging & Promo Packing">Line #3: Promo Combo Packing</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Dispatch Officer
              </label>
              <div className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-100 text-slate-700 font-semibold truncate">
                {currentUser?.full_name || 'Suresh Babu'} ({currentUser?.role_title || 'Packing Manager'})
              </div>
            </div>
          </div>

          {/* API ERROR BANNER */}
          {apiError && (
            <div className="p-3 bg-red-100 border border-red-300 rounded-xl text-xs text-red-900 font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{apiError}</span>
            </div>
          )}

          {/* SUCCESS RECEIPT SLIP MODAL BANNER */}
          {successReceipt && (
            <div className="p-4 bg-emerald-50 border-2 border-emerald-300 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-900">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span className="font-black text-sm">
                    Sticker Batch Order Issued: {successReceipt.orderNo}
                  </span>
                </div>
                <span className="text-[11px] text-emerald-700 font-semibold">
                  {successReceipt.timestamp}
                </span>
              </div>
              <p className="text-xs text-emerald-800">
                Successfully deducted <strong>{successReceipt.totalIssued.toLocaleString('en-IN')} stickers</strong> across {successReceipt.itemsCount} line item(s) from U-GODOWN-PACK stock into Godown Daybook &amp; System Audit Log.
              </p>

              {/* Action Buttons for Receipt */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopySlip}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-emerald-300 text-emerald-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedSlip ? 'Copied to Clipboard!' : 'Copy Picklist'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleWhatsAppShare}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>WhatsApp Line Picklist</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-slate-50/80">
          <div className="text-xs text-slate-500">
            Selected: <strong className="text-slate-800">{currentBrandMeta.name} Phenyle 1L</strong> • Mode: <strong className="text-slate-800">{selectionMode}</strong> • Total: <strong className="text-[#1D4ED8] font-bold">{selectionMode === 'SINGLE' ? fmtNum(singleItemCalculation?.requiredQty) : fmtNum(comboBreakdown.totalStickers)} NOS</strong>
          </div>

          <div className="flex items-center gap-2">
            {!embeddedView && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-bold cursor-pointer transition-colors"
              >
                Close
              </button>
            )}

            <button
              type="button"
              disabled={!canSubmit || isSubmitting}
              onClick={handleSubmitOrder}
              className={`px-5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer ${canSubmit && !isSubmitting
                ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Deducting Godown Stock...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>
                    Dispatch {selectionMode === 'COMBO' ? `Combo Batch (${fmtNum(comboBreakdown.totalStickers)} Stickers)` : `Single Variant (${fmtNum(singleItemCalculation?.requiredQty)} Stickers)`}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div >
  );
}
