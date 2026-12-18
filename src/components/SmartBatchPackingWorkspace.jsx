import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  X,
  FileText,
  Calculator,
  Scale,
  Package,
  Layers,
  Tag,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Sparkles,
  Lock,
  Unlock,
  RotateCcw,
  ChevronDown,
  ArrowRight,
  Plus,
  Weight
} from 'lucide-react';
import {
  PHENYLE_COMBO_STICKERS,
  getPhenyleVariantsByBrand,
  getPhenyleComboStickerByBrand,
  findPhenyleStickerBySku
} from '../data/phenyleStickerMaster.js';
import { apiUrl, subscribeErpEvents } from '../utils/apiClient.js';
import { canAccessReadOnlyIssuedVouchers } from '../utils/productionPlannerRbac.js';
import { parseBottleWeightGrams } from './BrandBatchComponentSelector.jsx';
import NygraGeometricLogo from './NygraGeometricLogo.jsx';

// =============================================================================
// PURE HELPERS
// =============================================================================
const normalizeKey = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const fmtInt = (v) => {
  const n = Number(v || 0);
  if (Number.isNaN(n)) return '0';
  return Math.round(n).toLocaleString('en-IN');
};

const fmtDec = (v, dec = 2) => {
  const n = Number(v || 0);
  if (Number.isNaN(n)) return '0.00';
  return n.toLocaleString('en-IN', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec
  });
};

const isKgUom = (uom) => {
  const u = String(uom || '').trim().toUpperCase();
  return u === 'KG' || u === 'KGS' || u === 'KILOGRAM' || u === 'KILOGRAMS';
};

const isGramUom = (uom) => {
  const u = String(uom || '').trim().toUpperCase();
  return u === 'G' || u === 'GM' || u === 'GMS' || u === 'GRAM' || u === 'GRAMS';
};

const normalizeBrandLabel = (brand = '') => {
  const b = String(brand || '').trim().toUpperCase();
  if (!b) return 'NYGRA';
  if (b === 'SPTEX' || b === 'SPOTEX') return 'SPOTEX';
  if (b === 'EEZY' || b === 'RUBIZ' || b === 'RUBIZ / EEZY') return 'RUBIZ / EEZY';
  return b;
};

const normalizeCategoryLabel = (rawCat = '', productName = '') => {
  const combined = `${rawCat || ''} ${productName || ''}`.toLowerCase();
  if (combined.includes('phenyl') || combined.includes('disinfect')) return 'Phenyle / Disinfectant';
  if (combined.includes('dish')) return 'Dishwash';
  if (combined.includes('powder') && !combined.includes('liquid')) return 'Detergent Powder';
  if (combined.includes('matic') || combined.includes('laundry') || combined.includes('detergent')) {
    return 'Laundry / Matic';
  }
  if (combined.includes('toilet') || combined.includes('bathroom') || combined.includes('toilet_bath')) {
    return 'Toilet & Bathroom Care';
  }
  if (combined.includes('bleach') || combined.includes('clorox') || combined.includes('clorux')) {
    return 'Bleach / Fabric Care';
  }
  if (combined.includes('floor') || combined.includes('surface')) return 'Floor & Surface Care';
  if (combined.includes('soap')) return 'Soap Oil & Multi-Purpose';
  const cleaned = String(rawCat || '').replace(/_/g, ' ').trim();
  return cleaned ? cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase()) : 'General Care';
};

const deriveCategoryFromKit = (kit) =>
  normalizeCategoryLabel(kit?.productFamily || kit?.category || '', kit?.product || '');

const parsePackSpecFromSkuName = (name = '', uom = '', cartonPacking = '') => {
  const str = String(name || '');
  const lower = str.toLowerCase();
  let packSize = 1;
  let packUnit = 'L';
  const mlMatch = str.match(/(\d+(?:\.\d+)?)\s*ml\b/i);
  const ltrMatch = str.match(/(\d+(?:\.\d+)?)\s*(?:ltr|l)\b/i);
  const kgMatch = str.match(/(\d+(?:\.\d+)?)\s*kg\b/i);
  const gmMatch = str.match(/(\d+(?:\.\d+)?)\s*(?:gm|g)\b/i);
  if (mlMatch) {
    packSize = +(Number(mlMatch[1]) / 1000).toFixed(3);
    packUnit = 'L';
  } else if (ltrMatch) {
    packSize = Number(ltrMatch[1]);
    packUnit = 'L';
  } else if (kgMatch) {
    packSize = Number(kgMatch[1]);
    packUnit = 'KG';
  } else if (gmMatch) {
    packSize = +(Number(gmMatch[1]) / 1000).toFixed(3);
    packUnit = 'KG';
  }
  const isComboSKU = lower.includes('combo') || /x\s*2\b|\*\s*2\b|×\s*2\b/i.test(str);
  const cartonMatch =
    String(cartonPacking || '').match(/(\d+)/) || str.match(/[x*×]\s*(\d+)\s*$/i);
  const unitsPerCarton = cartonMatch ? Math.max(1, Number(cartonMatch[1])) : packSize >= 4 ? 4 : 12;
  return { packSize: Math.max(0.05, packSize), packUnit, isComboSKU, unitsPerCarton };
};

const resolvePhenyleBrandKey = (brand = '') => {
  const b = String(brand || 'NYGRA').toUpperCase();
  if (b.includes('PERINNA')) return 'PERINNA';
  if (b.includes('OMOS')) return 'OMOS';
  if (b.includes('SPOTEX')) return 'SPOTEX';
  if (b.includes('RUBIZ')) return 'RUBIZ';
  return 'NYGRA';
};

const matchBomKitForProduct = (productName, bomKits = []) => {
  const list = Array.isArray(bomKits) ? bomKits : [];
  if (!productName || list.length === 0) return null;
  const targetNorm = normalizeKey(productName);
  if (!targetNorm) return null;

  // Strict exact normalized product name match only — no fallback/substitute matching
  return list.find((k) => normalizeKey(k.product) === targetNorm) || null;
};

const LAYER_ORDER = ['PRIMARY', 'CLOSURE', 'STICKER', 'SLEEVE', 'CARTON'];
const LAYER_META = {
  PRIMARY: {
    label: 'Primary Container',
    pill: 'bg-blue-50 text-blue-800 border-blue-200',
    sectionTitle: 'Layer 1 — Primary Bottles & Containers'
  },
  CLOSURE: {
    label: 'Closure System',
    pill: 'bg-teal-50 text-teal-800 border-teal-200',
    sectionTitle: 'Layer 2 — Outer & Inner Closure Caps'
  },
  STICKER: {
    label: 'Stickers & Labels',
    pill: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    sectionTitle: 'Layer 3 — Single, Multi-Flavour & Combo Stickers'
  },
  SLEEVE: {
    label: 'Combo Shrink Sleeve',
    pill: 'bg-purple-50 text-purple-800 border-purple-200',
    sectionTitle: 'Layer 4A — Combo Shrink Sleeves'
  },
  CARTON: {
    label: 'Master Carton',
    pill: 'bg-amber-50 text-amber-800 border-amber-200',
    sectionTitle: 'Layer 4B — Master Cartons & Outer Boxes'
  }
};

// =============================================================================
// REBUILT SMART PACKING ALLOCATION WORKSPACE (CLEAN-SLATE DUAL-MODE ENGINE)
// =============================================================================
export default function SmartBatchPackingWorkspace({
  bomKits = [],
  fgCatalog = [],
  productMasterProfiles = [],
  packItems = [],
  bottleItems = [],
  outerBoxItems = [],
  productionVouchers = [],
  packingJournals = [],
  packingUnitWeights = [],
  currentUser = {},
  selectedKitId,
  onSelectKitId,
  onOpenWeightDrawer,
  onOpenStickerModal,
  onReplenishStock,
  onIssueToFloor,
  notify
}) {
  // ---------------------------------------------------------------------------
  // 1. DUAL INPUT MODE STATE (MODE A: VOUCHER LOOKUP | MODE B: MANUAL CALCULATOR)
  // ---------------------------------------------------------------------------
  const [inputMode, setInputMode] = useState('VOUCHER'); // 'VOUCHER' | 'MANUAL'

  // Live Production Planner Vouchers & Packing Journals (API + SSE synced)
  const [liveProdVouchers, setLiveProdVouchers] = useState(() =>
    Array.isArray(productionVouchers) ? productionVouchers : []
  );
  const [livePackJournals, setLivePackJournals] = useState(() =>
    Array.isArray(packingJournals) ? packingJournals : []
  );
  const [loadingVouchers, setLoadingVouchers] = useState(false);
  const [voucherQuery, setVoucherQuery] = useState('');
  const [voucherDropdownOpen, setVoucherDropdownOpen] = useState(false);
  const [selectedRefKey, setSelectedRefKey] = useState('');
  const [matchedKitExact, setMatchedKitExact] = useState(true);
  const voucherDropdownRef = useRef(null);

  // Unified Master Catalog for Mode B: combines all Packaging Journal Studio Kits + live SQLite fgCatalog + productMasterProfiles
  const manualCatalogEntries = useMemo(() => {
    const entries = [];
    const seenProductKeys = new Set();

    // 1. All Packaging Journal Studio BOM Kits (highest fidelity)
    (bomKits || []).forEach((k) => {
      if (!k?.id) return;
      const pKey = normalizeKey(k.product);
      if (pKey) seenProductKeys.add(pKey);
      entries.push({
        ...k,
        brand: normalizeBrandLabel(k.brand),
        _category: deriveCategoryFromKit(k),
        _source: 'STUDIO_KIT'
      });
    });

    // Helper: pick closest template kit by category/brand for FG catalog items without a custom Studio kit yet
    const findTemplateKit = (brandNorm, catNorm, packSize, isCombo) => {
      return (
        bomKits.find(
          (k) =>
            normalizeBrandLabel(k.brand) === brandNorm &&
            deriveCategoryFromKit(k) === catNorm &&
            Boolean(k.isComboSKU) === Boolean(isCombo)
        ) ||
        bomKits.find(
          (k) => normalizeBrandLabel(k.brand) === brandNorm && deriveCategoryFromKit(k) === catNorm
        ) ||
        bomKits.find((k) => deriveCategoryFromKit(k) === catNorm) ||
        bomKits.find((k) => Number(k.packSize || 1) === Number(packSize || 1)) ||
        bomKits[0] ||
        null
      );
    };

    // 2. All active Finished Goods Master Catalog rows from SQLite (fg_catalog)
    (fgCatalog || []).forEach((fg) => {
      const name = String(fg?.name || fg?.product_name || '').trim();
      if (!name || fg?.is_active === 0 || fg?.is_active === false) return;
      const pKey = normalizeKey(name);
      if (!pKey || seenProductKeys.has(pKey)) return;
      seenProductKeys.add(pKey);

      const brandNorm = normalizeBrandLabel(fg.brand);
      const catNorm = normalizeCategoryLabel(fg.category, name);
      const spec = parsePackSpecFromSkuName(name, fg.uom, fg.carton_packing);
      const tmpl = findTemplateKit(brandNorm, catNorm, spec.packSize, spec.isComboSKU);

      entries.push({
        id: `FG-${fg.id || pKey.slice(0, 12)}`,
        product: name,
        brand: brandNorm,
        productFamily: fg.category || catNorm,
        packSize: spec.packSize,
        packUnit: spec.packUnit,
        density: tmpl?.density || 1.0,
        unitsPerCarton: spec.unitsPerCarton,
        labelRatio: tmpl?.labelRatio || 1,
        defaultBufferPct: tmpl?.defaultBufferPct ?? 2,
        damageBufferPct: tmpl?.damageBufferPct ?? 2,
        sampleDiffPct: tmpl?.sampleDiffPct ?? 1,
        sampleFixedQty: tmpl?.sampleFixedQty ?? 0,
        includeBottle: tmpl?.includeBottle !== false && catNorm !== 'Detergent Powder',
        defaultBottleSku: tmpl?.defaultBottleSku || '',
        closureSystem: tmpl?.closureSystem || (spec.packSize >= 4 ? 'INTEGRATED_LID' : 'INTEGRATED_LID'),
        isComboSKU: spec.isComboSKU,
        comboBundleSize: 2,
        comboSleeveSku: tmpl?.comboSleeveSku || 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
        masterOuterBoxes: tmpl?.masterOuterBoxes || [],
        components: Array.isArray(tmpl?.components) ? tmpl.components : [],
        _category: catNorm,
        _source: 'FG_CATALOG',
        _templateKitId: tmpl?.id || ''
      });
    });

    // 3. Any additional Product Master Profiles not already listed
    (productMasterProfiles || []).forEach((pm) => {
      const name = String(pm?.product_name || pm?.name || '').trim();
      if (!name) return;
      const pKey = normalizeKey(name);
      if (!pKey || seenProductKeys.has(pKey)) return;
      seenProductKeys.add(pKey);

      const brandNorm = normalizeBrandLabel(pm.brand_name || pm.brand);
      const catNorm = normalizeCategoryLabel(pm.category || pm.product_family, name);
      const spec = parsePackSpecFromSkuName(name, pm.pack_unit, pm.units_per_carton);
      const tmpl = findTemplateKit(brandNorm, catNorm, pm.pack_size || spec.packSize, spec.isComboSKU);

      entries.push({
        id: `PM-${pm.id || pKey.slice(0, 12)}`,
        product: name,
        brand: brandNorm,
        productFamily: pm.category || catNorm,
        packSize: Number(pm.pack_size || spec.packSize || 1),
        packUnit: pm.pack_unit || spec.packUnit || 'L',
        density: Number(pm.density || tmpl?.density || 1.0),
        unitsPerCarton: Number(pm.units_per_carton || spec.unitsPerCarton || 12),
        labelRatio: tmpl?.labelRatio || 1,
        defaultBufferPct: tmpl?.defaultBufferPct ?? 2,
        damageBufferPct: tmpl?.damageBufferPct ?? 2,
        sampleDiffPct: tmpl?.sampleDiffPct ?? 1,
        sampleFixedQty: tmpl?.sampleFixedQty ?? 0,
        includeBottle: tmpl?.includeBottle !== false && catNorm !== 'Detergent Powder',
        defaultBottleSku: tmpl?.defaultBottleSku || '',
        closureSystem: tmpl?.closureSystem || 'INTEGRATED_LID',
        isComboSKU: spec.isComboSKU,
        comboBundleSize: 2,
        comboSleeveSku: tmpl?.comboSleeveSku || 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
        masterOuterBoxes: tmpl?.masterOuterBoxes || [],
        components: Array.isArray(tmpl?.components) ? tmpl.components : [],
        _category: catNorm,
        _source: 'PRODUCT_MASTER',
        _templateKitId: tmpl?.id || ''
      });
    });

    return entries;
  }, [bomKits, fgCatalog, productMasterProfiles]);

  // Manual Mode / Active Selection State
  const initialKit = useMemo(
    () =>
      manualCatalogEntries.find((k) => k.id === selectedKitId) ||
      manualCatalogEntries[0] ||
      {},
    [manualCatalogEntries, selectedKitId]
  );
  const [selectedBrand, setSelectedBrand] = useState('ALL');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [activeKitId, setActiveKitId] = useState(() => initialKit.id || '');
  const [batchQtyKg, setBatchQtyKg] = useState(1000);
  const [voucherTargetUnits, setVoucherTargetUnits] = useState(null);

  // Single & Combo Sticker Section Override Controls (for Simulation / Inspection)
  const [packConfigMode, setPackConfigMode] = useState('KIT_DEFAULT'); // 'KIT_DEFAULT' | 'SINGLE' | 'COMBO'
  const [activeFlavourCodes, setActiveFlavourCodes] = useState(['JAS', 'ROS', 'LMG', 'LAV', 'LEM']);

  // Validation Gate & Finalization State (Mode A)
  const [overrideAuthorized, setOverrideAuthorized] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [lastFinalizedTrace, setLastFinalizedTrace] = useState(null);

  // Sync external props
  useEffect(() => {
    if (Array.isArray(productionVouchers)) setLiveProdVouchers(productionVouchers);
  }, [productionVouchers]);

  useEffect(() => {
    if (Array.isArray(packingJournals)) setLivePackJournals(packingJournals);
  }, [packingJournals]);

  useEffect(() => {
    if (selectedKitId && selectedKitId !== activeKitId) {
      const k = manualCatalogEntries.find((item) => item.id === selectedKitId);
      if (k) {
        setActiveKitId(k.id);
      }
    }
  }, [selectedKitId, manualCatalogEntries]);

  // Close voucher dropdown on outside click
  useEffect(() => {
    const onDocClick = (e) => {
      if (voucherDropdownRef.current && !voucherDropdownRef.current.contains(e.target)) {
        setVoucherDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Real-time API & SSE sync for Production Planner Vouchers
  useEffect(() => {
    let cancelled = false;
    const headers = {
      'Cache-Control': 'no-cache',
      'x-actor-user-id': String(currentUser?.id || ''),
      'x-actor-name': String(currentUser?.full_name || ''),
      'x-actor-role': String(currentUser?.role_title || '')
    };

    const fetchVouchers = async (silent = false) => {
      if (!silent && !cancelled) setLoadingVouchers(true);
      try {
        const endpoint = canAccessReadOnlyIssuedVouchers(currentUser)
          ? '/api/issued-vouchers/readonly'
          : '/api/production-planner/state';
        const res = await fetch(apiUrl(endpoint), { cache: 'no-store', headers });
        const json = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && json?.success) {
          const pvs = Array.isArray(json.productionVouchers)
            ? json.productionVouchers
            : Array.isArray(json.vouchers)
              ? json.vouchers
              : null;
          const pjs = Array.isArray(json.packingJournals) ? json.packingJournals : null;
          if (pvs) setLiveProdVouchers(pvs);
          if (pjs) setLivePackJournals(pjs);
        }
      } catch {
        // Fallback gracefully to bootstrap props
      } finally {
        if (!silent && !cancelled) setLoadingVouchers(false);
      }
    };

    fetchVouchers(false);
    const unsub = subscribeErpEvents((payload) => {
      const domain = String(payload?.domain || '');
      const path = String(payload?.path || '');
      if (
        domain === 'production-planner' ||
        domain === 'issued_voucher_edited' ||
        domain === 'extra_material_issue' ||
        path.includes('/api/production-planner/') ||
        path.includes('/api/extra-issues')
      ) {
        fetchVouchers(true);
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [currentUser]);

  // ---------------------------------------------------------------------------
  // 2. MASTER DATA LOOKUPS (UNIT WEIGHT MASTER, LIVE PACKING GODOWN STOCK, KITS)
  // ---------------------------------------------------------------------------
  const unitWeightMasterMap = useMemo(() => {
    const map = new Map();
    (packingUnitWeights || []).forEach((w) => {
      const k = String(w?.sku_name || '').toLowerCase().trim();
      const g = Number(w?.unit_weight_grams || 0);
      if (k && g > 0) {
        map.set(k, {
          unitWeightGrams: g,
          sheetWeightGrams: Number(w?.sheet_weight_grams || 0),
          stickersPerSheet: Number(w?.stickers_per_sheet || 0)
        });
      }
    });
    return map;
  }, [packingUnitWeights]);

  const liveStockMap = useMemo(() => {
    const map = new Map();
    [...(packItems || []), ...(bottleItems || []), ...(outerBoxItems || [])].forEach((it) => {
      if (it?.n) map.set(it.n.toLowerCase().trim(), it);
    });
    return map;
  }, [packItems, bottleItems, outerBoxItems]);

  const resolveWeightSpec = (skuName, layer) => {
    const key = String(skuName || '').toLowerCase().trim();
    const fromMaster = unitWeightMasterMap.get(key);
    const stockRec = liveStockMap.get(key);
    const pMeta = findPhenyleStickerBySku(skuName);

    if (fromMaster?.unitWeightGrams > 0) {
      return {
        grams: fromMaster.unitWeightGrams,
        stickersPerSheet: fromMaster.stickersPerSheet || pMeta?.defaultStickersPerSheet || (layer === 'STICKER' ? 6 : 0),
        calibrated: true
      };
    }
    if (Number(stockRec?.unitWeightGrams || 0) > 0) {
      return {
        grams: Number(stockRec.unitWeightGrams),
        stickersPerSheet: Number(stockRec.stickersPerSheet || pMeta?.defaultStickersPerSheet || (layer === 'STICKER' ? 6 : 0)),
        calibrated: true
      };
    }
    if (layer === 'PRIMARY' && String(skuName || '').toLowerCase().includes('bottle')) {
      return { grams: parseBottleWeightGrams(skuName), stickersPerSheet: 0, calibrated: false };
    }
    if (layer === 'CLOSURE') {
      const g = String(skuName || '').toLowerCase().includes('inner')
        ? 2.15
        : String(skuName || '').toLowerCase().includes('pull push')
          ? 3.8
          : 3.2;
      return { grams: g, stickersPerSheet: 0, calibrated: false };
    }
    if (layer === 'STICKER') {
      return {
        grams: pMeta?.defaultUnitWeightGrams || 2.3,
        stickersPerSheet: pMeta?.defaultStickersPerSheet || 6,
        calibrated: false
      };
    }
    if (layer === 'SLEEVE') return { grams: 2.5, stickersPerSheet: 0, calibrated: false };
    if (layer === 'CARTON') return { grams: 420, stickersPerSheet: 0, calibrated: false };
    return { grams: 0, stickersPerSheet: 0, calibrated: false };
  };

  // Active BOM Kit from Packaging Journal Studio (strictly empty when Voucher Mode has no exact match)
  const isUnmatchedVoucher = inputMode === 'VOUCHER' && Boolean(selectedRefKey) && !matchedKitExact;

  const activeKit = useMemo(() => {
    if (isUnmatchedVoucher) return {};
    if (inputMode === 'MANUAL') {
      return (
        manualCatalogEntries.find((k) => k.id === activeKitId) ||
        manualCatalogEntries[0] ||
        {}
      );
    }
    return bomKits.find((k) => k.id === activeKitId) || bomKits[0] || {};
  }, [bomKits, manualCatalogEntries, activeKitId, isUnmatchedVoucher, inputMode]);

  const phenyleBrandKey = useMemo(
    () => resolvePhenyleBrandKey(activeKit.brand),
    [activeKit.brand]
  );

  const phenyleVariants = useMemo(
    () => getPhenyleVariantsByBrand(phenyleBrandKey),
    [phenyleBrandKey]
  );

  const phenyleComboStickerMeta = useMemo(
    () => getPhenyleComboStickerByBrand(phenyleBrandKey),
    [phenyleBrandKey]
  );

  // Sync flavour selection when activeKit changes
  useEffect(() => {
    setPackConfigMode('KIT_DEFAULT');
    if (Array.isArray(activeKit.selectedFlavourCodes) && activeKit.selectedFlavourCodes.length > 0) {
      setActiveFlavourCodes(activeKit.selectedFlavourCodes);
    } else {
      setActiveFlavourCodes(phenyleVariants.map((v) => v.fragranceCode));
    }
  }, [activeKit?.id]);

  // Authorized Override RBAC check (Super Admin, Admin, or Packing Materials Manager)
  const isAuthorizedForOverride = useMemo(() => {
    if (!currentUser) return false;
    const uid = String(currentUser.id || '').trim().toUpperCase();
    const role = String(currentUser.role_title || '').toLowerCase();
    if (uid === 'USR-01' || uid === 'USR-02' || uid === 'USR-16') return true;
    if (role.includes('super admin') || role.includes('managing director') || role.includes('ceo')) return true;
    if (role.includes('admin') && !role.includes('in-charge') && !role.includes('incharge')) return true;
    if (role.includes('packing') && role.includes('manager')) return true;
    return false;
  }, [currentUser]);

  // ---------------------------------------------------------------------------
  // 3. MODE A: UNIFIED PRODUCTION PLANNER VOUCHER LIST & SELECTION
  // ---------------------------------------------------------------------------
  const plannerReferences = useMemo(() => {
    const records = [];
    const journalsByBatch = new Map();

    for (const pj of livePackJournals || []) {
      const bKey = String(pj.batch_no || '').trim().toLowerCase();
      if (bKey && !journalsByBatch.has(bKey)) journalsByBatch.set(bKey, pj);
      const extraLines = (pj.extra_issues || []).flatMap((ex) =>
        (ex.items || []).map((it) => ({
          material: it.material,
          qty: Number(it.qty || 0),
          uom: it.uom || 'NOS',
          isExtra: true,
          issueNo: ex.issue_no
        }))
      );
      records.push({
        key: `PJ:${pj.id}`,
        recordType: 'PACKING_VOUCHER',
        voucherId: pj.id,
        voucherNo: pj.journal_no,
        productionVoucherId: pj.production_voucher_id || '',
        batchNo: pj.batch_no || '',
        finishedProduct: pj.finished_product || '',
        targetUnits: Math.max(1, Number(pj.finished_qty || 0)),
        targetUom: pj.uom || 'Units',
        unitsPerBox: Number(pj.units_per_box || 12),
        boxes: Number(pj.boxes || 0),
        date: pj.packing_date || '',
        status: pj.is_confirmed ? 'Confirmed' : 'Active Packing Voucher',
        isActive: !pj.is_confirmed,
        plannerMaterials: [
          ...(pj.packing_materials || []).map((pm) => ({
            material: pm.material,
            qty: Number(pm.qty || 0),
            uom: pm.uom || 'NOS',
            isExtra: false
          })),
          ...extraLines
        ]
      });
    }

    for (const pv of liveProdVouchers || []) {
      const bKey = String(pv.batch_no || '').trim().toLowerCase();
      const linkedPj = journalsByBatch.get(bKey) || null;
      const linkedMaterials = linkedPj
        ? [
            ...(linkedPj.packing_materials || []).map((pm) => ({
              material: pm.material,
              qty: Number(pm.qty || 0),
              uom: pm.uom || 'NOS',
              isExtra: false
            })),
            ...(linkedPj.extra_issues || []).flatMap((ex) =>
              (ex.items || []).map((it) => ({
                material: it.material,
                qty: Number(it.qty || 0),
                uom: it.uom || 'NOS',
                isExtra: true,
                issueNo: ex.issue_no
              }))
            )
          ]
        : [];
      records.push({
        key: `PV:${pv.id}`,
        recordType: 'PRODUCTION_BATCH',
        voucherId: pv.id,
        voucherNo: pv.voucher_no,
        productionVoucherId: pv.id,
        productionVoucherNo: pv.voucher_no,
        linkedPackingVoucherId: linkedPj?.id || '',
        linkedPackingVoucherNo: linkedPj?.journal_no || '',
        batchNo: pv.batch_no || '',
        finishedProduct: pv.finished_product || '',
        targetUnits: Math.max(1, Number(linkedPj?.finished_qty || pv.planned_qty || 0)),
        targetUom: linkedPj?.uom || pv.uom || 'Units',
        unitsPerBox: Number(linkedPj?.units_per_box || 12),
        boxes: Number(linkedPj?.boxes || 0),
        date: pv.voucher_date || '',
        status: pv.is_completed ? 'Production Finished' : pv.status || 'Active Production Batch',
        isActive: !pv.is_completed,
        plannerMaterials: linkedMaterials
      });
    }

    return records.sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      return String(b.date || '').localeCompare(String(a.date || ''));
    });
  }, [livePackJournals, liveProdVouchers]);

  const selectedRefRecord = useMemo(() => {
    if (!selectedRefKey) return null;
    return plannerReferences.find((r) => r.key === selectedRefKey) || null;
  }, [selectedRefKey, plannerReferences]);

  const filteredVoucherOptions = useMemo(() => {
    const q = voucherQuery.trim().toLowerCase();
    if (!q) return plannerReferences;
    return plannerReferences.filter(
      (r) =>
        String(r.batchNo || '').toLowerCase().includes(q) ||
        String(r.voucherNo || '').toLowerCase().includes(q) ||
        String(r.linkedPackingVoucherNo || '').toLowerCase().includes(q) ||
        String(r.finishedProduct || '').toLowerCase().includes(q)
    );
  }, [plannerReferences, voucherQuery]);

  const handleSelectPlannerVoucher = (rec) => {
    if (!rec) return;
    setSelectedRefKey(rec.key);
    setVoucherQuery(`${rec.batchNo} · ${rec.voucherNo}`);
    setVoucherDropdownOpen(false);
    setOverrideAuthorized(false);
    setAllowNegativeOverride(false);
    setOverrideReason('');
    setLastFinalizedTrace(null);

    const matched = matchBomKitForProduct(rec.finishedProduct, bomKits);
    const units = Math.max(1, Number(rec.targetUnits || 1));
    setVoucherTargetUnits(units);

    if (matched) {
      setMatchedKitExact(true);
      setActiveKitId(matched.id);
      setSelectedBrand(normalizeBrandLabel(matched.brand));
      setSelectedCategory(deriveCategoryFromKit(matched));
      if (onSelectKitId) onSelectKitId(matched.id);
      const packSize = Math.max(0.05, Number(matched.packSize || 1));
      const density = Math.max(0.5, Number(matched.density || 1));
      const derivedKg = matched.packUnit === 'KG' ? units * packSize : units * packSize * density;
      setBatchQtyKg(+derivedKg.toFixed(2));
    } else {
      setMatchedKitExact(false);
      setActiveKitId('');
      setBatchQtyKg(units);
    }

    if (notify) {
      notify(
        `🔗 Loaded ${rec.recordType === 'PACKING_VOUCHER' ? 'Packing Voucher' : 'Production Batch'} ${rec.voucherNo} (${rec.batchNo}) — ${rec.finishedProduct}`
      );
    }
  };

  const handleVoucherLookupSubmit = (e) => {
    if (e) e.preventDefault();
    const q = voucherQuery.trim().toLowerCase();
    if (!q) return;
    const match =
      plannerReferences.find(
        (r) =>
          String(r.voucherNo || '').toLowerCase() === q ||
          String(r.batchNo || '').toLowerCase() === q
      ) || filteredVoucherOptions[0];
    if (match) {
      handleSelectPlannerVoucher(match);
    } else if (notify) {
      notify(`⚠ No Production Batch or Packing Voucher matched "${voucherQuery.trim()}".`);
    }
  };

  const handleClearVoucher = () => {
    setSelectedRefKey('');
    setVoucherQuery('');
    setVoucherTargetUnits(null);
    setMatchedKitExact(true);
    if (!activeKitId && bomKits[0]?.id) setActiveKitId(bomKits[0].id);
    setOverrideAuthorized(false);
    setAllowNegativeOverride(false);
    setOverrideReason('');
    setLastFinalizedTrace(null);
  };

  // ---------------------------------------------------------------------------
  // 4. MODE B: CASCADING BRAND -> CATEGORY -> PRODUCT & SKU VARIANT SELECTORS
  //    Populated from ALL Packaging Journal Studio Kits + Live FG Master Catalog
  // ---------------------------------------------------------------------------
  const brandOptions = useMemo(() => {
    const counts = new Map();
    manualCatalogEntries.forEach((k) => {
      const b = normalizeBrandLabel(k.brand);
      counts.set(b, (counts.get(b) || 0) + 1);
    });
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([brand, count]) => ({ value: brand, count }));
  }, [manualCatalogEntries]);

  const categoryOptions = useMemo(() => {
    const counts = new Map();
    manualCatalogEntries
      .filter((k) => selectedBrand === 'ALL' || normalizeBrandLabel(k.brand) === selectedBrand)
      .forEach((k) => {
        const cat = k._category || deriveCategoryFromKit(k);
        counts.set(cat, (counts.get(cat) || 0) + 1);
      });
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([category, count]) => ({ value: category, count }));
  }, [manualCatalogEntries, selectedBrand]);

  const skuOptions = useMemo(() => {
    return manualCatalogEntries
      .filter(
        (k) =>
          (selectedBrand === 'ALL' || normalizeBrandLabel(k.brand) === selectedBrand) &&
          (selectedCategory === 'ALL' || (k._category || deriveCategoryFromKit(k)) === selectedCategory)
      )
      .sort((a, b) => {
        if (a._source !== b._source) return a._source === 'STUDIO_KIT' ? -1 : 1;
        return String(a.product || '').localeCompare(String(b.product || ''));
      });
  }, [manualCatalogEntries, selectedBrand, selectedCategory]);

  const handleManualBrandChange = (nextBrand) => {
    setSelectedBrand(nextBrand);
    const matchingForBrand =
      nextBrand === 'ALL'
        ? manualCatalogEntries
        : manualCatalogEntries.filter((k) => normalizeBrandLabel(k.brand) === nextBrand);
    // Keep category if valid in next brand, otherwise reset to 'ALL' so all brand categories & products remain visible
    const hasCurrentCat =
      selectedCategory === 'ALL' ||
      matchingForBrand.some((k) => (k._category || deriveCategoryFromKit(k)) === selectedCategory);
    const nextCat = hasCurrentCat ? selectedCategory : 'ALL';
    setSelectedCategory(nextCat);
    const nextList =
      nextCat === 'ALL'
        ? matchingForBrand
        : matchingForBrand.filter((k) => (k._category || deriveCategoryFromKit(k)) === nextCat);
    const nextKit = nextList[0];
    if (nextKit) {
      setActiveKitId(nextKit.id);
      if (onSelectKitId && nextKit._source === 'STUDIO_KIT') onSelectKitId(nextKit.id);
    }
  };

  const handleManualCategoryChange = (nextCat) => {
    setSelectedCategory(nextCat);
    const nextList = manualCatalogEntries.filter(
      (k) =>
        (selectedBrand === 'ALL' || normalizeBrandLabel(k.brand) === selectedBrand) &&
        (nextCat === 'ALL' || (k._category || deriveCategoryFromKit(k)) === nextCat)
    );
    const nextKit = nextList[0];
    if (nextKit) {
      setActiveKitId(nextKit.id);
      if (onSelectKitId && nextKit._source === 'STUDIO_KIT') onSelectKitId(nextKit.id);
    }
  };

  const handleManualSkuChange = (nextKitId) => {
    setActiveKitId(nextKitId);
    const chosen = manualCatalogEntries.find((k) => k.id === nextKitId);
    if (chosen && onSelectKitId && chosen._source === 'STUDIO_KIT') {
      onSelectKitId(nextKitId);
    }
  };

  // ---------------------------------------------------------------------------
  // 5. CORE SMART PACKAGING CALCULATION ENGINE (NOS & KG + STICKER INTEGRATION)
  // ---------------------------------------------------------------------------
  const effectiveIsCombo = useMemo(() => {
    if (packConfigMode === 'COMBO') return true;
    if (packConfigMode === 'SINGLE') return false;
    return Boolean(activeKit.isComboSKU);
  }, [packConfigMode, activeKit.isComboSKU]);

  const calculation = useMemo(() => {
    if (!activeKit?.id) {
      return {
        targetUnits: 0,
        totalCartons: 0,
        batchKg: 0,
        rows: [],
        totalWeightKg: 0,
        unitTareGrams: 0,
        shortageCount: 0,
        kgIssuedCount: 0,
        nosIssuedCount: 0,
        uncalibratedCount: 0,
        dmgPct: 0,
        smpPct: 0,
        smpFixed: 0,
        isPhenyle: false
      };
    }

    const packSize = Math.max(0.05, Number(activeKit.packSize || 1));
    const density = Math.max(0.5, Number(activeKit.density || 1.0));
    const unitsPerCarton = Math.max(1, Number(activeKit.unitsPerCarton || 12));
    const bundleSize = Math.max(2, Number(activeKit.comboBundleSize || 2));
    const dmgPct = Math.max(0, Number(activeKit.damageBufferPct ?? activeKit.defaultBufferPct ?? 2));
    const smpPct = Math.max(0, Number(activeKit.sampleDiffPct ?? 1));
    const smpFixed = Math.max(0, Math.round(Number(activeKit.sampleFixedQty ?? 0)));
    const totalBufPct = +(dmgPct + smpPct).toFixed(2);
    const comps = Array.isArray(activeKit.components) ? activeKit.components : [];
    const famLower = `${activeKit.productFamily || ''} ${activeKit.product || ''}`.toLowerCase();
    const isPhenyle = activeKit.closureSystem === 'PHENYL_DUAL_CAP' || famLower.includes('phenyl');
    const isPouch = activeKit.closureSystem === 'POUCH_HEAT_SEAL' || activeKit.includeBottle === false;

    const cleanKg = Math.max(1, Number(batchQtyKg || 1));
    const derivedUnitsFromKg =
      activeKit.packUnit === 'KG'
        ? Math.ceil(cleanKg / packSize)
        : Math.ceil(cleanKg / density / packSize);

    const targetUnits =
      inputMode === 'VOUCHER' && selectedRefRecord && voucherTargetUnits
        ? Math.max(1, Number(voucherTargetUnits))
        : Math.max(1, derivedUnitsFromKg);

    const totalCartons = Math.ceil(targetUnits / unitsPerCarton);

    const rows = [];
    const pushComponent = ({
      layer,
      compType,
      skuName,
      role,
      ratioLabel,
      baseNos,
      applyBuffer = true,
      dispenseBasis = 'NOS', // 'NOS' | 'KG'
      fragranceVariant = null,
      fragranceColor = null
    }) => {
      if (!skuName || skuName === 'NONE') return;
      const dmgNos = applyBuffer ? Math.ceil(baseNos * (dmgPct / 100)) : 0;
      const smpNos = applyBuffer ? Math.ceil(baseNos * (smpPct / 100)) + smpFixed : 0;
      const totalNos = baseNos + dmgNos + smpNos;

      const wtSpec = resolveWeightSpec(skuName, layer);
      const requiredKg = wtSpec.grams > 0 ? +((totalNos * wtSpec.grams) / 1000).toFixed(3) : 0;
      const sheetsNeeded =
        layer === 'STICKER' && wtSpec.stickersPerSheet > 0
          ? Math.ceil(totalNos / wtSpec.stickersPerSheet)
          : null;

      const stockRec = liveStockMap.get(String(skuName).toLowerCase().trim());
      const stockUom = stockRec?.u || (dispenseBasis === 'KG' ? 'KGS' : 'NOS');
      const availRaw = Number(stockRec?.stock || 0);
      const stockIsKg = isKgUom(stockUom);

      const availInNos = stockIsKg
        ? wtSpec.grams > 0
          ? Math.floor((availRaw * 1000) / wtSpec.grams)
          : 0
        : availRaw;
      const availInKg = stockIsKg
        ? availRaw
        : wtSpec.grams > 0
          ? +((availRaw * wtSpec.grams) / 1000).toFixed(3)
          : 0;

      const isShort = stockIsKg
        ? requiredKg > 0 && requiredKg > availRaw + 0.001
        : totalNos > availRaw;
      const shortNos = isShort ? Math.max(0, totalNos - availInNos) : 0;
      const shortKg = isShort ? Math.max(0, +(requiredKg - availInKg).toFixed(3)) : 0;

      rows.push({
        id: `${layer}-${compType}-${skuName}-${rows.length}`,
        layer,
        compType,
        skuName,
        role,
        ratioLabel,
        bufferPct: applyBuffer ? totalBufPct : 0,
        applyBuffer,
        dispenseBasis,
        baseNos,
        bufferNos: dmgNos + smpNos,
        totalNos,
        unitWeightGrams: wtSpec.grams,
        calibrated: wtSpec.calibrated,
        requiredKg,
        sheetsNeeded,
        stockRaw: availRaw,
        stockUom,
        availInNos,
        availInKg,
        isShort,
        shortNos,
        shortKg,
        fragranceVariant,
        fragranceColor
      });
    };

    // LAYER 1: PRIMARY CONTAINER (Bottle or Laminated Pouch)
    if (!isPouch && activeKit.defaultBottleSku) {
      pushComponent({
        layer: 'PRIMARY',
        compType: 'PRIMARY_CONTAINER',
        skuName: activeKit.defaultBottleSku,
        role: `${activeKit.brand || 'Brand'} Primary Bottle (${parseBottleWeightGrams(activeKit.defaultBottleSku)}g)`,
        ratioLabel: '1 : 1 / Unit',
        baseNos: targetUnits,
        applyBuffer: true,
        dispenseBasis: 'NOS'
      });
    }
    comps
      .filter((c) => c.type === 'PRIMARY_CONTAINER')
      .forEach((c) => {
        const perU = Number(c.perUnit || 1);
        const isKgMat = isKgUom(c.uom);
        pushComponent({
          layer: 'PRIMARY',
          compType: 'PRIMARY_CONTAINER',
          skuName: c.material,
          role: c.role || 'Primary Laminated Pouch',
          ratioLabel: isKgMat ? `${(perU * 1000).toFixed(0)}g / Unit` : `${perU} : 1`,
          baseNos: Math.ceil(targetUnits * (isKgMat ? 1 : perU)),
          applyBuffer: c.applyBuffer !== false,
          dispenseBasis: isKgMat ? 'KG' : 'NOS'
        });
      });

    // LAYER 2: CLOSURE SYSTEM (Outer Screw/Dispenser Cap & Inner Leak-Proof Plug)
    comps
      .filter((c) => c.type === 'CLOSURE_CAP')
      .forEach((c) => {
        const perU = Math.max(0.1, Number(c.perUnit || 1));
        pushComponent({
          layer: 'CLOSURE',
          compType: 'CLOSURE_CAP',
          skuName: c.material,
          role: c.role || 'Outer Closure Cap',
          ratioLabel: `${perU} : 1`,
          baseNos: Math.ceil(targetUnits * perU),
          applyBuffer: c.applyBuffer !== false,
          dispenseBasis: 'KG' // Bulk caps issued via digital scale weight (KG) + verified count (NOS)
        });
      });
    comps
      .filter((c) => c.type === 'CLOSURE_INNER_CAP')
      .forEach((c) => {
        const perU = Math.max(0.1, Number(c.perUnit || 1));
        pushComponent({
          layer: 'CLOSURE',
          compType: 'CLOSURE_INNER_CAP',
          skuName: c.material,
          role: c.role || 'Inner Leak-Proof Plug',
          ratioLabel: `${perU} : 1`,
          baseNos: Math.ceil(targetUnits * perU),
          applyBuffer: c.applyBuffer !== false,
          dispenseBasis: 'KG'
        });
      });

    // LAYER 3: STICKERS & LABELS (Single, Front+Back, Multi-Flavour Phenyle & Combo Offer Sticker)
    const savedLabelComps = comps.filter(
      (c) => c.type === 'LABEL_STICKER' && c.material && c.material !== 'NONE'
    );
    const savedComboStickerComps = comps.filter(
      (c) => c.type === 'COMBO_STICKER' && c.material && c.material !== 'NONE'
    );
    const stickerMode =
      activeKit.stickerMode === 'SINGLE' || activeKit.stickerMode === 'MULTI_FLAVOUR'
        ? activeKit.stickerMode
        : isPhenyle
          ? 'MULTI_FLAVOUR'
          : 'SINGLE';

    if (
      savedLabelComps.length > 0 &&
      !(savedLabelComps.length === 1 && stickerMode === 'MULTI_FLAVOUR' && isPhenyle)
    ) {
      savedLabelComps.forEach((lbl) => {
        const sh = Math.max(1, Number(lbl.sharePct ?? 100));
        const perU = Number(lbl.perUnit || activeKit.labelRatio || 1);
        const pMeta = findPhenyleStickerBySku(lbl.material);
        pushComponent({
          layer: 'STICKER',
          compType: 'LABEL_STICKER',
          skuName: lbl.material,
          role: lbl.role || `${activeKit.brand || 'Brand'} Label Sticker`,
          ratioLabel: sh < 100 ? `${perU}:1 (${sh}%)` : `${perU} : 1`,
          baseNos: Math.ceil(targetUnits * (sh / 100) * perU),
          applyBuffer: lbl.applyBuffer !== false,
          dispenseBasis: 'KG',
          fragranceVariant: pMeta?.variant || null,
          fragranceColor: pMeta?.colorHex || null
        });
      });
    } else if (stickerMode === 'MULTI_FLAVOUR' && isPhenyle) {
      const selectedVars = phenyleVariants.filter((v) =>
        activeFlavourCodes.includes(v.fragranceCode)
      );
      const list = selectedVars.length > 0 ? selectedVars : phenyleVariants;
      const sharePct = +(100 / Math.max(1, list.length)).toFixed(1);
      list.forEach((v) => {
        pushComponent({
          layer: 'STICKER',
          compType: 'LABEL_STICKER',
          skuName: v.skuName,
          role: `${v.brandLabel} Phenyle 1L Flavour — ${v.variant} (${sharePct}% Share)`,
          ratioLabel: `1 : ${list.length} (${sharePct}%)`,
          baseNos: Math.round((targetUnits * sharePct) / 100),
          applyBuffer: true,
          dispenseBasis: 'KG',
          fragranceVariant: v.variant,
          fragranceColor: v.colorHex
        });
      });
    }

    // Combo Promotional Sticker (automatically included when Combo Offer Pack is active)
    if (effectiveIsCombo) {
      if (savedComboStickerComps.length > 0) {
        savedComboStickerComps.forEach((cs) => {
          const bSize = Math.max(1, Number(cs.bundleSize || bundleSize));
          pushComponent({
            layer: 'STICKER',
            compType: 'COMBO_STICKER',
            skuName: cs.material,
            role: cs.role || `${activeKit.brand || 'Brand'} Combo Offer Sticker (1:${bSize})`,
            ratioLabel: `1 : ${bSize} Units`,
            baseNos: Math.ceil(targetUnits / bSize),
            applyBuffer: cs.applyBuffer !== false,
            dispenseBasis: 'KG'
          });
        });
      } else if (phenyleComboStickerMeta?.skuName && isPhenyle) {
        pushComponent({
          layer: 'STICKER',
          compType: 'COMBO_STICKER',
          skuName: phenyleComboStickerMeta.skuName,
          role: `${phenyleComboStickerMeta.brandLabel} Twin-Pack Combo Offer Sticker (1:${bundleSize})`,
          ratioLabel: `1 : ${bundleSize} Units`,
          baseNos: Math.ceil(targetUnits / bundleSize),
          applyBuffer: true,
          dispenseBasis: 'KG'
        });
      }
    }

    // LAYER 4A: COMBO SHRINK SLEEVES (Combo-Only — Issued by Weight KG)
    if (effectiveIsCombo) {
      const sleeveComps = comps.filter((c) => c.type === 'SHRINK_SLEEVE');
      if (sleeveComps.length > 0) {
        sleeveComps.forEach((slv) => {
          const sh = Math.max(1, Number(slv.allocationPct ?? 100));
          const bSize = Math.max(1, Number(slv.bundleSize || bundleSize));
          const qPerB = Math.max(1, Number(slv.qtyPerBundle || 1));
          pushComponent({
            layer: 'SLEEVE',
            compType: 'SHRINK_SLEEVE',
            skuName: slv.material,
            role: slv.role || `Combo Shrink Sleeve (${qPerB} / ${bSize} Units)`,
            ratioLabel: `${qPerB} / ${bSize} Units`,
            baseNos: Math.ceil((targetUnits * (sh / 100)) / bSize) * qPerB,
            applyBuffer: slv.applyBuffer !== false,
            dispenseBasis: 'KG'
          });
        });
      } else {
        pushComponent({
          layer: 'SLEEVE',
          compType: 'SHRINK_SLEEVE',
          skuName: activeKit.comboSleeveSku || 'PVC HS FILM ROLLS 210MMX30MIC-Phenyl',
          role: `Combo Shrink Sleeve Film (1 / ${bundleSize} Units)`,
          ratioLabel: `1 / ${bundleSize} Units`,
          baseNos: Math.ceil(targetUnits / bundleSize),
          applyBuffer: true,
          dispenseBasis: 'KG'
        });
      }
    }

    // LAYER 4B: MASTER CARTONS / OUTER BOXES (Issued by Count NOS)
    const boxesList =
      Array.isArray(activeKit.masterOuterBoxes) && activeKit.masterOuterBoxes.length > 0
        ? activeKit.masterOuterBoxes
        : comps.filter((c) => c.type === 'OUTER_CARTON');
    boxesList.forEach((box) => {
      const sh = Math.max(1, Number(box.allocationPct ?? 100));
      const upc = Math.max(1, Number(box.unitsPerCarton || unitsPerCarton));
      pushComponent({
        layer: 'CARTON',
        compType: 'OUTER_CARTON',
        skuName: box.material,
        role: box.role || `Master Carton (${upc} Units / Box)`,
        ratioLabel: sh < 100 ? `1/${upc} (${sh}%)` : `1 Box / ${upc} Units`,
        baseNos: Math.ceil((targetUnits * (sh / 100)) / upc),
        applyBuffer: box.applyBuffer !== false,
        dispenseBasis: 'NOS'
      });
    });

    const totalWeightKg = +rows.reduce((acc, r) => acc + (r.requiredKg || 0), 0).toFixed(3);
    const unitTareGrams = targetUnits > 0 ? +((totalWeightKg * 1000) / targetUnits).toFixed(1) : 0;

    return {
      targetUnits,
      totalCartons,
      batchKg: cleanKg,
      rows,
      totalWeightKg,
      unitTareGrams,
      shortageCount: rows.filter((r) => r.isShort).length,
      kgIssuedCount: rows.filter((r) => r.dispenseBasis === 'KG').length,
      nosIssuedCount: rows.filter((r) => r.dispenseBasis === 'NOS').length,
      uncalibratedCount: rows.filter((r) => !r.calibrated).length,
      dmgPct,
      smpPct,
      smpFixed,
      isPhenyle
    };
  }, [
    activeKit,
    batchQtyKg,
    inputMode,
    selectedRefRecord,
    voucherTargetUnits,
    effectiveIsCombo,
    phenyleVariants,
    activeFlavourCodes,
    phenyleComboStickerMeta,
    unitWeightMasterMap,
    liveStockMap
  ]);

  // ---------------------------------------------------------------------------
  // 6. MODE A: SIDE-BY-SIDE RECONCILIATION (PLANNER VOUCHER SPEC vs SYSTEM BOM)
  // ---------------------------------------------------------------------------
  const reconciliation = useMemo(() => {
    if (inputMode !== 'VOUCHER' || !selectedRefRecord || !matchedKitExact || !activeKit?.id) {
      return { rows: [], varianceCount: 0, shortageCount: calculation.shortageCount, hasPlannerSpecs: false };
    }

    const plannerAgg = new Map();
    for (const pm of selectedRefRecord.plannerMaterials || []) {
      const k = normalizeKey(pm.material);
      if (!k) continue;
      if (!plannerAgg.has(k)) {
        plannerAgg.set(k, {
          material: pm.material,
          qty: 0,
          uom: pm.uom || 'NOS',
          hasExtra: Boolean(pm.isExtra)
        });
      }
      const entry = plannerAgg.get(k);
      entry.qty += Number(pm.qty || 0);
      if (pm.isExtra) entry.hasExtra = true;
    }

    const matchedPlannerKeys = new Set();
    const recRows = [];

    for (const br of calculation.rows) {
      const bomKey = normalizeKey(br.skuName);
      let plannerEntry = plannerAgg.get(bomKey) || null;
      let matchedKey = plannerEntry ? bomKey : null;

      if (!plannerEntry) {
        for (const [pk, pe] of plannerAgg.entries()) {
          if (pk.includes(bomKey) || bomKey.includes(pk)) {
            plannerEntry = pe;
            matchedKey = pk;
            break;
          }
        }
      }
      if (matchedKey) matchedPlannerKeys.add(matchedKey);

      const plannerQty = plannerEntry ? Number(plannerEntry.qty || 0) : null;
      const plannerUom = plannerEntry ? plannerEntry.uom : null;
      const plannerIsKg = plannerUom ? isKgUom(plannerUom) : false;
      const plannerIsGram = plannerUom ? isGramUom(plannerUom) : false;

      let plannerEquivNos = null;
      let plannerEquivKg = null;
      if (plannerQty !== null) {
        if (plannerIsKg) {
          plannerEquivKg = +plannerQty.toFixed(3);
          plannerEquivNos =
            br.unitWeightGrams > 0 ? Math.round((plannerQty * 1000) / br.unitWeightGrams) : null;
        } else if (plannerIsGram) {
          plannerEquivKg = +(plannerQty / 1000).toFixed(3);
          plannerEquivNos =
            br.unitWeightGrams > 0 ? Math.round(plannerQty / br.unitWeightGrams) : null;
        } else {
          plannerEquivNos = Math.round(plannerQty);
          plannerEquivKg =
            br.unitWeightGrams > 0 ? +((plannerQty * br.unitWeightGrams) / 1000).toFixed(3) : null;
        }
      }

      let hasVariance = false;
      let statusLabel = 'System BOM';
      let diffText = '—';

      if (plannerQty === null) {
        if (plannerAgg.size > 0) {
          hasVariance = true;
          statusLabel = 'Not on Voucher';
          diffText = `+${fmtInt(br.totalNos)} NOS required by BOM`;
        } else {
          statusLabel = 'Auto-Calculated';
        }
      } else if (plannerIsKg || plannerIsGram) {
        const diffKg = +(br.requiredKg - (plannerEquivKg || 0)).toFixed(3);
        hasVariance = Math.abs(diffKg) > 0.05;
        statusLabel = hasVariance ? 'Weight Variance' : 'Aligned';
        diffText = `${diffKg >= 0 ? '+' : ''}${diffKg.toFixed(3)} KG`;
      } else {
        const diffNos = br.totalNos - (plannerEquivNos || 0);
        hasVariance = Math.abs(diffNos) > Math.max(2, Math.ceil(br.baseNos * 0.05));
        statusLabel = hasVariance ? 'Qty Variance' : 'Aligned';
        diffText = `${diffNos >= 0 ? '+' : ''}${fmtInt(diffNos)} NOS`;
      }

      recRows.push({
        id: br.id,
        skuName: br.skuName,
        layer: br.layer,
        dispenseBasis: br.dispenseBasis,
        plannerQty,
        plannerUom,
        plannerEquivNos,
        plannerEquivKg,
        plannerHasExtra: Boolean(plannerEntry?.hasExtra),
        bomNos: br.totalNos,
        bomKg: br.requiredKg,
        isShort: br.isShort,
        shortNos: br.shortNos,
        hasVariance,
        statusLabel,
        diffText
      });
    }

    // Any extra items on the Production Planner's Voucher outside the saved BOM kit
    for (const [pk, pe] of plannerAgg.entries()) {
      if (matchedPlannerKeys.has(pk)) continue;
      const pIsKg = isKgUom(pe.uom);
      recRows.push({
        id: `PLANNER-ONLY-${pk}`,
        skuName: pe.material,
        layer: 'STICKER',
        dispenseBasis: pIsKg ? 'KG' : 'NOS',
        plannerQty: pe.qty,
        plannerUom: pe.uom,
        plannerEquivNos: pIsKg ? null : Math.round(pe.qty),
        plannerEquivKg: pIsKg ? +pe.qty.toFixed(3) : null,
        plannerHasExtra: pe.hasExtra,
        bomNos: 0,
        bomKg: 0,
        isShort: false,
        shortNos: 0,
        hasVariance: true,
        statusLabel: 'Outside BOM Kit',
        diffText: 'Listed on Voucher only'
      });
    }

    return {
      rows: recRows,
      varianceCount: recRows.filter((r) => r.hasVariance).length,
      shortageCount: calculation.shortageCount,
      hasPlannerSpecs: plannerAgg.size > 0
    };
  }, [inputMode, selectedRefRecord, calculation]);

  const hasGateBlocker =
    reconciliation.varianceCount > 0 || calculation.shortageCount > 0;
  const canFinalizeAllocation =
    inputMode === 'VOUCHER' &&
    Boolean(selectedRefRecord) &&
    matchedKitExact &&
    Boolean(activeKit?.id) &&
    calculation.rows.length > 0 &&
    // A BOM variance may still be authorised with a reason, but a stock shortage never can:
    // issuing more than the godown holds is refused by the API and by the database.
    calculation.shortageCount === 0 &&
    (!hasGateBlocker || (isAuthorizedForOverride && overrideAuthorized && overrideReason.trim().length >= 3));

  const handleFinalizeAllocation = async () => {
    if (!onIssueToFloor || !selectedRefRecord) return;
    setIsFinalizing(true);
    try {
      const payload = {
        date: new Date().toISOString().slice(0, 10),
        batchRef: selectedRefRecord.batchNo || selectedRefRecord.voucherNo,
        packingVoucherNo:
          selectedRefRecord.recordType === 'PACKING_VOUCHER'
            ? selectedRefRecord.voucherNo
            : selectedRefRecord.linkedPackingVoucherNo || selectedRefRecord.voucherNo,
        packingVoucherId:
          selectedRefRecord.recordType === 'PACKING_VOUCHER'
            ? selectedRefRecord.voucherId
            : selectedRefRecord.linkedPackingVoucherId || '',
        productionVoucherNo: selectedRefRecord.productionVoucherNo || '',
        productionVoucherId: selectedRefRecord.productionVoucherId || '',
        kitId: activeKit.id,
        productName: selectedRefRecord.finishedProduct || activeKit.product,
        productionLine: 'Smart Packing Allocation',
        closureSystem: activeKit.closureSystem || 'INTEGRATED_LID',
        isComboBatch: effectiveIsCombo,
        comboBundleSize: activeKit.comboBundleSize || 2,
        totalPrimaryUnits: calculation.targetUnits,
        totalMasterCartons: calculation.totalCartons,
        hasUnresolvedVariance: reconciliation.varianceCount > 0,
        varianceSummary:
          reconciliation.varianceCount > 0
            ? `${reconciliation.varianceCount} reconciliation variance(s) between Planner Voucher and BOM`
            : '100% Reconciled with BOM Kit',
        authorizedOverride: overrideAuthorized && isAuthorizedForOverride,
        overrideReason: overrideReason.trim(),
        user_id: currentUser?.id || 'USR-16',
        by_user: currentUser?.full_name || 'Packing Team',
        by_role: currentUser?.role_title || 'Packing Materials Manager',
        items: calculation.rows
          .filter((r) => r.layer !== 'PRIMARY' && r.layer !== 'CARTON') // Packing Godown deducts Caps, Stickers & Sleeves (Bottles/Cartons tracked in respective ledgers)
          .map((r) => ({
            materialSku: r.skuName,
            type: r.compType,
            category: r.layer === 'CLOSURE' ? 'Caps' : r.layer === 'SLEEVE' ? 'Sleeves' : 'Stickers',
            role: r.role,
            issueQty: r.dispenseBasis === 'KG' && isKgUom(r.stockUom) ? r.requiredKg : r.totalNos,
            targetWeightKg: r.requiredKg,
            requiredSheets: r.sheetsNeeded || 0
          }))
      };

      // If kit only has Primary/Carton items (e.g., Integrated Lid + Pre-Printed Pouch), still allow posting all items
      if (payload.items.length === 0) {
        payload.items = calculation.rows.map((r) => ({
          materialSku: r.skuName,
          type: r.compType,
          category: r.layer,
          role: r.role,
          issueQty: r.dispenseBasis === 'KG' && isKgUom(r.stockUom) ? r.requiredKg : r.totalNos,
          targetWeightKg: r.requiredKg
        }));
      }

      await onIssueToFloor(payload);
      setLastFinalizedTrace({
        batchNo: payload.batchRef,
        voucherNo: payload.packingVoucherNo || payload.productionVoucherNo,
        product: payload.productName,
        units: payload.totalPrimaryUnits,
        cartons: payload.totalMasterCartons,
        weightKg: calculation.totalWeightKg,
        overrideApplied: payload.authorizedOverride,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour12: false })
      });
      if (notify) {
        notify(
          `✅ Finalized Smart Packing Allocation for ${payload.batchRef} (${payload.packingVoucherNo || 'Direct Batch'}) — ${fmtInt(payload.totalPrimaryUnits)} units synced to Packing Godown Daybook.`
        );
      }
    } catch (err) {
      if (notify) notify(`⚠ Allocation Blocked: ${err?.message || 'Unable to finalize batch allocation.'}`);
    } finally {
      setIsFinalizing(false);
    }
  };

  // Group breakdown rows by packaging layer
  const groupedLayers = useMemo(() => {
    return LAYER_ORDER.map((layerKey) => ({
      key: layerKey,
      meta: LAYER_META[layerKey],
      rows: calculation.rows.filter((r) => r.layer === layerKey)
    })).filter((g) => g.rows.length > 0);
  }, [calculation.rows]);

  // ---------------------------------------------------------------------------
  // 7. RENDER: UNIFIED SMART PACKING ALLOCATION WORKSPACE
  // ---------------------------------------------------------------------------
  return (
    <div className="space-y-4">
      {/* =====================================================================
          SECTION 1: DUAL-MODE HEADER & INPUT ENGINE (VOUCHER LOOKUP vs MANUAL)
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Top Slate Command Strip with Mode Switcher */}
        <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-[#0F3460] to-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/40 text-blue-100 flex items-center justify-center shrink-0">
              <NygraGeometricLogo className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black tracking-tight truncate">
                Smart Packing Allocation &amp; Calculator
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Connected live to Packaging Journal Studio, Unit Weight Master (KG &amp; NOS), and Single/Combo Sticker Engine.
              </p>
            </div>
          </div>

          {/* Dual-Mode Segmented Switcher */}
          <div className="inline-flex p-1 rounded-xl bg-slate-800/90 border border-slate-700 gap-1">
            <button
              type="button"
              onClick={() => setInputMode('VOUCHER')}
              className={`px-3.5 py-2 rounded-lg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                inputMode === 'VOUCHER'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/70'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Mode A: Planner Voucher Lookup</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setInputMode('MANUAL');
                if (!activeKitId && manualCatalogEntries[0]?.id) {
                  setActiveKitId(manualCatalogEntries[0].id);
                }
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                inputMode === 'MANUAL'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/70'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Mode B: Manual Calculator</span>
            </button>
          </div>
        </div>

        {/* Mode A: Automated Production Planner Voucher Lookup */}
        {inputMode === 'VOUCHER' ? (
          <div className="p-5 bg-slate-50/70 space-y-4">
            <form onSubmit={handleVoucherLookupSubmit} className="space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <div ref={voucherDropdownRef} className="relative flex-1 min-w-[280px]">
                  <label className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                    <span>Production Batch Number or Packing Voucher Number</span>
                    <span className="font-mono text-[10px] text-blue-700">
                      {loadingVouchers ? 'Syncing…' : `${plannerReferences.length} Live Vouchers`}
                    </span>
                  </label>
                  <div className="relative flex items-center">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                    <input
                      type="text"
                      value={voucherQuery}
                      onFocus={() => setVoucherDropdownOpen(true)}
                      onChange={(e) => {
                        setVoucherQuery(e.target.value);
                        setVoucherDropdownOpen(true);
                      }}
                      placeholder="Search or select Production Batch (BCH-...) or Packing Voucher (PKV-...)..."
                      className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-20 py-2.5 text-xs font-bold text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
                    />
                    <div className="absolute right-2 flex items-center gap-1">
                      {voucherQuery && (
                        <button
                          type="button"
                          onClick={handleClearVoucher}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
                          title="Clear selection"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setVoucherDropdownOpen((o) => !o)}
                        className="p-1 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
                      >
                        <ChevronDown className={`w-4 h-4 transition-transform ${voucherDropdownOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {voucherDropdownOpen && (
                    <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl z-40 max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {filteredVoucherOptions.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-400">
                          No matching Production Batch or Packing Voucher found.
                        </div>
                      ) : (
                        filteredVoucherOptions.map((rec) => {
                          const isSelected = rec.key === selectedRefKey;
                          return (
                            <button
                              key={rec.key}
                              type="button"
                              onClick={() => handleSelectPlannerVoucher(rec)}
                              className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 cursor-pointer transition ${
                                isSelected ? 'bg-blue-50' : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                      rec.recordType === 'PACKING_VOUCHER'
                                        ? 'bg-purple-100 text-purple-800'
                                        : 'bg-blue-100 text-blue-800'
                                    }`}
                                  >
                                    {rec.recordType === 'PACKING_VOUCHER' ? 'Packing Voucher' : 'Prod Batch'}
                                  </span>
                                  <span className="font-mono font-black text-xs text-slate-900">{rec.batchNo}</span>
                                  <span className="font-mono text-[11px] text-slate-500">· {rec.voucherNo}</span>
                                </div>
                                <div className="text-xs font-bold text-slate-800 truncate mt-0.5">
                                  {rec.finishedProduct}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="font-mono font-black text-xs text-slate-900">
                                  {fmtInt(rec.targetUnits)} {rec.targetUom}
                                </div>
                                <div className="text-[10px] text-slate-500">{rec.date || 'Active'}</div>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Lookup Voucher</span>
                </button>
              </div>
            </form>

            {/* Auto-Populated Metadata Strip for Selected Voucher */}
            {selectedRefRecord ? (
              <div
                className={`p-3.5 rounded-xl bg-white border shadow-2xs space-y-2.5 ${
                  matchedKitExact ? 'border-blue-200' : 'border-amber-300'
                }`}
              >
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">Brand</div>
                    <div className="font-black text-slate-900">
                      {matchedKitExact && activeKit.brand ? activeKit.brand : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">Category</div>
                    <div className="font-bold text-slate-800">
                      {matchedKitExact && activeKit.id ? deriveCategoryFromKit(activeKit) : '—'}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      Product Name &amp; Linked Studio Kit
                    </div>
                    <div className="font-black text-slate-900 truncate">{selectedRefRecord.finishedProduct}</div>
                    {matchedKitExact && activeKit.id ? (
                      <div className="text-[10px] text-blue-700 font-mono font-bold truncate">
                        Kit: {activeKit.id} ({activeKit.product})
                      </div>
                    ) : (
                      <div className="text-[10px] text-amber-700 font-bold">
                        No exact Packaging Journal Studio Kit matched
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">Target Batch Output</div>
                    {matchedKitExact && activeKit.id ? (
                      <>
                        <div className="font-mono font-black text-blue-800 text-sm">
                          {fmtDec(calculation.batchKg, 1)} KG
                        </div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {fmtInt(calculation.targetUnits)} Units • {fmtInt(calculation.totalCartons)} Boxes
                        </div>
                      </>
                    ) : (
                      <div className="font-mono font-black text-slate-800 text-sm">
                        {fmtInt(selectedRefRecord.targetUnits)} {selectedRefRecord.targetUom}
                      </div>
                    )}
                  </div>
                </div>

                {!matchedKitExact && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 flex items-center gap-2 text-xs text-amber-950">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="font-semibold">
                      No exact Packaging Journal Studio Kit name matched &ldquo;{selectedRefRecord.finishedProduct}&rdquo;. Side-by-Side Reconciliation is unavailable until an exact matching kit is defined in <strong>Packaging Journal Studio</strong>.
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-white border border-dashed border-slate-300 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <div>
                  Select an active <strong>Production Batch Number</strong> or <strong>Packing Voucher Number</strong> above to auto-populate brand, SKU, batch KG, and reconcile against the Production Planner&apos;s voucher specs — or switch to{' '}
                  <button
                    type="button"
                    onClick={() => setInputMode('MANUAL')}
                    className="font-black text-emerald-700 hover:underline cursor-pointer"
                  >
                    Mode B: Manual Calculator
                  </button>{' '}
                  for instant simulation.
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Mode B: Manual Entry & Simulation Calculator */
          <div className="p-5 bg-emerald-50/35 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
                  <span>1. Brand</span>
                  <span className="font-mono text-[9px] text-slate-400">{brandOptions.length} Brands</span>
                </label>
                <select
                  value={selectedBrand}
                  onChange={(e) => handleManualBrandChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold text-slate-900"
                >
                  <option value="ALL">All Brands ({manualCatalogEntries.length} SKUs)</option>
                  {brandOptions.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.value} ({b.count})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
                  <span>2. Category / Segment</span>
                  <span className="font-mono text-[9px] text-slate-400">{categoryOptions.length} Types</span>
                </label>
                <select
                  value={selectedCategory}
                  onChange={(e) => handleManualCategoryChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold text-slate-900"
                >
                  <option value="ALL">
                    All Categories ({categoryOptions.reduce((sum, c) => sum + c.count, 0)} SKUs)
                  </option>
                  {categoryOptions.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.value} ({c.count})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
                  <span>3. Product Name &amp; SKU Variant</span>
                  <span className="font-mono text-[9px] text-emerald-700">{skuOptions.length} SKUs</span>
                </label>
                <select
                  value={activeKit.id || ''}
                  onChange={(e) => handleManualSkuChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold text-slate-900"
                >
                  {skuOptions.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k._source === 'STUDIO_KIT' ? '★ ' : ''}[{k.brand}] {k.product} ({k.packSize} {k.packUnit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] font-black uppercase tracking-wider text-emerald-800 mb-1">
                  4. Batch Qty (KG) *
                </label>
                <input
                  type="number"
                  min="1"
                  step="50"
                  value={batchQtyKg}
                  onChange={(e) => setBatchQtyKg(Math.max(1, Number(e.target.value || 0)))}
                  className="w-full rounded-xl border border-emerald-400 bg-white px-3 py-2 text-sm font-mono font-black text-emerald-950 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase text-slate-500">Quick Batch KG:</span>
                {[200, 500, 1000, 1200, 2000, 5000].map((kg) => (
                  <button
                    key={kg}
                    type="button"
                    onClick={() => setBatchQtyKg(kg)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                      Number(batchQtyKg) === kg
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                    }`}
                  >
                    {fmtInt(kg)} KG
                  </button>
                ))}
              </div>
              <div className="text-xs font-mono font-bold text-slate-600">
                Pack: {activeKit.packSize || 1} {activeKit.packUnit || 'L'} • Density: {activeKit.density || 1} kg/L →{' '}
                <strong className="text-slate-900">{fmtInt(calculation.targetUnits)} Retail Units</strong>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================
            MASTER INTEGRATION BRIDGE STRIP (STUDIO KIT + UNIT WEIGHT + STICKER ENGINE)
           =================================================================== */}
        <div className="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-800 inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#1D4ED8]" />
              <span>Studio Kit: {activeKit.id || '—'}</span>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-[11px] font-bold text-indigo-900 inline-flex items-center gap-1.5">
              <Weight className="w-3.5 h-3.5 text-indigo-600" />
              <span>
                Unit Weight Master: {calculation.rows.length - calculation.uncalibratedCount}/{calculation.rows.length} Calibrated
              </span>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-800">
              Buffers: +{calculation.dmgPct}% Dmg / +{calculation.smpPct}% QC
            </span>
          </div>

          {/* Single & Combo Sticker Section Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black uppercase text-slate-500 inline-flex items-center gap-1">
              <Tag className="w-3 h-3 text-purple-600" />
              <span>Sticker / Pack Policy:</span>
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-[10px] font-black bg-slate-50">
              {[
                { id: 'KIT_DEFAULT', label: `Kit Default (${activeKit.isComboSKU ? 'Combo' : 'Single'})` },
                { id: 'SINGLE', label: 'Single-Unit' },
                { id: 'COMBO', label: `Combo ${activeKit.comboBundleSize || 2}× Pack` }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPackConfigMode(opt.id)}
                  className={`px-2.5 py-1 cursor-pointer transition ${
                    packConfigMode === opt.id
                      ? opt.id === 'COMBO'
                        ? 'bg-purple-700 text-white'
                        : 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {onOpenStickerModal && (
              <button
                type="button"
                onClick={onOpenStickerModal}
                className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 text-[10px] font-black cursor-pointer"
              >
                Sticker Master
              </button>
            )}
          </div>
        </div>

        {/* Phenyle Multi-Flavour Drum Chips (when Phenyle SKU is active) */}
        {calculation.isPhenyle && (
          <div className="px-5 py-2.5 bg-emerald-50/40 border-t border-emerald-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-emerald-950">
              {phenyleBrandKey} Phenyle Multi-Flavour Sticker Split (Active Flavours):
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {phenyleVariants.map((v) => {
                const isOn = activeFlavourCodes.includes(v.fragranceCode);
                return (
                  <button
                    key={v.fragranceCode}
                    type="button"
                    onClick={() =>
                      setActiveFlavourCodes((prev) => {
                        const exists = prev.includes(v.fragranceCode);
                        if (exists) return prev.length > 1 ? prev.filter((c) => c !== v.fragranceCode) : prev;
                        return [...prev, v.fragranceCode];
                      })
                    }
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border inline-flex items-center gap-1 cursor-pointer transition ${
                      isOn
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: v.colorHex }} />
                    <span>{v.variant}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          SECTION 2: EXECUTIVE KPI SUMMARY STRIP
         ===================================================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
            Batch Output Target
          </div>
          <div className="text-xl font-black font-mono text-slate-900 mt-1">
            {fmtInt(calculation.targetUnits)}{' '}
            <span className="text-xs font-bold text-slate-500">NOS</span>
          </div>
          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
            {fmtDec(calculation.batchKg, 1)} KG • {fmtInt(calculation.totalCartons)} Master Boxes
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-2xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
            Total Packaging Weight (KG)
          </div>
          <div className="text-xl font-black font-mono text-indigo-950 mt-1">
            {calculation.totalWeightKg.toFixed(3)}{' '}
            <span className="text-xs font-bold text-indigo-600">KG</span>
          </div>
          <div className="text-[11px] font-mono text-indigo-700 mt-0.5">
            Unit Tare: {calculation.unitTareGrams} g / retail unit
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-blue-200 p-4 shadow-2xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-blue-700">
            Hybrid Dispensing Split
          </div>
          <div className="text-xl font-black font-mono text-blue-950 mt-1">
            {calculation.kgIssuedCount}{' '}
            <span className="text-xs font-bold text-blue-600">KG-Scaled</span>{' '}
            <span className="text-slate-300">/</span> {calculation.nosIssuedCount}{' '}
            <span className="text-xs font-bold text-slate-600">NOS-Count</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {calculation.rows.length} total mapped BOM materials
          </div>
        </div>

        <div
          className={`rounded-2xl border p-4 shadow-2xs ${
            calculation.shortageCount === 0
              ? 'bg-emerald-50/70 border-emerald-200'
              : 'bg-rose-50/80 border-rose-200'
          }`}
        >
          <div
            className={`text-[10px] font-black uppercase tracking-wider ${
              calculation.shortageCount === 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            Packing Godown Stock Status
          </div>
          <div
            className={`text-xl font-black mt-1 ${
              calculation.shortageCount === 0 ? 'text-emerald-900' : 'text-rose-900'
            }`}
          >
            {calculation.shortageCount === 0
              ? '100% Ready'
              : `${calculation.shortageCount} Shortage${calculation.shortageCount > 1 ? 's' : ''}`}
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            {calculation.shortageCount === 0
              ? 'All layers sufficient for batch'
              : 'Flagged below with replenish action'}
          </div>
        </div>
      </div>

      {/* =====================================================================
          SECTION 3: CATEGORIZED PACKAGING MATERIAL BREAKDOWN TABLE (NOS & KG)
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-blue-400" />
            <h3 className="text-xs sm:text-sm font-black tracking-wide">
              Categorized Packaging Material Requirements — Dual NOS &amp; KG Engine
            </h3>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-300">
            <span>{activeKit.product || 'Select SKU'}</span>
            <span className="px-2 py-0.5 rounded bg-white/10 text-emerald-300 font-bold">
              {fmtInt(calculation.targetUnits)} Units
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Component Name &amp; Packaging Layer</th>
                <th className="py-3 px-3">Base Ratio &amp; Buffer (%)</th>
                <th className="py-3 px-3 text-right">Required Qty (NOS)</th>
                <th className="py-3 px-3 text-right">Required Weight (KG)</th>
                <th className="py-3 px-4 text-right">Packing Godown Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {groupedLayers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500 text-xs">
                    {isUnmatchedVoucher && selectedRefRecord ? (
                      <span>
                        No exact Packaging Journal Studio Kit name matched{' '}
                        <strong className="text-slate-800">&ldquo;{selectedRefRecord.finishedProduct}&rdquo;</strong>. No substitute kit was loaded.
                      </span>
                    ) : (
                      <span>
                        No BOM components mapped for this SKU. Configure it in <strong>Packaging Journal Studio</strong>.
                      </span>
                    )}
                  </td>
                </tr>
              ) : (
                groupedLayers.map((group) => (
                  <React.Fragment key={group.key}>
                    <tr className="bg-slate-100/80 border-y border-slate-200">
                      <td colSpan={5} className="py-2 px-4 text-[11px] font-black uppercase tracking-wider text-slate-700">
                        {group.meta.sectionTitle} ({group.rows.length})
                      </td>
                    </tr>
                    {group.rows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-md border text-[9px] font-black uppercase ${group.meta.pill}`}>
                              {group.meta.label}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                row.dispenseBasis === 'KG'
                                  ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}
                            >
                              {row.dispenseBasis === 'KG' ? 'Weight-Issued (KG)' : 'Count-Issued (NOS)'}
                            </span>
                            {row.fragranceVariant && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-100 text-[9px] font-bold text-slate-700">
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: row.fragranceColor || '#10B981' }}
                                />
                                {row.fragranceVariant}
                              </span>
                            )}
                          </div>
                          <div className="font-extrabold text-slate-900 mt-1">{row.skuName}</div>
                          <div className="text-[10px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                            <span>{row.role}</span>
                            <span className="font-mono text-indigo-700 font-semibold">
                              • {row.unitWeightGrams > 0 ? `${row.unitWeightGrams} g/pc` : 'No unit weight'}
                            </span>
                            {!row.calibrated && onOpenWeightDrawer && (
                              <button
                                type="button"
                                onClick={() => onOpenWeightDrawer(row.skuName, true)}
                                className="text-[10px] font-black text-blue-700 hover:underline cursor-pointer"
                              >
                                Calibrate Weight
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top">
                          <div className="font-mono font-bold text-slate-900">{row.ratioLabel}</div>
                          <div className="text-[10px] text-rose-700 font-semibold mt-0.5">
                            {row.applyBuffer ? `+${row.bufferPct}% Buffer` : '0% (Exact)'}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono align-top whitespace-nowrap">
                          <div className="text-sm font-black text-slate-900">
                            {fmtInt(row.totalNos)} <span className="text-[10px] text-slate-500 font-bold">NOS</span>
                          </div>
                          <div className="text-[10px] text-slate-500">
                            Base {fmtInt(row.baseNos)} + {fmtInt(row.bufferNos)} buf
                          </div>
                          {row.sheetsNeeded && (
                            <div className="text-[10px] text-emerald-700 font-bold">
                              ≈ {fmtInt(row.sheetsNeeded)} Sheets
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono align-top whitespace-nowrap">
                          <div className="text-sm font-black text-indigo-900">
                            {row.requiredKg.toFixed(3)}{' '}
                            <span className="text-[10px] text-indigo-600 font-bold">KG</span>
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {row.unitWeightGrams > 0
                              ? `${row.unitWeightGrams}g × ${fmtInt(row.totalNos)}`
                              : 'Set Unit Wt'}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right align-top whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-800">
                            {fmtDec(row.stockRaw, isKgUom(row.stockUom) ? 2 : 0)} {row.stockUom}
                          </div>
                          {row.isShort ? (
                            <div className="mt-1 flex flex-col items-end gap-1">
                              <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black">
                                ⚠ Short {isKgUom(row.stockUom) ? `${row.shortKg.toFixed(2)} KG` : `${fmtInt(row.shortNos)} NOS`}
                              </span>
                              {onReplenishStock && (
                                <button
                                  type="button"
                                  onClick={() => onReplenishStock(row.skuName, 'in')}
                                  className="text-[10px] font-black text-blue-700 hover:underline cursor-pointer inline-flex items-center gap-0.5"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Inward Stock</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              ✓ Sufficient
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* =====================================================================
          SECTION 4 (MODE A ONLY): PLANNER VOUCHER vs SYSTEM BOM RECONCILIATION & FINALIZATION
          (Hidden when no exact Packaging Journal Studio Kit matches)
         ===================================================================== */}
      {inputMode === 'VOUCHER' && selectedRefRecord && matchedKitExact && activeKit?.id && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden space-y-0">
          <div className="px-5 py-3.5 bg-gradient-to-r from-slate-800 to-[#0F3460] text-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-emerald-300" />
              <h3 className="text-xs sm:text-sm font-black">
                Side-by-Side Reconciliation — Production Planner Voucher ({selectedRefRecord.voucherNo}) vs. System BOM
              </h3>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-black">
              {reconciliation.varianceCount === 0 ? (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
                  ✓ 0 Variances
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/25 text-amber-200 border border-amber-400/50">
                  ⚠ {reconciliation.varianceCount} Variance(s)
                </span>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                  <th className="py-2.5 px-4">Packaging Material</th>
                  <th className="py-2.5 px-3 text-right">Planner Issued Voucher Spec</th>
                  <th className="py-2.5 px-3 text-right">System BOM (NOS)</th>
                  <th className="py-2.5 px-3 text-right">System BOM (KG)</th>
                  <th className="py-2.5 px-4 text-right">Reconciliation Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reconciliation.rows.map((rr) => (
                  <tr key={rr.id} className={rr.hasVariance ? 'bg-amber-50/40' : 'hover:bg-slate-50/70'}>
                    <td className="py-2.5 px-4">
                      <div className="font-extrabold text-slate-900">{rr.skuName}</div>
                      {rr.plannerHasExtra && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[9px] font-black">
                          Includes Extra Issued
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                      {rr.plannerQty !== null ? (
                        <div>
                          <span className="font-black text-slate-900">
                            {fmtDec(rr.plannerQty, isKgUom(rr.plannerUom) ? 2 : 0)} {rr.plannerUom}
                          </span>
                          {rr.plannerEquivKg !== null && !isKgUom(rr.plannerUom) && (
                            <div className="text-[10px] text-slate-400">≈ {rr.plannerEquivKg} KG</div>
                          )}
                          {rr.plannerEquivNos !== null && isKgUom(rr.plannerUom) && (
                            <div className="text-[10px] text-slate-400">≈ {fmtInt(rr.plannerEquivNos)} NOS</div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Not specified</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                      {fmtInt(rr.bomNos)} NOS
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-black text-indigo-900 whitespace-nowrap">
                      {rr.bomKg.toFixed(3)} KG
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                          rr.hasVariance
                            ? 'bg-amber-50 text-amber-900 border-amber-300'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {rr.hasVariance ? `⚠ ${rr.statusLabel}` : `✓ ${rr.statusLabel}`}
                      </span>
                      {rr.diffText !== '—' && (
                        <div className="text-[10px] font-mono text-slate-500 mt-0.5">{rr.diffText}</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Validation Gate & Authorized Finalize Bar */}
          <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3">
            {hasGateBlocker && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-black text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Validation Gate Active —{' '}
                    {reconciliation.varianceCount > 0 && `${reconciliation.varianceCount} Voucher/BOM variance(s)`}
                    {reconciliation.varianceCount > 0 && calculation.shortageCount > 0 && ' & '}
                    {calculation.shortageCount > 0 && `${calculation.shortageCount} Godown stock shortage(s)`} detected.
                  </span>
                </div>
                {isAuthorizedForOverride ? (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={overrideAuthorized}
                          onChange={(e) => setOverrideAuthorized(e.target.checked)}
                          className="rounded text-amber-700"
                        />
                        <span>Apply Authorized Override ({currentUser?.role_title || 'Packing Manager'})</span>
                      </label>
                      {calculation.shortageCount > 0 && (
                        // The zero-stock floor cannot be overridden by any role: it is enforced by
                        // the database itself. A shortage is cleared by recording the missing
                        // receipt as an Inward entry, not by issuing stock the godown does not hold.
                        <span className="inline-flex items-center gap-1.5 font-bold text-rose-800">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {calculation.shortageCount} item{calculation.shortageCount === 1 ? '' : 's'} short — stock
                            cannot go below 0. Post the missing Inward receipt first.
                          </span>
                        </span>
                      )}
                    </div>
                    {overrideAuthorized && (
                      <input
                        type="text"
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        placeholder="Enter mandatory audit reason for override (min 3 chars)..."
                        className="w-full rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900"
                      />
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-900">
                    Only <strong>Super Admin</strong>, <strong>Admin</strong>, or <strong>Packing Materials Manager</strong> can authorize a variance or stock shortage override.
                  </p>
                )}
              </div>
            )}

            {lastFinalizedTrace && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
                <div className="flex items-center gap-2 font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Allocation Finalized at {lastFinalizedTrace.timestamp} — Batch{' '}
                    <strong className="font-mono">{lastFinalizedTrace.batchNo}</strong> (Voucher{' '}
                    <strong className="font-mono">{lastFinalizedTrace.voucherNo}</strong>) •{' '}
                    {fmtInt(lastFinalizedTrace.units)} units • {lastFinalizedTrace.weightKg.toFixed(2)} KG
                  </span>
                </div>
                {lastFinalizedTrace.overrideApplied && (
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-black text-[10px]">
                    Authorized Override Logged
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] text-slate-600">
                Audit Traceability: Links directly to Batch{' '}
                <strong className="font-mono text-slate-900">{selectedRefRecord.batchNo}</strong> &amp; Voucher{' '}
                <strong className="font-mono text-slate-900">{selectedRefRecord.voucherNo}</strong> in Packing Godown Daybook.
              </div>
              <button
                type="button"
                disabled={!canFinalizeAllocation || isFinalizing}
                onClick={handleFinalizeAllocation}
                className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 disabled:cursor-not-allowed text-white text-xs font-black inline-flex items-center gap-2 shadow-sm cursor-pointer transition"
              >
                {canFinalizeAllocation ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{isFinalizing ? 'Finalizing Allocation…' : 'Finalize & Issue Batch Allocation'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
