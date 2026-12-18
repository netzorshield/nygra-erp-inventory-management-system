import React, { useState, useMemo, useEffect } from 'react';
import {
  Layers,
  Plus,
  Search,
  Edit3,
  Trash2,
  Copy,
  CheckCircle2,
  AlertTriangle,
  FlaskConical,
  Package,
  Factory,
  Sparkles,
  Zap,
  Save,
  X,
  ArrowRight,
  Play,
  Building2,
  Calculator,
  TrendingUp,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Lock,
  ExternalLink
} from 'lucide-react';
import { isSuperAdminUser } from './SystemLogsView.jsx';
import {
  computeCanonicalInventory,
  evaluateMasterProfileBom,
  buildErpSmartGraph,
  normalizeChemBomLine,
  normalizePackBomLine,
  parseJsonArraySafe,
  normKey
} from '../utils/erpSmartEngine.js';
import { apiFetch, apiUrl } from '../utils/apiClient.js';
import { NEGATIVE_STOCK_ERROR } from '../utils/stockValidation.js';
import { DynamicCustomFields, useFormRules } from '../context/SystemConfigContext.jsx';

const PRODUCT_FAMILIES = [
  'Disinfectant Phenyle',
  'Dishwash Gel',
  'Liquid Detergent',
  'Detergent Powder',
  'Toilet Cleaner',
  'Floor Cleaner',
  'Glass Cleaner',
  'Hand Wash',
  'Fabric Conditioner',
  'Surface Sanitizer',
  'Institutional Bulk',
  'General Cleaning'
];

const PACKING_CATEGORIES = [
  'Bottle',
  'Outer Cap',
  'Inner Plug',
  'Sticker',
  'Combo Sticker',
  'Shrink Sleeve',
  'Outer Box',
  'Pouch / Sack'
];

const fmtNum = (n, decimals = 0) =>
  Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });

const fmtCurrency = (n) =>
  `₹${Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

export default function BrandAndProductMasterView({
  productMasterProfiles = [],
  fgBrands = [],
  fgCatalog = [],
  chemicalCatalog = [],
  packingCatalog = [],
  productionFormulas = [],
  productionBatchesV2 = [],
  godownOps = [],
  currentUser = {},
  onRefresh,
  onNavigateNav,
  focusContext = null,
  onClearFocus = null
}) {
  const isSuperAdmin = isSuperAdminUser(currentUser);
  const [activeTab, setActiveTab] = useState('catalog'); // 'catalog' | 'brands' | 'costing'
  const [searchQuery, setSearchQuery] = useState('');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [familyFilter, setFamilyFilter] = useState('ALL');
  const [readinessFilter, setReadinessFilter] = useState('ALL'); // 'ALL' | 'READY' | 'SHORT' | 'NO_BOM'
  const [banner, setBanner] = useState(null); // { type: 'ok' | 'err', text: string, actionLabel?: string, onAction?: () => void }
  const [saving, setSaving] = useState(false);

  // Handle cross-module deep-link focus (e.g. from Production & Formulas, Chemicals, or Packing)
  useEffect(() => {
    if (!focusContext) return;
    if (focusContext.productName) {
      setActiveTab('catalog');
      setBrandFilter('ALL');
      setFamilyFilter('ALL');
      setReadinessFilter('ALL');
      setSearchQuery(focusContext.productName);
    }
    if (onClearFocus) onClearFocus();
  }, [focusContext]);

  // Brand creation / edit modal state
  const [brandModal, setBrandModal] = useState({
    open: false,
    isEdit: false,
    id: null,
    code: '',
    name: '',
    description: ''
  });

  // Full-screen Master Product Profile Editor state
  const [editorModal, setEditorModal] = useState({
    open: false,
    isEdit: false,
    id: null,
    sku_code: '',
    product_name: '',
    brand_code: 'NYGRA',
    product_family: 'Disinfectant Phenyle',
    pack_size: 1,
    pack_unit: 'L',
    density: 1.02,
    standard_batch_size: 1000,
    min_batch_size: 500,
    max_batch_size: 5000,
    units_per_carton: 12,
    damage_buffer_pct: 2,
    sample_buffer_pct: 1,
    linked_formula_id: '',
    chemical_bom: [],
    packing_bom: [],
    unit_mrp: 185,
    status: 'Active',
    notes: '',
    simBatchVol: 1000
  });

  // Seamless "Pick & Issue Production Run" modal state
  const [issueModal, setIssueModal] = useState({
    open: false,
    profile: null,
    batchVolume: 1000,
    batchRef: '',
    damagePct: 2,
    samplePct: 1,
    selectedChemKeys: {},
    selectedPackKeys: {}
  });

  const showNotice = (type, text, action = null) => {
    setBanner({ type, text, ...(action || {}) });
    setTimeout(() => setBanner(null), 6500);
  };

  // =========================================================================
  // CANONICAL LIVE INVENTORY & CROSS-MODULE GRAPH (IDENTICAL TO ALL 4 MODULES)
  // =========================================================================
  const inventory = useMemo(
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
        inventory
      }),
    [productMasterProfiles, productionFormulas, productionBatchesV2, inventory]
  );

  // Calculate exact BOM requirements & live readiness using canonical shared engine
  const evaluateProfileForBatch = (profile, customVol = null, customDmg = null, customSmp = null) =>
    evaluateMasterProfileBom(profile, inventory, customVol, customDmg, customSmp);

  // Enriched profiles for table, cross-links & KPIs
  const enrichedProfiles = useMemo(() => {
    return (productMasterProfiles || []).map((p) => {
      const linkedFormula =
        (p.linked_formula_id && smartGraph.formulaById.get(p.linked_formula_id)) ||
        smartGraph.formulaByProductNorm.get(normKey(p.product_name)) ||
        null;
      const activeBatches = (productionBatchesV2 || []).filter(
        (b) => Number(b.stage_index || 1) < 5 && normKey(b.product_name) === normKey(p.product_name)
      );
      return {
        ...p,
        linkedFormula,
        activeBatches,
        evalStd: evaluateProfileForBatch(p)
      };
    });
  }, [productMasterProfiles, smartGraph, productionBatchesV2, inventory]);

  const kpis = useMemo(() => {
    const totalProfiles = enrichedProfiles.length;
    const bomLinked = enrichedProfiles.filter((p) => p.evalStd.hasBom).length;
    const prodReady = enrichedProfiles.filter((p) => p.evalStd.isReady).length;
    const avgMargin =
      totalProfiles > 0
        ? +(
            enrichedProfiles.reduce((s, p) => s + (p.evalStd.marginPct || 0), 0) / totalProfiles
          ).toFixed(1)
        : 0;
    return {
      brandsCount: (fgBrands || []).length,
      totalProfiles,
      bomLinked,
      bomLinkedPct: totalProfiles > 0 ? Math.round((bomLinked / totalProfiles) * 100) : 0,
      prodReady,
      avgMargin
    };
  }, [enrichedProfiles, fgBrands]);

  const resetAllFilters = () => {
    setBrandFilter('ALL');
    setFamilyFilter('ALL');
    setReadinessFilter('ALL');
    setSearchQuery('');
  };

  const handleBrandFilterChange = (nextVal) => {
    const normalized = String(nextVal || 'ALL').trim().toUpperCase();
    if (!normalized || normalized === 'ALL' || normalized === 'ALL BRANDS') {
      setBrandFilter('ALL');
      return;
    }
    setBrandFilter(normalized);
  };

  const handleFamilyFilterChange = (nextVal) => {
    const trimmed = String(nextVal || 'ALL').trim();
    if (!trimmed || trimmed.toUpperCase() === 'ALL' || trimmed.toLowerCase() === 'all product families') {
      setFamilyFilter('ALL');
      return;
    }
    setFamilyFilter(trimmed);
  };

  const brandFilterOptions = useMemo(() => {
    const countMap = new Map();
    enrichedProfiles.forEach((p) => {
      const code = String(p.brand_code || '').trim().toUpperCase();
      if (code) countMap.set(code, (countMap.get(code) || 0) + 1);
    });

    const seen = new Set();
    const list = [];
    (fgBrands || []).forEach((b) => {
      const code = String(b.code || '').trim().toUpperCase();
      if (!code || seen.has(code)) return;
      seen.add(code);
      list.push({
        id: b.id || code,
        code,
        name: b.name || code,
        count: countMap.get(code) || 0
      });
    });

    // Include any brand codes present on master profiles that might not yet be in fgBrands
    countMap.forEach((cnt, code) => {
      if (!seen.has(code)) {
        seen.add(code);
        list.push({ id: code, code, name: code, count: cnt });
      }
    });

    return list;
  }, [fgBrands, enrichedProfiles]);

  const catalogFamilyOptions = useMemo(() => {
    const countMap = new Map();
    enrichedProfiles.forEach((p) => {
      const fam = String(p.product_family || '').trim();
      if (fam) countMap.set(fam, (countMap.get(fam) || 0) + 1);
    });
    return Array.from(countMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [enrichedProfiles]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rawBrand = String(brandFilter || 'ALL').trim().toLowerCase();
    const rawFamily = String(familyFilter || 'ALL').trim().toLowerCase();
    const rawReadiness = String(readinessFilter || 'ALL').trim().toUpperCase();

    const isAllBrands = !rawBrand || rawBrand === 'all' || rawBrand === 'all brands';
    const isAllFamilies = !rawFamily || rawFamily === 'all' || rawFamily === 'all product families';

    return enrichedProfiles.filter((p) => {
      const pBrand = String(p.brand_code || '').trim().toLowerCase();
      const pFamily = String(p.product_family || '').trim().toLowerCase();

      if (!isAllBrands && pBrand !== rawBrand) return false;
      if (!isAllFamilies && pFamily !== rawFamily) return false;
      if (rawReadiness === 'READY' && !p.evalStd.isReady) return false;
      if (rawReadiness === 'SHORT' && p.evalStd.shortages.length === 0) return false;
      if (rawReadiness === 'NO_BOM' && p.evalStd.hasBom) return false;
      if (q) {
        const hay = `${p.product_name || ''} ${p.sku_code || ''} ${p.brand_code || ''} ${p.product_family || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedProfiles, searchQuery, brandFilter, familyFilter, readinessFilter]);

  const hasActiveFilters =
    brandFilter !== 'ALL' ||
    familyFilter !== 'ALL' ||
    readinessFilter !== 'ALL' ||
    searchQuery.trim().length > 0;

  const uniqueFamilies = useMemo(() => {
    const s = new Set(PRODUCT_FAMILIES);
    (productMasterProfiles || []).forEach((p) => {
      const fam = String(p.product_family || '').trim();
      if (fam) s.add(fam);
    });
    return Array.from(s);
  }, [productMasterProfiles]);

  // =========================================================================
  // EDITOR MODAL HANDLERS
  // =========================================================================

  const openEditProfileModal = (profile, cloneMode = false) => {
    setEditorModal({
      open: true,
      isEdit: !cloneMode,
      id: cloneMode ? null : profile.id,
      updated_at: cloneMode ? '' : profile.updated_at || '',
      sku_code: cloneMode ? `${profile.sku_code}-COPY` : profile.sku_code,
      product_name: cloneMode ? `${profile.product_name} (Variant Copy)` : profile.product_name,
      brand_code: profile.brand_code || 'NYGRA',
      product_family: profile.product_family || 'Disinfectant Phenyle',
      pack_size: Number(profile.pack_size || 1),
      pack_unit: profile.pack_unit || 'L',
      density: Number(profile.density || 1.02),
      standard_batch_size: Number(profile.standard_batch_size || 1000),
      min_batch_size: Number(profile.min_batch_size || 500),
      max_batch_size: Number(profile.max_batch_size || 5000),
      units_per_carton: Number(profile.units_per_carton || 12),
      damage_buffer_pct: Number(profile.damage_buffer_pct ?? 2),
      sample_buffer_pct: Number(profile.sample_buffer_pct ?? 1),
      linked_formula_id: profile.linked_formula_id || '',
      chemical_bom: Array.isArray(profile.chemical_bom) ? [...profile.chemical_bom] : [],
      packing_bom: Array.isArray(profile.packing_bom) ? [...profile.packing_bom] : [],
      unit_mrp: Number(profile.unit_mrp || 180),
      status: profile.status || 'Active',
      notes: profile.notes || '',
      custom_fields: profile.custom_fields && typeof profile.custom_fields === 'object' ? { ...profile.custom_fields } : {},
      simBatchVol: Number(profile.standard_batch_size || 1000)
    });
  };

  // Auto-pull Chemical + Packing BOM from an existing Production Formula (Canonical Normalized)
  const handlePullFromFormula = (formulaId) => {
    if (!formulaId) {
      setEditorModal((p) => ({ ...p, linked_formula_id: '' }));
      return;
    }
    const f = (productionFormulas || []).find((x) => x.id === formulaId);
    if (!f) return;
    const baseBatch = Math.max(1, Number(f.base_batch_qty || editorModal.standard_batch_size || 1000));
    const pSize = Math.max(0.05, Number(editorModal.pack_size || 1));
    const estUnits = Math.max(1, Math.ceil(baseBatch / pSize));
    const pulledChem = parseJsonArraySafe(f.chemical_ingredients_json)
      .map((ing) => normalizeChemBomLine(ing, inventory))
      .filter(Boolean);
    const pulledPack = parseJsonArraySafe(f.packing_materials_json)
      .map((pm) => normalizePackBomLine(pm, inventory, estUnits, editorModal.units_per_carton || 12))
      .filter(Boolean);

    setEditorModal((p) => ({
      ...p,
      linked_formula_id: formulaId,
      standard_batch_size: baseBatch,
      simBatchVol: baseBatch,
      chemical_bom: pulledChem.length > 0 ? pulledChem : p.chemical_bom,
      packing_bom: pulledPack.length > 0 ? pulledPack : p.packing_bom
    }));
  };

  // Smart Auto-Populate Packing Kit from Live Canonical Packing Catalog
  const handleAutoPopulatePackingKit = () => {
    const brandU = String(editorModal.brand_code || '').toUpperCase();
    const famL = String(editorModal.product_family || '').toLowerCase();
    const sz = Number(editorModal.pack_size || 1);
    const bottles = inventory.packList.filter((i) => i.category === 'Bottles');
    const boxes = inventory.packList.filter((i) => i.category === 'Outer Boxes');
    const stickers = inventory.packList.filter((i) => i.category === 'Stickers');

    let bottle = bottles[0];
    if (sz >= 4.5 && brandU.includes('SHILAH')) {
      bottle = bottles.find((b) => b.name.toLowerCase().includes('iris')) || bottle;
    } else if (sz >= 4.5 && brandU.includes('NYGRA')) {
      bottle = bottles.find((b) => b.name.toLowerCase().includes('mario')) || bottle;
    } else if (sz >= 0.9 && sz <= 1.2) {
      bottle = bottles.find((b) => b.name.toLowerCase().includes('1 ltr') || b.name.toLowerCase().includes('1000')) || bottle;
    }

    const sticker =
      stickers.find((s) => s.name.toLowerCase().includes(brandU.toLowerCase().split(' ')[0])) || stickers[0];
    const box =
      boxes.find((b) => famL.includes('phenyl') && b.name.toLowerCase().includes('phenyl')) || boxes[0];

    const suggested = [];
    if (bottle) {
      suggested.push({ category: 'Bottle', material: bottle.name, ratioPerUnit: 1, sharePct: 100, uom: 'NOS', unitCost: bottle.unitPrice });
    }
    if (sz < 4.5) {
      const isDish = famL.includes('dish');
      const capName = isDish ? '28 MM Pull Push Cap Yellow' : '28 MM PCO Long Neck Cap';
      suggested.push({
        category: 'Outer Cap',
        material: capName,
        ratioPerUnit: 1,
        sharePct: 100,
        uom: 'NOS',
        unitCost: inventory.getPackPrice(capName)
      });
      if (!isDish) {
        suggested.push({
          category: 'Inner Plug',
          material: '28 MM Inner Cap',
          ratioPerUnit: 1,
          sharePct: 100,
          uom: 'NOS',
          unitCost: inventory.getPackPrice('28 MM Inner Cap')
        });
      }
    }
    if (sticker) {
      suggested.push({ category: 'Sticker', material: sticker.name, ratioPerUnit: 1, sharePct: 100, uom: 'NOS', unitCost: sticker.unitPrice });
    }
    if (box) {
      suggested.push({ category: 'Outer Box', material: box.name, ratioPerUnit: 1, sharePct: 100, uom: 'NOS', unitCost: box.unitPrice });
    }
    setEditorModal((p) => ({ ...p, packing_bom: suggested }));
  };

  // Field rules and custom fields set in Enterprise Configuration Studio → Dynamic Forms
  const productRules = useFormRules('productMaster');

  const handleSaveMasterProfile = async (e) => {
    e.preventDefault();
    if (!editorModal.product_name.trim()) return;
    const ruleError = productRules.validate(editorModal, editorModal.custom_fields || {});
    if (ruleError) {
      showNotice('err', ruleError);
      return;
    }
    setSaving(true);
    try {
      const url = editorModal.isEdit ? `/api/product-master/${editorModal.id}` : '/api/product-master';
      const method = editorModal.isEdit ? 'PUT' : 'POST';
      const res = await fetch(apiUrl(url), {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-actor-id': currentUser?.id || ''
        },
        body: JSON.stringify({
          sku_code: editorModal.sku_code,
          product_name: editorModal.product_name.trim(),
          brand_code: editorModal.brand_code,
          product_family: editorModal.product_family,
          pack_size: Number(editorModal.pack_size || 1),
          pack_unit: editorModal.pack_unit,
          density: Number(editorModal.density || 1.02),
          standard_batch_size: Number(editorModal.standard_batch_size || 1000),
          min_batch_size: Number(editorModal.min_batch_size || 500),
          max_batch_size: Number(editorModal.max_batch_size || 5000),
          units_per_carton: Number(editorModal.units_per_carton || 0),
          pcs_per_box: Number(editorModal.units_per_carton || 0) > 0 ? Number(editorModal.units_per_carton) : null,
          damage_buffer_pct: Number(editorModal.damage_buffer_pct ?? 2),
          sample_buffer_pct: Number(editorModal.sample_buffer_pct ?? 1),
          linked_formula_id: editorModal.linked_formula_id || '',
          chemical_bom: editorModal.chemical_bom,
          packing_bom: editorModal.packing_bom,
          unit_mrp: Number(editorModal.unit_mrp || 180),
          status: editorModal.status,
          notes: editorModal.notes,
          custom_fields: productRules.withCustomDefaults(editorModal.custom_fields || {}),
          ...(editorModal.isEdit && editorModal.updated_at ? { expected_updated_at: editorModal.updated_at } : {}),
          actor_id: currentUser?.id || '',
          actor_name: currentUser?.full_name || 'Super Admin',
          actor_role: currentUser?.role_title || 'Super Admin'
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to save master product profile.');
      }
      setEditorModal((p) => ({ ...p, open: false }));
      showNotice(
        'ok',
        `Saved "${json.profile.product_name}" (${json.profile.sku_code}) — auto-synced to Main Godown FG & Production Formulas!`
      );
      if (onRefresh) await onRefresh();
    } catch (err) {
      showNotice('err', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProfile = async (profile) => {
    if (!window.confirm(`Delete Master Product Profile "${profile.product_name}" (${profile.sku_code})?`)) return;
    try {
      const res = await fetch(apiUrl(`/api/product-master/${profile.id}`), {
        method: 'DELETE',
        headers: { 'x-actor-id': currentUser?.id || '' }
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Delete failed');
      showNotice('ok', `Deleted profile "${profile.product_name}".`);
      if (onRefresh) await onRefresh();
    } catch (err) {
      showNotice('err', err.message);
    }
  };

  // =========================================================================
  // BRAND MANAGEMENT HANDLERS
  // =========================================================================
  const handleSaveBrand = async (e) => {
    e.preventDefault();
    if (!brandModal.code.trim() || !brandModal.name.trim()) return;
    setSaving(true);
    try {
      const url = brandModal.isEdit ? `/api/fg-brands/${brandModal.id}` : '/api/fg-brands';
      const method = brandModal.isEdit ? 'PUT' : 'POST';
      const res = await fetch(apiUrl(url), {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-actor-id': currentUser?.id || ''
        },
        body: JSON.stringify({
          code: brandModal.code.trim().toUpperCase(),
          name: brandModal.name.trim(),
          description: brandModal.description.trim()
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save brand');
      setBrandModal({ open: false, isEdit: false, id: null, code: '', name: '', description: '' });
      showNotice('ok', `Brand "${brandModal.code.toUpperCase()}" saved across ERP.`);
      if (onRefresh) await onRefresh();
    } catch (err) {
      showNotice('err', err.message);
    } finally {
      setSaving(false);
    }
  };

  // =========================================================================
  // ONE-CLICK PRODUCTION RUN PICK & ISSUE HANDLERS
  // =========================================================================
  const openIssueRunModal = (profile) => {
    const evalData = evaluateProfileForBatch(profile);
    const selChem = {};
    evalData.chemLines.forEach((l) => { selChem[l.key] = true; });
    const selPack = {};
    evalData.packLines.forEach((l) => { selPack[l.key] = true; });
    setIssueModal({
      open: true,
      profile,
      batchVolume: Number(profile.standard_batch_size || 1000),
      batchRef: `RUN-${profile.brand_code.slice(0, 3)}-${Date.now().toString().slice(-5)}`,
      damagePct: Number(profile.damage_buffer_pct ?? 2),
      samplePct: Number(profile.sample_buffer_pct ?? 1),
      selectedChemKeys: selChem,
      selectedPackKeys: selPack
    });
  };

  const handleConfirmIssueRun = async () => {
    if (!issueModal.profile) return;
    const evalRun = evaluateProfileForBatch(
      issueModal.profile,
      issueModal.batchVolume,
      issueModal.damagePct,
      issueModal.samplePct
    );
    const selectedChemEval = evalRun.chemLines.filter((l) => issueModal.selectedChemKeys[l.key] !== false);
    const selectedPackEval = evalRun.packLines.filter((l) => issueModal.selectedPackKeys[l.key] !== false);
    const hasShortfall =
      selectedChemEval.some((l) => Number(l.short || 0) > 1e-6 || (Number(l.reqQty || 0) > 0 && Number(l.avail || 0) <= 0)) ||
      selectedPackEval.some((l) => Number(l.short || 0) > 1e-6 || (Number(l.reqQty || 0) > 0 && Number(l.avail || 0) <= 0));
    if (hasShortfall) {
      showNotice('err', NEGATIVE_STOCK_ERROR);
      return;
    }

    const chemical_lines = selectedChemEval.map((l) => ({ material: l.material, qty: l.reqQty, uom: l.uom, role: l.role }));
    const packing_lines = selectedPackEval.map((l) => ({ material: l.material, qty: l.reqQty, uom: l.uom, category: l.category }));

    if (chemical_lines.length === 0 && packing_lines.length === 0) {
      showNotice('err', 'Please select at least one Chemical or Packing Material line to issue.');
      return;
    }

    setSaving(true);
    try {
      const json = await apiFetch(`/api/product-master/${issueModal.profile.id}/issue-run`, {
        method: 'POST',
        body: {
          batch_ref: issueModal.batchRef,
          batch_volume: issueModal.batchVolume,
          chemical_lines,
          packing_lines,
          actor_id: currentUser?.id || '',
          actor_name: currentUser?.full_name || 'Super Admin',
          actor_role: currentUser?.role_title || 'Super Admin'
        }
      });
      setIssueModal((p) => ({ ...p, open: false }));
      showNotice(
        'ok',
        `Production Run ${json.batch_ref} issued & live 5-stage batch created! Deducted ${json.chem_lines_issued} chemical line(s) & ${json.pack_lines_issued} packing line(s).`,
        onNavigateNav
          ? {
              actionLabel: 'Track Live Batch on Production Floor →',
              onAction: () => onNavigateNav('Production & Formulas', { focusContext: { tab: 'batches' } })
            }
          : null
      );
      if (onRefresh) await onRefresh();
    } catch (err) {
      showNotice('err', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSmartReconcile = async () => {
    setSaving(true);
    try {
      const res = await apiFetch('/api/erp/reconcile-sync', {
        method: 'POST',
        body: { actor_name: currentUser?.full_name || 'Super Admin' }
      });
      if (onRefresh) await onRefresh();
      showNotice(
        'ok',
        `Smart 4-Module Sync Complete: normalized ${res.normalizedFormulas} formulas, created ${res.syncedProfilesFromFormulas} master profiles & linked ${res.syncedFormulasFromProfiles} BOMs with live RM rates!`
      );
    } catch (err) {
      showNotice('err', `Smart sync failed: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  // Live preview for the Editor Modal right pane
  const editorLiveEval = useMemo(() => {
    if (!editorModal.open) return null;
    return evaluateProfileForBatch(
      editorModal,
      editorModal.simBatchVol,
      editorModal.damage_buffer_pct,
      editorModal.sample_buffer_pct
    );
  }, [editorModal, inventory]);

  // Defense-in-depth UI guard (Strictly Super Admin Exclusive — after all hooks)
  if (!isSuperAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center space-y-3 shadow-sm max-w-xl mx-auto mt-10">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-black text-slate-900">Super Admin Access Required</h2>
        <p className="text-xs text-slate-500">
          Brand &amp; Product Master (Relational BOM Hub) is strictly restricted to Super Admin accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Live Feedback Banner */}
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-bold flex flex-wrap items-center justify-between gap-2 shadow-2xs ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-rose-50 border-rose-300 text-rose-950'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </span>
          <div className="flex items-center gap-2">
            {banner.actionLabel && banner.onAction && (
              <button
                type="button"
                onClick={banner.onAction}
                className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-black cursor-pointer"
              >
                {banner.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="font-black ml-2 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* TOP COMMAND HEADER */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] border border-blue-200 text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Layers className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[#1D4ED8] text-[10px] font-black uppercase tracking-wider">
                  RELATIONAL ERP MASTER DATA HUB
                </span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                  Auto-Syncs FG Catalog • Chemical Formulas • Packing BOM
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Brand &amp; Product Master
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-4xl leading-relaxed">
                Define finished product variants, assign brands &amp; product families, set standard batch sizing parameters, and link live Chemical &amp; Packing Bills of Materials for one-click production floor material picking and issuing.
              </p>
            </div>
          </div>

          {isSuperAdmin && onNavigateNav && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={saving}
                onClick={handleSmartReconcile}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${saving ? 'animate-spin' : ''}`} />
                <span>Smart Sync All 4 Modules</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateNav('Production & Formulas', { focusContext: { tab: 'batches' } })}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Factory className="w-3.5 h-3.5" />
                <span>Live Batch Floor ({smartGraph.summary.activeBatchesCount})</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateNav('Catalog Setup')}
                className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Catalog Setup</span>
              </button>
            </div>
          )}
        </div>

        {/* EXECUTIVE KPI STRIP */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Registered Brands</div>
            <div className="text-2xl font-black text-slate-900 mt-1">{kpis.brandsCount}</div>
            <div className="text-[11px] text-slate-500">Active brand portfolios</div>
          </div>
          <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">Master Product Profiles</div>
            <div className="text-2xl font-black text-[#1D4ED8] mt-1">{kpis.totalProfiles}</div>
            <div className="text-[11px] text-blue-700/80">Synced across FG &amp; BOM</div>
          </div>
          <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">BOM Coverage</div>
            <div className="text-2xl font-black text-indigo-900 mt-1">{kpis.bomLinkedPct}%</div>
            <div className="text-[11px] text-indigo-700/80">{kpis.bomLinked} of {kpis.totalProfiles} linked</div>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Production Ready Now</div>
            <div className="text-2xl font-black text-emerald-800 mt-1">{kpis.prodReady}</div>
            <div className="text-[11px] text-emerald-700/80">100% stock available</div>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Avg Gross Margin</div>
            <div className="text-2xl font-black text-amber-900 mt-1">{kpis.avgMargin}%</div>
            <div className="text-[11px] text-amber-800/80">MRP vs Live BOM Cost</div>
          </div>
        </div>

        {/* VIEW TABS */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          {[
            { id: 'catalog', label: 'Product Master Catalog', icon: Layers, badge: enrichedProfiles.length },
            { id: 'brands', label: 'Brand Directory', icon: Building2, badge: fgBrands.length },
            { id: 'costing', label: 'BOM & Costing Matrix', icon: TrendingUp, badge: 'LIVE MRP' }
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                  active
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-blue-200 shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    active ? 'bg-[#1D4ED8] text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {t.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          TAB 1: PRODUCT MASTER CATALOG
         ===================================================================== */}
      {activeTab === 'catalog' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by Product Variant, SKU Code, Brand, or Family..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900"
                />
              </div>

              <select
                value={brandFilter}
                onChange={(e) => handleBrandFilterChange(e.target.value)}
                aria-label="Filter by Brand"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800 bg-white cursor-pointer"
              >
                <option value="ALL">All Brands ({enrichedProfiles.length} Profiles)</option>
                {brandFilterOptions.map((b) => (
                  <option key={b.id} value={b.code}>
                    {b.code} — {b.name} ({b.count})
                  </option>
                ))}
              </select>

              <select
                value={familyFilter}
                onChange={(e) => handleFamilyFilterChange(e.target.value)}
                aria-label="Filter by Product Family"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800 bg-white cursor-pointer"
              >
                <option value="ALL">All Product Families ({catalogFamilyOptions.length})</option>
                {catalogFamilyOptions.map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name} ({f.count})
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'READY', label: 'Ready' },
                  { id: 'SHORT', label: 'Shortage' },
                  { id: 'NO_BOM', label: 'Needs BOM' }
                ].map((rf) => (
                  <button
                    key={rf.id}
                    type="button"
                    onClick={() => setReadinessFilter(rf.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                      readinessFilter === rf.id
                        ? 'bg-white text-[#1D4ED8] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {rf.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Catalog Count & Active Filter Reset Chips */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
              <div className="font-semibold text-slate-600">
                Showing <strong className="font-black text-slate-900">{filteredProfiles.length}</strong> of{' '}
                <strong className="font-black text-slate-900">{enrichedProfiles.length}</strong> Master Product Profile{enrichedProfiles.length !== 1 ? 's' : ''}
              </div>

              {hasActiveFilters && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {brandFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setBrandFilter('ALL')}
                      className="px-2 py-0.5 rounded-full bg-blue-50 text-[#1D4ED8] border border-blue-200 font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-blue-100"
                    >
                      <span>Brand: {brandFilter}</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  {familyFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setFamilyFilter('ALL')}
                      className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-indigo-100"
                    >
                      <span>Family: {familyFilter}</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  {readinessFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setReadinessFilter('ALL')}
                      className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-amber-100"
                    >
                      <span>Status: {readinessFilter}</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  {searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-slate-200"
                    >
                      <span>Search: &ldquo;{searchQuery.trim()}&rdquo;</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-2.5 py-0.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Reset All Filters</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Product Master Cards Grid */}
          {filteredProfiles.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-3">
              <Layers className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="text-sm font-black text-slate-800">No Matching Product Master Profiles</div>
              <p className="text-xs text-slate-500">
                {hasActiveFilters
                  ? 'No products match the active brand, family, status, or search criteria.'
                  : 'No master product profiles have been registered yet.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Reset All Filters &amp; Show Complete Catalog</span>
                  </button>
                )}
                {!hasActiveFilters && isSuperAdmin && onNavigateNav && (
                  <button
                    type="button"
                    onClick={() => onNavigateNav('Catalog Setup')}
                    className="px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-black cursor-pointer"
                  >
                    Open Catalog Setup
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {filteredProfiles.map((p) => {
                const ev = p.evalStd;
                return (
                  <div
                    key={p.id}
                    className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:border-blue-300 transition flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-black tracking-wide">
                              {p.brand_code}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#1D4ED8] border border-blue-200 text-[10px] font-mono font-bold">
                              {p.sku_code}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                              {p.product_family}
                            </span>
                          </div>
                          <h3 className="text-sm font-black text-slate-900 leading-snug">
                            {p.product_name}
                          </h3>
                        </div>

                        {ev.isReady ? (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black shrink-0 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Ready</span>
                          </span>
                        ) : !ev.hasBom ? (
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-black shrink-0">
                            No BOM
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black shrink-0 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            <span>{ev.shortages.length} Short</span>
                          </span>
                        )}
                      </div>

                      {/* Standard Sizing & Relational BOM Telemetry */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                          <div className="text-[10px] text-slate-500 font-bold">Pack / Carton</div>
                          <div className="font-black font-mono text-slate-900">
                            {p.pack_size} {p.pack_unit} • {p.units_per_carton}/Box
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                          <div className="text-[10px] text-slate-500 font-bold">Std Batch Size</div>
                          <div className="font-black font-mono text-slate-900">
                            {fmtNum(p.standard_batch_size)} {p.pack_unit}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-blue-50/60 border border-blue-200/70">
                          <div className="text-[10px] text-blue-700 font-bold">Max Buildable</div>
                          <div className="font-black font-mono text-[#1D4ED8]">
                            {fmtNum(ev.maxBuildableBatch)} {p.pack_unit}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200/70">
                          <div className="text-[10px] text-emerald-700 font-bold">MRP / Margin</div>
                          <div className="font-black font-mono text-emerald-800">
                            ₹{fmtNum(p.unit_mrp)} ({ev.marginPct}%)
                          </div>
                        </div>
                      </div>

                      {/* Linked BOM Pills & Cross-Module Deep-Links */}
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateNav &&
                            onNavigateNav('Production & Formulas', {
                              focusContext: p.linkedFormula
                                ? { formulaId: p.linkedFormula.id, tab: 'builder' }
                                : { productName: p.product_name, tab: 'builder' }
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          title="Open Formula in Production & Formulas"
                        >
                          <FlaskConical className="w-3.5 h-3.5 text-indigo-700" />
                          <span>{p.linkedFormula ? p.linkedFormula.bom_code : 'Create Formula'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                        <span className="px-2.5 py-1 rounded-lg bg-cyan-50 text-cyan-900 border border-cyan-200 font-bold inline-flex items-center gap-1.5">
                          <span>{ev.chemLines.length} Chem</span>
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-900 border border-purple-200 font-bold inline-flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-purple-700" />
                          <span>{ev.packLines.length} Pack</span>
                        </span>
                        {p.activeBatches?.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateNav &&
                              onNavigateNav('Production & Formulas', { focusContext: { tab: 'batches' } })
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-black inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Factory className="w-3 h-3" />
                            <span>{p.activeBatches.length} Active Batch</span>
                          </button>
                        )}
                      </div>

                      {/* Clickable Bottleneck Shortage Chips -> Direct Jump to Chemicals or Packing */}
                      {ev.shortages.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[10px] font-black uppercase text-rose-700">Shortage:</span>
                          {ev.shortages.slice(0, 3).map((sh) => (
                            <button
                              key={sh.key}
                              type="button"
                              onClick={() =>
                                onNavigateNav &&
                                onNavigateNav(
                                  sh.type === 'chemical' ? 'chem-register' : 'pack-register',
                                  { focusContext: { search: sh.material } }
                                )
                              }
                              className="px-2 py-0.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              title={`Jump to ${sh.type === 'chemical' ? 'Chemicals Inventory' : 'Packing Materials'} to restock ${sh.material}`}
                            >
                              <span>
                                {sh.type === 'chemical' ? '🧪' : '📦'} {sh.material} (−{sh.short} {sh.uom})
                              </span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          ))}
                          {ev.shortages.length > 3 && (
                            <span className="text-[10px] text-rose-600 font-bold">
                              +{ev.shortages.length - 3} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        disabled={!ev.hasBom}
                        onClick={() => openIssueRunModal(p)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 transition ${
                          ev.hasBom
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs cursor-pointer'
                            : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Pick &amp; Issue Production Run</span>
                      </button>

                      {isSuperAdmin && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditProfileModal(p, false)}
                            className="px-3 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Master &amp; BOM</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditProfileModal(p, true)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                            title="Clone Product Profile"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProfile(p)}
                            className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Delete Profile"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 2: BRAND DIRECTORY
         ===================================================================== */}
      {activeTab === 'brands' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {fgBrands.map((b) => {
            const linkedProducts = enrichedProfiles.filter(
              (p) => String(p.brand_code || '').toUpperCase() === String(b.code || '').toUpperCase()
            );
            const linkedFgCount = (fgCatalog || []).filter(
              (fg) => String(fg.brand || '').toUpperCase() === String(b.code || '').toUpperCase()
            ).length;
            return (
              <div
                key={b.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-black tracking-wide">
                      {b.code}
                    </span>
                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          setBrandModal({
                            open: true,
                            isEdit: true,
                            id: b.id,
                            code: b.code,
                            name: b.name,
                            description: b.description || ''
                          })
                        }
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                        title="Edit Brand"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <h3 className="text-base font-black text-slate-900">{b.name}</h3>
                  <p className="text-xs text-slate-500">{b.description || 'Enterprise FMCG Brand Line'}</p>
                  <div className="flex items-center gap-2 pt-2 text-[11px] font-bold">
                    <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#1D4ED8] border border-blue-200">
                      {linkedProducts.length} Master Profiles
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                      {linkedFgCount} FG Catalog SKUs
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFamilyFilter('ALL');
                    setReadinessFilter('ALL');
                    setSearchQuery('');
                    setBrandFilter(String(b.code || '').trim().toUpperCase());
                    setActiveTab('catalog');
                  }}
                  className="w-full py-2 rounded-xl bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-[#1D4ED8] border border-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <span>View {b.code} Product Profiles</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* =====================================================================
          TAB 3: BOM & COSTING MATRIX
         ===================================================================== */}
      {activeTab === 'costing' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Cross-Product BOM Costing, Margin &amp; Bottleneck Capacity Matrix
            </h3>
            <span className="text-[11px] font-semibold text-slate-500">
              Live rates from Chemical &amp; Packing Inventory
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                  <th className="py-2.5 px-4">Product Variant &amp; Brand</th>
                  <th className="py-2.5 px-3 text-right">Std Batch</th>
                  <th className="py-2.5 px-3 text-right">Chem Cost / Batch</th>
                  <th className="py-2.5 px-3 text-right">Pack Cost / Batch</th>
                  <th className="py-2.5 px-3 text-right">Unit Mfg Cost</th>
                  <th className="py-2.5 px-3 text-right">Unit MRP</th>
                  <th className="py-2.5 px-3 text-right">Gross Margin</th>
                  <th className="py-2.5 px-4">Bottleneck Material</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enrichedProfiles.map((p) => {
                  const ev = p.evalStd;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-900">{p.product_name}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {p.brand_code} • {p.sku_code} • {p.pack_size} {p.pack_unit}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-700">
                        {fmtNum(p.standard_batch_size)} {p.pack_unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-cyan-800">
                        {fmtCurrency(ev.totalChemCost)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-purple-800">
                        {fmtCurrency(ev.totalPackCost)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900">
                        {fmtCurrency(ev.unitCost)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                        {fmtCurrency(ev.unitMrp)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            ev.marginPct >= 30
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : ev.marginPct >= 15
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {ev.marginPct}%
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-[11px] text-slate-600">
                        {ev.bottleneck ? (
                          <span>
                            <strong className="text-slate-800">{ev.bottleneck.material}</strong>{' '}
                            <span className="font-mono text-[10px] text-blue-700">
                              (Max {fmtNum(ev.maxBuildableBatch)} {p.pack_unit})
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-400">No BOM linked</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: FULL-VIEWPORT SPLIT-PANE MASTER PRODUCT PROFILE & BOM STUDIO
         ===================================================================== */}
      {editorModal.open && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-stretch justify-center z-50 p-0 m-0 w-full overflow-hidden">
          <form
            onSubmit={handleSaveMasterProfile}
            style={{ width: '100vw', maxWidth: '100vw', marginLeft: 0, marginRight: 0 }}
            className="bg-white rounded-none w-full max-w-none h-dvh max-h-dvh flex flex-col shadow-2xl border-0 overflow-hidden"
          >
            {/* Studio Header */}
            <div className="px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-blue-200 text-[#1D4ED8] flex items-center justify-center">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {editorModal.isEdit
                      ? `Edit Master Product Profile — ${editorModal.product_name}`
                      : 'Register New Brand & Product Master Profile'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Relational Master Record: saving automatically syncs Finished Goods Catalog &amp; Production BOM Formulas.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoPopulatePackingKit}
                  className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Auto-Fill Packing BOM</span>
                </button>
                {onNavigateNav && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditorModal((p) => ({ ...p, open: false }));
                      onNavigateNav('System Customizer');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer"
                    title="Add or modify custom fields in the No-Code System Customizer"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Customize Fields (No-Code)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditorModal((p) => ({ ...p, open: false }))}
                  className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Split-Pane Body */}
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
              {/* LEFT PANE: Product Profile + Batch Params + Relational BOM Editors */}
              <div className="lg:col-span-7 overflow-y-auto p-5 space-y-5 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white">
                {/* 1. Core Identity */}
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                    1. Product Identity &amp; Brand Assignment
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-7">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        {productRules.label('product_name', 'Finished Product Variant Name')} *
                      </label>
                      <input
                        type="text"
                        required
                        value={editorModal.product_name}
                        onChange={(e) => setEditorModal((p) => ({ ...p, product_name: e.target.value }))}
                        placeholder="e.g. Nygra+ Disinfectant Phenyle 1 Ltr (Jasmine)"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                      />
                    </div>
                    {!productRules.isHidden('sku_code') && (
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        {productRules.label('sku_code', 'Master SKU Code')}
                        {productRules.isRequired('sku_code') ? ' *' : ' (Auto if blank)'}
                      </label>
                      <input
                        type="text"
                        required={productRules.isRequired('sku_code')}
                        readOnly={productRules.isReadOnly('sku_code')}
                        value={editorModal.sku_code}
                        onChange={(e) => setEditorModal((p) => ({ ...p, sku_code: e.target.value.toUpperCase() }))}
                        placeholder="e.g. NYG-PHEN-1L-01"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-900 read-only:bg-slate-100"
                      />
                    </div>
                    )}
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">{productRules.label('brand_code', 'Brand')} *</label>
                      <select
                        disabled={productRules.isReadOnly('brand_code') && editorModal.isEdit}
                        value={editorModal.brand_code}
                        onChange={(e) => setEditorModal((p) => ({ ...p, brand_code: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                      >
                        {fgBrands.map((b) => (
                          <option key={b.id} value={b.code}>
                            {b.code} — {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">{productRules.label('product_family', 'Product Family')} *</label>
                      <select
                        disabled={productRules.isReadOnly('product_family') && editorModal.isEdit}
                        value={editorModal.product_family}
                        onChange={(e) => setEditorModal((p) => ({ ...p, product_family: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                      >
                        {uniqueFamilies.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Status</label>
                      <select
                        value={editorModal.status}
                        onChange={(e) => setEditorModal((p) => ({ ...p, status: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                      >
                        <option value="Active">Active</option>
                        <option value="Draft">Draft</option>
                        <option value="Discontinued">Discontinued</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* 2. Standard Batch Sizing & Pack Parameters */}
                <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-blue-950">
                    2. Pack Specs &amp; Standard Batch Sizing Parameters
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Pack Size *</label>
                      <input
                        type="number"
                        step="0.05"
                        min="0.05"
                        required
                        value={editorModal.pack_size}
                        onChange={(e) => setEditorModal((p) => ({ ...p, pack_size: Number(e.target.value || 1) }))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-black"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Pack Unit</label>
                      <select
                        value={editorModal.pack_unit}
                        onChange={(e) => setEditorModal((p) => ({ ...p, pack_unit: e.target.value }))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                      >
                        <option value="L">Liters (L)</option>
                        <option value="KG">Kilograms (KG)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Pcs / Box</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="N/A"
                        value={editorModal.units_per_carton}
                        onChange={(e) => setEditorModal((p) => ({ ...p, units_per_carton: e.target.value === '' ? '' : Math.max(0, Number(e.target.value) || 0) }))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-black"
                      />
                    </div>
                    {!productRules.isHidden('unit_mrp') && (
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        {productRules.label('unit_mrp', 'Unit MRP (₹)')}{productRules.isRequired('unit_mrp') ? ' *' : ''}
                      </label>
                      <input
                        type="number"
                        min={productRules.isRequired('unit_mrp') ? '1' : '0'}
                        step="1"
                        required={productRules.isRequired('unit_mrp')}
                        readOnly={productRules.isReadOnly('unit_mrp')}
                        value={editorModal.unit_mrp}
                        onChange={(e) => setEditorModal((p) => ({ ...p, unit_mrp: Number(e.target.value || 0) }))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-black read-only:bg-slate-100"
                      />
                    </div>
                    )}
                    {!productRules.isHidden('standard_batch_size') && (
                    <div>
                      <label className="block text-[10px] font-bold text-blue-800 mb-0.5">
                        {productRules.label('standard_batch_size', 'Std Batch Size')}{productRules.isRequired('standard_batch_size') ? ' *' : ''}
                      </label>
                      <input
                        type="number"
                        min="10"
                        step="100"
                        required={productRules.isRequired('standard_batch_size')}
                        readOnly={productRules.isReadOnly('standard_batch_size')}
                        value={editorModal.standard_batch_size}
                        onChange={(e) => {
                          const v = Math.max(10, Number(e.target.value || 1000));
                          setEditorModal((p) => ({ ...p, standard_batch_size: v, simBatchVol: v }));
                        }}
                        className="w-full rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 text-xs font-mono font-black text-[#1D4ED8] read-only:bg-slate-100"
                      />
                    </div>
                    )}
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Min / Max Batch</label>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          value={editorModal.min_batch_size}
                          onChange={(e) => setEditorModal((p) => ({ ...p, min_batch_size: Number(e.target.value || 0) }))}
                          className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                        />
                        <input
                          type="number"
                          value={editorModal.max_batch_size}
                          onChange={(e) => setEditorModal((p) => ({ ...p, max_batch_size: Number(e.target.value || 0) }))}
                          className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>
                    {!productRules.isHidden('damage_buffer_pct') && (
                    <div>
                      <label className="block text-[10px] font-bold text-rose-700 mb-0.5">
                        {productRules.label('damage_buffer_pct', 'Damage Buffer %')}{productRules.isRequired('damage_buffer_pct') ? ' *' : ''}
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        required={productRules.isRequired('damage_buffer_pct')}
                        readOnly={productRules.isReadOnly('damage_buffer_pct')}
                        value={editorModal.damage_buffer_pct}
                        onChange={(e) => setEditorModal((p) => ({ ...p, damage_buffer_pct: Number(e.target.value || 0) }))}
                        className="w-full rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-mono font-black text-rose-700 read-only:bg-slate-100"
                      />
                    </div>
                    )}
                    <div>
                      <label className="block text-[10px] font-bold text-amber-800 mb-0.5">Sample Diff %</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={editorModal.sample_buffer_pct}
                        onChange={(e) => setEditorModal((p) => ({ ...p, sample_buffer_pct: Number(e.target.value || 0) }))}
                        className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-mono font-black text-amber-800"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Relational Production Formula Pull */}
                <div className="p-4 rounded-xl border border-cyan-200 bg-cyan-50/40 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-wider text-cyan-950 flex items-center gap-1.5">
                        <FlaskConical className="w-4 h-4 text-cyan-700" />
                        <span>3. Chemical Formula BOM ({editorModal.chemical_bom.length} Ingredients)</span>
                      </h4>
                      <p className="text-[11px] text-cyan-900/80">
                        Pull from an existing Production Formula or add chemicals directly from live Chemical Inventory.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEditorModal((p) => ({
                          ...p,
                          chemical_bom: [
                            ...p.chemical_bom,
                            {
                              material: chemicalCatalog[0]?.name || '',
                              qtyPerBaseBatch: 10,
                              uom: chemicalCatalog[0]?.uom || 'kg',
                              role: 'Active Ingredient',
                              unitCost: Number(chemicalCatalog[0]?.unit_price || 0)
                            }
                          ]
                        }))
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Chemical</span>
                    </button>
                  </div>

                  {/* Pull Formula Dropdown */}
                  <div>
                    <label className="block text-[10px] font-bold text-cyan-900 mb-1">
                      Auto-Pull BOM from Existing Production Formula:
                    </label>
                    <select
                      value={editorModal.linked_formula_id}
                      onChange={(e) => handlePullFromFormula(e.target.value)}
                      className="w-full rounded-lg border border-cyan-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900"
                    >
                      <option value="">— Custom / Manual BOM (or select a formula to auto-populate) —</option>
                      {productionFormulas.map((f) => (
                        <option key={f.id} value={f.id}>
                          [{f.brand}] {f.formula_name} ({f.base_batch_qty} {f.output_uom})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Chemical Lines */}
                  <div className="space-y-2">
                    {editorModal.chemical_bom.map((row, idx) => (
                      <div
                        key={`chem-row-${idx}`}
                        className="p-2.5 rounded-xl bg-white border border-cyan-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <div className="sm:col-span-5">
                          <select
                            value={row.material}
                            onChange={(e) => {
                              const mat = e.target.value;
                              const cat = chemicalCatalog.find((c) => c.name === mat);
                              setEditorModal((p) => ({
                                ...p,
                                chemical_bom: p.chemical_bom.map((r, i) =>
                                  i === idx
                                    ? { ...r, material: mat, uom: cat?.uom || r.uom, unitCost: Number(cat?.unit_price || r.unitCost) }
                                    : r
                                )
                              }));
                            }}
                            className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold bg-white"
                          >
                            <option value={row.material}>{row.material}</option>
                            {chemicalCatalog.map((c) => (
                              <option key={c.id} value={c.name}>
                                {c.name} ({c.uom})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-3">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={row.qtyPerBaseBatch}
                            onChange={(e) =>
                              setEditorModal((p) => ({
                                ...p,
                                chemical_bom: p.chemical_bom.map((r, i) =>
                                  i === idx ? { ...r, qtyPerBaseBatch: Number(e.target.value || 0) } : r
                                )
                              }))
                            }
                            className="w-full rounded-lg border border-cyan-300 px-2 py-1 text-xs font-mono font-black text-center"
                            title={`Qty per ${editorModal.standard_batch_size} ${editorModal.pack_unit} batch`}
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <input
                            type="text"
                            value={row.role || ''}
                            onChange={(e) =>
                              setEditorModal((p) => ({
                                ...p,
                                chemical_bom: p.chemical_bom.map((r, i) =>
                                  i === idx ? { ...r, role: e.target.value } : r
                                )
                              }))
                            }
                            placeholder="Role"
                            className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              setEditorModal((p) => ({
                                ...p,
                                chemical_bom: p.chemical_bom.filter((_, i) => i !== idx)
                              }))
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4. Packing Materials BOM */}
                <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/40 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-wider text-purple-950 flex items-center gap-1.5">
                        <Package className="w-4 h-4 text-purple-700" />
                        <span>4. Packing Materials BOM ({editorModal.packing_bom.length} Components)</span>
                      </h4>
                      <p className="text-[11px] text-purple-900/80">
                        Link Bottles, Outer Caps, Inner Plugs, Stickers, Shrink Sleeves &amp; Outer Boxes with Batch Share %.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEditorModal((p) => ({
                          ...p,
                          packing_bom: [
                            ...p.packing_bom,
                            {
                              category: 'Bottle',
                              material: inventory.packList[0]?.name || '',
                              ratioPerUnit: 1,
                              sharePct: 100,
                              uom: inventory.packList[0]?.uom || 'NOS',
                              unitCost: Number(inventory.packList[0]?.unitPrice || 2.5)
                            }
                          ]
                        }))
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Packing SKU</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {editorModal.packing_bom.map((row, idx) => (
                      <div
                        key={`pack-row-${idx}`}
                        className="p-2.5 rounded-xl bg-white border border-purple-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <div className="sm:col-span-3">
                          <select
                            value={row.category}
                            onChange={(e) =>
                              setEditorModal((p) => ({
                                ...p,
                                packing_bom: p.packing_bom.map((r, i) =>
                                  i === idx ? { ...r, category: e.target.value } : r
                                )
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold bg-white"
                          >
                            {PACKING_CATEGORIES.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-5">
                          <select
                            value={row.material}
                            onChange={(e) => {
                              const mat = e.target.value;
                              const pk = inventory.findPack(mat);
                              setEditorModal((p) => ({
                                ...p,
                                packing_bom: p.packing_bom.map((r, i) =>
                                  i === idx
                                    ? { ...r, material: mat, uom: pk?.uom || r.uom || 'NOS', unitCost: Number(pk?.unitPrice ?? r.unitCost) }
                                    : r
                                )
                              }));
                            }}
                            className="w-full rounded-lg border border-purple-300 px-2 py-1.5 text-xs font-bold bg-white"
                          >
                            {!inventory.findPack(row.material) && row.material && (
                              <option value={row.material}>{row.material}</option>
                            )}
                            {inventory.packList.map((pk) => (
                              <option key={pk.name} value={pk.name}>
                                [{pk.category}] {pk.name} ({pk.stock.toLocaleString('en-IN')} {pk.uom} · ₹{pk.unitPrice})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-3 flex items-center gap-1">
                          <input
                            type="number"
                            step="0.25"
                            min="0.1"
                            value={row.ratioPerUnit}
                            onChange={(e) =>
                              setEditorModal((p) => ({
                                ...p,
                                packing_bom: p.packing_bom.map((r, i) =>
                                  i === idx ? { ...r, ratioPerUnit: Number(e.target.value || 1) } : r
                                )
                              }))
                            }
                            className="w-1/2 rounded-lg border border-slate-300 px-1.5 py-1 text-xs font-mono font-bold text-center"
                            title="Ratio per Unit"
                          />
                          <input
                            type="number"
                            min="1"
                            max="100"
                            value={row.sharePct ?? 100}
                            onChange={(e) =>
                              setEditorModal((p) => ({
                                ...p,
                                packing_bom: p.packing_bom.map((r, i) =>
                                  i === idx ? { ...r, sharePct: Number(e.target.value || 100) } : r
                                )
                              }))
                            }
                            className="w-1/2 rounded-lg border border-purple-300 px-1.5 py-1 text-xs font-mono font-bold text-center"
                            title="Batch Share %"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              setEditorModal((p) => ({
                                ...p,
                                packing_bom: p.packing_bom.filter((_, i) => i !== idx)
                              }))
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {!productRules.isHidden('notes') && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      {productRules.label('notes', 'Formulation & Pack Notes')}{productRules.isRequired('notes') ? ' *' : ''}
                    </label>
                    <textarea
                      rows={2}
                      data-field="notes"
                      required={productRules.isRequired('notes')}
                      readOnly={productRules.isReadOnly('notes')}
                      value={editorModal.notes || ''}
                      onChange={(e) => setEditorModal((p) => ({ ...p, notes: e.target.value }))}
                      placeholder="Formulation, filling or pack notes..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 read-only:bg-slate-100"
                    />
                  </div>
                )}

                {/* 5. No-Code Dynamic Custom Fields (JSON-Driven Schema Extension from System Customizer) */}
                <DynamicCustomFields
                  formKey="productMaster"
                  values={editorModal.custom_fields || {}}
                  onChange={(cf) => setEditorModal((p) => ({ ...p, custom_fields: cf }))}
                />
              </div>

              {/* RIGHT PANE: Real-Time Relational Batch & Costing Intelligence */}
              <div className="lg:col-span-5 overflow-y-auto p-5 bg-slate-50/95 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                    <Calculator className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Live Relational Batch Preview</span>
                  </h4>
                  <div className="flex items-center gap-1">
                    {[500, 1000, 2000, 5000].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setEditorModal((p) => ({ ...p, simBatchVol: v }))}
                        className={`px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                          Number(editorModal.simBatchVol) === v
                            ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {v >= 1000 ? `${v / 1000}K` : v} {editorModal.pack_unit}
                      </button>
                    ))}
                  </div>
                </div>

                {editorLiveEval && (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="p-3 rounded-xl bg-white border border-slate-200">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Output Units</div>
                        <div className="text-lg font-black font-mono text-slate-900">
                          {fmtNum(editorLiveEval.baseUnits)} NOS
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-white border border-blue-200">
                        <div className="text-[10px] font-bold uppercase text-blue-700">Max Buildable</div>
                        <div className="text-lg font-black font-mono text-[#1D4ED8]">
                          {fmtNum(editorLiveEval.maxBuildableBatch)} {editorModal.pack_unit}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-white border border-emerald-200">
                        <div className="text-[10px] font-bold uppercase text-emerald-700">Est. Unit Cost</div>
                        <div className="text-lg font-black font-mono text-emerald-800">
                          {fmtCurrency(editorLiveEval.unitCost)}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-white border border-amber-200">
                        <div className="text-[10px] font-bold uppercase text-amber-800">Gross Margin</div>
                        <div className="text-lg font-black font-mono text-amber-900">
                          {editorLiveEval.marginPct}%
                        </div>
                      </div>
                    </div>

                    {/* Relational Sync Status */}
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-[11px] text-blue-950 space-y-1">
                      <div className="font-black flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
                        <span>Automatic Relational Sync on Save:</span>
                      </div>
                      <div className="text-[10px] text-blue-800">
                        ✓ Registers/updates SKU in <strong>Main Godown FG Catalog</strong><br />
                        ✓ Syncs Chemical &amp; Packing BOM to <strong>Production &amp; Formulas</strong><br />
                        ✓ Enables instant <strong>Pick &amp; Issue Production Run</strong> stock deduction
                      </div>
                    </div>

                    {/* Combined Chemicals + Packing Live Breakdown */}
                    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                      <div className="px-3.5 py-2 bg-slate-900 text-white text-[11px] font-bold flex justify-between">
                        <span>Chemicals + Packing Needed ({fmtNum(editorLiveEval.batchVol)} {editorModal.pack_unit})</span>
                        <span>{editorLiveEval.chemLines.length + editorLiveEval.packLines.length} Lines</span>
                      </div>
                      <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto text-[11px]">
                        {editorLiveEval.chemLines.map((cl) => (
                          <div key={cl.key} className="px-3 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-800 text-[9px] font-black uppercase mr-1.5">
                                CHEM
                              </span>
                              <span className="font-bold text-slate-900">{cl.material}</span>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono font-black text-slate-900">
                                {fmtNum(cl.reqQty, 2)} {cl.uom}
                              </div>
                              <div className={`text-[10px] font-bold ${cl.short > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                {cl.short > 0 ? `Short ${fmtNum(cl.short, 1)}` : `✓ ${fmtNum(cl.avail, 1)} avail`}
                              </div>
                            </div>
                          </div>
                        ))}
                        {editorLiveEval.packLines.map((pl) => (
                          <div key={pl.key} className="px-3 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-800 text-[9px] font-black uppercase mr-1.5">
                                {pl.category}
                              </span>
                              <span className="font-bold text-slate-900">{pl.material}</span>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono font-black text-slate-900">
                                {fmtNum(pl.reqQty)} {pl.uom}
                              </div>
                              <div className={`text-[10px] font-bold ${pl.short > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                {pl.short > 0 ? `Short ${fmtNum(pl.short)}` : `✓ ${fmtNum(pl.avail)} avail`}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-slate-600 font-semibold">
                {editorModal.chemical_bom.length} Chemical(s) • {editorModal.packing_bom.length} Packing Material(s) • Auto-Sync Enabled
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditorModal((p) => ({ ...p, open: false }))}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving & Syncing...' : 'Save Master Profile & Sync ERP'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: SEAMLESS "PICK & ISSUE PRODUCTION RUN" (CHEMICALS + PACKING)
         ===================================================================== */}
      {issueModal.open && issueModal.profile && (() => {
        const evalRun = evaluateProfileForBatch(
          issueModal.profile,
          issueModal.batchVolume,
          issueModal.damagePct,
          issueModal.samplePct
        );
        return (
          <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[92dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                      LIVE PRODUCTION PICK &amp; ISSUE
                    </span>
                    <span className="text-xs font-mono font-bold text-slate-600">{issueModal.profile.sku_code}</span>
                  </div>
                  <h3 className="text-base font-black text-slate-900 mt-0.5">
                    {issueModal.profile.product_name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIssueModal((p) => ({ ...p, open: false }))}
                  className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto flex-1 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Batch Reference *</label>
                    <input
                      type="text"
                      value={issueModal.batchRef}
                      onChange={(e) => setIssueModal((p) => ({ ...p, batchRef: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-black"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-blue-700 mb-0.5">
                      Run Volume ({issueModal.profile.pack_unit})
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="100"
                      value={issueModal.batchVolume}
                      onChange={(e) => setIssueModal((p) => ({ ...p, batchVolume: Math.max(1, Number(e.target.value || 1)) }))}
                      className="w-full rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 text-xs font-mono font-black text-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-rose-700 mb-0.5">Damage Buffer %</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={issueModal.damagePct}
                      onChange={(e) => setIssueModal((p) => ({ ...p, damagePct: Math.max(0, Number(e.target.value || 0)) }))}
                      className="w-full rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-mono font-black"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-amber-800 mb-0.5">Sample Diff %</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={issueModal.samplePct}
                      onChange={(e) => setIssueModal((p) => ({ ...p, samplePct: Math.max(0, Number(e.target.value || 0)) }))}
                      className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-mono font-black"
                    />
                  </div>
                </div>

                {/* Chemical Pick List */}
                <div className="rounded-xl border border-cyan-200 overflow-hidden">
                  <div className="px-4 py-2 bg-cyan-950 text-white text-xs font-black flex justify-between">
                    <span>1. Chemical Inventory Picklist ({evalRun.chemLines.length} lines)</span>
                    <span className="font-mono text-cyan-300">Auto-Deducts from Chemical Godown</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {evalRun.chemLines.map((cl) => (
                      <label key={cl.key} className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer text-xs">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={issueModal.selectedChemKeys[cl.key] !== false}
                            onChange={(e) =>
                              setIssueModal((p) => ({
                                ...p,
                                selectedChemKeys: { ...p.selectedChemKeys, [cl.key]: e.target.checked }
                              }))
                            }
                            className="w-4 h-4 rounded text-cyan-700"
                          />
                          <div>
                            <div className="font-bold text-slate-900">{cl.material}</div>
                            <div className="text-[10px] text-slate-500">{cl.role}</div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono font-black text-slate-900">
                            {fmtNum(cl.reqQty, 2)} {cl.uom}
                          </div>
                          <div className={`text-[10px] font-bold ${cl.short > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {cl.short > 0 ? `Short ${fmtNum(cl.short, 2)}` : `Avail: ${fmtNum(cl.avail, 2)}`}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Packing Pick List */}
                <div className="rounded-xl border border-purple-200 overflow-hidden">
                  <div className="px-4 py-2 bg-purple-950 text-white text-xs font-black flex justify-between">
                    <span>2. Packing Materials Picklist ({evalRun.packLines.length} lines • {fmtNum(evalRun.baseUnits)} Base Units)</span>
                    <span className="font-mono text-purple-300">Auto-Deducts from Packing Godown</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {evalRun.packLines.map((pl) => (
                      <label key={pl.key} className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer text-xs">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={issueModal.selectedPackKeys[pl.key] !== false}
                            onChange={(e) =>
                              setIssueModal((p) => ({
                                ...p,
                                selectedPackKeys: { ...p.selectedPackKeys, [pl.key]: e.target.checked }
                              }))
                            }
                            className="w-4 h-4 rounded text-purple-700"
                          />
                          <div>
                            <div className="font-bold text-slate-900">{pl.material}</div>
                            <div className="text-[10px] text-slate-500">
                              {pl.category} • Base {fmtNum(pl.baseQty)} + Dmg {fmtNum(pl.dmgQty)} + Smp {fmtNum(pl.smpQty)}
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono font-black text-slate-900">
                            {fmtNum(pl.reqQty)} {pl.uom}
                          </div>
                          <div className={`text-[10px] font-bold ${pl.short > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {pl.short > 0 ? `Short ${fmtNum(pl.short)}` : `Avail: ${fmtNum(pl.avail)}`}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {(() => {
                const selectedChemEval = evalRun.chemLines.filter((l) => issueModal.selectedChemKeys[l.key] !== false);
                const selectedPackEval = evalRun.packLines.filter((l) => issueModal.selectedPackKeys[l.key] !== false);
                const issueHasShortfall =
                  selectedChemEval.some((l) => Number(l.short || 0) > 1e-6 || (Number(l.reqQty || 0) > 0 && Number(l.avail || 0) <= 0)) ||
                  selectedPackEval.some((l) => Number(l.short || 0) > 1e-6 || (Number(l.reqQty || 0) > 0 && Number(l.avail || 0) <= 0));
                return (
              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-bold text-slate-600">
                  {issueHasShortfall ? (
                    <span className="text-rose-700 font-black inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{NEGATIVE_STOCK_ERROR}</span>
                    </span>
                  ) : (
                    <>
                      Est. Run Cost: <span className="font-mono text-slate-900">{fmtCurrency(evalRun.totalBatchCost)}</span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIssueModal((p) => ({ ...p, open: false }))}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={saving || issueHasShortfall}
                    onClick={handleConfirmIssueRun}
                    className={`px-5 py-2 rounded-xl text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm ${
                      saving || issueHasShortfall
                        ? 'bg-slate-300 cursor-not-allowed'
                        : 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{saving ? 'Issuing Materials...' : 'Confirm & Issue to Production Floor'}</span>
                  </button>
                </div>
              </div>
                );
              })()}
            </div>
          </div>
        );
      })()}

      {/* =====================================================================
          MODAL 3: CREATE / EDIT BRAND MODAL
         ===================================================================== */}
      {brandModal.open && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveBrand}
            className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900">
                {brandModal.isEdit ? 'Edit Brand Profile' : 'Register New Brand'}
              </h3>
              <button
                type="button"
                onClick={() => setBrandModal((p) => ({ ...p, open: false }))}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Brand Code *</label>
                <input
                  type="text"
                  required
                  value={brandModal.code}
                  onChange={(e) => setBrandModal((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                  placeholder="e.g. NYGRA"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono font-black uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Brand Display Name *</label>
                <input
                  type="text"
                  required
                  value={brandModal.name}
                  onChange={(e) => setBrandModal((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. NYGRA Flagship"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={brandModal.description}
                  onChange={(e) => setBrandModal((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Brand positioning & product line notes..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBrandModal((p) => ({ ...p, open: false }))}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-black cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Brand'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
