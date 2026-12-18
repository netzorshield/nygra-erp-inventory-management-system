/**
 * TypeScript Definitions for NYGRA ERP — Packaging Module & Dynamic Batch BOM Calculator
 * Ensures strict type contracts for BOM Kit Definitions, Batch Packaging Calculator, and Atomic Line Issuance.
 */

export type PackagingBrand =
  | 'NYGRA'
  | 'PERINNA'
  | 'SHILAH'
  | 'OMOS'
  | 'RUBIZ / EEZY'
  | 'COMMON / MULTI-BRAND';

export type PackagingCategory =
  | 'Bottles'
  | 'Caps'
  | 'Outer Boxes'
  | 'Pouches & Sacks'
  | 'Sleeves'
  | 'Stickers';

export type PackagingComponentType =
  | 'PRIMARY_CONTAINER'
  | 'CLOSURE_CAP'
  | 'CLOSURE_INNER_CAP'
  | 'LABEL_STICKER'
  | 'SHRINK_SLEEVE'
  | 'OUTER_CARTON';

export type ClosureSystemType =
  | 'PHENYL_DUAL_CAP'
  | 'DISHWASH_PULL_PUSH'
  | 'INTEGRATED_LID'
  | 'POUCH_HEAT_SEAL';

export type StockHealthStatus = 'Critical' | 'Low Stock' | 'Healthy';

export type PackingSubView =
  | 'register'
  | 'calculator'
  | 'weights'
  | 'kits'
  | 'daybook'
  | 'stickers';

export type PhenyleBrandKey =
  | 'PERINNA'
  | 'NYGRA'
  | 'OMOS'
  | 'RUBIZ'
  | 'SPOTEX';

export type PhenyleFragranceVariant =
  | 'Jasmine'
  | 'Rose'
  | 'Lemon Grass'
  | 'Lavender'
  | 'Lemon';

export type StickerSelectionMode = 'SINGLE' | 'COMBO';

export interface PhenyleStickerVariantMeta {
  id: string;
  skuName: string;
  brand: PhenyleBrandKey;
  brandLabel: string;
  productType: 'Phenyle';
  volume: '1 Ltr';
  variant: PhenyleFragranceVariant;
  fragranceCode: string;
  colorName: string;
  colorHex: string;
  dotColor: string;
  bgLight: string;
  textDark: string;
  borderCol: string;
  defaultSheetWeightGrams: number;
  defaultStickersPerSheet: number;
  defaultUnitWeightGrams: number;
  displayOrder: number;
}

export interface ComboStickerBreakdownRow {
  variantMeta: PhenyleStickerVariantMeta;
  skuName: string;
  brand: PhenyleBrandKey;
  variant: PhenyleFragranceVariant;
  colorHex: string;
  availableStock: number;
  requiredQty: number;
  stickersPerSheet: number;
  sheetCount: number;
  unitWeightGrams: number;
  targetWeightGrams: number;
  targetWeightKg: number;
  balanceAfter: number;
  isShortfall: boolean;
  shortfallQty: number;
}

export interface StickerBatchOrderSubmission {
  brand: PhenyleBrandKey;
  productType: 'Phenyle';
  volume: '1 Ltr';
  selectionMode: StickerSelectionMode;
  batchRef: string;
  lineOrParty: string;
  singleVariant?: PhenyleFragranceVariant;
  singleSkuName?: string;
  singleQty?: number;
  comboBatchCount?: number;
  unitsPerVariant?: number;
  totalStickersCount: number;
  strictStockEnforced: boolean;
  adminOverride?: boolean;
  adminOverrideReason?: string;
  notes?: string;
  by_user: string;
  by_role: string;
  items: Array<{
    skuName: string;
    brand: string;
    productType: string;
    volume: string;
    variantName: string;
    requiredQty: number;
    stockBefore: number;
    stockAfter: number;
    uom: string;
    sheetCount?: number;
    unitWeightGrams?: number;
    targetWeightGrams?: number;
    targetWeightKg?: number;
  }>;
}

export interface PackingUnitWeightRecord {
  sku_name: string;
  category: PackagingCategory | string;
  sheet_weight_grams?: number | null;
  stickers_per_sheet?: number | null;
  unit_weight_grams: number;
  tare_weight_grams: number;
  sample_count: number;
  sample_total_grams: number;
  calibration_method: 'Manual Entry' | 'Scale Sample Calibration' | string;
  notes?: string;
  updated_by: string;
  updated_at: string;
}

export interface PackagingMaterialItem {
  n: string; // SKU Name
  c: PackagingCategory;
  u: 'NOS' | 'KGS' | string;
  o: number; // Opening Balance
  in: number; // Total Received (+In)
  out: number; // Total Issued (-Out)
  stock: number; // Current Closing Stock
  brandTag: PackagingBrand;
  criticalLimit: number;
  reorderLvl: number;
  isCustomThreshold?: boolean;
  thresholdUpdatedBy?: string;
  sugOrder: number;
  status: StockHealthStatus;
  sheetWeightGrams?: number | null;
  stickersPerSheet?: number | null;
  unitWeightGrams?: number;
  tareWeightGrams?: number;
  reconcileNote?: string;
}

export interface PackagingBomComponentSpec {
  type: PackagingComponentType;
  role: string;
  material: string;
  perUnit: number; // Ratio per primary container (or 1 / unitsPerMasterCarton for outer boxes)
  uom: 'NOS' | 'KGS';
  applyBuffer: boolean;
}

export interface PackagingBomKitDefinition {
  id: string;
  product: string;
  brand: PackagingBrand;
  productFamily: string;
  packSize: number; // e.g., 0.5, 1, 2.5, 4, 5
  packUnit: 'L' | 'KG';
  density: number; // kg per Liter (e.g., 1.04 for Matic Liquid)
  unitsPerCarton: number; // e.g., 4, 6, 10, 12, 24
  labelRatio: number; // 1 (Single) or 2 (Front & Back)
  defaultBufferPct: number;
  isComboSKU: boolean; // Strict Combo-Only Shrink Sleeve policy flag
  comboBundleSize?: number; // e.g., 2 bottles per combo sleeve (Buy 1 Get 1 / Twin Pack)
  comboSleeveSku?: string; // Reference sleeve SKU when Combo mode is active
  closureSystem: ClosureSystemType; // Product-specific cap compatibility: Phenyl Dual-Cap, Dishwash Pull-Push, Integrated Lid, or Pouch
  components: PackagingBomComponentSpec[];
}

export interface CalculatedBomRequirementRow {
  type: PackagingComponentType;
  role: string;
  materialSku: string;
  category: string;
  uom: 'NOS' | 'KGS' | string;
  dispensingMode: 'COUNT_BASED' | 'WEIGHT_DISPENSED';
  ratioDisplay: string;
  baseRequiredQty: number;
  bufferAddedQty: number;
  finalRequiredQty: number;
  effectiveDeductQty: number; // Uses scale-verified derived qty when Actual Weighed (kg) is entered
  isScaleOverrideActive: boolean;
  sheetWeightGrams?: number | null;
  stickersPerSheet?: number | null;
  requiredSheets?: number;
  comboSetsRequired?: number;
  comboBundleSize?: number;
  unitWeightGrams: number;
  tareWeightGrams: number;
  targetNetWeightGrams: number;
  targetNetWeightKg: number;
  targetGrossWeightGrams: number;
  targetGrossWeightKg: number;
  actualWeighedKg: number;
  verifiedIssuedPieces?: number;
  verifiedIssuedSheets?: number;
  scaleVariancePct: number | null;
  availableStock: number;
  projectedRemainingStock: number;
  shortfallQty: number;
  criticalLimit: number;
  reorderLimit: number;
  currentHealth: StockHealthStatus;
  postIssueHealth: StockHealthStatus | 'Shortfall';
  maxSupportedPrimaryUnits: number;
  maxSupportedBatchQty: number;
  isShortfall: boolean;
}

export interface AtomicBatchIssuancePayload {
  batchRef: string;
  date: string;
  kitId: string;
  brand: string;
  productName: string;
  productionLine: string;
  batchQty: number;
  batchUnit: 'L' | 'KG';
  packSize: number;
  packUnit: 'L' | 'KG';
  wastageBufferPct: number;
  totalPrimaryUnits: number;
  totalMasterCartons: number;
  isComboBatch: boolean;
  comboBundleSize?: number;
  comboSetsCount?: number;
  adminOverride: boolean;
  adminOverrideReason?: string;
  by_user: string;
  by_role: string;
  items: Array<{
    type?: PackagingComponentType;
    materialSku: string;
    role: string;
    issueQty: number;
    uom: string;
    requiredSheets?: number;
    stickersPerSheet?: number | null;
    sheetWeightGrams?: number | null;
    targetWeightGrams?: number;
    targetWeightKg?: number;
    actualWeighedKg?: number;
    verifiedIssuedPieces?: number;
    verifiedIssuedSheets?: number;
  }>;
}
