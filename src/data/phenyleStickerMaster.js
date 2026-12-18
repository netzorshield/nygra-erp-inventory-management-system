/**
 * Master Registry of Standardized Phenyle Stickers & Combo Offer Stickers across 5 Brands (U-GODOWN-PACK)
 *
 * FACTORY PRODUCTION & PACKAGING RULES (PHENYLE 1 LTR):
 *  1. Standard Master Box = 12 Nos (12 × 1 Liter Single Bottles).
 *  2. Combo Master Box    = 6 Combo Packs per Box (12 Bottles ÷ 2 Bottles/Combo = 6 Combos in 1 Box).
 *  3. Flavour Sub-Batch   = 200 KG (= 200 Liters = 200 Nos of 1L Bottles = 200 Nos of Flavour Sticker per drum).
 *  4. Core 4 Flavours     = Jasmine, Rose, Lemon Grass, Lavender (+ 5th Flavour: Lemon).
 *     - 1,000 KG Batch    = 1,000 Nos 1L Bottles (5 × 200 KG drums: 200 Nos sticker per flavour drum = 1,000 Flavour Stickers)
 *                           + 500 Nos Phenyle Combo Sticker (1 Combo Sticker per 2 Bottles)
 *                           + 84 Master Boxes (83 Full Boxes of 6 Combos + 2 Combos).
 *     - 1,200 KG Batch    = 1,200 Nos 1L Bottles (6 × 200 KG drums = 1,200 Flavour Stickers)
 *                           + 600 Nos Phenyle Combo Sticker (1 per 2 Bottles)
 *                           + 100 Exact Master Boxes (100 Boxes × 6 Combos/Box = 600 Combos = 1,200 Bottles).
 */

export const PHENYLE_BRANDS = [
  {
    id: 'PERINNA',
    name: 'Perinna',
    code: 'PER',
    colorHex: '#10B981',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-500',
    comboStickerSku: 'sticker -perinna phenyel combo 1Ltr',
    outerBoxSku: 'Outer Box - Perinna Phenyle 1 L * 12',
    description: 'Perinna Disinfectant Phenyle 1L Range (Jasmine, Rose, Lemon Grass, Lavender, Lemon + Combo Sticker)'
  },
  {
    id: 'NYGRA',
    name: 'Nygra',
    code: 'NYG',
    colorHex: '#2563EB',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    dotClass: 'bg-blue-500',
    comboStickerSku: 'Sticker - Nygra Phenyle Combo 1 Ltr',
    outerBoxSku: 'Outer Box - Phenyl Plain',
    description: 'Nygra Premium Phenyle 1L Series (Jasmine, Rose, Lemon Grass, Lavender, Lemon + Combo Sticker)'
  },
  {
    id: 'OMOS',
    name: 'Omos',
    code: 'OMS',
    colorHex: '#F59E0B',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
    comboStickerSku: 'Sticker - Omos Phenyle Combo 1 Ltr',
    outerBoxSku: 'Outer Box - Phenyl Plain',
    description: 'Omos Disinfectant Phenyle 1L Line (Jasmine, Rose, Lemon Grass, Lavender, Lemon + Combo Sticker)'
  },
  {
    id: 'RUBIZ',
    name: 'Rubiz',
    code: 'RBZ',
    colorHex: '#8B5CF6',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    dotClass: 'bg-purple-500',
    comboStickerSku: 'Sticker - Rubiz Phenyle Combo 1 Ltr',
    outerBoxSku: 'Outer Box Rubizklean Phenyle 1ltr *12',
    description: 'Rubiz Clean Disinfectant Phenyle 1L Range (Jasmine, Rose, Lemon Grass, Lavender, Lemon + Combo Sticker)'
  },
  {
    id: 'SPOTEX',
    name: 'Spotex',
    code: 'SPX',
    colorHex: '#EC4899',
    badgeClass: 'bg-pink-50 text-pink-800 border-pink-200',
    dotClass: 'bg-pink-500',
    comboStickerSku: 'Sticker - Spotex Phenyle Combo Sticker',
    outerBoxSku: 'Outer Box - Phenyl Plain',
    description: 'Spotex Institutional Phenyle 1L Series (Jasmine, Rose, Lemon Grass, Lavender, Lemon + Combo Sticker)'
  }
];

/**
 * Dedicated Phenyle Combo Offer Stickers (1 Combo Sticker per 2 Bottles = 500 Nos per 1,000-Bottle Batch)
 */
export const PHENYLE_COMBO_STICKERS = {
  PERINNA: {
    id: 'STK-PERINNA-COMBO',
    skuName: 'sticker -perinna phenyel combo 1Ltr',
    brand: 'PERINNA',
    brandLabel: 'Perinna',
    role: 'Perinna Phenyle Twin-Pack Combo Offer Sticker (1 per 2 Bottles • 500 Nos / 1,000 KG Batch)',
    defaultSheetWeightGrams: 15.0,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.5,
    defaultOpeningStock: 20756
  },
  NYGRA: {
    id: 'STK-NYGRA-COMBO',
    skuName: 'Sticker - Nygra Phenyle Combo 1 Ltr',
    brand: 'NYGRA',
    brandLabel: 'Nygra',
    role: 'Nygra Phenyle Twin-Pack Combo Offer Sticker (1 per 2 Bottles • 500 Nos / 1,000 KG Batch)',
    defaultSheetWeightGrams: 15.0,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.5,
    defaultOpeningStock: 12500
  },
  OMOS: {
    id: 'STK-OMOS-COMBO',
    skuName: 'Sticker - Omos Phenyle Combo 1 Ltr',
    brand: 'OMOS',
    brandLabel: 'Omos',
    role: 'Omos Phenyle Twin-Pack Combo Offer Sticker (1 per 2 Bottles • 500 Nos / 1,000 KG Batch)',
    defaultSheetWeightGrams: 15.0,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.5,
    defaultOpeningStock: 8500
  },
  RUBIZ: {
    id: 'STK-RUBIZ-COMBO',
    skuName: 'Sticker - Rubiz Phenyle Combo 1 Ltr',
    brand: 'RUBIZ',
    brandLabel: 'Rubiz',
    role: 'Rubiz Phenyle Twin-Pack Combo Offer Sticker (1 per 2 Bottles • 500 Nos / 1,000 KG Batch)',
    defaultSheetWeightGrams: 15.0,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.5,
    defaultOpeningStock: 9200
  },
  SPOTEX: {
    id: 'STK-SPOTEX-COMBO',
    skuName: 'Sticker - Spotex Phenyle Combo Sticker',
    brand: 'SPOTEX',
    brandLabel: 'Spotex',
    role: 'Spotex Phenyle Twin-Pack Combo Offer Sticker (1 per 2 Bottles • 500 Nos / 1,000 KG Batch)',
    defaultSheetWeightGrams: 15.0,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.5,
    defaultOpeningStock: 1062
  }
};

export const PHENYLE_STICKER_VARIANTS = [
  // =========================================================================
  // 1. PERINNA PHENYLE 1 LTR (5 Flavours: Jasmine, Rose, Lemon Grass, Lavender, Lemon)
  // =========================================================================
  {
    id: 'STK-PERINNA-JAS',
    skuName: 'Sticker - Perinna Phenyle Jasmine',
    brand: 'PERINNA',
    brandLabel: 'Perinna',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Jasmine',
    fragranceCode: 'JAS',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Jasmine White / Herbal Emerald',
    colorHex: '#10B981',
    dotColor: 'bg-emerald-500',
    bgLight: 'bg-emerald-50',
    textDark: 'text-emerald-800',
    borderCol: 'border-emerald-200',
    defaultSheetWeightGrams: 13.92,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.32,
    defaultOpeningStock: 4995,
    displayOrder: 1
  },
  {
    id: 'STK-PERINNA-ROSE',
    skuName: 'Sticker - Perinna Phenyle Rose',
    brand: 'PERINNA',
    brandLabel: 'Perinna',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Rose',
    fragranceCode: 'ROS',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Classic Rose / Ruby Crimson',
    colorHex: '#F43F5E',
    dotColor: 'bg-rose-500',
    bgLight: 'bg-rose-50',
    textDark: 'text-rose-800',
    borderCol: 'border-rose-200',
    defaultSheetWeightGrams: 13.92,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.32,
    defaultOpeningStock: 6326,
    displayOrder: 2
  },
  {
    id: 'STK-PERINNA-LEM-GRASS',
    skuName: 'Sticker - Perinna Phenyl Lemon Grass',
    brand: 'PERINNA',
    brandLabel: 'Perinna',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lemon Grass',
    fragranceCode: 'LMG',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Citrus Lemon Grass / Fresh Lime',
    colorHex: '#84CC16',
    dotColor: 'bg-lime-500',
    bgLight: 'bg-lime-50',
    textDark: 'text-lime-800',
    borderCol: 'border-lime-200',
    defaultSheetWeightGrams: 13.92,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.32,
    defaultOpeningStock: 5036,
    displayOrder: 3
  },
  {
    id: 'STK-PERINNA-LAV',
    skuName: 'Sticker - Perinna Phenyl Lavender',
    brand: 'PERINNA',
    brandLabel: 'Perinna',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lavender',
    fragranceCode: 'LAV',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'French Lavender / Deep Violet',
    colorHex: '#8B5CF6',
    dotColor: 'bg-purple-500',
    bgLight: 'bg-purple-50',
    textDark: 'text-purple-800',
    borderCol: 'border-purple-200',
    defaultSheetWeightGrams: 13.92,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.32,
    defaultOpeningStock: 4995,
    displayOrder: 4
  },
  {
    id: 'STK-PERINNA-LEMON',
    skuName: 'Sticker - Perinna Phenyle Lemon',
    brand: 'PERINNA',
    brandLabel: 'Perinna',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lemon',
    fragranceCode: 'LEM',
    isCoreFlavour: false,
    isFifthFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Fresh Lemon / Golden Citrus',
    colorHex: '#EAB308',
    dotColor: 'bg-amber-500',
    bgLight: 'bg-amber-50',
    textDark: 'text-amber-800',
    borderCol: 'border-amber-200',
    defaultSheetWeightGrams: 13.92,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.32,
    defaultOpeningStock: 4800,
    displayOrder: 5
  },

  // =========================================================================
  // 2. NYGRA PHENYLE 1 LTR (5 Flavours: Jasmine, Rose, Lemon Grass, Lavender, Lemon)
  // =========================================================================
  {
    id: 'STK-NYGRA-JAS',
    skuName: 'Sticker - Nygra Phenyle Jasmine 1 Ltr',
    brand: 'NYGRA',
    brandLabel: 'Nygra',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Jasmine',
    fragranceCode: 'JAS',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Jasmine White / Herbal Emerald',
    colorHex: '#10B981',
    dotColor: 'bg-emerald-500',
    bgLight: 'bg-emerald-50',
    textDark: 'text-emerald-800',
    borderCol: 'border-emerald-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 4757,
    displayOrder: 1
  },
  {
    id: 'STK-NYGRA-ROSE',
    skuName: 'Sticker - Nygra Phenyle Rose 1 Ltr',
    brand: 'NYGRA',
    brandLabel: 'Nygra',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Rose',
    fragranceCode: 'ROS',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Classic Rose / Ruby Crimson',
    colorHex: '#F43F5E',
    dotColor: 'bg-rose-500',
    bgLight: 'bg-rose-50',
    textDark: 'text-rose-800',
    borderCol: 'border-rose-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 3497,
    displayOrder: 2
  },
  {
    id: 'STK-NYGRA-LEM-GRASS',
    skuName: 'Sticker - Nygra Phenyle Lemon Grass 1 Ltr',
    brand: 'NYGRA',
    brandLabel: 'Nygra',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lemon Grass',
    fragranceCode: 'LMG',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Citrus Lemon Grass / Fresh Lime',
    colorHex: '#84CC16',
    dotColor: 'bg-lime-500',
    bgLight: 'bg-lime-50',
    textDark: 'text-lime-800',
    borderCol: 'border-lime-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 5087,
    displayOrder: 3
  },
  {
    id: 'STK-NYGRA-LAV',
    skuName: 'Sticker - Nygra Phenyle Lavender 1 Ltr',
    brand: 'NYGRA',
    brandLabel: 'Nygra',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lavender',
    fragranceCode: 'LAV',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'French Lavender / Deep Violet',
    colorHex: '#8B5CF6',
    dotColor: 'bg-purple-500',
    bgLight: 'bg-purple-50',
    textDark: 'text-purple-800',
    borderCol: 'border-purple-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 4220,
    displayOrder: 4
  },
  {
    id: 'STK-NYGRA-LEMON',
    skuName: 'Sticker - Nygra Phenyle Lime 1 Ltr',
    brand: 'NYGRA',
    brandLabel: 'Nygra',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lemon',
    fragranceCode: 'LEM',
    isCoreFlavour: false,
    isFifthFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Fresh Lemon / Golden Citrus',
    colorHex: '#EAB308',
    dotColor: 'bg-amber-500',
    bgLight: 'bg-amber-50',
    textDark: 'text-amber-800',
    borderCol: 'border-amber-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 4267,
    displayOrder: 5
  },

  // =========================================================================
  // 3. OMOS PHENYLE 1 LTR (5 Flavours: Jasmine, Rose, Lemon Grass, Lavender, Lemon)
  // =========================================================================
  {
    id: 'STK-OMOS-JAS',
    skuName: 'Sticker - Omos Phenyle Jasmine 1 Ltr',
    brand: 'OMOS',
    brandLabel: 'Omos',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Jasmine',
    fragranceCode: 'JAS',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Jasmine White / Herbal Emerald',
    colorHex: '#10B981',
    dotColor: 'bg-emerald-500',
    bgLight: 'bg-emerald-50',
    textDark: 'text-emerald-800',
    borderCol: 'border-emerald-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 2201,
    displayOrder: 1
  },
  {
    id: 'STK-OMOS-ROSE',
    skuName: 'Sticker - Omos Phenyle Rose 1 Ltr',
    brand: 'OMOS',
    brandLabel: 'Omos',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Rose',
    fragranceCode: 'ROS',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Classic Rose / Ruby Crimson',
    colorHex: '#F43F5E',
    dotColor: 'bg-rose-500',
    bgLight: 'bg-rose-50',
    textDark: 'text-rose-800',
    borderCol: 'border-rose-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 2254,
    displayOrder: 2
  },
  {
    id: 'STK-OMOS-LEM-GRASS',
    skuName: 'Sticker - Omos Phenyle Lemon Grass 1 Ltr',
    brand: 'OMOS',
    brandLabel: 'Omos',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lemon Grass',
    fragranceCode: 'LMG',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Citrus Lemon Grass / Fresh Lime',
    colorHex: '#84CC16',
    dotColor: 'bg-lime-500',
    bgLight: 'bg-lime-50',
    textDark: 'text-lime-800',
    borderCol: 'border-lime-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 2291,
    displayOrder: 3
  },
  {
    id: 'STK-OMOS-LAV',
    skuName: 'Sticker - Omos Phenyle Lavander 1 Ltr',
    brand: 'OMOS',
    brandLabel: 'Omos',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lavender',
    fragranceCode: 'LAV',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'French Lavender / Deep Violet',
    colorHex: '#8B5CF6',
    dotColor: 'bg-purple-500',
    bgLight: 'bg-purple-50',
    textDark: 'text-purple-800',
    borderCol: 'border-purple-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 2062,
    displayOrder: 4
  },
  {
    id: 'STK-OMOS-LEMON',
    skuName: 'Sticker - Omos Phenyle Lemon 1 Ltr',
    brand: 'OMOS',
    brandLabel: 'Omos',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lemon',
    fragranceCode: 'LEM',
    isCoreFlavour: false,
    isFifthFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Fresh Lemon / Golden Citrus',
    colorHex: '#EAB308',
    dotColor: 'bg-amber-500',
    bgLight: 'bg-amber-50',
    textDark: 'text-amber-800',
    borderCol: 'border-amber-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 2808,
    displayOrder: 5
  },

  // =========================================================================
  // 4. RUBIZ PHENYLE 1 LTR (5 Flavours: Jasmine, Rose, Lemon Grass, Lavender, Lemon)
  // =========================================================================
  {
    id: 'STK-RUBIZ-JAS',
    skuName: 'Sticker - Rubiz Phenyle Jasmine',
    brand: 'RUBIZ',
    brandLabel: 'Rubiz',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Jasmine',
    fragranceCode: 'JAS',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Jasmine White / Herbal Emerald',
    colorHex: '#10B981',
    dotColor: 'bg-emerald-500',
    bgLight: 'bg-emerald-50',
    textDark: 'text-emerald-800',
    borderCol: 'border-emerald-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 11825,
    displayOrder: 1
  },
  {
    id: 'STK-RUBIZ-ROSE',
    skuName: 'Sticker - Rubiz Phenyle Rose',
    brand: 'RUBIZ',
    brandLabel: 'Rubiz',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Rose',
    fragranceCode: 'ROS',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Classic Rose / Ruby Crimson',
    colorHex: '#F43F5E',
    dotColor: 'bg-rose-500',
    bgLight: 'bg-rose-50',
    textDark: 'text-rose-800',
    borderCol: 'border-rose-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 12212,
    displayOrder: 2
  },
  {
    id: 'STK-RUBIZ-LEM-GRASS',
    skuName: 'Sticker - Rubiz Phenyle Lemon Grass',
    brand: 'RUBIZ',
    brandLabel: 'Rubiz',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lemon Grass',
    fragranceCode: 'LMG',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Citrus Lemon Grass / Fresh Lime',
    colorHex: '#84CC16',
    dotColor: 'bg-lime-500',
    bgLight: 'bg-lime-50',
    textDark: 'text-lime-800',
    borderCol: 'border-lime-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 12277,
    displayOrder: 3
  },
  {
    id: 'STK-RUBIZ-LAV',
    skuName: 'Sticker - Rubiz Phenyle Lavender',
    brand: 'RUBIZ',
    brandLabel: 'Rubiz',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lavender',
    fragranceCode: 'LAV',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'French Lavender / Deep Violet',
    colorHex: '#8B5CF6',
    dotColor: 'bg-purple-500',
    bgLight: 'bg-purple-50',
    textDark: 'text-purple-800',
    borderCol: 'border-purple-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 2350,
    displayOrder: 4
  },
  {
    id: 'STK-RUBIZ-LEMON',
    skuName: 'Sticker - Rubiz Phenyle Lemon',
    brand: 'RUBIZ',
    brandLabel: 'Rubiz',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lemon',
    fragranceCode: 'LEM',
    isCoreFlavour: false,
    isFifthFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Fresh Lemon / Golden Citrus',
    colorHex: '#EAB308',
    dotColor: 'bg-amber-500',
    bgLight: 'bg-amber-50',
    textDark: 'text-amber-800',
    borderCol: 'border-amber-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 5400,
    displayOrder: 5
  },

  // =========================================================================
  // 5. SPOTEX PHENYLE 1 LTR (5 Flavours: Jasmine, Rose, Lemon Grass, Lavender, Lemon)
  // =========================================================================
  {
    id: 'STK-SPOTEX-JAS',
    skuName: 'Sticker - Spotex Phenyle 1Ltr Jasmine',
    brand: 'SPOTEX',
    brandLabel: 'Spotex',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Jasmine',
    fragranceCode: 'JAS',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Jasmine White / Herbal Emerald',
    colorHex: '#10B981',
    dotColor: 'bg-emerald-500',
    bgLight: 'bg-emerald-50',
    textDark: 'text-emerald-800',
    borderCol: 'border-emerald-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 3964,
    displayOrder: 1
  },
  {
    id: 'STK-SPOTEX-ROSE',
    skuName: 'Sticker - Spotex Phenyle 1Ltr Rose',
    brand: 'SPOTEX',
    brandLabel: 'Spotex',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Rose',
    fragranceCode: 'ROS',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Classic Rose / Ruby Crimson',
    colorHex: '#F43F5E',
    dotColor: 'bg-rose-500',
    bgLight: 'bg-rose-50',
    textDark: 'text-rose-800',
    borderCol: 'border-rose-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 3903,
    displayOrder: 2
  },
  {
    id: 'STK-SPOTEX-LEM-GRASS',
    skuName: 'Sticker - Spotex Phenyle 1Ltr Lemon Grass',
    brand: 'SPOTEX',
    brandLabel: 'Spotex',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lemon Grass',
    fragranceCode: 'LMG',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Citrus Lemon Grass / Fresh Lime',
    colorHex: '#84CC16',
    dotColor: 'bg-lime-500',
    bgLight: 'bg-lime-50',
    textDark: 'text-lime-800',
    borderCol: 'border-lime-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 3660,
    displayOrder: 3
  },
  {
    id: 'STK-SPOTEX-LAV',
    skuName: 'Sticker - Spotex Phenyle 1Ltr Lavender',
    brand: 'SPOTEX',
    brandLabel: 'Spotex',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lavender',
    fragranceCode: 'LAV',
    isCoreFlavour: true,
    defaultDrumKg: 200,
    colorName: 'French Lavender / Deep Violet',
    colorHex: '#8B5CF6',
    dotColor: 'bg-purple-500',
    bgLight: 'bg-purple-50',
    textDark: 'text-purple-800',
    borderCol: 'border-purple-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 3850,
    displayOrder: 4
  },
  {
    id: 'STK-SPOTEX-LEMON',
    skuName: 'Sticker - Spotex Phenyle 1Ltr Lemon',
    brand: 'SPOTEX',
    brandLabel: 'Spotex',
    productType: 'Phenyle',
    volume: '1 Ltr',
    variant: 'Lemon',
    fragranceCode: 'LEM',
    isCoreFlavour: false,
    isFifthFlavour: true,
    defaultDrumKg: 200,
    colorName: 'Fresh Lemon / Golden Citrus',
    colorHex: '#EAB308',
    dotColor: 'bg-amber-500',
    bgLight: 'bg-amber-50',
    textDark: 'text-amber-800',
    borderCol: 'border-amber-200',
    defaultSheetWeightGrams: 13.80,
    defaultStickersPerSheet: 6,
    defaultUnitWeightGrams: 2.30,
    defaultOpeningStock: 3964,
    displayOrder: 5
  }
];

/**
 * Standard Phenyle Factory Batch Presets (200 KG = 200 L = 200 Bottles = 200 Stickers per Flavour Drum)
 */
export const PHENYLE_STANDARD_BATCH_PRESETS = [
  {
    id: 'BATCH-1000KG-5FLAV',
    label: '1,000 KG Batch (5 Flavours × 200 KG → 200 Stickers/Flavour + 500 Combo Stickers)',
    shortLabel: '1,000 KG (5×200 KG = 1,000 Bottles + 500 Combo)',
    totalBatchKg: 1000,
    totalBottles: 1000,
    comboStickers: 500,
    standardBoxes12: 84,
    comboBoxes6: 84,
    flavourDrums: { JAS: 200, ROS: 200, LMG: 200, LAV: 200, LEM: 200 }
  },
  {
    id: 'BATCH-1000KG-4FLAV',
    label: '1,000 KG Batch (4 Core Flavours: 200 KG × 3 + 400 KG Lavender/Jasmine + 500 Combo Stickers)',
    shortLabel: '1,000 KG (4 Flavours • 200/200/200/400 + 500 Combo)',
    totalBatchKg: 1000,
    totalBottles: 1000,
    comboStickers: 500,
    standardBoxes12: 84,
    comboBoxes6: 84,
    flavourDrums: { JAS: 200, ROS: 200, LMG: 200, LAV: 400, LEM: 0 }
  },
  {
    id: 'BATCH-1200KG-6DRUM',
    label: '1,200 KG Batch (6 Drums × 200 KG → 1,200 Bottles + 600 Combo Stickers = 100 Exact Boxes of 6 Combos)',
    shortLabel: '1,200 KG (1,200 Bottles • 600 Combo • 100 Boxes)',
    totalBatchKg: 1200,
    totalBottles: 1200,
    comboStickers: 600,
    standardBoxes12: 100,
    comboBoxes6: 100,
    flavourDrums: { JAS: 200, ROS: 200, LMG: 200, LAV: 400, LEM: 200 }
  },
  {
    id: 'BATCH-800KG-4FLAV',
    label: '800 KG Batch (4 Core Flavours × 200 KG → 200 Stickers/Flavour = 800 Bottles + 400 Combo Stickers)',
    shortLabel: '800 KG (4×200 KG = 800 Bottles + 400 Combo)',
    totalBatchKg: 800,
    totalBottles: 800,
    comboStickers: 400,
    standardBoxes12: 67,
    comboBoxes6: 67,
    flavourDrums: { JAS: 200, ROS: 200, LMG: 200, LAV: 200, LEM: 0 }
  }
];

/**
 * Get all structured Phenyle sticker variants for a brand (optionally core-only or all 5)
 */
export const getPhenyleVariantsByBrand = (brandId, onlyCore4 = false) => {
  const norm = String(brandId || '').toUpperCase().trim();
  const list = PHENYLE_STICKER_VARIANTS.filter((v) => v.brand === norm);
  return onlyCore4 ? list.filter((v) => v.isCoreFlavour) : list;
};

/**
 * Get dedicated Phenyle Combo Offer Sticker metadata for a brand
 */
export const getPhenyleComboStickerByBrand = (brandId) => {
  const norm = String(brandId || '').toUpperCase().trim();
  return PHENYLE_COMBO_STICKERS[norm] || PHENYLE_COMBO_STICKERS.PERINNA;
};

/**
 * Find structured variant or combo sticker metadata by raw SKU name
 */
export const findPhenyleStickerBySku = (skuName) => {
  if (!skuName) return null;
  const lower = String(skuName).toLowerCase().trim();
  const comboMatch = Object.values(PHENYLE_COMBO_STICKERS).find(
    (c) => c.skuName.toLowerCase() === lower || lower.includes(c.skuName.toLowerCase())
  );
  if (comboMatch) return comboMatch;
  return (
    PHENYLE_STICKER_VARIANTS.find((v) => v.skuName.toLowerCase() === lower) ||
    PHENYLE_STICKER_VARIANTS.find((v) => lower.includes(v.skuName.toLowerCase())) ||
    null
  );
};

/**
 * Check if a raw SKU name is one of the Phenyle stickers or Phenyle combo stickers
 */
export const isPhenyleStickerSku = (skuName) => {
  return Boolean(findPhenyleStickerBySku(skuName));
};

/**
 * Get brand details by brand ID
 */
export const getPhenyleBrand = (brandId) => {
  const norm = String(brandId || '').toUpperCase().trim();
  return PHENYLE_BRANDS.find((b) => b.id === norm) || PHENYLE_BRANDS[0];
};
