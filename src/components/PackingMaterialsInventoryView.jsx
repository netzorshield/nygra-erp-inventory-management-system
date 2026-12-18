import React, { useState, useMemo, useEffect } from 'react';
import { staticOpening } from '../data/staticBaselineGate.js';
import {
  Boxes,
  Search,
  Plus,
  Download,
  Eye,
  X,
  CheckCircle2,
  AlertTriangle,
  Package,
  ArrowRight,
  ArrowUpRight,
  ArrowDownLeft,
  ClipboardCheck,
  ClipboardList,
  Tag,
  Scale,
  Building2,
  Factory,
  FileText,
  Layers,
  Clock,
  Sparkles,
  ShieldCheck,
  Check,
  Truck,
  RotateCcw,
  Sliders,
  SlidersHorizontal,
  Lock,
  Calculator,
  Edit3,
  Save,
  Trash2,
  Weight,
  Printer,
  Copy,
  Share2,
  Shuffle,
  Split,
  Zap,
  Flame,
  MessageCircle
} from 'lucide-react';
import {
  getUserThresholdPermissions,
  buildThresholdMap,
  getItemThreshold,
  classifyStockStatus,
  getStatusBadgeClasses,
  ThresholdEditModal
} from './CriticalStockControlModal.jsx';
import {
  PACKING_CATEGORY_SUMMARY,
  PK_DAYBOOK
} from '../data/nygraGodownRegistersData.js';
import {
  PK_ITEMS_FULL,
  UNDATED_PACKING_ROWS
} from '../data/nygraFullWorkbookData.js';
import PhenyleStickerBatchModal from './PhenyleStickerBatchModal.jsx';
import SmartBatchPackingWorkspace from './SmartBatchPackingWorkspace.jsx';
import PackagingJournalStudio from './PackagingJournalStudio.jsx';
import { ExtraIssuedMaterialsSection } from './ExtraIssuedMaterialsSection.jsx';
import { computeCanonicalInventory, buildErpSmartGraph, inferDefaultPackCost } from '../utils/erpSmartEngine.js';
import { apiFetch } from '../utils/apiClient.js';
import { downloadCsvChunked } from '../utils/secureExportUtils.js';
import { NEGATIVE_STOCK_ERROR, isNegativeStockDeduction } from '../utils/stockValidation.js';
import { canExportCsv } from '../utils/granularPermissions.js';
import {
  PHENYLE_BRANDS,
  PHENYLE_STICKER_VARIANTS,
  PHENYLE_COMBO_STICKERS,
  PHENYLE_STANDARD_BATCH_PRESETS,
  getPhenyleVariantsByBrand,
  getPhenyleComboStickerByBrand,
  findPhenyleStickerBySku,
  isPhenyleStickerSku
} from '../data/phenyleStickerMaster.js';

const fmtNum = (v, dec = 2) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '0';
  const n = Number(v);
  const safeMax = Math.max(0, Math.min(20, Math.floor(Number(dec ?? 2) || 0)));
  if (safeMax === 0 || Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: Math.min(1, safeMax), maximumFractionDigits: safeMax });
};

const fmtGrams = (g) => {
  if (g === null || g === undefined || Number.isNaN(Number(g)) || Number(g) <= 0) return '—';
  const n = Number(g);
  if (n >= 1000) {
    return `${(n / 1000).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} kg (${Math.round(n).toLocaleString('en-IN')} g)`;
  }
  return `${n.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} g`;
};

const downloadCsv = (filename, rows) => {
  downloadCsvChunked(filename, rows);
};

// Strict Product-Line Closure Compatibility & Cap Pairing Registry (U-GODOWN-PACK)
// Domain Rule:
//  - 28 MM PCO Long Neck Cap + 28 MM Inner Cap -> PHENYLE 1L PET ONLY (Dual-Cap Closure System: 1:1 Outer + 1:1 Inner Plug)
//  - 28 MM Pull Push Cap Yellow -> DISHWASH LIQUID 500mL PET ONLY (1:1 Single Dispenser Closure)
//  - HDPE Cans (Matic 5L/2.5L/1L), Toilet Cleaner, Floor Cleaner -> Integrated Factory Lid (0 Loose 28mm Caps)
const CAP_SKU_METADATA = {
  '28 MM PCO Long Neck Cap': {
    productLine: 'PHENYLE',
    shortBadge: 'PHENYLE • Outer Cap',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    roleLabel: 'Phenyle Outer Screw Cap (1:1)',
    pairingHint: 'Pairs 1:1 with 28 MM Inner Cap on 1L Phenyle PET bottles'
  },
  '28 MM Inner Cap': {
    productLine: 'PHENYLE',
    shortBadge: 'PHENYLE • Inner Plug',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    roleLabel: 'Phenyle Inner Leak-Proof Plug (1:1)',
    pairingHint: 'Pairs 1:1 with 28 MM PCO Long Neck Cap on 1L Phenyle PET bottles'
  },
  '28 MM Pull Push Cap Yellow': {
    productLine: 'DISHWASH',
    shortBadge: 'DISHWASH • Pull-Push',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    roleLabel: 'Dishwash Pull-Push Dispenser Cap (1:1)',
    pairingHint: 'Dedicated exclusively to 500mL Dishwash Liquid PET bottles'
  }
};

const CLOSURE_SYSTEM_META = {
  PHENYL_DUAL_CAP: {
    label: 'Phenyle Dual-Cap (28mm PCO Long Neck + 28mm Inner Plug)',
    shortPill: 'PHENYL DUAL-CAP (PCO + INNER)',
    pillClass: 'bg-teal-50 text-teal-800 border-teal-200',
    desc: 'Requires BOTH 28 MM PCO Long Neck Cap (1:1 outer) + 28 MM Inner Cap (1:1 inner leak-proof plug).'
  },
  DISHWASH_PULL_PUSH: {
    label: 'Dishwash Dispenser (28mm Pull Push Cap Yellow)',
    shortPill: 'DISHWASH PULL-PUSH CAP',
    pillClass: 'bg-amber-50 text-amber-800 border-amber-300',
    desc: 'Uses 28 MM Pull Push Cap Yellow (1:1) exclusively for 500mL Dishwash Liquid PET bottles.'
  },
  INTEGRATED_LID: {
    label: 'Integrated Bottle Lid (0 Loose 28mm Caps)',
    shortPill: 'INTEGRATED LID • 0 LOOSE CAPS',
    pillClass: 'bg-slate-100 text-slate-700 border-slate-200',
    desc: 'HDPE Cans, Toilet Cleaner & Floor Cleaner bottles come with factory-matched lids — 0 Phenyl/Dishwash caps deducted.'
  },
  POUCH_HEAT_SEAL: {
    label: 'Heat-Sealed Pouch (No Cap Required)',
    shortPill: 'HEAT-SEALED POUCH',
    pillClass: 'bg-slate-100 text-slate-600 border-slate-200',
    desc: 'Laminated FFS detergent powder pouch — heat-sealed with no cap.'
  }
};

const inferClosureSystemFromKit = (kit) => {
  if (kit?.closureSystem && CLOSURE_SYSTEM_META[kit.closureSystem]) return kit.closureSystem;
  const fam = String(kit?.productFamily || kit?.product || '').toLowerCase();
  if (fam.includes('phenyl')) return 'PHENYL_DUAL_CAP';
  if (fam.includes('dishwash')) return 'DISHWASH_PULL_PUSH';
  if (fam.includes('powder') || fam.includes('pouch')) return 'POUCH_HEAT_SEAL';
  return 'INTEGRATED_LID';
};

// Master Packaging BOM Kit Definitions linking Finished Product SKUs & Pack Sizes to 174-SKU Register Ratios
// BUSINESS RULES:
//  1. Shrink Sleeves are strictly COMBO-ONLY (included ONLY when isComboSKU = true for Combo Offer Packs)
//  2. 28 MM PCO Long Neck Cap + 28 MM Inner Cap are strictly PHENYLE DUAL-CAP (both 1:1 on every Phenyle 1L PET bottle)
//  3. 28 MM Pull Push Cap Yellow is strictly DISHWASH LIQUID 500mL (1:1)
//  4. HDPE Matic Cans, Toilet Cleaner & Floor Cleaner bottles include integrated factory lids (0 loose 28mm caps)
export const DEFAULT_PACKAGING_BOM_KITS = [
  {
    id: 'BOM-NYG-PHENYL-1L',
    product: 'Nygra Disinfectant Phenyle — 1 L Standard Bottle (12 Bottles / Master Carton)',
    brand: 'NYGRA',
    productFamily: 'Disinfectant Phenyle',
    packSize: 1.0,
    packUnit: 'L',
    density: 1.0,
    unitsPerCarton: 12,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'PHENYL_DUAL_CAP',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (1000mL Phenyl PET 26g)',
        material: 'Bottle - 1000 ML Phenyl Pet 26g',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Phenyle Outer Screw Cap (1:1)',
        material: '28 MM PCO Long Neck Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'CLOSURE_INNER_CAP',
        role: 'Phenyle Inner Leak-Proof Plug (1:1)',
        material: '28 MM Inner Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Phenyle 1L Brand Sticker',
        material: 'Sticker - Nygra Phenyle Jasmine 1 Ltr',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (12×1L)',
        material: 'Outer Box - Phenyl Plain',
        perUnit: 1 / 12,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-NYG-PHENYL-1L-COMBO',
    product: 'Nygra Disinfectant Phenyle — Twin Pack Combo 1 L × 2 (6 Combo Sets / Box)',
    brand: 'NYGRA',
    productFamily: 'Disinfectant Phenyle (Combo Offer)',
    packSize: 1.0,
    packUnit: 'L',
    density: 1.0,
    unitsPerCarton: 12,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'PHENYL_DUAL_CAP',
    isComboSKU: true,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (1000mL Phenyl PET 26g)',
        material: 'Bottle - 1000 ML Phenyl Pet 26g',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Phenyle Outer Screw Cap (1:1)',
        material: '28 MM PCO Long Neck Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'CLOSURE_INNER_CAP',
        role: 'Phenyle Inner Leak-Proof Plug (1:1)',
        material: '28 MM Inner Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Phenyle 1L Brand Sticker',
        material: 'Sticker - Nygra Phenyle Jasmine 1 Ltr',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'SHRINK_SLEEVE',
        role: 'Combo Twin-Pack Binding Shrink Sleeve (1 per 2 Bottles)',
        material: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
        perUnit: 0.5,
        uom: 'KGS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (12×1L / 6 Combo Sets)',
        material: 'Outer Box - Phenyl Plain',
        perUnit: 1 / 12,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-NYG-DISH-500ML',
    product: 'Nygra Dishwash Liquid Gel — 500 mL Standard Bottle (24 Bottles / Master Carton)',
    brand: 'NYGRA',
    productFamily: 'Dishwash Liquid Gel',
    packSize: 0.5,
    packUnit: 'L',
    density: 1.08,
    unitsPerCarton: 24,
    labelRatio: 2,
    defaultBufferPct: 2,
    closureSystem: 'DISHWASH_PULL_PUSH',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 190MMX40MIC-DISHGELL',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (500mL Dishwash PET)',
        material: 'Bottle - 500 ML Dishwash ( Perinna,Nygra,Omos)',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Dishwash Pull-Push Dispenser Cap Yellow (1:1)',
        material: '28 MM Pull Push Cap Yellow',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Front & Back Stickers (2:1 Ratio)',
        material: 'Sticker - Nygra Dishwash Liquid 500Ml (New)',
        perUnit: 2,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (24×500mL)',
        material: 'Outer Box - Nygra Dishwash Liquid 500ml * 24',
        perUnit: 1 / 24,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-NYG-DISH-500ML-COMBO',
    product: 'Nygra Dishwash Gel — Combo 500 mL × 2 (Buy 1 Get 1 Offer • 12 Combo Sets / Box)',
    brand: 'NYGRA',
    productFamily: 'Dishwash Liquid Gel (Combo Offer)',
    packSize: 0.5,
    packUnit: 'L',
    density: 1.08,
    unitsPerCarton: 24,
    labelRatio: 2,
    defaultBufferPct: 2,
    closureSystem: 'DISHWASH_PULL_PUSH',
    isComboSKU: true,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 190MMX40MIC-DISHGELL',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (500mL Dishwash PET)',
        material: 'Bottle - 500 ML Dishwash ( Perinna,Nygra,Omos)',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Dishwash Pull-Push Dispenser Cap Yellow (1:1)',
        material: '28 MM Pull Push Cap Yellow',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Front & Back Stickers (2:1 Ratio)',
        material: 'Sticker - Nygra Dishwash Liquid 500Ml (New)',
        perUnit: 2,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'SHRINK_SLEEVE',
        role: 'Combo Offer Twin-Bind Shrink Sleeve (1 per 2 Bottles)',
        material: 'PVC HS FILM ROLLS 190MMX40MIC-DISHGELL',
        perUnit: 0.5,
        uom: 'KGS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (24×500mL / 12 Combo Sets)',
        material: 'Outer Box - Nygra Dishwash Liquid 500ml * 24',
        perUnit: 1 / 24,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-NYG-MATIC-2.5L',
    product: 'Nygra Plus Matic Liquid — 2.5 L / 2.5 KG Pack (6 Bottles / Master Carton)',
    brand: 'NYGRA',
    productFamily: 'Matic Liquid Detergent',
    packSize: 2.5,
    packUnit: 'L',
    density: 1.04,
    unitsPerCarton: 6,
    labelRatio: 2,
    defaultBufferPct: 2,
    closureSystem: 'INTEGRATED_LID',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 180MMX50MIC',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Container w/ Integrated Lid (2.5L HDPE)',
        material: 'Bottle - 5000 ML HDPE Fabric Long Pls (Nyg+,Rubz Lt,Omo',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'LABEL_STICKER',
        role: 'Front & Back Label Stickers (2:1 Ratio)',
        material: 'Sticker - Nygra Plus Matic Liquid 5 Ltr',
        perUnit: 2,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: '3-Ply Outer Master Carton (6 Units/Box)',
        material: 'Outer Box - Plain _Nygra Plus  3ply',
        perUnit: 1 / 6,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-NYG-MATIC-1L',
    product: 'Nygra Matic Liquid — 1 L Bottle (12 Bottles / 3-Ply Master Carton)',
    brand: 'NYGRA',
    productFamily: 'Matic Liquid Detergent',
    packSize: 1.0,
    packUnit: 'L',
    density: 1.04,
    unitsPerCarton: 12,
    labelRatio: 2,
    defaultBufferPct: 2,
    closureSystem: 'INTEGRATED_LID',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 180MMX50MIC',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Container w/ Integrated Lid (1000mL HDPE)',
        material: 'Bottle - 1000 ML HDPE Fabric Container - Milky White',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'LABEL_STICKER',
        role: 'Front & Back Label Stickers (2:1 Ratio)',
        material: 'Sticker - Nygra Matic Liquid 1 Ltr',
        perUnit: 2,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: '3-Ply Outer Master Carton (12×1L)',
        material: 'Outer Box - Nygra Matic Liquid 1ltrx12 3ply',
        perUnit: 1 / 12,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-NYG-MATIC-5L',
    product: 'Nygra Plus Matic Liquid — 5 KG Bottle (4 Bottles / 20 KG Outer Box)',
    brand: 'NYGRA',
    productFamily: 'Matic Liquid Detergent',
    packSize: 5.0,
    packUnit: 'KG',
    density: 1.0,
    unitsPerCarton: 4,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'INTEGRATED_LID',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 180MMX50MIC',
    defaultBottleSku: 'Bottle - 5ltr Mario 200g',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary 5Ltr Mario 200g Bottle w/ Integrated Lid (Nygra Plus Matic)',
        material: 'Bottle - 5ltr Mario 200g',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'LABEL_STICKER',
        role: '5L Front Brand Label Sticker (1:1 Ratio)',
        material: 'Sticker - Nygra Plus Matic Liquid 5 Ltr',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: '3-Ply Master Carton (4×5L)',
        material: 'Outer Box - Nygra Plus Matic Liquid) 5 L * 4',
        perUnit: 0.25,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-NYG-TOIL-500ML',
    product: 'Nygra Toilet Cleaner — 500 mL Angled Bottle (24 Bottles / Master Carton)',
    brand: 'NYGRA',
    productFamily: 'Toilet Cleaner',
    packSize: 0.5,
    packUnit: 'L',
    density: 1.12,
    unitsPerCarton: 24,
    labelRatio: 2,
    defaultBufferPct: 2,
    closureSystem: 'INTEGRATED_LID',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 160MMX50MIC',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary 500mL HDPE TLC Bottle w/ Matched Nozzle Cap',
        material: 'Bottle - 500 ML HDPE TLC Bottle',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'LABEL_STICKER',
        role: 'Front & Back Acid-Proof Stickers (2:1)',
        material: 'Sticker - Nygra Toilet Cleaner 500 Ml',
        perUnit: 2,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (24×500mL)',
        material: 'Outer Box - Nygra Toilet Cleaner) 500ml *24',
        perUnit: 1 / 24,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-NYG-POW-5KG',
    product: 'Nygra Detergent Powder — 5 KG Pouch (4 Pouches / Master PP Sack)',
    brand: 'NYGRA',
    productFamily: 'Detergent Powder',
    packSize: 5.0,
    packUnit: 'KG',
    density: 0.85,
    unitsPerCarton: 4,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'POUCH_HEAT_SEAL',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 180MMX50MIC',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary 5KG Laminated Pouch Film (55g/pouch)',
        material: 'Packing Pouch - Nygra Detergent 5kg(Kg)',
        perUnit: 0.055,
        uom: 'KGS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Master PP Woven Sack (4×5KG)',
        material: 'PP WOVEN SACKS - NYGRA 5KG',
        perUnit: 0.25,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-PER-PHENYL-1L',
    product: 'Perinna Disinfectant Phenyle — 1 L Standard Bottle (12 Bottles / Master Carton)',
    brand: 'PERINNA',
    productFamily: 'Disinfectant Phenyle',
    packSize: 1.0,
    packUnit: 'L',
    density: 1.0,
    unitsPerCarton: 12,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'PHENYL_DUAL_CAP',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (1000mL Phenyl PET 26g)',
        material: 'Bottle - 1000 ML Phenyl Pet 26g',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Phenyle Outer Screw Cap (1:1)',
        material: '28 MM PCO Long Neck Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'CLOSURE_INNER_CAP',
        role: 'Phenyle Inner Leak-Proof Plug (1:1)',
        material: '28 MM Inner Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Perinna Phenyle Jasmine 1L Sticker',
        material: 'Sticker - Perinna Phenyle Jasmine',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (12×1L)',
        material: 'Outer Box - Perinna Phenyle 1 L * 12',
        perUnit: 1 / 12,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-PER-PHENYL-1L-COMBO',
    product: 'Perinna Disinfectant Phenyle — Combo Pack 1 L × 2 (6 Combo Sets / Box)',
    brand: 'PERINNA',
    productFamily: 'Disinfectant Phenyle (Combo Offer)',
    packSize: 1.0,
    packUnit: 'L',
    density: 1.0,
    unitsPerCarton: 12,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'PHENYL_DUAL_CAP',
    isComboSKU: true,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (1000mL Phenyl PET 26g)',
        material: 'Bottle - 1000 ML Phenyl Pet 26g',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Phenyle Outer Screw Cap (1:1)',
        material: '28 MM PCO Long Neck Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'CLOSURE_INNER_CAP',
        role: 'Phenyle Inner Leak-Proof Plug (1:1)',
        material: '28 MM Inner Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Perinna Phenyle Jasmine 1L Sticker',
        material: 'Sticker - Perinna Phenyle Jasmine',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'SHRINK_SLEEVE',
        role: 'Combo Twin-Pack Binding Shrink Sleeve (1 per 2 Bottles)',
        material: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
        perUnit: 0.5,
        uom: 'KGS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (12×1L / 6 Combo Sets)',
        material: 'Outer Box - Perinna Phenyle 1 L * 12',
        perUnit: 1 / 12,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-PER-DISH-500ML-COMBO',
    product: 'Perinna Dishwash Vibgyor — Promo Combo 500 mL × 2 (12 Combo Sets / Box)',
    brand: 'PERINNA',
    productFamily: 'Dishwash Liquid Gel (Combo Offer)',
    packSize: 0.5,
    packUnit: 'L',
    density: 1.08,
    unitsPerCarton: 24,
    labelRatio: 2,
    defaultBufferPct: 2,
    closureSystem: 'DISHWASH_PULL_PUSH',
    isComboSKU: true,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 190MMX40MIC-DISHGELL',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (500mL Dishwash PET)',
        material: 'Bottle - 500 ML Dishwash ( Perinna,Nygra,Omos)',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Dishwash Pull-Push Cap Yellow (1:1)',
        material: '28 MM Pull Push Cap Yellow',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Perinna Dishwash Vibgyor Stickers (2:1)',
        material: 'Sticker - Perinna Dishwash -Bottle Vibgyor',
        perUnit: 2,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'SHRINK_SLEEVE',
        role: 'Combo Offer Twin-Bind Shrink Sleeve (1 per 2 Bottles)',
        material: 'PVC HS FILM ROLLS 190MMX40MIC-DISHGELL',
        perUnit: 0.5,
        uom: 'KGS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (24×500mL / 12 Combo Sets)',
        material: 'Outer Box -  Perinna Dishwash Liquid 500ml*24',
        perUnit: 1 / 24,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-PER-DISH-500ML',
    product: 'Perinna Dishwash Liquid Vibgyor — 500 mL Standard Bottle (24 Bottles / Box)',
    brand: 'PERINNA',
    productFamily: 'Dishwash Liquid Gel',
    packSize: 0.5,
    packUnit: 'L',
    density: 1.08,
    unitsPerCarton: 24,
    labelRatio: 2,
    defaultBufferPct: 2,
    closureSystem: 'DISHWASH_PULL_PUSH',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 190MMX40MIC-DISHGELL',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (500mL Dishwash PET)',
        material: 'Bottle - 500 ML Dishwash ( Perinna,Nygra,Omos)',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Dishwash Pull-Push Cap Yellow (1:1)',
        material: '28 MM Pull Push Cap Yellow',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Perinna Dishwash Vibgyor Stickers (2:1)',
        material: 'Sticker - Perinna Dishwash -Bottle Vibgyor',
        perUnit: 2,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (24×500mL)',
        material: 'Outer Box -  Perinna Dishwash Liquid 500ml*24',
        perUnit: 1 / 24,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-PER-MATIC-5L',
    product: 'Perinna Matic Liquid Vibgyor — 5 KG Bottle (4 Bottles / 20 KG Outer Box)',
    brand: 'PERINNA',
    productFamily: 'Matic Liquid Detergent',
    packSize: 5.0,
    packUnit: 'KG',
    density: 1.0,
    unitsPerCarton: 4,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'INTEGRATED_LID',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 180MMX50MIC',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary 5L Olive Bottle 260g w/ Integrated LID',
        material: 'Bottle - 5000 ML Olive Bottle 260 Gm with LID',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'LABEL_STICKER',
        role: 'Perinna Matic Vibgyor Label Sticker',
        material: 'Sticker - Perinna Matic Liquid- Vibgyor',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (4×5L)',
        material: 'Outer Box - Perinna Matic Liquid 5ltr x 4',
        perUnit: 0.25,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-PER-POW-4KG',
    product: 'Perinna Detergent Powder — 4 KG Pouch (6 Pouches / PP Woven Sack)',
    brand: 'PERINNA',
    productFamily: 'Detergent Powder',
    packSize: 4.0,
    packUnit: 'KG',
    density: 0.85,
    unitsPerCarton: 6,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'POUCH_HEAT_SEAL',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 180MMX50MIC',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: '4KG Laminated Pouch Film (48g/pouch)',
        material: 'Packing Pouch - Perinna Detergent Powder4kg',
        perUnit: 0.048,
        uom: 'KGS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Master PP Woven Sack (6×4KG)',
        material: 'PP WOVEN SACKS - Perinna 4kg',
        perUnit: 1 / 6,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-SHI-POW-2.5KG',
    product: 'Shilah Detergent Powder — 2.5 KG Pouch (10 Pouches / Master Sack)',
    brand: 'SHILAH',
    productFamily: 'Detergent Powder',
    packSize: 2.5,
    packUnit: 'KG',
    density: 0.85,
    unitsPerCarton: 10,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'POUCH_HEAT_SEAL',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 180MMX50MIC',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: '2.5KG Laminated Pouch Film (35g/pouch)',
        material: 'Pouch - Shilah Detergent Powder 2.5kg',
        perUnit: 0.035,
        uom: 'KGS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Master Woven Sack (10×2.5KG)',
        material: 'Sack - Shilah Detergent Powder 2.5kgx10',
        perUnit: 0.1,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-SHI-MATIC-5L',
    product: 'Shilah Matic Liquid Detergent — 5 KG Bottle (4 Bottles / 20 KG Outer Box)',
    brand: 'SHILAH',
    productFamily: 'Matic Liquid Detergent',
    packSize: 5.0,
    packUnit: 'KG',
    density: 1.0,
    unitsPerCarton: 4,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'INTEGRATED_LID',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 160MMX50MIC',
    defaultBottleSku: 'Bottle - 5000 ML HDPE IRIS  250GM',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary 5000 mL HDPE IRIS 250GM Bottle w/ Integrated Lid (Shilah Matic)',
        material: 'Bottle - 5000 ML HDPE IRIS  250GM',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'LABEL_STICKER',
        role: 'Shilah Matic 5KG Front Label Sticker',
        material: 'Sticker - Shila Matic Liquid 5 Kg',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (4×5L)',
        material: 'Outer Box - Shilah Matic Detergent  5L * 4',
        perUnit: 0.25,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-OMO-MATIC-5L',
    product: 'Omos Matic Liquid — 5 KG Bottle (4 Bottles / 20 KG Outer Box)',
    brand: 'OMOS',
    productFamily: 'Matic Liquid Detergent',
    packSize: 5.0,
    packUnit: 'KG',
    density: 1.0,
    unitsPerCarton: 4,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'INTEGRATED_LID',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 160MMX50MIC',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary 5L HDPE Can w/ Integrated Lid',
        material: 'Bottle - 5000 ML HDPE Fabric Long Pls (Nyg+,Rubz Lt,Omo',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'LABEL_STICKER',
        role: 'Omos Matic 5KG Label Sticker',
        material: 'Sticker - Omos Matic Liquid 5Kg',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (4×5L)',
        material: 'Outer Box - Omos Matic Liquid 5 L*4',
        perUnit: 0.25,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-OMO-FLOOR-500ML',
    product: 'Omos Floor Cleaner — 500 mL Bottle (24 Bottles / 3-Ply Master Carton)',
    brand: 'OMOS',
    productFamily: 'Floor Cleaner',
    packSize: 0.5,
    packUnit: 'L',
    density: 1.01,
    unitsPerCarton: 24,
    labelRatio: 2,
    defaultBufferPct: 2,
    closureSystem: 'INTEGRATED_LID',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 160MMX50MIC',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary 500mL HDPE Floor Cleaner Bottle w/ Matched Cap',
        material: 'Bottle - 500 ML HDPE- Floor Cleaner Omos',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'LABEL_STICKER',
        role: 'Omos Floor Cleaner 500mL Stickers (2:1)',
        material: 'Sticker - Omos Floor Cleaner Jasmine 500 Ml',
        perUnit: 2,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: '3-Ply Master Carton (24×500mL)',
        material: 'Outer Box - Omos Floor Cleaner 500ml*24 3 Ply',
        perUnit: 1 / 24,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-RUB-MATIC-5L',
    product: 'Rubizklean Liquid Detergent — 5 KG Bottle (4 Bottles / 20 KG Outer Box)',
    brand: 'RUBIZ / EEZY',
    productFamily: 'Matic Liquid Detergent',
    packSize: 5.0,
    packUnit: 'KG',
    density: 1.0,
    unitsPerCarton: 4,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'INTEGRATED_LID',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 180MMX50MIC',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary 5000mL HDPE IRIS 250g Can w/ Integrated Lid',
        material: 'Bottle - 5000 ML HDPE IRIS  250GM',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'LABEL_STICKER',
        role: 'RubizKlean 5KG Label Sticker',
        material: 'Sticker - RubizKlean Liquid Detergent 5KG',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (4×5L)',
        material: 'Outer Box - Rubizklean Liquid Detergent 5 Kg',
        perUnit: 0.25,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-RUB-DISH-500ML',
    product: 'Rubizklean Dishwash Gel — 500 mL PET Bottle (24 Bottles / Master Carton)',
    brand: 'RUBIZ / EEZY',
    productFamily: 'Dishwash Liquid Gel',
    packSize: 0.5,
    packUnit: 'L',
    density: 1.08,
    unitsPerCarton: 24,
    labelRatio: 2,
    defaultBufferPct: 2,
    closureSystem: 'DISHWASH_PULL_PUSH',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 190MMX40MIC-DISHGELL',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary 500mL PET 33g Rubiz Dishwash Bottle',
        material: 'Bottle - 500 ML Pet  33GM - Rubiz Dishwash',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Dishwash Pull-Push Cap Yellow (1:1)',
        material: '28 MM Pull Push Cap Yellow',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Rubizklean Dishwash Gel Stickers (2:1)',
        material: 'Sticker - Rubizklean Dish Wash Gel',
        perUnit: 2,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (24×500mL)',
        material: 'Outer Box - Rubiz Dish Wash 500*24',
        perUnit: 1 / 24,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-OMO-PHENYL-1L',
    product: 'Omos Disinfectant Phenyle — 1 L Standard Bottle (12 Bottles / Master Carton)',
    brand: 'OMOS',
    productFamily: 'Disinfectant Phenyle',
    packSize: 1.0,
    packUnit: 'L',
    density: 1.0,
    unitsPerCarton: 12,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'PHENYL_DUAL_CAP',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (1000mL Phenyl PET 26g)',
        material: 'Bottle - 1000 ML Phenyl Pet 26g',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Phenyle Outer Screw Cap (1:1)',
        material: '28 MM PCO Long Neck Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'CLOSURE_INNER_CAP',
        role: 'Phenyle Inner Leak-Proof Plug (1:1)',
        material: '28 MM Inner Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Omos Phenyle 1L Brand Sticker',
        material: 'Sticker - Omos Phenyle Jasmine 1 Ltr',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (12×1L)',
        material: 'Outer Box - Phenyl Plain',
        perUnit: 1 / 12,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-OMO-PHENYL-1L-COMBO',
    product: 'Omos Disinfectant Phenyle — Twin Pack Combo 1 L × 2 (6 Combo Sets / Box)',
    brand: 'OMOS',
    productFamily: 'Disinfectant Phenyle (Combo Offer)',
    packSize: 1.0,
    packUnit: 'L',
    density: 1.0,
    unitsPerCarton: 12,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'PHENYL_DUAL_CAP',
    isComboSKU: true,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (1000mL Phenyl PET 26g)',
        material: 'Bottle - 1000 ML Phenyl Pet 26g',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Phenyle Outer Screw Cap (1:1)',
        material: '28 MM PCO Long Neck Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'CLOSURE_INNER_CAP',
        role: 'Phenyle Inner Leak-Proof Plug (1:1)',
        material: '28 MM Inner Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Omos Phenyle 1L Brand Sticker',
        material: 'Sticker - Omos Phenyle Jasmine 1 Ltr',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'SHRINK_SLEEVE',
        role: 'Combo Twin-Pack Binding Shrink Sleeve (1 per 2 Bottles)',
        material: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
        perUnit: 0.5,
        uom: 'KGS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (12×1L / 6 Combo Sets)',
        material: 'Outer Box - Phenyl Plain',
        perUnit: 1 / 12,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-RUB-PHENYL-1L',
    product: 'Rubiz Disinfectant Phenyle — 1 L Standard Bottle (12 Bottles / Master Carton)',
    brand: 'RUBIZ / EEZY',
    productFamily: 'Disinfectant Phenyle',
    packSize: 1.0,
    packUnit: 'L',
    density: 1.0,
    unitsPerCarton: 12,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'PHENYL_DUAL_CAP',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (1000mL Phenyl PET 26g)',
        material: 'Bottle - 1000 ML Phenyl Pet 26g',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Phenyle Outer Screw Cap (1:1)',
        material: '28 MM PCO Long Neck Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'CLOSURE_INNER_CAP',
        role: 'Phenyle Inner Leak-Proof Plug (1:1)',
        material: '28 MM Inner Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Rubiz Phenyle 1L Brand Sticker',
        material: 'Sticker - Rubiz Phenyle Jasmine',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (12×1L)',
        material: 'Outer Box Rubizklean Phenyle 1ltr *12',
        perUnit: 1 / 12,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-RUB-PHENYL-1L-COMBO',
    product: 'Rubiz Disinfectant Phenyle — Twin Pack Combo 1 L × 2 (6 Combo Sets / Box)',
    brand: 'RUBIZ / EEZY',
    productFamily: 'Disinfectant Phenyle (Combo Offer)',
    packSize: 1.0,
    packUnit: 'L',
    density: 1.0,
    unitsPerCarton: 12,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'PHENYL_DUAL_CAP',
    isComboSKU: true,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (1000mL Phenyl PET 26g)',
        material: 'Bottle - 1000 ML Phenyl Pet 26g',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Phenyle Outer Screw Cap (1:1)',
        material: '28 MM PCO Long Neck Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'CLOSURE_INNER_CAP',
        role: 'Phenyle Inner Leak-Proof Plug (1:1)',
        material: '28 MM Inner Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Rubiz Phenyle 1L Brand Sticker',
        material: 'Sticker - Rubiz Phenyle Jasmine',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'SHRINK_SLEEVE',
        role: 'Combo Twin-Pack Binding Shrink Sleeve (1 per 2 Bottles)',
        material: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
        perUnit: 0.5,
        uom: 'KGS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (12×1L / 6 Combo Sets)',
        material: 'Outer Box Rubizklean Phenyle 1ltr *12',
        perUnit: 1 / 12,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-SPX-PHENYL-1L',
    product: 'Spotex Disinfectant Phenyle — 1 L Standard Bottle (12 Bottles / Master Carton)',
    brand: 'SPOTEX',
    productFamily: 'Disinfectant Phenyle',
    packSize: 1.0,
    packUnit: 'L',
    density: 1.0,
    unitsPerCarton: 12,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'PHENYL_DUAL_CAP',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (1000mL Phenyl PET 26g)',
        material: 'Bottle - 1000 ML Phenyl Pet 26g',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Phenyle Outer Screw Cap (1:1)',
        material: '28 MM PCO Long Neck Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'CLOSURE_INNER_CAP',
        role: 'Phenyle Inner Leak-Proof Plug (1:1)',
        material: '28 MM Inner Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Spotex Phenyle 1L Brand Sticker',
        material: 'Sticker - Spotex Phenyle 1Ltr Lemon Grass',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (12×1L)',
        material: 'Outer Box - Phenyl Plain',
        perUnit: 1 / 12,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-SPX-PHENYL-1L-COMBO',
    product: 'Spotex Disinfectant Phenyle — Twin Pack Combo 1 L × 2 (6 Combo Sets / Box)',
    brand: 'SPOTEX',
    productFamily: 'Disinfectant Phenyle (Combo Offer)',
    packSize: 1.0,
    packUnit: 'L',
    density: 1.0,
    unitsPerCarton: 12,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'PHENYL_DUAL_CAP',
    isComboSKU: true,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (1000mL Phenyl PET 26g)',
        material: 'Bottle - 1000 ML Phenyl Pet 26g',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Phenyle Outer Screw Cap (1:1)',
        material: '28 MM PCO Long Neck Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'CLOSURE_INNER_CAP',
        role: 'Phenyle Inner Leak-Proof Plug (1:1)',
        material: '28 MM Inner Cap',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Spotex Phenyle 1L Brand Sticker',
        material: 'Sticker - Spotex Phenyle 1Ltr Lemon Grass',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'SHRINK_SLEEVE',
        role: 'Combo Twin-Pack Binding Shrink Sleeve (1 per 2 Bottles)',
        material: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
        perUnit: 0.5,
        uom: 'KGS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: 'Outer Master Carton (12×1L / 6 Combo Sets)',
        material: 'Outer Box - Phenyl Plain',
        perUnit: 1 / 12,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  },
  {
    id: 'BOM-OMO-DISH-500ML',
    product: 'Omos Dishwash Liquid Gel — 500 mL Standard Bottle (24 Bottles / 3-Ply Master Carton)',
    brand: 'OMOS',
    productFamily: 'Dishwash Liquid Gel',
    packSize: 0.5,
    packUnit: 'L',
    density: 1.08,
    unitsPerCarton: 24,
    labelRatio: 2,
    defaultBufferPct: 2,
    closureSystem: 'DISHWASH_PULL_PUSH',
    isComboSKU: false,
    comboBundleSize: 2,
    comboSleeveSku: 'PVC HS FILM ROLLS 190MMX40MIC-DISHGELL',
    components: [
      {
        type: 'PRIMARY_CONTAINER',
        role: 'Primary Bottle (500mL Dishwash PET)',
        material: 'Bottle - 500 ML Dishwash ( Perinna,Nygra,Omos)',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: false
      },
      {
        type: 'CLOSURE_CAP',
        role: 'Dishwash Pull-Push Dispenser Cap Yellow (1:1)',
        material: '28 MM Pull Push Cap Yellow',
        perUnit: 1,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'LABEL_STICKER',
        role: 'Omos Dishwash 500mL Stickers (2:1)',
        material: 'Sticker - Omos Dishwash 500 Ml',
        perUnit: 2,
        uom: 'NOS',
        applyBuffer: true
      },
      {
        type: 'OUTER_CARTON',
        role: '3-Ply Outer Master Carton (24×500mL)',
        material: 'Outer Box - Omos Dishwash 500ml*24 3Ply',
        perUnit: 1 / 24,
        uom: 'NOS',
        applyBuffer: false
      }
    ]
  }
];

const PACKING_PRODUCTION_LINES = [
  'Line #1: High-Speed Rotary Liquid Filling & Labeling (500mL / 1L / 2.5L)',
  'Line #2: Heavy-Duty 5L HDPE Can Filling & Shrink Sealing Line',
  'Line #3: Corrosive Acid & Disinfectant Bottling Line (TLC / Phenyle)',
  'Line #4: FFS Automatic Detergent Powder Pouch & Woven Sack Line'
];

// Domain Policy: Bottles & Outer Boxes are NOT managed in the Packing Materials Inventory & Weight-Based BOM Dispensing Suite.
// Only Weight-Dispensed Packaging Categories (Caps, Stickers, Sleeves, Pouches & Sacks) are included.
const EXCLUDED_PACK_CATEGORIES = new Set(['Bottles', 'Outer Boxes']);
const ACTIVE_PACK_CATEGORIES = ['Caps', 'Stickers', 'Sleeves', 'Pouches & Sacks'];

const isBottleOrOuterBoxSku = (skuName = '', category = '') => {
  if (category && EXCLUDED_PACK_CATEGORIES.has(category)) return true;
  const s = String(skuName || '').trim().toLowerCase();
  if (!s) return false;
  if (s.startsWith('bottle -') || s.startsWith('bottle ') || s.startsWith('outer box')) return true;
  const matched = PK_ITEMS_FULL.find((it) => it.n.toLowerCase() === s);
  return matched ? EXCLUDED_PACK_CATEGORIES.has(matched.c) : false;
};

const sanitizeKitWithoutBottlesAndBoxes = (kit) => {
  const bottleComp = (kit.components || []).find(
    (c) =>
      c.type === 'PRIMARY_CONTAINER' &&
      String(c.material || '').toLowerCase().startsWith('bottle')
  );
  const boxComps = (kit.components || []).filter(
    (c) =>
      c.type === 'OUTER_CARTON' &&
      String(c.material || '').toLowerCase().startsWith('outer box')
  );
  const existingMasterBoxes =
    Array.isArray(kit.masterOuterBoxes) && kit.masterOuterBoxes.length > 0
      ? kit.masterOuterBoxes
      : boxComps.map((b, idx) => ({
          id: `BOX-${idx + 1}`,
          material: b.material,
          boxStyle: String(b.material || '').toLowerCase().includes('plain')
            ? 'PLAIN_BOX'
            : 'PRINTED_BOX',
          role: b.role || `Outer Master Carton (${kit.unitsPerCarton || 12} Units/Box)`,
          unitsPerCarton: Math.max(1, Number(b.unitsPerCarton || kit.unitsPerCarton || 12)),
          allocationPct: Math.max(
            1,
            Number(b.allocationPct ?? (boxComps.length > 1 ? +(100 / boxComps.length).toFixed(1) : 100))
          ),
          applyBuffer: Boolean(b.applyBuffer)
        }));
  return {
    ...kit,
    defaultBottleSku: kit.defaultBottleSku || bottleComp?.material || '',
    masterOuterBoxes: existingMasterBoxes,
    damageBufferPct: kit.damageBufferPct ?? kit.defaultBufferPct ?? 2,
    sampleDiffPct: kit.sampleDiffPct ?? 1,
    sampleFixedQty: kit.sampleFixedQty ?? 0,
    components: (kit.components || []).filter(
      (c) => !isBottleOrOuterBoxSku(c.material, c.category)
    )
  };
};

export function PackingMaterialsInventoryView({
  godownOps = [],
  grns = [],
  factoryBatches = [],
  stockThresholds = [],
  packingUnitWeights = [],
  packingCatalog = [],
  packagingBomKits = [],
  productMasterProfiles = [],
  productionFormulas = [],
  productionBatchesV2 = [],
  productionVouchers = [],
  packingJournals = [],
  extraMaterialIssues = [],
  chemicalCatalog = [],
  fgCatalog = [],
  onSaveStockThreshold,
  onSavePackingUnitWeight,
  onBulkSavePackingUnitWeights,
  onDeletePackingUnitWeight,
  currentUser,
  activeSubTab: externalSubTab,
  onSubTabChange,
  onAddGodownOp,
  onBatchIssuePacking,
  onDeleteGodownOp,
  onCreateGrn,
  onQcGrn,
  onRefresh,
  onNavigateNav = null,
  focusContext = null,
  onClearFocus = null
}) {
  const [internalTab, setInternalTab] = useState('register');
  const activeTab = externalSubTab || internalTab;

  const setActiveTab = (tabId) => {
    setInternalTab(tabId);
    if (onSubTabChange) {
      onSubTabChange(tabId);
    }
  };

  // Merge persisted SQLite Packaging BOM Kits on top of all DEFAULT_PACKAGING_BOM_KITS
  // so saving 1 kit in SQLite NEVER hides the remaining master brand/category kits!
  const mergeDefaultAndDbBomKits = (dbKits) => {
    const defaults = DEFAULT_PACKAGING_BOM_KITS.map(sanitizeKitWithoutBottlesAndBoxes);
    if (!Array.isArray(dbKits) || dbKits.length === 0) return defaults;
    const dbById = new Map();
    const customDbKits = [];
    const defaultIds = new Set(defaults.map((k) => k.id));
    dbKits.forEach((raw) => {
      if (!raw?.id) return;
      const clean = sanitizeKitWithoutBottlesAndBoxes(raw);
      dbById.set(clean.id, clean);
      if (!defaultIds.has(clean.id)) {
        customDbKits.push(clean);
      }
    });
    const mergedDefaults = defaults.map((defKit) => dbById.get(defKit.id) || defKit);
    return [...customDbKits, ...mergedDefaults];
  };

  // Database-backed Packaging BOM Kits (zero localStorage — syncs across all computers & browsers!)
  const [bomKits, setBomKits] = useState(() => mergeDefaultAndDbBomKits(packagingBomKits));

  // Sync bomKits whenever DB packagingBomKits updates from server or SSE cross-computer event
  useEffect(() => {
    setBomKits(mergeDefaultAndDbBomKits(packagingBomKits));
  }, [packagingBomKits]);

  const persistKitToDb = async (kitObj) => {
    if (!kitObj?.id) return { ok: false, error: 'Missing kit ID' };
    try {
      const res = await apiFetch(`/api/packaging-bom-kits/${encodeURIComponent(kitObj.id)}`, {
        method: 'PUT',
        body: {
          kit: kitObj,
          updated_by: currentUser?.full_name || 'Packing Team',
          updated_role: currentUser?.role_title || 'Packing Materials Manager',
          user_id: currentUser?.id || 'USR-16'
        }
      });
      return { ok: Boolean(res?.success !== false), res };
    } catch (err) {
      console.warn('[Packaging Journal Studio DB Sync Error]:', err?.message);
      return { ok: false, error: err?.message || 'Database sync failed' };
    }
  };

  // Cross-Module Canonical Smart Graph (links Packing Materials <-> Brand Master <-> Production Formulas <-> Active Batches)
  const canonicalInv = useMemo(
    () =>
      computeCanonicalInventory({
        chemicalCatalog,
        packingCatalog,
        fgCatalog,
        godownOps
      }),
    [chemicalCatalog, packingCatalog, fgCatalog, godownOps]
  );

  const smartGraph = useMemo(
    () =>
      buildErpSmartGraph({
        productMasterProfiles,
        productionFormulas,
        productionBatchesV2,
        inventory: canonicalInv
      }),
    [productMasterProfiles, productionFormulas, productionBatchesV2, canonicalInv]
  );

  // Quick Rate Edit state for Packing SKU -> live BOM cost cascade
  const [rateEditModal, setRateEditModal] = useState({ open: false, sku: null, rate: 0, saving: false });

  const handleSavePackingRate = async () => {
    if (!rateEditModal.sku) return;
    setRateEditModal((p) => ({ ...p, saving: true }));
    try {
      const targetId = rateEditModal.sku.catalogId || encodeURIComponent(rateEditModal.sku.n);
      const res = await apiFetch(`/api/packing-catalog/${targetId}`, {
        method: 'PUT',
        body: { unit_price: Math.max(0, Number(rateEditModal.rate || 0)) }
      });
      const casc =
        res?.cascade && (res.cascade.updatedFormulas > 0 || res.cascade.updatedProfiles > 0)
          ? ` — auto-recalculated costs across ${res.cascade.updatedFormulas} Formula(s) & ${res.cascade.updatedProfiles} Master Product(s)!`
          : '!';
      setRateEditModal({ open: false, sku: null, rate: 0, saving: false });
      setBannerMsg(`✅ Updated "${rateEditModal.sku.n}" rate to ₹${Number(rateEditModal.rate).toFixed(2)}${casc}`);
      setTimeout(() => setBannerMsg(''), 6000);
      if (onRefresh) await onRefresh();
    } catch (err) {
      setBannerMsg(`⚠️ Rate update failed: ${err.message}`);
      setRateEditModal((p) => ({ ...p, saving: false }));
    }
  };

  // Build Fast Lookup Map of Saved Unit Weights (from SQLite backend)
  const unitWeightMap = useMemo(() => {
    const map = new Map();
    (packingUnitWeights || []).forEach((w) => {
      if (w?.sku_name) {
        map.set(w.sku_name.toLowerCase(), w);
      }
    });
    return map;
  }, [packingUnitWeights]);

  // Register & Daybook Filters
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Handle cross-module deep-link focus (e.g. from Production & Formulas or Brand & Product Master)
  useEffect(() => {
    if (!focusContext) return;
    if (focusContext.search) {
      setInternalTab('register');
      setCategoryFilter('All');
      setBrandFilter('ALL');
      setStatusFilter('All');
      setSearchQuery(focusContext.search);
    }
    if (onClearFocus) onClearFocus();
  }, [focusContext]);
  const [dbViewSection, setDbViewSection] = useState('all'); // 'all' | 'in' | 'out'
  const [daybookLedgerOpen, setDaybookLedgerOpen] = useState(false);
  const [daybookExtraIssuedOpen, setDaybookExtraIssuedOpen] = useState(false);

  const packExtraIssuedCount = useMemo(
    () => (extraMaterialIssues || []).filter((e) => e.module_type === 'packing').length,
    [extraMaterialIssues]
  );

  useEffect(() => {
    if (activeTab === 'extra-issued') {
      setDaybookLedgerOpen(false);
      setDaybookExtraIssuedOpen(true);
    }
  }, [activeTab]);
  const [dbDateFrom, setDbDateFrom] = useState('');
  const [dbDateTo, setDbDateTo] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');
  const [thresholdModalItem, setThresholdModalItem] = useState(null);

  // =========================================================================
  // UNIT WEIGHT MASTER VIEW & QUICK CALIBRATION DRAWER STATE
  // =========================================================================
  const [weightCatFilter, setWeightCatFilter] = useState('WEIGHT_DISPENSED'); // 'WEIGHT_DISPENSED' | 'Caps' | 'Sleeves' | 'Stickers' | 'Pouches & Sacks' | 'Bottles' | 'Outer Boxes' | 'All'
  const [weightConfigFilter, setWeightConfigFilter] = useState('ALL'); // 'ALL' | 'UNSET' | 'CALIBRATED'
  const [weightSearchQuery, setWeightSearchQuery] = useState('');
  const [inlineWeightDrafts, setInlineWeightDrafts] = useState({});
  const [savingWeightSku, setSavingWeightSku] = useState('');
  const [isBulkSavingWeights, setIsBulkSavingWeights] = useState(false);

  // Quick-Edit Unit Weight Drawer (opens from Calculator "Edit Unit Weight" or Unit Weight Master)
  const [weightDrawer, setWeightDrawer] = useState({
    open: false,
    skuName: '',
    category: 'Caps',
    sheetWeightGrams: '',
    stickersPerSheet: '4',
    unitWeightGrams: '',
    tareWeightGrams: '0',
    sampleCount: '100',
    sampleTotalGrams: '',
    mode: 'direct', // 'sheet' | 'direct' | 'sample'
    notes: '',
    returnToCalc: false
  });

  // =========================================================================
  // SMART "PACKING MATERIALS FOR A BATCH" ENGINE STATE
  // =========================================================================
  const [calcBrand, setCalcBrand] = useState('ALL');
  const [selectedKitId, setSelectedKitId] = useState('BOM-PER-PHENYL-1L-COMBO');
  const [planningInputMode, setPlanningInputMode] = useState('BULK'); // 'BULK' | 'UNITS' | 'CARTONS' | 'COMBO_SETS'
  const [targetOutputCount, setTargetOutputCount] = useState(500); // Used when planningInputMode is 'UNITS' | 'CARTONS' | 'COMBO_SETS'
  const [batchInputQty, setBatchInputQty] = useState(1000);
  const [batchInputUnit, setBatchInputUnit] = useState('KG');
  const [customDensity, setCustomDensity] = useState(1.0);
  const [overridePackSize, setOverridePackSize] = useState(1.0);
  const [overrideUnitsPerCarton, setOverrideUnitsPerCarton] = useState(12);
  const [overrideLabelRatio, setOverrideLabelRatio] = useState(1);
  const [wastageBufferPct, setWastageBufferPct] = useState(0);
  const [applyBufferToAll, setApplyBufferToAll] = useState(false);
  // Native Phenyle Multi-Fragrance Explosion Strategy ('DRUM_200KG' | 'ASSORTED_4' | 'SINGLE' | 'CUSTOM_MIX')
  const [phenyleFragranceStrategy, setPhenyleFragranceStrategy] = useState('DRUM_200KG');
  // Standard Factory 200 KG Flavour Drums (1,000 KG = 5×200 KG → 200 Nos Sticker per Flavour + 500 Nos Combo Sticker)
  const [phenyleFlavourDrums, setPhenyleFlavourDrums] = useState({
    JAS: 200,
    ROS: 200,
    LMG: 200,
    LAV: 200,
    LEM: 200
  });
  const [selectedPhenyleSingleSku, setSelectedPhenyleSingleSku] = useState('Sticker - Perinna Phenyle Jasmine');
  const [customFragranceShares, setCustomFragranceShares] = useState({});
  // Phenyle Combo Offer Sticker (1 per 2 Bottles = 500 Nos for 1,000-Bottle Batch)
  const [includeComboSticker, setIncludeComboSticker] = useState(true);
  const [selectedComboStickerSku, setSelectedComboStickerSku] = useState('sticker -perinna phenyel combo 1Ltr');
  // Smart Capacity Analyzer & Scale Mode Toggles
  const [showCapacityAnalyzer, setShowCapacityAnalyzer] = useState(true);
  const [showLegacyDrumPlanner, setShowLegacyDrumPlanner] = useState(false);
  const [scaleDisplayMode, setScaleDisplayMode] = useState('NET'); // 'NET' | 'GROSS'
  // Smart Multi-Pack Tank Split Mode (Split 1 Bulk Tank across Standard + Combo or Multiple Pack Sizes)
  const [isMultiPackSplit, setIsMultiPackSplit] = useState(false);
  const [splitRuns, setSplitRuns] = useState([
    {
      id: 'SPL-1',
      kitId: 'BOM-NYG-PHENYL-1L',
      pct: 60,
      isCombo: false,
      comboBundleSize: 2,
      sleeveSku: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl'
    },
    {
      id: 'SPL-2',
      kitId: 'BOM-NYG-PHENYL-1L-COMBO',
      pct: 40,
      isCombo: true,
      comboBundleSize: 2,
      sleeveSku: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl'
    }
  ]);
  // Live Inline SKU Variant Overrides (e.g. Swap Phenyle Jasmine Sticker -> Rose / Lavender / Lemon Grass)
  const [skuOverrides, setSkuOverrides] = useState({});
  const [editingSwapRowKey, setEditingSwapRowKey] = useState('');
  const [picklistPrintModalOpen, setPicklistPrintModalOpen] = useState(false);
  // Brand-Based Single & Combo Batch Sticker Selection Modal State
  const [phenyleStickerModal, setPhenyleStickerModal] = useState({
    open: false,
    brand: 'PERINNA',
    mode: 'COMBO'
  });
  // Strict Combo-Only Shrink Sleeve & Combo Sticker Control State
  const [isComboBatch, setIsComboBatch] = useState(true);
  const [comboBundleSize, setComboBundleSize] = useState(2);
  const [selectedComboSleeveSku, setSelectedComboSleeveSku] = useState('PVC HS FILM ROLLS 210MMX30MIC-Phenyl');
  const [useScaleVerifiedQty, setUseScaleVerifiedQty] = useState(true);
  const [batchRefId, setBatchRefId] = useState(`BWO-2026-${Math.floor(1140 + Math.random() * 850)}`);
  const [selectedLine, setSelectedLine] = useState(PACKING_PRODUCTION_LINES[2]);
  const [actualScaleReadings, setActualScaleReadings] = useState({});
  const [adminOverrideAuthorized, setAdminOverrideAuthorized] = useState(false);
  const [adminOverrideReason, setAdminOverrideReason] = useState('');
  const [isIssuingBatch, setIsIssuingBatch] = useState(false);
  const [lastIssuedPicklist, setLastIssuedPicklist] = useState(null);

  // BOM Kit Definitions Filter & Editor Modal
  const [kitBrandFilter, setKitBrandFilter] = useState('ALL');
  const [kitTypeFilter, setKitTypeFilter] = useState('ALL'); // 'ALL' | 'STANDARD' | 'COMBO'
  const [kitSearchQuery, setKitSearchQuery] = useState('');
  const [kitEditorModal, setKitEditorModal] = useState({
    open: false,
    isEdit: false,
    id: '',
    product: '',
    brand: 'NYGRA',
    productFamily: 'Disinfectant Phenyle',
    packSize: 1.0,
    packUnit: 'L',
    density: 1.0,
    unitsPerCarton: 12,
    labelRatio: 1,
    defaultBufferPct: 2,
    closureSystem: 'PHENYL_DUAL_CAP',
    // 2. Separate Outer Cap & Inner Leak-Proof Plug fields
    includeOuterCap: true,
    outerCapSku: '28 MM PCO Long Neck Cap',
    outerCapPerUnit: 1,
    outerCapRole: 'Phenyle Outer Screw Cap (1:1)',
    outerCapApplyBuffer: true,
    includeInnerCap: true,
    innerCapSku: '28 MM Inner Cap',
    innerCapPerUnit: 1,
    innerCapRole: 'Phenyle Inner Leak-Proof Plug (1:1)',
    innerCapApplyBuffer: true,
    // 1. Multi-Sticker Variants & Types
    labelEntries: [
      {
        id: 'LBL-1',
        material: 'Sticker - Nygra Phenyle Jasmine 1 Ltr',
        variantType: 'FLAVOUR_VARIANT',
        role: 'Phenyle 1L Flavour Sticker (Jasmine)',
        perUnit: 1,
        sharePct: 100,
        applyBuffer: true
      }
    ],
    stickerSearchFilter: '',
    // 4. Combo Shrink Sleeves (Multi-Sleeve Types & Quantities)
    isComboSKU: false,
    comboBundleSize: 2,
    sleeveEntries: [
      {
        id: 'SLV-1',
        material: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
        sleeveType: 'TWIN_BIND',
        role: 'Combo Twin-Pack Binding Shrink Sleeve (1 per 2 Bottles)',
        bundleSize: 2,
        qtyPerBundle: 1,
        allocationPct: 100,
        applyBuffer: true
      }
    ],
    // 3. Outer Boxes / Master Cartons (Multi-Box Types: Plain + Printed)
    cartonEntries: [
      {
        id: 'BOX-1',
        material: 'Outer Box - Phenyl Plain',
        boxStyle: 'PLAIN_BOX',
        role: 'Outer Master Carton (12×1L)',
        unitsPerCarton: 12,
        allocationPct: 100,
        applyBuffer: false
      }
    ],
    primarySku: 'Bottle - 1000 ML Phenyl Pet 26g',
    labelSku: 'Sticker - Nygra Phenyle Jasmine 1 Ltr',
    sleeveSku: 'NONE',
    sleevePerUnit: 0.5,
    cartonSku: 'Outer Box - Phenyl Plain'
  });

  const thresholdPerms = useMemo(() => getUserThresholdPermissions(currentUser), [currentUser]);
  const canEditPkLimits = thresholdPerms.canEditCategory('pk');

  // Modals & Smart Search (Default to Weight-Dispensed Cap SKU; Bottles & Outer Boxes excluded)
  const [modalCatFilter, setModalCatFilter] = useState('All');
  const [modalSearch, setModalSearch] = useState('');
  const [entryModal, setEntryModal] = useState({
    open: false,
    d: new Date().toISOString().slice(0, 10),
    i: '28 MM PCO Long Neck Cap',
    tp: 'in',
    q: '',
    p: 'Crown Closures & Caps India',
    r: 'DC-2026-7841',
    targetProduct: 'Perinna Disinfectant Phenyle — 1 L × 2 Combo',
    notes: '',
    error: ''
  });

  const [grnModal, setGrnModal] = useState({
    open: false,
    po_no: 'PO-PACK-2026-305',
    supplier_name: 'Crown Closures & Caps India',
    item_name: '28 MM PCO Long Neck Cap',
    received_qty: 10000,
    uom: 'NOS'
  });

  const [ledgerModal, setLedgerModal] = useState({
    open: false,
    itemName: ''
  });

  const notify = (msg) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(''), 6000);
  };

  // Detect brand tag from packaging item name
  const detectBrand = (name = '') => {
    const lower = name.toLowerCase();
    if (lower.includes('nygra')) return 'NYGRA';
    if (lower.includes('perinna')) return 'PERINNA';
    if (lower.includes('shilah') || lower.includes('shila')) return 'SHILAH';
    if (lower.includes('omos') || lower.includes('smile')) return 'OMOS';
    if (lower.includes('spotex')) return 'SPOTEX';
    if (lower.includes('rubiz') || lower.includes('eezy') || lower.includes('nikshan')) return 'RUBIZ / EEZY';
    return 'COMMON / MULTI-BRAND';
  };

  // Compute live Weight-Dispensed Packing Materials Inventory (Caps, Stickers, Sleeves, Pouches & Sacks — Bottles & Outer Boxes Excluded)
  // All 20 Bottle SKUs with live stock for Brand-Specific Batch Component Selector & Master BOM Editor
  const allBottleItems = useMemo(() => {
    const bMap = new Map();
    PK_ITEMS_FULL.forEach((it) => {
      if (it.c === 'Bottles') {
        bMap.set(it.n, {
          ...it,
          brandTag: detectBrand(it.n),
          in: 0,
          out: 0,
          stock: Number(it.o || 0)
        });
      }
    });
    const pkTxAll = [...PK_DAYBOOK, ...godownOps.filter((op) => op.k === 'tx' && op.m === 'pk')];
    pkTxAll.forEach((op) => {
      const existing = bMap.get(op.i);
      if (existing) {
        existing.in += Number(op.n || 0);
        existing.out += Number(op.o || 0);
        existing.stock = Math.max(0, Number(existing.o || 0) + existing.in - existing.out);
      }
    });
    return [...bMap.values()];
  }, [godownOps]);

  // All 39 Outer Box / Master Carton SKUs with live stock for Master BOM Editor & Batch Simulator
  const allOuterBoxItems = useMemo(() => {
    const boxMap = new Map();
    PK_ITEMS_FULL.forEach((it) => {
      if (it.c === 'Outer Boxes') {
        boxMap.set(it.n, {
          ...it,
          brandTag: detectBrand(it.n),
          in: 0,
          out: 0,
          stock: Number(it.o || 0)
        });
      }
    });
    const pkTxAll = [...PK_DAYBOOK, ...godownOps.filter((op) => op.k === 'tx' && op.m === 'pk')];
    pkTxAll.forEach((op) => {
      const existing = boxMap.get(op.i);
      if (existing) {
        existing.in += Number(op.n || 0);
        existing.out += Number(op.o || 0);
        existing.stock = Math.max(0, Number(existing.o || 0) + existing.in - existing.out);
      }
    });
    return [...boxMap.values()];
  }, [godownOps]);

  const packData = useMemo(() => {
    const itemMap = new Map();
    const lowerToKey = new Map();
    const setPackItem = (name, obj) => {
      itemMap.set(name, obj);
      lowerToKey.set(String(name || '').trim().toLowerCase(), name);
    };

    PK_ITEMS_FULL.forEach((it) => {
      if (isBottleOrOuterBoxSku(it.n, it.c)) return;
      setPackItem(it.n, {
        ...it,
        brandTag: detectBrand(it.n),
        in: 0,
        out: 0
      });
    });

    // Ensure all 25 Phenyle Flavour Stickers (5 Brands × 5 Flavours incl. Lemon) & 5 Brand Phenyle Combo Stickers exist in itemMap
    PHENYLE_STICKER_VARIANTS.forEach((v) => {
      if (!lowerToKey.has(String(v.skuName || '').trim().toLowerCase())) {
        setPackItem(v.skuName, {
          n: v.skuName,
          c: 'Stickers',
          u: 'NOS',
          o: staticOpening(v.defaultOpeningStock || 4800),
          brandTag: detectBrand(v.skuName),
          in: 0,
          out: 0
        });
      }
    });
    Object.values(PHENYLE_COMBO_STICKERS).forEach((cs) => {
      if (!lowerToKey.has(String(cs.skuName || '').trim().toLowerCase())) {
        setPackItem(cs.skuName, {
          n: cs.skuName,
          c: 'Stickers',
          u: 'NOS',
          o: staticOpening(cs.defaultOpeningStock || 8500),
          brandTag: detectBrand(cs.skuName),
          in: 0,
          out: 0
        });
      }
    });

    // Overlay live DB packingCatalog (respecting active updates & soft-delete tombstones)
    (packingCatalog || []).forEach((pc) => {
      const name = String(pc.name || '').trim();
      if (!name) return;
      const lower = name.toLowerCase();
      const existingKey = lowerToKey.get(lower);
      if (Number(pc.is_active) === 0) {
        if (existingKey) {
          itemMap.delete(existingKey);
          lowerToKey.delete(lower);
        }
        return;
      }
      if (isBottleOrOuterBoxSku(name, pc.category)) return;
      if (existingKey) {
        const cur = itemMap.get(existingKey);
        itemMap.set(existingKey, {
          ...cur,
          c: pc.category || cur.c,
          u: pc.uom || cur.u,
          o: pc.opening_stock !== undefined && pc.opening_stock !== null ? Number(pc.opening_stock) : cur.o
        });
      } else {
        setPackItem(name, {
          n: name,
          c: pc.category || 'Stickers',
          u: pc.uom || 'NOS',
          o: Number(pc.opening_stock || 0),
          brandTag: detectBrand(name),
          in: 0,
          out: 0
        });
      }
    });

    // Keep ALL live packing transactions (including Bottles & Outer Boxes from Packing Journals) visible in Daybook
    const userTx = godownOps
      .filter((op) => op.k === 'tx' && op.m === 'pk')
      .map((op) => ({
        id: op.id,
        d: op.d || '',
        i: op.i,
        o: Number(op.o || 0),
        n: Number(op.n || 0),
        p: op.p || '',
        r: op.r || '',
        notes: String(op.notes || op.description || '').trim(),
        st: op.st || '',
        s: op.s || '',
        by: `${op.by_user || 'User'} (${op.by_role || 'Packing Godown'})`,
        ts: op.ts || 0,
        _u: true
      }));

    const allTx = [...PK_DAYBOOK, ...userTx];

    allTx.forEach((t) => {
      if (isBottleOrOuterBoxSku(t.i)) return;
      const lower = String(t.i || '').trim().toLowerCase();
      let canonicalKey = lowerToKey.get(lower);
      if (!canonicalKey) {
        setPackItem(t.i, {
          n: t.i,
          c: 'Stickers',
          u: 'NOS',
          o: 0,
          brandTag: detectBrand(t.i),
          in: 0,
          out: 0
        });
        canonicalKey = t.i;
      }
      const rec = itemMap.get(canonicalKey);
      rec.in += Number(t.n || 0);
      rec.out += Number(t.o || 0);
    });

    const thresholdMap = buildThresholdMap(stockThresholds);

    const items = [...itemMap.values()].map((x) => {
      const stock = +(Number(x.o || 0) + x.in - x.out).toFixed(3);
      const isKg = (x.u || '').toUpperCase().includes('KG');
      const defaultReorderLvl = isKg
        ? Math.max(10, Math.round(x.out * 0.2))
        : Math.max(150, Math.round(x.out * 0.2));
      const th = getItemThreshold(thresholdMap, 'pk', x.n, 0, defaultReorderLvl);
      const criticalLimit = th.criticalLimit;
      const reorderLvl = th.reorderLimit;
      const status = classifyStockStatus(stock, criticalLimit, reorderLvl);
      const sugOrder = Math.max(0, Math.ceil(2 * reorderLvl - stock));
      const savedWeight = unitWeightMap.get(String(x.n || '').toLowerCase()) || null;
      const phenyleStickerFallback = !savedWeight && x.c === 'Stickers' ? findPhenyleStickerBySku(x.n) : null;
      const capFallbackGrams =
        !savedWeight && x.c === 'Caps'
          ? x.n === '28 MM PCO Long Neck Cap'
            ? 3.2
            : x.n === '28 MM Inner Cap'
            ? 2.15
            : x.n === '28 MM Pull Push Cap Yellow'
            ? 3.85
            : 0
          : 0;

      const pkDbMeta = (packingCatalog || []).find(
        (pc) => String(pc.name || '').toLowerCase() === String(x.n || '').toLowerCase()
      );
      const packImpact = smartGraph.getPackImpact(x.n);

      return {
        ...x,
        catalogId: pkDbMeta?.id || null,
        unitPrice: Number(pkDbMeta?.unit_price ?? inferDefaultPackCost(x.n, x.c)),
        packImpact,
        stock,
        criticalLimit,
        reorderLvl,
        isCustomThreshold: th.isCustom,
        thresholdUpdatedBy: th.updatedBy,
        sugOrder,
        status,
        sheetWeightGrams:
          savedWeight && savedWeight.sheet_weight_grams !== null && savedWeight.sheet_weight_grams !== undefined
            ? Number(savedWeight.sheet_weight_grams)
            : phenyleStickerFallback
            ? Number(phenyleStickerFallback.defaultSheetWeightGrams)
            : null,
        stickersPerSheet:
          savedWeight && savedWeight.stickers_per_sheet !== null && savedWeight.stickers_per_sheet !== undefined
            ? Number(savedWeight.stickers_per_sheet)
            : phenyleStickerFallback
            ? Number(phenyleStickerFallback.defaultStickersPerSheet)
            : null,
        unitWeightGrams: savedWeight
          ? Number(savedWeight.unit_weight_grams || 0)
          : phenyleStickerFallback
          ? Number(phenyleStickerFallback.defaultUnitWeightGrams || 2.3)
          : capFallbackGrams,
        tareWeightGrams: savedWeight ? Number(savedWeight.tare_weight_grams || 0) : 0,
        weightMeta: savedWeight
      };
    });

    const byCategory = {};
    ['Caps', 'Stickers', 'Sleeves', 'Pouches & Sacks'].forEach((cat) => {
      const catItems = items.filter((i) => i.c === cat);
      byCategory[cat] = {
        category: cat,
        skuCount: catItems.length,
        opening: catItems.reduce((s, i) => s + Number(i.o || 0), 0),
        received: catItems.reduce((s, i) => s + i.in, 0),
        issued: catItems.reduce((s, i) => s + i.out, 0),
        closing: catItems.reduce((s, i) => s + Math.max(0, i.stock), 0),
        crit: catItems.filter((i) => i.status === 'Critical').length,
        low: catItems.filter((i) => i.status === 'Low Stock').length
      };
    });

    // Weight calibration metrics for Caps, Sleeves, Stickers (plus Pouches)
    const coreWeightCategories = ['Caps', 'Sleeves', 'Stickers'];
    const coreWeightSkus = items.filter((i) => coreWeightCategories.includes(i.c));
    const unconfiguredCoreWeightCount = coreWeightSkus.filter((i) => !(i.unitWeightGrams > 0)).length;

    const allDispensedWeightSkus = items.filter((i) =>
      ['Caps', 'Sleeves', 'Stickers', 'Pouches & Sacks'].includes(i.c)
    );
    const calibratedDispensedCount = allDispensedWeightSkus.filter((i) => i.unitWeightGrams > 0).length;
    const stickerSkus = items.filter((i) => i.c === 'Stickers');
    const stickerSheetCalibratedCount = stickerSkus.filter(
      (i) => i.sheetWeightGrams > 0 && i.stickersPerSheet > 0
    ).length;

    return {
      items,
      tx: allTx,
      userTx,
      byCategory,
      critCount: items.filter((i) => i.status === 'Critical').length,
      lowCount: items.filter((i) => i.status === 'Low Stock').length,
      okCount: items.filter((i) => i.status === 'Healthy').length,
      reconciledKgItems: items.filter((i) => i.reconcileNote),
      coreWeightSkusCount: coreWeightSkus.length,
      unconfiguredCoreWeightCount,
      allDispensedWeightCount: allDispensedWeightSkus.length,
      calibratedDispensedCount,
      stickerTotalCount: stickerSkus.length,
      stickerSheetCalibratedCount
    };
  }, [godownOps, stockThresholds, unitWeightMap, packingCatalog, smartGraph]);

  // Helper: Resolve real-time derived & inline draft values for any Unit Weight Master row
  const resolveInlineWeightRow = (it, draft = {}) => {
    const isSticker = it.c === 'Stickers';
    const sheetStr =
      draft.sheetWeight !== undefined
        ? draft.sheetWeight
        : it.sheetWeightGrams > 0
        ? String(it.sheetWeightGrams)
        : '';
    const perSheetStr =
      draft.stickersPerSheet !== undefined
        ? draft.stickersPerSheet
        : it.stickersPerSheet > 0
        ? String(it.stickersPerSheet)
        : '';
    const sheetNum = Number(sheetStr || 0);
    const perSheetNum = Math.round(Number(perSheetStr || 0));
    const hasSheetPair = isSticker && sheetNum > 0 && perSheetNum >= 1;
    const autoDerivedGrams = hasSheetPair ? +(sheetNum / perSheetNum).toFixed(4) : 0;

    let gramsStr = '';
    if (draft.grams !== undefined) {
      gramsStr = draft.grams;
    } else if (hasSheetPair && (draft.sheetWeight !== undefined || draft.stickersPerSheet !== undefined)) {
      gramsStr = autoDerivedGrams.toFixed(4);
    } else if (it.unitWeightGrams > 0) {
      gramsStr = isSticker ? Number(it.unitWeightGrams).toFixed(4) : String(it.unitWeightGrams);
    }

    const effectiveGrams = Number(gramsStr || 0);
    const isManualOverride =
      hasSheetPair && effectiveGrams > 0 && Math.abs(effectiveGrams - autoDerivedGrams) > 0.0002;
    const tareStr =
      draft.tare !== undefined
        ? draft.tare
        : it.tareWeightGrams > 0
        ? String(it.tareWeightGrams)
        : '0';
    const isDirty =
      draft.sheetWeight !== undefined ||
      draft.stickersPerSheet !== undefined ||
      draft.grams !== undefined ||
      draft.tare !== undefined;

    return {
      isSticker,
      sheetStr,
      perSheetStr,
      sheetNum: hasSheetPair ? +sheetNum.toFixed(4) : sheetNum > 0 ? +sheetNum.toFixed(4) : null,
      perSheetNum: perSheetNum >= 1 ? perSheetNum : null,
      hasSheetPair,
      autoDerivedGrams,
      gramsStr,
      effectiveGrams: effectiveGrams > 0 ? +effectiveGrams.toFixed(4) : 0,
      isManualOverride,
      tareStr,
      tareNum: Math.max(0, Number(tareStr || 0)),
      isDirty
    };
  };

  // Track Dirty Inline Edits for "Save All Changes" Bulk Action Bar
  const bulkWeightDraftSummary = useMemo(() => {
    const dirtyKeys = Object.keys(inlineWeightDrafts);
    if (dirtyKeys.length === 0) return { dirtyCount: 0, validItems: [] };
    const validItems = [];
    dirtyKeys.forEach((skuName) => {
      const it = packData.items.find((x) => x.n === skuName);
      if (!it) return;
      const r = resolveInlineWeightRow(it, inlineWeightDrafts[skuName]);
      if (r.effectiveGrams > 0) {
        validItems.push({ it, resolved: r });
      }
    });
    return { dirtyCount: dirtyKeys.length, validItems };
  }, [inlineWeightDrafts, packData.items]);

  // Open Quick Unit Weight Calibration Drawer for any SKU
  const openWeightDrawerForSku = (skuName, returnToCalc = false) => {
    const item = packData.items.find((x) => x.n.toLowerCase() === String(skuName || '').toLowerCase());
    const meta = item?.weightMeta;
    const isSticker = (item?.c || '') === 'Stickers';
    setWeightDrawer({
      open: true,
      skuName: item?.n || skuName,
      category: item?.c || 'Caps',
      sheetWeightGrams: meta?.sheet_weight_grams ? String(meta.sheet_weight_grams) : '',
      stickersPerSheet: meta?.stickers_per_sheet ? String(meta.stickers_per_sheet) : (isSticker ? '4' : ''),
      unitWeightGrams: meta?.unit_weight_grams ? String(meta.unit_weight_grams) : '',
      tareWeightGrams: meta?.tare_weight_grams ? String(meta.tare_weight_grams) : '0',
      sampleCount: meta?.sample_count && meta.sample_count > 1 ? String(meta.sample_count) : '100',
      sampleTotalGrams:
        meta?.sample_total_grams && meta.sample_count > 1
          ? String(meta.sample_total_grams)
          : '',
      mode: isSticker ? 'sheet' : 'direct',
      notes: meta?.notes || '',
      returnToCalc
    });
  };

  // Save Unit Weight / Sticker Sheet Weight from Quick Drawer
  const handleSaveWeightDrawer = async (e) => {
    e.preventDefault();
    let computedGrams = 0;
    let sheetWeight = null;
    let stickersPerSheet = null;
    let sampleCount = 1;
    let sampleTotal = 0;
    let method = 'Manual Entry';

    if (weightDrawer.mode === 'sheet') {
      const sw = Number(weightDrawer.sheetWeightGrams || 0);
      const sps = Math.round(Number(weightDrawer.stickersPerSheet || 0));
      if (!(sw > 0) || !(sps >= 1)) {
        notify('⚠️ Enter both Sheet Weight (g) and Stickers / Sheet (Nos ≥ 1).');
        return;
      }
      sheetWeight = +sw.toFixed(4);
      stickersPerSheet = sps;
      computedGrams = +(sw / sps).toFixed(4);
      sampleCount = sps;
      sampleTotal = sheetWeight;
      method = `Sheet Calibration (${sps}/sheet)`;
    } else if (weightDrawer.mode === 'sample') {
      const cnt = Math.max(1, Number(weightDrawer.sampleCount || 0));
      const tot = Number(weightDrawer.sampleTotalGrams || 0);
      if (!(tot > 0) || !(cnt > 0)) {
        notify('⚠️ Enter both Sample Count and Sample Scale Total Weight (g).');
        return;
      }
      computedGrams = +(tot / cnt).toFixed(4);
      sampleCount = cnt;
      sampleTotal = tot;
      method = `${cnt}-Pc Scale Sample`;
      if (weightDrawer.category === 'Stickers' && Number(weightDrawer.stickersPerSheet) >= 1) {
        stickersPerSheet = Math.round(Number(weightDrawer.stickersPerSheet));
        if (Number(weightDrawer.sheetWeightGrams) > 0) {
          sheetWeight = +Number(weightDrawer.sheetWeightGrams).toFixed(4);
        }
      }
    } else {
      computedGrams = +Number(weightDrawer.unitWeightGrams || 0).toFixed(4);
      if (!(computedGrams > 0)) {
        notify('⚠️ Please enter a valid unit weight in grams (> 0).');
        return;
      }
      sampleCount = 1;
      sampleTotal = computedGrams;
      method = 'Manual Entry';
      if (weightDrawer.category === 'Stickers' && Number(weightDrawer.stickersPerSheet) >= 1) {
        stickersPerSheet = Math.round(Number(weightDrawer.stickersPerSheet));
        if (Number(weightDrawer.sheetWeightGrams) > 0) {
          sheetWeight = +Number(weightDrawer.sheetWeightGrams).toFixed(4);
        }
      }
    }

    if (onSavePackingUnitWeight) {
      await onSavePackingUnitWeight({
        sku_name: weightDrawer.skuName,
        category: weightDrawer.category,
        sheet_weight_grams: sheetWeight,
        stickers_per_sheet: stickersPerSheet,
        unit_weight_grams: computedGrams,
        tare_weight_grams: Math.max(0, Number(weightDrawer.tareWeightGrams || 0)),
        sample_count: sampleCount,
        sample_total_grams: sampleTotal,
        calibration_method: method,
        notes: weightDrawer.notes,
        user_id: currentUser?.id || 'USR-16',
        role_title: currentUser?.role_title || 'Packing Materials Manager',
        updated_by: currentUser?.full_name || 'Suresh Babu'
      });
    }

    setWeightDrawer((p) => ({ ...p, open: false }));
    notify(
      `⚖️ Saved Calibration for "${weightDrawer.skuName}": ${computedGrams.toFixed(4)} g/pc${
        sheetWeight && stickersPerSheet ? ` (Sheet: ${sheetWeight}g ÷ ${stickersPerSheet} stickers)` : ''
      } — Audited.`
    );
  };

  // Save Inline Unit Weight / Sheet Weight Row inside Unit Weight Master Table
  const handleSaveInlineUnitWeight = async (it) => {
    const draft = inlineWeightDrafts[it.n] || {};
    const r = resolveInlineWeightRow(it, draft);
    if (!(r.effectiveGrams > 0)) {
      notify(
        r.isSticker
          ? `⚠️ Enter Sheet Weight (g) & Stickers/Sheet (or manual g/pc > 0) for "${it.n}" before saving.`
          : `⚠️ Enter a valid gram weight (> 0 g) for "${it.n}" before saving.`
      );
      return;
    }

    const method = r.hasSheetPair
      ? r.isManualOverride
        ? `Manual Override (${r.perSheetNum}/sheet)`
        : `Sheet Calibration (${r.perSheetNum}/sheet)`
      : 'Manual Inline Edit';

    setSavingWeightSku(it.n);
    try {
      if (onSavePackingUnitWeight) {
        await onSavePackingUnitWeight({
          sku_name: it.n,
          category: it.c,
          sheet_weight_grams: r.isSticker && r.sheetNum > 0 ? r.sheetNum : null,
          stickers_per_sheet: r.isSticker && r.perSheetNum >= 1 ? r.perSheetNum : null,
          unit_weight_grams: r.effectiveGrams,
          tare_weight_grams: r.tareNum,
          sample_count: r.isSticker && r.perSheetNum >= 1 ? r.perSheetNum : 1,
          sample_total_grams: r.isSticker && r.sheetNum > 0 ? r.sheetNum : r.effectiveGrams,
          calibration_method: method,
          notes: draft.notes !== undefined ? draft.notes : (it.weightMeta?.notes || ''),
          user_id: currentUser?.id || 'USR-16',
          role_title: currentUser?.role_title || 'Packing Materials Manager',
          updated_by: currentUser?.full_name || 'Suresh Babu'
        });
      }
      setInlineWeightDrafts((prev) => {
        const next = { ...prev };
        delete next[it.n];
        return next;
      });
      notify(
        `✅ Saved "${it.n}": ${r.effectiveGrams.toFixed(4)} g/pc${
          r.hasSheetPair ? ` (${r.sheetNum}g / ${r.perSheetNum} stickers/sheet)` : ''
        }, Tare: ${r.tareNum}g`
      );
    } finally {
      setSavingWeightSku('');
    }
  };

  // Bulk Save All Dirty Inline Edits in Unit Weight Master Table
  const handleBulkSaveInlineWeights = async () => {
    const { validItems } = bulkWeightDraftSummary;
    if (validItems.length === 0) {
      notify('⚠️ No valid modified unit/sheet weight rows to save.');
      return;
    }
    setIsBulkSavingWeights(true);
    try {
      const payloadItems = validItems.map(({ it, resolved: r }) => ({
        sku_name: it.n,
        category: it.c,
        sheet_weight_grams: r.isSticker && r.sheetNum > 0 ? r.sheetNum : null,
        stickers_per_sheet: r.isSticker && r.perSheetNum >= 1 ? r.perSheetNum : null,
        unit_weight_grams: r.effectiveGrams,
        tare_weight_grams: r.tareNum,
        sample_count: r.isSticker && r.perSheetNum >= 1 ? r.perSheetNum : 1,
        sample_total_grams: r.isSticker && r.sheetNum > 0 ? r.sheetNum : r.effectiveGrams,
        calibration_method: r.hasSheetPair
          ? r.isManualOverride
            ? `Manual Override (${r.perSheetNum}/sheet)`
            : `Sheet Calibration (${r.perSheetNum}/sheet)`
          : 'Manual Inline Edit',
        notes: inlineWeightDrafts[it.n]?.notes ?? (it.weightMeta?.notes || '')
      }));

      if (onBulkSavePackingUnitWeights) {
        await onBulkSavePackingUnitWeights({
          items: payloadItems,
          user_id: currentUser?.id || 'USR-16',
          role_title: currentUser?.role_title || 'Packing Materials Manager',
          updated_by: currentUser?.full_name || 'Suresh Babu'
        });
      } else if (onSavePackingUnitWeight) {
        for (const item of payloadItems) {
          await onSavePackingUnitWeight({
            ...item,
            updated_by: currentUser?.full_name || 'Suresh Babu'
          });
        }
      }

      setInlineWeightDrafts({});
      notify(
        `✅ Bulk Saved & Audited ${payloadItems.length} Packaging Unit / Sticker Sheet Calibration(s) to Master Registry.`
      );
    } catch (err) {
      notify(`❌ Bulk save failed: ${err.message}`);
    } finally {
      setIsBulkSavingWeights(false);
    }
  };

  // Helper: Resolve Phenyle Brand ID ('PERINNA' | 'NYGRA' | 'OMOS' | 'RUBIZ' | 'SPOTEX') from BOM Kit
  const resolvePhenyleBrandId = (kit) => {
    const b = String(kit?.brand || '').toUpperCase();
    const p = String(kit?.product || '').toUpperCase();
    if (b.includes('PERINNA') || p.includes('PERINNA')) return 'PERINNA';
    if (b.includes('OMOS') || p.includes('OMOS')) return 'OMOS';
    if (b.includes('SPOTEX') || p.includes('SPOTEX')) return 'SPOTEX';
    if (b.includes('RUBIZ') || p.includes('RUBIZ')) return 'RUBIZ';
    return 'NYGRA';
  };

  // Helper: Synchronize Phenyle 200 KG Flavour Drums when Total Batch KG/L changes
  const syncFlavourDrumsToTotalBatch = (targetKg) => {
    const qty = Math.max(0, Math.round(Number(targetKg || 0)));
    if (qty === 1000) {
      setPhenyleFlavourDrums({ JAS: 200, ROS: 200, LMG: 200, LAV: 200, LEM: 200 });
    } else if (qty === 800) {
      setPhenyleFlavourDrums({ JAS: 200, ROS: 200, LMG: 200, LAV: 200, LEM: 0 });
    } else if (qty === 1200) {
      setPhenyleFlavourDrums({ JAS: 200, ROS: 200, LMG: 200, LAV: 400, LEM: 200 });
    } else if (qty > 0) {
      const codes = ['JAS', 'ROS', 'LMG', 'LAV', 'LEM'];
      const base = Math.floor(qty / codes.length);
      const rem = qty - base * codes.length;
      const next = {};
      codes.forEach((c, i) => {
        next[c] = base + (i < rem ? 1 : 0);
      });
      setPhenyleFlavourDrums(next);
    }
  };

  // Synchronize parameters when user selects a different BOM Kit
  const handleSelectCalculatorKit = (kitId) => {
    const kit = bomKits.find((k) => k.id === kitId) || bomKits[0];
    const isPhenyle = inferClosureSystemFromKit(kit) === 'PHENYL_DUAL_CAP';
    setSelectedKitId(kit.id);
    setOverridePackSize(kit.packSize);
    setBatchInputUnit(isPhenyle ? 'KG' : kit.packUnit);
    setCustomDensity(kit.density || 1.04);
    setOverrideUnitsPerCarton(kit.unitsPerCarton || 12);
    setOverrideLabelRatio(kit.labelRatio || 1);
    setWastageBufferPct(isPhenyle ? 0 : (kit.defaultBufferPct ?? 2));
    // Sync Combo-Only Shrink Sleeve & Phenyle Combo Sticker flags from BOM Kit Master
    const kitIsCombo = Boolean(kit.isComboSKU);
    const kitSleeveComp = kit.components.find((c) => c.type === 'SHRINK_SLEEVE');
    setIsComboBatch(kitIsCombo);
    setComboBundleSize(Math.max(2, Number(kit.comboBundleSize || 2)));
    setSelectedComboSleeveSku(
      kitSleeveComp?.material || kit.comboSleeveSku || 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl'
    );
    // Sync Phenyle Single Sticker Selection & Brand Combo Offer Sticker
    if (isPhenyle) {
      const pBrand = resolvePhenyleBrandId(kit);
      const pVars = getPhenyleVariantsByBrand(pBrand);
      const kitLabelMat = kit.components.find((c) => c.type === 'LABEL_STICKER')?.material;
      const matchedVar = pVars.find((v) => v.skuName.toLowerCase() === String(kitLabelMat || '').toLowerCase());
      setSelectedPhenyleSingleSku(matchedVar ? matchedVar.skuName : pVars[0]?.skuName || kitLabelMat || '');
      const comboStickerMeta = getPhenyleComboStickerByBrand(pBrand);
      setSelectedComboStickerSku(comboStickerMeta.skuName);
      setIncludeComboSticker(true);
    }
    setSkuOverrides({});
    setEditingSwapRowKey('');
    setActualScaleReadings({});
    setAdminOverrideAuthorized(false);
    setAdminOverrideReason('');
    if (kit.productFamily.includes('Detergent Powder')) {
      setSelectedLine(PACKING_PRODUCTION_LINES[3]);
    } else if (kit.packSize >= 5) {
      setSelectedLine(PACKING_PRODUCTION_LINES[1]);
    } else if (kit.productFamily.includes('Toilet Cleaner') || kit.productFamily.includes('Phenyle')) {
      setSelectedLine(PACKING_PRODUCTION_LINES[2]);
    } else {
      setSelectedLine(PACKING_PRODUCTION_LINES[0]);
    }
  };

  // Smart Auto-Import from Live Factory Production Batch Work Order
  const handleImportFactoryBatch = (batch) => {
    if (!batch) return;
    const pName = String(batch.product_name || '').toLowerCase();
    let matchedKitId = 'BOM-PER-PHENYL-1L-COMBO';
    if (pName.includes('dish')) matchedKitId = 'BOM-NYG-DISH-500ML';
    else if (pName.includes('phenyl') || pName.includes('pine') || pName.includes('disinfect')) matchedKitId = 'BOM-PER-PHENYL-1L-COMBO';
    else if (pName.includes('5l') || pName.includes('5 l') || pName.includes('ultrawash') || pName.includes('5kg')) matchedKitId = 'BOM-NYG-MATIC-5L';
    else if (pName.includes('toilet')) matchedKitId = 'BOM-NYG-TOIL-500ML';
    else if (pName.includes('glass') || pName.includes('surface') || pName.includes('floor') || pName.includes('500ml')) matchedKitId = 'BOM-OMO-FLOOR-500ML';
    else if (pName.includes('1l') || pName.includes('1 l') || pName.includes('oxy') || pName.includes('matic')) matchedKitId = 'BOM-NYG-MATIC-1L';
    else if (pName.includes('powder')) matchedKitId = 'BOM-NYG-POW-5KG';

    setIsMultiPackSplit(false);
    setPlanningInputMode('BULK');
    setCalcBrand('ALL');
    handleSelectCalculatorKit(matchedKitId);
    const qtyVal = Math.max(10, Number(batch.actual_yield > 0 ? batch.actual_yield : batch.planned_qty || 1000));
    setBatchInputQty(qtyVal);
    syncFlavourDrumsToTotalBatch(qtyVal);
    setBatchRefId(batch.batch_no || `BWO-2026-${Math.floor(1140 + Math.random() * 850)}`);
    notify(
      `⚡ Smart-Linked Factory Batch ${batch.batch_no} ("${batch.product_name}" • ${qtyVal.toLocaleString('en-IN')} KG) → Auto-configured BOM Kit & Closure Rules.`
    );
  };

  // =========================================================================
  // SMART ENGINE: PACKING MATERIALS FOR A BATCH
  //  - 4-Way Forward & Reverse Planning (Bulk L/KG | Target Units | Target Boxes | Target Combo Sets)
  //  - Native Phenyle 200 KG Flavour Drum Architecture (200 KG = 200 Bottles = 200 Nos Sticker/Flavour)
  //  - Automatic Phenyle Combo Offer Sticker (1 per 2 Bottles = 500 Nos per 1,000-Bottle Batch)
  //  - Master Box Combo Conversion (12 Single Bottles/Box → Converts to 6 Combo Packs/Box)
  //  - Strict Combo-Only Shrink Sleeves & Product-Specific Closure Architecture
  // =========================================================================
  const batchBomCalculation = useMemo(() => {
    const kit = bomKits.find((k) => k.id === selectedKitId) || bomKits[0];
    const density = Math.max(0.1, Number(customDensity || kit.density || 1.0));
    const packSize = Math.max(0.05, Number(overridePackSize || kit.packSize || 1));
    const unitsPerCarton = Math.max(1, Math.round(Number(overrideUnitsPerCarton || kit.unitsPerCarton || 12)));
    const labelRatio = Math.max(1, Math.round(Number(overrideLabelRatio || kit.labelRatio || 1)));
    const bufferPct = Math.max(0, Number(wastageBufferPct || 0));
    const activeBundleSize = Math.max(2, Math.round(Number(comboBundleSize || 2)));
    const combosPerCarton = Math.max(1, Math.floor(unitsPerCarton / activeBundleSize));

    // Resolve Bulk Quantity (supports Forward Bulk L/KG OR Smart Reverse Target Units / Target Cartons / Target Combo Sets)
    let rawBatchQty = Math.max(0.1, Number(batchInputQty || 0));
    let effectiveVolumeL = 0;
    let effectiveWeightKg = 0;
    let effectiveBatchInPackUnit = 0;
    let totalPrimaryUnits = 0;
    let totalMasterCartons = 0;

    if (!isMultiPackSplit && planningInputMode === 'UNITS') {
      totalPrimaryUnits = Math.max(1, Math.ceil(Number(targetOutputCount || 0)));
      totalMasterCartons = Math.ceil(totalPrimaryUnits / unitsPerCarton);
      effectiveBatchInPackUnit = +(totalPrimaryUnits * packSize).toFixed(2);
      effectiveVolumeL =
        kit.packUnit === 'L' ? effectiveBatchInPackUnit : +(effectiveBatchInPackUnit / density).toFixed(2);
      effectiveWeightKg =
        kit.packUnit === 'KG' ? effectiveBatchInPackUnit : +(effectiveBatchInPackUnit * density).toFixed(2);
      rawBatchQty = batchInputUnit === 'L' ? effectiveVolumeL : effectiveWeightKg;
    } else if (!isMultiPackSplit && planningInputMode === 'CARTONS') {
      totalMasterCartons = Math.max(1, Math.ceil(Number(targetOutputCount || 0)));
      totalPrimaryUnits = totalMasterCartons * unitsPerCarton;
      effectiveBatchInPackUnit = +(totalPrimaryUnits * packSize).toFixed(2);
      effectiveVolumeL =
        kit.packUnit === 'L' ? effectiveBatchInPackUnit : +(effectiveBatchInPackUnit / density).toFixed(2);
      effectiveWeightKg =
        kit.packUnit === 'KG' ? effectiveBatchInPackUnit : +(effectiveBatchInPackUnit * density).toFixed(2);
      rawBatchQty = batchInputUnit === 'L' ? effectiveVolumeL : effectiveWeightKg;
    } else if (!isMultiPackSplit && planningInputMode === 'COMBO_SETS') {
      const targetComboCount = Math.max(1, Math.ceil(Number(targetOutputCount || 0)));
      totalPrimaryUnits = targetComboCount * activeBundleSize;
      totalMasterCartons = Math.ceil(totalPrimaryUnits / unitsPerCarton);
      effectiveBatchInPackUnit = +(totalPrimaryUnits * packSize).toFixed(2);
      effectiveVolumeL =
        kit.packUnit === 'L' ? effectiveBatchInPackUnit : +(effectiveBatchInPackUnit / density).toFixed(2);
      effectiveWeightKg =
        kit.packUnit === 'KG' ? effectiveBatchInPackUnit : +(effectiveBatchInPackUnit * density).toFixed(2);
      rawBatchQty = batchInputUnit === 'L' ? effectiveVolumeL : effectiveWeightKg;
    } else {
      effectiveVolumeL =
        batchInputUnit === 'L' ? rawBatchQty : +(rawBatchQty / density).toFixed(2);
      effectiveWeightKg =
        batchInputUnit === 'KG' ? rawBatchQty : +(rawBatchQty * density).toFixed(2);
      effectiveBatchInPackUnit =
        kit.packUnit === 'KG' ? effectiveWeightKg : effectiveVolumeL;
      totalPrimaryUnits = Math.ceil(effectiveBatchInPackUnit / packSize);
      totalMasterCartons = Math.ceil(totalPrimaryUnits / unitsPerCarton);
    }

    // Build List of Packing Runs (1 run for Single Pack Mode, or N runs for Smart Multi-Pack Tank Split)
    const totalSplitPct = isMultiPackSplit
      ? splitRuns.reduce((s, r) => s + Math.max(0, Number(r.pct || 0)), 0)
      : 100;

    const activeRuns = isMultiPackSplit
      ? splitRuns
          .filter((r) => Number(r.pct || 0) > 0)
          .map((r) => {
            const runKit = bomKits.find((k) => k.id === r.kitId) || kit;
            const runPackSize = Math.max(0.05, Number(runKit.packSize || 1));
            const runUnitsPerCarton = Math.max(1, Number(runKit.unitsPerCarton || 12));
            const runLabelRatio = Math.max(1, Number(runKit.labelRatio || 1));
            const runDensity = Math.max(0.1, Number(runKit.density || density));
            const runTankBatch = runKit.packUnit === 'KG' ? effectiveWeightKg : effectiveVolumeL;
            const runBulkQty = +((runTankBatch * Number(r.pct || 0)) / 100).toFixed(2);
            const runPrimaryUnits = Math.ceil(runBulkQty / runPackSize);
            const runMasterCartons = Math.ceil(runPrimaryUnits / runUnitsPerCarton);
            const runBundleSize = Math.max(2, Math.round(Number(r.comboBundleSize || runKit.comboBundleSize || 2)));
            const runComboSets = r.isCombo ? Math.ceil(runPrimaryUnits / runBundleSize) : 0;
            return {
              id: r.id,
              pct: Number(r.pct || 0),
              kit: runKit,
              packSize: runPackSize,
              unitsPerCarton: runUnitsPerCarton,
              labelRatio: runLabelRatio,
              density: runDensity,
              bulkQty: runBulkQty,
              primaryUnits: runPrimaryUnits,
              masterCartons: runMasterCartons,
              isCombo: Boolean(r.isCombo),
              comboBundleSize: runBundleSize,
              comboSets: runComboSets,
              sleeveSku:
                r.sleeveSku ||
                runKit.components.find((c) => c.type === 'SHRINK_SLEEVE')?.material ||
                runKit.comboSleeveSku ||
                'PVC HS FILM ROLLS 210MMX30MIC-Phenyl'
            };
          })
      : [
          {
            id: 'SINGLE',
            pct: 100,
            kit,
            packSize,
            unitsPerCarton,
            labelRatio,
            density,
            bulkQty: effectiveBatchInPackUnit,
            primaryUnits: totalPrimaryUnits,
            masterCartons: totalMasterCartons,
            isCombo: isComboBatch || planningInputMode === 'COMBO_SETS',
            comboBundleSize: activeBundleSize,
            comboSets:
              isComboBatch || planningInputMode === 'COMBO_SETS'
                ? Math.ceil(totalPrimaryUnits / activeBundleSize)
                : 0,
            sleeveSku:
              selectedComboSleeveSku ||
              kit.components.find((c) => c.type === 'SHRINK_SLEEVE')?.material ||
              kit.comboSleeveSku ||
              'PVC HS FILM ROLLS 210MMX30MIC-Phenyl'
          }
        ];

    if (isMultiPackSplit) {
      totalPrimaryUnits = activeRuns.reduce((s, r) => s + r.primaryUnits, 0);
      totalMasterCartons = activeRuns.reduce((s, r) => s + r.masterCartons, 0);
    }
    const totalComboSets = activeRuns.reduce((s, r) => s + r.comboSets, 0);
    const anyComboActive = activeRuns.some((r) => r.isCombo);

    // Phenyle Brand & 5-Flavour Variants Intelligence for Active Kit
    const isPhenyleKit = !isMultiPackSplit && inferClosureSystemFromKit(kit) === 'PHENYL_DUAL_CAP';
    const activePhenyleBrandId = resolvePhenyleBrandId(kit);
    const activePhenyleComboStickerMeta = getPhenyleComboStickerByBrand(activePhenyleBrandId);
    const activePhenyleVariants = isPhenyleKit
      ? getPhenyleVariantsByBrand(activePhenyleBrandId).map((v) => {
          const stItem = packData.items.find((it) => it.n.toLowerCase() === v.skuName.toLowerCase());
          return {
            ...v,
            stock: stItem ? Number(stItem.stock || 0) : staticOpening(v.defaultOpeningStock || 4800),
            sheetWeightGrams: stItem?.sheetWeightGrams || v.defaultSheetWeightGrams || 13.8,
            stickersPerSheet: stItem?.stickersPerSheet || v.defaultStickersPerSheet || 6,
            unitWeightGrams: stItem?.unitWeightGrams || v.defaultUnitWeightGrams || 2.3
          };
        })
      : [];

    // Explode & Aggregate Components across all Active Runs
    const aggMap = new Map();

    activeRuns.forEach((run) => {
      const kitSleeveComps = run.kit.components.filter((c) => c.type === 'SHRINK_SLEEVE');
      const kitLabelComps = run.kit.components.filter((c) => c.type === 'LABEL_STICKER');
      const kitComboStickerComps = run.kit.components.filter((c) => c.type === 'COMBO_STICKER');
      const baseComps = run.kit.components.filter(
        (c) => c.type !== 'SHRINK_SLEEVE' && c.type !== 'COMBO_STICKER'
      );
      const runComps = [];
      let phenyleStrategyExploded = false;

      baseComps.forEach((comp) => {
        if (
          comp.type === 'LABEL_STICKER' &&
          !isMultiPackSplit &&
          isPhenyleKit &&
          activePhenyleVariants.length > 0
        ) {
          // If the user explicitly configured multiple sticker variants in the BOM kit AND selected 'KIT_DEFINED' strategy, use each kit sticker entry directly!
          if (phenyleFragranceStrategy === 'KIT_DEFINED' && kitLabelComps.length > 0) {
            const sharePctVal = Number(comp.sharePct ?? +(100 / kitLabelComps.length).toFixed(1));
            const allocUnits = Math.round((run.primaryUnits * sharePctVal) / 100);
            const allocKg = +(allocUnits * run.packSize).toFixed(1);
            const matchedVar = activePhenyleVariants.find(
              (v) => v.skuName.toLowerCase() === comp.material.toLowerCase()
            );
            if (allocUnits > 0) {
              runComps.push({
                ...comp,
                role:
                  comp.role ||
                  `${matchedVar?.brandLabel || run.kit.brand} Phenyle Sticker — ${matchedVar?.variant || comp.material} (${sharePctVal}% Kit Ratio • ${allocUnits.toLocaleString('en-IN')} Nos)`,
                fragranceMeta: matchedVar || findPhenyleStickerBySku(comp.material) || null,
                allocatedUnits: allocUnits,
                allocatedDrumKg: allocKg,
                allocatedSharePct: sharePctVal
              });
            }
            return;
          }

          // Otherwise explode the Phenyle fragrance strategy once across the batch
          if (phenyleStrategyExploded) return;
          phenyleStrategyExploded = true;

          if (phenyleFragranceStrategy === 'SINGLE') {
            const chosenVar =
              activePhenyleVariants.find(
                (v) => v.skuName.toLowerCase() === String(selectedPhenyleSingleSku || '').toLowerCase()
              ) || activePhenyleVariants[0];
            runComps.push({
              ...comp,
              material: chosenVar.skuName,
              role: `${chosenVar.brandLabel} Phenyle 1L Sticker — ${chosenVar.variant} (100% Single Flavour • ${run.primaryUnits.toLocaleString('en-IN')} Nos)`,
              fragranceMeta: chosenVar,
              allocatedUnits: run.primaryUnits,
              allocatedDrumKg: +(run.primaryUnits * run.packSize).toFixed(1),
              allocatedSharePct: 100
            });
          } else if (phenyleFragranceStrategy === 'DRUM_200KG') {
            // Standard Factory 200 KG Flavour Drum Mode (each flavour = 200 KG = 200 Bottles = 200 Nos Sticker)
            const rawDrums = activePhenyleVariants.map((v) => ({
              v,
              drumKg: Math.max(0, Number(phenyleFlavourDrums[v.fragranceCode] ?? 200))
            }));
            const sumDrumKg = rawDrums.reduce((s, d) => s + d.drumKg, 0);
            const activeDrums =
              sumDrumKg > 0
                ? rawDrums.filter((d) => d.drumKg > 0)
                : rawDrums.map((d) => ({ ...d, drumKg: 200 }));
            const safeSumDrumKg = activeDrums.reduce((s, d) => s + d.drumKg, 0) || 1000;

            let assignedUnits = 0;
            activeDrums.forEach((d, idx) => {
              const isLast = idx === activeDrums.length - 1;
              // If sumDrumKg matches run.primaryUnits (e.g. 1000 KG = 1000 Bottles), use exact drumKg (200 Nos)
              const allocUnits =
                Math.abs(safeSumDrumKg - run.primaryUnits) < 1
                  ? Math.round(d.drumKg)
                  : isLast
                  ? Math.max(0, run.primaryUnits - assignedUnits)
                  : Math.round((run.primaryUnits * d.drumKg) / safeSumDrumKg);
              assignedUnits += allocUnits;
              const allocKg = +(allocUnits * run.packSize).toFixed(1);
              const pctLabel = +((allocUnits / Math.max(1, run.primaryUnits)) * 100).toFixed(1);
              if (allocUnits > 0) {
                runComps.push({
                  ...comp,
                  material: d.v.skuName,
                  role: `${d.v.brandLabel} Phenyle 1L Flavour Sticker — ${d.v.variant} (${allocKg} KG Flavour Sub-Batch → ${allocUnits.toLocaleString('en-IN')} Nos Sticker)`,
                  fragranceMeta: d.v,
                  allocatedUnits: allocUnits,
                  allocatedDrumKg: allocKg,
                  allocatedSharePct: pctLabel
                });
              }
            });
          } else if (phenyleFragranceStrategy === 'ASSORTED_4') {
            // Core 4 Flavours (Jasmine, Rose, Lemon Grass, Lavender) Equal Split
            const core4 = activePhenyleVariants.filter((v) => v.isCoreFlavour);
            const targetList = core4.length >= 4 ? core4 : activePhenyleVariants;
            const varCount = targetList.length;
            const basePerVar = Math.floor(run.primaryUnits / varCount);
            const remUnits = run.primaryUnits - basePerVar * varCount;
            targetList.forEach((v, vIdx) => {
              const allocUnits = basePerVar + (vIdx < remUnits ? 1 : 0);
              const allocKg = +(allocUnits * run.packSize).toFixed(1);
              if (allocUnits > 0) {
                runComps.push({
                  ...comp,
                  material: v.skuName,
                  role: `${v.brandLabel} Phenyle 1L — ${v.variant} (${allocKg} KG • ${allocUnits.toLocaleString('en-IN')} Nos Sticker)`,
                  fragranceMeta: v,
                  allocatedUnits: allocUnits,
                  allocatedDrumKg: allocKg,
                  allocatedSharePct: +(100 / varCount).toFixed(1)
                });
              }
            });
          } else {
            // CUSTOM_MIX
            const rawShares = activePhenyleVariants.map((v) => ({
              v,
              share: Math.max(0, Number(customFragranceShares[v.skuName] ?? 20))
            }));
            const totalShare = rawShares.reduce((s, x) => s + x.share, 0);
            const activeShares =
              totalShare > 0
                ? rawShares.filter((x) => x.share > 0)
                : rawShares.map((x) => ({ ...x, share: 20 }));
            const safeTotalShare = activeShares.reduce((s, x) => s + x.share, 0) || 100;
            let assignedSum = 0;
            activeShares.forEach((entry, idx) => {
              const isLast = idx === activeShares.length - 1;
              const allocUnits = isLast
                ? Math.max(0, run.primaryUnits - assignedSum)
                : Math.round((run.primaryUnits * entry.share) / safeTotalShare);
              assignedSum += allocUnits;
              const allocKg = +(allocUnits * run.packSize).toFixed(1);
              const pctLabel = +((entry.share / safeTotalShare) * 100).toFixed(1);
              if (allocUnits > 0) {
                runComps.push({
                  ...comp,
                  material: entry.v.skuName,
                  role: `${entry.v.brandLabel} Phenyle 1L — ${entry.v.variant} (${pctLabel}% Mix • ${allocKg} KG → ${allocUnits.toLocaleString('en-IN')} Nos Sticker)`,
                  fragranceMeta: entry.v,
                  allocatedUnits: allocUnits,
                  allocatedDrumKg: allocKg,
                  allocatedSharePct: pctLabel
                });
              }
            });
          }
        } else if (comp.type === 'LABEL_STICKER' && comp.sharePct !== undefined && Number(comp.sharePct) < 100) {
          // Multi-sticker variant defined in BOM Kit (non-Phenyle or split-pack)
          const shareVal = Math.max(0, Number(comp.sharePct || 0));
          const allocUnits = Math.round((run.primaryUnits * shareVal) / 100);
          if (allocUnits > 0) {
            runComps.push({
              ...comp,
              fragranceMeta: findPhenyleStickerBySku(comp.material) || null,
              allocatedUnits: allocUnits,
              allocatedSharePct: shareVal
            });
          }
        } else {
          runComps.push(comp);
        }
      });

      // Inject Phenyle Combo Offer Sticker (1 per 2 Bottles = 500 Nos per 1,000-Bottle Batch) + Combo Shrink Sleeve(s) when Combo Mode is ON
      if (run.isCombo) {
        const cartonIdx = runComps.findIndex((c) => c.type === 'OUTER_CARTON');
        const runPhenyleBrand = resolvePhenyleBrandId(run.kit);
        const runComboStickerMeta = getPhenyleComboStickerByBrand(runPhenyleBrand);
        const isRunPhenyle = inferClosureSystemFromKit(run.kit) === 'PHENYL_DUAL_CAP';

        if (kitComboStickerComps.length > 0) {
          kitComboStickerComps.forEach((csComp) => {
            const cBundle = Math.max(1, Number(csComp.bundleSize || run.comboBundleSize || 2));
            const cSets = Math.ceil(run.primaryUnits / cBundle);
            const spec = {
              ...csComp,
              type: 'COMBO_STICKER',
              role:
                csComp.role ||
                `Combo Offer Sticker (1 per ${cBundle} Bottles • ${cSets.toLocaleString('en-IN')} Nos)`,
              perUnit: 1 / cBundle,
              allocatedComboStickers: cSets,
              uom: 'NOS',
              applyBuffer: csComp.applyBuffer !== false
            };
            const idxNow = runComps.findIndex((c) => c.type === 'OUTER_CARTON');
            if (idxNow >= 0) runComps.splice(idxNow, 0, spec);
            else runComps.push(spec);
          });
        } else if (isRunPhenyle && includeComboSticker) {
          const comboStickerSpec = {
            type: 'COMBO_STICKER',
            role: `${runComboStickerMeta.brandLabel} Phenyle Combo Offer Sticker (1 per ${run.comboBundleSize} Bottles • ${run.comboSets.toLocaleString('en-IN')} Nos for ${run.primaryUnits.toLocaleString('en-IN')} Bottles)`,
            material:
              !isMultiPackSplit && selectedComboStickerSku
                ? selectedComboStickerSku
                : runComboStickerMeta.skuName,
            perUnit: 1 / run.comboBundleSize,
            allocatedComboStickers: run.comboSets,
            uom: 'NOS',
            applyBuffer: true
          };
          if (cartonIdx >= 0) runComps.splice(cartonIdx, 0, comboStickerSpec);
          else runComps.push(comboStickerSpec);
        }

        // Support Multiple Shrink Sleeve Types / Quantities defined in the BOM Kit
        if (kitSleeveComps.length > 1 || (kitSleeveComps.length === 1 && (kitSleeveComps[0].qtyPerBundle > 1 || (kitSleeveComps[0].allocationPct && kitSleeveComps[0].allocationPct < 100)))) {
          kitSleeveComps.forEach((slvComp) => {
            const sBundle = Math.max(1, Number(slvComp.bundleSize || run.comboBundleSize || 2));
            const sQtyPerBundle = Math.max(1, Number(slvComp.qtyPerBundle || 1));
            const sAllocPct = Math.max(1, Number(slvComp.allocationPct ?? 100));
            const sTargetUnits = Math.round((run.primaryUnits * sAllocPct) / 100);
            const sSleevesCount = Math.ceil(sTargetUnits / sBundle) * sQtyPerBundle;
            const idxNow = runComps.findIndex((c) => c.type === 'OUTER_CARTON');
            const multiSleeveSpec = {
              ...slvComp,
              type: 'SHRINK_SLEEVE',
              role:
                slvComp.role ||
                `Combo Shrink Sleeve (${sQtyPerBundle} per ${sBundle} Bottles${sAllocPct < 100 ? ` • ${sAllocPct}% Batch Share` : ''} • ${sSleevesCount.toLocaleString('en-IN')} Sleeves)`,
              material: slvComp.material,
              bundleSize: sBundle,
              qtyPerBundle: sQtyPerBundle,
              allocationPct: sAllocPct,
              customSleevesCount: sSleevesCount,
              perUnit: (sQtyPerBundle * (sAllocPct / 100)) / sBundle,
              uom: slvComp.uom || 'KGS',
              applyBuffer: slvComp.applyBuffer !== false
            };
            if (idxNow >= 0) runComps.splice(idxNow, 0, multiSleeveSpec);
            else runComps.push(multiSleeveSpec);
          });
        } else {
          const newCartonIdx = runComps.findIndex((c) => c.type === 'OUTER_CARTON');
          const singleSlvComp = kitSleeveComps[0];
          const sBundle = Math.max(1, Number(singleSlvComp?.bundleSize || run.comboBundleSize || 2));
          const sQtyPerBundle = Math.max(1, Number(singleSlvComp?.qtyPerBundle || 1));
          const sSleevesCount = Math.ceil(run.primaryUnits / sBundle) * sQtyPerBundle;
          const comboSleeveSpec = {
            type: 'SHRINK_SLEEVE',
            role:
              singleSlvComp?.role ||
              `Combo Offer Binding Shrink Sleeve (${sQtyPerBundle} per ${sBundle} Bottles • ${sSleevesCount.toLocaleString('en-IN')} Combo Packs)`,
            material: run.sleeveSku,
            bundleSize: sBundle,
            qtyPerBundle: sQtyPerBundle,
            allocationPct: 100,
            customSleevesCount: sSleevesCount,
            perUnit: sQtyPerBundle / sBundle,
            uom: 'KGS',
            applyBuffer: true
          };
          if (newCartonIdx >= 0) runComps.splice(newCartonIdx, 0, comboSleeveSpec);
          else runComps.push(comboSleeveSpec);
        }
      }

      runComps.forEach((comp) => {
        // Strictly exclude Bottles and Outer Boxes from the Weight-Based BOM Dispensing Suite
        if (isBottleOrOuterBoxSku(comp.material, comp.category)) {
          return;
        }
        // Apply Live Inline SKU Variant Override (allowed for Stickers, Combo Stickers, Pouches — Caps stay policy-locked!)
        const overrideKey = `${comp.type}::${comp.material}`;
        const canSwap =
          comp.type === 'LABEL_STICKER' ||
          comp.type === 'COMBO_STICKER' ||
          comp.type === 'PRIMARY_CONTAINER' ||
          comp.type === 'OUTER_CARTON';
        const chosenMaterial =
          canSwap && skuOverrides[overrideKey] ? skuOverrides[overrideKey] : comp.material;

        const matchedItem = packData.items.find(
          (it) =>
            it.n.toLowerCase() === chosenMaterial.toLowerCase() ||
            it.n.toLowerCase().includes(chosenMaterial.toLowerCase().slice(0, 24))
        );

        const skuName = matchedItem ? matchedItem.n : chosenMaterial;
        const category =
          matchedItem?.c ||
          (comp.type === 'SHRINK_SLEEVE'
            ? 'Sleeves'
            : comp.type === 'COMBO_STICKER'
            ? 'Stickers'
            : 'Packaging');
        const uom = matchedItem ? matchedItem.u : comp.uom;
        const isDiscrete = !String(uom).toUpperCase().includes('KG');
        const unitWeightGrams = matchedItem ? Number(matchedItem.unitWeightGrams || 0) : 0;
        const isComboSleeveRow = comp.type === 'SHRINK_SLEEVE' || category === 'Sleeves';
        const isComboStickerRow = comp.type === 'COMBO_STICKER';
        const effectiveSleeveGrams = unitWeightGrams > 0 ? unitWeightGrams : 2.5;
        const effectiveUnitsForComp =
          comp.allocatedUnits !== undefined ? comp.allocatedUnits : run.primaryUnits;

        let baseReq = 0;
        let ratioDisplay = '';
        let comboSetsReq = 0;

        if (comp.type === 'PRIMARY_CONTAINER') {
          if (isDiscrete) {
            baseReq = run.primaryUnits * (comp.perUnit || 1);
            ratioDisplay = `1 : 1 (${run.packSize} L Bottle • ${run.primaryUnits.toLocaleString('en-IN')} Nos)`;
          } else {
            const kgPerPouch = unitWeightGrams > 0 ? unitWeightGrams / 1000 : comp.perUnit;
            baseReq = +(run.primaryUnits * kgPerPouch).toFixed(3);
            ratioDisplay = `${(kgPerPouch * 1000).toFixed(1)}g/Pouch (${run.primaryUnits.toLocaleString('en-IN')} pcs)`;
          }
        } else if (comp.type === 'CLOSURE_CAP' || comp.type === 'CLOSURE_INNER_CAP') {
          baseReq = run.primaryUnits * (comp.perUnit || 1);
          ratioDisplay =
            comp.type === 'CLOSURE_INNER_CAP'
              ? '1 : 1 Inner Plug (Paired w/ 28mm PCO Long Neck)'
              : skuName === '28 MM PCO Long Neck Cap'
              ? '1 : 1 Outer Cap (Paired w/ 28mm Inner Cap)'
              : skuName === '28 MM Pull Push Cap Yellow'
              ? '1 : 1 Dishwash Yellow Pull-Push Dispenser'
              : `${comp.perUnit || 1} : 1 per Container`;
        } else if (comp.type === 'LABEL_STICKER') {
          const perBottleLabels =
            comp.variantType === 'PRIMARY_LABEL' || comp.variantType === 'SECONDARY_LABEL'
              ? Number(comp.perUnit || run.labelRatio || 1)
              : run.labelRatio;
          baseReq = effectiveUnitsForComp * perBottleLabels;
          if (comp.fragranceMeta && phenyleFragranceStrategy !== 'SINGLE') {
            const drumKgText =
              comp.allocatedDrumKg !== undefined ? `${comp.allocatedDrumKg} KG Flavour → ` : '';
            ratioDisplay = `${drumKgText}${effectiveUnitsForComp.toLocaleString('en-IN')} Nos Sticker (${comp.allocatedSharePct}%)`;
          } else if (comp.allocatedSharePct && comp.allocatedSharePct < 100) {
            ratioDisplay = `${comp.allocatedSharePct}% Variant Share (${effectiveUnitsForComp.toLocaleString('en-IN')} Units × ${perBottleLabels})`;
          } else {
            ratioDisplay =
              perBottleLabels === 2 ? '2 : 1 (Front & Back Labels)' : `${perBottleLabels} : 1 (Sticker / Unit)`;
          }
        } else if (isComboStickerRow) {
          baseReq = comp.allocatedComboStickers !== undefined ? comp.allocatedComboStickers : run.comboSets;
          const cBundle = Math.max(1, Number(comp.bundleSize || run.comboBundleSize || 2));
          ratioDisplay = `1 Combo Sticker / ${cBundle} Bottles (⌈${run.primaryUnits.toLocaleString('en-IN')} ÷ ${cBundle}⌉ = ${baseReq.toLocaleString('en-IN')} Nos)`;
        } else if (isComboSleeveRow) {
          const baseSleeves =
            comp.customSleevesCount !== undefined ? comp.customSleevesCount : run.comboSets;
          const sBundle = Math.max(1, Number(comp.bundleSize || run.comboBundleSize || 2));
          const sQtyPerBundle = Math.max(1, Number(comp.qtyPerBundle || 1));
          const sAllocPct = Number(comp.allocationPct ?? 100);
          const shouldBuf = applyBufferToAll || comp.applyBuffer;
          comboSetsReq = shouldBuf ? Math.ceil(baseSleeves * (1 + bufferPct / 100)) : baseSleeves;
          baseReq = isDiscrete
            ? baseSleeves
            : +((baseSleeves * effectiveSleeveGrams) / 1000).toFixed(3);
          ratioDisplay = `Combo ${sBundle}-Pack (${sQtyPerBundle} slv/set${sAllocPct < 100 ? ` • ${sAllocPct}% Share` : ''}): ${baseSleeves.toLocaleString('en-IN')} Sleeves @ ${effectiveSleeveGrams}g/pc`;
        } else if (comp.type === 'OUTER_CARTON') {
          const boxUpc = Math.max(1, Number(comp.unitsPerCarton || run.unitsPerCarton || 12));
          const boxAllocPct = Math.max(1, Number(comp.allocationPct ?? 100));
          const boxAllocatedUnits = Math.round((run.primaryUnits * boxAllocPct) / 100);
          baseReq = Math.ceil(boxAllocatedUnits / boxUpc);
          const runCombosPerBox = Math.max(1, Math.floor(boxUpc / run.comboBundleSize));
          const sharePrefix = boxAllocPct < 100 ? `${boxAllocPct}% Share (${boxAllocatedUnits.toLocaleString('en-IN')} Units) • ` : '';
          ratioDisplay = run.isCombo
            ? `${sharePrefix}${boxUpc} Nos/Box → Converts to ${runCombosPerBox} Combos/Box (${baseReq.toLocaleString('en-IN')} Boxes)`
            : `${sharePrefix}1 Box / ${boxUpc} Nos (⌈${boxAllocatedUnits.toLocaleString('en-IN')} ÷ ${boxUpc}⌉ = ${baseReq.toLocaleString('en-IN')} Boxes)`;
        } else {
          baseReq = effectiveUnitsForComp * (comp.perUnit || 1);
          ratioDisplay = `${comp.perUnit || 1} per Unit`;
        }

        const shouldApplyBuffer = applyBufferToAll || comp.applyBuffer;
        let finalReq = 0;
        if (isComboSleeveRow) {
          finalReq = isDiscrete
            ? comboSetsReq
            : +((comboSetsReq * effectiveSleeveGrams) / 1000).toFixed(3);
        } else {
          const rawWithBuf = shouldApplyBuffer ? baseReq * (1 + bufferPct / 100) : baseReq;
          finalReq = isDiscrete ? Math.ceil(rawWithBuf) : +rawWithBuf.toFixed(3);
        }

        const aggKey = `${comp.type}::${skuName.toLowerCase()}`;
        if (!aggMap.has(aggKey)) {
          aggMap.set(aggKey, {
            comp,
            fragranceMeta: comp.fragranceMeta || findPhenyleStickerBySku(skuName) || null,
            allocatedDrumKg: comp.allocatedDrumKg || null,
            allocatedSharePct: comp.allocatedSharePct || null,
            isComboStickerRow,
            overrideKey,
            canSwap,
            isOverridden: Boolean(canSwap && skuOverrides[overrideKey] && skuOverrides[overrideKey] !== comp.material),
            matchedItem,
            skuName,
            category,
            uom,
            isDiscrete,
            baseReq: 0,
            finalReq: 0,
            comboSetsRequired: 0,
            comboBundleSize: run.comboBundleSize,
            effectiveSleeveGrams,
            ratioDisplays: [],
            splitTags: [],
            shouldApplyBuffer
          });
        }
        const entry = aggMap.get(aggKey);
        entry.baseReq = +(entry.baseReq + baseReq).toFixed(3);
        entry.finalReq = isDiscrete
          ? entry.finalReq + finalReq
          : +(entry.finalReq + finalReq).toFixed(3);
        entry.comboSetsRequired += comboSetsReq;
        if (!entry.ratioDisplays.includes(ratioDisplay)) {
          entry.ratioDisplays.push(ratioDisplay);
        }
        if (isMultiPackSplit) {
          entry.splitTags.push(
            `${run.pct}% ${run.isCombo ? 'Combo' : 'Std'} (${fmtNum(finalReq)} ${uom})`
          );
        }
      });
    });

    const componentRows = [...aggMap.values()].map((agg) => {
      const {
        comp,
        fragranceMeta,
        allocatedDrumKg,
        allocatedSharePct,
        isComboStickerRow,
        overrideKey,
        canSwap,
        isOverridden,
        matchedItem,
        skuName,
        category,
        uom,
        isDiscrete,
        baseReq,
        finalReq,
        comboSetsRequired,
        comboBundleSize: rowBundleSize,
        effectiveSleeveGrams,
        ratioDisplays,
        splitTags,
        shouldApplyBuffer
      } = agg;

      const availStock = matchedItem ? Number(matchedItem.stock || 0) : 0;
      const criticalLimit = matchedItem ? Number(matchedItem.criticalLimit || 0) : 0;
      const reorderLimit = matchedItem ? Number(matchedItem.reorderLvl || 150) : 150;
      const sheetWeightGrams = matchedItem?.sheetWeightGrams
        ? Number(matchedItem.sheetWeightGrams)
        : fragranceMeta?.defaultSheetWeightGrams || (isComboStickerRow ? 15.0 : null);
      const stickersPerSheet = matchedItem?.stickersPerSheet
        ? Number(matchedItem.stickersPerSheet)
        : fragranceMeta?.defaultStickersPerSheet || (isComboStickerRow ? 6 : null);
      const unitWeightGrams = matchedItem?.unitWeightGrams
        ? Number(matchedItem.unitWeightGrams)
        : fragranceMeta?.defaultUnitWeightGrams || (isComboStickerRow ? 2.5 : 0);
      const tareWeightGrams = matchedItem ? Number(matchedItem.tareWeightGrams || 0) : 0;
      const isStickerRow =
        comp.type === 'LABEL_STICKER' || comp.type === 'COMBO_STICKER' || category === 'Stickers';
      const isComboSleeveRow = comp.type === 'SHRINK_SLEEVE' || category === 'Sleeves';
      const isWeightDispensedCategory = ['Caps', 'Sleeves', 'Stickers', 'Pouches & Sacks'].includes(category);
      const dispensingMode =
        (comp.type === 'PRIMARY_CONTAINER' && isDiscrete) || comp.type === 'OUTER_CARTON'
          ? 'COUNT_BASED'
          : 'WEIGHT_DISPENSED';

      const bufferAdded = +(finalReq - baseReq).toFixed(3);
      const requiredSheets =
        isStickerRow && stickersPerSheet > 0 ? Math.ceil(finalReq / stickersPerSheet) : 0;

      let targetNetWeightGrams = 0;
      if (isComboSleeveRow) {
        targetNetWeightGrams = +(comboSetsRequired * effectiveSleeveGrams).toFixed(2);
      } else if (!isDiscrete) {
        targetNetWeightGrams = +(finalReq * 1000).toFixed(2);
      } else if (isStickerRow && requiredSheets > 0 && sheetWeightGrams > 0) {
        targetNetWeightGrams = +(requiredSheets * sheetWeightGrams).toFixed(2);
      } else if (unitWeightGrams > 0) {
        targetNetWeightGrams = +(finalReq * unitWeightGrams).toFixed(2);
      }

      const pieceExactWeightGrams =
        isDiscrete && unitWeightGrams > 0 ? +(finalReq * unitWeightGrams).toFixed(2) : targetNetWeightGrams;
      const targetNetWeightKg =
        targetNetWeightGrams > 0 ? +(targetNetWeightGrams / 1000).toFixed(3) : 0;
      const targetGrossWeightGrams =
        targetNetWeightGrams > 0 ? +(targetNetWeightGrams + tareWeightGrams).toFixed(2) : 0;
      const targetGrossWeightKg =
        targetGrossWeightGrams > 0 ? +(targetGrossWeightGrams / 1000).toFixed(3) : 0;

      const actualWeighedKg = Number(actualScaleReadings[skuName] || 0);
      const actualEnteredGrams = actualWeighedKg > 0 ? +(actualWeighedKg * 1000).toFixed(1) : 0;
      let verifiedIssuedPieces = 0;
      let verifiedIssuedSheets = 0;
      if (actualEnteredGrams > 0 && dispensingMode === 'WEIGHT_DISPENSED') {
        if (isStickerRow && sheetWeightGrams > 0 && stickersPerSheet > 0) {
          verifiedIssuedSheets = Math.max(1, Math.round(actualEnteredGrams / sheetWeightGrams));
          verifiedIssuedPieces =
            unitWeightGrams > 0
              ? Math.max(1, Math.round(actualEnteredGrams / unitWeightGrams))
              : verifiedIssuedSheets * stickersPerSheet;
        } else if (isComboSleeveRow) {
          verifiedIssuedPieces = Math.max(1, Math.round(actualEnteredGrams / effectiveSleeveGrams));
        } else if (unitWeightGrams > 0) {
          verifiedIssuedPieces = Math.max(1, Math.round(actualEnteredGrams / unitWeightGrams));
        } else if (!isDiscrete && comp.perUnit > 0) {
          verifiedIssuedPieces = Math.max(1, Math.round(actualWeighedKg / comp.perUnit));
        }
      }

      const scaleVariancePct =
        actualWeighedKg > 0 && targetNetWeightKg > 0
          ? +(((actualWeighedKg - targetNetWeightKg) / targetNetWeightKg) * 100).toFixed(2)
          : null;

      let effectiveDeductQty = finalReq;
      let isScaleOverrideActive = false;
      if (useScaleVerifiedQty && actualWeighedKg > 0 && dispensingMode === 'WEIGHT_DISPENSED') {
        if (isDiscrete && verifiedIssuedPieces > 0) {
          effectiveDeductQty = verifiedIssuedPieces;
          isScaleOverrideActive = true;
        } else if (!isDiscrete) {
          effectiveDeductQty = +actualWeighedKg.toFixed(3);
          isScaleOverrideActive = true;
        }
      }

      const projectedRemaining = +(availStock - effectiveDeductQty).toFixed(3);
      const shortfall = effectiveDeductQty > availStock ? +(effectiveDeductQty - availStock).toFixed(3) : 0;
      const isShortfall = shortfall > 0 || availStock <= 0;

      const effectivePerPrimaryUnit =
        totalPrimaryUnits > 0 ? effectiveDeductQty / totalPrimaryUnits : comp.perUnit || 1;
      const maxSupportedUnits =
        effectivePerPrimaryUnit > 0
          ? Math.floor(Math.max(0, availStock) / effectivePerPrimaryUnit)
          : 0;
      const maxSupportedBatchInPackUnit =
        effectiveDeductQty > 0 && effectiveBatchInPackUnit > 0
          ? +((Math.max(0, availStock) / effectiveDeductQty) * effectiveBatchInPackUnit).toFixed(1)
          : 0;

      const postIssueHealth = isShortfall
        ? 'Shortfall'
        : classifyStockStatus(projectedRemaining, criticalLimit, reorderLimit);

      return {
        type: comp.type,
        role: comp.role,
        fragranceMeta,
        allocatedDrumKg,
        allocatedSharePct,
        isComboStickerRow: Boolean(isComboStickerRow),
        overrideKey,
        canSwap,
        isOverridden,
        materialSku: skuName,
        category,
        uom,
        isDiscrete,
        dispensingMode,
        isStickerRow,
        isComboSleeveRow,
        isWeightDispensedCategory,
        comboSetsRequired,
        comboBundleSize: isComboSleeveRow || isComboStickerRow ? rowBundleSize : undefined,
        sheetWeightGrams,
        stickersPerSheet,
        requiredSheets,
        unitWeightGrams,
        tareWeightGrams,
        targetNetWeightGrams,
        targetNetWeightKg,
        pieceExactWeightGrams,
        targetGrossWeightGrams,
        targetGrossWeightKg,
        actualWeighedKg,
        actualEnteredGrams,
        verifiedIssuedPieces,
        verifiedIssuedSheets,
        scaleVariancePct,
        needsWeightSetup: isWeightDispensedCategory && !(unitWeightGrams > 0),
        needsSheetSetup: isStickerRow && !(stickersPerSheet > 0 && sheetWeightGrams > 0),
        ratioDisplay: splitTags.length > 1 ? splitTags.join(' + ') : ratioDisplays.join(' • '),
        shouldApplyBuffer,
        baseRequiredQty: isDiscrete ? Math.ceil(baseReq) : +baseReq.toFixed(3),
        bufferAddedQty: bufferAdded,
        finalRequiredQty: finalReq,
        effectiveDeductQty,
        isScaleOverrideActive,
        availableStock: availStock,
        projectedRemainingStock: projectedRemaining,
        shortfallQty: shortfall,
        criticalLimit,
        reorderLimit,
        postIssueHealth,
        maxSupportedUnits,
        maxSupportedBatchInPackUnit,
        isShortfall
      };
    });

    const countBasedRows = componentRows.filter((r) => r.dispensingMode === 'COUNT_BASED');
    const weightDispensedRows = componentRows.filter((r) => r.dispensingMode === 'WEIGHT_DISPENSED');
    const shortfallRows = componentRows.filter((r) => r.isShortfall);
    const missingWeightRows = componentRows.filter((r) => r.needsWeightSetup);
    const totalScaleTargetGrams = weightDispensedRows.reduce(
      (sum, r) => sum + (r.targetNetWeightGrams || 0),
      0
    );
    const totalScaleGrossGrams = weightDispensedRows.reduce(
      (sum, r) => sum + (r.targetGrossWeightGrams || r.targetNetWeightGrams || 0),
      0
    );
    const totalActualWeighedKg = weightDispensedRows.reduce(
      (sum, r) => sum + (r.actualWeighedKg || 0),
      0
    );
    const verifiedScaleSkusCount = weightDispensedRows.filter((r) => r.actualWeighedKg > 0).length;
    const totalStickerSheets = componentRows.reduce(
      (sum, r) => sum + (r.requiredSheets || 0),
      0
    );
    const totalFlavourStickersRequired = componentRows
      .filter((r) => r.type === 'LABEL_STICKER')
      .reduce((sum, r) => sum + (r.effectiveDeductQty || 0), 0);
    const totalComboStickersRequired = componentRows
      .filter((r) => r.isComboStickerRow)
      .reduce((sum, r) => sum + (r.effectiveDeductQty || 0), 0);
    const totalComboSleevesRequired = componentRows.reduce(
      (sum, r) => sum + (r.comboSetsRequired || 0),
      0
    );

    // Full vs. Partial Master Carton & Combo Box Conversion Intelligence (12 Single Nos/Box → 6 Combos/Box)
    const fullCartonsCount = Math.floor(totalPrimaryUnits / unitsPerCarton);
    const looseRemainderUnits = totalPrimaryUnits % unitsPerCarton;
    const looseRemainderCombos = Math.ceil(looseRemainderUnits / activeBundleSize);
    const isPartialCarton = looseRemainderUnits > 0;
    const lowerFullCartonUnits = Math.max(unitsPerCarton, fullCartonsCount * unitsPerCarton);
    const upperFullCartonUnits = (fullCartonsCount + 1) * unitsPerCarton;
    const lowerFullCartonBatchQty = +(lowerFullCartonUnits * packSize).toFixed(2);
    const upperFullCartonBatchQty = +(upperFullCartonUnits * packSize).toFixed(2);

    // Bottleneck Detector (finds exact component with tightest batch capacity)
    let bottleneckRow = null;
    componentRows.forEach((r) => {
      if (!bottleneckRow || r.maxSupportedBatchInPackUnit < bottleneckRow.maxSupportedBatchInPackUnit) {
        bottleneckRow = r;
      }
    });

    const maxFeasiblePrimaryUnits = componentRows.reduce(
      (min, r) => Math.min(min, r.maxSupportedUnits),
      Infinity
    );
    const safeMaxUnits = maxFeasiblePrimaryUnits === Infinity ? 0 : maxFeasiblePrimaryUnits;
    const maxFeasibleBatchVolume = bottleneckRow
      ? Math.max(0, bottleneckRow.maxSupportedBatchInPackUnit)
      : +(safeMaxUnits * packSize).toFixed(1);

    // Smart Readiness Score (0–100%)
    const readySkuCount = componentRows.length - shortfallRows.length;
    const readinessScorePct =
      componentRows.length > 0 ? Math.round((readySkuCount / componentRows.length) * 100) : 100;

    // Duplicate Batch Ref Prevention Guard
    const alreadyIssuedOps = packData.tx.filter(
      (t) =>
        batchRefId.trim() &&
        String(t.r || '').trim().toLowerCase() === batchRefId.trim().toLowerCase() &&
        Number(t.o || 0) > 0
    );

    // Recent Batch Issuances from Daybook (Grouped by Batch Ref ID)
    const recentBatchGroupsMap = new Map();
    packData.tx
      .filter((t) => Number(t.o || 0) > 0 && /^BWO-/i.test(String(t.r || '')))
      .forEach((t) => {
        const ref = String(t.r).trim();
        if (!recentBatchGroupsMap.has(ref)) {
          recentBatchGroupsMap.set(ref, {
            batchRef: ref,
            date: t.d || '',
            line: String(t.p || '').split('•')[0].trim() || 'Packing Line',
            summary: String(t.p || ''),
            skuCount: 0,
            items: []
          });
        }
        const g = recentBatchGroupsMap.get(ref);
        g.skuCount += 1;
        g.items.push({ sku: t.i, qty: t.o });
      });
    const recentBatchIssuances = [...recentBatchGroupsMap.values()].slice(0, 6);

    const closureSystem = isMultiPackSplit
      ? activeRuns.some((r) => inferClosureSystemFromKit(r.kit) === 'PHENYL_DUAL_CAP')
        ? 'PHENYL_DUAL_CAP'
        : activeRuns.some((r) => inferClosureSystemFromKit(r.kit) === 'DISHWASH_PULL_PUSH')
        ? 'DISHWASH_PULL_PUSH'
        : 'INTEGRATED_LID'
      : inferClosureSystemFromKit(kit);
    const closureMeta = CLOSURE_SYSTEM_META[closureSystem] || CLOSURE_SYSTEM_META.INTEGRATED_LID;
    const capRows = componentRows.filter(
      (r) => r.type === 'CLOSURE_CAP' || r.type === 'CLOSURE_INNER_CAP'
    );
    const totalCapsTargetGrams = capRows.reduce((s, r) => s + (r.targetNetWeightGrams || 0), 0);

    // Phenyle Dual-Cap Balance Intelligence
    const pcoCapRow = componentRows.find((r) => r.materialSku === '28 MM PCO Long Neck Cap');
    const innerCapRow = componentRows.find((r) => r.materialSku === '28 MM Inner Cap');
    const phenylCapBalance =
      pcoCapRow && innerCapRow
        ? {
            pcoAvail: pcoCapRow.availableStock,
            innerAvail: innerCapRow.availableStock,
            maxPairedBottles: Math.min(pcoCapRow.availableStock, innerCapRow.availableStock),
            limitingCap:
              pcoCapRow.availableStock <= innerCapRow.availableStock
                ? '28 MM PCO Long Neck Cap'
                : '28 MM Inner Cap'
          }
        : null;

    return {
      kit,
      isPhenyleKit,
      activePhenyleBrandId,
      activePhenyleComboStickerMeta,
      activePhenyleVariants,
      isMultiPackSplit,
      activeRuns,
      totalSplitPct,
      closureSystem,
      closureMeta,
      capRows,
      totalCapsTargetGrams,
      phenylCapBalance,
      rawBatchQty,
      density,
      packSize,
      unitsPerCarton,
      combosPerCarton,
      labelRatio,
      bufferPct,
      isComboBatch: anyComboActive,
      comboBundleSize: activeBundleSize,
      totalComboSets,
      totalFlavourStickersRequired,
      totalComboStickersRequired,
      totalComboSleevesRequired,
      effectiveVolumeL,
      effectiveWeightKg,
      effectiveBatchInPackUnit,
      totalPrimaryUnits,
      totalMasterCartons,
      fullCartonsCount,
      looseRemainderUnits,
      looseRemainderCombos,
      isPartialCarton,
      lowerFullCartonUnits,
      upperFullCartonUnits,
      lowerFullCartonBatchQty,
      upperFullCartonBatchQty,
      componentRows,
      countBasedRows,
      weightDispensedRows,
      shortfallRows,
      missingWeightRows,
      totalScaleTargetGrams,
      totalScaleGrossGrams,
      totalActualWeighedKg,
      verifiedScaleSkusCount,
      totalStickerSheets,
      readinessScorePct,
      bottleneckRow,
      alreadyIssuedOps,
      recentBatchIssuances,
      hasShortfall: shortfallRows.length > 0,
      maxFeasiblePrimaryUnits: safeMaxUnits,
      maxFeasibleBatchVolume
    };
  }, [
    bomKits,
    selectedKitId,
    planningInputMode,
    targetOutputCount,
    phenyleFragranceStrategy,
    phenyleFlavourDrums,
    selectedPhenyleSingleSku,
    customFragranceShares,
    includeComboSticker,
    selectedComboStickerSku,
    isMultiPackSplit,
    splitRuns,
    skuOverrides,
    batchInputQty,
    batchInputUnit,
    customDensity,
    overridePackSize,
    overrideUnitsPerCarton,
    overrideLabelRatio,
    wastageBufferPct,
    applyBufferToAll,
    isComboBatch,
    comboBundleSize,
    selectedComboSleeveSku,
    useScaleVerifiedQty,
    actualScaleReadings,
    batchRefId,
    packData.items,
    packData.tx
  ]);

  // Smart Helper: Fill All Scale-Dispensed Rows with Exact Target Weight (kg)
  const handleFillAllScaleTargets = () => {
    const next = {};
    batchBomCalculation.weightDispensedRows.forEach((r) => {
      if (r.targetNetWeightKg > 0) {
        next[r.materialSku] = r.targetNetWeightKg.toFixed(3);
      }
    });
    setActualScaleReadings(next);
    notify(
      `⚖️ Auto-filled Exact Target Weights (kg) for ${Object.keys(next).length} scale-dispensed SKU(s). Adjust any actual digital scale variance before issuing.`
    );
  };

  // Smart Helper: Build Structured Floor Picklist Summary for WhatsApp / Clipboard Dispatch
  const buildSmartPicklistText = () => {
    const c = batchBomCalculation;
    const headerLines = [
      `📦 *NYGRA ERP — SMART PACKING ALLOCATION*`,
      `Batch Ref: *${batchRefId}* | Date: ${new Date().toISOString().slice(0, 10)}`,
      c.isMultiPackSplit
        ? `Mode: *Smart Multi-Pack Split (${c.activeRuns.length} Runs)* • Tank: ${c.effectiveVolumeL} L (${c.effectiveWeightKg} KG)`
        : `Product: *${c.kit.product}*`,
      `Bulk Batch: *${c.effectiveVolumeL} L* (~${c.effectiveWeightKg} KG) → *${c.totalPrimaryUnits.toLocaleString('en-IN')} Units* / *${c.totalMasterCartons.toLocaleString('en-IN')} Boxes*`,
      `Closure Policy: ${c.closureMeta.shortPill} | Combo Mode: ${c.isComboBatch ? `COMBO ${c.comboBundleSize}× (${c.totalComboSleevesRequired} Sleeves)` : 'STANDARD (0 Sleeves)'}`,
      `Line: ${selectedLine}`,
      ``,
      `*1. COUNT-BASED ITEMS:*`,
      ...c.countBasedRows.map(
        (r) => `• ${r.materialSku}: *${fmtNum(r.effectiveDeductQty)} ${r.uom}* (Stock: ${fmtNum(r.availableStock)})`
      ),
      ``,
      `*2. WEIGHT-DISPENSED ITEMS (Total Net: ${(c.totalScaleTargetGrams / 1000).toFixed(3)} kg):*`,
      ...c.weightDispensedRows.map((r) => {
        const extra = r.requiredSheets > 0
          ? ` | *${r.requiredSheets} Sheets*`
          : r.comboSetsRequired > 0
          ? ` | *${r.comboSetsRequired} Combo Sleeves*`
          : '';
        const wt = r.targetNetWeightKg > 0 ? ` → Target *${r.targetNetWeightKg.toFixed(3)} kg* (${Math.round(r.targetNetWeightGrams)}g)` : '';
        return `• ${r.materialSku}: *${fmtNum(r.effectiveDeductQty)} ${r.uom}*${extra}${wt}`;
      }),
      ``,
      `Readiness: ${c.readinessScorePct}% | Custodian: ${currentUser?.full_name || 'Suresh Babu'}`
    ];
    return headerLines.join('\n');
  };

  const handleCopyPicklistText = async () => {
    try {
      await navigator.clipboard.writeText(buildSmartPicklistText());
      notify(`📋 Copied Floor Picklist Summary for Batch ${batchRefId} to clipboard.`);
    } catch {
      notify('⚠️ Clipboard blocked — use Print Picklist Slip or WhatsApp Dispatch.');
    }
  };

  const handleShareWhatsAppPicklist = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(buildSmartPicklistText())}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Execute Atomic One-Click Scale-Verified Batch Picklist & Line Issuance (-Out)
  const handleExecuteBatchIssuance = async () => {
    if (batchBomCalculation.hasShortfall) {
      notify(`❌ ${NEGATIVE_STOCK_ERROR}`);
      return;
    }

    setIsIssuingBatch(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const payload = {
        batchRef: batchRefId,
        date: today,
        kitId: batchBomCalculation.kit.id,
        brand: batchBomCalculation.kit.brand,
        productName: batchBomCalculation.kit.product,
        productionLine: selectedLine,
        batchQty: batchBomCalculation.rawBatchQty,
        batchUnit: batchInputUnit,
        packSize: batchBomCalculation.packSize,
        packUnit: batchBomCalculation.kit.packUnit,
        wastageBufferPct: batchBomCalculation.bufferPct,
        totalPrimaryUnits: batchBomCalculation.totalPrimaryUnits,
        totalMasterCartons: batchBomCalculation.totalMasterCartons,
        closureSystem: batchBomCalculation.closureSystem,
        isComboBatch: batchBomCalculation.isComboBatch,
        comboBundleSize: batchBomCalculation.comboBundleSize,
        comboSetsCount: batchBomCalculation.totalComboSets,
        adminOverride: batchBomCalculation.hasShortfall && adminOverrideAuthorized,
        adminOverrideReason: adminOverrideReason.trim(),
        user_id: currentUser?.id || 'USR-16',
        by_user: currentUser?.full_name || 'Suresh Babu',
        by_role: currentUser?.role_title || 'Packing Materials Manager',
        items: batchBomCalculation.componentRows.map((r) => ({
          type: r.type,
          category: r.category,
          materialSku: r.materialSku,
          role: r.role,
          issueQty: r.effectiveDeductQty,
          uom: r.uom,
          requiredSheets: r.requiredSheets || 0,
          stickersPerSheet: r.stickersPerSheet || null,
          sheetWeightGrams: r.sheetWeightGrams || null,
          targetWeightGrams: r.targetNetWeightGrams || 0,
          targetWeightKg: r.targetNetWeightKg || 0,
          actualWeighedKg: r.actualWeighedKg || 0,
          actualScaleWeightGrams: r.actualEnteredGrams || 0,
          verifiedIssuedPieces: r.verifiedIssuedPieces || 0,
          verifiedIssuedSheets: r.verifiedIssuedSheets || 0
        }))
      };

      let issuedOk = false;
      if (onBatchIssuePacking) {
        const res = await onBatchIssuePacking(payload);
        if (res && res.success) {
          issuedOk = true;
        } else if (res && res.error) {
          notify(`❌ ${res.error}`);
          return;
        }
      }

      if (!issuedOk && onAddGodownOp) {
        for (const comp of payload.items) {
          await onAddGodownOp({
            k: 'tx',
            m: 'pk',
            d: today,
            i: comp.materialSku,
            o: comp.issueQty,
            n: 0,
            p: `${selectedLine} • [${batchBomCalculation.kit.product}${batchBomCalculation.isComboBatch ? ` • COMBO ${batchBomCalculation.comboBundleSize}×` : ''}] (${comp.role}${
              comp.actualWeighedKg
                ? ` | Scale Weighed: ${comp.actualWeighedKg.toFixed(3)} kg${comp.verifiedIssuedPieces ? ` → ${comp.verifiedIssuedPieces} pcs verified` : ''}`
                : comp.targetWeightKg
                ? ` | Target Wt: ${comp.targetWeightKg.toFixed(3)} kg`
                : ''
            }${comp.requiredSheets ? ` • ${comp.requiredSheets} Sheets` : ''})`,
            r: batchRefId,
            by_role: payload.by_role,
            by_user: payload.by_user
          });
        }
        issuedOk = true;
      }

      if (issuedOk) {
        setLastIssuedPicklist({
          ...payload,
          timestamp: new Date().toLocaleTimeString('en-IN'),
          rows: batchBomCalculation.componentRows
        });
        setBatchRefId(`BWO-2026-${Math.floor(1140 + Math.random() * 850)}`);
        setActualScaleReadings({});
        setAdminOverrideAuthorized(false);
        setAdminOverrideReason('');
        notify(
          `✅ Atomic Scale-Verified Picklist Issued (${payload.batchRef}): Deducted ${payload.items.length} BOM SKUs (${
            batchBomCalculation.isComboBatch
              ? `COMBO ${batchBomCalculation.comboBundleSize}× w/ Shrink Sleeve`
              : 'Standard Single-Unit — 0 Sleeves'
          }) to ${selectedLine}`
        );
      }
    } catch (err) {
      notify(`❌ Error issuing batch packaging picklist: ${err.message}`);
    } finally {
      setIsIssuingBatch(false);
    }
  };

  // Export Scale-Verified Picklist CSV
  const handleExportPicklistCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const rows = [
      ['NYGRA ERP — SCALE-VERIFIED BATCH PACKAGING BOM PICKLIST'],
      ['Batch Reference ID', batchRefId, 'Date', new Date().toISOString().slice(0, 10)],
      ['Product Kit', batchBomCalculation.kit.product, 'Brand', batchBomCalculation.kit.brand],
      ['Closure System', batchBomCalculation.closureMeta.label, 'Combo Mode', batchBomCalculation.isComboBatch ? `COMBO PACK (${batchBomCalculation.comboBundleSize} Units/Sleeve)` : 'STANDARD SINGLE-UNIT (0 Sleeves)'],
      ['Batch Volume (L)', batchBomCalculation.effectiveVolumeL, 'Batch Weight (KG)', batchBomCalculation.effectiveWeightKg],
      ['Target Pack Size', `${batchBomCalculation.packSize} ${batchBomCalculation.kit.packUnit}`, 'Primary Containers', batchBomCalculation.totalPrimaryUnits],
      ['Units / Master Carton', batchBomCalculation.unitsPerCarton, 'Outer Master Cartons', batchBomCalculation.totalMasterCartons],
      ['Wastage Buffer %', `${batchBomCalculation.bufferPct}%`, 'Production Line', selectedLine],
      [],
      [
        'Dispensing Mode',
        'Component Role',
        'Packing Material SKU',
        'Category',
        'Sheet Weight (g)',
        'Stickers / Sheet',
        'Unit Weight (g/pc)',
        'Planned Issue Qty',
        'Deducted Qty (-Out)',
        'UOM',
        'Equivalent Sheets / Sleeves',
        'Target Dispensing Weight (kg)',
        'Target Dispensing Weight (g)',
        'Actual Weighed (kg)',
        'Scale-Derived Verified Pieces',
        'Available in Godown',
        'Projected Remaining',
        'Status'
      ]
    ];
    batchBomCalculation.componentRows.forEach((r) => {
      rows.push([
        r.dispensingMode === 'COUNT_BASED' ? 'Count-Based' : 'Weight-Dispensed',
        r.role,
        r.materialSku,
        r.category,
        r.sheetWeightGrams || '',
        r.stickersPerSheet || '',
        r.unitWeightGrams ? r.unitWeightGrams.toFixed(4) : 'Unset',
        r.finalRequiredQty,
        r.effectiveDeductQty,
        r.uom,
        r.requiredSheets
          ? `${r.requiredSheets} Sheets`
          : r.comboSetsRequired
          ? `${r.comboSetsRequired} Combo Sleeves`
          : '',
        r.targetNetWeightKg ? r.targetNetWeightKg.toFixed(3) : 'N/A',
        r.targetNetWeightGrams || 'N/A',
        r.actualWeighedKg ? r.actualWeighedKg.toFixed(3) : '',
        r.verifiedIssuedPieces || '',
        r.availableStock,
        r.projectedRemainingStock,
        r.isShortfall ? 'CRITICAL SHORTFALL' : 'READY'
      ]);
    });
    downloadCsv(`NYGRA_Scale_Picklist_${batchRefId}.csv`, rows);
  };

  // Open "Edit Packaging BOM Kit Ratios" Modal hydrated with Multi-Stickers, Dual Closure (Outer Cap + Inner Plug), Multi-Boxes & Multi-Sleeves
  const openKitEditorForKit = (kit) => {
    if (!kit) return;
    const cs = inferClosureSystemFromKit(kit);
    const pri = kit.components.find((c) => c.type === 'PRIMARY_CONTAINER');
    const outerCapComp = kit.components.find((c) => c.type === 'CLOSURE_CAP');
    const innerCapComp = kit.components.find((c) => c.type === 'CLOSURE_INNER_CAP');

    // Hydrate Stickers (supports multiple LABEL_STICKER + COMBO_STICKER rows)
    const rawStickers = kit.components.filter(
      (c) => c.type === 'LABEL_STICKER' || c.type === 'COMBO_STICKER'
    );
    const hydratedLabels =
      rawStickers.length > 0
        ? rawStickers.map((c, idx) => {
            const isComboStk = c.type === 'COMBO_STICKER' || c.variantType === 'COMBO_STICKER';
            const pMeta = findPhenyleStickerBySku(c.material);
            const vType = isComboStk
              ? 'COMBO_STICKER'
              : c.variantType || (pMeta ? 'FLAVOUR_VARIANT' : 'PRIMARY_LABEL');
            const defaultShare =
              c.sharePct !== undefined
                ? Number(c.sharePct)
                : rawStickers.filter((x) => x.type !== 'COMBO_STICKER').length > 1
                ? +(100 / rawStickers.filter((x) => x.type !== 'COMBO_STICKER').length).toFixed(1)
                : 100;
            return {
              id: `LBL-${idx + 1}-${Date.now()}`,
              material: c.material,
              variantType: vType,
              role:
                c.role ||
                (isComboStk
                  ? `Combo Offer Sticker (1 per ${c.bundleSize || kit.comboBundleSize || 2} Bottles)`
                  : pMeta
                  ? `${pMeta.brandLabel} Phenyle 1L — ${pMeta.variant}`
                  : 'Primary Label Sticker'),
              perUnit: Number(c.perUnit || (isComboStk ? 0.5 : kit.labelRatio || 1)),
              sharePct: isComboStk ? 100 : defaultShare,
              bundleSize: Number(c.bundleSize || kit.comboBundleSize || 2),
              applyBuffer: c.applyBuffer !== false
            };
          })
        : [];

    // Hydrate Shrink Sleeves (supports multiple SHRINK_SLEEVE types & quantities)
    const rawSleeves = kit.components.filter((c) => c.type === 'SHRINK_SLEEVE');
    const hydratedSleeves =
      rawSleeves.length > 0
        ? rawSleeves.map((c, idx) => ({
            id: `SLV-${idx + 1}-${Date.now()}`,
            material: c.material || kit.comboSleeveSku || 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
            sleeveType: c.sleeveType || 'TWIN_BIND',
            role:
              c.role ||
              `Combo Binding Shrink Sleeve (${c.qtyPerBundle || 1} per ${c.bundleSize || kit.comboBundleSize || 2} Bottles)`,
            bundleSize: Math.max(1, Number(c.bundleSize || kit.comboBundleSize || 2)),
            qtyPerBundle: Math.max(1, Number(c.qtyPerBundle || 1)),
            allocationPct: Math.max(1, Number(c.allocationPct ?? 100)),
            applyBuffer: c.applyBuffer !== false
          }))
        : [
            {
              id: `SLV-1-${Date.now()}`,
              material: kit.comboSleeveSku || 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
              sleeveType: 'TWIN_BIND',
              role: `Combo Twin-Pack Binding Shrink Sleeve (1 per ${kit.comboBundleSize || 2} Bottles)`,
              bundleSize: Math.max(1, Number(kit.comboBundleSize || 2)),
              qtyPerBundle: 1,
              allocationPct: 100,
              applyBuffer: true
            }
          ];

    // Hydrate Outer Boxes / Master Cartons (from kit.masterOuterBoxes OR components)
    const rawBoxes =
      Array.isArray(kit.masterOuterBoxes) && kit.masterOuterBoxes.length > 0
        ? kit.masterOuterBoxes
        : kit.components.filter((c) => c.type === 'OUTER_CARTON');
    const hydratedBoxes =
      rawBoxes.length > 0
        ? rawBoxes.map((c, idx) => {
            const matLower = String(c.material || '').toLowerCase();
            const inferredStyle =
              c.boxStyle ||
              (matLower.includes('plain')
                ? 'PLAIN_BOX'
                : matLower.includes('sack')
                ? 'SECONDARY_SACK'
                : 'PRINTED_BOX');
            return {
              id: `BOX-${idx + 1}-${Date.now()}`,
              material: c.material,
              boxStyle: inferredStyle,
              role: c.role || `Outer Master Carton (${c.unitsPerCarton || kit.unitsPerCarton || 12} Units/Box)`,
              unitsPerCarton: Math.max(1, Number(c.unitsPerCarton || kit.unitsPerCarton || 12)),
              allocationPct: Math.max(
                1,
                Number(c.allocationPct ?? (rawBoxes.length > 1 ? +(100 / rawBoxes.length).toFixed(1) : 100))
              ),
              applyBuffer: c.applyBuffer !== false
            };
          })
        : [
            {
              id: `BOX-1-${Date.now()}`,
              material: 'Outer Box - Phenyl Plain',
              boxStyle: 'PLAIN_BOX',
              role: `Outer Master Carton (${kit.unitsPerCarton || 12} Units/Box)`,
              unitsPerCarton: Math.max(1, Number(kit.unitsPerCarton || 12)),
              allocationPct: 100,
              applyBuffer: true
            }
          ];

    const hasOuterCap = Boolean(outerCapComp) || cs === 'PHENYL_DUAL_CAP' || cs === 'DISHWASH_PULL_PUSH';
    const hasInnerCap = Boolean(innerCapComp) || cs === 'PHENYL_DUAL_CAP';
    const isPouchKit = cs === 'POUCH_HEAT_SEAL' || String(kit.productFamily || '').toLowerCase().includes('powder');

    setActiveTab('kits');
    setKitEditorModal({
      open: true,
      isEdit: true,
      id: kit.id,
      product: kit.product,
      brand: kit.brand,
      productFamily: kit.productFamily,
      packSize: kit.packSize,
      packUnit: kit.packUnit,
      density: kit.density,
      unitsPerCarton: kit.unitsPerCarton,
      labelRatio: kit.labelRatio,
      defaultBufferPct: kit.defaultBufferPct ?? 2,
      damageBufferPct: kit.damageBufferPct ?? kit.defaultBufferPct ?? 2,
      sampleDiffPct: kit.sampleDiffPct ?? 1,
      sampleFixedQty: kit.sampleFixedQty ?? 0,
      simBatchVolume: 1000,
      simBatchUnit: kit.packUnit || 'L',
      includeBottle: typeof kit.includeBottle === 'boolean' ? kit.includeBottle : !isPouchKit,
      bottleSku: kit.defaultBottleSku || (pri?.material && String(pri.material).toLowerCase().startsWith('bottle') ? pri.material : 'Bottle - 1000 ML Phenyl Pet 26g'),
      includeOuterBoxes: hydratedBoxes.length > 0,
      closureSystem: cs,
      includeOuterCap: hasOuterCap,
      outerCapSku:
        outerCapComp?.material ||
        (cs === 'DISHWASH_PULL_PUSH' ? '28 MM Pull Push Cap Yellow' : '28 MM PCO Long Neck Cap'),
      outerCapPerUnit: Number(outerCapComp?.perUnit || 1),
      outerCapRole:
        outerCapComp?.role ||
        (cs === 'DISHWASH_PULL_PUSH'
          ? 'Dishwash Pull-Push Dispenser Cap Yellow (1:1)'
          : 'Phenyle Outer Screw Cap (1:1)'),
      outerCapApplyBuffer: outerCapComp ? outerCapComp.applyBuffer !== false : true,
      includeInnerCap: hasInnerCap,
      innerCapSku: innerCapComp?.material || '28 MM Inner Cap',
      innerCapPerUnit: Number(innerCapComp?.perUnit || 1),
      innerCapRole: innerCapComp?.role || 'Phenyle Inner Leak-Proof Plug (1:1)',
      innerCapApplyBuffer: innerCapComp ? innerCapComp.applyBuffer !== false : true,
      labelEntries: hydratedLabels,
      stickerSearchFilter: '',
      isComboSKU: Boolean(kit.isComboSKU),
      comboBundleSize: kit.comboBundleSize || 2,
      sleeveEntries: hydratedSleeves,
      cartonEntries: hydratedBoxes,
      primarySku: pri?.material || 'Bottle - 1000 ML Phenyl Pet 26g',
      labelSku: hydratedLabels[0]?.material || 'NONE',
      sleeveSku: hydratedSleeves[0]?.material || kit.comboSleeveSku || 'NONE',
      sleevePerUnit: hydratedSleeves[0] ? +(1 / hydratedSleeves[0].bundleSize).toFixed(4) : 0.5,
      cartonSku: hydratedBoxes[0]?.material || 'Outer Box - Phenyl Plain'
    });
  };

  const openNewKitEditor = () => {
    setActiveTab('kits');
    setKitEditorModal({
      open: true,
      isEdit: false,
      id: '',
      product: '',
      brand: 'NYGRA',
      productFamily: 'Disinfectant Phenyle',
      packSize: 1.0,
      packUnit: 'L',
      density: 1.0,
      unitsPerCarton: 12,
      labelRatio: 1,
      defaultBufferPct: 2,
      damageBufferPct: 2,
      sampleDiffPct: 1,
      sampleFixedQty: 0,
      simBatchVolume: 1000,
      simBatchUnit: 'L',
      includeBottle: true,
      bottleSku: 'Bottle - 1000 ML Phenyl Pet 26g',
      includeOuterBoxes: true,
      closureSystem: 'PHENYL_DUAL_CAP',
      includeOuterCap: true,
      outerCapSku: '28 MM PCO Long Neck Cap',
      outerCapPerUnit: 1,
      outerCapRole: 'Phenyle Outer Screw Cap (1:1)',
      outerCapApplyBuffer: true,
      includeInnerCap: true,
      innerCapSku: '28 MM Inner Cap',
      innerCapPerUnit: 1,
      innerCapRole: 'Phenyle Inner Leak-Proof Plug (1:1)',
      innerCapApplyBuffer: true,
      labelEntries: [
        {
          id: `LBL-1-${Date.now()}`,
          material: 'Sticker - Nygra Phenyle Jasmine 1 Ltr',
          variantType: 'FLAVOUR_VARIANT',
          role: 'Nygra Phenyle 1L Flavour Sticker — Jasmine',
          perUnit: 1,
          sharePct: 100,
          bundleSize: 2,
          applyBuffer: true
        }
      ],
      stickerSearchFilter: '',
      isComboSKU: false,
      comboBundleSize: 2,
      sleeveEntries: [
        {
          id: `SLV-1-${Date.now()}`,
          material: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
          sleeveType: 'TWIN_BIND',
          role: 'Combo Twin-Pack Binding Shrink Sleeve (1 per 2 Bottles)',
          bundleSize: 2,
          qtyPerBundle: 1,
          allocationPct: 100,
          applyBuffer: true
        }
      ],
      cartonEntries: [
        {
          id: `BOX-1-${Date.now()}`,
          material: 'Outer Box - Phenyl Plain',
          boxStyle: 'PLAIN_BOX',
          role: 'Outer Master Carton (12×1L)',
          unitsPerCarton: 12,
          allocationPct: 100,
          applyBuffer: false
        }
      ],
      primarySku: 'Bottle - 1000 ML Phenyl Pet 26g',
      labelSku: 'Sticker - Nygra Phenyle Jasmine 1 Ltr',
      sleeveSku: 'NONE',
      sleevePerUnit: 0.5,
      cartonSku: 'Outer Box - Phenyl Plain'
    });
  };

  // Save New or Edited Packaging Journal Kit (Atomic DB Save & Immediate Sync to Batch Packaging Allocation)
  const handleSaveBomKitDefinition = async (e, extraMeta = {}) => {
    e.preventDefault();
    const m = kitEditorModal;
    if (!m.product.trim()) return;
    const kitId = m.isEdit && m.id ? m.id : `BOM-${m.brand.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`;
    const primaryItem = packData.items.find((x) => x.n === m.primarySku);
    const primaryUom = primaryItem?.u || 'NOS';
    const isPrimaryKg = String(primaryUom).toUpperCase().includes('KG');
    const isCombo = Boolean(m.isComboSKU);
    const bundleSize = Math.max(1, Math.round(Number(m.comboBundleSize || 2)));

    // Derive closureSystem tag from checkboxes if needed
    let closureSystem = m.closureSystem || 'INTEGRATED_LID';
    if (m.includeOuterCap && m.includeInnerCap) {
      closureSystem = 'PHENYL_DUAL_CAP';
    } else if (m.includeOuterCap && !m.includeInnerCap) {
      closureSystem =
        m.outerCapSku === '28 MM Pull Push Cap Yellow' ? 'DISHWASH_PULL_PUSH' : m.closureSystem || 'DISHWASH_PULL_PUSH';
    } else if (!m.includeOuterCap && !m.includeInnerCap) {
      closureSystem = isPrimaryKg ? 'POUCH_HEAT_SEAL' : 'INTEGRATED_LID';
    }

    const newComponents = [];

    // Only include PRIMARY_CONTAINER if it is a Laminated Pouch / Sack (Pouches & Sacks category), NEVER a Bottle
    if (m.primarySku && m.primarySku !== 'NONE' && !isBottleOrOuterBoxSku(m.primarySku, primaryItem?.c)) {
      newComponents.push({
        type: 'PRIMARY_CONTAINER',
        role: `Primary Laminated Pouch (${m.packSize}${m.packUnit})`,
        material: m.primarySku,
        perUnit: isPrimaryKg ? 0.048 : 1,
        uom: primaryUom,
        applyBuffer: isPrimaryKg
      });
    }

    // 2. CLOSURE SYSTEM: Separate Outer Cap & Inner Leak-Proof Plug
    if (m.includeOuterCap && m.outerCapSku && m.outerCapSku !== 'NONE') {
      newComponents.push({
        type: 'CLOSURE_CAP',
        role:
          m.outerCapRole?.trim() ||
          (m.outerCapSku === '28 MM Pull Push Cap Yellow'
            ? `Dishwash Pull-Push Dispenser Cap (${m.outerCapPerUnit || 1}:1)`
            : `Outer Screw Cap (${m.outerCapPerUnit || 1}:1)`),
        material: m.outerCapSku,
        perUnit: Math.max(0.1, Number(m.outerCapPerUnit || 1)),
        uom: 'NOS',
        applyBuffer: m.outerCapApplyBuffer !== false
      });
    }

    if (m.includeInnerCap && m.innerCapSku && m.innerCapSku !== 'NONE') {
      newComponents.push({
        type: 'CLOSURE_INNER_CAP',
        role:
          m.innerCapRole?.trim() ||
          `Inner Leak-Proof Plug (${m.innerCapPerUnit || 1}:1)`,
        material: m.innerCapSku,
        perUnit: Math.max(0.1, Number(m.innerCapPerUnit || 1)),
        uom: 'NOS',
        applyBuffer: m.innerCapApplyBuffer !== false
      });
    }

    // 1. STICKERS SELECTION: Multiple Sticker Variants & Types (Fragrance Options, Front+Back, Combo Offer Sticker)
    const validLabels = (m.labelEntries || []).filter(
      (l) => l && l.material && l.material !== 'NONE'
    );
    validLabels.forEach((lbl) => {
      const isComboStk = lbl.variantType === 'COMBO_STICKER';
      const cBundle = Math.max(1, Number(lbl.bundleSize || bundleSize || 2));
      const sharePctVal = Math.max(1, Number(lbl.sharePct ?? 100));
      const perUnitVal = isComboStk
        ? +(1 / cBundle).toFixed(4)
        : Number(lbl.perUnit || m.labelRatio || 1);
      newComponents.push({
        type: isComboStk ? 'COMBO_STICKER' : 'LABEL_STICKER',
        variantType: lbl.variantType || 'FLAVOUR_VARIANT',
        role:
          lbl.role?.trim() ||
          (isComboStk
            ? `Combo Offer Sticker (1 per ${cBundle} Units)`
            : sharePctVal < 100
            ? `Variant Sticker (${sharePctVal}% Batch Share • ${perUnitVal}:1)`
            : perUnitVal === 2
            ? 'Front & Back Stickers (2:1)'
            : 'Primary Label Sticker (1:1)'),
        material: lbl.material,
        perUnit: perUnitVal,
        sharePct: isComboStk ? 100 : sharePctVal,
        bundleSize: isComboStk ? cBundle : undefined,
        uom: 'NOS',
        applyBuffer: lbl.applyBuffer !== false
      });
    });

    // 3. COMBO SHRINK SLEEVE: Multiple Shrink Sleeve Types & Quantities within the Same Kit
    const validSleeves = isCombo
      ? (m.sleeveEntries || []).filter((s) => s && s.material && s.material !== 'NONE')
      : [];
    validSleeves.forEach((slv) => {
      const sBundle = Math.max(1, Number(slv.bundleSize || bundleSize || 2));
      const sQty = Math.max(1, Number(slv.qtyPerBundle || 1));
      const sAlloc = Math.max(1, Number(slv.allocationPct ?? 100));
      newComponents.push({
        type: 'SHRINK_SLEEVE',
        sleeveType: slv.sleeveType || 'TWIN_BIND',
        role:
          slv.role?.trim() ||
          `Combo Shrink Sleeve (${sQty} per ${sBundle} Units${sAlloc < 100 ? ` • ${sAlloc}% Share` : ''})`,
        material: slv.material,
        bundleSize: sBundle,
        qtyPerBundle: sQty,
        allocationPct: sAlloc,
        perUnit: +((sQty * (sAlloc / 100)) / sBundle).toFixed(4),
        uom: 'KGS',
        applyBuffer: slv.applyBuffer !== false
      });
    });

    // 4. MASTER OUTER BOXES (Saved as Master Configuration on the kit — Plain & Printed multi-box with % share)
    const savedMasterBoxes = m.includeOuterBoxes
      ? (m.cartonEntries || [])
          .filter((b) => b && b.material && b.material !== 'NONE')
          .map((box) => ({
            id: box.id || `BOX-${Date.now()}`,
            material: box.material,
            boxStyle: box.boxStyle || (String(box.material).toLowerCase().includes('plain') ? 'PLAIN_BOX' : 'PRINTED_BOX'),
            role:
              box.role?.trim() ||
              `Outer Master Carton (${box.unitsPerCarton || m.unitsPerCarton || 12} Units/Box • ${box.allocationPct ?? 100}% Share)`,
            unitsPerCarton: Math.max(1, Number(box.unitsPerCarton || m.unitsPerCarton || 12)),
            allocationPct: Math.max(1, Math.min(100, Number(box.allocationPct ?? 100))),
            applyBuffer: box.applyBuffer !== false
          }))
      : [];

    // Also include PP Woven Sacks in weight-based components if selected
    const validSacks = (m.cartonEntries || []).filter(
      (b) => b && b.material && b.material !== 'NONE' && !isBottleOrOuterBoxSku(b.material)
    );
    validSacks.forEach((box) => {
      const bUpc = Math.max(1, Number(box.unitsPerCarton || m.unitsPerCarton || 12));
      const bAlloc = Math.max(1, Number(box.allocationPct ?? 100));
      newComponents.push({
        type: 'OUTER_CARTON',
        boxStyle: 'SECONDARY_SACK',
        role:
          box.role?.trim() ||
          `Master PP Woven Sack (${bUpc} Units/Sack${bAlloc < 100 ? ` • ${bAlloc}% Share` : ''})`,
        material: box.material,
        unitsPerCarton: bUpc,
        allocationPct: bAlloc,
        perUnit: +((bAlloc / 100) / bUpc).toFixed(4),
        uom: 'NOS',
        applyBuffer: Boolean(box.applyBuffer)
      });
    });

    const primaryBoxUpc = Math.max(1, Number(savedMasterBoxes[0]?.unitsPerCarton || m.unitsPerCarton || 12));
    const dmgPct = Math.max(0, Number(m.damageBufferPct ?? m.defaultBufferPct ?? 2));
    const smpPct = Math.max(0, Number(m.sampleDiffPct ?? 1));
    const smpFixed = Math.max(0, Math.round(Number(m.sampleFixedQty ?? 0)));

    // Derive flavour codes & stickerMode for downstream Batch Packaging Allocation sync
    const flavourStickers = validLabels.filter((l) => l.variantType === 'FLAVOUR_VARIANT');
    const derivedFlavourCodes = flavourStickers
      .map((l) => findPhenyleStickerBySku(l.material)?.fragranceCode)
      .filter(Boolean);
    const derivedStickerMode = flavourStickers.length > 1 ? 'MULTI_FLAVOUR' : 'SINGLE';

    const newKit = {
      id: kitId,
      product: m.product.trim(),
      brand: m.brand,
      productFamily: m.productFamily,
      packSize: Number(m.packSize || 1),
      packUnit: m.packUnit || 'L',
      density: Number(m.density || 1.0),
      unitsPerCarton: primaryBoxUpc,
      labelRatio: Number(m.labelRatio || 1),
      defaultBufferPct: +(dmgPct + smpPct).toFixed(2),
      damageBufferPct: dmgPct,
      sampleDiffPct: smpPct,
      sampleFixedQty: smpFixed,
      includeBottle: m.includeBottle !== false,
      defaultBottleSku: m.includeBottle !== false && m.bottleSku && m.bottleSku !== 'NONE' ? m.bottleSku : '',
      stickerMode: derivedStickerMode,
      selectedFlavourCodes: derivedFlavourCodes.length > 0 ? derivedFlavourCodes : undefined,
      estimatedUnitCost: Number(extraMeta?.estimatedUnitCost || 0),
      totalUnitTareGrams: Number(extraMeta?.totalUnitTareGrams || 0),
      masterOuterBoxes: savedMasterBoxes,
      closureSystem,
      isComboSKU: isCombo,
      comboBundleSize: bundleSize,
      comboSleeveSku:
        validSleeves[0]?.material || 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
      components: newComponents
    };

    const saveResult = await persistKitToDb(newKit);
    if (!saveResult?.ok) {
      notify(`⚠ Failed to save Packaging Kit "${newKit.product}": ${saveResult?.error || 'Server error'}`);
      return;
    }

    setBomKits((prev) => {
      const exists = prev.some((k) => k.id === kitId);
      if (exists) {
        return prev.map((k) => (k.id === kitId ? newKit : k));
      }
      return [newKit, ...prev];
    });

    setKitEditorModal((p) => ({ ...p, open: false }));
    setSelectedKitId(kitId);
    setOverridePackSize(newKit.packSize);
    setOverrideUnitsPerCarton(newKit.unitsPerCarton);
    setOverrideLabelRatio(newKit.labelRatio);
    setIsComboBatch(newKit.isComboSKU);
    setComboBundleSize(newKit.comboBundleSize);
    if (validSleeves[0]?.material) {
      setSelectedComboSleeveSku(validSleeves[0].material);
    }

    // If user configured multiple flavour stickers on a Phenyle kit, sync the calculator strategy to 'KIT_DEFINED' & update 200KG drums
    const nonComboStickers = validLabels.filter((l) => l.variantType !== 'COMBO_STICKER');
    if (closureSystem === 'PHENYL_DUAL_CAP' && nonComboStickers.length > 1) {
      setPhenyleFragranceStrategy('KIT_DEFINED');
      const nextDrums = { JAS: 0, ROS: 0, LMG: 0, LAV: 0, LEM: 0 };
      nonComboStickers.forEach((lbl) => {
        const pMeta = findPhenyleStickerBySku(lbl.material);
        if (pMeta?.fragranceCode) {
          nextDrums[pMeta.fragranceCode] = Math.round(
            (Number(batchInputQty || 1000) * Number(lbl.sharePct || 20)) / 100
          );
        }
      });
      setPhenyleFlavourDrums(nextDrums);
    }

    notify(
      `✅ Saved & Synced "${newKit.product}" in Packaging Journal Studio — Bottle: ${newKit.defaultBottleSku || 'Pouch'}, ${nonComboStickers.length} Sticker(s), ${
        m.includeOuterCap && m.includeInnerCap
          ? 'Dual-Cap (Outer + Inner Plug)'
          : m.includeOuterCap
          ? 'Outer Cap'
          : m.includeInnerCap
          ? 'Inner Plug'
          : 'Integrated Lid'
      }${isCombo ? `, ${validSleeves.length} Shrink Sleeve(s)` : ''}, ${primaryBoxUpc}/Box → Live in Smart Packing Allocation.`
    );
  };

  // Filtered Lists — strictly scoped to Caps, Stickers, Combos (Sleeves), and Pouches & Sacks
  const filteredItems = useMemo(() => {
    const allowedCategories = new Set(['Caps', 'Stickers', 'Sleeves', 'Pouches & Sacks']);
    return packData.items.filter((it) => {
      if (!allowedCategories.has(it.c)) return false;
      const q = searchQuery.trim().toLowerCase();
      if (q && !it.n.toLowerCase().includes(q) && !it.c.toLowerCase().includes(q)) return false;
      if (categoryFilter !== 'All' && it.c !== categoryFilter) return false;
      if (brandFilter !== 'ALL' && it.brandTag !== brandFilter) return false;
      return true;
    });
  }, [packData.items, searchQuery, categoryFilter, brandFilter]);

  const filteredWeightItems = useMemo(() => {
    const q = weightSearchQuery.trim().toLowerCase();
    return packData.items
      .filter((it) => {
        if (weightCatFilter === 'WEIGHT_DISPENSED') {
          if (!['Caps', 'Sleeves', 'Stickers', 'Pouches & Sacks'].includes(it.c)) return false;
        } else if (weightCatFilter !== 'All' && it.c !== weightCatFilter) {
          return false;
        }
        if (weightConfigFilter === 'UNSET' && it.unitWeightGrams > 0) return false;
        if (weightConfigFilter === 'CALIBRATED' && !(it.unitWeightGrams > 0)) return false;
        if (q && !it.n.toLowerCase().includes(q) && !it.c.toLowerCase().includes(q) && !it.brandTag.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Show Caps -> Sleeves -> Pouches -> Stickers, and calibrated first within category or unset based on filter
        const order = { Caps: 1, Sleeves: 2, 'Pouches & Sacks': 3, Stickers: 4, Bottles: 5, 'Outer Boxes': 6 };
        const diff = (order[a.c] || 9) - (order[b.c] || 9);
        if (diff !== 0) return diff;
        return a.n.localeCompare(b.n);
      });
  }, [packData.items, weightCatFilter, weightConfigFilter, weightSearchQuery]);

  const filteredDaybook = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return packData.tx
      .filter((t) => {
        if (q && !`${t.i} ${t.p || ''} ${t.notes || ''} ${t.r || ''}`.toLowerCase().includes(q)) return false;
        if (dbViewSection === 'in' && !(t.n > 0)) return false;
        if (dbViewSection === 'out' && !(t.o > 0)) return false;
        if (dbViewSection === 'bom' && !String(t.p || '').includes('Batch BOM') && !String(t.r || '').startsWith('BWO-')) return false;
        if (dbDateFrom && (!t.d || t.d < dbDateFrom)) return false;
        if (dbDateTo && (!t.d || t.d > dbDateTo)) return false;
        return true;
      })
      .sort((a, b) => (b.d || '').localeCompare(a.d || ''));
  }, [packData.tx, searchQuery, dbViewSection, dbDateFrom, dbDateTo]);

  const ledgerData = useMemo(() => {
    if (!ledgerModal.open || !ledgerModal.itemName) return null;
    const item = packData.items.find((x) => x.n === ledgerModal.itemName);
    if (!item) return null;
    const rows = packData.tx
      .filter((t) => t.i === ledgerModal.itemName)
      .slice()
      .sort((a, b) => (a.d || '').localeCompare(b.d || ''));
    let runningBal = Number(item.o || 0);
    const ledgerRows = rows.map((t) => {
      runningBal = +(runningBal + Number(t.n || 0) - Number(t.o || 0)).toFixed(3);
      return { ...t, bal: runningBal };
    });
    return { item, ledgerRows };
  }, [ledgerModal, packData]);

  // Handlers
  const openEntryFor = (itemName, tp = 'in', lockedDirection = false) => {
    const item = packData.items.find((x) => x.n === itemName) || packData.items[0];
    const itemMat = item?.n || '28 MM PCO Long Neck Cap';
    const isOut = tp === 'out';
    const defaultParty = isOut ? PACKING_PRODUCTION_LINES[0] : 'Malabar PET & Blow Moulders';
    const defaultRef = isOut ? `BWO-2026-${Math.floor(1100 + Math.random() * 90)}` : `DC-2026-${Math.floor(1000 + Math.random() * 8999)}`;
    const matchedKit = bomKits.find((k) =>
      k.components.some((c) => c.material.toLowerCase() === itemMat.toLowerCase())
    );

    setModalCatFilter('All');
    setModalSearch('');
    setEntryModal({
      open: true,
      d: new Date().toISOString().slice(0, 10),
      i: itemMat,
      tp,
      lockedDirection,
      q: '',
      p: defaultParty,
      r: defaultRef,
      targetProduct: matchedKit?.product || 'Nygra Disinfectant Phenyle — 1 L Bottle',
      notes: '',
      error: ''
    });
  };

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    const qty = parseFloat(entryModal.q);
    if (!entryModal.i || !(qty > 0)) {
      setEntryModal((p) => ({ ...p, error: 'Please enter a valid quantity > 0.' }));
      return;
    }
    const trimmedDesc = String(entryModal.notes || '').trim();
    if (!trimmedDesc) {
      setEntryModal((p) => ({ ...p, error: 'Please enter a mandatory description for this transaction.' }));
      return;
    }
    const curItem = packData.items.find((x) => x.n === entryModal.i);
    if (entryModal.tp === 'out' && isNegativeStockDeduction(curItem?.stock ?? 0, qty)) {
      setEntryModal((p) => ({
        ...p,
        error: NEGATIVE_STOCK_ERROR
      }));
      return;
    }
    try {
      if (onAddGodownOp) {
        await onAddGodownOp({
          k: 'tx',
          m: 'pk',
          d: entryModal.d,
          i: entryModal.i,
          o: entryModal.tp === 'out' ? qty : 0,
          n: entryModal.tp === 'in' ? qty : 0,
          p: entryModal.p,
          r: entryModal.r,
          notes: trimmedDesc,
          description: trimmedDesc,
          by_role: currentUser?.role_title,
          by_user: currentUser?.full_name
        });
      }
    } catch (err) {
      setEntryModal((p) => ({ ...p, error: err?.message || NEGATIVE_STOCK_ERROR }));
      return;
    }
    setEntryModal((p) => ({ ...p, open: false, error: '' }));
    notify(`✅ Posted Packing Material ${entryModal.tp === 'in' ? 'Supplier Receipt (+In)' : 'Line Issue (−Out)'} for ${entryModal.i} (${qty} ${curItem?.u || 'NOS'})`);
  };

  const handleExportCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const rows = [
      [
        'Packing Material SKU',
        'Category',
        'Brand Line',
        'UOM',
        'Unit Weight (g/pc)',
        'Opening',
        'Received (+In)',
        'Issued (−Out)',
        'Closing Stock',
        'Reorder Level',
        'Status'
      ]
    ];
    filteredItems.forEach((it) => {
      rows.push([
        it.n,
        it.c,
        it.brandTag,
        it.u,
        it.unitWeightGrams > 0 ? it.unitWeightGrams : '',
        it.o || 0,
        it.in,
        it.out,
        it.stock,
        it.reorderLvl,
        it.status
      ]);
    });
    downloadCsv('NYGRA_Packing_Materials_Inventory_174_SKUs.csv', rows);
  };

  const calculatorFilteredKits = useMemo(() => {
    if (calcBrand === 'ALL') return bomKits;
    return bomKits.filter((k) => k.brand === calcBrand);
  }, [bomKits, calcBrand]);

  const kitsTableFiltered = useMemo(() => {
    return bomKits.filter((k) => {
      if (kitBrandFilter !== 'ALL' && k.brand !== kitBrandFilter) return false;
      if (kitTypeFilter === 'STANDARD' && k.isComboSKU) return false;
      if (kitTypeFilter === 'COMBO' && !k.isComboSKU) return false;
      if (kitSearchQuery.trim()) {
        const q = kitSearchQuery.toLowerCase();
        const inProd = k.product.toLowerCase().includes(q) || k.productFamily.toLowerCase().includes(q);
        const inComp = k.components.some((c) => c.material.toLowerCase().includes(q));
        if (!inProd && !inComp) return false;
      }
      return true;
    });
  }, [bomKits, kitBrandFilter, kitTypeFilter, kitSearchQuery]);

  const formatPackCategoryLabel = (cat) => {
    if (cat === 'Sleeves') return 'Combos (Sleeves)';
    return cat;
  };

  return (
    <div className="space-y-5 pb-10">
      {bannerMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-950 px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-between shadow-2xs">
          <span>{bannerMsg}</span>
          <button onClick={() => setBannerMsg('')} className="font-black cursor-pointer ml-3">
            ✕
          </button>
        </div>
      )}

      {/* Quick Unit Rate Modal (Cascades Live Cost Recalculation to Production & Brand Master) */}
      {rateEditModal.open && rateEditModal.sku && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-indigo-600">
                  LIVE BOM COST CASCADE
                </div>
                <h3 className="text-sm font-black text-slate-900 mt-0.5">{rateEditModal.sku.n}</h3>
              </div>
              <button
                type="button"
                onClick={() => setRateEditModal({ open: false, sku: null, rate: 0, saving: false })}
                className="text-slate-400 hover:text-slate-700 font-black cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Unit Cost Rate (₹ per {rateEditModal.sku.u})
              </label>
              <input
                type="number"
                step="0.05"
                min="0"
                value={rateEditModal.rate}
                onChange={(e) => setRateEditModal((p) => ({ ...p, rate: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-indigo-300 text-sm font-mono font-black text-slate-900"
              />
              <p className="text-[11px] text-slate-500 mt-1.5">
                Updating this rate automatically recalculates packaging &amp; unit manufacturing costs in all linked Production Formulas and Brand &amp; Product Master profiles.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRateEditModal({ open: false, sku: null, rate: 0, saving: false })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rateEditModal.saving}
                onClick={handleSavePackingRate}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-black cursor-pointer"
              >
                {rateEditModal.saving ? 'Updating & Cascading...' : 'Save Rate & Sync BOMs'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STREAMLINED U-GODOWN-PACK PACKAGING STOCK HEADER */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] border border-blue-200/80 text-[#1D4ED8] flex items-center justify-center shrink-0 mt-0.5">
            <Package className="w-5 h-5" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-700 text-[11px] font-semibold uppercase tracking-wider">
                U-GODOWN-PACK • {packData.items.length} PACKAGING SKUS
              </span>
              <span className="text-xs text-slate-500 font-medium">
                Manager: <strong className="font-semibold text-slate-700">Suresh Babu</strong>
                <span className="mx-1.5 text-slate-300">·</span>
                In-Charge: <strong className="font-semibold text-slate-700">Riyas K.</strong>
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
              Packaging Inventory &amp; Precision Dispensing Suite
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-4xl leading-relaxed">
              Streamlined packaging stock view across{' '}
              <span className="font-semibold text-slate-700">Caps ({packData.byCategory['Caps']?.skuCount || 0})</span>,{' '}
              <span className="font-semibold text-slate-700">Stickers ({packData.byCategory['Stickers']?.skuCount || 0})</span>,{' '}
              <span className="font-semibold text-slate-700">Combos ({packData.byCategory['Sleeves']?.skuCount || 0})</span>, and{' '}
              <span className="font-semibold text-slate-700">Pouches &amp; Sacks ({packData.byCategory['Pouches & Sacks']?.skuCount || 0})</span>.
            </p>
          </div>
        </div>

        {/* 4 PACKAGING CATEGORY CARDS (CAPS, STICKERS, COMBOS, POUCHES) */}
        {activeTab === 'register' && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            {[
              { cat: 'Caps', label: 'Caps (Outer & Inner Plugs)' },
              { cat: 'Stickers', label: 'Stickers & Labels' },
              { cat: 'Sleeves', label: 'Combos (Shrink Sleeves)' },
              { cat: 'Pouches & Sacks', label: 'Pouches & Woven Sacks' }
            ].map(({ cat, label }) => {
              const c = packData.byCategory[cat] || {};
              const active = categoryFilter === cat;
              return (
                <div
                  key={cat}
                  onClick={() => setCategoryFilter(active ? 'All' : cat)}
                  className={`rounded-xl p-3.5 cursor-pointer transition-all border ${
                    active
                      ? 'bg-[#0F3460] border-[#0F3460] text-white shadow-xs'
                      : 'bg-slate-50/80 border-slate-200/80 hover:bg-slate-100/70 hover:border-slate-300 text-slate-900'
                  }`}
                >
                  <div className={`flex items-center justify-between text-[11px] font-semibold ${active ? 'text-blue-200' : 'text-slate-500'}`}>
                    <span className="truncate">{label}</span>
                    <span className="font-mono shrink-0">{c.skuCount || 0} SKUs</span>
                  </div>
                  <div className={`text-lg font-bold mt-1 ${active ? 'text-white' : 'text-slate-900'}`}>
                    {fmtNum(c.closing || 0)}
                  </div>
                  <div className={`text-[11px] flex justify-between mt-1 ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                    <span>In: +{fmtNum(c.received || 0)}</span>
                    <span>Out: −{fmtNum(c.issued || 0)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* =====================================================================
          VIEW 1: STREAMLINED PACKAGING MATERIALS STOCK TABLE
         ===================================================================== */}
      {activeTab === 'register' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-extrabold text-slate-500 mr-1">Brand Line:</span>
              {['ALL', 'NYGRA', 'PERINNA', 'SHILAH', 'OMOS', 'RUBIZ / EEZY', 'COMMON / MULTI-BRAND'].map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBrandFilter(b)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                    brandFilter === b
                      ? 'bg-[#0F3460] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search cap, sticker, combo, pouch..."
                  className="w-60 sm:w-64 rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                <option value="All">All 4 Categories ({packData.items.length})</option>
                <option value="Caps">Caps ({packData.byCategory['Caps']?.skuCount || 0})</option>
                <option value="Stickers">Stickers ({packData.byCategory['Stickers']?.skuCount || 0})</option>
                <option value="Sleeves">Combos ({packData.byCategory['Sleeves']?.skuCount || 0})</option>
                <option value="Pouches & Sacks">Pouches &amp; Sacks ({packData.byCategory['Pouches & Sacks']?.skuCount || 0})</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[620px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 z-10">
                <tr>
                  <th className="py-3 px-4">Packing Material SKU</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Linked Products &amp; BOM</th>
                  <th className="py-3 px-3">Unit Weight</th>
                  <th className="py-3 px-3">Rate</th>
                  <th className="py-3 px-3 text-right">Opening</th>
                  <th className="py-3 px-3 text-right text-emerald-700">Received</th>
                  <th className="py-3 px-3 text-right">Issued</th>
                  <th className="py-3 px-3 text-right bg-sky-50/70">Closing Stock</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 px-4 text-center text-xs font-semibold text-slate-500">
                      No packaging SKUs match the selected brand line or category filter.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((it) => {
                    const imp = it.packImpact;
                    const fCount = imp?.formulas?.length || 0;
                    const pCount = imp?.profiles?.length || 0;
                    const bomCount = Math.max(fCount, pCount);
                    const linkedNames = (imp?.profiles?.length ? imp.profiles : imp?.formulas || [])
                      .slice(0, 2)
                      .map((x) => x.productName)
                      .join(', ');

                    return (
                      <tr key={it.n} className="hover:bg-slate-50/90 transition-colors">
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => setLedgerModal({ open: true, itemName: it.n })}
                            className="font-bold text-slate-900 hover:text-[#1D4ED8] hover:underline text-left cursor-pointer"
                            title="View item stock ledger"
                          >
                            {it.n}
                          </button>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span className="text-[10px] font-semibold text-slate-400">{it.brandTag}</span>
                            {CAP_SKU_METADATA[it.n] && (
                              <span
                                className={`px-1.5 py-0.2 rounded border text-[9px] font-bold ${CAP_SKU_METADATA[it.n].badgeClass}`}
                                title={CAP_SKU_METADATA[it.n].pairingHint}
                              >
                                {CAP_SKU_METADATA[it.n].shortBadge}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                          {formatPackCategoryLabel(it.c)}
                        </td>
                        <td className="py-2.5 px-3">
                          {bomCount === 0 ? (
                            <span className="text-[11px] text-slate-400">General Pool</span>
                          ) : (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                                {bomCount} BOM{bomCount !== 1 ? 's' : ''}
                              </span>
                              {linkedNames && (
                                <div className="text-[10px] text-slate-500 truncate max-w-[170px]" title={linkedNames}>
                                  {linkedNames}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          {it.unitWeightGrams > 0 ? (
                            <div className="inline-flex flex-col items-start px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200/80 font-mono text-[10px] font-bold">
                              <span>{it.unitWeightGrams} g</span>
                              {it.sheetWeightGrams > 0 && it.stickersPerSheet > 0 && (
                                <span className="text-[9px] text-slate-500 font-semibold">
                                  {it.sheetWeightGrams}g/{it.stickersPerSheet}sht
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-300 font-mono">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                          <div className="font-bold text-slate-800">₹{Number(it.unitPrice || 0).toFixed(2)}</div>
                          <div className="text-[10px] text-slate-400">per {it.u}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-700">{fmtNum(it.o || 0)}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                          +{fmtNum(it.in)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-700">
                          −{fmtNum(it.out)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900 bg-sky-50/40 whitespace-nowrap">
                          {fmtNum(it.stock)} {it.u}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEntryFor(it.n, 'in')}
                              className="px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-bold cursor-pointer"
                            >
                              +In
                            </button>
                            <button
                              type="button"
                              onClick={() => openEntryFor(it.n, 'out')}
                              className="px-2 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-700 text-[10px] font-bold cursor-pointer"
                            >
                              −Out
                            </button>
                            {canEditPkLimits && (
                              <button
                                type="button"
                                onClick={() =>
                                  setThresholdModalItem({
                                    category: 'pk',
                                    itemName: it.n,
                                    uom: it.u || 'NOS',
                                    currentStock: it.stock,
                                    criticalLimit: it.criticalLimit,
                                    reorderLimit: it.reorderLvl
                                  })
                                }
                                title="Edit Critical / Reorder Threshold"
                                className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                              >
                                Limits
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 2: SMART PACKING ALLOCATION (DUAL-MODE CALCULATOR & VOUCHER RECONCILIATION)
         ===================================================================== */}
      {activeTab === 'calculator' && (
        <SmartBatchPackingWorkspace
          bomKits={bomKits}
          fgCatalog={fgCatalog}
          productMasterProfiles={productMasterProfiles}
          packItems={packData.items}
          bottleItems={allBottleItems}
          outerBoxItems={allOuterBoxItems}
          productionVouchers={productionVouchers}
          packingJournals={packingJournals}
          packingUnitWeights={packingUnitWeights}
          currentUser={currentUser}
          selectedKitId={selectedKitId}
          onSelectKitId={(id) => handleSelectCalculatorKit(id)}
          onOpenWeightDrawer={(skuName, returnToCalc) => openWeightDrawerForSku(skuName, returnToCalc)}
          onOpenStickerModal={() =>
            setPhenyleStickerModal({
              open: true,
              brand: batchBomCalculation.activePhenyleBrandId || 'PERINNA',
              mode: 'COMBO'
            })
          }
          onReplenishStock={(skuName, tp) => openEntryFor(skuName, tp)}
          onIssueToFloor={async (payload) => {
            if (onBatchIssuePacking) {
              const res = await onBatchIssuePacking(payload);
              if (res && (res.ok === false || res.success === false || res.error)) {
                throw new Error(res.error || 'Batch packing issue failed on server.');
              }
              return res;
            } else if (onAddGodownOp) {
              for (const comp of payload.items) {
                const res = await onAddGodownOp({
                  k: 'tx',
                  m: 'pk',
                  d: payload.date,
                  i: comp.materialSku,
                  o: comp.issueQty,
                  n: 0,
                  p: `${payload.productionLine} • [${payload.productName}] (${comp.role})`,
                  r: payload.batchRef,
                  by_role: payload.by_role,
                  by_user: payload.by_user
                });
                if (res && (res.ok === false || res.error)) {
                  throw new Error(res.error || `Failed to issue ${comp.materialSku}`);
                }
              }
              return { ok: true };
            }
          }}
          notify={notify}
        />
      )}
      {/* =====================================================================
          VIEW 3: UNIT WEIGHT MASTER (EDITABLE GRAM WEIGHT & CALIBRATION REGISTRY)
         ===================================================================== */}
      {activeTab === 'weights' && (
        <div className="space-y-5">
          {/* Calibration Coverage KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Weight-Dispensed SKUs
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1">
                {packData.allDispensedWeightCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Caps (3) • Sleeves (7) • Stickers (84) • Pouches (21)
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-emerald-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Calibrated &amp; Saved
              </div>
              <div className="text-2xl font-black text-emerald-700 mt-1">
                {packData.calibratedDispensedCount}
              </div>
              <div className="text-[11px] text-emerald-800/80 mt-0.5">
                Ready for scale-based dispensing
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-amber-200/90 p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                Caps / Sleeves / Stickers Unset
              </div>
              <div className="text-2xl font-black text-amber-700 mt-1">
                {packData.unconfiguredCoreWeightCount}
              </div>
              <div className="text-[11px] text-amber-800/80 mt-0.5">
                Missing saved gram weight (shown in sidebar badge)
              </div>
            </div>

            <div className="bg-[#EFF6FF] rounded-2xl border border-blue-200/90 p-4 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                  Sticker Sheet Calibration
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white text-[#1D4ED8] border border-blue-200 font-mono text-[10px] font-black">
                  {packData.stickerSheetCalibratedCount}/{packData.stickerTotalCount}
                </span>
              </div>
              <p className="text-[11px] text-blue-900/80 leading-snug mt-1">
                Enter full <strong>Sheet Weight (g)</strong> &amp; <strong>Stickers / Sheet</strong> (e.g. 4, 6, 8) — derives exact 4-decimal <code className="font-mono font-bold">g/pc</code> live.
              </p>
            </div>
          </div>

          {/* Bulk Save All Changes Sticky Action Bar (appears when 1+ rows have unsaved inline edits) */}
          {bulkWeightDraftSummary.dirtyCount > 0 && (
            <div className="bg-[#EFF6FF] border-2 border-blue-300 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#1D4ED8] text-white flex items-center justify-center font-mono text-xs font-black">
                  {bulkWeightDraftSummary.dirtyCount}
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900">
                    {bulkWeightDraftSummary.dirtyCount} Unsaved Calibration Edit(s) in Unit Weight Master
                  </div>
                  <div className="text-[11px] text-blue-900/80">
                    {bulkWeightDraftSummary.validItems.length} ready to persist with full sheet weight, derived g/pc &amp; user audit log.
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInlineWeightDrafts({})}
                  disabled={isBulkSavingWeights}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Discard Changes
                </button>
                <button
                  type="button"
                  onClick={handleBulkSaveInlineWeights}
                  disabled={isBulkSavingWeights || bulkWeightDraftSummary.validItems.length === 0}
                  className="px-4 py-1.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {isBulkSavingWeights
                      ? 'Saving All...'
                      : `Save All Changes (${bulkWeightDraftSummary.validItems.length})`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Product-Line Cap Pairing & Compatibility Reference Strip */}
          {(() => {
            const pcoCap = packData.items.find((x) => x.n === '28 MM PCO Long Neck Cap');
            const innerCap = packData.items.find((x) => x.n === '28 MM Inner Cap');
            const dishCap = packData.items.find((x) => x.n === '28 MM Pull Push Cap Yellow');
            const phenylDualWt = +(
              Number(pcoCap?.unitWeightGrams || 0) + Number(innerCap?.unitWeightGrams || 0)
            ).toFixed(4);
            return (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-teal-800">
                      Phenyle 1L PET • Dual-Cap System
                    </div>
                    <div className="text-[11px] text-teal-950 font-semibold mt-0.5">
                      28mm PCO Long Neck ({pcoCap?.unitWeightGrams || 0}g) + 28mm Inner Plug ({innerCap?.unitWeightGrams || 0}g)
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-black text-teal-900">{phenylDualWt} g</div>
                    <div className="text-[9px] font-bold text-teal-700">Combined / Bottle</div>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                      Dishwash 500mL • Dispenser Cap
                    </div>
                    <div className="text-[11px] text-amber-950 font-semibold mt-0.5">
                      28 MM Pull Push Cap Yellow (Single 1:1 Closure)
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-black text-amber-900">
                      {dishCap?.unitWeightGrams || 0} g
                    </div>
                    <div className="text-[9px] font-bold text-amber-700">Per Bottle</div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                      Matic / TLC / Floor HDPE Bottles
                    </div>
                    <div className="text-[11px] text-slate-700 font-semibold mt-0.5">
                      Procured w/ Integrated Factory Lids — 0 Loose Caps
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-600 shrink-0">
                    Protected
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Main Editable Registry Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'WEIGHT_DISPENSED', label: 'All Weight-Dispensed (Caps / Combo Sleeves / Stickers / Pouches)' },
                  { id: 'Stickers', label: `Stickers (${packData.stickerTotalCount}) — Sheet Mode` },
                  { id: 'Caps', label: 'Caps (3)' },
                  { id: 'Sleeves', label: 'Combo Shrink Sleeves (7)' },
                  { id: 'Pouches & Sacks', label: 'Pouches & Sacks (21)' }
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setWeightCatFilter(c.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                      weightCatFilter === c.id
                        ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-blue-200 font-extrabold'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={weightSearchQuery}
                    onChange={(e) => setWeightSearchQuery(e.target.value)}
                    placeholder="Filter SKU name, brand, category..."
                    className="w-56 rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={weightConfigFilter}
                  onChange={(e) => setWeightConfigFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
                >
                  <option value="ALL">All Status ({filteredWeightItems.length})</option>
                  <option value="UNSET">Missing Weight Only (Setup Needed)</option>
                  <option value="CALIBRATED">Calibrated Only</option>
                </select>
                {bulkWeightDraftSummary.validItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBulkSaveInlineWeights}
                    disabled={isBulkSavingWeights}
                    className="px-3 py-1.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save All ({bulkWeightDraftSummary.validItems.length})</span>
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto max-h-[580px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500 z-10">
                  <tr>
                    <th className="py-3 px-4">Packing Material SKU</th>
                    <th className="py-3 px-2.5">Category</th>
                    <th className="py-3 px-2.5 bg-indigo-50/50 text-indigo-800">Sheet Weight (g)</th>
                    <th className="py-3 px-2.5 bg-indigo-50/50 text-indigo-800">Stickers / Sheet (Nos)</th>
                    <th className="py-3 px-2.5 bg-[#EFF6FF]/60 text-[#1D4ED8]">Derived / Unit Wt (g/pc)</th>
                    <th className="py-3 px-2.5">Std Core / Bin Tare (g)</th>
                    <th className="py-3 px-2.5">Calibration Status &amp; Audit</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredWeightItems.map((it) => {
                    const draft = inlineWeightDrafts[it.n] || {};
                    const r = resolveInlineWeightRow(it, draft);
                    const isCalibrated = it.unitWeightGrams > 0;

                    return (
                      <tr
                        key={it.n}
                        className={
                          r.isDirty
                            ? 'bg-blue-50/40 hover:bg-blue-50/70'
                            : !isCalibrated
                            ? 'bg-amber-50/20 hover:bg-amber-50/40'
                            : 'hover:bg-slate-50/80'
                        }
                      >
                        <td className="py-2.5 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {r.isDirty && (
                              <span
                                className="w-2 h-2 rounded-full bg-[#1D4ED8] shrink-0"
                                title="Unsaved changes"
                              />
                            )}
                            <span className="font-extrabold text-slate-900">{it.n}</span>
                            {CAP_SKU_METADATA[it.n] && (
                              <span
                                className={`px-1.5 py-0.2 rounded border text-[9px] font-black ${CAP_SKU_METADATA[it.n].badgeClass}`}
                              >
                                {CAP_SKU_METADATA[it.n].shortBadge}
                              </span>
                            )}
                            {it.c === 'Sleeves' && (
                              <span className="px-1.5 py-0.2 rounded border bg-purple-50 text-purple-800 border-purple-200 text-[9px] font-black">
                                COMBO ONLY
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {CAP_SKU_METADATA[it.n]
                              ? `${CAP_SKU_METADATA[it.n].pairingHint} • Stock: ${fmtNum(it.stock)} ${it.u}`
                              : `Brand: ${it.brandTag} • Stock: ${fmtNum(it.stock)} ${it.u}`}
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap ${
                              r.isSticker
                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200/70'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {it.c}
                          </span>
                        </td>

                        {/* Sheet Weight (g) — Stickers Only */}
                        <td className="py-2.5 px-2.5 bg-indigo-50/20">
                          {r.isSticker ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                placeholder="e.g. 14.80"
                                value={r.sheetStr}
                                onChange={(e) => {
                                  const nextSheet = e.target.value;
                                  setInlineWeightDrafts((prev) => {
                                    const cur = prev[it.n] || {};
                                    const nextPer =
                                      cur.stickersPerSheet !== undefined
                                        ? cur.stickersPerSheet
                                        : it.stickersPerSheet > 0
                                        ? String(it.stickersPerSheet)
                                        : '';
                                    const sw = Number(nextSheet || 0);
                                    const sps = Math.round(Number(nextPer || 0));
                                    const derived =
                                      sw > 0 && sps >= 1 ? (sw / sps).toFixed(4) : cur.grams;
                                    return {
                                      ...prev,
                                      [it.n]: {
                                        ...cur,
                                        sheetWeight: nextSheet,
                                        ...(sw > 0 && sps >= 1 ? { grams: derived } : {})
                                      }
                                    };
                                  });
                                }}
                                className="w-20 rounded-lg border border-indigo-200 bg-white px-2 py-1 text-xs font-mono font-black text-slate-900 focus:border-[#2563EB] focus:outline-none"
                              />
                              <span className="text-[10px] font-bold text-slate-400">g</span>
                            </div>
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-400">Direct g/pc</span>
                          )}
                        </td>

                        {/* Stickers / Sheet (Nos) — Stickers Only */}
                        <td className="py-2.5 px-2.5 bg-indigo-50/20">
                          {r.isSticker ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  step="1"
                                  min="1"
                                  placeholder="4 / 6 / 8"
                                  value={r.perSheetStr}
                                  onChange={(e) => {
                                    const nextPer = e.target.value;
                                    setInlineWeightDrafts((prev) => {
                                      const cur = prev[it.n] || {};
                                      const nextSheet =
                                        cur.sheetWeight !== undefined
                                          ? cur.sheetWeight
                                          : it.sheetWeightGrams > 0
                                          ? String(it.sheetWeightGrams)
                                          : '';
                                      const sw = Number(nextSheet || 0);
                                      const sps = Math.round(Number(nextPer || 0));
                                      const derived =
                                        sw > 0 && sps >= 1 ? (sw / sps).toFixed(4) : cur.grams;
                                      return {
                                        ...prev,
                                        [it.n]: {
                                          ...cur,
                                          stickersPerSheet: nextPer,
                                          ...(sw > 0 && sps >= 1 ? { grams: derived } : {})
                                        }
                                      };
                                    });
                                  }}
                                  className="w-16 rounded-lg border border-indigo-200 bg-white px-2 py-1 text-xs font-mono font-black text-slate-900 focus:border-[#2563EB] focus:outline-none"
                                />
                                <span className="text-[10px] font-bold text-slate-400">Nos</span>
                              </div>
                              <div className="flex items-center gap-1">
                                {[4, 6, 8].map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() =>
                                      setInlineWeightDrafts((prev) => {
                                        const cur = prev[it.n] || {};
                                        const nextSheet =
                                          cur.sheetWeight !== undefined
                                            ? cur.sheetWeight
                                            : it.sheetWeightGrams > 0
                                            ? String(it.sheetWeightGrams)
                                            : '';
                                        const sw = Number(nextSheet || 0);
                                        return {
                                          ...prev,
                                          [it.n]: {
                                            ...cur,
                                            stickersPerSheet: String(preset),
                                            ...(sw > 0 ? { grams: (sw / preset).toFixed(4) } : {})
                                          }
                                        };
                                      })
                                    }
                                    className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-extrabold border cursor-pointer ${
                                      Number(r.perSheetStr) === preset
                                        ? 'bg-indigo-600 text-white border-indigo-600'
                                        : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-300">—</span>
                          )}
                        </td>

                        {/* Derived / Unit Weight (g/pc) — Auto-Calculated for Stickers, Direct Editable up to 4 Decimals */}
                        <td className="py-2.5 px-2.5 bg-[#EFF6FF]/30">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                step="0.0001"
                                min="0.0001"
                                placeholder={r.isSticker ? 'Auto g/pc' : 'e.g. 3.20'}
                                value={r.gramsStr}
                                onChange={(e) =>
                                  setInlineWeightDrafts((prev) => ({
                                    ...prev,
                                    [it.n]: { ...prev[it.n], grams: e.target.value }
                                  }))
                                }
                                className={`w-24 rounded-lg border px-2 py-1 text-xs font-mono font-black focus:border-[#2563EB] focus:outline-none ${
                                  r.hasSheetPair && !r.isManualOverride
                                    ? 'border-blue-300 bg-[#EFF6FF] text-[#1D4ED8]'
                                    : 'border-slate-300 bg-white text-slate-900'
                                }`}
                              />
                              <span className="text-[10px] font-bold text-slate-400">g/pc</span>
                            </div>
                            {r.hasSheetPair && (
                              <div className="text-[9px] font-mono font-bold text-[#1D4ED8]">
                                {r.isManualOverride
                                  ? `Manual override (calc: ${r.autoDerivedGrams.toFixed(4)}g)`
                                  : `= ${r.sheetNum}g ÷ ${r.perSheetNum} pcs`}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Std Core / Bin Tare (g) */}
                        <td className="py-2.5 px-2.5">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="1"
                              min="0"
                              placeholder="0"
                              value={r.tareStr}
                              onChange={(e) =>
                                setInlineWeightDrafts((prev) => ({
                                  ...prev,
                                  [it.n]: { ...prev[it.n], tare: e.target.value }
                                }))
                              }
                              className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono font-bold text-slate-700 focus:border-[#2563EB] focus:outline-none"
                            />
                            <span className="text-[10px] text-slate-400">g</span>
                          </div>
                        </td>

                        {/* Calibration Status & Audit */}
                        <td className="py-2.5 px-2.5">
                          {isCalibrated ? (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold whitespace-nowrap">
                                <Check className="w-3 h-3" />
                                <span>Calibrated</span>
                              </span>
                              <div className="text-[10px] text-slate-500 font-semibold mt-0.5 truncate max-w-[180px]">
                                {it.weightMeta?.calibration_method || 'Saved'}
                              </div>
                              <div className="text-[9px] text-slate-400">
                                {it.weightMeta?.updated_by || 'Suresh Babu'} • {it.weightMeta?.updated_at || 'Today'}
                              </div>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-extrabold whitespace-nowrap">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Setup Needed</span>
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-2.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSaveInlineUnitWeight(it)}
                              disabled={savingWeightSku === it.n || !(r.effectiveGrams > 0)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                                r.isDirty && r.effectiveGrams > 0
                                  ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-2xs'
                                  : r.effectiveGrams > 0
                                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                  : 'bg-slate-50 text-slate-300 cursor-not-allowed'
                              }`}
                            >
                              <Save className="w-3 h-3" />
                              <span>{savingWeightSku === it.n ? 'Saving...' : 'Save'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openWeightDrawerForSku(it.n, false)}
                              className="px-2 py-1 rounded-lg bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] border border-blue-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              title={
                                r.isSticker
                                  ? 'Open Sheet / Sample Calibration Drawer'
                                  : 'Calibrate via 50-pc / 100-pc Scale Sample'
                              }
                            >
                              <Scale className="w-3 h-3" />
                              <span>{r.isSticker ? 'Sheet / Scale' : 'Sample'}</span>
                            </button>
                            {isCalibrated && onDeletePackingUnitWeight && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeletePackingUnitWeight(it.n);
                                  notify(`Cleared saved calibration for "${it.n}"`);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Clear saved calibration"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 4: PACKAGING JOURNAL STUDIO (UNIFIED COMPONENT SELECTOR + BOM RATIOS)
         ===================================================================== */}
      {activeTab === 'kits' && (
        <PackagingJournalStudio
          bomKits={bomKits}
          selectedKitId={selectedKitId}
          packItems={packData.items}
          bottleItems={allBottleItems}
          outerBoxItems={allOuterBoxItems}
          packingUnitWeights={packingUnitWeights}
          kitEditorModal={kitEditorModal}
          setKitEditorModal={setKitEditorModal}
          onOpenKitEditor={openKitEditorForKit}
          onOpenNewKit={openNewKitEditor}
          onSaveKit={handleSaveBomKitDefinition}
          inferClosureSystemFromKit={inferClosureSystemFromKit}
          CLOSURE_SYSTEM_META={CLOSURE_SYSTEM_META}
          CAP_SKU_METADATA={CAP_SKU_METADATA}
          isBottleOrOuterBoxSku={isBottleOrOuterBoxSku}
          notify={notify}
        />
      )}
      {/* =====================================================================
          VIEW 5: STREAMLINED GODOWN DAYBOOK & LEDGER (INWARD · OUTWARD · LEDGER · EXTRA ISSUED)
         ===================================================================== */}
      {(activeTab === 'daybook' || activeTab === 'extra-issued') && (
        <div className="space-y-4">
          {/* Primary Action Bar: Distinct Inward, Outward, Ledger & Extra Issued Tabs */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setDaybookLedgerOpen(false);
                setDaybookExtraIssuedOpen(false);
                openEntryFor('28 MM PCO Long Neck Cap', 'in', true);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
              title="Post Inward Stock Receipt (Supplier Shipment / GRN)"
            >
              <ArrowDownLeft className="w-4 h-4" />
              <span>Inward</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDaybookLedgerOpen(false);
                setDaybookExtraIssuedOpen(false);
                openEntryFor('28 MM PCO Long Neck Cap', 'out', true);
              }}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
              title="Issue Packing Materials to Packing Line"
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>Outward</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDaybookExtraIssuedOpen(false);
                setDaybookLedgerOpen((prev) => !prev);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer border ${
                daybookLedgerOpen
                  ? 'bg-[#0F3460] text-white border-[#0F3460] shadow-sm ring-2 ring-blue-500/20'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
              }`}
              title="Open Detailed Transaction Ledger"
            >
              <ClipboardList className="w-4 h-4" />
              <span>Ledger</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDaybookLedgerOpen(false);
                setDaybookExtraIssuedOpen((prev) => !prev);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer border ${
                daybookExtraIssuedOpen
                  ? 'bg-purple-700 text-white border-purple-700 shadow-sm ring-2 ring-purple-500/20'
                  : 'bg-purple-50 hover:bg-purple-100 text-purple-900 border-purple-200'
              }`}
              title="Manage Extra Issued Packing Materials linked to Batch / Packing Runs"
            >
              <Boxes className="w-4 h-4" />
              <span>Extra Issued</span>
              {packExtraIssuedCount > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-black font-mono ${
                    daybookExtraIssuedOpen
                      ? 'bg-white/20 text-white'
                      : 'bg-purple-200/80 text-purple-950'
                  }`}
                >
                  {packExtraIssuedCount}
                </span>
              )}
            </button>
          </div>

          {daybookExtraIssuedOpen ? (
            <ExtraIssuedMaterialsSection
              moduleType="packing"
              stockItems={canonicalInv.packList}
              productionVouchers={productionVouchers}
              packingJournals={packingJournals}
              initialExtraIssues={extraMaterialIssues}
              currentUser={currentUser}
              onRefresh={onRefresh}
            />
          ) : !daybookLedgerOpen ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-8 shadow-2xs text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
                <ClipboardList className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Packing Godown Stock Movements</h3>
              <p className="text-xs text-slate-500 max-w-lg mx-auto">
                Choose <span className="font-bold text-emerald-700">Inward</span> to record supplier receipts,{' '}
                <span className="font-bold text-amber-700">Outward</span> to issue materials to a packing line,{' '}
                <span className="font-bold text-[#0F3460]">Ledger</span> to view and filter transaction records, or{' '}
                <span className="font-bold text-purple-700">Extra Issued</span> to log and track extra batch material issues.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              {/* Dedicated Ledger Filter Header: All Logs / Inward Logs / Outward Logs */}
              <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                    <ClipboardList className="w-4 h-4 text-[#0F3460]" />
                    <span>Ledger</span>
                  </div>
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
                    {[
                      { id: 'all', label: 'All Logs', activeCls: 'bg-[#0F3460] text-white shadow-2xs' },
                      { id: 'in', label: 'Inward Logs', activeCls: 'bg-emerald-700 text-white shadow-2xs' },
                      { id: 'out', label: 'Outward Logs', activeCls: 'bg-amber-600 text-white shadow-2xs' }
                    ].map((opt) => {
                      const isActive = dbViewSection === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDbViewSection(opt.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isActive
                              ? opt.activeCls
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <span className="text-[11px] font-bold text-slate-500">
                  Showing {Math.min(400, filteredDaybook.length)} of {filteredDaybook.length} ledger rows
                </span>
              </div>

              {/* Search & Date Filters */}
              <div className="p-4 border-b border-slate-100 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search SKU, supplier, BWO batch ref, scale weight..."
                  className="w-72 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                />
                <input
                  type="date"
                  value={dbDateFrom}
                  onChange={(e) => setDbDateFrom(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="date"
                  value={dbDateTo}
                  onChange={(e) => setDbDateTo(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Packing Material SKU</th>
                      <th className="py-2.5 px-4 text-right">+ Inward</th>
                      <th className="py-2.5 px-4 text-right">− Line Issue</th>
                      <th className="py-2.5 px-4">Line/Description</th>
                      <th className="py-2.5 px-4">Batch / Challan Ref</th>
                      <th className="py-2.5 px-4 text-right">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDaybook.slice(0, 400).map((t, idx) => (
                      <tr key={t.id || `${t.d}-${t.i}-${idx}`} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono">
                          {t.d || (
                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-bold">
                              undated
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-blue-900">{t.i}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700">
                          {t.n > 0 ? `+${fmtNum(t.n)}` : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-amber-700">
                          {t.o > 0 ? `−${fmtNum(t.o)}` : '—'}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-slate-800">{t.p || '—'}</div>
                          {t.notes && (
                            <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                              {t.notes}
                            </div>
                          )}
                          {t.st && (
                            <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-[#EFF6FF] text-[#1D4ED8] text-[9px] font-bold">
                              {t.st} {t.s ? `• ${t.s}` : ''}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-600 font-semibold">{t.r || '—'}</td>
                        <td className="py-2.5 px-4 text-right">
                          {t._u && t.id && onDeleteGodownOp ? (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Reverse packing entry "${t.i}" (${t.d})?`)) return;
                                try {
                                  await onDeleteGodownOp(t.id);
                                } catch (err) {
                                  notify?.(`Reverse failed: ${err?.message || 'Error'}`);
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold cursor-pointer"
                            >
                              Reverse
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400">Workbook</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          VIEW 6: BRAND-BASED SINGLE & COMBO BATCH STICKER SELECTOR
         ===================================================================== */}
      {activeTab === 'stickers' && (
        <div className="space-y-5">
          <PhenyleStickerBatchModal
            open={true}
            embeddedView={true}
            packItems={packData.items}
            packingUnitWeights={packingUnitWeights}
            currentUser={currentUser}
            onOrderDispatched={() => {
              if (onRefresh) onRefresh();
              notify('Sticker Batch Order dispatched successfully! Godown stock and daybook updated.');
            }}
          />
        </div>
      )}

      {/* =====================================================================
          SLIDE-OVER DRAWER: QUICK UNIT WEIGHT CALIBRATION (ACCESSIBLE FROM CALCULATOR & MASTER)
         ===================================================================== */}
      {weightDrawer.open && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex justify-end">
          <form
            onSubmit={handleSaveWeightDrawer}
            className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between overflow-hidden"
          >
            <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] border border-blue-200 text-[#1D4ED8] flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">Calibrate Unit Gram Weight</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{weightDrawer.skuName}</p>
                  <span className="inline-block mt-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                    Category: {weightDrawer.category}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWeightDrawer((p) => ({ ...p, open: false }))}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Calibration Mode Switcher */}
              <div
                className={`grid gap-1.5 p-1 rounded-xl bg-slate-100 ${
                  weightDrawer.category === 'Stickers' ? 'grid-cols-3' : 'grid-cols-2'
                }`}
              >
                {weightDrawer.category === 'Stickers' && (
                  <button
                    type="button"
                    onClick={() => setWeightDrawer((p) => ({ ...p, mode: 'sheet' }))}
                    className={`py-2 rounded-lg text-xs font-bold cursor-pointer transition ${
                      weightDrawer.mode === 'sheet'
                        ? 'bg-white text-[#1D4ED8] shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Sheet Weight
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setWeightDrawer((p) => ({ ...p, mode: 'direct' }))}
                  className={`py-2 rounded-lg text-xs font-bold cursor-pointer transition ${
                    weightDrawer.mode === 'direct'
                      ? 'bg-white text-[#1D4ED8] shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Direct (g/pc)
                </button>
                <button
                  type="button"
                  onClick={() => setWeightDrawer((p) => ({ ...p, mode: 'sample' }))}
                  className={`py-2 rounded-lg text-xs font-bold cursor-pointer transition ${
                    weightDrawer.mode === 'sample'
                      ? 'bg-white text-[#1D4ED8] shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Sample Scale
                </button>
              </div>

              {weightDrawer.mode === 'sheet' ? (
                <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-3">
                  <p className="text-[11px] text-indigo-950 font-medium leading-relaxed">
                    Weigh <strong>one complete sticker sheet</strong> on the digital gram scale and specify how many usable stickers are on that sheet (Front-only, Back-only, or Front+Back combo).
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Sheet Weight (g) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        placeholder="e.g. 14.80"
                        value={weightDrawer.sheetWeightGrams}
                        onChange={(e) =>
                          setWeightDrawer((p) => ({ ...p, sheetWeightGrams: e.target.value }))
                        }
                        className="w-full rounded-xl border border-indigo-300 bg-white px-3 py-2 text-sm font-mono font-black text-slate-900 focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Stickers / Sheet (Nos) *
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        required
                        placeholder="e.g. 4, 6, 8"
                        value={weightDrawer.stickersPerSheet}
                        onChange={(e) =>
                          setWeightDrawer((p) => ({ ...p, stickersPerSheet: e.target.value }))
                        }
                        className="w-full rounded-xl border border-indigo-300 bg-white px-3 py-2 text-sm font-mono font-black text-slate-900 focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold text-slate-500">Quick Layouts:</span>
                    {[
                      { n: '4', label: '4 / Sheet (5L)' },
                      { n: '6', label: '6 / Sheet (1L)' },
                      { n: '8', label: '8 / Sheet (500mL)' },
                      { n: '12', label: '12 / Sheet' }
                    ].map((opt) => (
                      <button
                        key={opt.n}
                        type="button"
                        onClick={() =>
                          setWeightDrawer((p) => ({ ...p, stickersPerSheet: opt.n }))
                        }
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
                          String(weightDrawer.stickersPerSheet) === opt.n
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {Number(weightDrawer.sheetWeightGrams) > 0 &&
                    Number(weightDrawer.stickersPerSheet) >= 1 && (
                      <div className="p-3 rounded-xl bg-white border border-indigo-200 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-600">
                            Derived Unit Weight:
                          </span>
                          <span className="text-base font-mono font-black text-[#1D4ED8]">
                            {(
                              Number(weightDrawer.sheetWeightGrams) /
                              Math.round(Number(weightDrawer.stickersPerSheet))
                            ).toFixed(4)}{' '}
                            g / pc
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 flex items-center justify-between border-t border-slate-100 pt-1.5">
                          <span>1,000 Stickers Reference:</span>
                          <span className="font-bold text-indigo-800">
                            {Math.ceil(1000 / Math.round(Number(weightDrawer.stickersPerSheet)))}{' '}
                            Sheets →{' '}
                            {(
                              (Math.ceil(1000 / Math.round(Number(weightDrawer.stickersPerSheet))) *
                                Number(weightDrawer.sheetWeightGrams)) /
                              1000
                            ).toFixed(3)}{' '}
                            kg
                          </span>
                        </div>
                      </div>
                    )}
                </div>
              ) : weightDrawer.mode === 'direct' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Single Unit Weight (grams / piece — up to 4 decimals) *
                    </label>
                    <input
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      required
                      placeholder="e.g. 3.2000"
                      value={weightDrawer.unitWeightGrams}
                      onChange={(e) =>
                        setWeightDrawer((p) => ({ ...p, unitWeightGrams: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono font-black text-slate-900 focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#EFF6FF]/70 border border-blue-200 space-y-3">
                  <p className="text-[11px] text-blue-900 font-medium">
                    Count a fixed sample (e.g., 50 or 100 pieces), place it on the digital gram scale, and enter the total scale reading below.
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Sample Piece Count
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={weightDrawer.sampleCount}
                        onChange={(e) =>
                          setWeightDrawer((p) => ({ ...p, sampleCount: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-black"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Sample Total Weight (g)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        placeholder="e.g. 320.0"
                        value={weightDrawer.sampleTotalGrams}
                        onChange={(e) =>
                          setWeightDrawer((p) => ({ ...p, sampleTotalGrams: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-black"
                      />
                    </div>
                  </div>
                  {Number(weightDrawer.sampleTotalGrams) > 0 && Number(weightDrawer.sampleCount) > 0 && (
                    <div className="p-3 rounded-xl bg-white border border-blue-200 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-600">Calculated Unit Weight:</span>
                      <span className="text-base font-mono font-black text-[#1D4ED8]">
                        {(Number(weightDrawer.sampleTotalGrams) / Number(weightDrawer.sampleCount)).toFixed(4)} g / pc
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Standard Bin / Roll Core Tare Weight (grams)
                </label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  placeholder="e.g. 120 g (sticker roll core) or 450 g (crate)"
                  value={weightDrawer.tareWeightGrams}
                  onChange={(e) =>
                    setWeightDrawer((p) => ({ ...p, tareWeightGrams: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-mono font-bold text-slate-900"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Used in Smart Packing Allocation to display Gross Scale Reading (Net Weight + Tare).
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Calibration Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Verified on Shimadzu precision scale, Lot #44"
                  value={weightDrawer.notes}
                  onChange={(e) => setWeightDrawer((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-800"
                />
              </div>

              {weightDrawer.returnToCalc && (
                <button
                  type="button"
                  onClick={() => {
                    setWeightSearchQuery(weightDrawer.skuName);
                    setWeightCatFilter('All');
                    setWeightDrawer((p) => ({ ...p, open: false }));
                    setActiveTab('weights');
                  }}
                  className="w-full py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-[#1D4ED8] cursor-pointer"
                >
                  Open Full Unit Weight Master Registry →
                </button>
              )}
            </div>

            <div className="p-5 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/70">
              <button
                type="button"
                onClick={() => setWeightDrawer((p) => ({ ...p, open: false }))}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Calibrated Weight</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: POST SINGLE PACKING MATERIAL MOVEMENT (+IN / −OUT)
         ===================================================================== */}
      {entryModal.open && (() => {
        const curItem = packData.items.find((x) => x.n === entryModal.i) || packData.items[0];
        const enteredQty = parseFloat(entryModal.q) || 0;
        const currentStock = curItem ? Number(curItem.stock || 0) : 0;
        const projectedStock = entryModal.tp === 'in' ? currentStock + enteredQty : currentStock - enteredQty;
        const isInsufficient = entryModal.tp === 'out' && enteredQty > currentStock;
        const isKg = (curItem?.u || '').toUpperCase().includes('KG');

        const availableCategories = ['All', 'Caps', 'Stickers', 'Sleeves', 'Pouches & Sacks'];
        const filteredSkus = packData.items.filter((it) => {
          const matchCat = modalCatFilter === 'All' || it.c === modalCatFilter;
          const matchSearch = !modalSearch.trim() ||
            it.n.toLowerCase().includes(modalSearch.toLowerCase()) ||
            it.c.toLowerCase().includes(modalSearch.toLowerCase());
          return matchCat && matchSearch;
        });

        const qtyPresets = isKg ? [10, 25, 50, 100, 250] : [250, 500, 1000, 2500, 5000, 10000];
        const computedReqSheets =
          curItem?.c === 'Stickers' && curItem?.stickersPerSheet > 0 && enteredQty > 0
            ? Math.ceil(enteredQty / curItem.stickersPerSheet)
            : 0;
        const computedDispenseGrams =
          !isKg && enteredQty > 0
            ? computedReqSheets > 0 && curItem?.sheetWeightGrams > 0
              ? +(computedReqSheets * curItem.sheetWeightGrams).toFixed(1)
              : curItem?.unitWeightGrams > 0
              ? +(enteredQty * curItem.unitWeightGrams).toFixed(1)
              : 0
            : 0;

        return (
          <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-4 overflow-hidden">
            <form
              onSubmit={handleSaveEntry}
              className="w-full max-w-3xl max-h-[92dvh] bg-white rounded-2xl shadow-2xl border border-slate-200/90 flex flex-col overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
                <div className="flex items-center gap-3">
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center text-white ${
                      entryModal.tp === 'in' ? 'bg-emerald-600' : 'bg-amber-600'
                    }`}
                  >
                    {entryModal.tp === 'in' ? <ArrowDownLeft className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
                  </span>
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      {entryModal.tp === 'in' ? 'Post Inward Stock Receipt' : 'Issue to Packing Line'}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {entryModal.tp === 'in'
                        ? 'Supplier Shipment / GRN • Central Packing Godown (U-GODOWN-PACK)'
                        : 'Production Line Consumption • Central Packing Godown (U-GODOWN-PACK)'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEntryModal((p) => ({ ...p, open: false }))}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {entryModal.error && (
                <div className="px-6 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs font-bold">
                  {entryModal.error}
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {!entryModal.lockedDirection && (
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setEntryModal((p) => ({
                          ...p,
                          tp: 'in',
                          p: 'Malabar PET & Blow Moulders',
                          r: `DC-2026-${Math.floor(1000 + Math.random() * 8999)}`,
                          error: ''
                        }))
                      }
                      className={`p-3 rounded-xl border text-left cursor-pointer ${
                        entryModal.tp === 'in' ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200'
                      }`}
                    >
                      <div className="text-xs font-black text-slate-900">+ Inward Stock Receipt</div>
                      <div className="text-[10px] text-slate-500">Supplier Shipment / GRN</div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEntryModal((p) => ({
                          ...p,
                          tp: 'out',
                          p: PACKING_PRODUCTION_LINES[0],
                          r: `BWO-2026-${Math.floor(1100 + Math.random() * 90)}`,
                          error: ''
                        }))
                      }
                      className={`p-3 rounded-xl border text-left cursor-pointer ${
                        entryModal.tp === 'out' ? 'border-amber-600 bg-amber-50' : 'border-slate-200'
                      }`}
                    >
                      <div className="text-xs font-black text-slate-900">− Issue to Packing Line</div>
                      <div className="text-[10px] text-slate-500">Production Line Consumption</div>
                    </button>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1">
                    {availableCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setModalCatFilter(cat)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                          modalCatFilter === cat ? 'bg-[#1D4ED8] text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={modalSearch}
                    onChange={(e) => setModalSearch(e.target.value)}
                    placeholder="Quick search SKU..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                  />
                  <select
                    value={entryModal.i}
                    onChange={(e) => setEntryModal((p) => ({ ...p, i: e.target.value, error: '' }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                  >
                    {filteredSkus.map((it) => (
                      <option key={it.n} value={it.n}>
                        [{it.c}] {it.n}
                      </option>
                    ))}
                  </select>

                  {/* Dedicated Dynamic Current Stock Display Field */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Current Stock
                    </label>
                    <div className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-sm font-mono font-black text-slate-900">
                          {fmtNum(currentStock)}
                        </span>
                        <span className="text-xs font-bold text-slate-500">
                          {curItem?.u || 'NOS'}
                        </span>
                      </div>
                      {curItem?.status && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${getStatusBadgeClasses(curItem.status)}`}
                        >
                          {curItem.status}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Quantity ({curItem?.u || 'NOS'}) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={entryModal.q}
                      onChange={(e) => setEntryModal({ ...entryModal, q: e.target.value, error: '' })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono font-black"
                    />
                    {computedDispenseGrams > 0 && (
                      <div className="text-[11px] font-bold text-[#1D4ED8] mt-1">
                        ⚖️ Target Dispense: {fmtGrams(computedDispenseGrams)}
                        {computedReqSheets > 0
                          ? ` • ${computedReqSheets.toLocaleString('en-IN')} Sheets (${curItem.sheetWeightGrams}g / ${curItem.stickersPerSheet} sht)`
                          : ` (${curItem.unitWeightGrams} g/pc)`}
                      </div>
                    )}
                    {curItem && CAP_SKU_METADATA[curItem.n] && (
                      <div
                        className={`mt-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-bold ${CAP_SKU_METADATA[curItem.n].badgeClass}`}
                      >
                        {CAP_SKU_METADATA[curItem.n].shortBadge}: {CAP_SKU_METADATA[curItem.n].pairingHint}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Transaction Date *</label>
                    <input
                      type="date"
                      required
                      value={entryModal.d}
                      onChange={(e) => setEntryModal({ ...entryModal, d: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono font-bold"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {qtyPresets.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setEntryModal({ ...entryModal, q: String(amt), error: '' })}
                      className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-[#EFF6FF] border border-slate-200 text-[11px] font-mono font-bold cursor-pointer"
                    >
                      +{amt.toLocaleString('en-IN')}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {entryModal.tp === 'in' ? 'Supplier / Vendor *' : 'Packing Line *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={entryModal.p}
                      onChange={(e) => setEntryModal({ ...entryModal, p: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Challan / Batch Ref *</label>
                    <input
                      type="text"
                      required
                      value={entryModal.r}
                      onChange={(e) => setEntryModal({ ...entryModal, r: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Description <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={entryModal.notes || ''}
                    onChange={(e) => setEntryModal({ ...entryModal, notes: e.target.value, error: '' })}
                    placeholder={
                      entryModal.tp === 'in'
                        ? 'Enter inward receipt description (e.g., supplier delivery notes, carton/bag count, condition)...'
                        : 'Enter packing line issue description (e.g., shift, target brand/product batch, line remarks)...'
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400"
                  />
                </div>
              </div>

              <div className="px-6 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                <div className="text-xs text-slate-600">
                  {isInsufficient ? (
                    <span className="font-black text-rose-700 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{NEGATIVE_STOCK_ERROR}</span>
                    </span>
                  ) : (
                    <>
                      On-Hand: <strong>{fmtNum(currentStock)}</strong> → Projected:{' '}
                      <strong className="text-slate-900">
                        {fmtNum(projectedStock)} {curItem?.u || 'NOS'}
                      </strong>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEntryModal((p) => ({ ...p, open: false }))}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isInsufficient || !(enteredQty > 0) || !String(entryModal.notes || '').trim()}
                    className={`px-5 py-2 rounded-xl text-xs font-black text-white cursor-pointer ${
                      isInsufficient || !(enteredQty > 0) || !String(entryModal.notes || '').trim()
                        ? 'bg-slate-300 cursor-not-allowed'
                        : entryModal.tp === 'in'
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-amber-600 hover:bg-amber-700'
                    }`}
                  >
                    {entryModal.tp === 'in' ? '+ Post Inward Receipt' : '− Issue to Packing Line'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        );
      })()}

      {/* MODAL: NEW PACKING GRN */}
      {grnModal.open && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (onCreateGrn) {
                await onCreateGrn({
                  ...grnModal,
                  material_category: 'Packing Raw Material',
                  received_by: currentUser?.full_name || 'Suresh Babu (Packing Materials Manager)'
                });
              }
              setGrnModal({ ...grnModal, open: false });
              notify(`✅ Logged Packing GRN for ${grnModal.item_name}`);
            }}
            className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 shadow-xl"
          >
            <h3 className="text-base font-extrabold text-slate-900">Log New Packing Material GRN</h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Packing Material SKU</label>
              <select
                value={grnModal.item_name}
                onChange={(e) => setGrnModal({ ...grnModal, item_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
              >
                {packData.items.map((it) => (
                  <option key={it.n} value={it.n}>
                    {it.n}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">PO Reference</label>
                <input
                  type="text"
                  value={grnModal.po_no}
                  onChange={(e) => setGrnModal({ ...grnModal, po_no: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Received Qty</label>
                <input
                  type="number"
                  value={grnModal.received_qty}
                  onChange={(e) => setGrnModal({ ...grnModal, received_qty: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGrnModal({ ...grnModal, open: false })}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0F3460] text-white text-xs font-bold cursor-pointer"
              >
                Submit Packing GRN
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CHRONOLOGICAL RUNNING BALANCE LEDGER */}
      {ledgerModal.open && ledgerData && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-4 sm:p-6 w-full max-w-3xl max-h-[85dvh] overflow-y-auto space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Running Balance Ledger — {ledgerData.item.n}
                </h3>
                <p className="text-xs text-slate-500">
                  Category: {ledgerData.item.c} • Opening: {fmtNum(ledgerData.item.o)} {ledgerData.item.u} • Closing:{' '}
                  <strong>
                    {fmtNum(ledgerData.item.stock)} {ledgerData.item.u}
                  </strong>
                  {ledgerData.item.unitWeightGrams > 0 && (
                    <span className="ml-2 text-[#1D4ED8] font-bold">
                      • Calibrated Weight: {ledgerData.item.unitWeightGrams} g/pc
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLedgerModal({ open: false, itemName: '' })}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Line/Description</th>
                  <th className="py-2 px-3">Slip / Ref</th>
                  <th className="py-2 px-3 text-right">+ In</th>
                  <th className="py-2 px-3 text-right">− Out</th>
                  <th className="py-2 px-3 text-right">Running Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledgerData.ledgerRows.map((r, i) => (
                  <tr key={i}>
                    <td className="py-2 px-3 font-mono">{r.d || 'undated'}</td>
                    <td className="py-2 px-3">
                      <div className="font-semibold text-slate-800">{r.p || '—'}</div>
                      {r.notes && (
                        <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">{r.notes}</div>
                      )}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-500">{r.r || '—'}</td>
                    <td className="py-2 px-3 text-right font-mono text-emerald-700">
                      {r.n > 0 ? `+${fmtNum(r.n)}` : '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-amber-700">
                      {r.o > 0 ? `−${fmtNum(r.o)}` : '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-extrabold">
                      {fmtNum(r.bal)} {ledgerData.item.u}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}

      {/* PRINTABLE FLOOR PICKLIST & STOREKEEPER ISSUE SLIP MODAL */}
      {picklistPrintModalOpen && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto print:p-0 print:bg-white print:static">
          <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl border border-slate-200 overflow-hidden print:border-none print:shadow-none print:max-w-none print:rounded-none">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4 text-blue-300" />
                <span className="text-xs font-black tracking-wide">
                  Floor Picklist &amp; Scale Dispensing Slip — {batchRefId}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save A4 PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareWhatsAppPicklist}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPicklistPrintModalOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div id="printable-po-document" className="main-container p-6 space-y-4 text-slate-900">
              <div className="bg-[#0F3460] text-white p-4 rounded-xl flex items-center justify-between gap-4">
                <div>
                  <div className="text-base font-black tracking-wide uppercase">
                    MALABAR MYLEGACY LLP
                  </div>
                  <div className="text-[10px] font-bold text-blue-200 uppercase tracking-wider">
                    CENTRAL MANUFACTURING COMPLEX • WAYANAD HUB, KERALA • U-GODOWN-PACK
                  </div>
                </div>
                <div className="text-right font-mono text-xs">
                  <div className="font-black text-sm text-white">{batchRefId}</div>
                  <div className="text-[10px] text-blue-200">Date: {new Date().toISOString().slice(0, 10)}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 px-4 py-2.5 rounded-lg border border-slate-200">
                <div>
                  <h3 className="text-sm font-black text-[#0F3460] uppercase">
                    SMART PACKING ALLOCATION — SCALE &amp; FLOOR PICKLIST
                  </h3>
                  <div className="text-xs font-bold text-slate-700">
                    {batchBomCalculation.isMultiPackSplit
                      ? `Smart Multi-Pack Tank Split (${batchBomCalculation.activeRuns.length} Variants)`
                      : batchBomCalculation.kit.product}
                  </div>
                </div>
                <div className="text-right">
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-300 text-[10px] font-black text-[#0F3460]">
                    {batchBomCalculation.closureMeta.shortPill}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Bulk Tank</div>
                  <div className="font-mono font-black">
                    {batchBomCalculation.effectiveVolumeL} L / {batchBomCalculation.effectiveWeightKg} KG
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Containers / Boxes</div>
                  <div className="font-mono font-black">
                    {batchBomCalculation.totalPrimaryUnits.toLocaleString('en-IN')} pcs / {batchBomCalculation.totalMasterCartons.toLocaleString('en-IN')} box
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Scale Net Target</div>
                  <div className="font-mono font-black text-[#1D4ED8]">
                    {(batchBomCalculation.totalScaleTargetGrams / 1000).toFixed(3)} kg ({batchBomCalculation.totalStickerSheets} Sheets)
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Combo / Sleeves</div>
                  <div className="font-mono font-black">
                    {batchBomCalculation.isComboBatch
                      ? `${batchBomCalculation.totalComboSleevesRequired} Sleeves`
                      : '0 (Standard)'}
                  </div>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-xs border border-slate-200">
                <thead className="bg-[#0F3460] text-white text-[10px] font-black uppercase">
                  <tr>
                    <th className="py-2 px-3">Mode</th>
                    <th className="py-2 px-3">Packing Material SKU &amp; Role</th>
                    <th className="py-2 px-3 text-right">Issue Qty</th>
                    <th className="py-2 px-3 text-right">Sheets / Sleeves</th>
                    <th className="py-2 px-3 text-right">Target Wt (kg / g)</th>
                    <th className="py-2 px-3 text-right">Actual Scale (kg)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {batchBomCalculation.componentRows.map((r, i) => (
                    <tr key={i}>
                      <td className="py-2 px-3 text-[10px] font-bold">
                        {r.dispensingMode === 'COUNT_BASED' ? 'Count' : 'Scale'}
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-bold text-slate-900">
                          {r.fragranceMeta ? `[${r.fragranceMeta.variant.toUpperCase()}] ` : ''}
                          {r.materialSku}
                        </div>
                        <div className="text-[10px] text-slate-500">{r.role}</div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-black">
                        {fmtNum(r.effectiveDeductQty)} {r.uom}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {r.requiredSheets > 0
                          ? `${r.requiredSheets} Sheets`
                          : r.comboSetsRequired > 0
                          ? `${r.comboSetsRequired} Sleeves`
                          : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-[#1D4ED8]">
                        {r.targetNetWeightKg > 0 && r.dispensingMode === 'WEIGHT_DISPENSED'
                          ? `${r.targetNetWeightKg.toFixed(3)} kg (${Math.round(r.targetNetWeightGrams)}g)`
                          : 'Count'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {r.actualWeighedKg > 0 ? `${r.actualWeighedKg.toFixed(3)} kg` : '_______ kg'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="pt-4 grid grid-cols-3 gap-6 text-[11px] text-slate-600">
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-bold text-slate-800">Issued By (Packing Godown)</div>
                  <div>{currentUser?.full_name || 'Suresh Babu'}</div>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-bold text-slate-800">Scale Verified By</div>
                  <div>Riyas K. / Floor In-Charge</div>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-bold text-slate-800">Received By (Packing Line)</div>
                  <div className="truncate">{selectedLine.split(':')[0]}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Critical Stock Threshold Modal */}
      <ThresholdEditModal
        isOpen={Boolean(thresholdModalItem)}
        onClose={() => setThresholdModalItem(null)}
        item={thresholdModalItem}
        currentUser={currentUser}
        onSaveThreshold={async (payload) => {
          const res = await onSaveStockThreshold(payload);
          if (!res?.error) {
            notify(
              `Updated critical threshold for "${payload.item_name}" (Crit ≤ ${payload.critical_limit}, Healthy > ${payload.reorder_limit}) — Recorded to Audit Trail.`
            );
          }
          return res;
        }}
      />

      {/* Phenyle Sticker Batch Modal (Single Variant vs. Exploded Combo) */}
      <PhenyleStickerBatchModal
        open={phenyleStickerModal.open}
        onClose={() => setPhenyleStickerModal({ ...phenyleStickerModal, open: false })}
        initialBrand={phenyleStickerModal.brand}
        initialMode={phenyleStickerModal.mode}
        packItems={packData.items}
        packingUnitWeights={packingUnitWeights}
        currentUser={currentUser}
        onOrderDispatched={() => {
          if (onRefresh) onRefresh();
          notify('Sticker Batch Order dispatched successfully! Godown stock and daybook updated.');
        }}
      />
    </div>
  );
}

export default PackingMaterialsInventoryView;
