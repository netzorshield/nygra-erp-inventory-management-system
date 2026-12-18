import React, { useState, useMemo, useEffect } from 'react';
import {
  Truck,
  Search,
  Plus,
  X,
  Check,
  Trash2,
  Copy,
  Download,
  AlertCircle,
  RefreshCw,
  Layers,
  AlertTriangle,
  Building2,
  ShoppingBag,
  Store,
  Factory,
  Radio,
  FileText,
  User,
  Phone,
  Hash
} from 'lucide-react';
import { canExportCsv } from '../utils/granularPermissions.js';
import { downloadCsvChunked } from '../utils/secureExportUtils.js';
import { apiFetch } from '../utils/apiClient.js';

const CATEGORY_GROUPS = [
  { id: 'ALL', label: 'All Channels', icon: Layers, count: 0 },
  { id: 'Van Sales Executives & Vans', label: 'Van Sales Fleet (9757 / 8481)', icon: Truck, count: 0 },
  { id: 'Modern Retail Hypermarkets', label: 'Modern Retail Chains', icon: Store, count: 0 },
  { id: 'Malabar Branch Depots', label: 'Regional Branch Depots', icon: Building2, count: 0 },
  { id: 'Inward Production & Stock', label: 'Factory & Supply Inward', icon: Factory, count: 0 },
  { id: 'Direct Sales, Adjustments & Damage', label: 'Counter & Internal Ledgers', icon: ShoppingBag, count: 0 }
];

const PROTECTED_CORE_NAMES = [
  'MAIN GODOWN',
  'PRODUCTION',
  'OPENING STOCK',
  'PURCHASE',
  'STOCK ADJUSTMENT',
  'DAMAGE'
];

export function ChannelAndVanFleetManagerModal({
  open,
  initialOption,
  channelCatalog = [],
  vans = [],
  godownOps = [],
  fgDaybook = [],
  currentUser = null,
  onClose,
  onRefresh
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [activeOptionId, setActiveOptionId] = useState(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');
  const [deleteErrorMsg, setDeleteErrorMsg] = useState('');
  const [copiedVoucher, setCopiedVoucher] = useState(false);

  // Form Edit State
  const [formData, setFormData] = useState({
    id: null,
    name: '',
    group_name: 'Van Sales Executives & Vans',
    default_op: 'out',
    badge: 'Van Sales Exec',
    ref_prefix: 'VLOAD',
    sales_executive: '',
    vehicle_no: '',
    van_id: '',
    contact_phone: '',
    dispatch_limit_boxes: 0,
    notes: '',
    is_active: 1
  });

  // Calculate live telemetry per channel name (Total Vouchers & Total Quantity Dispatched)
  const channelTelemetry = useMemo(() => {
    const map = {};
    // Seed all channels
    channelCatalog.forEach((c) => {
      const key = (c.name || '').toUpperCase().trim();
      map[key] = {
        totalVouchers: 0,
        totalBoxesDispatched: 0,
        totalLooseDispatched: 0,
        lastVoucher: '—',
        lastDate: '—'
      };
    });

    // Compute from historical daybook
    if (Array.isArray(fgDaybook)) {
      fgDaybook.forEach((row) => {
        const pKey = (row.p || '').toUpperCase().trim();
        if (!pKey) return;
        if (!map[pKey]) {
          map[pKey] = {
            totalVouchers: 0,
            totalBoxesDispatched: 0,
            totalLooseDispatched: 0,
            lastVoucher: '—',
            lastDate: '—'
          };
        }
        const out = Number(row.o || 0);
        if (out > 0) {
          map[pKey].totalVouchers += 1;
          map[pKey].totalBoxesDispatched += out;
          if (row.d) map[pKey].lastDate = row.d;
          if (row.r) map[pKey].lastVoucher = row.r;
        }
      });
    }

    // Compute from modern SQLite godownOps (strictly FG transactions)
    if (Array.isArray(godownOps)) {
      godownOps
        .filter((op) => op && op.k === 'tx' && op.m === 'fg')
        .forEach((op) => {
          const pKey = (op.p || '').toUpperCase().trim();
          if (!pKey) return;
          if (!map[pKey]) {
            map[pKey] = {
              totalVouchers: 0,
              totalBoxesDispatched: 0,
              totalLooseDispatched: 0,
              lastVoucher: '—',
              lastDate: '—'
            };
          }
          const out = Number(op.o || 0);
          if (out > 0) {
            map[pKey].totalVouchers += 1;
            map[pKey].totalBoxesDispatched += out;
            if (op.d) map[pKey].lastDate = op.d;
            if (op.r) map[pKey].lastVoucher = op.r;
          }
        });
    }

    return map;
  }, [channelCatalog, godownOps, fgDaybook]);

  // Load the requested option when the editor opens. This must not re-run on every catalog
  // refresh: that used to put the snapshot taken at open time back into the form right after
  // a save, undoing what the user saw and making the next save look stale.
  useEffect(() => {
    if (!open || !initialOption) return;
    const fresh = initialOption.id ? channelCatalog.find((c) => c.id === initialOption.id) : null;
    loadOptionIntoForm(fresh || initialOption);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialOption]);

  // Opened without a specific option: show the first one once the catalog is available
  useEffect(() => {
    if (!open || initialOption || isCreatingNew) return;
    if (channelCatalog.length > 0 && !activeOptionId) loadOptionIntoForm(channelCatalog[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialOption, channelCatalog]);

  const loadOptionIntoForm = (opt) => {
    if (!opt) return;
    setIsCreatingNew(false);
    setActiveOptionId(opt.id || opt.name);
    setSaveSuccessMsg('');
    setDeleteErrorMsg('');
    setFormData({
      id: opt.id || null,
      name: opt.name || '',
      group_name: opt.group || opt.group_name || 'Van Sales Executives & Vans',
      default_op: opt.defaultOp || opt.default_op || 'out',
      badge: opt.badge || 'Channel',
      ref_prefix: opt.refPrefix || opt.ref_prefix || 'VLOAD',
      sales_executive: opt.salesExecutive || opt.sales_executive || '',
      vehicle_no: opt.vehicleNo || opt.vehicle_no || '',
      van_id: opt.vanId || opt.van_id || '',
      contact_phone: opt.contact_phone || '',
      dispatch_limit_boxes: Number(opt.dispatch_limit_boxes || 0),
      notes: opt.notes || '',
      is_active: opt.is_active === 0 ? 0 : 1,
      updated_at: opt.updated_at || ''
    });
  };

  const handleStartCreateNew = (presetGroup = 'Van Sales Executives & Vans') => {
    setIsCreatingNew(true);
    setActiveOptionId(null);
    setSaveSuccessMsg('');
    setDeleteErrorMsg('');
    setFormData({
      id: null,
      name: '',
      group_name: presetGroup,
      default_op: presetGroup === 'Inward Production & Stock' ? 'in' : 'out',
      badge: presetGroup.includes('Van') ? 'Van Sales Exec' : 'Destination Channel',
      ref_prefix: presetGroup.includes('Van') ? 'VLOAD' : 'DISP-FG',
      sales_executive: '',
      vehicle_no: '',
      van_id: '',
      contact_phone: '',
      dispatch_limit_boxes: 350,
      notes: '',
      is_active: 1
    });
  };

  // Auto-sync van fleet details when a fleet van is selected
  const handleSelectFleetVan = (vanId) => {
    if (!vanId) {
      setFormData((prev) => ({ ...prev, van_id: '' }));
      return;
    }
    const foundVan = vans.find((v) => v.id === vanId);
    if (!foundVan) return;

    // Smart parsing for 9757 / 8481 or other van numbers
    const regNo = foundVan.vehicle_no || '';
    const matchDigits = regNo.match(/\d{4}/);
    const shortCode = matchDigits ? matchDigits[0] : (foundVan.van_code || 'VAN');

    setFormData((prev) => {
      const nextName = prev.name ? prev.name : `${(foundVan.sales_executive || 'EXEC').split(' ')[0].toUpperCase()} ${shortCode}`;
      return {
        ...prev,
        van_id: foundVan.id,
        sales_executive: foundVan.sales_executive || prev.sales_executive,
        vehicle_no: `${regNo} (${shortCode})`,
        ref_prefix: `VLOAD-${shortCode}`,
        badge: `Van Sales Exec • Van ${shortCode}`,
        dispatch_limit_boxes: foundVan.capacity_boxes || 400,
        contact_phone: foundVan.driver_phone || prev.contact_phone,
        name: isCreatingNew ? nextName : prev.name
      };
    });
  };

  // Filter channels based on search and selected group tab
  const filteredChannels = useMemo(() => {
    return channelCatalog.filter((c) => {
      const matchSearch =
        !searchQuery ||
        (c.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.salesExecutive || c.sales_executive || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.vehicleNo || c.vehicle_no || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.group || c.group_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.refPrefix || c.ref_prefix || '').toLowerCase().includes(searchQuery.toLowerCase());

      const groupName = c.group || c.group_name;
      const matchGroup = selectedGroup === 'ALL' || groupName === selectedGroup;

      return matchSearch && matchGroup;
    });
  }, [channelCatalog, searchQuery, selectedGroup]);

  // Count items per category group
  const groupCounts = useMemo(() => {
    const counts = { ALL: channelCatalog.length };
    CATEGORY_GROUPS.forEach((g) => {
      if (g.id !== 'ALL') counts[g.id] = 0;
    });
    channelCatalog.forEach((c) => {
      const g = c.group || c.group_name;
      if (counts[g] !== undefined) counts[g] += 1;
    });
    return counts;
  }, [channelCatalog]);

  // Duplicate name check
  const isDuplicateName = useMemo(() => {
    const clean = formData.name.trim().toUpperCase();
    if (!clean) return false;
    return channelCatalog.some((c) => {
      if (!isCreatingNew && c.id === formData.id) return false;
      return (c.name || '').toUpperCase().trim() === clean;
    });
  }, [formData.name, formData.id, isCreatingNew, channelCatalog]);

  // Sample voucher generator for live preview
  const sampleVoucherNo = useMemo(() => {
    const pfx = (formData.ref_prefix || 'DISP').trim().toUpperCase();
    return `${pfx}-202611-0482`;
  }, [formData.ref_prefix]);

  // Save handler
  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;
    setIsSaving(true);
    setSaveSuccessMsg('');
    setDeleteErrorMsg('');

    try {
      const { updated_at: loadedVersion, ...formFields } = formData;
      const payload = {
        ...formFields,
        name: formData.name.trim().toUpperCase(),
        sales_executive: formData.sales_executive.trim(),
        vehicle_no: formData.vehicle_no.trim(),
        ref_prefix: formData.ref_prefix.trim().toUpperCase()
      };

      if (!isCreatingNew && formData.id) {
        // Edit existing
        const out = await apiFetch(`/api/fg-channel-options/${formData.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(loadedVersion ? { ...payload, expected_updated_at: loadedVersion } : payload)
        });
        setFormData((prev) => ({ ...prev, updated_at: out.updated_at || '' }));
        setSaveSuccessMsg(`✅ Saved channel "${out.name}" and cascaded updates to inventory registers!`);
      } else {
        // Create new
        const out = await apiFetch('/api/fg-channel-options', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        setSaveSuccessMsg(`✅ Created new channel option "${out.name}"!`);
        setIsCreatingNew(false);
        setActiveOptionId(out.id);
      }

      if (onRefresh) await onRefresh();
      setTimeout(() => setSaveSuccessMsg(''), 4000);
    } catch (err) {
      alert(`Save Error: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Delete handler with safety check
  const handleDelete = async () => {
    if (!formData.id) return;
    const cleanName = formData.name.toUpperCase().trim();
    if (PROTECTED_CORE_NAMES.includes(cleanName)) {
      setDeleteErrorMsg(`❌ "${cleanName}" is a protected core system ledger and cannot be deleted.`);
      return;
    }

    const tel = channelTelemetry[cleanName];
    const confirmPrompt = tel && tel.totalVouchers > 0
      ? `Channel "${formData.name}" has ${tel.totalVouchers} historical dispatch vouchers recorded. Are you sure you want to delete this option from future dropdowns?`
      : `Are you sure you want to delete channel "${formData.name}"?`;

    if (!window.confirm(confirmPrompt)) return;

    try {
      await apiFetch(`/api/fg-channel-options/${formData.id}`, {
        method: 'DELETE'
      });
      if (onRefresh) await onRefresh();
      const remaining = channelCatalog.filter((c) => c.id !== formData.id);
      if (remaining.length > 0) {
        loadOptionIntoForm(remaining[0]);
      } else {
        handleStartCreateNew();
      }
    } catch (err) {
      alert(err.message);
    }
  };

  // Export Channel Directory to CSV
  const handleExportCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const headers = ['Option ID', 'Channel Name', 'Category Group', 'Sales Executive', 'Vehicle Reg No', 'Voucher Prefix', 'Badge', 'Default Op', 'Status', 'Total Vouchers', 'Total Dispatched (Boxes)'];
    const rows = channelCatalog.map((c) => {
      const tel = channelTelemetry[(c.name || '').toUpperCase().trim()] || {};
      return [
        c.id || '',
        c.name || '',
        c.group || c.group_name || '',
        c.salesExecutive || c.sales_executive || '',
        c.vehicleNo || c.vehicle_no || '',
        c.refPrefix || c.ref_prefix || '',
        c.badge || '',
        c.defaultOp || c.default_op || 'out',
        c.is_active === 0 ? 'Suspended' : 'Active',
        tel.totalVouchers || 0,
        tel.totalBoxesDispatched || 0
      ];
    });
    downloadCsvChunked(`NYGRA_Destination_Channels_Fleet_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  if (!open) return null;

  const currentTel = channelTelemetry[(formData.name || '').toUpperCase().trim()] || {
    totalVouchers: 0,
    totalBoxesDispatched: 0,
    lastVoucher: '—',
    lastDate: '—'
  };

  const isProtectedCore = PROTECTED_CORE_NAMES.includes((formData.name || '').toUpperCase().trim());

  return (
    <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-4 overflow-hidden">
      <div className="w-[96vw] max-w-7xl h-[92dvh] max-h-[920px] bg-white rounded-3xl shadow-2xl border border-slate-200/90 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* ================= HEADER BAR ================= */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 via-white to-blue-50/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#0F3460] text-white flex items-center justify-center shadow-md shadow-blue-900/20">
              <Truck className="w-5 h-5 text-blue-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  Destination Channels, Van Sales Fleet (9757 / 8481) & Ledger Options
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800 border border-blue-200">
                  Command Hub
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                Manage mobile van routes, sales executives, modern hypermarket accounts, regional godowns & voucher prefixes.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Quick KPI stats pills */}
            <div className="hidden lg:flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200/80 shadow-2xs text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                <Truck className="w-3.5 h-3.5" />
                Vans: <strong>{groupCounts['Van Sales Executives & Vans'] || 2}</strong>
              </span>
              <span className="text-slate-300">|</span>
              <span className="inline-flex items-center gap-1 text-blue-700 font-bold">
                <Store className="w-3.5 h-3.5" />
                Retail: <strong>{groupCounts['Modern Retail Hypermarkets'] || 3}</strong>
              </span>
              <span className="text-slate-300">|</span>
              <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                <Building2 className="w-3.5 h-3.5" />
                Depots: <strong>{groupCounts['Malabar Branch Depots'] || 4}</strong>
              </span>
            </div>

            {canExportCsv(currentUser) && (
              <button
                type="button"
                onClick={handleExportCsv}
                title="Export Channel Directory as CSV"
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden sm:inline">Export CSV</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ================= CATEGORY TABS & SEARCH RIBBON ================= */}
        <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 no-scrollbar">
            {CATEGORY_GROUPS.map((tab) => {
              const IconComp = tab.icon;
              const isActive = selectedGroup === tab.id;
              const count = groupCounts[tab.id] || 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedGroup(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#0F3460] text-white shadow-xs'
                      : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200/80'
                  }`}
                >
                  <IconComp className={`w-3.5 h-3.5 ${isActive ? 'text-blue-200' : 'text-slate-500'}`} />
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quick Search */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search van, executive, ref..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 shadow-2xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* ================= MAIN TWO-PANE BODY ================= */}
        <div className="flex-1 flex overflow-hidden">
          
          {/* LEFT COLUMN: Channel Roster (up to 400px) */}
          <div className="w-full md:w-5/12 lg:w-4/12 max-w-[420px] border-r border-slate-200/80 bg-slate-50/50 flex flex-col shrink-0 min-w-0">
            {/* Action Bar Above Roster */}
            <div className="p-3 border-b border-slate-200/80 bg-white flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                {filteredChannels.length} Channels Listed
              </span>
              <button
                type="button"
                onClick={() => handleStartCreateNew(selectedGroup === 'ALL' ? 'Van Sales Executives & Vans' : selectedGroup)}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Channel</span>
              </button>
            </div>

            {/* Scrollable Cards List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredChannels.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs">
                  <p>No channels matching your filter.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedGroup('ALL');
                    }}
                    className="mt-2 text-blue-600 font-bold hover:underline"
                  >
                    Reset Filter
                  </button>
                </div>
              ) : (
                filteredChannels.map((c) => {
                  const isSelected = !isCreatingNew && (activeOptionId === c.id || activeOptionId === c.name);
                  const isVan = (c.group || c.group_name || '').includes('Van');
                  const tel = channelTelemetry[(c.name || '').toUpperCase().trim()] || {
                    totalVouchers: 0,
                    totalBoxesDispatched: 0
                  };

                  return (
                    <div
                      key={c.id || c.name}
                      onClick={() => loadOptionIntoForm(c)}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer relative text-left ${
                        isSelected
                          ? 'bg-blue-50/70 border-blue-500 shadow-xs ring-1 ring-blue-500/30'
                          : 'bg-white hover:bg-slate-50/80 border-slate-200/80 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div
                            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                              isVan
                                ? 'bg-emerald-100 text-emerald-800'
                                : (c.group || c.group_name || '').includes('Retail')
                                ? 'bg-blue-100 text-blue-800'
                                : (c.group || c.group_name || '').includes('Branch')
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {isVan ? (
                              <Truck className="w-3.5 h-3.5" />
                            ) : (c.group || c.group_name || '').includes('Retail') ? (
                              <Store className="w-3.5 h-3.5" />
                            ) : (c.group || c.group_name || '').includes('Branch') ? (
                              <Building2 className="w-3.5 h-3.5" />
                            ) : (
                              <FileText className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <div>
                            <div className="text-xs font-black text-slate-900 tracking-tight flex items-center gap-1.5">
                              <span>{c.name}</span>
                              {c.name.includes('9757') && (
                                <span className="px-1.5 py-0.2 rounded bg-emerald-600 text-white text-[9px] font-black">
                                  9757
                                </span>
                              )}
                              {c.name.includes('8481') && (
                                <span className="px-1.5 py-0.2 rounded bg-indigo-600 text-white text-[9px] font-black">
                                  8481
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 font-medium truncate max-w-[190px]">
                              {c.group || c.group_name}
                            </div>
                          </div>
                        </div>

                        {/* Status / Default Op Badge */}
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              (c.defaultOp || c.default_op) === 'in'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : (c.defaultOp || c.default_op) === 'dmg'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-blue-50 text-blue-700 border border-blue-200'
                            }`}
                          >
                            {(c.defaultOp || c.default_op) === 'in'
                              ? '+Inward'
                              : (c.defaultOp || c.default_op) === 'dmg'
                              ? '⚠️Dmg'
                              : '−Outward'}
                          </span>
                        </div>
                      </div>

                      {/* Middle metadata: Sales executive & vehicle reg */}
                      {(c.salesExecutive || c.sales_executive || c.vehicleNo || c.vehicle_no) && (
                        <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[10px] font-semibold text-slate-600">
                          {(c.salesExecutive || c.sales_executive) && (
                            <span className="inline-flex items-center gap-1 text-slate-700 font-bold">
                              <User className="w-3 h-3 text-slate-400" />
                              {c.salesExecutive || c.sales_executive}
                            </span>
                          )}
                          {(c.vehicleNo || c.vehicle_no) && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[9px]">
                              {c.vehicleNo || c.vehicle_no}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Bottom Telemetry Mini-Ribbon */}
                      <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-slate-400">
                        <span>
                          Prefix: <code className="text-blue-700 font-bold">{c.refPrefix || c.ref_prefix}</code>
                        </span>
                        <span className="text-emerald-700 font-bold">
                          {tel.totalBoxesDispatched > 0 ? `${tel.totalBoxesDispatched.toLocaleString('en-IN')} Boxes` : '0 Vouchers'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Advanced Smart Configurator / Inspector Panel Container (Responsive on mobile & desktop) */}
          <div className="inspector-panel-container flex flex-1 flex-grow flex-col bg-white overflow-y-auto w-full max-w-[800px] 2xl:max-w-[50vw] min-w-0">
            <form onSubmit={handleSave} className="p-6 space-y-6">
              
              {/* Context Header Card */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 to-[#0F3460] text-white flex items-center justify-between shadow-md">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider bg-white/20 text-white">
                      {isCreatingNew ? '✨ New Option Mode' : '✏️ Inspector & Edit Mode'}
                    </span>
                    <span className="text-xs text-blue-200">
                      ID: {formData.id || 'NEW'}
                    </span>
                  </div>
                  <h3 className="text-lg font-black tracking-tight text-white mt-1">
                    {isCreatingNew ? 'Create New Destination Channel / Van Option' : formData.name}
                  </h3>
                  <p className="text-xs text-blue-100/80">
                    {isCreatingNew
                      ? 'Define new route, vehicle association, and default journal operation.'
                      : `Configuring Ledger & Routing rules for ${formData.name}.`}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {!isCreatingNew && (
                    <button
                      type="button"
                      onClick={() => handleStartCreateNew(formData.group_name)}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/20 cursor-pointer transition-colors"
                    >
                      + Create Another
                    </button>
                  )}
                </div>
              </div>

              {/* Success Notification Alert */}
              {saveSuccessMsg && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2 animate-in fade-in">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{saveSuccessMsg}</span>
                </div>
              )}

              {/* Delete Error Notification Alert */}
              {deleteErrorMsg && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{deleteErrorMsg}</span>
                </div>
              )}

              {/* ================= SECTION 1: CHANNEL IDENTITY & CLASSIFICATION ================= */}
              <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/90 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                  <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#0F3460]" />
                    <span>1. Channel Identity & Category Classification</span>
                  </h4>
                  <span className="text-[11px] text-slate-400 font-medium">Core Ledger Meta</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Option Display Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., DAISION 9757 or JAMSHEER 8481"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value.toUpperCase() })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-900 focus:outline-none focus:border-blue-500 shadow-2xs"
                    />
                    {isDuplicateName && (
                      <p className="text-[11px] text-amber-600 font-bold mt-1 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        Warning: A channel named "{formData.name}" already exists!
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Category Group *
                    </label>
                    <select
                      value={formData.group_name}
                      onChange={(e) => setFormData({ ...formData, group_name: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                    >
                      <option value="Van Sales Executives & Vans">🚐 Van Sales Executives & Vans</option>
                      <option value="Modern Retail Hypermarkets">🏬 Modern Retail Hypermarkets</option>
                      <option value="Malabar Branch Depots">🏢 Malabar Branch Depots</option>
                      <option value="Inward Production & Stock">🏭 Inward Production & Stock</option>
                      <option value="Direct Sales, Adjustments & Damage">⚖️ Direct Sales, Adjustments & Damage</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Default Stock Operation
                    </label>
                    <select
                      value={formData.default_op}
                      onChange={(e) => setFormData({ ...formData, default_op: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                    >
                      <option value="out">− Outward Dispatch / Van Loading (−Out)</option>
                      <option value="in">+ Inward Receipt / Factory Batch Stock (+In)</option>
                      <option value="dmg">⚠️ Damage & Breakage Write-off (−Damaged)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Operational Status
                    </label>
                    <div className="flex items-center gap-3 h-9">
                      <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                        <input
                          type="radio"
                          name="channel_status"
                          checked={formData.is_active === 1}
                          onChange={() => setFormData({ ...formData, is_active: 1 })}
                          className="text-blue-600 focus:ring-blue-500"
                        />
                        <span className="flex items-center gap-1 text-emerald-700">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          Active (In-Service)
                        </span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                        <input
                          type="radio"
                          name="channel_status"
                          checked={formData.is_active === 0}
                          onChange={() => setFormData({ ...formData, is_active: 0 })}
                          className="text-blue-600 focus:ring-blue-500"
                        />
                        <span className="flex items-center gap-1 text-slate-500">
                          <span className="w-2 h-2 rounded-full bg-slate-400" />
                          Suspended / Inactive
                        </span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              {/* ================= SECTION 2: VAN FLEET & EXECUTIVE INTELLIGENCE (9757 / 8481) ================= */}
              <div className="p-5 rounded-2xl bg-blue-50/40 border border-blue-200/80 space-y-4">
                <div className="flex items-center justify-between border-b border-blue-200/70 pb-2">
                  <h4 className="text-xs font-black uppercase text-blue-950 tracking-wider flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-blue-700" />
                    <span>2. Van Fleet & Executive Intelligence (9757 / 8481 & Mobile Units)</span>
                  </h4>
                  <span className="text-[11px] text-blue-800 font-bold bg-blue-100/70 px-2 py-0.5 rounded-full">
                    Direct Fleet Integration
                  </span>
                </div>

                {/* Fleet Linker Selector */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-blue-950">
                      Link Registered Fleet Van (Auto-Syncs Driver, Specs & Route)
                    </label>
                    <span className="text-[11px] text-blue-600 font-semibold">
                      Select van to auto-populate specifications
                    </span>
                  </div>
                  <select
                    value={formData.van_id}
                    onChange={(e) => handleSelectFleetVan(e.target.value)}
                    className="w-full rounded-xl border border-blue-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 shadow-2xs"
                  >
                    <option value="">— No Linked Fleet Van (Manual Channel Entry) —</option>
                    {vans.map((v) => (
                      <option key={v.id} value={v.id}>
                        🚐 {v.vehicle_no} — {v.van_name} • Exec: {v.sales_executive} (Route: {v.assigned_route || 'Unassigned'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Sales Executive / Personnel
                    </label>
                    <div className="relative">
                      <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="e.g. Daision or Jamsheer"
                        value={formData.sales_executive}
                        onChange={(e) => setFormData({ ...formData, sales_executive: e.target.value })}
                        className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Vehicle Reg No (9757 / 8481)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., KL-12-VN-9757 (9757)"
                      value={formData.vehicle_no}
                      onChange={(e) => setFormData({ ...formData, vehicle_no: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-500 shadow-2xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Executive Phone Contact
                    </label>
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="e.g., +91 98472 34567"
                        value={formData.contact_phone}
                        onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                        className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Daily Dispatch Safety Cap (Boxes)
                    </label>
                    <input
                      type="number"
                      placeholder="e.g., 400"
                      value={formData.dispatch_limit_boxes || ''}
                      onChange={(e) => setFormData({ ...formData, dispatch_limit_boxes: Number(e.target.value || 0) })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      Advisory maximum payload limit per lorry/van load. Set 0 for uncapped.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Route Notes / Delivery Window
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Morning Calicut Route; Early Unloading required"
                      value={formData.notes}
                      onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                    />
                  </div>
                </div>
              </div>

              {/* ================= SECTION 3: VOUCHER & LEDGER IDENTIFIERS ================= */}
              <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/90 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                  <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-[#0F3460]" />
                    <span>3. Voucher Reference Scheme & Accounting Tag</span>
                  </h4>
                  <span className="text-[11px] text-slate-400 font-medium">Auto-Sequenced</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Voucher Reference Prefix *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., VLOAD-9757 or INV-NESTO"
                      value={formData.ref_prefix}
                      onChange={(e) => setFormData({ ...formData, ref_prefix: e.target.value.toUpperCase() })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-extrabold text-blue-900 focus:outline-none focus:border-blue-500 shadow-2xs"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      Prefix applied when auto-generating gate passes and delivery challans.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Badge Description
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Van Sales Exec • Van 9757"
                      value={formData.badge}
                      onChange={(e) => setFormData({ ...formData, badge: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      Display tag shown in Movement Daybook and Verification Sheets.
                    </p>
                  </div>
                </div>

                {/* Live Voucher Preview Callout */}
                <div className="p-3.5 rounded-xl bg-white border border-blue-200/90 flex items-center justify-between shadow-2xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center font-mono font-bold text-xs">
                      #
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 font-bold uppercase tracking-wide">
                        Live Auto-Generated Voucher Preview
                      </div>
                      <div className="text-sm font-mono font-black text-blue-950">
                        {sampleVoucherNo}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(sampleVoucherNo);
                      setCopiedVoucher(true);
                      setTimeout(() => setCopiedVoucher(false), 2000);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    {copiedVoucher ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedVoucher ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              {/* ================= SECTION 4: HISTORICAL AUDIT & DISPATCH TELEMETRY ================= */}
              {!isCreatingNew && (
                <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/90 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                    <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5 text-[#0F3460]" />
                      <span>4. Historical Dispatch Telemetry & Database Audit</span>
                    </h4>
                    <span className="text-[11px] text-emerald-700 font-bold">
                      Live SQLite Log Records
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs text-left">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Lifetime Vouchers</span>
                      <p className="text-base font-black text-slate-900 mt-0.5">
                        {currentTel.totalVouchers}
                      </p>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs text-left">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Total Boxes Sent</span>
                      <p className="text-base font-black text-blue-900 mt-0.5">
                        {currentTel.totalBoxesDispatched.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs text-left">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Last Voucher</span>
                      <p className="text-xs font-mono font-bold text-slate-700 mt-1 truncate">
                        {currentTel.lastVoucher || '—'}
                      </p>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs text-left">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Last Movement</span>
                      <p className="text-xs font-bold text-slate-700 mt-1">
                        {currentTel.lastDate || '—'}
                      </p>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 leading-relaxed bg-amber-50/70 p-2.5 rounded-xl border border-amber-200/70 text-amber-900">
                    💡 <strong>Automatic Cascade Update:</strong> Renaming this option will safely cascade across all historical daybook registers and godown movements, preserving continuous transaction history.
                  </p>
                </div>
              )}

              {/* ================= FOOTER ACTIONS ================= */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <div>
                  {!isCreatingNew && (
                    <button
                      type="button"
                      disabled={isProtectedCore}
                      onClick={handleDelete}
                      className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      title={isProtectedCore ? 'Core system ledgers cannot be deleted' : 'Delete this channel option'}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                      <span>{isProtectedCore ? 'Protected Core Ledger' : 'Delete Option'}</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer transition-colors shadow-2xs"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={isSaving || !formData.name.trim() || isDuplicateName}
                    className="px-6 py-2.5 rounded-xl bg-[#0F3460] hover:bg-blue-950 text-white text-xs font-black inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-60"
                  >
                    {isSaving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isSaving ? 'Deploying Changes...' : isCreatingNew ? 'Create Channel Option' : 'Save & Deploy Changes'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ChannelAndVanFleetManagerModal;
