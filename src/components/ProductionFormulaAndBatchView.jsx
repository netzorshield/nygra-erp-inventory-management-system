import React, { useState, useMemo, useEffect } from 'react';
import {
  FlaskConical,
  Sparkles,
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  Sliders,
  Download,
  Search,
  Beaker,
  Box,
  Play,
  ArrowRight,
  AlertTriangle,
  Layers,
  Factory,
  RefreshCw,
  ExternalLink,
  X,
  ShieldAlert
} from 'lucide-react';
import { FG_ITEMS_FULL, PK_ITEMS_FULL } from '../data/nygraFullWorkbookData';
import {
  computeCanonicalInventory,
  buildErpSmartGraph,
  evaluateFormulaBom,
  normalizeChemBomLine,
  normalizePackBomLine,
  inferDefaultChemCost,
  inferDefaultPackCost,
  parseJsonArraySafe,
  normKey
} from '../utils/erpSmartEngine.js';
import { apiFetch } from '../utils/apiClient.js';
import { DynamicCustomFields, useFormRules } from '../context/SystemConfigContext.jsx';
import { NEGATIVE_STOCK_ERROR } from '../utils/stockValidation.js';
import { canExportCsv } from '../utils/granularPermissions.js';
import { downloadCsvChunked } from '../utils/secureExportUtils.js';

const REACTOR_VESSELS = [
  'SS-316 Jacketed Liquid Reactor #1 (2,500L)',
  'SS-316 High-Shear Gel Mixer #2 (1,500L)',
  'Emulsion Homogenizer Tank #3 (1,200L)',
  'HDPE/PP Acid-Resistant Reactor #4 (1,000L)',
  'PVC-Lined Hypo Blending Vessel #5 (1,000L)',
  'Horizontal Ribbon Blender & Cage Mill #1 (1,500 Kg)'
];

const BATCH_STAGES = [
  '1. Mixing & Blending',
  '2. Filling & Bottling',
  '3. R&D / In-Process Lab QC',
  '4. Packaging & Labeling',
  '5. Completed & Stocked in FG Godown'
];

// Smart Stoichiometric Formula Auto-Generator Engine (uses live canonical prices)
function generateSmartFormulaForProduct(productObj, targetBatchQty = 500, grade = 'Standard Commercial', inventory = null) {
  const name = productObj?.name || productObj?.n || 'Nygra Plus Matic Liquid 5kg';
  const brand = productObj?.brand || productObj?.c || 'NYGRA';
  const uom = productObj?.uom || productObj?.u || 'psc';
  const cartonPack = Number(productObj?.cartonPacking || productObj?.b || 12);
  const lower = name.toLowerCase();
  const gradeMult = grade === 'High-Active Premium' ? 1.18 : grade === 'Economy Bulk' ? 0.85 : 1.0;
  const scale = Math.max(1, Number(targetBatchQty || 500));

  const chemPrice = (mat, cat) => (inventory ? inventory.getChemPrice(mat) : inferDefaultChemCost(mat, cat));
  const packPrice = (mat, cat) => (inventory ? inventory.getPackPrice(mat) : inferDefaultPackCost(mat, cat));

  let category = 'Liquid Detergent (Matic)';
  let reactor = REACTOR_VESSELS[0];
  let mixTime = 50;
  let targetPh = '7.4 – 8.0';
  let targetVisc = '2,000 – 2,500 cP';
  let targetSpG = '1.050';
  let chemList = [];
  let packList = [];

  const isCombo2 = lower.includes('x2') || lower.includes('*2') || lower.includes('* 2') || lower.includes('2x') || lower.includes('combo');
  const is5Kg = lower.includes('5kg') || lower.includes('5 kg') || lower.includes('5 ltr') || lower.includes('5l');
  const is250x30 = lower.includes('250ml') && lower.includes('30');
  const packPool = inventory?.packList?.length ? inventory.packList : PK_ITEMS_FULL.map((p) => ({ name: p.n, category: p.c, uom: p.u }));

  if (lower.includes('powder')) {
    category = 'Detergent Powder';
    reactor = REACTOR_VESSELS[5];
    mixTime = 40;
    targetPh = '10.2 – 10.8 (1% Sol)';
    targetVisc = 'Free-Flowing Granular Powder';
    targetSpG = '0.68 Bulk Density';

    const kgPerUnit = lower.includes('6kg') ? 6 : lower.includes('5kg') ? 5 : lower.includes('4kg') ? 4 : lower.includes('3kg') ? 3 : lower.includes('2.5kg') ? 2.5 : lower.includes('500g') ? 0.5 : 1;
    const totalBulkKg = scale * kgPerUnit;

    chemList = [
      { material: 'SODA ASH LIGHT', category: 'Chemicals', qty: +(totalBulkKg * 0.30).toFixed(2), uom: 'KG', stage: 'Alkaline Base Charge' },
      { material: 'Salt', category: 'Chemicals', qty: +(totalBulkKg * 0.40).toFixed(2), uom: 'KG', stage: 'Ionic Builder Base' },
      { material: 'Acid Slurry( LABSA)- HMW', category: 'Chemicals', qty: +(totalBulkKg * 0.12 * gradeMult).toFixed(2), uom: 'KG', stage: 'Active Spray Neutralization' },
      { material: 'PRECIPITATED CALCUIM CARBONATE-PCC', category: 'Chemicals', qty: +(totalBulkKg * 0.10).toFixed(2), uom: 'KG', stage: 'Anti-Caking Filler' },
      { material: 'STPP', category: 'Chemicals', qty: +(totalBulkKg * 0.035 * gradeMult).toFixed(2), uom: 'KG', stage: 'Water Softener Chelator' },
      { material: 'A O S Sulphonate Powder Alpha Olefin', category: 'Chemicals', qty: +(totalBulkKg * 0.025 * gradeMult).toFixed(2), uom: 'KG', stage: 'Flash Foam Booster' },
      { material: 'Colour Salt Speckles', category: 'Chemicals', qty: +(totalBulkKg * 0.02).toFixed(2), uom: 'KG', stage: 'Visual Speckle Post-Blend' },
      { material: 'PERFUME - GOLDEN BELIA', category: 'Perfumes', qty: +(totalBulkKg * 0.003 * gradeMult).toFixed(2), uom: 'KG', stage: 'Spray Perfume Post-Cooling' }
    ];

    const pouchMatch =
      packPool.find((p) => p.category === 'Pouches & Sacks' && p.name.toLowerCase().includes(brand.toLowerCase()) && p.name.toLowerCase().includes(`${kgPerUnit}kg`)) ||
      packPool.find((p) => p.category === 'Pouches & Sacks' && p.uom === 'KGS') ||
      packPool[0];
    const sackMatch =
      packPool.find((p) => p.category === 'Pouches & Sacks' && p.uom === 'NOS' && p.name.toLowerCase().includes(brand.toLowerCase())) ||
      packPool.find((p) => p.name === 'Sack -Plain') ||
      packPool[0];

    packList = [
      { material: pouchMatch.name, category: 'Pouches & Sacks', qty: +(scale * 0.048).toFixed(2), uom: 'KGS' },
      { material: sackMatch.name, category: 'Pouches & Sacks', qty: Math.ceil(scale / Math.max(1, cartonPack)), uom: 'NOS' }
    ];
  } else if (lower.includes('dishwash') || lower.includes('dish wash')) {
    category = 'Dishwash Gel & Round';
    reactor = REACTOR_VESSELS[1];
    mixTime = 50;
    targetPh = '6.8 – 7.4';
    targetVisc = '3,000 – 3,500 cP';
    targetSpG = '1.045';

    const bottlesPerUnit = isCombo2 ? 2 : 1;
    const totalBottles = scale * bottlesPerUnit;
    const litersPerBottle = is5Kg ? 5 : 0.5;
    const totalLiters = totalBottles * litersPerBottle;

    chemList = [
      { material: 'SLES Paste 70%', category: 'Chemicals', qty: +(totalLiters * 0.16 * gradeMult).toFixed(2), uom: 'KG', stage: 'Primary Gel Surfactant' },
      { material: 'Acid Slurry( LABSA)- HMW', category: 'Chemicals', qty: +(totalLiters * 0.08 * gradeMult).toFixed(2), uom: 'KG', stage: 'Grease Cutting Active' },
      { material: 'CAUSTIC SODA FLAKES', category: 'Chemicals', qty: +(totalLiters * 0.012 * gradeMult).toFixed(2), uom: 'KG', stage: 'pH Neutralization to 7.0' },
      { material: 'COCOAMIDOPROPYL BETAINE(CAPB)', category: 'Chemicals', qty: +(totalLiters * 0.036 * gradeMult).toFixed(2), uom: 'KG', stage: 'Foam & Viscosity Booster' },
      { material: 'Salt', category: 'Chemicals', qty: +(totalLiters * 0.03).toFixed(2), uom: 'KG', stage: 'Electrolyte Viscosity Build' },
      { material: 'Perfume - Limoni (Dish)', category: 'Perfumes', qty: +(totalLiters * 0.0055 * gradeMult).toFixed(2), uom: 'KG', stage: 'Citrus Fragrance Blending' },
      { material: 'Colour - Acid Tartrazine', category: 'Colours', qty: +(totalLiters * 0.0004).toFixed(3), uom: 'KG', stage: 'Lemon Yellow Coloring' }
    ];

    const stickerName =
      brand === 'PERINNA'
        ? 'Sticker - Perinna Dishwash -Bottle Vibgyor'
        : brand === 'OMOS'
          ? 'Sticker - Omos Dishwash Liquid 500 Ml'
          : 'Sticker - Nygra Dishwash Liquid 500Ml (New)';
    const boxName =
      brand === 'PERINNA'
        ? 'Outer Box -  Perinna Dishwash Liquid 500ml*24'
        : brand === 'OMOS'
          ? 'Outer Box - Omos Dishwash 500ml*24 3Ply'
          : 'Outer Box - Nygra Dishwash Liquid 500ml * 24';

    packList = [
      { material: 'Bottle - 500 ML Dishwash ( Perinna,Nygra,Omos)', category: 'Bottles', qty: totalBottles, uom: 'NOS' },
      { material: '28 MM Pull Push Cap Yellow', category: 'Caps', qty: totalBottles, uom: 'NOS' },
      { material: stickerName, category: 'Stickers', qty: totalBottles, uom: 'NOS' },
      { material: 'PVC HS FILM ROLLS 190MMX40MIC-DISHGELL', category: 'Sleeves', qty: +(scale * 0.008).toFixed(2), uom: 'KGS' },
      { material: boxName, category: 'Outer Boxes', qty: Math.ceil(totalBottles / 24), uom: 'NOS' }
    ];
  } else if (lower.includes('phenyl')) {
    category = 'Disinfectant Phenyle';
    reactor = REACTOR_VESSELS[2];
    mixTime = 35;
    targetPh = '7.0 – 8.0';
    targetVisc = '120 – 250 cP (White Emulsion)';
    targetSpG = '1.010';

    const bottlesPerUnit = isCombo2 ? 2 : 1;
    const totalBottles = scale * bottlesPerUnit;
    const litersPerBottle = is5Kg ? 5 : 1;
    const totalLiters = totalBottles * litersPerBottle;

    const perfName = lower.includes('rose')
      ? 'Perfume - Rose IVY Inde'
      : lower.includes('lavender')
        ? 'Perfume - Lavender Millennium 8096'
        : lower.includes('lemon')
          ? 'Perfume Lemon Grass'
          : 'Perfume Jasmine';

    chemList = [
      { material: 'Phenyle compound lead ST046', category: 'Chemicals', qty: +(totalLiters * 0.085 * gradeMult).toFixed(2), uom: 'KG', stage: 'Concentrate Emulsification' },
      { material: 'Phenyl Emulsifier (PE-52755)', category: 'Chemicals', qty: +(totalLiters * 0.014 * gradeMult).toFixed(2), uom: 'KG', stage: 'High-Stability Emulsion' },
      { material: 'Benzalkonium Chloride B K C', category: 'Chemicals', qty: +(totalLiters * 0.012 * gradeMult).toFixed(2), uom: 'KG', stage: 'Bactericidal Biocide Boost' },
      { material: perfName, category: 'Perfumes', qty: +(totalLiters * 0.005 * gradeMult).toFixed(2), uom: 'KG', stage: 'Fragrance Homogenization' }
    ];

    const stickerName =
      brand === 'PERINNA'
        ? 'Sticker - Perinna Phenyle Jasmine'
        : brand === 'OMOS'
          ? 'Sticker - Omos Phenyle Jasmine 1 Ltr'
          : 'Sticker - Nygra Phenyle Jasmine 1 Ltr';
    const boxName = brand === 'PERINNA' ? 'Outer Box - Perinna Phenyle 1 L * 12' : 'Outer Box - Phenyl Plain';

    packList = [
      { material: 'Bottle - 1000 ML Phenyl Pet 26g', category: 'Bottles', qty: totalBottles, uom: 'NOS' },
      { material: '28 MM PCO Long Neck Cap', category: 'Caps', qty: totalBottles, uom: 'NOS' },
      { material: '28 MM Inner Cap', category: 'Caps', qty: totalBottles, uom: 'NOS' },
      { material: stickerName, category: 'Stickers', qty: totalBottles, uom: 'NOS' },
      { material: 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl', category: 'Sleeves', qty: +(scale * 0.012).toFixed(2), uom: 'KGS' },
      { material: boxName, category: 'Outer Boxes', qty: Math.ceil(totalBottles / 12), uom: 'NOS' }
    ];
  } else if (lower.includes('toilet') || lower.includes('bathroom')) {
    category = 'Toilet & Bathroom Cleaner';
    reactor = REACTOR_VESSELS[3];
    mixTime = 45;
    targetPh = '1.0 – 1.8 (Acidic)';
    targetVisc = '1,600 – 2,000 cP';
    targetSpG = '1.065';

    const bottlesPerUnit = isCombo2 ? 2 : 1;
    const totalBottles = scale * bottlesPerUnit;
    const totalLiters = totalBottles * (is5Kg ? 5 : 0.5);

    chemList = [
      { material: 'H C L (Hydrocloric Acid)', category: 'Chemicals', qty: +(totalLiters * 0.33 * gradeMult).toFixed(2), uom: 'KG', stage: 'Acid Descaling Core' },
      { material: 'ACID THICKNER', category: 'Chemicals', qty: +(totalLiters * 0.048 * gradeMult).toFixed(2), uom: 'KG', stage: 'Cationic Acid Viscosity Build' },
      { material: 'Sulphamic Acid', category: 'Chemicals', qty: +(totalLiters * 0.024).toFixed(2), uom: 'KG', stage: 'Limescale Chelator' },
      { material: lower.includes('bathroom') ? 'Colour - Acid Rhodamine BL (CP009)' : 'Colour - Acid Blue 80', category: 'Colours', qty: +(totalLiters * 0.0008).toFixed(3), uom: 'KG', stage: 'Acid-Fast Dye Addition' },
      { material: 'Perfume - SYN Myman', category: 'Perfumes', qty: +(totalLiters * 0.0045 * gradeMult).toFixed(2), uom: 'KG', stage: 'Acid-Stable Fragrance' }
    ];

    const bottleName = lower.includes('bathroom') ? 'Bottle - 500 ML Bathroom Cleaner' : 'Bottle - 500 ML HDPE TLC Bottle';
    const stickerName = lower.includes('bathroom') ? 'Sticker - Nygra Bathroom Cleaner 500 Ml' : 'Sticker - Nygra Toilet Cleaner 500 Ml';
    const boxName = lower.includes('bathroom') ? 'Outer Box - Nygra Bathroom Cleaner 500ml *24' : 'Outer Box - Nygra Toilet Cleaner) 500ml *24';

    packList = [
      { material: bottleName, category: 'Bottles', qty: totalBottles, uom: 'NOS' },
      { material: '28 MM Inner Cap', category: 'Caps', qty: totalBottles, uom: 'NOS' },
      { material: stickerName, category: 'Stickers', qty: totalBottles, uom: 'NOS' },
      { material: boxName, category: 'Outer Boxes', qty: Math.ceil(totalBottles / 24), uom: 'NOS' }
    ];
  } else if (lower.includes('clorux') || lower.includes('bleach') || lower.includes('chlorex')) {
    category = 'Bleach & Clorux';
    reactor = REACTOR_VESSELS[4];
    mixTime = 30;
    targetPh = '11.5 – 12.4';
    targetVisc = '40 – 80 cP';
    targetSpG = '1.080';

    const bottlesPerUnit = isCombo2 ? 2 : 1;
    const totalBottles = scale * bottlesPerUnit;
    const litersPerBottle = is250x30 ? 0.25 : 0.5;
    const totalLiters = totalBottles * litersPerBottle;

    chemList = [
      { material: 'Sodium Hypochlorite', category: 'Chemicals', qty: +(totalLiters * 0.70 * gradeMult).toFixed(2), uom: 'KG', stage: 'Available Chlorine Charge' },
      { material: 'CAUSTIC SODA FLAKES', category: 'Chemicals', qty: +(totalLiters * 0.032).toFixed(2), uom: 'KG', stage: 'Alkaline Chlorine Stabilizer' },
      { material: 'SLES Paste 70%', category: 'Chemicals', qty: +(totalLiters * 0.06 * gradeMult).toFixed(2), uom: 'KG', stage: 'Surface Wetting Surfactant' }
    ];

    packList = [
      { material: is250x30 ? 'Bottle - 250 ML HDPE Clorex' : 'Bottle - 500 ML HDPE Clorex Bottle', category: 'Bottles', qty: totalBottles, uom: 'NOS' },
      { material: '28 MM Inner Cap', category: 'Caps', qty: totalBottles, uom: 'NOS' },
      { material: is250x30 ? 'Sticker - Shilah Clorux 250Ml' : 'Sticker - Nygra Clorux 500 Ml', category: 'Stickers', qty: totalBottles, uom: 'NOS' },
      { material: 'Outer Box - Nygra Chlorex 500 Ml*24', category: 'Outer Boxes', qty: Math.ceil(totalBottles / 24), uom: 'NOS' }
    ];
  } else if (lower.includes('floor')) {
    category = 'Surface & Floor Cleaner';
    reactor = REACTOR_VESSELS[0];
    mixTime = 40;
    targetPh = '7.0 – 7.8';
    targetVisc = '450 – 850 cP';
    targetSpG = '1.020';

    const bottlesPerUnit = isCombo2 ? 2 : 1;
    const totalBottles = scale * bottlesPerUnit;
    const totalLiters = totalBottles * (is5Kg ? 5 : lower.includes('1 ltr') || lower.includes('1000ml') ? 1 : 0.5);

    chemList = [
      { material: 'SLES Paste 70%', category: 'Chemicals', qty: +(totalLiters * 0.08 * gradeMult).toFixed(2), uom: 'KG', stage: 'Non-Streak Surfactant Base' },
      { material: 'Benzalkonium Chloride B K C', category: 'Chemicals', qty: +(totalLiters * 0.025 * gradeMult).toFixed(2), uom: 'KG', stage: '99.9% Germ Kill Disinfectant' },
      { material: 'Emulsifier Alphox 200', category: 'Chemicals', qty: +(totalLiters * 0.018).toFixed(2), uom: 'KG', stage: 'Perfume Solubilizer' },
      { material: 'Perfume: Citronella', category: 'Perfumes', qty: +(totalLiters * 0.006 * gradeMult).toFixed(2), uom: 'KG', stage: 'Floor Bouquet Fragrance' },
      { material: 'Colour - Pea Green', category: 'Colours', qty: +(totalLiters * 0.0003).toFixed(3), uom: 'KG', stage: 'Tint Adjustment' }
    ];

    packList = [
      { material: 'Bottle - 500 ML HDPE- Floor Cleaner Omos', category: 'Bottles', qty: totalBottles, uom: 'NOS' },
      { material: '28 MM PCO Long Neck Cap', category: 'Caps', qty: totalBottles, uom: 'NOS' },
      { material: 'Sticker - Nygra Floor Cleaner Jasmine 500 Ml', category: 'Stickers', qty: totalBottles, uom: 'NOS' },
      { material: 'Outer Box - Nygra Floor Cleaner 500ml *24', category: 'Outer Boxes', qty: Math.ceil(totalBottles / 24), uom: 'NOS' }
    ];
  } else {
    category = 'Liquid Detergent (Matic)';
    reactor = REACTOR_VESSELS[0];
    mixTime = 60;
    targetPh = '7.5 – 8.2';
    targetVisc = '2,200 – 2,600 cP';
    targetSpG = '1.055';

    const kgPerUnit = is5Kg ? 5 : 1;
    const totalLiquidKg = scale * kgPerUnit;

    chemList = [
      { material: 'SLES Paste 70%', category: 'Chemicals', qty: +(totalLiquidKg * 0.12 * gradeMult).toFixed(2), uom: 'KG', stage: 'Primary Surfactant Dissolution' },
      { material: 'Acid Slurry( LABSA)- HMW', category: 'Chemicals', qty: +(totalLiquidKg * 0.055 * gradeMult).toFixed(2), uom: 'KG', stage: 'Active Neutralization' },
      { material: 'CAUSTIC SODA FLAKES', category: 'Chemicals', qty: +(totalLiquidKg * 0.0092 * gradeMult).toFixed(2), uom: 'KG', stage: 'pH Neutralization' },
      { material: 'COCOAMIDOPROPYL BETAINE(CAPB)', category: 'Chemicals', qty: +(totalLiquidKg * 0.0225 * gradeMult).toFixed(2), uom: 'KG', stage: 'Foam & Viscosity Boost' },
      { material: 'HPMC - Polymer Powder', category: 'Chemicals', qty: +(totalLiquidKg * 0.006).toFixed(2), uom: 'KG', stage: 'Rheology Modifier' },
      { material: 'E D T A', category: 'Chemicals', qty: +(totalLiquidKg * 0.002).toFixed(2), uom: 'KG', stage: 'Water Softener Chelator' },
      { material: 'Perfume - Bluish Design', category: 'Perfumes', qty: +(totalLiquidKg * 0.00325 * gradeMult).toFixed(2), uom: 'KG', stage: 'Cold Fragrance Blending' },
      { material: 'COLOUR - OCEAN BLUE A', category: 'Colours', qty: +(totalLiquidKg * 0.00022).toFixed(3), uom: 'KG', stage: 'Optical Blue Tint' }
    ];

    const bottleName = is5Kg
      ? brand === 'SHILAH'
        ? 'Bottle - 5000 ML HDPE Shilah Liquid'
        : 'Bottle - 5000 ML Olive Bottle 260 Gm with LID'
      : 'Bottle - 1000 ML HDPE Fabric Container - Milky White';
    const stickerName = is5Kg
      ? brand === 'PERINNA'
        ? 'Sticker - Perinna Matic Liquid- Vibgyor'
        : brand === 'SHILAH'
          ? 'Sticker - Shila Detergent Liquid 5kg'
          : 'Sticker - Nygra Plus Matic Liquid 5 Ltr'
      : 'Sticker - Nygra Matic Liquid 1 Ltr';
    const boxName = is5Kg
      ? brand === 'PERINNA'
        ? 'Outer Box - Perinna Matic Liquid 5ltr x 4'
        : brand === 'SHILAH'
          ? 'Outer Box - Shilah Matic Detergent  5L * 4'
          : 'Outer Box - Nygra Plus Matic Liquid) 5 L * 4'
      : 'Outer Box - Nygra Matic Liquid 1ltrx12 3ply';

    packList = [
      { material: bottleName, category: 'Bottles', qty: scale, uom: 'NOS' },
      { material: stickerName, category: 'Stickers', qty: scale, uom: 'NOS' },
      { material: boxName, category: 'Outer Boxes', qty: Math.ceil(scale / (is5Kg ? 4 : 12)), uom: 'NOS' }
    ];
  }

  const enrichedChem = chemList.map((c) => {
    const cost = chemPrice(c.material, c.category);
    return { ...c, name: c.material, role: c.stage, qtyPerBaseBatch: c.qty, unitCost: cost, rate: cost };
  });
  const enrichedPack = packList.map((p) => {
    const cost = packPrice(p.material, p.category);
    return { ...p, name: p.material, unitCost: cost, rate: cost };
  });

  const cleanCode = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);

  return {
    bom_code: `BOM-${String(brand).slice(0, 3).toUpperCase()}-${cleanCode}`,
    formula_name: `${name} (${grade} BOM)`,
    product_name: name,
    brand,
    product_category: category,
    base_batch_qty: scale,
    output_uom: uom,
    creation_mode: 'Auto-Generated',
    formulation_grade: grade,
    reactor_type: reactor,
    mixing_time_mins: mixTime,
    target_ph: targetPh,
    target_viscosity: targetVisc,
    target_sp_gravity: targetSpG,
    chemical_ingredients: enrichedChem,
    packing_materials: enrichedPack,
    notes: `Auto-generated ${grade} production formula for ${scale} ${uom} of ${name}.`
  };
}

export default function ProductionFormulaAndBatchView({
  data,
  currentUser = null,
  activeRole,
  onRefresh,
  onNavigateNav,
  focusContext = null,
  onClearFocus = null
}) {
  const canExportBomCsv = canExportCsv(currentUser || activeRole);
  const [activeSubTab, setActiveSubTab] = useState('builder'); // 'builder' | 'library' | 'batches' | 'mrp'
  const [toast, setToast] = useState(null);
  const [busyAction, setBusyAction] = useState('');

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 5000);
  };

  // =========================================================================
  // 1. CANONICAL LIVE INVENTORY & CROSS-MODULE DEPENDENCY GRAPH
  // =========================================================================
  const inventory = useMemo(
    () =>
      computeCanonicalInventory({
        chemicalCatalog: data?.chemicalCatalog || [],
        packingCatalog: data?.packingCatalog || [],
        fgCatalog: data?.fgCatalog || [],
        godownOps: data?.godownOps || []
      }),
    [data?.chemicalCatalog, data?.packingCatalog, data?.fgCatalog, data?.godownOps]
  );

  const smartGraph = useMemo(
    () =>
      buildErpSmartGraph({
        productMasterProfiles: data?.productMasterProfiles || [],
        productionFormulas: data?.productionFormulas || [],
        productionBatchesV2: data?.productionBatchesV2 || [],
        inventory
      }),
    [data?.productMasterProfiles, data?.productionFormulas, data?.productionBatchesV2, inventory]
  );

  // Unified Finished Product Catalog (Master Profiles + DB FG Catalog + Workbook Fallback)
  const unifiedProducts = useMemo(() => {
    const map = new Map();
    (FG_ITEMS_FULL || []).forEach((it) => {
      map.set(normKey(it.n), {
        name: it.n,
        brand: it.c || 'NYGRA',
        uom: it.u || 'psc',
        cartonPacking: Number(it.b || 12),
        source: 'FG Catalog',
        profile: null
      });
    });
    (data?.fgCatalog || []).forEach((fg) => {
      if (fg.is_active === 0) return;
      map.set(normKey(fg.name), {
        name: fg.name,
        brand: fg.brand || 'NYGRA',
        uom: fg.uom || 'pcs',
        cartonPacking: Number(fg.carton_packing || 12),
        unitMrp: Number(fg.unit_price || 180),
        source: 'FG Catalog',
        profile: null
      });
    });
    (data?.productMasterProfiles || []).forEach((pm) => {
      const k = normKey(pm.product_name);
      const prev = map.get(k) || {};
      map.set(k, {
        ...prev,
        name: pm.product_name,
        brand: pm.brand_code || prev.brand || 'NYGRA',
        uom: prev.uom || 'pcs',
        cartonPacking: Number(pm.units_per_carton || prev.cartonPacking || 12),
        unitMrp: Number(pm.unit_mrp || prev.unitMrp || 180),
        skuCode: pm.sku_code,
        profileId: pm.id,
        profile: pm,
        source: 'Brand & Product Master'
      });
    });
    return [...map.values()].sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name));
  }, [data?.fgCatalog, data?.productMasterProfiles]);

  // Normalized saved formulas enriched with live canonical readiness + linked Master Profile
  const savedFormulas = useMemo(() => {
    return (data?.productionFormulas || []).map((f) => {
      const linkedProfile =
        smartGraph.profileByFormulaId.get(f.id) ||
        smartGraph.profileByProductNorm.get(normKey(f.product_name)) ||
        null;
      const chem = parseJsonArraySafe(f.chemical_ingredients_json)
        .map((c) => normalizeChemBomLine(c, inventory))
        .filter(Boolean);
      const pack = parseJsonArraySafe(f.packing_materials_json)
        .map((p) => normalizePackBomLine(p, inventory, f.base_batch_qty || 500, linkedProfile?.units_per_carton || 12))
        .filter(Boolean);
      const liveEval = evaluateFormulaBom(
        { ...f, chemical_ingredients: chem, packing_materials: pack },
        inventory,
        f.base_batch_qty,
        linkedProfile
      );
      return {
        ...f,
        chemical_ingredients: chem,
        packing_materials: pack,
        linkedProfile,
        liveEval
      };
    });
  }, [data?.productionFormulas, smartGraph, inventory]);

  // Dynamic Brand Filter Pills (All registered brands + formula brands)
  const brandFilterList = useMemo(() => {
    const s = new Set(['ALL']);
    (data?.fgBrands || []).forEach((b) => b.code && s.add(String(b.code).toUpperCase()));
    savedFormulas.forEach((f) => f.brand && s.add(String(f.brand).toUpperCase()));
    return [...s];
  }, [data?.fgBrands, savedFormulas]);

  // =========================================================================
  // 2. FORMULA BUILDER & EDITOR STATE
  // =========================================================================
  const [builderMode, setBuilderMode] = useState('Auto-Generated');
  const [editingFormulaId, setEditingFormulaId] = useState(null);
  // updated_at of the formula as loaded: the server refuses the save if someone else changed it since
  const [editingFormulaVersion, setEditingFormulaVersion] = useState('');
  const [selectedProductName, setSelectedProductName] = useState('Nygra Plus Matic Liquid 5kg');
  const [autoTargetQty, setAutoTargetQty] = useState(500);
  const [autoGrade, setAutoGrade] = useState('Standard Commercial');

  // Field rules and custom fields set in Enterprise Configuration Studio → Dynamic Forms
  const formulaRules = useFormRules('productionFormula');
  const [formulaDraft, setFormulaDraft] = useState(() =>
    generateSmartFormulaForProduct(
      { name: 'Nygra Plus Matic Liquid 5kg', brand: 'NYGRA', uom: 'psc', cartonPacking: 4 },
      500,
      'Standard Commercial',
      null
    )
  );

  const selectedProductObj = useMemo(
    () =>
      unifiedProducts.find((p) => normKey(p.name) === normKey(selectedProductName)) ||
      unifiedProducts[0] || { name: 'Nygra Plus Matic Liquid 5kg', brand: 'NYGRA', uom: 'psc' },
    [unifiedProducts, selectedProductName]
  );

  // Linked Master Profile for the current draft product
  const draftLinkedProfile = useMemo(
    () => smartGraph.profileByProductNorm.get(normKey(formulaDraft.product_name)) || null,
    [smartGraph, formulaDraft.product_name]
  );

  // Live readiness evaluation for current draft (uses EXACT SAME engine as Brand & Product Master)
  const draftLiveEval = useMemo(
    () => evaluateFormulaBom(formulaDraft, inventory, formulaDraft.base_batch_qty, draftLinkedProfile),
    [formulaDraft, inventory, draftLinkedProfile]
  );

  const draftTotalKg = useMemo(
    () => (formulaDraft.chemical_ingredients || []).reduce((s, r) => s + Number(r.qty || 0), 0),
    [formulaDraft.chemical_ingredients]
  );

  // Handle Deep-Link Focus from Brand & Product Master / Chemicals / Packing Materials
  useEffect(() => {
    if (!focusContext) return;
    if (focusContext.tab) {
      setActiveSubTab(focusContext.tab);
    }
    if (focusContext.formulaId) {
      const target = savedFormulas.find((f) => f.id === focusContext.formulaId);
      if (target) {
        handleEditSavedFormula(target);
      }
    } else if (focusContext.productName) {
      const target = savedFormulas.find((f) => normKey(f.product_name) === normKey(focusContext.productName));
      if (target) {
        if (focusContext.tab === 'library') {
          setLibrarySearch(focusContext.productName);
        } else if (focusContext.tab !== 'batches') {
          handleEditSavedFormula(target);
        }
      } else {
        setSelectedProductName(focusContext.productName);
        setLibrarySearch(focusContext.productName);
      }
    }
    if (onClearFocus) onClearFocus();
  }, [focusContext]);

  const handleLoadFromMasterProfile = (profile) => {
    if (!profile) return;
    const baseBatch = Math.max(1, Number(profile.standard_batch_size || 1000));
    const packSize = Math.max(0.05, Number(profile.pack_size || 1));
    const baseUnits = Math.max(1, Math.ceil(baseBatch / packSize));
    const chemLines = parseJsonArraySafe(profile.chemical_bom ?? profile.chemical_bom_json)
      .map((c) => normalizeChemBomLine(c, inventory))
      .filter(Boolean);
    const packLines = parseJsonArraySafe(profile.packing_bom ?? profile.packing_bom_json)
      .map((p) => normalizePackBomLine(p, inventory, baseUnits, profile.units_per_carton || 12))
      .filter(Boolean);

    const existingFormula =
      (profile.linked_formula_id && savedFormulas.find((f) => f.id === profile.linked_formula_id)) ||
      savedFormulas.find((f) => normKey(f.product_name) === normKey(profile.product_name));

    setEditingFormulaId(existingFormula?.id || null);
    setEditingFormulaVersion(existingFormula?.updated_at || '');
    setBuilderMode('Master-Synced');
    setSelectedProductName(profile.product_name);
    setFormulaDraft({
      bom_code: existingFormula?.bom_code || `BOM-${profile.sku_code}`,
      formula_name: existingFormula?.formula_name || `${profile.product_name} — Master BOM`,
      product_name: profile.product_name,
      brand: profile.brand_code || 'NYGRA',
      product_category: profile.product_family || 'Home Care',
      base_batch_qty: baseBatch,
      output_uom: profile.pack_unit || 'L',
      creation_mode: 'Master-Synced',
      formulation_grade: existingFormula?.formulation_grade || 'Standard Commercial',
      reactor_type: existingFormula?.reactor_type || REACTOR_VESSELS[0],
      mixing_time_mins: existingFormula?.mixing_time_mins || 45,
      target_ph: existingFormula?.target_ph || '7.0 – 7.8',
      target_viscosity: existingFormula?.target_viscosity || '2,000 cP',
      target_sp_gravity: existingFormula?.target_sp_gravity || '1.045',
      chemical_ingredients: chemLines,
      packing_materials: packLines,
      notes: profile.notes || `Loaded directly from Brand & Product Master (${profile.sku_code}).`,
      custom_fields: existingFormula?.custom_fields || {}
    });
    showToast(`Loaded "${profile.product_name}" (${profile.sku_code}) directly from Brand & Product Master!`);
  };

  const handleAutoGenerateFormula = () => {
    const generated = generateSmartFormulaForProduct(selectedProductObj, autoTargetQty, autoGrade, inventory);
    setBuilderMode('Auto-Generated');
    setEditingFormulaId(null);
    setEditingFormulaVersion('');
    setFormulaDraft(generated);
    showToast(`Auto-generated ${autoGrade} formula with live godown prices for ${selectedProductObj.name}!`);
  };

  const handleStartManualFormula = () => {
    const firstChem = inventory.chemList[0] || { name: 'SLES Paste 70%', category: 'Chemicals', uom: 'KG', unitPrice: 94.5 };
    const firstPack = inventory.packList[0] || { name: '28 MM Inner Cap', category: 'Caps', uom: 'NOS', unitPrice: 1.05 };
    setBuilderMode('Manual Entry');
    setEditingFormulaId(null);
    setEditingFormulaVersion('');
    setFormulaDraft({
      bom_code: `BOM-MAN-${Math.floor(100 + Math.random() * 900)}`,
      formula_name: `${selectedProductObj.name} Custom Manual Formula`,
      product_name: selectedProductObj.name,
      brand: selectedProductObj.brand || 'NYGRA',
      product_category: 'Custom Manual Formulation',
      base_batch_qty: Number(autoTargetQty || 500),
      output_uom: selectedProductObj.uom || 'pcs',
      creation_mode: 'Manual Entry',
      formulation_grade: 'Custom Manual Spec',
      reactor_type: REACTOR_VESSELS[0],
      mixing_time_mins: 45,
      target_ph: '7.0 – 7.8',
      target_viscosity: '2,000 cP',
      target_sp_gravity: '1.045',
      chemical_ingredients: [
        {
          material: firstChem.name,
          name: firstChem.name,
          category: firstChem.category,
          qty: 50,
          uom: firstChem.uom || 'KG',
          unitCost: firstChem.unitPrice,
          rate: firstChem.unitPrice,
          stage: 'Stage 1 Base Charge'
        }
      ],
      packing_materials: [
        {
          material: firstPack.name,
          name: firstPack.name,
          category: firstPack.category,
          qty: Number(autoTargetQty || 500),
          uom: firstPack.uom || 'NOS',
          unitCost: firstPack.unitPrice,
          rate: firstPack.unitPrice
        }
      ],
      notes: 'Manually entered production formula (auto-syncs to Brand & Product Master).'
    });
    showToast('Switched to Manual Formula Entry mode.');
  };

  const addChemicalRow = () => {
    const defaultMat = inventory.chemList[0] || { name: 'SLES Paste 70%', category: 'Chemicals', uom: 'KG', unitPrice: 94.5 };
    setFormulaDraft((prev) => ({
      ...prev,
      chemical_ingredients: [
        ...(prev.chemical_ingredients || []),
        {
          material: defaultMat.name,
          name: defaultMat.name,
          category: defaultMat.category,
          qty: 25,
          uom: defaultMat.uom || 'KG',
          unitCost: defaultMat.unitPrice,
          rate: defaultMat.unitPrice,
          stage: 'Blending Addition'
        }
      ]
    }));
  };

  const updateChemicalRow = (idx, field, val) => {
    setFormulaDraft((prev) => {
      const updated = [...(prev.chemical_ingredients || [])];
      if (field === 'material') {
        const found = inventory.findChem(val);
        const price = found ? found.unitPrice : inferDefaultChemCost(val);
        updated[idx] = {
          ...updated[idx],
          material: val,
          name: val,
          category: found?.category || 'Chemicals',
          uom: found?.uom || updated[idx].uom || 'KG',
          unitCost: price,
          rate: price
        };
      } else if (field === 'unitCost') {
        updated[idx] = { ...updated[idx], unitCost: Number(val), rate: Number(val) };
      } else {
        updated[idx] = { ...updated[idx], [field]: val };
      }
      return { ...prev, chemical_ingredients: updated };
    });
  };

  const removeChemicalRow = (idx) => {
    setFormulaDraft((prev) => ({
      ...prev,
      chemical_ingredients: (prev.chemical_ingredients || []).filter((_, i) => i !== idx)
    }));
  };

  const addPackingRow = () => {
    const defaultPk = inventory.packList[0] || { name: '28 MM Inner Cap', category: 'Caps', uom: 'NOS', unitPrice: 1.05 };
    setFormulaDraft((prev) => ({
      ...prev,
      packing_materials: [
        ...(prev.packing_materials || []),
        {
          material: defaultPk.name,
          name: defaultPk.name,
          category: defaultPk.category,
          qty: Number(prev.base_batch_qty || 500),
          uom: defaultPk.uom || 'NOS',
          unitCost: defaultPk.unitPrice,
          rate: defaultPk.unitPrice
        }
      ]
    }));
  };

  const updatePackingRow = (idx, field, val) => {
    setFormulaDraft((prev) => {
      const updated = [...(prev.packing_materials || [])];
      if (field === 'material') {
        const found = inventory.findPack(val);
        const price = found ? found.unitPrice : inferDefaultPackCost(val);
        updated[idx] = {
          ...updated[idx],
          material: val,
          name: val,
          category: found?.category || 'Packing Material',
          uom: found?.uom || 'NOS',
          unitCost: price,
          rate: price
        };
      } else if (field === 'unitCost') {
        updated[idx] = { ...updated[idx], unitCost: Number(val), rate: Number(val) };
      } else {
        updated[idx] = { ...updated[idx], [field]: val };
      }
      return { ...prev, packing_materials: updated };
    });
  };

  const removePackingRow = (idx) => {
    setFormulaDraft((prev) => ({
      ...prev,
      packing_materials: (prev.packing_materials || []).filter((_, i) => i !== idx)
    }));
  };

  const handleSaveFormula = async () => {
    if (!formulaDraft.product_name?.trim() || !formulaDraft.formula_name?.trim()) {
      showToast('Please provide both a Formula Title and Target Finished Product.', 'error');
      return;
    }
    const ruleError = formulaRules.validate(formulaDraft, formulaDraft.custom_fields || {});
    if (ruleError) {
      showToast(ruleError, 'error');
      return;
    }
    setBusyAction('save-formula');
    const payload = {
      ...formulaDraft,
      custom_fields: formulaRules.withCustomDefaults(formulaDraft.custom_fields || {}),
      creation_mode: builderMode,
      created_by: `${activeRole?.user || 'Production'} (${activeRole?.role || 'ERP'})`
    };
    try {
      if (editingFormulaId) {
        const res = await apiFetch(`/api/production-formulas/${editingFormulaId}`, {
          method: 'PUT',
          body: editingFormulaVersion ? { ...payload, expected_updated_at: editingFormulaVersion } : payload
        });
        setEditingFormulaVersion(res.updated_at || '');
        showToast(
          `Updated ${formulaDraft.bom_code} & auto-synced to Brand & Product Master (${res.synced_profile_id || 'linked'})!`
        );
      } else {
        const res = await apiFetch('/api/production-formulas', {
          method: 'POST',
          body: payload
        });
        setEditingFormulaId(res.id);
        setEditingFormulaVersion('');
        showToast(
          `Saved ${res.bom_code} & auto-synced to Brand & Product Master (${res.synced_profile_id || 'linked'}) + FG Catalog!`
        );
      }
      if (onRefresh) await onRefresh();
    } catch (err) {
      showToast(`Save failed: ${err.message}`, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleEditSavedFormula = (f) => {
    setEditingFormulaId(f.id);
    setEditingFormulaVersion(f.updated_at || '');
    setBuilderMode(f.creation_mode || 'Manual Entry');
    setSelectedProductName(f.product_name);
    setFormulaDraft({
      bom_code: f.bom_code,
      formula_name: f.formula_name,
      product_name: f.product_name,
      brand: f.brand,
      product_category: f.product_category,
      base_batch_qty: f.base_batch_qty,
      output_uom: f.output_uom,
      creation_mode: f.creation_mode,
      formulation_grade: f.formulation_grade || 'Standard Commercial',
      reactor_type: f.reactor_type || REACTOR_VESSELS[0],
      mixing_time_mins: f.mixing_time_mins || 45,
      target_ph: f.target_ph || '7.0 – 7.8',
      target_viscosity: f.target_viscosity || '2,000 cP',
      target_sp_gravity: f.target_sp_gravity || '1.045',
      chemical_ingredients: f.chemical_ingredients || [],
      packing_materials: f.packing_materials || [],
      notes: f.notes || '',
      custom_fields: f.custom_fields || {}
    });
    setActiveSubTab('builder');
    showToast(`Loaded ${f.bom_code} into Formula Editor.`);
  };

  const handleDeleteFormula = async (id, code) => {
    if (!window.confirm(`Delete formula ${code}? Linked Product Master profile will stay intact.`)) return;
    setBusyAction(`del-${id}`);
    try {
      await apiFetch(`/api/production-formulas/${id}`, { method: 'DELETE' });
      if (onRefresh) await onRefresh();
      showToast(`Deleted formula ${code}.`);
    } catch (err) {
      showToast(`Delete failed: ${err.message}`, 'error');
    } finally {
      setBusyAction('');
    }
  };

  // One-Click Cross-Module Smart Reconcile Sync
  const handleSmartReconcileAll = async () => {
    setBusyAction('reconcile');
    try {
      const res = await apiFetch('/api/erp/reconcile-sync', {
        method: 'POST',
        body: { actor_name: activeRole?.user || 'Production' }
      });
      if (onRefresh) await onRefresh();
      showToast(
        `Smart Sync Complete: normalized ${res.normalizedFormulas} formulas, linked ${res.syncedProfilesFromFormulas} master profiles & ${res.syncedFormulasFromProfiles} BOMs with live RM prices!`
      );
    } catch (err) {
      showToast(`Reconcile sync failed: ${err.message}`, 'error');
    } finally {
      setBusyAction('');
    }
  };

  // =========================================================================
  // 3. LIVE 5-STAGE BATCH LAUNCH & EXECUTION STATE
  // =========================================================================
  const [launchModal, setLaunchModal] = useState({
    open: false,
    formula: null,
    targetQty: 500,
    batchNo: '',
    reactorVessel: REACTOR_VESSELS[0],
    supervisor: activeRole?.user || 'Haridasan T.',
    qcChemist: 'Divya Mol',
    deductRmNow: true,
    notes: ''
  });

  const [batchEdits, setBatchEdits] = useState({});
  const [batchFilter, setBatchFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'COMPLETED'

  const openLaunchBatchModal = (formulaObj, customQty = null) => {
    const qty = Math.max(1, Number(customQty ?? formulaObj.base_batch_qty ?? 500));
    setLaunchModal({
      open: true,
      formula: formulaObj,
      targetQty: qty,
      batchNo: `BWO-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
      reactorVessel: formulaObj.reactor_type || REACTOR_VESSELS[0],
      supervisor: activeRole?.user || 'Haridasan T.',
      qcChemist: 'Divya Mol',
      deductRmNow: true,
      notes: `Scheduled from ${formulaObj.bom_code}`
    });
  };

  const launchModalEval = useMemo(() => {
    if (!launchModal.open || !launchModal.formula) return null;
    const lp =
      launchModal.formula.linkedProfile ||
      smartGraph.profileByProductNorm.get(normKey(launchModal.formula.product_name)) ||
      null;
    return evaluateFormulaBom(launchModal.formula, inventory, launchModal.targetQty, lp);
  }, [launchModal, inventory, smartGraph]);

  const launchModalHasShortfall = useMemo(() => {
    if (!launchModal.open || !launchModal.deductRmNow || !launchModalEval) return false;
    return (
      launchModalEval.chemLines.some((c) => Number(c.short || 0) > 1e-6 || (Number(c.reqQty || 0) > 0 && Number(c.avail || 0) <= 0)) ||
      launchModalEval.packLines.some((p) => Number(p.short || 0) > 1e-6 || (Number(p.reqQty || 0) > 0 && Number(p.avail || 0) <= 0))
    );
  }, [launchModal.open, launchModal.deductRmNow, launchModalEval]);

  const handleConfirmLaunchBatch = async () => {
    if (!launchModal.formula || !launchModalEval) return;
    if (launchModalHasShortfall) {
      showToast(NEGATIVE_STOCK_ERROR, 'error');
      return;
    }
    setBusyAction('launch-batch');
    try {
      const res = await apiFetch('/api/production-batches-v2', {
        method: 'POST',
        body: {
          batch_no: launchModal.batchNo,
          bom_code: launchModal.formula.bom_code,
          formula_name: launchModal.formula.formula_name,
          product_name: launchModal.formula.product_name,
          brand: launchModal.formula.brand,
          planned_qty: launchModal.targetQty,
          output_uom: launchModal.formula.output_uom || 'psc',
          reactor_vessel: launchModal.reactorVessel,
          supervisor_name: launchModal.supervisor,
          qc_chemist_name: launchModal.qcChemist,
          deduct_rm_now: launchModal.deductRmNow,
          chemical_used: launchModalEval.chemLines.map((c) => ({
            material: c.material,
            qty: c.reqQty,
            uom: c.uom,
            unitCost: c.rate,
            stage: c.stage
          })),
          packing_used: launchModalEval.packLines.map((p) => ({
            material: p.material,
            category: p.category,
            qty: p.reqQty,
            uom: p.uom,
            unitCost: p.rate
          })),
          total_batch_cost: launchModalEval.totalBatchCost,
          by_user: activeRole?.user || launchModal.supervisor,
          by_role: activeRole?.role || 'Head of Production / Plant',
          notes: launchModal.notes
        }
      });
      setLaunchModal((p) => ({ ...p, open: false }));
      setActiveSubTab('batches');
      if (onRefresh) await onRefresh();
      showToast(
        `Batch ${res.batch_no} launched! Deducted ${res.chem_lines_issued} chemical & ${res.pack_lines_issued} packing lines from Central Godowns.`
      );
    } catch (err) {
      showToast(`Batch launch failed: ${err.message}`, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleAdvanceBatchStage = async (batch) => {
    setBusyAction(`adv-${batch.id}`);
    const draft = batchEdits[batch.id] || {};
    try {
      const res = await apiFetch(`/api/production-batches-v2/${batch.id}/advance`, {
        method: 'POST',
        body: {
          actual_yield: draft.actual_yield !== undefined ? Number(draft.actual_yield) : undefined,
          measured_ph: draft.measured_ph ?? batch.measured_ph,
          measured_viscosity: draft.measured_viscosity ?? batch.measured_viscosity,
          by_user: activeRole?.user || batch.supervisor_name,
          by_role: activeRole?.role || 'Head of Production / Plant'
        }
      });
      if (onRefresh) await onRefresh();
      showToast(
        res.fg_stocked
          ? `Batch ${batch.batch_no} COMPLETED! Auto-credited +${res.final_yield} ${batch.output_uom} to Main Godown FG!`
          : `Batch ${batch.batch_no} advanced to ${res.nextStage}.`
      );
    } catch (err) {
      showToast(`Advance stage failed: ${err.message}`, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleDeleteBatch = async (batch) => {
    if (!window.confirm(`Delete batch ${batch.batch_no} (${batch.product_name})?`)) return;
    setBusyAction(`delb-${batch.id}`);
    try {
      await apiFetch(`/api/production-batches-v2/${batch.id}`, { method: 'DELETE' });
      if (onRefresh) await onRefresh();
      showToast(`Deleted batch ${batch.batch_no}.`);
    } catch (err) {
      showToast(`Delete batch failed: ${err.message}`, 'error');
    } finally {
      setBusyAction('');
    }
  };

  // =========================================================================
  // 4. SAVED FORMULAS FILTERING & BATCH LIST
  // =========================================================================
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryBrand, setLibraryBrand] = useState('ALL');
  const [libraryReadiness, setLibraryReadiness] = useState('ALL');
  const [scalerQtys, setScalerQtys] = useState({});

  const filteredFormulas = useMemo(() => {
    return savedFormulas.filter((f) => {
      const matchBrand = libraryBrand === 'ALL' || String(f.brand || '').toUpperCase() === libraryBrand;
      if (!matchBrand) return false;
      if (libraryReadiness === 'READY' && !f.liveEval.isReady) return false;
      if (libraryReadiness === 'SHORT' && f.liveEval.shortages.length === 0) return false;
      const q = librarySearch.trim().toLowerCase();
      if (!q) return true;
      return (
        String(f.formula_name || '').toLowerCase().includes(q) ||
        String(f.product_name || '').toLowerCase().includes(q) ||
        String(f.bom_code || '').toLowerCase().includes(q) ||
        String(f.product_category || '').toLowerCase().includes(q) ||
        (f.chemical_ingredients || []).some((c) => c.material.toLowerCase().includes(q)) ||
        (f.packing_materials || []).some((p) => p.material.toLowerCase().includes(q))
      );
    });
  }, [savedFormulas, libraryBrand, libraryReadiness, librarySearch]);

  const parsedBatches = useMemo(() => {
    return (data?.productionBatchesV2 || [])
      .map((b) => ({
        ...b,
        chemUsed: parseJsonArraySafe(b.chemical_used_json).map((c) => normalizeChemBomLine(c, inventory)).filter(Boolean),
        packUsed: parseJsonArraySafe(b.packing_used_json).map((p) => normalizePackBomLine(p, inventory, b.planned_qty || 500, 12)).filter(Boolean),
        isCompleted: Number(b.stage_index || 1) >= 5
      }))
      .filter((b) => {
        if (batchFilter === 'ACTIVE') return !b.isCompleted;
        if (batchFilter === 'COMPLETED') return b.isCompleted;
        return true;
      });
  }, [data?.productionBatchesV2, inventory, batchFilter]);

  const exportFormulasCsv = () => {
    if (!canExportBomCsv) return;
    const headers = [
      'BOM Code', 'Formula Name', 'Finished Product', 'Brand', 'Category', 'Mode',
      'Base Batch Qty', 'UOM', 'Live Chem Cost (INR)', 'Live Pack Cost (INR)',
      'Live Unit Mfg Cost (INR)', 'Unit MRP', 'Gross Margin %', 'Production Ready',
      'Chemical Ingredients', 'Packing Materials'
    ];
    const rows = savedFormulas.map((f) => [
      f.bom_code || '',
      f.formula_name || '',
      f.product_name || '',
      f.brand || '',
      f.product_category || '',
      f.creation_mode || '',
      f.base_batch_qty,
      f.output_uom || '',
      f.liveEval.totalChemCost,
      f.liveEval.totalPackCost,
      f.liveEval.unitCost,
      f.liveEval.unitMrp || '',
      f.liveEval.marginPct !== null ? `${f.liveEval.marginPct}%` : '',
      f.liveEval.isReady ? 'READY' : `SHORT (${f.liveEval.shortages.length})`,
      (f.chemical_ingredients || []).map((c) => `${c.material}: ${c.qty}${c.uom}`).join('; '),
      (f.packing_materials || []).map((p) => `${p.material}: ${p.qty}${p.uom}`).join('; ')
    ]);
    downloadCsvChunked(`NYGRA_Smart_Production_BOM_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  // Cross-Module Navigation Helpers
  const jumpToChemical = (materialName) => {
    if (onNavigateNav) onNavigateNav('chem-register', { focusContext: { search: materialName, domain: 'ch' } });
  };
  const jumpToPacking = (materialName) => {
    if (onNavigateNav) onNavigateNav('pack-register', { focusContext: { search: materialName, domain: 'pk' } });
  };
  const canOpenBrandMaster = Boolean(
    currentUser &&
      (currentUser.id === 'USR-01' ||
        String(currentUser.role_title || '').toLowerCase().includes('super admin') ||
        String(currentUser.role_title || '').toLowerCase().includes('ceo'))
  );
  const jumpToBrandMaster = (productName) => {
    if (!canOpenBrandMaster) {
      showToast('Brand & Product Master is restricted to Super Admin / Admin roles.', 'error');
      return;
    }
    if (onNavigateNav) onNavigateNav('Brand & Product Master', { focusContext: { productName } });
  };

  return (
    <div className="w-full space-y-6 pb-10">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl border text-xs sm:text-sm font-bold max-w-lg ${toast.type === 'error'
            ? 'bg-rose-950 text-rose-100 border-rose-700'
            : 'bg-slate-900 text-emerald-300 border-emerald-700/70'
            }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Top Executive Smart Command Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
              <FlaskConical className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-black uppercase tracking-wider">
                  SMART MANUFACTURING &amp; RELATIONAL BOM HUB
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  4-Module Live Sync: Brand Master ↔ Formulas ↔ Chemicals ↔ Packing
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
                Production, Formulas &amp; Live Factory Floor
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busyAction === 'reconcile'}
              onClick={handleSmartReconcileAll}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'reconcile' ? 'animate-spin' : ''}`} />
              <span>{busyAction === 'reconcile' ? 'Syncing...' : 'Smart Sync All 4 Modules'}</span>
            </button>
            {canExportBomCsv && (
              <button
                type="button"
                onClick={exportFormulasCsv}
                className="px-3.5 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Master BOM CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* Live 5-Metric Cross-Module KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 pt-4 border-t border-slate-100">
          <div className="bg-slate-50/90 rounded-xl p-3.5 border border-slate-200/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Master BOM Formulas</div>
            <div className="text-xl font-black text-slate-900 mt-1">{savedFormulas.length}</div>
            <div className="text-[11px] text-indigo-700 font-semibold mt-0.5">
              {smartGraph.summary.linkedPairs} synced with Brand Master
            </div>
          </div>
          <div className="bg-emerald-50/70 rounded-xl p-3.5 border border-emerald-200/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Ready To Produce</div>
            <div className="text-xl font-black text-emerald-900 mt-1">
              {savedFormulas.filter((f) => f.liveEval.isReady).length} / {savedFormulas.length}
            </div>
            <div className="text-[11px] text-emerald-700 mt-0.5">100% Chem + Pack in stock</div>
          </div>
          <div className="bg-blue-50/70 rounded-xl p-3.5 border border-blue-200/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">Active Factory Batches</div>
            <div className="text-xl font-black text-blue-900 mt-1">{smartGraph.summary.activeBatchesCount}</div>
            <div className="text-[11px] text-blue-700 mt-0.5">
              {(data?.productionBatchesV2 || []).length} total 5-stage runs
            </div>
          </div>
          <div className="bg-amber-50/70 rounded-xl p-3.5 border border-amber-200/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Live RM Linked</div>
            <div className="text-xl font-black text-amber-950 mt-1">
              {inventory.chemList.length} Ch · {inventory.packList.length} Pk
            </div>
            <div className="text-[11px] text-amber-800 mt-0.5">Canonical stock &amp; live rates</div>
          </div>
          <div
            onClick={() => setActiveSubTab('mrp')}
            className={`rounded-xl p-3.5 border cursor-pointer transition ${smartGraph.smartMrpBottlenecks.length > 0
              ? 'bg-rose-50/80 border-rose-200 hover:bg-rose-100/70'
              : 'bg-slate-50 border-slate-200'
              }`}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700">MRP Bottlenecks</div>
            <div className="text-xl font-black text-rose-900 mt-1">{smartGraph.smartMrpBottlenecks.length}</div>
            <div className="text-[11px] text-rose-700 font-semibold mt-0.5">
              {smartGraph.smartMrpBottlenecks.length > 0 ? 'Click to inspect shortages →' : 'Zero material blocks'}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-sm">
        {[
          { id: 'builder', label: '1. Formula Builder & Master Sync', icon: Sparkles },
          { id: 'library', label: `2. Saved Formulas & Batch Scaler (${savedFormulas.length})`, icon: FlaskConical },
          {
            id: 'batches',
            label: `3. Live 5-Stage Batch Floor (${smartGraph.summary.activeBatchesCount} Active)`,
            icon: Factory
          },
          {
            id: 'mrp',
            label: `4. Smart MRP Bottlenecks (${smartGraph.smartMrpBottlenecks.length})`,
            icon: ShieldAlert
          }
        ].map((t) => {
          const Icon = t.icon;
          const active = activeSubTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveSubTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${active ? 'bg-[#0F3460] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: FORMULA BUILDER & MASTER SYNC ==================== */}
      {activeSubTab === 'builder' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-black text-slate-900">
                  Production Formula &amp; Bidirectional BOM Builder
                </h2>
                <p className="text-xs text-slate-500">
                  Saving any formula automatically syncs to Brand &amp; Product Master, FG Catalog, Chemicals, and Packing Materials.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedProductObj?.profile && (
                  <button
                    type="button"
                    onClick={() => handleLoadFromMasterProfile(selectedProductObj.profile)}
                    className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Pull from Brand Master</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAutoGenerateFormula}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${builderMode === 'Auto-Generated'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                >
                  <Sparkles className="w-3.5 h-3.5" /> Auto-Generator
                </button>
                <button
                  type="button"
                  onClick={handleStartManualFormula}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${builderMode === 'Manual Entry'
                    ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                >
                  <Edit3 className="w-3.5 h-3.5" /> Manual Entry
                </button>
              </div>
            </div>

            {/* Unified Product Selector & Auto-Generator Bar */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mt-4 items-end bg-indigo-50/60 p-4 rounded-xl border border-indigo-100">
              <div className="md:col-span-5">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  1. Select Product (All {unifiedProducts.length} Live Brand Master &amp; FG SKUs)
                </label>
                <select
                  value={selectedProductName}
                  onChange={(e) => setSelectedProductName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white text-slate-800"
                >
                  {unifiedProducts.map((item) => (
                    <option key={item.name} value={item.name}>
                      [{item.brand}] {item.name} {item.profile ? '★ Master' : ''} ({item.uom})
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1">2. Formulation Quality Grade</label>
                <select
                  value={autoGrade}
                  onChange={(e) => setAutoGrade(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white text-slate-800"
                >
                  <option value="Standard Commercial">Standard Commercial (100% Active)</option>
                  <option value="High-Active Premium">High-Active Premium (+18% Surfactant)</option>
                  <option value="Economy Bulk">Economy Bulk (Cost-Optimized)</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">3. Target Batch Qty</label>
                <input
                  type="number"
                  min="1"
                  value={autoTargetQty}
                  onChange={(e) => setAutoTargetQty(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white text-slate-900"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="button"
                  onClick={handleAutoGenerateFormula}
                  className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" /> Auto-Generate
                </button>
              </div>
            </div>

            {/* Live Brand Master & Margin Link Strip */}
            <div className="mt-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                {draftLinkedProfile ? (
                  <button
                    type="button"
                    onClick={() => jumpToBrandMaster(draftLinkedProfile.product_name)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Linked Master SKU: {draftLinkedProfile.sku_code}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-bold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Will Auto-Create Brand &amp; Product Master Profile on Save</span>
                  </span>
                )}
                <span className="font-semibold text-slate-600">
                  Max Buildable Now:{' '}
                  <strong className="text-indigo-700 font-mono">
                    {draftLiveEval.maxBuildableQty.toLocaleString('en-IN')} {formulaDraft.output_uom}
                  </strong>
                </span>
                {draftLiveEval.bottleneck && (
                  <span className="text-[11px] font-semibold text-slate-600">
                    Bottleneck:{' '}
                    <button
                      type="button"
                      onClick={() =>
                        draftLiveEval.bottleneck.type === 'chemical'
                          ? jumpToChemical(draftLiveEval.bottleneck.material)
                          : jumpToPacking(draftLiveEval.bottleneck.material)
                      }
                      className="underline font-bold text-rose-700 hover:text-rose-900 cursor-pointer"
                    >
                      {draftLiveEval.bottleneck.material}
                    </button>
                  </span>
                )}
              </div>
              {draftLiveEval.marginPct !== null && (
                <div className="flex items-center gap-3 font-mono font-bold">
                  <span className="text-slate-600">MRP: ₹{draftLiveEval.unitMrp}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] ${draftLiveEval.marginPct >= 30
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                      }`}
                  >
                    Live Margin: {draftLiveEval.marginPct}%
                  </span>
                </div>
              )}
            </div>

            {/* Formula Header Metadata Editor */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
              {!formulaRules.isHidden('bom_code') && (
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase">
                  {formulaRules.label('bom_code', 'BOM Formula Code')}{formulaRules.isRequired('bom_code') ? ' *' : ''}
                </label>
                <input
                  type="text"
                  readOnly={formulaRules.isReadOnly('bom_code')}
                  value={formulaDraft.bom_code}
                  onChange={(e) => setFormulaDraft({ ...formulaDraft, bom_code: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 read-only:bg-slate-100"
                />
              </div>
              )}
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-500 uppercase">{formulaRules.label('formula_name', 'Formula Title')} *</label>
                <input
                  type="text"
                  value={formulaDraft.formula_name}
                  onChange={(e) => setFormulaDraft({ ...formulaDraft, formula_name: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase">{formulaRules.label('product_name', 'Target Finished Product')} *</label>
                <input
                  type="text"
                  value={formulaDraft.product_name}
                  onChange={(e) => setFormulaDraft({ ...formulaDraft, product_name: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase">Brand &amp; Category</label>
                <div className="flex gap-2 mt-1">
                  <input
                    type="text"
                    value={formulaDraft.brand}
                    onChange={(e) => setFormulaDraft({ ...formulaDraft, brand: e.target.value.toUpperCase() })}
                    className="w-1/3 px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800"
                    placeholder="Brand"
                  />
                  <input
                    type="text"
                    value={formulaDraft.product_category}
                    onChange={(e) => setFormulaDraft({ ...formulaDraft, product_category: e.target.value })}
                    className="w-2/3 px-2.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-800"
                    placeholder="Category"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase">Base Batch Output &amp; UOM</label>
                <div className="flex gap-2 mt-1">
                  <input
                    type="number"
                    min="1"
                    value={formulaDraft.base_batch_qty}
                    onChange={(e) => setFormulaDraft({ ...formulaDraft, base_batch_qty: Number(e.target.value) })}
                    className="w-1/2 px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900"
                  />
                  <input
                    type="text"
                    value={formulaDraft.output_uom}
                    onChange={(e) => setFormulaDraft({ ...formulaDraft, output_uom: e.target.value })}
                    className="w-1/2 px-2.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-700"
                  />
                </div>
              </div>
              {!formulaRules.isHidden('reactor_type') && (
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase">
                  {formulaRules.label('reactor_type', 'Designated Reactor / Mixer')}{formulaRules.isRequired('reactor_type') ? ' *' : ''}
                </label>
                <select
                  disabled={formulaRules.isReadOnly('reactor_type')}
                  value={formulaDraft.reactor_type}
                  onChange={(e) => setFormulaDraft({ ...formulaDraft, reactor_type: e.target.value })}
                  className="mt-1 w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white"
                >
                  {REACTOR_VESSELS.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              )}
              {!(formulaRules.isHidden('target_ph') && formulaRules.isHidden('target_viscosity')) && (
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase">Lab QC Spec (pH &amp; Visc)</label>
                <div className="flex gap-2 mt-1">
                  {!formulaRules.isHidden('target_ph') && (
                  <input
                    type="text"
                    readOnly={formulaRules.isReadOnly('target_ph')}
                    value={formulaDraft.target_ph}
                    onChange={(e) => setFormulaDraft({ ...formulaDraft, target_ph: e.target.value })}
                    className="flex-1 min-w-0 px-2.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 read-only:bg-slate-100"
                    placeholder={`${formulaRules.label('target_ph', 'pH Range')}${formulaRules.isRequired('target_ph') ? ' *' : ''}`}
                    title={formulaRules.label('target_ph', 'pH Range')}
                  />
                  )}
                  {!formulaRules.isHidden('target_viscosity') && (
                  <input
                    type="text"
                    readOnly={formulaRules.isReadOnly('target_viscosity')}
                    value={formulaDraft.target_viscosity}
                    onChange={(e) => setFormulaDraft({ ...formulaDraft, target_viscosity: e.target.value })}
                    className="flex-1 min-w-0 px-2.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 read-only:bg-slate-100"
                    placeholder={`${formulaRules.label('target_viscosity', 'Viscosity')}${formulaRules.isRequired('target_viscosity') ? ' *' : ''}`}
                    title={formulaRules.label('target_viscosity', 'Viscosity')}
                  />
                  )}
                </div>
              </div>
              )}
            </div>

            <div className="mt-4">
              <DynamicCustomFields
                formKey="productionFormula"
                values={formulaDraft.custom_fields || {}}
                onChange={(cf) => setFormulaDraft((prev) => ({ ...prev, custom_fields: cf }))}
              />
            </div>
          </div>

          {/* 2-Column Live Ingredient Editor: Chemical RM + Packing RM */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Column 1: Chemicals */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                      <Beaker className="w-4 h-4 text-amber-600" />
                      Part A: Chemical Raw Materials ({inventory.chemList.length} Live DB SKUs)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Total Charge: <strong>{draftTotalKg.toFixed(2)} KG</strong> • Live Cost:{' '}
                      <strong>₹{draftLiveEval.totalChemCost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addChemicalRow}
                    className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Chemical
                  </button>
                </div>

                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                        <th className="py-2 pr-2">Chemical Material</th>
                        <th className="py-2 px-2">Stage</th>
                        <th className="py-2 px-2 w-20">Qty</th>
                        <th className="py-2 px-2 w-20">Rate</th>
                        <th className="py-2 px-2">Live Stock (Click)</th>
                        <th className="py-2 pl-2 text-right">Del</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {(formulaDraft.chemical_ingredients || []).map((row, idx) => {
                        const matName = row.material || row.name || '';
                        const avail = inventory.getChemStock(matName);
                        const reqQty = Number(row.qty || 0);
                        const enough = avail >= reqQty;
                        const liveRate = Number(row.unitCost ?? row.rate ?? inventory.getChemPrice(matName));
                        return (
                          <tr key={idx} className="hover:bg-slate-50/80">
                            <td className="py-2 pr-2">
                              <select
                                value={matName}
                                onChange={(e) => updateChemicalRow(idx, 'material', e.target.value)}
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 bg-white"
                              >
                                {!inventory.findChem(matName) && matName && (
                                  <option value={matName}>{matName}</option>
                                )}
                                {inventory.chemList.map((ch) => (
                                  <option key={ch.name} value={ch.name}>
                                    {ch.name} ({ch.category} · ₹{ch.unitPrice})
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                value={row.stage || row.role || ''}
                                onChange={(e) => updateChemicalRow(idx, 'stage', e.target.value)}
                                placeholder="Stage"
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                step="any"
                                value={row.qty}
                                onChange={(e) => updateChemicalRow(idx, 'qty', e.target.value)}
                                className="w-20 px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                step="0.5"
                                value={liveRate}
                                onChange={(e) => updateChemicalRow(idx, 'unitCost', Number(e.target.value))}
                                className="w-16 px-2 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <button
                                type="button"
                                onClick={() => jumpToChemical(matName)}
                                title="Click to open in Chemicals Inventory"
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold cursor-pointer transition ${enough
                                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                                  : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                                  }`}
                              >
                                {enough ? '✓' : '⚠'} {avail.toFixed(1)} {row.uom || 'KG'}
                                <ExternalLink className="w-2.5 h-2.5" />
                              </button>
                            </td>
                            <td className="py-2 pl-2 text-right">
                              <button
                                type="button"
                                onClick={() => removeChemicalRow(idx)}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Column 2: Packing Materials */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                      <Box className="w-4 h-4 text-cyan-600" />
                      Part B: Packing Raw Materials ({inventory.packList.length} Live DB SKUs)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Live Packing Cost:{' '}
                      <strong>₹{draftLiveEval.totalPackCost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong> •
                      Unit Mfg Cost: <strong>₹{draftLiveEval.unitCost.toFixed(2)} / {formulaDraft.output_uom}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addPackingRow}
                    className="px-3 py-1.5 rounded-xl bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Packing SKU
                  </button>
                </div>

                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                        <th className="py-2 pr-2">Packing Material</th>
                        <th className="py-2 px-2">Category</th>
                        <th className="py-2 px-2 w-24">Req Qty</th>
                        <th className="py-2 px-2 w-16">Rate</th>
                        <th className="py-2 px-2">Live Stock (Click)</th>
                        <th className="py-2 pl-2 text-right">Del</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {(formulaDraft.packing_materials || []).map((row, idx) => {
                        const matName = row.material || row.name || '';
                        const avail = inventory.getPackStock(matName);
                        const reqQty = Number(row.qty || 0);
                        const enough = avail >= reqQty;
                        const liveRate = Number(row.unitCost ?? row.rate ?? inventory.getPackPrice(matName));
                        return (
                          <tr key={idx} className="hover:bg-slate-50/80">
                            <td className="py-2 pr-2">
                              <select
                                value={matName}
                                onChange={(e) => updatePackingRow(idx, 'material', e.target.value)}
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 bg-white"
                              >
                                {!inventory.findPack(matName) && matName && (
                                  <option value={matName}>{matName}</option>
                                )}
                                {inventory.packList.map((pk) => (
                                  <option key={pk.name} value={pk.name}>
                                    [{pk.category}] {pk.name} ({pk.uom} · ₹{pk.unitPrice})
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-2 text-[11px] font-semibold text-slate-500">
                              {row.category || 'Packaging'}
                            </td>
                            <td className="py-2 px-2">
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  step="any"
                                  value={row.qty}
                                  onChange={(e) => updatePackingRow(idx, 'qty', e.target.value)}
                                  className="w-20 px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900"
                                />
                                <span className="text-[10px] text-slate-400 font-bold">{row.uom}</span>
                              </div>
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                step="0.1"
                                value={liveRate}
                                onChange={(e) => updatePackingRow(idx, 'unitCost', Number(e.target.value))}
                                className="w-16 px-2 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <button
                                type="button"
                                onClick={() => jumpToPacking(matName)}
                                title="Click to open in Packing Materials Inventory"
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold cursor-pointer transition ${enough
                                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                                  : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                                  }`}
                              >
                                {enough ? '✓' : '⚠'} {avail.toLocaleString('en-IN')} {row.uom}
                                <ExternalLink className="w-2.5 h-2.5" />
                              </button>
                            </td>
                            <td className="py-2 pl-2 text-right">
                              <button
                                type="button"
                                onClick={() => removePackingRow(idx)}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Formula Cost Summary & Save / Launch Action Bar */}
          <div className="bg-slate-900 text-white rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-md">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <div className="text-[10px] text-slate-400 uppercase font-bold">Live Chemical Cost</div>
                <div className="text-base font-bold text-amber-300">
                  ₹{draftLiveEval.totalChemCost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 uppercase font-bold">Live Packing Cost</div>
                <div className="text-base font-bold text-cyan-300">
                  ₹{draftLiveEval.totalPackCost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 uppercase font-bold">Total Batch BOM Cost</div>
                <div className="text-lg font-black text-white">
                  ₹{draftLiveEval.totalBatchCost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 uppercase font-bold">Unit Mfg Cost</div>
                <div className="text-base font-bold text-emerald-400">
                  ₹{draftLiveEval.unitCost.toFixed(2)} / {formulaDraft.output_uom}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => openLaunchBatchModal(formulaDraft, formulaDraft.base_batch_qty)}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow transition cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>Launch Live Batch</span>
              </button>
              <button
                type="button"
                disabled={busyAction === 'save-formula'}
                onClick={handleSaveFormula}
                className="px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 shadow transition cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {busyAction === 'save-formula'
                    ? 'Saving & Syncing...'
                    : editingFormulaId
                      ? 'Update & Sync to Brand Master'
                      : 'Save & Sync to Brand Master'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: SAVED PRODUCTION FORMULAS LIBRARY & SCALER ==================== */}
      {activeSubTab === 'library' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {brandFilterList.map((br) => (
                <button
                  key={br}
                  type="button"
                  onClick={() => setLibraryBrand(br)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${libraryBrand === br ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                >
                  {br === 'ALL' ? 'All Brands' : br}
                </button>
              ))}
              <div className="h-5 w-px bg-slate-200 mx-1" />
              {[
                { id: 'ALL', label: 'All Status' },
                { id: 'READY', label: 'Ready' },
                { id: 'SHORT', label: 'Shortage' }
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setLibraryReadiness(st.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${libraryReadiness === st.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
            <div className="relative w-full lg:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                placeholder="Search BOM, product, chemical, or packing..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredFormulas.map((f) => {
              const scaleQty = scalerQtys[f.id] !== undefined ? scalerQtys[f.id] : f.base_batch_qty;
              const scaledEval = evaluateFormulaBom(f, inventory, scaleQty, f.linkedProfile);

              return (
                <div
                  key={f.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between hover:border-indigo-300 transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {f.bom_code}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-900 text-white">
                            {f.brand}
                          </span>
                          {f.linkedProfile ? (
                            <button
                              type="button"
                              onClick={() => jumpToBrandMaster(f.linkedProfile.product_name)}
                              className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 inline-flex items-center gap-1 cursor-pointer"
                              title="Open linked profile in Brand & Product Master"
                            >
                              <Layers className="w-3 h-3" />
                              <span>{f.linkedProfile.sku_code}</span>
                            </button>
                          ) : null}
                          {scaledEval.isReady ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                              ✓ Ready
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-50 text-rose-700 border border-rose-200">
                              ⚠ {scaledEval.shortages.length} Short
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-black text-slate-900 mt-1.5">{f.formula_name}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Product: <strong className="text-slate-800">{f.product_name}</strong> • Max Buildable:{' '}
                          <strong className="text-indigo-700">
                            {scaledEval.maxBuildableQty.toLocaleString('en-IN')} {f.output_uom}
                          </strong>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[10px] text-slate-400 font-bold uppercase">Live Unit Cost</div>
                        <div className="text-base font-black text-emerald-600">₹{scaledEval.unitCost.toFixed(2)}</div>
                        {scaledEval.marginPct !== null && (
                          <div className="text-[10px] font-bold text-blue-700">
                            MRP ₹{scaledEval.unitMrp} ({scaledEval.marginPct}%)
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Dynamic Batch Scaler */}
                    <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Sliders className="w-4 h-4 text-indigo-600" />
                        <span className="text-xs font-bold text-slate-700">Scale Qty:</span>
                        <input
                          type="number"
                          min="1"
                          value={scaleQty}
                          onChange={(e) => setScalerQtys({ ...scalerQtys, [f.id]: Number(e.target.value) })}
                          className="w-24 px-2.5 py-1 rounded-lg border border-indigo-300 text-xs font-bold text-indigo-950 bg-white"
                        />
                        <span className="text-xs font-semibold text-slate-600">{f.output_uom}</span>
                        {scaledEval.ratio !== 1 && (
                          <span className="text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">
                            ({scaledEval.ratio.toFixed(2)}x)
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-black text-slate-800">
                        Batch Cost: ₹{Math.round(scaledEval.totalBatchCost).toLocaleString('en-IN')}
                      </div>
                    </div>

                    {/* Ingredients Preview with Clickable Deep-Links */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                      <div className="border border-amber-200/70 bg-amber-50/30 rounded-xl p-3">
                        <div className="text-[11px] font-bold uppercase text-amber-800 mb-2">
                          Chemicals ({scaledEval.chemLines.length})
                        </div>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                          {scaledEval.chemLines.map((c, i) => (
                            <div key={i} className="flex items-center justify-between text-xs gap-2">
                              <button
                                type="button"
                                onClick={() => jumpToChemical(c.material)}
                                className="text-slate-700 hover:text-blue-700 hover:underline truncate text-left cursor-pointer"
                                title={`Open ${c.material} in Chemicals Inventory (Stock: ${c.avail} ${c.uom})`}
                              >
                                {c.material}
                              </button>
                              <span className={`font-bold shrink-0 ${c.short === 0 ? 'text-slate-900' : 'text-rose-600'}`}>
                                {c.reqQty} {c.uom} {c.short > 0 && `(-${c.short})`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="border border-cyan-200/70 bg-cyan-50/30 rounded-xl p-3">
                        <div className="text-[11px] font-bold uppercase text-cyan-800 mb-2">
                          Packing RM ({scaledEval.packLines.length})
                        </div>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                          {scaledEval.packLines.map((p, i) => (
                            <div key={i} className="flex items-center justify-between text-xs gap-2">
                              <button
                                type="button"
                                onClick={() => jumpToPacking(p.material)}
                                className="text-slate-700 hover:text-blue-700 hover:underline truncate text-left cursor-pointer"
                                title={`Open ${p.material} in Packing Materials (Stock: ${p.avail} ${p.uom})`}
                              >
                                {p.material}
                              </button>
                              <span className={`font-bold shrink-0 ${p.short === 0 ? 'text-slate-900' : 'text-rose-600'}`}>
                                {p.reqQty} {p.uom} {p.short > 0 && `(-${p.short})`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openLaunchBatchModal(f, scaleQty)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Launch Batch ({scaleQty} {f.output_uom})</span>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditSavedFormula(f)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit BOM
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => handleDeleteFormula(f.id, f.bom_code)}
                        className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                        title="Delete Formula"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: LIVE 5-STAGE FACTORY BATCH EXECUTION FLOOR ==================== */}
      {activeSubTab === 'batches' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Live 5-Stage Factory Floor &amp; Automated Godown Sync
              </h3>
              <p className="text-xs text-slate-500">
                Batches launched from Production &amp; Formulas OR Brand &amp; Product Master appear here. Completing Stage 5 auto-credits Main FG Godown!
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {[
                { id: 'ALL', label: `All (${(data?.productionBatchesV2 || []).length})` },
                { id: 'ACTIVE', label: `In Progress (${smartGraph.summary.activeBatchesCount})` },
                {
                  id: 'COMPLETED',
                  label: `Completed (${(data?.productionBatchesV2 || []).length - smartGraph.summary.activeBatchesCount})`
                }
              ].map((bf) => (
                <button
                  key={bf.id}
                  type="button"
                  onClick={() => setBatchFilter(bf.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${batchFilter === bf.id ? 'bg-[#0F3460] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                >
                  {bf.label}
                </button>
              ))}
            </div>
          </div>

          {parsedBatches.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-3">
              <Factory className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="text-sm font-black text-slate-800">No Production Batches in This View</div>
              <p className="text-xs text-slate-500">
                Launch a live batch from Saved Formulas Library or Brand &amp; Product Master to start 5-stage tracking.
              </p>
              <button
                type="button"
                onClick={() => setActiveSubTab('library')}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
              >
                Browse Saved Formulas →
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {parsedBatches.map((b) => {
                const stageIdx = Math.max(1, Math.min(5, Number(b.stage_index || 1)));
                const draft = batchEdits[b.id] || {};
                return (
                  <div key={b.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-white font-mono text-xs font-black">
                            {b.batch_no}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                            {b.brand}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-mono font-bold">
                            {b.bom_code}
                          </span>
                          {b.rm_deducted ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                              ✓ RM Deducted
                            </span>
                          ) : null}
                          {b.fg_stocked ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-black">
                              ✓ Stocked in Main FG Godown (+{b.actual_yield} {b.output_uom})
                            </span>
                          ) : null}
                        </div>
                        <h3 className="text-base font-black text-slate-900">{b.product_name}</h3>
                        <div className="text-xs text-slate-500">
                          Planned: <strong className="text-slate-800">{b.planned_qty} {b.output_uom}</strong> •
                          Reactor: <strong>{b.reactor_vessel}</strong> • Supervisor: <strong>{b.supervisor_name}</strong> •
                          Started: <strong>{b.started_date}</strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {canOpenBrandMaster && (
                          <button
                            type="button"
                            onClick={() => jumpToBrandMaster(b.product_name)}
                            className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold cursor-pointer"
                          >
                            Brand Master
                          </button>
                        )}
                        {!b.isCompleted && (
                          <button
                            type="button"
                            disabled={busyAction === `adv-${b.id}`}
                            onClick={() => handleAdvanceBatchStage(b)}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                            <span>
                              {stageIdx === 4
                                ? 'Complete & Credit Main FG Godown'
                                : `Advance to Stage ${stageIdx + 1}`}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => handleDeleteBatch(b)}
                          className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                          title="Delete Batch"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* 5-Stage Visual Stepper */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {BATCH_STAGES.map((st, idx) => {
                        const stepNum = idx + 1;
                        const done = stepNum < stageIdx || (stepNum === 5 && b.isCompleted);
                        const current = stepNum === stageIdx && !b.isCompleted;
                        return (
                          <div
                            key={st}
                            className={`p-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-2 ${done
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : current
                                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                                : 'bg-slate-50 border-slate-200 text-slate-400'
                              }`}
                          >
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${done
                                ? 'bg-emerald-600 text-white'
                                : current
                                  ? 'bg-white text-indigo-700'
                                  : 'bg-slate-200 text-slate-500'
                                }`}
                            >
                              {done ? '✓' : stepNum}
                            </span>
                            <span className="truncate">{st.replace(/^\d+\.\s*/, '')}</span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Inline QC & Yield Inputs (for active batches) + Material Consumption Strip */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-slate-100">
                      {!b.isCompleted && (
                        <div className="lg:col-span-5 grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500">Measured pH</label>
                            <input
                              type="text"
                              value={draft.measured_ph ?? b.measured_ph ?? ''}
                              onChange={(e) =>
                                setBatchEdits((prev) => ({
                                  ...prev,
                                  [b.id]: { ...(prev[b.id] || {}), measured_ph: e.target.value }
                                }))
                              }
                              className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500">Viscosity</label>
                            <input
                              type="text"
                              value={draft.measured_viscosity ?? b.measured_viscosity ?? ''}
                              onChange={(e) =>
                                setBatchEdits((prev) => ({
                                  ...prev,
                                  [b.id]: { ...(prev[b.id] || {}), measured_viscosity: e.target.value }
                                }))
                              }
                              className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500">Actual Yield</label>
                            <input
                              type="number"
                              min="0"
                              placeholder={String(b.planned_qty)}
                              value={draft.actual_yield ?? (b.actual_yield || '')}
                              onChange={(e) =>
                                setBatchEdits((prev) => ({
                                  ...prev,
                                  [b.id]: { ...(prev[b.id] || {}), actual_yield: e.target.value }
                                }))
                              }
                              className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 text-xs font-black text-emerald-900"
                            />
                          </div>
                        </div>
                      )}

                      <div className={`${!b.isCompleted ? 'lg:col-span-7' : 'lg:col-span-12'} flex flex-wrap items-center gap-1.5 text-[11px]`}>
                        <span className="font-bold text-slate-500 uppercase text-[10px] mr-1">Materials Linked:</span>
                        {b.chemUsed.map((c, idx) => (
                          <button
                            key={`bc-${idx}`}
                            type="button"
                            onClick={() => jumpToChemical(c.material)}
                            className="px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-semibold cursor-pointer"
                          >
                            🧪 {c.material}: {c.qty} {c.uom}
                          </button>
                        ))}
                        {b.packUsed.map((p, idx) => (
                          <button
                            key={`bp-${idx}`}
                            type="button"
                            onClick={() => jumpToPacking(p.material)}
                            className="px-2 py-0.5 rounded-md bg-cyan-50 hover:bg-cyan-100 text-cyan-900 border border-cyan-200 font-semibold cursor-pointer"
                          >
                            📦 {p.material}: {p.qty} {p.uom}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: SMART CROSS-MODULE MRP BOTTLENECKS ==================== */}
      {activeSubTab === 'mrp' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Smart Unified MRP Replenishment &amp; Production Bottleneck Matrix
              </h3>
              <p className="text-xs text-slate-500">
                Every Chemical &amp; Packing Material currently blocking standard production batches across Brand &amp; Product Master.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-black">
              {smartGraph.smartMrpBottlenecks.length} Bottleneck SKU(s)
            </span>
          </div>

          {smartGraph.smartMrpBottlenecks.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <div className="text-sm font-black text-slate-900">All Master Products Are 100% Production Ready!</div>
              <p className="text-xs text-slate-500">
                Zero chemical or packing material shortages detected across all active BOMs.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Godown</th>
                    <th className="py-3 px-4">Bottleneck Raw Material</th>
                    <th className="py-3 px-3 text-right">Current Stock</th>
                    <th className="py-3 px-3 text-right">Max Batch Deficit</th>
                    <th className="py-3 px-3 text-center">Blocked Products</th>
                    <th className="py-3 px-4">Affected Master Products</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {smartGraph.smartMrpBottlenecks.map((item) => (
                    <tr key={`${item.domain}-${item.material}`} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${item.domain === 'chemical'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-purple-100 text-purple-800'
                            }`}
                        >
                          {item.domain === 'chemical' ? 'Chemicals RM' : 'Packing RM'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-black text-slate-900">
                        <div>{item.material}</div>
                        <div className="text-[10px] text-slate-500 font-medium">
                          {item.category} • ₹{item.unitPrice}/{item.uom}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-700">
                        {item.currentStock.toLocaleString('en-IN')} {item.uom}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-black text-rose-700">
                        −{item.maxDeficit.toLocaleString('en-IN')} {item.uom}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-black">
                          {item.blockedCount} SKU{item.blockedCount > 1 ? 's' : ''}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          {item.blockedProducts.slice(0, 4).map((bp) => (
                            <button
                              key={bp.profileId}
                              type="button"
                              onClick={() => jumpToBrandMaster(bp.productName)}
                              className="px-2 py-0.5 rounded bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-[10px] font-bold cursor-pointer"
                            >
                              {bp.productName}
                            </button>
                          ))}
                          {item.blockedProducts.length > 4 && (
                            <span className="text-[10px] text-slate-400 font-bold">
                              +{item.blockedProducts.length - 4} more
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            item.domain === 'chemical' ? jumpToChemical(item.material) : jumpToPacking(item.material)
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>{item.domain === 'chemical' ? 'Open Chemicals & PO' : 'Open Packing & Restock'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================== SMART BATCH LAUNCH MODAL ==================== */}
      {launchModal.open && launchModal.formula && launchModalEval && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  ATOMIC 3-GODOWN PRODUCTION DISPATCH
                </div>
                <h3 className="text-base font-black">
                  Launch Live Batch — {launchModal.formula.product_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLaunchModal((p) => ({ ...p, open: false }))}
                className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500">Batch Work Order #</label>
                  <input
                    type="text"
                    value={launchModal.batchNo}
                    onChange={(e) => setLaunchModal((p) => ({ ...p, batchNo: e.target.value }))}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-black"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500">
                    Target Qty ({launchModal.formula.output_uom})
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={launchModal.targetQty}
                    onChange={(e) => setLaunchModal((p) => ({ ...p, targetQty: Math.max(1, Number(e.target.value)) }))}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-indigo-300 text-xs font-black text-indigo-950"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500">Reactor / Mixer</label>
                  <select
                    value={launchModal.reactorVessel}
                    onChange={(e) => setLaunchModal((p) => ({ ...p, reactorVessel: e.target.value }))}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    {REACTOR_VESSELS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {launchModalEval.shortages.length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-black">
                      {launchModalEval.shortages.length} Material Shortage(s) Detected for {launchModal.targetQty}{' '}
                      {launchModal.formula.output_uom}
                    </div>
                    <div className="text-[11px] text-rose-800 mt-0.5">
                      Max buildable with current godown stock:{' '}
                      <strong>
                        {launchModalEval.maxBuildableQty.toLocaleString('en-IN')} {launchModal.formula.output_uom}
                      </strong>
                      {launchModalEval.maxBuildableQty > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setLaunchModal((p) => ({ ...p, targetQty: launchModalEval.maxBuildableQty }))
                          }
                          className="ml-2 underline font-black text-indigo-700 cursor-pointer"
                        >
                          Use Max Buildable
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-2">
                  <div className="text-xs font-black text-amber-900">
                    Chemical RM to Deduct ({launchModalEval.chemLines.length})
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                    {launchModalEval.chemLines.map((c) => (
                      <div key={c.key} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-amber-100">
                        <span className="truncate font-semibold text-slate-800">{c.material}</span>
                        <span className={`font-mono font-black shrink-0 ${c.short > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {c.reqQty} {c.uom} <span className="text-[10px] text-slate-400">({c.avail} avail)</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-cyan-200 bg-cyan-50/40 p-3.5 space-y-2">
                  <div className="text-xs font-black text-cyan-900">
                    Packing RM to Deduct ({launchModalEval.packLines.length})
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                    {launchModalEval.packLines.map((p) => (
                      <div key={p.key} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-cyan-100">
                        <span className="truncate font-semibold text-slate-800">{p.material}</span>
                        <span className={`font-mono font-black shrink-0 ${p.short > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {p.reqQty} {p.uom} <span className="text-[10px] text-slate-400">({p.avail} avail)</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={launchModal.deductRmNow}
                  onChange={(e) => setLaunchModal((p) => ({ ...p, deductRmNow: e.target.checked }))}
                  className="w-4 h-4 accent-emerald-600"
                />
                <span>
                  Atomically deduct Chemical RM &amp; Packing RM from Central Godowns immediately upon launch
                </span>
              </label>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-bold text-slate-700">
                {launchModalHasShortfall ? (
                  <span className="text-rose-700 font-black inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{NEGATIVE_STOCK_ERROR}</span>
                  </span>
                ) : (
                  <>
                    Est. Total Batch Cost:{' '}
                    <strong className="text-slate-950 font-mono">
                      ₹{launchModalEval.totalBatchCost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </strong>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLaunchModal((p) => ({ ...p, open: false }))}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyAction === 'launch-batch' || launchModalHasShortfall}
                  onClick={handleConfirmLaunchBatch}
                  className={`px-5 py-2 rounded-xl text-white text-xs font-black inline-flex items-center gap-1.5 ${
                    busyAction === 'launch-batch' || launchModalHasShortfall
                      ? 'bg-slate-300 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer'
                  }`}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{busyAction === 'launch-batch' ? 'Launching...' : 'Confirm & Launch Live Batch'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
