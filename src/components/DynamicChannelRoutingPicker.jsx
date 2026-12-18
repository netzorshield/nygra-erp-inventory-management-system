import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Search,
  X,
  Check,
  ChevronDown,
  Truck,
  Building2,
  Store,
  Factory,
  Sliders,
  Plus,
  Edit2,
  UserCheck
} from 'lucide-react';

const getGroupMeta = (groupName = '') => {
  const g = String(groupName).toLowerCase();
  if (g.includes('van')) {
    return {
      shortLabel: 'Van Executives',
      icon: Truck,
      badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200'
    };
  }
  if (g.includes('branch') || g.includes('depot') || g.includes('malabar')) {
    return {
      shortLabel: 'Branch Depots',
      icon: Building2,
      badgeCls: 'bg-sky-50 text-sky-700 border-sky-200'
    };
  }
  if (g.includes('retail') || g.includes('hypermarket')) {
    return {
      shortLabel: 'Hypermarkets',
      icon: Store,
      badgeCls: 'bg-amber-50 text-amber-800 border-amber-200'
    };
  }
  if (g.includes('inward') || g.includes('production')) {
    return {
      shortLabel: 'Inward Ledgers',
      icon: Factory,
      badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200'
    };
  }
  return {
    shortLabel: 'Sales & Adjustments',
    icon: Sliders,
    badgeCls: 'bg-slate-100 text-slate-700 border-slate-200'
  };
};

/**
 * DynamicChannelRoutingPicker
 * Advanced, searchable, and filterable dynamic picker for selecting
 * specific staff/van executives, branch depots, hypermarkets, or ledger sources
 * scoped dynamically to the active movement operation ('in' | 'out' | 'dmg').
 */
export function DynamicChannelRoutingPicker({
  movementType = 'out',
  inwardSubtype = 'production_inward',
  channelCatalog = [],
  selectedValue = '',
  customParty = '',
  onSelectChannel,
  onSelectCustomParty,
  onCustomPartyChange,
  onEditChannel
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState('All');
  const [showAllUnscoped, setShowAllUnscoped] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const searchInputRef = useRef(null);
  const containerRef = useRef(null);

  // Reset group filter when movement operation or inward subtype changes
  useEffect(() => {
    setActiveGroup('All');
    setShowAllUnscoped(false);
    setSearchQuery('');
  }, [movementType, inwardSubtype]);

  // Auto-focus search input when picker opens
  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen]);

  // Close picker on outside click
  useEffect(() => {
    if (!isOpen) return;
    const onDocClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [isOpen]);

  // Dynamically filter catalog to relevant ledgers/channels for the active movement type
  const scopedChannels = useMemo(() => {
    if (showAllUnscoped) return channelCatalog;

    return channelCatalog.filter((c) => {
      const grp = String(c.group || '').toLowerCase();
      const name = String(c.name || '').toUpperCase();
      const isInwardGroup = grp.includes('inward') || grp.includes('production');
      const isDamageLedger = name === 'DAMAGE' || grp.includes('damage');
      const isReturnableChannel =
        grp.includes('van') || grp.includes('branch') || grp.includes('depot') || grp.includes('retail') || grp.includes('hypermarket');

      if (movementType === 'in') {
        if (inwardSubtype === 'production_inward') {
          return isInwardGroup && name !== 'DAMAGE';
        }
        if (inwardSubtype === 'inbound_return') {
          return isReturnableChannel;
        }
        // Stock adjustment / general inward
        return isInwardGroup || name === 'STOCK ADJUSTMENT' || isReturnableChannel;
      }

      if (movementType === 'out') {
        // Outward dispatch strictly hides inward production/opening/purchase & damage ledgers
        if (isInwardGroup || name === 'DAMAGE') return false;
        return true;
      }

      if (movementType === 'dmg') {
        // Damage / Breakage shows damage ledger + godown/branch/van locations where damage occurred
        return (
          name === 'DAMAGE' ||
          name === 'MAIN GODOWN' ||
          grp.includes('branch') ||
          grp.includes('van') ||
          isDamageLedger
        );
      }

      return true;
    });
  }, [channelCatalog, movementType, inwardSubtype, showAllUnscoped]);

  const availableGroups = useMemo(() => {
    const unique = Array.from(new Set(scopedChannels.map((c) => c.group).filter(Boolean)));
    return ['All', ...unique];
  }, [scopedChannels]);

  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedChannels.filter((c) => {
      if (activeGroup !== 'All' && c.group !== activeGroup) return false;
      if (!q) return true;
      const haystack = `${c.name || ''} ${c.salesExecutive || ''} ${c.vehicleNo || ''} ${c.group || ''} ${c.badge || ''} ${c.refPrefix || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [scopedChannels, activeGroup, searchQuery]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [searchQuery, activeGroup, isOpen]);

  const selectedOpt = useMemo(
    () => channelCatalog.find((c) => c.name === selectedValue) || null,
    [channelCatalog, selectedValue]
  );

  const pickerLabel =
    movementType === 'in'
      ? inwardSubtype === 'production_inward'
        ? 'Source Production Floor / Inward Ledger'
        : inwardSubtype === 'inbound_return'
          ? 'Returning Branch / Van Executive / Account'
          : 'Stock Inward Source / Ledger'
      : movementType === 'dmg'
        ? 'Damage Incident Location / Ledger'
        : 'Destination Branch / Van Executive / Ledger';

  const handleKeyDown = (e) => {
    if (!isOpen) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(filteredChannels.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filteredChannels[highlightIdx]) {
      e.preventDefault();
      onSelectChannel(filteredChannels[highlightIdx].name);
      setIsOpen(false);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  const selectedMeta = selectedOpt ? getGroupMeta(selectedOpt.group) : getGroupMeta('');
  const SelectedIcon = selectedMeta.icon;

  return (
    <div ref={containerRef} className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          {pickerLabel}
        </label>
        <div className="flex items-center gap-2">
          {selectedOpt && onEditChannel && (
            <button
              type="button"
              onClick={() => onEditChannel(selectedOpt)}
              className="px-2 py-0.5 rounded-md bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 border border-slate-200 text-[10px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Edit2 className="w-2.5 h-2.5 text-[#0F3460]" />
              <span>Edit "{selectedOpt.name}"</span>
            </button>
          )}
          <span className="text-[10px] font-semibold text-slate-400">
            {scopedChannels.length} available
          </span>
        </div>
      </div>

      {/* Selected Value Trigger Card */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className={`w-full px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
          isOpen
            ? 'border-[#0F3460] bg-white ring-2 ring-[#0F3460]/10 shadow-xs'
            : 'border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${selectedMeta.badgeCls}`}>
            <SelectedIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-extrabold text-slate-900 truncate">
                {selectedValue === '__CUSTOM__'
                  ? customParty.trim() || 'Custom Party / Ledger (Enter below)'
                  : selectedOpt?.name || selectedValue || 'Select branch, van executive or ledger...'}
              </span>
              {selectedOpt?.badge && (
                <span className={`text-[9px] px-1.5 py-0.5 rounded-full border font-bold ${selectedMeta.badgeCls}`}>
                  {selectedOpt.badge}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
              {selectedValue === '__CUSTOM__' ? (
                <span>Manual custom channel entry</span>
              ) : (
                <>
                  <span>{selectedOpt?.group || 'Ledger Routing'}</span>
                  {selectedOpt?.salesExecutive && (
                    <span className="inline-flex items-center gap-1 text-[#0F3460] font-semibold">
                      <UserCheck className="w-3 h-3" />
                      {selectedOpt.salesExecutive}
                    </span>
                  )}
                  {selectedOpt?.vehicleNo && (
                    <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-200/70 text-slate-700 font-bold">
                      {selectedOpt.vehicleNo}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-bold text-[#0F3460] bg-blue-50 border border-blue-200/80 px-2 py-1 rounded-lg">
            {isOpen ? 'Close' : 'Search / Switch'}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${isOpen ? 'rotate-180 text-[#0F3460]' : ''}`}
          />
        </div>
      </button>

      {/* Expandable Searchable & Filterable Dynamic Picker Panel */}
      {isOpen && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden space-y-0">
          {/* Search Input Row */}
          <div className="p-3 bg-slate-50/90 border-b border-slate-200/80 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search branch, van executive, vehicle reg, retail account, or ledger..."
                className="w-full pl-8 pr-8 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F3460] focus:ring-2 focus:ring-[#0F3460]/10"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Category Filter Pills + Cross-Scope Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1">
                {availableGroups.map((grp) => {
                  const meta = grp === 'All' ? null : getGroupMeta(grp);
                  const count =
                    grp === 'All'
                      ? scopedChannels.length
                      : scopedChannels.filter((c) => c.group === grp).length;
                  const active = activeGroup === grp;
                  return (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setActiveGroup(grp)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer border inline-flex items-center gap-1 ${
                        active
                          ? 'bg-[#0F3460] text-white border-[#0F3460]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span>{grp === 'All' ? 'All Matching' : meta.shortLabel}</span>
                      <span
                        className={`text-[9px] px-1 rounded-full ${
                          active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {scopedChannels.length < channelCatalog.length && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAllUnscoped((v) => !v);
                    setActiveGroup('All');
                  }}
                  className="text-[10px] font-bold text-[#0F3460] hover:underline cursor-pointer"
                >
                  {showAllUnscoped ? 'Filter to current workflow' : `Show all (${channelCatalog.length})`}
                </button>
              )}
            </div>
          </div>

          {/* Interactive Results List */}
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
            {filteredChannels.length === 0 ? (
              <div className="p-4 text-center space-y-2">
                <p className="text-xs font-semibold text-slate-500">
                  No staff, branch, or ledger matched &ldquo;{searchQuery}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onSelectCustomParty(searchQuery.trim().toUpperCase());
                    setIsOpen(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Use &ldquo;{searchQuery.trim() || 'Custom Party'}&rdquo; as Custom Ledger</span>
                </button>
              </div>
            ) : (
              filteredChannels.map((c, idx) => {
                const isSelected = selectedValue === c.name;
                const isHighlighted = idx === highlightIdx;
                const meta = getGroupMeta(c.group);
                const RowIcon = meta.icon;
                return (
                  <button
                    key={c.id || c.name}
                    type="button"
                    onMouseEnter={() => setHighlightIdx(idx)}
                    onClick={() => {
                      onSelectChannel(c.name);
                      setIsOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/80'
                        : isHighlighted
                          ? 'bg-slate-50'
                          : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${meta.badgeCls}`}>
                        <RowIcon className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`text-xs font-bold truncate ${isSelected ? 'text-[#0F3460]' : 'text-slate-900'}`}>
                            {c.name}
                          </span>
                          {c.badge && (
                            <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                              {c.badge}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                          <span className="truncate">{c.group}</span>
                          {c.salesExecutive && (
                            <span className="font-semibold text-indigo-700">
                              Exec: {c.salesExecutive}
                            </span>
                          )}
                          {c.vehicleNo && (
                            <span className="font-mono px-1 rounded bg-slate-100 text-slate-700 font-bold">
                              {c.vehicleNo}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {c.refPrefix && (
                        <span className="text-[9px] font-mono text-slate-400 hidden sm:inline">
                          {c.refPrefix}
                        </span>
                      )}
                      {isSelected && (
                        <span className="w-5 h-5 rounded-full bg-[#0F3460] text-white flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Footer: Quick Custom Party Trigger */}
          <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-500">
              Showing {filteredChannels.length} of {scopedChannels.length} {showAllUnscoped ? 'total' : 'relevant'} channels
            </span>
            <button
              type="button"
              onClick={() => {
                onSelectCustomParty(searchQuery.trim() ? searchQuery.trim().toUpperCase() : customParty);
                setIsOpen(false);
              }}
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 border border-dashed border-slate-300 hover:border-[#0F3460] text-[#0F3460] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Plus className="w-3 h-3" />
              <span>Custom Party / Ledger</span>
            </button>
          </div>
        </div>
      )}

      {/* Custom Party Input (shown only when Custom Party is active) */}
      {selectedValue === '__CUSTOM__' && (
        <div className="pt-1">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Custom Party / Distributor / Ledger Name *
          </label>
          <input
            type="text"
            required
            placeholder="e.g., HILITE HYPERMARKET CALICUT"
            value={customParty}
            onChange={(e) => onCustomPartyChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 focus:border-[#0F3460] focus:outline-none"
          />
        </div>
      )}
    </div>
  );
}

export default DynamicChannelRoutingPicker;
