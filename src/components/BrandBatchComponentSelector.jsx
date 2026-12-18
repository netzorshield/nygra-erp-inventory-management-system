import React, { useState, useMemo, useEffect, useRef } from 'react';
import { staticOpening } from '../data/staticBaselineGate.js';
import {
  SlidersHorizontal,
  RotateCcw,
  Check,
  AlertTriangle,
  ChevronDown,
  Search,
  X
} from 'lucide-react';
import {
  PHENYLE_COMBO_STICKERS,
  getPhenyleVariantsByBrand,
  getPhenyleComboStickerByBrand
} from '../data/phenyleStickerMaster.js';

const fmtInt = (v) => {
  const n = Number(v || 0);
  if (Number.isNaN(n)) return '0';
  return Math.round(n).toLocaleString('en-IN');
};

// Parse bottle tare weight in grams from SKU string (e.g., "250GM" -> 250, "200g" -> 200, "26g" -> 26)
export function parseBottleWeightGrams(skuName = '') {
  const m = String(skuName).match(/(\d+(?:\.\d+)?)\s*(?:gm|gms|g)\b/i);
  if (m) return Number(m[1]);
  const lower = String(skuName).toLowerCase();
  if (lower.includes('5000') || lower.includes('5ltr') || lower.includes('5 l')) return 220;
  if (lower.includes('1000') || lower.includes('1 l')) return 32;
  return 28;
}

export function buildDefaultBatchConfigForKit(kit) {
  if (!kit || !kit.id) {
    return {
      includeBottle: true,
      bottleSku: '',
      includeOuterCap: false,
      outerCapSku: '',
      includeInnerCap: false,
      innerCapSku: '',
      stickerMode: 'SINGLE',
      primaryStickerSku: '',
      selectedFlavourCodes: ['JAS', 'ROS', 'LMG', 'LAV', 'LEM'],
      includeComboSticker: false,
      comboStickerSku: ''
    };
  }
  const comps = Array.isArray(kit.components) ? kit.components : [];
  const outerCapComp = comps.find((c) => c.type === 'CLOSURE_CAP');
  const innerCapComp = comps.find((c) => c.type === 'CLOSURE_INNER_CAP');
  const labelComp = comps.find((c) => c.type === 'LABEL_STICKER');
  const comboComp = comps.find((c) => c.type === 'COMBO_STICKER');
  const famLower = `${kit.productFamily || ''} ${kit.product || ''}`.toLowerCase();
  const isPhenyle = kit.closureSystem === 'PHENYL_DUAL_CAP' || famLower.includes('phenyl');
  const isPouch = kit.closureSystem === 'POUCH_HEAT_SEAL' || famLower.includes('powder');

  const bUpper = String(kit.brand || 'NYGRA').toUpperCase();
  const phenyleBrandKey = bUpper.includes('PERINNA')
    ? 'PERINNA'
    : bUpper.includes('OMOS')
      ? 'OMOS'
      : bUpper.includes('SPOTEX')
        ? 'SPOTEX'
        : bUpper.includes('RUBIZ')
          ? 'RUBIZ'
          : 'NYGRA';
  const phenyleVariants = getPhenyleVariantsByBrand(phenyleBrandKey);
  const defaultComboMeta = getPhenyleComboStickerByBrand(phenyleBrandKey);

  const savedStickerMode =
    kit.stickerMode === 'SINGLE' || kit.stickerMode === 'MULTI_FLAVOUR'
      ? kit.stickerMode
      : isPhenyle
        ? 'MULTI_FLAVOUR'
        : 'SINGLE';
  const savedFlavourCodes =
    Array.isArray(kit.selectedFlavourCodes) && kit.selectedFlavourCodes.length > 0
      ? kit.selectedFlavourCodes
      : phenyleVariants.map((v) => v.fragranceCode);

  return {
    includeBottle:
      typeof kit.includeBottle === 'boolean'
        ? kit.includeBottle && Boolean(kit.defaultBottleSku)
        : !isPouch && Boolean(kit.defaultBottleSku),
    bottleSku: kit.defaultBottleSku || '',
    includeOuterCap: Boolean(outerCapComp),
    outerCapSku: outerCapComp?.material || '',
    includeInnerCap: Boolean(innerCapComp),
    innerCapSku: innerCapComp?.material || '',
    stickerMode: savedStickerMode,
    primaryStickerSku: labelComp?.material || phenyleVariants[0]?.skuName || '',
    selectedFlavourCodes: savedFlavourCodes,
    includeComboSticker: Boolean(kit.isComboSKU || comboComp),
    comboStickerSku: comboComp?.material || defaultComboMeta?.skuName || ''
  };
}

// Reusable Compact Industrial ERP Searchable Dropdown with Keyboard Autocomplete
function CascadingSearchSelect({
  stepNumber,
  label,
  value,
  options = [],
  onChange,
  placeholder = 'Select...',
  disabled = false,
  emptyText = 'No matching options'
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const selectedOption = options.find((o) => o.value === value) || null;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        String(o.label || '').toLowerCase().includes(q) ||
        String(o.sublabel || '').toLowerCase().includes(q) ||
        String(o.badge || '').toLowerCase().includes(q)
    );
  }, [options, query]);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [query, open]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (opt) => {
    onChange(opt.value);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        filteredOptions.length > 0 ? (prev + 1) % filteredOptions.length : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        filteredOptions.length > 0
          ? (prev - 1 + filteredOptions.length) % filteredOptions.length
          : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredOptions[highlightedIdx]) {
        handleSelect(filteredOptions[highlightedIdx]);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery('');
    }
  };

  return (
    <div ref={containerRef} className="relative flex-1 min-w-[175px]">
      <label className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
        <span className="inline-flex items-center gap-1">
          <span className="w-4 h-4 rounded-full bg-slate-900 text-white text-[9px] font-black inline-flex items-center justify-center">
            {stepNumber}
          </span>
          <span>{label}</span>
        </span>
        <span className="font-mono text-[9px] text-slate-400">{options.length} opt</span>
      </label>

      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => {
            const next = !prev;
            if (next) {
              setTimeout(() => inputRef.current?.focus(), 10);
            }
            return next;
          });
        }}
        onKeyDown={handleKeyDown}
        className={`w-full rounded-xl border px-3 py-2 text-left text-xs font-extrabold flex items-center justify-between gap-2 transition cursor-pointer ${
          disabled
            ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
            : open
              ? 'bg-white border-[#1D4ED8] ring-2 ring-blue-500/15 text-slate-900'
              : 'bg-slate-50/80 hover:bg-white border-slate-300 text-slate-900'
        }`}
      >
        <div className="min-w-0 flex items-center gap-1.5 truncate">
          <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
          {selectedOption?.badge && (
            <span className="px-1.5 py-0.2 rounded bg-[#EFF6FF] text-[#1D4ED8] border border-blue-200 text-[9px] font-black shrink-0">
              {selectedOption.badge}
            </span>
          )}
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180 text-[#1D4ED8]' : ''
          }`}
        />
      </button>

      {open && !disabled && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl z-50 overflow-hidden min-w-[240px]">
          <div className="p-2 border-b border-slate-100 bg-slate-50/70 flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Search ${label.toLowerCase()}...`}
              className="w-full bg-transparent text-xs font-semibold text-slate-900 placeholder-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="max-h-56 overflow-y-auto py-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-3 text-xs text-slate-400 text-center">{emptyText}</div>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIdx;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onClick={() => handleSelect(opt)}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                      isSelected
                        ? 'bg-[#EFF6FF] text-[#1D4ED8] font-black'
                        : isHighlighted
                          ? 'bg-slate-100 text-slate-900 font-bold'
                          : 'text-slate-700 hover:bg-slate-50 font-semibold'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{opt.label}</div>
                      {opt.sublabel && (
                        <div className="text-[10px] text-slate-400 font-medium truncate">
                          {opt.sublabel}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {opt.badge && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[9px] font-mono font-bold text-slate-600">
                          {opt.badge}
                        </span>
                      )}
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function BrandBatchComponentSelector({
  bomKits = [],
  selectedKitId,
  onSelectKitId,
  packItems = [],
  bottleItems = [],
  onSaveBrandKitDefaults,
  notify
}) {
  const [configuratorExpanded, setConfiguratorExpanded] = useState(true);

  const activeKit = useMemo(() => {
    return bomKits.find((k) => k.id === selectedKitId) || bomKits[0] || {};
  }, [bomKits, selectedKitId]);

  const savedKitBaseline = useMemo(
    () => buildDefaultBatchConfigForKit(activeKit),
    [activeKit]
  );

  const [batchConfig, setBatchConfig] = useState(() =>
    buildDefaultBatchConfigForKit(activeKit)
  );

  // Auto-sync whenever the selected BOM kit or its persisted fields change
  useEffect(() => {
    setBatchConfig(buildDefaultBatchConfigForKit(activeKit));
  }, [activeKit]);

  const hasUnsavedChanges = useMemo(() => {
    return JSON.stringify(batchConfig) !== JSON.stringify(savedKitBaseline);
  }, [batchConfig, savedKitBaseline]);

  // Live stock lookup map (packing items + bottles)
  const liveStockMap = useMemo(() => {
    const m = new Map();
    [...(packItems || []), ...(bottleItems || [])].forEach((it) => {
      if (it?.n) m.set(it.n.toLowerCase().trim(), it);
    });
    return m;
  }, [packItems, bottleItems]);

  const kitDropdownOptions = useMemo(() => {
    return (bomKits || []).map((k) => ({
      value: k.id,
      label: `${k.product || k.id} (${k.packSize || 1} ${k.packUnit || 'L'})`,
      sublabel: `${k.id} • Brand: ${k.brand || 'NYGRA'} • ${k.productFamily || 'General'} • ${k.unitsPerCarton || 12}/Box`,
      badge: k.brand || 'NYGRA'
    }));
  }, [bomKits]);

  // Options for Brand-Specific Bottle, Cap, Inner Cap, Primary Sticker & Combo Sticker dropdowns
  const bottleDropdownOptions = useMemo(() => {
    const brandLower = String(activeKit.brand || '').toLowerCase();
    const defaultSku = activeKit.defaultBottleSku || '';
    const sorted = [...(bottleItems || [])].sort((a, b) => {
      if (a.n === defaultSku) return -1;
      if (b.n === defaultSku) return 1;
      const aMatch = a.n.toLowerCase().includes(brandLower.split(' ')[0]) ? 1 : 0;
      const bMatch = b.n.toLowerCase().includes(brandLower.split(' ')[0]) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return a.n.localeCompare(b.n);
    });
    return sorted.map((b) => {
      const wt = parseBottleWeightGrams(b.n);
      const isDefault = b.n === defaultSku;
      return {
        value: b.n,
        label: b.n,
        sublabel: `Tare: ${wt}g • Brand Tag: ${b.brandTag || 'GENERIC'} • Live Stock: ${fmtInt(b.stock)} NOS`,
        badge: isDefault ? `★ BRAND DEFAULT` : `${fmtInt(b.stock)} NOS`
      };
    });
  }, [bottleItems, activeKit]);

  const outerCapOptions = useMemo(() => {
    return [
      {
        value: '',
        label: 'None — Integrated Factory Lid (0 Loose Caps)',
        sublabel: 'HDPE Matic Cans, Toilet Cleaner & Floor Cleaner bottles come with matched lids',
        badge: 'INTEGRATED'
      },
      {
        value: '28 MM PCO Long Neck Cap',
        label: '28 MM PCO Long Neck Cap',
        sublabel: `Phenyle 1L PET Outer Screw Cap (1:1) • Stock: ${fmtInt(liveStockMap.get('28 mm pco long neck cap')?.stock || 0)} NOS`,
        badge: 'PHENYLE'
      },
      {
        value: '28 MM Pull Push Cap Yellow',
        label: '28 MM Pull Push Cap Yellow',
        sublabel: `Dishwash 500mL Pull-Push Dispenser Cap (1:1) • Stock: ${fmtInt(liveStockMap.get('28 mm pull push cap yellow')?.stock || 0)} NOS`,
        badge: 'DISHWASH'
      }
    ];
  }, [liveStockMap]);

  const innerCapOptions = useMemo(() => {
    return [
      {
        value: '',
        label: 'None — No Inner Plug Required',
        sublabel: 'Standard single-cap or integrated-lid closure',
        badge: 'NONE'
      },
      {
        value: '28 MM Inner Cap',
        label: '28 MM Inner Cap (Leak-Proof Plug)',
        sublabel: `Pairs 1:1 with 28 MM PCO Long Neck Cap on Phenyle 1L PET • Stock: ${fmtInt(liveStockMap.get('28 mm inner cap')?.stock || 0)} NOS`,
        badge: 'PHENYLE PLUG'
      }
    ];
  }, [liveStockMap]);

  const stickerDropdownOptions = useMemo(() => {
    const brandToken = String(activeKit.brand || '').toLowerCase().split(' ')[0];
    const allStickers = (packItems || []).filter((it) => it.c === 'Stickers');
    const sorted = [...allStickers].sort((a, b) => {
      const aBrand = a.n.toLowerCase().includes(brandToken) ? 1 : 0;
      const bBrand = b.n.toLowerCase().includes(brandToken) ? 1 : 0;
      if (aBrand !== bBrand) return bBrand - aBrand;
      return a.n.localeCompare(b.n);
    });
    return sorted.map((s) => {
      const isBrandMatch = s.n.toLowerCase().includes(brandToken);
      return {
        value: s.n,
        label: s.n,
        sublabel: `Brand: ${s.brandTag || 'GENERIC'} • Live Stock: ${fmtInt(s.stock)} NOS`,
        badge: isBrandMatch ? `${activeKit.brand} MATCH` : `${fmtInt(s.stock)} NOS`
      };
    });
  }, [packItems, activeKit]);

  const comboStickerDropdownOptions = useMemo(() => {
    const comboList = Object.values(PHENYLE_COMBO_STICKERS).map((cs) => {
      const st = liveStockMap.get(cs.skuName.toLowerCase().trim());
      return {
        value: cs.skuName,
        label: cs.skuName,
        sublabel: `${cs.brandLabel} Twin-Pack Combo Offer Sticker (1 per 2 Bottles) • Stock: ${fmtInt(st?.stock || staticOpening(cs.defaultOpeningStock || 8500))} NOS`,
        badge: cs.brandLabel
      };
    });
    const extraComboStickers = (packItems || [])
      .filter(
        (it) =>
          it.c === 'Stickers' &&
          (it.n.toLowerCase().includes('combo') || it.n.toLowerCase().includes('offer')) &&
          !comboList.some((c) => c.value === it.n)
      )
      .map((s) => ({
        value: s.n,
        label: s.n,
        sublabel: `Promotional / Combo Sticker • Stock: ${fmtInt(s.stock)} NOS`,
        badge: 'PROMO'
      }));
    return [...comboList, ...extraComboStickers];
  }, [packItems, liveStockMap]);

  // Active Phenyle brand variants for multi-flavour selector chips
  const activePhenyleBrandKey = useMemo(() => {
    const bUpper = String(activeKit.brand || 'NYGRA').toUpperCase();
    if (bUpper.includes('PERINNA')) return 'PERINNA';
    if (bUpper.includes('OMOS')) return 'OMOS';
    if (bUpper.includes('SPOTEX')) return 'SPOTEX';
    if (bUpper.includes('RUBIZ')) return 'RUBIZ';
    return 'NYGRA';
  }, [activeKit]);

  const activePhenyleVariants = useMemo(
    () => getPhenyleVariantsByBrand(activePhenyleBrandKey),
    [activePhenyleBrandKey]
  );

  // Smart Brand Compatibility Guard
  const brandCompatibility = useMemo(() => {
    const warnings = [];
    const famLower = `${activeKit.productFamily || ''} ${activeKit.product || ''}`.toLowerCase();
    const isPhenyle = activeKit.closureSystem === 'PHENYL_DUAL_CAP' || famLower.includes('phenyl');
    const isDishwash = activeKit.closureSystem === 'DISHWASH_PULL_PUSH' || famLower.includes('dishwash');
    const defaultBottle = activeKit.defaultBottleSku || '';

    if (
      batchConfig.includeBottle &&
      defaultBottle &&
      batchConfig.bottleSku &&
      batchConfig.bottleSku !== defaultBottle
    ) {
      warnings.push(
        `Bottle override active: "${batchConfig.bottleSku}" differs from ${activeKit.brand} saved default ("${defaultBottle}").`
      );
    }
    if (isPhenyle && batchConfig.includeOuterCap && batchConfig.outerCapSku === '28 MM Pull Push Cap Yellow') {
      warnings.push(
        'Closure mismatch: 28 MM Pull Push Cap Yellow is for 500mL Dishwash — Phenyle requires 28 MM PCO Long Neck Cap.'
      );
    }
    if (isPhenyle && batchConfig.includeOuterCap && !batchConfig.includeInnerCap) {
      warnings.push(
        'Phenyle Leak-Proof Alert: 1L Phenyle PET requires 28 MM Inner Cap (Plug) paired 1:1 with PCO Outer Cap.'
      );
    }
    if (isDishwash && batchConfig.includeOuterCap && batchConfig.outerCapSku === '28 MM PCO Long Neck Cap') {
      warnings.push(
        'Closure mismatch: 500mL Dishwash uses 28 MM Pull Push Cap Yellow, not PCO Long Neck Cap.'
      );
    }
    return {
      isMatched: warnings.length === 0,
      warnings
    };
  }, [batchConfig, activeKit]);

  if (!activeKit?.id) return null;

  const isPhenyleKit =
    activeKit.closureSystem === 'PHENYL_DUAL_CAP' ||
    `${activeKit.productFamily || ''} ${activeKit.product || ''}`.toLowerCase().includes('phenyl');

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
      <div className="px-4 py-3 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-blue-400 shrink-0" />
          <span className="text-xs font-black tracking-wide">
            Brand Batch Component Selector — {activeKit.brand || 'NYGRA'} ({activeKit.id})
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
              brandCompatibility.isMatched
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-amber-500/20 text-amber-200 border-amber-400/50'
            }`}
          >
            {brandCompatibility.isMatched
              ? '✓ Brand-Matched Specification'
              : `⚠ ${brandCompatibility.warnings.length} Spec Override / Warning`}
          </span>
          {hasUnsavedChanges && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-500/25 text-blue-200 border border-blue-400/50">
              Unsaved Mapping Changes
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setBatchConfig(buildDefaultBatchConfigForKit(activeKit));
              if (notify) {
                notify(`↺ Reset Bottle, Cap, Inner Cap & Sticker to ${activeKit.brand} saved BOM defaults.`);
              }
            }}
            className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset to Saved</span>
          </button>
          {onSaveBrandKitDefaults && (
            <button
              type="button"
              onClick={() => {
                onSaveBrandKitDefaults(activeKit.id, batchConfig);
                if (notify) {
                  notify(
                    `💾 Saved Bottle, Cap, Inner Cap & Sticker mapping for ${activeKit.product || activeKit.brand} (${activeKit.id})!`
                  );
                }
              }}
              className={`px-3 py-1 rounded-lg text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition ${
                hasUnsavedChanges
                  ? 'bg-blue-600 hover:bg-blue-500 ring-2 ring-blue-400/40'
                  : 'bg-blue-600/90 hover:bg-blue-500'
              }`}
            >
              <Check className="w-3 h-3" />
              <span>Save to BOM Kit</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfiguratorExpanded((p) => !p)}
            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-bold cursor-pointer"
          >
            {configuratorExpanded ? 'Collapse' : 'Expand'}
          </button>
        </div>
      </div>

      {configuratorExpanded && (
        <div className="p-4 space-y-3.5 bg-slate-50/40">
          {/* Active BOM Kit Target Selector */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex-1 min-w-[260px] max-w-xl">
              <CascadingSearchSelect
                stepNumber="K"
                label="Target BOM Kit Mapping"
                value={activeKit.id}
                options={kitDropdownOptions}
                onChange={(val) => {
                  if (onSelectKitId) onSelectKitId(val);
                }}
                placeholder="Select BOM Kit to configure components..."
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-bold text-slate-800">
                Product: <strong className="text-slate-950">{activeKit.product}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 font-mono font-bold text-blue-800">
                Pack: {activeKit.packSize} {activeKit.packUnit} • {activeKit.unitsPerCarton || 12}/Box
              </span>
            </div>
          </div>

          {/* Brand Compatibility Warnings (if any) */}
          {!brandCompatibility.isMatched && (
            <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
              <div className="space-y-0.5">
                {brandCompatibility.warnings.map((w, i) => (
                  <div key={i} className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setBatchConfig(buildDefaultBatchConfigForKit(activeKit))}
                className="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-extrabold cursor-pointer shrink-0"
              >
                Revert to Saved {activeKit.brand} Spec
              </button>
            </div>
          )}

          {/* 5-Slot Interactive Component Selector Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
            {/* SLOT 1: PRIMARY BOTTLE */}
            <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between gap-1">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchConfig.includeBottle}
                    onChange={(e) =>
                      setBatchConfig((prev) => ({
                        ...prev,
                        includeBottle: e.target.checked,
                        bottleSku: prev.bottleSku || activeKit.defaultBottleSku || bottleItems[0]?.n || ''
                      }))
                    }
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>1. Primary Bottle</span>
                </label>
                <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 text-[9px] font-black">
                  {batchConfig.includeBottle && batchConfig.bottleSku
                    ? `${parseBottleWeightGrams(batchConfig.bottleSku)}g`
                    : 'OFF'}
                </span>
              </div>
              <CascadingSearchSelect
                stepNumber="B"
                label="Select Bottle SKU"
                value={batchConfig.bottleSku}
                options={bottleDropdownOptions}
                disabled={!batchConfig.includeBottle}
                onChange={(val) =>
                  setBatchConfig((prev) => ({ ...prev, includeBottle: true, bottleSku: val }))
                }
                placeholder="Choose Bottle..."
              />
              {batchConfig.includeBottle && batchConfig.bottleSku && (
                <div className="text-[10px] text-slate-500 flex items-center justify-between pt-0.5">
                  <span>Ratio: <strong className="text-slate-900 font-mono">1 : 1 / Unit</strong></span>
                  <span>
                    Stock:{' '}
                    <strong className="text-emerald-700 font-mono">
                      {fmtInt(liveStockMap.get(batchConfig.bottleSku.toLowerCase().trim())?.stock || 0)}
                    </strong>
                  </span>
                </div>
              )}
            </div>

            {/* SLOT 2: OUTER CAP */}
            <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between gap-1">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchConfig.includeOuterCap}
                    onChange={(e) =>
                      setBatchConfig((prev) => ({
                        ...prev,
                        includeOuterCap: e.target.checked,
                        outerCapSku: e.target.checked
                          ? prev.outerCapSku || '28 MM PCO Long Neck Cap'
                          : ''
                      }))
                    }
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>2. Outer Cap</span>
                </label>
                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[9px] font-black">
                  {batchConfig.includeOuterCap && batchConfig.outerCapSku ? '1:1 CAP' : 'INTEGRATED'}
                </span>
              </div>
              <CascadingSearchSelect
                stepNumber="C"
                label="Outer Closure Cap"
                value={batchConfig.includeOuterCap ? batchConfig.outerCapSku : ''}
                options={outerCapOptions}
                onChange={(val) =>
                  setBatchConfig((prev) => ({
                    ...prev,
                    includeOuterCap: Boolean(val),
                    outerCapSku: val
                  }))
                }
                placeholder="Integrated Factory Lid"
              />
              <div className="text-[10px] text-slate-500 flex items-center justify-between pt-0.5">
                <span>
                  {batchConfig.includeOuterCap && batchConfig.outerCapSku
                    ? 'Ratio: 1 : 1 per Unit'
                    : 'Factory lid included w/ can'}
                </span>
                {batchConfig.includeOuterCap && batchConfig.outerCapSku && (
                  <span>
                    Stock:{' '}
                    <strong className="text-emerald-700 font-mono">
                      {fmtInt(liveStockMap.get(batchConfig.outerCapSku.toLowerCase().trim())?.stock || 0)}
                    </strong>
                  </span>
                )}
              </div>
            </div>

            {/* SLOT 3: INNER LEAK-PROOF CAP / PLUG */}
            <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between gap-1">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchConfig.includeInnerCap}
                    onChange={(e) =>
                      setBatchConfig((prev) => ({
                        ...prev,
                        includeInnerCap: e.target.checked,
                        innerCapSku: e.target.checked ? prev.innerCapSku || '28 MM Inner Cap' : ''
                      }))
                    }
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>3. Inner Cap / Plug</span>
                </label>
                <span className="px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-800 border border-cyan-200 text-[9px] font-black">
                  {batchConfig.includeInnerCap && batchConfig.innerCapSku ? 'LEAK-PROOF' : 'NONE'}
                </span>
              </div>
              <CascadingSearchSelect
                stepNumber="I"
                label="Inner Leak-Proof Plug"
                value={batchConfig.includeInnerCap ? batchConfig.innerCapSku : ''}
                options={innerCapOptions}
                onChange={(val) =>
                  setBatchConfig((prev) => ({
                    ...prev,
                    includeInnerCap: Boolean(val),
                    innerCapSku: val
                  }))
                }
                placeholder="No Inner Plug"
              />
              <div className="text-[10px] text-slate-500 flex items-center justify-between pt-0.5">
                <span>
                  {batchConfig.includeInnerCap && batchConfig.innerCapSku
                    ? 'Ratio: 1 : 1 Leak Plug'
                    : 'Optional inner leak plug'}
                </span>
                {batchConfig.includeInnerCap && batchConfig.innerCapSku && (
                  <span>
                    Stock:{' '}
                    <strong className="text-emerald-700 font-mono">
                      {fmtInt(liveStockMap.get(batchConfig.innerCapSku.toLowerCase().trim())?.stock || 0)}
                    </strong>
                  </span>
                )}
              </div>
            </div>

            {/* SLOT 4: PRIMARY / FLAVOUR STICKER */}
            <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-black text-slate-800">4. Brand Sticker</span>
                {isPhenyleKit && (
                  <div className="inline-flex rounded-md border border-slate-200 overflow-hidden text-[9px] font-black">
                    <button
                      type="button"
                      onClick={() =>
                        setBatchConfig((prev) => ({ ...prev, stickerMode: 'MULTI_FLAVOUR' }))
                      }
                      className={`px-1.5 py-0.5 cursor-pointer ${
                        batchConfig.stickerMode === 'MULTI_FLAVOUR'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-50 text-slate-600'
                      }`}
                    >
                      5-Flavour
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBatchConfig((prev) => ({ ...prev, stickerMode: 'SINGLE' }))
                      }
                      className={`px-1.5 py-0.5 cursor-pointer ${
                        batchConfig.stickerMode === 'SINGLE'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-50 text-slate-600'
                      }`}
                    >
                      Single
                    </button>
                  </div>
                )}
              </div>

              {batchConfig.stickerMode === 'MULTI_FLAVOUR' && isPhenyleKit ? (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold text-slate-500">
                    Toggle Active {activePhenyleBrandKey} Flavour Drums:
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {activePhenyleVariants.map((v) => {
                      const isActive = (batchConfig.selectedFlavourCodes || []).includes(
                        v.fragranceCode
                      );
                      return (
                        <button
                          key={v.fragranceCode}
                          type="button"
                          onClick={() => {
                            setBatchConfig((prev) => {
                              const curr = prev.selectedFlavourCodes || [];
                              const exists = curr.includes(v.fragranceCode);
                              const next = exists
                                ? curr.length > 1
                                  ? curr.filter((c) => c !== v.fragranceCode)
                                  : curr
                                : [...curr, v.fragranceCode];
                              return { ...prev, selectedFlavourCodes: next };
                            });
                          }}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border inline-flex items-center gap-1 cursor-pointer transition ${
                            isActive
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: v.colorHex }}
                          />
                          <span>{v.variant}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <CascadingSearchSelect
                  stepNumber="S"
                  label="Primary Sticker SKU"
                  value={batchConfig.primaryStickerSku}
                  options={stickerDropdownOptions}
                  onChange={(val) =>
                    setBatchConfig((prev) => ({
                      ...prev,
                      stickerMode: 'SINGLE',
                      primaryStickerSku: val
                    }))
                  }
                  placeholder="Select Sticker..."
                />
              )}
            </div>

            {/* SLOT 5: COMBO / PROMO STICKER */}
            <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between gap-1">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchConfig.includeComboSticker}
                    onChange={(e) =>
                      setBatchConfig((prev) => ({
                        ...prev,
                        includeComboSticker: e.target.checked,
                        comboStickerSku:
                          prev.comboStickerSku ||
                          comboStickerDropdownOptions[0]?.value ||
                          ''
                      }))
                    }
                    className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                  />
                  <span>5. Combo Sticker</span>
                </label>
                <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200 text-[9px] font-black">
                  {batchConfig.includeComboSticker ? '1:2 COMBO' : 'OFF'}
                </span>
              </div>
              <CascadingSearchSelect
                stepNumber="P"
                label="Combo Offer Sticker"
                value={batchConfig.includeComboSticker ? batchConfig.comboStickerSku : ''}
                options={comboStickerDropdownOptions}
                disabled={!batchConfig.includeComboSticker}
                onChange={(val) =>
                  setBatchConfig((prev) => ({
                    ...prev,
                    includeComboSticker: true,
                    comboStickerSku: val
                  }))
                }
                placeholder="Enable for Combo Pack"
              />
              <div className="text-[10px] text-slate-500 flex items-center justify-between pt-0.5">
                <span>
                  {batchConfig.includeComboSticker
                    ? `Ratio: 1 per ${Math.max(2, Number(activeKit.comboBundleSize || 2))} Units`
                    : 'Optional twin-pack promo sticker'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
