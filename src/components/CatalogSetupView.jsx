import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  Layers,
  Building2,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  FlaskConical,
  Package,
  Zap,
  Save,
  ShieldCheck,
  Calculator,
  RefreshCw,
  ArrowRight,
  Edit3,
  Lock,
  Check
} from 'lucide-react';
import { PK_ITEMS_FULL } from '../data/nygraFullWorkbookData.js';
import { computeCanonicalInventory } from '../utils/erpSmartEngine.js';
import { isSuperAdminUser } from './SystemLogsView.jsx';
import { apiUrl } from '../utils/apiClient.js';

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

export default function CatalogSetupView({
  productMasterProfiles = [],
  fgBrands = [],
  fgCatalog = [],
  chemicalCatalog = [],
  packingCatalog = [],
  productionFormulas = [],
  godownOps = [],
  currentUser = {},
  onRefresh,
  onNavigateNav
}) {
  const isSuperAdmin = isSuperAdminUser(currentUser);

  const [activeMode, setActiveMode] = useState('unified'); // 'unified' | 'brands' | 'sync'
  const [setupScope, setSetupScope] = useState('brand_and_product'); // 'brand_and_product' | 'brand_only'
  const [brandMode, setBrandMode] = useState('existing'); // 'existing' | 'new'
  const [saving, setSaving] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [banner, setBanner] = useState(null);

  // Inline Brand state
  const [selectedBrandCode, setSelectedBrandCode] = useState(fgBrands[0]?.code || 'NYGRA');
  const [newBrand, setNewBrand] = useState({ code: '', name: '', description: '' });
  const [editingBrand, setEditingBrand] = useState(null);

  // Product Profile + Relational BOM state
  const [form, setForm] = useState({
    product_name: '',
    sku_code: '',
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
    unit_mrp: 185,
    status: 'Active',
    linked_formula_id: '',
    notes: '',
    chemical_bom: [],
    packing_bom: [],
    simBatchVol: 1000
  });

  const showNotice = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 6000);
  };

  // Real-time canonical stock maps (identical across Brand Master, Formulas, Chemicals & Packing)
  const liveStockMaps = useMemo(() => {
    const inv = computeCanonicalInventory({
      chemicalCatalog,
      packingCatalog,
      fgCatalog,
      godownOps
    });
    const chemMap = new Map();
    const chemCostMap = new Map();
    inv.chemList.forEach((c) => {
      chemMap.set(c.name.toLowerCase(), c.stock);
      chemCostMap.set(c.name.toLowerCase(), c.unitPrice);
    });
    const packMap = new Map();
    const packCostMap = new Map();
    inv.packList.forEach((p) => {
      packMap.set(p.name.toLowerCase(), p.stock);
      packCostMap.set(p.name.toLowerCase(), p.unitPrice);
    });
    return { chemMap, chemCostMap, packMap, packCostMap, packList: inv.packList };
  }, [chemicalCatalog, packingCatalog, fgCatalog, godownOps]);

  // Identify Orphan FG Catalog SKUs missing a Master Product Profile
  const orphanFgSkus = useMemo(() => {
    const linkedSet = new Set(
      (productMasterProfiles || []).map((p) => String(p.product_name || '').trim().toLowerCase())
    );
    return (fgCatalog || []).filter(
      (fg) => fg.is_active !== 0 && !linkedSet.has(String(fg.name || '').trim().toLowerCase())
    );
  }, [fgCatalog, productMasterProfiles]);

  // Live Batch & Costing Simulator for the right-hand preview pane
  const liveSim = useMemo(() => {
    const stdBatch = Math.max(1, Number(form.standard_batch_size || 1000));
    const batchVol = Math.max(1, Number(form.simBatchVol || stdBatch));
    const packSize = Math.max(0.05, Number(form.pack_size || 1));
    const baseUnits = Math.ceil(batchVol / packSize);
    const dmgPct = Math.max(0, Number(form.damage_buffer_pct ?? 2));
    const smpPct = Math.max(0, Number(form.sample_buffer_pct ?? 1));
    const scale = batchVol / stdBatch;

    const chemLines = (form.chemical_bom || [])
      .filter((c) => c?.material)
      .map((c, idx) => {
        const key = String(c.material).toLowerCase();
        const avail = Math.max(0, +(liveStockMaps.chemMap.get(key) || 0).toFixed(2));
        const rate = Number(c.unitCost || liveStockMaps.chemCostMap.get(key) || 0);
        const reqQty = +(Number(c.qtyPerBaseBatch || 0) * scale).toFixed(2);
        const short = Math.max(0, +(reqQty - avail).toFixed(2));
        const maxBatchVol = reqQty > 0 ? Math.floor((avail / reqQty) * batchVol) : Infinity;
        return { key: `C-${idx}`, ...c, reqQty, avail, short, rate, lineCost: +(reqQty * rate).toFixed(2), maxBatchVol };
      });

    const packLines = (form.packing_bom || [])
      .filter((p) => p?.material)
      .map((p, idx) => {
        const key = String(p.material).toLowerCase();
        const avail = Math.max(0, Math.round(liveStockMaps.packMap.get(key) || 0));
        const rate = Number(p.unitCost || liveStockMaps.packCostMap.get(key) || 0);
        const sharePct = Math.max(1, Number(p.sharePct ?? 100));
        const ratio = Number(p.ratioPerUnit || 1);
        const isBox = String(p.category || '').toLowerCase().includes('box');
        const upc = Math.max(1, Number(form.units_per_carton || 12));
        const baseQty = isBox
          ? Math.ceil((baseUnits * (sharePct / 100)) / upc)
          : Math.ceil(baseUnits * (sharePct / 100) * ratio);
        const dmgQty = Math.ceil(baseQty * (dmgPct / 100));
        const smpQty = Math.ceil(baseQty * (smpPct / 100));
        const reqQty = baseQty + dmgQty + smpQty;
        const short = Math.max(0, reqQty - avail);
        const maxBatchVol = reqQty > 0 ? Math.floor((avail / reqQty) * batchVol) : Infinity;
        return {
          key: `P-${idx}`,
          ...p,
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

    const all = [...chemLines, ...packLines];
    const bottleneck = all.reduce((m, r) => (!m || r.maxBatchVol < m.maxBatchVol ? r : m), null);
    const maxBuildableBatch = bottleneck && Number.isFinite(bottleneck.maxBatchVol) ? bottleneck.maxBatchVol : 0;
    const totalBatchCost = +(all.reduce((s, r) => s + r.lineCost, 0)).toFixed(2);
    const unitCost = baseUnits > 0 ? +(totalBatchCost / baseUnits).toFixed(2) : 0;
    const mrp = Number(form.unit_mrp || 0);
    const marginPct = mrp > 0 ? +(((mrp - unitCost) / mrp) * 100).toFixed(1) : 0;

    return {
      batchVol,
      baseUnits,
      chemLines,
      packLines,
      maxBuildableBatch,
      bottleneck,
      totalBatchCost,
      unitCost,
      marginPct
    };
  }, [form, liveStockMaps]);

  const effectiveBrandCode =
    brandMode === 'new' || setupScope === 'brand_only'
      ? String(newBrand.code || '').trim().toUpperCase()
      : selectedBrandCode;

  const autoSkuPreview = useMemo(() => {
    if (form.sku_code.trim()) return form.sku_code.trim().toUpperCase();
    const bSlug = (effectiveBrandCode || 'NYG').replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'NYG';
    const pSlug = (form.product_name || 'PROD').replace(/[^A-Za-z0-9]+/g, '').toUpperCase().slice(0, 6) || 'SKU';
    return `${bSlug}-${pSlug}-${form.pack_size || 1}${form.pack_unit || 'L'}`;
  }, [form.sku_code, form.product_name, form.pack_size, form.pack_unit, effectiveBrandCode]);

  // Pull Chemical & Packing BOM from an existing Production Formula
  const handlePullFormula = (formulaId) => {
    if (!formulaId) {
      setForm((p) => ({ ...p, linked_formula_id: '' }));
      return;
    }
    const f = (productionFormulas || []).find((x) => x.id === formulaId);
    if (!f) return;
    let pulledChem = [];
    try {
      pulledChem = (JSON.parse(f.chemical_ingredients_json || '[]') || [])
        .map((ing) => ({
          material: ing.name || ing.material || '',
          qtyPerBaseBatch: Number(ing.qty || ing.quantity || 0),
          uom: ing.uom || 'kg',
          role: ing.role || 'Active Ingredient',
          unitCost: Number(ing.rate || liveStockMaps.chemCostMap.get(String(ing.name || '').toLowerCase()) || 0)
        }))
        .filter((x) => x.material);
    } catch {}

    let pulledPack = [];
    const baseBatch = Math.max(1, Number(f.base_batch_qty || form.standard_batch_size || 1000));
    const estUnits = Math.max(1, Math.ceil(baseBatch / Math.max(0.05, Number(form.pack_size || 1))));
    try {
      pulledPack = (JSON.parse(f.packing_materials_json || '[]') || [])
        .map((pm) => ({
          category: pm.category || 'Packing Material',
          material: pm.name || pm.material || '',
          ratioPerUnit: Number(pm.ratioPerUnit || (Number(pm.qty || 0) > 0 ? +(Number(pm.qty) / estUnits).toFixed(4) : 1)),
          sharePct: Number(pm.sharePct ?? 100),
          uom: pm.uom || 'NOS',
          unitCost: Number(pm.rate || liveStockMaps.packCostMap.get(String(pm.name || '').toLowerCase()) || 0)
        }))
        .filter((x) => x.material);
    } catch {}

    setForm((p) => ({
      ...p,
      linked_formula_id: formulaId,
      standard_batch_size: baseBatch,
      simBatchVol: baseBatch,
      chemical_bom: pulledChem.length > 0 ? pulledChem : p.chemical_bom,
      packing_bom: pulledPack.length > 0 ? pulledPack : p.packing_bom
    }));
  };

  // Smart Auto-Fill Packing BOM based on Brand, Pack Size & Family
  const handleAutoFillPackingKit = () => {
    const brandU = (effectiveBrandCode || 'NYGRA').toUpperCase();
    const famL = String(form.product_family || '').toLowerCase();
    const sz = Number(form.pack_size || 1);
    const livePkItems =
      liveStockMaps.packList?.length > 0
        ? liveStockMaps.packList.map((p) => ({ n: p.name, c: p.category, r: p.unitPrice }))
        : PK_ITEMS_FULL;
    const bottles = livePkItems.filter((i) => i.c === 'Bottles');
    const boxes = livePkItems.filter((i) => i.c === 'Outer Boxes');
    const stickers = livePkItems.filter((i) => i.c === 'Stickers');

    let bottle = bottles[0];
    if (sz >= 4.5 && brandU.includes('SHILAH')) {
      bottle = bottles.find((b) => b.n.toLowerCase().includes('iris')) || bottle;
    } else if (sz >= 4.5 && brandU.includes('NYGRA')) {
      bottle = bottles.find((b) => b.n.toLowerCase().includes('mario')) || bottle;
    } else if (sz >= 0.9 && sz <= 1.2) {
      bottle = bottles.find((b) => b.n.toLowerCase().includes('1 ltr') || b.n.toLowerCase().includes('1000')) || bottle;
    }

    const sticker =
      stickers.find((s) => s.n.toLowerCase().includes(brandU.toLowerCase().split(' ')[0])) || stickers[0];
    const box =
      boxes.find((b) => famL.includes('phenyl') && b.n.toLowerCase().includes('phenyl')) || boxes[0];

    const kit = [];
    if (bottle) kit.push({ category: 'Bottle', material: bottle.n, ratioPerUnit: 1, sharePct: 100, uom: 'NOS', unitCost: Number(bottle.r || 0) });
    if (sz < 4.5) {
      const isDish = famL.includes('dish');
      kit.push({
        category: 'Outer Cap',
        material: isDish ? '28 MM Pull Push Cap Yellow' : '28 MM PCO Long Neck Cap',
        ratioPerUnit: 1,
        sharePct: 100,
        uom: 'NOS',
        unitCost: 1.4
      });
      if (!isDish) {
        kit.push({ category: 'Inner Plug', material: '28 MM Inner Cap', ratioPerUnit: 1, sharePct: 100, uom: 'NOS', unitCost: 0.7 });
      }
    }
    if (sticker) kit.push({ category: 'Sticker', material: sticker.n, ratioPerUnit: 1, sharePct: 100, uom: 'NOS', unitCost: Number(sticker.r || 1.2) });
    if (box) kit.push({ category: 'Outer Box', material: box.n, ratioPerUnit: 1, sharePct: 100, uom: 'NOS', unitCost: Number(box.r || 24) });
    setForm((p) => ({ ...p, packing_bom: kit }));
  };

  // Pre-fill Unified Studio from an Orphan FG SKU
  const loadOrphanIntoStudio = (fg) => {
    const lower = String(fg.name || '').toLowerCase();
    let packSize = 1;
    let packUnit = 'L';
    if (/5\s*(kg|ltr|l\b)/i.test(lower)) {
      packSize = 5;
      packUnit = /kg/i.test(lower) ? 'KG' : 'L';
    } else if (/500\s*(ml|g|gm)/i.test(lower)) {
      packSize = 0.5;
      packUnit = /(g|gm)/i.test(lower) ? 'KG' : 'L';
    }
    const family = lower.includes('phenyl')
      ? 'Disinfectant Phenyle'
      : lower.includes('dish')
        ? 'Dishwash Gel'
        : lower.includes('powder')
          ? 'Detergent Powder'
          : lower.includes('matic') || lower.includes('liquid')
            ? 'Liquid Detergent'
            : lower.includes('toilet')
              ? 'Toilet Cleaner'
              : fg.category || 'General Cleaning';

    setSetupScope('brand_and_product');
    setBrandMode('existing');
    setSelectedBrandCode(String(fg.brand || 'NYGRA').toUpperCase());
    setForm((p) => ({
      ...p,
      product_name: fg.name,
      sku_code: '',
      product_family: family,
      pack_size: packSize,
      pack_unit: packUnit,
      units_per_carton: Number(fg.carton_packing || 12),
      unit_mrp: Number(fg.unit_price || 180)
    }));
    setActiveMode('unified');
  };

  const handleUnifiedSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(apiUrl('/api/catalog-setup/unified'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-actor-id': currentUser?.id || ''
        },
        body: JSON.stringify({
          actor_id: currentUser?.id || '',
          actor_name: currentUser?.full_name || 'Super Admin',
          actor_role: currentUser?.role_title || 'Super Admin',
          setup_mode: setupScope,
          brand_mode: brandMode,
          brand_code: selectedBrandCode,
          new_brand: newBrand,
          ...form
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Catalog Setup failed');

      if (setupScope === 'brand_only') {
        showNotice('ok', `New Brand "${json.brand?.code}" registered cleanly across the ERP!`);
        setNewBrand({ code: '', name: '', description: '' });
      } else {
        showNotice(
          'ok',
          `Catalog Setup Complete: ${json.brand ? `Brand "${json.brand.code}" + ` : ''}Product "${json.profile?.product_name}" (${json.profile?.sku_code}) synced across FG, Formulas & BOM!`
        );
        setForm((p) => ({
          ...p,
          product_name: '',
          sku_code: '',
          notes: '',
          chemical_bom: [],
          packing_bom: [],
          linked_formula_id: ''
        }));
        setNewBrand({ code: '', name: '', description: '' });
        if (json.brand?.code) {
          setBrandMode('existing');
          setSelectedBrandCode(json.brand.code);
        }
      }
      if (onRefresh) await onRefresh();
    } catch (err) {
      showNotice('err', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleBulkAutoSync = async () => {
    setSyncingAll(true);
    try {
      const res = await fetch(apiUrl('/api/catalog-setup/auto-sync-all'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-actor-id': currentUser?.id || ''
        },
        body: JSON.stringify({ actor_id: currentUser?.id || '' })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Auto-sync failed');
      showNotice(
        'ok',
        `Smart Auto-Sync onboarded ${json.synced_count} Finished Goods SKU(s) into Brand & Product Master!`
      );
      if (onRefresh) await onRefresh();
    } catch (err) {
      showNotice('err', err.message);
    } finally {
      setSyncingAll(false);
    }
  };

  const handleUpdateExistingBrand = async (e) => {
    e.preventDefault();
    if (!editingBrand) return;
    setSaving(true);
    try {
      const res = await fetch(apiUrl(`/api/fg-brands/${editingBrand.id}`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-actor-id': currentUser?.id || ''
        },
        body: JSON.stringify({
          actor_id: currentUser?.id || '',
          code: editingBrand.code,
          name: editingBrand.name,
          description: editingBrand.description
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Brand update failed');
      setEditingBrand(null);
      showNotice('ok', `Updated Brand "${json.brand?.code}" and cascaded across FG, Master Profiles & Formulas.`);
      if (onRefresh) await onRefresh();
    } catch (err) {
      showNotice('err', err.message);
    } finally {
      setSaving(false);
    }
  };

  const coveragePct =
    fgCatalog.length > 0
      ? Math.min(100, Math.round(((fgCatalog.length - orphanFgSkus.length) / fgCatalog.length) * 100))
      : 100;

  // Defense-in-depth UI Guard (after all hooks to preserve React Rules of Hooks)
  if (!isSuperAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center space-y-3 shadow-sm max-w-xl mx-auto mt-10">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-black text-slate-900">Super Admin Access Required</h2>
        <p className="text-xs text-slate-500">
          Catalog Setup (Brand Creation &amp; Master Product Profile Registration) is strictly restricted to Super Admin accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between shadow-2xs ${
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
          <button type="button" onClick={() => setBanner(null)} className="font-black ml-3 cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* TOP SUPER ADMIN CATALOG SETUP COMMAND HEADER */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] border border-blue-200 text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1">
                  <Lock className="w-3 h-3 text-amber-400" />
                  <span>SUPER ADMIN EXCLUSIVE</span>
                </span>
                <span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[#1D4ED8] text-[10px] font-bold">
                  Unified Brand Creation + Product Profile Registration + Auto-BOM Sync
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Catalog Setup Studio
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-4xl leading-relaxed">
                Register new Brands and complete Finished Product Profiles in one atomic workflow — automatically syncing Main Godown FG, Chemical Formulas, Packing BOMs, and Production Floor Picklists.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onNavigateNav && (
              <button
                type="button"
                onClick={() => onNavigateNav('Brand & Product Master')}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-slate-500" />
                <span>View Product Master ({productMasterProfiles.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* TELEMETRY STRIP */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[10px] font-bold uppercase text-slate-500">Registered Brands</div>
            <div className="text-2xl font-black text-slate-900 mt-0.5">{fgBrands.length}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200">
            <div className="text-[10px] font-bold uppercase text-blue-700">Master Profiles Linked</div>
            <div className="text-2xl font-black text-[#1D4ED8] mt-0.5">{productMasterProfiles.length}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
            <div className="text-[10px] font-bold uppercase text-emerald-700">ERP Catalog Coverage</div>
            <div className="text-2xl font-black text-emerald-800 mt-0.5">{coveragePct}%</div>
          </div>
          <div
            className={`p-3.5 rounded-xl border ${
              orphanFgSkus.length > 0 ? 'bg-amber-50/80 border-amber-300' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="text-[10px] font-bold uppercase text-amber-800">Unlinked FG SKUs</div>
            <div className="text-2xl font-black text-amber-900 mt-0.5">{orphanFgSkus.length}</div>
          </div>
        </div>

        {/* STUDIO TABS */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          {[
            { id: 'unified', label: 'Unified Brand & Product Registration', icon: Plus, badge: 'STUDIO' },
            { id: 'brands', label: 'Manage Existing Brands', icon: Building2, badge: fgBrands.length },
            {
              id: 'sync',
              label: 'Smart Orphan SKU Auto-Sync',
              icon: RefreshCw,
              badge: orphanFgSkus.length > 0 ? `${orphanFgSkus.length} Pending` : '100% Synced'
            }
          ].map((t) => {
            const Icon = t.icon;
            const active = activeMode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveMode(t.id)}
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
          MODE 1: UNIFIED BRAND + PRODUCT PROFILE + BOM STUDIO (SPLIT-PANE)
         ===================================================================== */}
      {activeMode === 'unified' && (
        <form onSubmit={handleUnifiedSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT PANE: Configuration */}
          <div className="xl:col-span-7 space-y-4">
            {/* Step 0: Scope Selector */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
              <div>
                <div className="text-xs font-black text-slate-900">Registration Workflow</div>
                <div className="text-[11px] text-slate-500">
                  Register a complete Product Profile (under an existing or brand-new Brand) or register a standalone Brand.
                </div>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setSetupScope('brand_and_product')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer transition ${
                    setupScope === 'brand_and_product' ? 'bg-white text-[#1D4ED8] shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Brand + Product Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSetupScope('brand_only');
                    setBrandMode('new');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer transition ${
                    setupScope === 'brand_only' ? 'bg-white text-[#1D4ED8] shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  New Brand Only
                </button>
              </div>
            </div>

            {/* Section 1: Brand Selection OR Inline New Brand */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-[#1D4ED8]" />
                  <span>1. Brand Assignment</span>
                </h3>
                {setupScope === 'brand_and_product' && (
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setBrandMode('existing')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        brandMode === 'existing' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      Use Existing Brand
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrandMode('new')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-black cursor-pointer ${
                        brandMode === 'new' ? 'bg-[#1D4ED8] text-white shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      + Create New Brand Inline
                    </button>
                  </div>
                )}
              </div>

              {brandMode === 'existing' && setupScope === 'brand_and_product' ? (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Select Registered Brand *</label>
                  <select
                    value={selectedBrandCode}
                    onChange={(e) => setSelectedBrandCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                  >
                    {fgBrands.map((b) => (
                      <option key={b.id} value={b.code}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-blue-50/50 p-3.5 rounded-xl border border-blue-200">
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-bold text-blue-950 mb-1">New Brand Code *</label>
                    <input
                      type="text"
                      required
                      value={newBrand.code}
                      onChange={(e) => setNewBrand((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                      placeholder="e.g. ZYRA"
                      className="w-full rounded-xl border border-blue-300 bg-white px-3 py-2 text-xs font-mono font-black uppercase"
                    />
                  </div>
                  <div className="sm:col-span-8">
                    <label className="block text-[11px] font-bold text-blue-950 mb-1">Brand Display Name *</label>
                    <input
                      type="text"
                      required
                      value={newBrand.name}
                      onChange={(e) => setNewBrand((p) => ({ ...p, name: e.target.value }))}
                      placeholder="e.g. ZYRA Premium Home Care"
                      className="w-full rounded-xl border border-blue-300 bg-white px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <div className="sm:col-span-12">
                    <label className="block text-[11px] font-bold text-blue-950 mb-1">Brand Positioning / Notes</label>
                    <input
                      type="text"
                      value={newBrand.description}
                      onChange={(e) => setNewBrand((p) => ({ ...p, description: e.target.value }))}
                      placeholder="e.g. Export-grade disinfectant & institutional hygiene range"
                      className="w-full rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>

            {setupScope === 'brand_and_product' && (
              <>
                {/* Section 2: Product Variant & Sizing */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 shadow-2xs">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                    2. Finished Product Variant &amp; Standard Batch Sizing
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-7">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Finished Product Variant Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={form.product_name}
                        onChange={(e) => setForm((p) => ({ ...p, product_name: e.target.value }))}
                        placeholder="e.g. Perinna Disinfectant Phenyle 1 Ltr (Jasmine)"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        SKU Code (Auto: <span className="font-mono text-[#1D4ED8]">{autoSkuPreview}</span>)
                      </label>
                      <input
                        type="text"
                        value={form.sku_code}
                        onChange={(e) => setForm((p) => ({ ...p, sku_code: e.target.value.toUpperCase() }))}
                        placeholder="Leave blank to auto-generate"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono font-bold"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Product Family *</label>
                      <select
                        value={form.product_family}
                        onChange={(e) => setForm((p) => ({ ...p, product_family: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                      >
                        {PRODUCT_FAMILIES.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Pack Size *</label>
                      <input
                        type="number"
                        step="0.05"
                        min="0.05"
                        value={form.pack_size}
                        onChange={(e) => setForm((p) => ({ ...p, pack_size: Number(e.target.value || 1) }))}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono font-black"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Unit</label>
                      <select
                        value={form.pack_unit}
                        onChange={(e) => setForm((p) => ({ ...p, pack_unit: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
                      >
                        <option value="L">L</option>
                        <option value="KG">KG</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Pcs / Box</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="N/A"
                        value={form.units_per_carton}
                        onChange={(e) => setForm((p) => ({ ...p, units_per_carton: e.target.value === '' ? '' : Math.max(0, Number(e.target.value) || 0) }))}
                        className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-mono font-black"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-bold text-blue-800 mb-1">Std Batch Size</label>
                      <input
                        type="number"
                        step="100"
                        min="10"
                        value={form.standard_batch_size}
                        onChange={(e) => {
                          const v = Math.max(10, Number(e.target.value || 1000));
                          setForm((p) => ({ ...p, standard_batch_size: v, simBatchVol: v }));
                        }}
                        className="w-full rounded-xl border border-blue-300 px-3 py-2 text-xs font-mono font-black text-[#1D4ED8]"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Unit MRP (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={form.unit_mrp}
                        onChange={(e) => setForm((p) => ({ ...p, unit_mrp: Number(e.target.value || 0) }))}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono font-black"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-bold text-rose-700 mb-1">Damage Buf %</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={form.damage_buffer_pct}
                        onChange={(e) => setForm((p) => ({ ...p, damage_buffer_pct: Number(e.target.value || 0) }))}
                        className="w-full rounded-xl border border-rose-300 px-3 py-2 text-xs font-mono font-black text-rose-700"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-bold text-amber-800 mb-1">Sample Diff %</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={form.sample_buffer_pct}
                        onChange={(e) => setForm((p) => ({ ...p, sample_buffer_pct: Number(e.target.value || 0) }))}
                        className="w-full rounded-xl border border-amber-300 px-3 py-2 text-xs font-mono font-black text-amber-800"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 3: Relational Chemical + Packing BOM Builder */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                      <FlaskConical className="w-4 h-4 text-cyan-700" />
                      <span>3. Relational Chemical &amp; Packing BOM</span>
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleAutoFillPackingKit}
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Zap className="w-3 h-3" />
                        <span>Smart Auto-Fill Packing</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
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
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            packing_bom: [
                              ...p.packing_bom,
                              {
                                category: 'Bottle',
                                material: liveStockMaps.packList?.[0]?.name || PK_ITEMS_FULL[0]?.n || '',
                                ratioPerUnit: 1,
                                sharePct: 100,
                                uom: liveStockMaps.packList?.[0]?.uom || 'NOS',
                                unitCost: Number(liveStockMaps.packList?.[0]?.unitPrice ?? PK_ITEMS_FULL[0]?.r ?? 0)
                              }
                            ]
                          }))
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Packing</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">
                      Optional: Auto-Pull Chemical &amp; Packing BOM from Existing Formula
                    </label>
                    <select
                      value={form.linked_formula_id}
                      onChange={(e) => handlePullFormula(e.target.value)}
                      className="w-full rounded-xl border border-cyan-300 bg-cyan-50/30 px-3 py-2 text-xs font-bold"
                    >
                      <option value="">— Build Custom BOM or Select Formula Template —</option>
                      {productionFormulas.map((f) => (
                        <option key={f.id} value={f.id}>
                          [{f.brand}] {f.formula_name} ({f.base_batch_qty} {f.output_uom})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Chemical Rows */}
                  {form.chemical_bom.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-black uppercase text-cyan-800">
                        Chemical Ingredients ({form.chemical_bom.length})
                      </div>
                      {form.chemical_bom.map((row, idx) => (
                        <div key={`cs-ch-${idx}`} className="grid grid-cols-12 gap-2 items-center p-2 rounded-xl bg-cyan-50/40 border border-cyan-200">
                          <select
                            value={row.material}
                            onChange={(e) => {
                              const m = e.target.value;
                              const cat = chemicalCatalog.find((c) => c.name === m);
                              setForm((p) => ({
                                ...p,
                                chemical_bom: p.chemical_bom.map((r, i) =>
                                  i === idx ? { ...r, material: m, uom: cat?.uom || r.uom, unitCost: Number(cat?.unit_price || r.unitCost) } : r
                                )
                              }));
                            }}
                            className="col-span-6 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold"
                          >
                            <option value={row.material}>{row.material}</option>
                            {chemicalCatalog.map((c) => (
                              <option key={c.id} value={c.name}>{c.name} ({c.uom})</option>
                            ))}
                          </select>
                          <input
                            type="number"
                            step="0.1"
                            value={row.qtyPerBaseBatch}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                chemical_bom: p.chemical_bom.map((r, i) =>
                                  i === idx ? { ...r, qtyPerBaseBatch: Number(e.target.value || 0) } : r
                                )
                              }))
                            }
                            className="col-span-3 rounded-lg border border-cyan-300 bg-white px-2 py-1 text-xs font-mono font-black text-center"
                          />
                          <input
                            type="text"
                            value={row.role || ''}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                chemical_bom: p.chemical_bom.map((r, i) => (i === idx ? { ...r, role: e.target.value } : r))
                              }))
                            }
                            className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((p) => ({ ...p, chemical_bom: p.chemical_bom.filter((_, i) => i !== idx) }))
                            }
                            className="col-span-1 flex justify-end text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Packing Rows */}
                  {form.packing_bom.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-black uppercase text-purple-800">
                        Packing Materials ({form.packing_bom.length})
                      </div>
                      {form.packing_bom.map((row, idx) => (
                        <div key={`cs-pk-${idx}`} className="grid grid-cols-12 gap-2 items-center p-2 rounded-xl bg-purple-50/40 border border-purple-200">
                          <select
                            value={row.category}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                packing_bom: p.packing_bom.map((r, i) => (i === idx ? { ...r, category: e.target.value } : r))
                              }))
                            }
                            className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold"
                          >
                            {PACKING_CATEGORIES.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                          <select
                            value={row.material}
                            onChange={(e) => {
                              const m = e.target.value;
                              const pk = PK_ITEMS_FULL.find((x) => x.n === m);
                              setForm((p) => ({
                                ...p,
                                packing_bom: p.packing_bom.map((r, i) =>
                                  i === idx ? { ...r, material: m, unitCost: Number(pk?.r || r.unitCost) } : r
                                )
                              }));
                            }}
                            className="col-span-5 rounded-lg border border-purple-300 bg-white px-2 py-1 text-xs font-bold"
                          >
                            <option value={row.material}>{row.material}</option>
                            {PK_ITEMS_FULL.map((pk) => (
                              <option key={pk.n} value={pk.n}>[{pk.c}] {pk.n}</option>
                            ))}
                          </select>
                          <input
                            type="number"
                            step="0.25"
                            value={row.ratioPerUnit}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                packing_bom: p.packing_bom.map((r, i) => (i === idx ? { ...r, ratioPerUnit: Number(e.target.value || 1) } : r))
                              }))
                            }
                            className="col-span-2 rounded-lg border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono text-center"
                            title="Ratio/Unit"
                          />
                          <input
                            type="number"
                            min="1"
                            max="100"
                            value={row.sharePct ?? 100}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                packing_bom: p.packing_bom.map((r, i) => (i === idx ? { ...r, sharePct: Number(e.target.value || 100) } : r))
                              }))
                            }
                            className="col-span-1 rounded-lg border border-purple-300 bg-white px-1 py-1 text-xs font-mono text-center"
                            title="Share %"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((p) => ({ ...p, packing_bom: p.packing_bom.filter((_, i) => i !== idx) }))
                            }
                            className="col-span-1 flex justify-end text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Submit Bar */}
            <div className="flex items-center justify-end gap-3">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-black inline-flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>
                  {saving
                    ? 'Saving & Syncing ERP...'
                    : setupScope === 'brand_only'
                      ? 'Register Brand Across ERP'
                      : 'Complete Catalog Setup & Sync All Modules'}
                </span>
              </button>
            </div>
          </div>

          {/* RIGHT PANE: Real-Time Relational Sync & Live Batch Intelligence */}
          <div className="xl:col-span-5 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                  <Calculator className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Live Catalog Setup Intelligence</span>
                </h3>
                {setupScope === 'brand_and_product' && (
                  <div className="flex items-center gap-1">
                    {[500, 1000, 2000, 5000].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, simBatchVol: v }))}
                        className={`px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                          Number(form.simBatchVol) === v
                            ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {v >= 1000 ? `${v / 1000}K` : v}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Atomic Relational Sync Blueprint */}
              <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2 text-[11px]">
                <div className="font-black text-blue-950 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Atomic Relational Cascade Targets</span>
                </div>
                <div className="space-y-1 text-blue-900">
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      Brand Registry: <strong>{effectiveBrandCode || 'Pending Code'}</strong>{' '}
                      ({brandMode === 'new' || setupScope === 'brand_only' ? 'Creates New Brand' : 'Existing Brand'})
                    </span>
                  </div>
                  {setupScope === 'brand_and_product' && (
                    <>
                      <div className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Brand &amp; Product Master SKU: <strong className="font-mono">{autoSkuPreview}</strong></span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Auto-registers in <strong>Main Godown FG Catalog</strong></span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Auto-syncs BOM to <strong>Production &amp; Formulas</strong></span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {setupScope === 'brand_and_product' && (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Batch Output</div>
                      <div className="text-lg font-black font-mono text-slate-900">
                        {fmtNum(liveSim.baseUnits)} NOS
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-blue-200">
                      <div className="text-[10px] font-bold uppercase text-blue-700">Max Buildable</div>
                      <div className="text-lg font-black font-mono text-[#1D4ED8]">
                        {fmtNum(liveSim.maxBuildableBatch)} {form.pack_unit}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-emerald-200">
                      <div className="text-[10px] font-bold uppercase text-emerald-700">Est. Unit Cost</div>
                      <div className="text-lg font-black font-mono text-emerald-800">
                        {fmtCurrency(liveSim.unitCost)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-amber-200">
                      <div className="text-[10px] font-bold uppercase text-amber-800">Gross Margin</div>
                      <div className="text-lg font-black font-mono text-amber-900">
                        {liveSim.marginPct}%
                      </div>
                    </div>
                  </div>

                  {/* Live BOM Preview List */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="px-3.5 py-2 bg-slate-900 text-white text-[11px] font-bold flex justify-between">
                      <span>Simulated Run ({fmtNum(liveSim.batchVol)} {form.pack_unit})</span>
                      <span>{liveSim.chemLines.length + liveSim.packLines.length} BOM Lines</span>
                    </div>
                    <div className="divide-y divide-slate-100 max-h-[320px] overflow-y-auto text-[11px]">
                      {liveSim.chemLines.length === 0 && liveSim.packLines.length === 0 ? (
                        <div className="p-6 text-center text-slate-400">
                          Pull a Production Formula or add Chemical &amp; Packing BOM lines on the left to preview live batch requirements.
                        </div>
                      ) : (
                        <>
                          {liveSim.chemLines.map((cl) => (
                            <div key={cl.key} className="px-3 py-2 flex items-center justify-between gap-2">
                              <div>
                                <span className="px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-800 text-[9px] font-black uppercase mr-1.5">CHEM</span>
                                <span className="font-bold text-slate-900">{cl.material}</span>
                              </div>
                              <div className="text-right font-mono">
                                <div className="font-black text-slate-900">{fmtNum(cl.reqQty, 2)} {cl.uom}</div>
                                <div className={`text-[10px] font-bold ${cl.short > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                  {cl.short > 0 ? `Short ${fmtNum(cl.short, 1)}` : `✓ ${fmtNum(cl.avail, 1)}`}
                                </div>
                              </div>
                            </div>
                          ))}
                          {liveSim.packLines.map((pl) => (
                            <div key={pl.key} className="px-3 py-2 flex items-center justify-between gap-2">
                              <div>
                                <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-800 text-[9px] font-black uppercase mr-1.5">{pl.category}</span>
                                <span className="font-bold text-slate-900">{pl.material}</span>
                              </div>
                              <div className="text-right font-mono">
                                <div className="font-black text-slate-900">{fmtNum(pl.reqQty)} {pl.uom}</div>
                                <div className={`text-[10px] font-bold ${pl.short > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                  {pl.short > 0 ? `Short ${fmtNum(pl.short)}` : `✓ ${fmtNum(pl.avail)}`}
                                </div>
                              </div>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </form>
      )}

      {/* =====================================================================
          MODE 2: MANAGE EXISTING BRANDS (SUPER ADMIN ONLY)
         ===================================================================== */}
      {activeMode === 'brands' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {fgBrands.map((b) => {
            const isEd = editingBrand?.id === b.id;
            return (
              <div key={b.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
                {isEd ? (
                  <form onSubmit={handleUpdateExistingBrand} className="space-y-2.5">
                    <input
                      type="text"
                      required
                      value={editingBrand.code}
                      onChange={(e) => setEditingBrand((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                      className="w-full rounded-lg border border-blue-300 px-2.5 py-1.5 text-xs font-mono font-black uppercase"
                    />
                    <input
                      type="text"
                      required
                      value={editingBrand.name}
                      onChange={(e) => setEditingBrand((p) => ({ ...p, name: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold"
                    />
                    <input
                      type="text"
                      value={editingBrand.description}
                      onChange={(e) => setEditingBrand((p) => ({ ...p, description: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingBrand(null)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-black cursor-pointer"
                      >
                        Save Cascade
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-black">{b.code}</span>
                      <button
                        type="button"
                        onClick={() => setEditingBrand({ ...b })}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                        title="Edit Brand"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </div>
                    <h4 className="text-sm font-black text-slate-900">{b.name}</h4>
                    <p className="text-xs text-slate-500">{b.description || 'Enterprise Brand Portfolio'}</p>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* =====================================================================
          MODE 3: SMART ORPHAN FG SKU AUTO-SYNC
         ===================================================================== */}
      {activeMode === 'sync' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Unlinked Main Godown FG SKUs ({orphanFgSkus.length})
              </h3>
              <p className="text-xs text-slate-500">
                Finished Goods SKUs currently in Main Godown FG without a relational Brand &amp; Product Master profile. Onboard individually or bulk-sync all with auto-detected pack size, family &amp; formula matching.
              </p>
            </div>
            {orphanFgSkus.length > 0 && (
              <button
                type="button"
                disabled={syncingAll}
                onClick={handleBulkAutoSync}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                <span>{syncingAll ? 'Syncing All...' : `Bulk Auto-Sync All ${orphanFgSkus.length} SKUs`}</span>
              </button>
            )}
          </div>

          {orphanFgSkus.length === 0 ? (
            <div className="p-10 text-center bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-1.5">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <div className="text-sm font-black text-emerald-950">100% ERP Catalog Coverage Achieved</div>
              <p className="text-xs text-emerald-800">
                Every active Finished Goods SKU in Main Godown FG is relationally linked to Brand &amp; Product Master.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[460px] overflow-y-auto">
              {orphanFgSkus.map((fg) => (
                <div key={fg.id} className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 text-xs">
                  <div>
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-black mr-2">
                      {fg.brand}
                    </span>
                    <span className="font-bold text-slate-900">{fg.name}</span>
                    <span className="text-[11px] text-slate-500 ml-2">
                      ({fg.pcs_per_box || fg.carton_packing ? `${fg.pcs_per_box ?? fg.carton_packing} Pcs/Box` : 'N/A Bulk'} • ₹{fmtNum(fg.unit_price)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadOrphanIntoStudio(fg)}
                    className="px-3 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-[11px] font-black cursor-pointer shrink-0"
                  >
                    Configure in Studio →
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
