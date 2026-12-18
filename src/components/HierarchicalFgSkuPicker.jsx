import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Check,
  Tag,
  Layers,
  Package,
  X,
  Plus,
  ChevronRight,
  RotateCcw
} from 'lucide-react';

/**
 * Canonical Finished Goods Product Type Taxonomy (Brand -> Category/Type -> Filtered SKUs)
 */
export const HIERARCHICAL_FG_TYPES = [
  { id: 'DISH', label: 'Dish', keywords: ['dishwash', 'dish wash', 'dishine', 'spotex'] },
  { id: 'MATIC', label: 'Matic', keywords: ['matic'] },
  { id: 'BATHROOM', label: 'Bathroom', keywords: ['bathroom', 'tc+bc'] },
  { id: 'TOILET', label: 'Toilet', keywords: ['toilet', 'tc+fc'] },
  { id: 'FLOOR_PHENYLE', label: 'Floor & Phenyle', keywords: ['floor', 'flow cleaner', 'phenyle', 'phenyl'] },
  { id: 'DETERGENT_SOAP', label: 'Detergent & Soap', keywords: ['detergent', 'washing soap', 'laundry'] },
  { id: 'BLEACH', label: 'Bleach / Clorux', keywords: ['clorux', 'bleach'] },
  { id: 'SOAP_OIL', label: 'Soap Oil', keywords: ['soap oil', 'hand soap'] }
];

export function classifyFgProductType(itemName = '', explicitCategory = '') {
  const n = `${itemName} ${explicitCategory}`.toLowerCase();
  if (n.includes('dishwash') || n.includes('dish wash') || n.includes('dishine') || n.includes('spotex')) {
    return { id: 'DISH', label: 'Dish' };
  }
  if (n.includes('matic')) {
    return { id: 'MATIC', label: 'Matic' };
  }
  if (n.includes('bathroom') || n.includes('tc+bc')) {
    return { id: 'BATHROOM', label: 'Bathroom' };
  }
  if (n.includes('toilet') || n.includes('tc+fc')) {
    return { id: 'TOILET', label: 'Toilet' };
  }
  if (n.includes('soap oil') || n.includes('hand soap')) {
    return { id: 'SOAP_OIL', label: 'Soap Oil' };
  }
  if (n.includes('clorux') || n.includes('bleach')) {
    return { id: 'BLEACH', label: 'Bleach / Clorux' };
  }
  if (n.includes('phenyle') || n.includes('phenyl') || n.includes('floor') || n.includes('flow cleaner')) {
    return { id: 'FLOOR_PHENYLE', label: 'Floor & Phenyle' };
  }
  if (n.includes('detergent') || n.includes('washing soap') || n.includes('laundry')) {
    return { id: 'DETERGENT_SOAP', label: 'Detergent & Soap' };
  }
  return { id: 'OTHER', label: 'General FG' };
}

const fmtQty = (v, dec = 1) => {
  const num = Number(v || 0);
  if (Number.isNaN(num)) return '0';
  if (Math.abs(num - Math.round(num)) < 0.005) return Math.round(num).toLocaleString('en-IN');
  return num.toLocaleString('en-IN', { maximumFractionDigits: dec });
};

/**
 * HierarchicalFgSkuPicker
 * Strict 3-step cascading filter system for Finished Goods SKUs:
 *   Step 1: Select Brand -> Isolates ONLY that brand (hides all other brands) and filters categories & SKUs strictly to it
 *   Step 2: Select Product Category (Dish, Matic, Bathroom, Toilet, etc.) -> Isolates ONLY that category (hides all other categories) and displays strictly its SKUs
 *   Step 3: Select SKU from the isolated filtered list with live current stock (Units, Boxes, Pack/Bx, Health)
 */
export function HierarchicalFgSkuPicker({
  items = [],
  selectedSkuName = '',
  onSelectSku,
  movementType = 'out', // 'in' | 'out' | 'dmg'
  compact = false,
  multiAddMode = false,
  addedSkuNames = [],
  maxListHeightClass = 'max-h-56'
}) {
  const normalizedItems = useMemo(() => {
    return (items || []).map((raw) => {
      const name = raw.n || raw.name || '';
      const brand = raw.c || raw.brand || 'NYGRA';
      const stock = Number(raw.stock ?? 0);
      const packSize = Number(raw.packSize || raw.packMultiplier || 12);
      const boxes =
        raw.boxes !== undefined
          ? Number(raw.boxes)
          : raw.boxesAvail !== undefined
            ? Number(raw.boxesAvail)
            : +(Math.max(0, stock) / Math.max(1, packSize)).toFixed(1);
      const uom = raw.u || raw.uom || 'Units';
      const unitPrice = Number(raw.unitPrice || raw.unit_price || 180);
      const status =
        raw.status ||
        (stock <= 0 ? 'Critical' : stock <= 30 ? 'Low Stock' : 'Healthy');
      const productType = classifyFgProductType(name, raw.category || '');
      return {
        raw,
        name,
        brand,
        stock,
        boxes,
        packSize,
        uom,
        unitPrice,
        status,
        typeId: productType.id,
        typeLabel: productType.label
      };
    });
  }, [items]);

  const [selectedBrand, setSelectedBrand] = useState('ALL');
  const [selectedType, setSelectedType] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSkuIsolated, setIsSkuIsolated] = useState(false);

  // Step 1: Available Brands with live SKU counts
  const brandOptions = useMemo(() => {
    const counts = new Map();
    normalizedItems.forEach((it) => {
      counts.set(it.brand, (counts.get(it.brand) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([code, count]) => ({ code, label: code, count }))
      .sort((a, b) => b.count - a.count);
  }, [normalizedItems]);

  // Strict Step 1 output: SKUs belonging ONLY to selected brand (or all if none selected)
  const brandFilteredItems = useMemo(() => {
    if (selectedBrand === 'ALL') return normalizedItems;
    return normalizedItems.filter((it) => it.brand === selectedBrand);
  }, [normalizedItems, selectedBrand]);

  // Strict Step 2 options: Categories belonging ONLY to selected brand
  const typeOptions = useMemo(() => {
    const counts = new Map();
    brandFilteredItems.forEach((it) => {
      const prev = counts.get(it.typeId);
      counts.set(it.typeId, { id: it.typeId, label: it.typeLabel, count: (prev?.count || 0) + 1 });
    });
    const ordered = [];
    HIERARCHICAL_FG_TYPES.forEach((def) => {
      if (counts.has(def.id)) {
        ordered.push(counts.get(def.id));
        counts.delete(def.id);
      }
    });
    counts.forEach((val) => ordered.push(val));
    return ordered;
  }, [brandFilteredItems]);

  // Strict Step 3 output: SKUs belonging ONLY to selected brand AND selected category
  const filteredSkus = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return brandFilteredItems.filter((it) => {
      if (selectedType !== 'ALL' && it.typeId !== selectedType) return false;
      if (q && !`${it.name} ${it.brand} ${it.typeLabel}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [brandFilteredItems, selectedType, searchTerm]);

  // Keep selectedType valid if items/brand change
  useEffect(() => {
    if (selectedType !== 'ALL' && !typeOptions.some((t) => t.id === selectedType)) {
      setSelectedType('ALL');
    }
  }, [typeOptions, selectedType]);

  // Auto-sync calculator selection in Single-SKU mode when cascading filters narrow away the previous SKU
  const autoSelectFirstMatch = (nextBrand, nextType) => {
    if (multiAddMode || typeof onSelectSku !== 'function') return;
    const matches = normalizedItems.filter((it) => {
      if (nextBrand !== 'ALL' && it.brand !== nextBrand) return false;
      if (nextType !== 'ALL' && it.typeId !== nextType) return false;
      return true;
    });
    if (matches.length > 0 && !matches.some((m) => m.name === selectedSkuName)) {
      onSelectSku(matches[0].name, matches[0]);
    }
  };

  const handleSelectBrand = (brandCode) => {
    setSelectedBrand(brandCode);
    setSelectedType('ALL');
    setSearchTerm('');
    setIsSkuIsolated(false);
    autoSelectFirstMatch(brandCode, 'ALL');
  };

  const handleClearBrand = () => {
    setSelectedBrand('ALL');
    setSelectedType('ALL');
    setSearchTerm('');
    setIsSkuIsolated(false);
  };

  const handleSelectType = (typeId) => {
    setSelectedType(typeId);
    setSearchTerm('');
    setIsSkuIsolated(false);
    autoSelectFirstMatch(selectedBrand, typeId);
  };

  const handleClearType = () => {
    setSelectedType('ALL');
    setSearchTerm('');
    setIsSkuIsolated(false);
    autoSelectFirstMatch(selectedBrand, 'ALL');
  };

  const handlePickSku = (it) => {
    if (onSelectSku) onSelectSku(it.name, it);
    if (!multiAddMode) {
      setSelectedBrand(it.brand);
      setSelectedType(it.typeId);
      setSearchTerm('');
      setIsSkuIsolated(true);
    }
  };

  const handleClearSkuIsolation = () => {
    setIsSkuIsolated(false);
    setSearchTerm('');
  };

  const addedSet = useMemo(() => new Set(addedSkuNames || []), [addedSkuNames]);
  const selectedSkuObj = useMemo(
    () => normalizedItems.find((it) => it.name === selectedSkuName) || null,
    [normalizedItems, selectedSkuName]
  );
  const selectedTypeObj = useMemo(
    () => typeOptions.find((t) => t.id === selectedType) || null,
    [typeOptions, selectedType]
  );
  const selectedBrandObj = useMemo(
    () => brandOptions.find((b) => b.code === selectedBrand) || null,
    [brandOptions, selectedBrand]
  );

  const showOnlySelectedSku = !multiAddMode && isSkuIsolated && Boolean(selectedSkuObj);
  const hasActiveFilter = selectedBrand !== 'ALL' || selectedType !== 'ALL' || showOnlySelectedSku || Boolean(searchTerm.trim());

  return (
    <div className={`rounded-xl border border-slate-200/90 bg-slate-50/70 ${compact ? 'p-3 space-y-2.5' : 'p-3.5 space-y-3'}`}>
      {/* LIVE CASCADING FILTER BREADCRUMB BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
        <div className="flex flex-wrap items-center gap-1 text-[11px] font-bold text-slate-600">
          <button
            type="button"
            onClick={handleClearBrand}
            className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
              selectedBrand === 'ALL'
                ? 'bg-slate-800 text-white'
                : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            All Brands ({normalizedItems.length})
          </button>

          {selectedBrand !== 'ALL' && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <button
                type="button"
                onClick={handleClearType}
                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  selectedType === 'ALL'
                    ? 'bg-[#0F3460] text-white'
                    : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                }`}
              >
                {selectedBrand} ({brandFilteredItems.length})
              </button>
            </>
          )}

          {selectedType !== 'ALL' && selectedTypeObj && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <button
                type="button"
                onClick={handleClearSkuIsolation}
                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  showOnlySelectedSku
                    ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-emerald-700 text-white'
                }`}
              >
                {selectedTypeObj.label} ({filteredSkus.length})
              </button>
            </>
          )}

          {showOnlySelectedSku && selectedSkuObj && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white truncate max-w-[220px]" title={selectedSkuObj.name}>
                {selectedSkuObj.name}
              </span>
            </>
          )}
        </div>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={handleClearBrand}
            className="px-2 py-0.5 rounded-md bg-white hover:bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-600 inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Filters</span>
          </button>
        )}
      </div>

      {/* STEP 1: CASCADING BRAND PICKER (Hides all other brands once a specific brand is selected) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-800">
            <span className="w-4 h-4 rounded bg-indigo-600 text-white text-[9px] font-black inline-flex items-center justify-center">
              1
            </span>
            <Tag className="w-3 h-3 text-indigo-600" />
            <span>{selectedBrand === 'ALL' ? 'Select Brand' : 'Selected Brand (Isolated)'}</span>
          </div>
          {selectedBrand !== 'ALL' ? (
            <button
              type="button"
              onClick={handleClearBrand}
              className="text-[10px] font-bold text-indigo-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Change Brand</span>
            </button>
          ) : (
            <span className="text-[10px] font-semibold text-slate-400">
              Pick a brand to hide unrelated categories &amp; SKUs
            </span>
          )}
        </div>

        {selectedBrand !== 'ALL' && selectedBrandObj ? (
          /* Isolated Selected Brand Pill — All other brands are hidden */
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0F3460] text-white shadow-2xs">
            <div className="flex items-center gap-2 min-w-0">
              <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span className="text-xs font-extrabold truncate">{selectedBrandObj.label}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/15 font-bold">
                {selectedBrandObj.count} SKUs · {typeOptions.length} {typeOptions.length === 1 ? 'Category' : 'Categories'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleClearBrand}
              className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
              title="Clear brand filter to show all brands"
            >
              <X className="w-3 h-3" />
              <span>Switch</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {brandOptions.map((b) => (
              <button
                key={b.code}
                type="button"
                onClick={() => handleSelectBrand(b.code)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer border inline-flex items-center gap-1.5 bg-white text-slate-700 border-slate-200 hover:border-[#0F3460] hover:bg-blue-50/60 hover:text-[#0F3460]"
              >
                <span>{b.label}</span>
                <span className="text-[9px] px-1.5 py-0.2 rounded-full font-extrabold bg-slate-100 text-slate-500">
                  {b.count}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* STEP 2: CASCADING PRODUCT CATEGORY PICKER (Shows ONLY categories for selected brand; hides all others once a category is selected) */}
      <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
            <span className="w-4 h-4 rounded bg-emerald-600 text-white text-[9px] font-black inline-flex items-center justify-center">
              2
            </span>
            <Layers className="w-3 h-3 text-emerald-600" />
            <span>
              {selectedType === 'ALL'
                ? selectedBrand === 'ALL'
                  ? 'Select Product Category'
                  : `${selectedBrand} Categories Only`
                : 'Selected Product Category (Isolated)'}
            </span>
          </div>
          {selectedType !== 'ALL' ? (
            <button
              type="button"
              onClick={handleClearType}
              className="text-[10px] font-bold text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Change Category</span>
            </button>
          ) : (
            <span className="text-[10px] font-semibold text-slate-400">
              {typeOptions.length} {typeOptions.length === 1 ? 'category' : 'categories'} available
            </span>
          )}
        </div>

        {selectedType !== 'ALL' && selectedTypeObj ? (
          /* Isolated Selected Category Pill — All other categories are hidden */
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-700 text-white shadow-2xs">
            <div className="flex items-center gap-2 min-w-0">
              <Check className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
              <span className="text-xs font-extrabold truncate">{selectedTypeObj.label}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/15 font-bold">
                {selectedTypeObj.count} {selectedTypeObj.count === 1 ? 'SKU' : 'SKUs'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleClearType}
              className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
              title="Clear category filter to show all categories for this brand"
            >
              <X className="w-3 h-3" />
              <span>Switch</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {typeOptions.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectType(t.id)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer border inline-flex items-center gap-1.5 bg-white text-slate-700 border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/70 hover:text-emerald-900"
              >
                <span>{t.label}</span>
                <span className="text-[9px] px-1.5 py-0.2 rounded-full font-extrabold bg-slate-100 text-slate-500">
                  {t.count}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* STEP 3: STRICTLY FILTERED SKU LIST — Once a SKU is selected, displays ONLY that item and hides all other unselected SKUs */}
      <div className="space-y-2 pt-2 border-t border-slate-200/70">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-700">
            <span className="w-4 h-4 rounded bg-slate-800 text-white text-[9px] font-black inline-flex items-center justify-center">
              3
            </span>
            <Package className="w-3 h-3 text-slate-600" />
            <span>
              {showOnlySelectedSku
                ? 'Selected Finished Good SKU (Isolated)'
                : multiAddMode
                  ? `Add Filtered SKU to Voucher (${filteredSkus.length})`
                  : `Select Finished Good SKU (${filteredSkus.length})`}
            </span>
          </div>

          {showOnlySelectedSku ? (
            <button
              type="button"
              onClick={handleClearSkuIsolation}
              className="text-[10px] font-bold text-[#0F3460] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Change SKU</span>
            </button>
          ) : (
            <div className="relative flex-1 max-w-xs min-w-[160px]">
              <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search within filtered SKUs..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-7 pr-7 py-1 text-[11px] font-medium text-slate-800 focus:border-[#0F3460] focus:outline-none"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {showOnlySelectedSku && selectedSkuObj ? (() => {
          const it = selectedSkuObj;
          const isZeroOut = (movementType === 'out' || movementType === 'dmg') && it.stock <= 0;
          const stockTone =
            it.stock <= 0 || it.status === 'Critical'
              ? 'text-rose-700 bg-rose-50 border-rose-200'
              : it.status === 'Low Stock'
                ? 'text-amber-800 bg-amber-50 border-amber-200'
                : 'text-emerald-800 bg-emerald-50 border-emerald-200';
          return (
            /* Isolated Selected SKU Card — All other unselected SKUs are hidden */
            <div className="rounded-xl border-2 border-[#0F3460] bg-[#EFF6FF]/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-[#0F3460] text-white inline-flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5" />
                  </span>
                  <span className="text-xs font-extrabold text-[#0F3460] truncate">
                    {it.name}
                  </span>
                  {isZeroOut && (
                    <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 uppercase">
                      Out of Stock
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-600 mt-1">
                  <span className="font-bold text-indigo-700 bg-white border border-indigo-200 px-1.5 py-0.2 rounded">
                    {it.brand}
                  </span>
                  <span className="font-semibold text-emerald-700 bg-white border border-emerald-200 px-1.5 py-0.2 rounded">
                    {it.typeLabel}
                  </span>
                  <span className="font-mono text-slate-600">
                    {it.packSize} {it.uom}/bx
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono text-slate-700 font-semibold">₹{it.unitPrice}/u</span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className={`px-2.5 py-1 rounded-lg border text-right ${stockTone}`}>
                  <div className="text-[11px] font-mono font-black leading-tight whitespace-nowrap">
                    {fmtQty(it.stock)} <span className="text-[9px] font-semibold">{it.uom}</span>
                  </div>
                  <div className="text-[9px] font-semibold opacity-80 whitespace-nowrap">
                    {fmtQty(it.boxes, 1)} Boxes · {it.status}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClearSkuIsolation}
                  className="px-2.5 py-1.5 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  title="Show other filtered SKUs to switch selection"
                >
                  <X className="w-3 h-3" />
                  <span>Switch</span>
                </button>
              </div>
            </div>
          );
        })() : (
          <div className={`rounded-xl border border-slate-200 bg-white overflow-hidden ${maxListHeightClass} overflow-y-auto divide-y divide-slate-100`}>
            {filteredSkus.length === 0 ? (
              <div className="p-4 text-center text-xs font-semibold text-slate-400">
                No Finished Goods SKUs match this Brand &amp; Category selection.
              </div>
            ) : (
              filteredSkus.map((it) => {
                const isSelected = !multiAddMode && it.name === selectedSkuName;
                const isAlreadyAdded = multiAddMode && addedSet.has(it.name);
                const isZeroOut = (movementType === 'out' || movementType === 'dmg') && it.stock <= 0;
                const stockTone =
                  it.stock <= 0 || it.status === 'Critical'
                    ? 'text-rose-700 bg-rose-50 border-rose-200'
                    : it.status === 'Low Stock'
                      ? 'text-amber-800 bg-amber-50 border-amber-200'
                      : 'text-emerald-800 bg-emerald-50 border-emerald-200';

                return (
                  <button
                    key={it.name}
                    type="button"
                    onClick={() => handlePickSku(it)}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#EFF6FF] ring-1 ring-inset ring-blue-300'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`text-xs font-bold truncate ${isSelected ? 'text-[#0F3460]' : 'text-slate-900'}`}>
                          {it.name}
                        </span>
                        {isZeroOut && (
                          <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 uppercase">
                            Out of Stock
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 mt-0.5">
                        <span className="font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded">
                          {it.brand}
                        </span>
                        <span className="font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded">
                          {it.typeLabel}
                        </span>
                        <span className="font-mono text-slate-500">
                          {it.packSize} {it.uom}/bx
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-slate-600">₹{it.unitPrice}/u</span>
                      </div>
                    </div>

                    {/* Real-Time Current Stock Pill */}
                    <div className="flex items-center gap-2 shrink-0">
                      <div className={`px-2.5 py-1 rounded-lg border text-right ${stockTone}`}>
                        <div className="text-[11px] font-mono font-black leading-tight whitespace-nowrap">
                          {fmtQty(it.stock)} <span className="text-[9px] font-semibold">{it.uom}</span>
                        </div>
                        <div className="text-[9px] font-semibold opacity-80 whitespace-nowrap">
                          {fmtQty(it.boxes, 1)} Boxes · {it.status}
                        </div>
                      </div>

                      {multiAddMode ? (
                        <span
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-0.5 ${
                            isAlreadyAdded
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-[#0F3460] text-white'
                          }`}
                        >
                          {isAlreadyAdded ? (
                            <>
                              <Check className="w-3 h-3" /> Added
                            </>
                          ) : (
                            <>
                              <Plus className="w-3 h-3" /> Add
                            </>
                          )}
                        </span>
                      ) : (
                        isSelected && (
                          <span className="w-5 h-5 rounded-full bg-[#0F3460] text-white flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" />
                          </span>
                        )
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default HierarchicalFgSkuPicker;
