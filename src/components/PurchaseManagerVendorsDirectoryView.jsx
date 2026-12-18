import React, { useMemo, useState } from 'react';
import {
  Building2,
  FlaskConical,
  Package,
  Search,
  MapPin,
  Phone,
  Mail,
  User,
  Edit3,
  Plus,
  X,
  Save,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  LayoutGrid,
  List,
  ShoppingCart,
  Star,
  Clock
} from 'lucide-react';
import { apiFetch } from '../utils/apiClient.js';

function aggregateUniqueVendors(records = []) {
  const byName = new Map();
  (records || []).forEach((v) => {
    const rawName = String(v?.vendor || '').trim();
    if (!rawName) return;
    const key = rawName.toLowerCase();
    const existing = byName.get(key);
    const addr = String(v?.address || '').trim() || String(v?.city || '').trim() || '—';
    const phone = String(v?.phone || '').trim();
    const email = String(v?.email || '').trim();
    const contact = String(v?.contact || '').trim();
    const gstin = String(v?.gstin || '').trim();

    if (!existing) {
      byName.set(key, {
        id: v.id,
        vendor: rawName,
        contact,
        phone,
        email,
        gstin,
        city: String(v?.city || '').trim(),
        address: addr,
        status: v?.status || 'Approved',
        rating: Number(v?.rating || 4.8),
        leadTime: v?.leadTime || v?.lead_time || '4 Days',
        paymentTerms: v?.paymentTerms || v?.payment_terms || '30 Days Net',
        materials: v?.material ? [v.material] : [],
        categories: v?.category ? [v.category] : [],
        contractCount: 1
      });
    } else {
      existing.contractCount += 1;
      if (!existing.phone && phone) existing.phone = phone;
      if (!existing.email && email) existing.email = email;
      if (!existing.contact && contact) existing.contact = contact;
      if (!existing.gstin && gstin) existing.gstin = gstin;
      if ((existing.address === '—' || existing.address.length < addr.length) && addr !== '—') {
        existing.address = addr;
      }
      if (v?.material && !existing.materials.includes(v.material)) {
        existing.materials.push(v.material);
      }
      if (v?.category && !existing.categories.includes(v.category)) {
        existing.categories.push(v.category);
      }
    }
  });
  return Array.from(byName.values()).sort((a, b) => a.vendor.localeCompare(b.vendor));
}

const getInitials = (name) =>
  String(name || 'V')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

export function PurchaseManagerVendorsDirectoryView({
  chemicalVendors = [],
  packingVendors = [],
  currentUser = null,
  onRefresh = null,
  onQuickCreatePo = null
}) {
  const [activeGroup, setActiveGroup] = useState('chemical'); // 'chemical' | 'packing'
  const [layoutMode, setLayoutMode] = useState('cards'); // 'cards' | 'table'
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [banner, setBanner] = useState(null);
  const [vendorModal, setVendorModal] = useState({
    open: false,
    isEdit: false,
    group: 'chemical',
    id: '',
    vendor: '',
    contact: '',
    phone: '',
    address: '',
    city: '',
    email: '',
    gstin: '',
    material: '',
    category: 'Industrial Chemicals',
    paymentTerms: '30 Days Net',
    leadTime: '4 Days',
    saving: false,
    error: ''
  });

  const showBanner = (ok, text) => {
    setBanner({ ok, text });
    setTimeout(() => setBanner(null), 4500);
  };

  const handleCopy = (val, key) => {
    if (!val) return;
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1600);
  };

  const uniqueChemVendors = useMemo(
    () => aggregateUniqueVendors(chemicalVendors),
    [chemicalVendors]
  );

  const uniquePackVendors = useMemo(
    () => aggregateUniqueVendors(packingVendors),
    [packingVendors]
  );

  const activeList = activeGroup === 'chemical' ? uniqueChemVendors : uniquePackVendors;

  const filteredVendors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeList;
    return activeList.filter((v) =>
      `${v.vendor} ${v.address} ${v.city} ${v.phone} ${v.contact} ${v.email} ${v.gstin} ${v.categories.join(' ')} ${v.materials.join(' ')}`
        .toLowerCase()
        .includes(q)
    );
  }, [activeList, searchQuery]);

  const openAddVendorModal = () => {
    const isChem = activeGroup === 'chemical';
    setVendorModal({
      open: true,
      isEdit: false,
      group: activeGroup,
      id: '',
      vendor: '',
      contact: '',
      phone: '',
      address: '',
      city: '',
      email: '',
      gstin: '',
      material: isChem ? 'SLES Paste 70%' : '28 MM PCO Long Neck Cap',
      category: isChem ? 'Industrial Chemicals' : 'Caps',
      paymentTerms: '30 Days Net',
      leadTime: isChem ? '4 Days' : '5 Days',
      saving: false,
      error: ''
    });
  };

  const openEditModal = (v) => {
    setVendorModal({
      open: true,
      isEdit: true,
      group: activeGroup,
      id: v.id,
      updated_at: v.updated_at || '',
      vendor: v.vendor,
      contact: v.contact || '',
      phone: v.phone || '',
      address: v.address === '—' ? '' : v.address,
      city: v.city || '',
      email: v.email || '',
      gstin: v.gstin || '',
      material: v.materials[0] || '',
      category: v.categories[0] || (activeGroup === 'chemical' ? 'Industrial Chemicals' : 'Caps'),
      paymentTerms: v.paymentTerms || '30 Days Net',
      leadTime: v.leadTime || '4 Days',
      saving: false,
      error: ''
    });
  };

  const handleSaveVendor = async (e) => {
    e.preventDefault();
    const vendorName = String(vendorModal.vendor || '').trim();
    const phone = String(vendorModal.phone || '').trim();
    const address = String(vendorModal.address || '').trim();
    if (!vendorName || !address || !phone) {
      setVendorModal((p) => ({ ...p, error: 'Vendor name, full address, and phone number are required.' }));
      return;
    }

    setVendorModal((p) => ({ ...p, saving: true, error: '' }));
    const isChem = vendorModal.group === 'chemical';
    const baseEndpoint = isChem ? '/api/chemical-vendors' : '/api/packing-vendors';
    const endpoint = vendorModal.isEdit
      ? `${baseEndpoint}/${encodeURIComponent(vendorModal.id)}`
      : baseEndpoint;

    try {
      await apiFetch(endpoint, {
        method: vendorModal.isEdit ? 'PUT' : 'POST',
        headers: {
          'x-actor-user-id': currentUser?.id || 'USR-18',
          'x-actor-name': currentUser?.full_name || 'Nikhil Menon',
          'x-actor-role': currentUser?.role_title || 'Purchase Manager'
        },
        body: {
          vendor: vendorName,
          contact: String(vendorModal.contact || '').trim(),
          phone,
          address,
          city: String(vendorModal.city || '').trim() || address.split(',').slice(-2).join(',').trim(),
          email: String(vendorModal.email || '').trim(),
          gstin: String(vendorModal.gstin || '').trim().toUpperCase(),
          material: String(vendorModal.material || (isChem ? 'General Chemical Supply' : 'General Packing Supply')).trim(),
          category: vendorModal.category,
          paymentTerms: vendorModal.paymentTerms,
          leadTime: vendorModal.leadTime,
          applyToVendorGroup: vendorModal.isEdit,
          ...(vendorModal.isEdit && vendorModal.updated_at ? { expected_updated_at: vendorModal.updated_at } : {})
        }
      });
      setVendorModal((p) => ({ ...p, open: false, saving: false }));
      showBanner(
        true,
        vendorModal.isEdit
          ? `Updated contact details for "${vendorName}".`
          : `Registered "${vendorName}" into ${isChem ? 'Chemical' : 'Packing Materials'} Vendors Directory.`
      );
      if (onRefresh) await onRefresh();
    } catch (err) {
      setVendorModal((p) => ({ ...p, saving: false, error: err.message || 'Unable to save vendor.' }));
    }
  };

  const totalUnique = uniqueChemVendors.length + uniquePackVendors.length;
  const totalContracts = (chemicalVendors || []).length + (packingVendors || []).length;

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-10">
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 ${
            banner.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </span>
          <button type="button" onClick={() => setBanner(null)} className="font-black cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Executive Header & Overview Strip */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#0F3460] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200/80 text-[#0F3460] text-[10px] font-black uppercase tracking-wider">
                  SUPPLIER CONTACT HUB
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  {totalUnique} Verified Vendors · {totalContracts} Rate Contracts
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
                Vendors Directory
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Centralized procurement contact directory for <strong>Chemical</strong> and <strong>Packing Materials</strong> suppliers with verified addresses, phone numbers, and quick PO launch.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openAddVendorModal}
            className="px-4 py-2.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer self-start lg:self-auto shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add {activeGroup === 'chemical' ? 'Chemical' : 'Packing'} Vendor</span>
          </button>
        </div>

        {/* Two Distinct Department Group Cards: Chemical & Packing Materials */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() => {
              setActiveGroup('chemical');
              setSearchQuery('');
            }}
            className={`group p-4 sm:p-5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-4 ${
              activeGroup === 'chemical'
                ? 'bg-[#0F3460] border-[#0F3460] text-white shadow-sm'
                : 'bg-slate-50/80 border-slate-200/90 hover:bg-white hover:border-slate-300 text-slate-900'
            }`}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  activeGroup === 'chemical'
                    ? 'bg-white/15 text-white'
                    : 'bg-blue-50 border border-blue-200 text-blue-700'
                }`}
              >
                <FlaskConical className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-black tracking-tight">Chemical</div>
                <div className={`text-xs mt-0.5 truncate ${activeGroup === 'chemical' ? 'text-blue-200' : 'text-slate-500'}`}>
                  Surfactants, acids, perfumes, dyes &amp; bulk raw chemicals
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className={`text-2xl font-black font-mono leading-none ${activeGroup === 'chemical' ? 'text-white' : 'text-[#0F3460]'}`}>
                {uniqueChemVendors.length}
              </div>
              <div className={`text-[10px] font-bold uppercase tracking-wider mt-1 ${activeGroup === 'chemical' ? 'text-blue-200' : 'text-slate-400'}`}>
                Vendors
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveGroup('packing');
              setSearchQuery('');
            }}
            className={`group p-4 sm:p-5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-4 ${
              activeGroup === 'packing'
                ? 'bg-[#0F3460] border-[#0F3460] text-white shadow-sm'
                : 'bg-slate-50/80 border-slate-200/90 hover:bg-white hover:border-slate-300 text-slate-900'
            }`}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  activeGroup === 'packing'
                    ? 'bg-white/15 text-white'
                    : 'bg-indigo-50 border border-indigo-200 text-indigo-700'
                }`}
              >
                <Package className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-black tracking-tight">Packing Materials</div>
                <div className={`text-xs mt-0.5 truncate ${activeGroup === 'packing' ? 'text-blue-200' : 'text-slate-500'}`}>
                  Bottles, caps, stickers, cartons, shrink sleeves &amp; pouches
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className={`text-2xl font-black font-mono leading-none ${activeGroup === 'packing' ? 'text-white' : 'text-[#0F3460]'}`}>
                {uniquePackVendors.length}
              </div>
              <div className={`text-[10px] font-bold uppercase tracking-wider mt-1 ${activeGroup === 'packing' ? 'text-blue-200' : 'text-slate-400'}`}>
                Vendors
              </div>
            </div>
          </button>
        </div>

        {/* Search & Layout Bar */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            {activeGroup === 'chemical' ? (
              <FlaskConical className="w-4 h-4 text-blue-700" />
            ) : (
              <Package className="w-4 h-4 text-indigo-700" />
            )}
            <h3 className="text-sm font-black text-slate-900">
              {activeGroup === 'chemical' ? 'Chemical Vendors' : 'Packing Materials Vendors'}
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-slate-700">
              {filteredVendors.length} of {activeList.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, address, phone, item..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0F3460] focus:outline-none pl-8 pr-3 py-1.5 text-xs font-semibold text-slate-900"
              />
            </div>

            <div className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => setLayoutMode('cards')}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  layoutMode === 'cards' ? 'bg-white text-[#0F3460] shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Contact Card View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('table')}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  layoutMode === 'table' ? 'bg-white text-[#0F3460] shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Directory Table View"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* CONTACT CARDS VIEW */}
      {layoutMode === 'cards' ? (
        filteredVendors.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-12 text-center text-xs font-semibold text-slate-400">
            No {activeGroup === 'chemical' ? 'chemical' : 'packing materials'} vendors match your search.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredVendors.map((v) => (
              <div
                key={v.id}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between overflow-hidden"
              >
                <div className="p-5 space-y-4">
                  {/* Top Row: Avatar, Vendor Name & Rating */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs shrink-0 border ${
                          activeGroup === 'chemical'
                            ? 'bg-blue-50 text-[#0F3460] border-blue-200/80'
                            : 'bg-indigo-50 text-indigo-900 border-indigo-200/80'
                        }`}
                      >
                        {getInitials(v.vendor)}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-black text-slate-900 leading-snug">{v.vendor}</h4>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="px-2 py-0.2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black">
                            {v.status || 'Approved'}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {Number(v.rating || 4.8).toFixed(1)}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-400">
                            <Clock className="w-3 h-3" />
                            {v.leadTime}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Dedicated Contact Details Block: Phone, Address, Contact Person & Email */}
                  <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 p-3.5 space-y-2.5 text-xs">
                    {/* Direct Phone Number */}
                    <div className="flex items-center justify-between gap-2">
                      <a
                        href={v.phone ? `tel:${v.phone.replace(/\s+/g, '')}` : undefined}
                        className="inline-flex items-center gap-2 font-mono font-extrabold text-emerald-800 hover:underline"
                      >
                        <span className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                          <Phone className="w-3.5 h-3.5" />
                        </span>
                        <span>{v.phone || 'Not recorded'}</span>
                      </a>
                      {v.phone && (
                        <button
                          type="button"
                          onClick={() => handleCopy(v.phone, `ph-${v.id}`)}
                          className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 cursor-pointer"
                          title="Copy phone number"
                        >
                          {copiedKey === `ph-${v.id}` ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      )}
                    </div>

                    {/* Full Address */}
                    <div className="flex items-start gap-2 text-slate-700">
                      <span className="w-6 h-6 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
                        <MapPin className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-[11px] leading-relaxed font-medium">{v.address}</span>
                    </div>

                    {/* Contact Person & Email */}
                    <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                        <User className="w-3 h-3 text-slate-400" />
                        <span>{v.contact || 'Account Desk'}</span>
                      </span>
                      {v.email && (
                        <button
                          type="button"
                          onClick={() => handleCopy(v.email, `em-${v.id}`)}
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-[#0F3460] font-medium cursor-pointer truncate max-w-[180px]"
                          title={`Copy ${v.email}`}
                        >
                          <Mail className="w-3 h-3 shrink-0" />
                          <span className="truncate">{copiedKey === `em-${v.id}` ? 'Copied!' : v.email}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Supplied Categories & Items */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap gap-1">
                      {v.categories.slice(0, 3).map((cat) => (
                        <span
                          key={cat}
                          className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700"
                        >
                          {cat}
                        </span>
                      ))}
                      {v.gstin && (
                        <span className="px-2 py-0.5 rounded-md bg-blue-50/70 border border-blue-100 font-mono text-[9px] font-bold text-slate-600">
                          GST: {v.gstin}
                        </span>
                      )}
                    </div>
                    {v.materials.length > 0 && (
                      <div className="text-[11px] text-slate-500 line-clamp-2" title={v.materials.join(', ')}>
                        <span className="font-bold text-slate-600">Supplies:</span> {v.materials.join(', ')}
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="px-5 py-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(v)}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Contact</span>
                  </button>

                  {onQuickCreatePo && (
                    <button
                      type="button"
                      onClick={() => onQuickCreatePo(activeGroup, v)}
                      className="px-3 py-1.5 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>Raise PO</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* DIRECTORY TABLE VIEW */
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 px-4 sm:px-5 min-w-[220px]">Vendor Name &amp; Contact</th>
                  <th className="py-3 px-4 min-w-[280px]">Address</th>
                  <th className="py-3 px-4 whitespace-nowrap min-w-[170px]">Phone Number</th>
                  <th className="py-3 px-4 min-w-[180px]">Supplied Items</th>
                  <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredVendors.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 px-4 text-center text-xs font-semibold text-slate-400">
                      No vendors match your search query.
                    </td>
                  </tr>
                ) : (
                  filteredVendors.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 sm:px-5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-slate-900 text-xs sm:text-sm">{v.vendor}</span>
                          <span className="px-2 py-0.2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black">
                            {v.status || 'Approved'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5 mt-1 text-[11px] text-slate-500">
                          {v.contact && (
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                              <User className="w-3 h-3 text-slate-400" />
                              <span>{v.contact}</span>
                            </span>
                          )}
                          {v.email && (
                            <span className="inline-flex items-center gap-1 text-slate-400">
                              <Mail className="w-3 h-3" />
                              <span>{v.email}</span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-1.5 text-xs text-slate-700 leading-relaxed">
                          <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                          <span>{v.address}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {v.phone ? (
                          <a
                            href={`tel:${v.phone.replace(/\s+/g, '')}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-mono text-xs font-bold transition"
                          >
                            <Phone className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{v.phone}</span>
                          </a>
                        ) : (
                          <span className="text-slate-400 text-xs">Not recorded</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          {v.categories.slice(0, 2).map((cat) => (
                            <span
                              key={cat}
                              className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700"
                            >
                              {cat}
                            </span>
                          ))}
                        </div>
                        {v.materials.length > 0 && (
                          <div className="text-[10px] text-slate-500 mt-1 truncate max-w-[220px]" title={v.materials.join(', ')}>
                            {v.materials.slice(0, 2).join(', ')}
                            {v.materials.length > 2 ? ` +${v.materials.length - 2} more` : ''}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(v)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#1D4ED8] border border-slate-200 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          {onQuickCreatePo && (
                            <button
                              type="button"
                              onClick={() => onQuickCreatePo(activeGroup, v)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                            >
                              <ShoppingCart className="w-3 h-3" />
                              <span>PO</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Vendor Contact Modal */}
      {vendorModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveVendor}
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-[#0F3460]">
                  {vendorModal.group === 'chemical' ? 'CHEMICAL SUPPLIER' : 'PACKING MATERIALS SUPPLIER'}
                </div>
                <h3 className="text-sm font-black text-slate-900 mt-0.5">
                  {vendorModal.isEdit ? 'Edit Vendor Contact Details' : 'Register New Approved Vendor'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVendorModal((p) => ({ ...p, open: false }))}
                className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {vendorModal.error && (
              <div className="px-5 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs font-bold">
                {vendorModal.error}
              </div>
            )}

            <div className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Vendor Name *</label>
                <input
                  type="text"
                  required
                  value={vendorModal.vendor}
                  onChange={(e) => setVendorModal((p) => ({ ...p, vendor: e.target.value, error: '' }))}
                  placeholder="e.g., Malabar Closures & Caps Industries"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Full Address *</label>
                <textarea
                  rows={2}
                  required
                  value={vendorModal.address}
                  onChange={(e) => setVendorModal((p) => ({ ...p, address: e.target.value, error: '' }))}
                  placeholder="Plot / Industrial Estate, Street, City, State - PIN"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={vendorModal.phone}
                    onChange={(e) => setVendorModal((p) => ({ ...p, phone: e.target.value, error: '' }))}
                    placeholder="+91 98XXX XXXXX"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={vendorModal.contact}
                    onChange={(e) => setVendorModal((p) => ({ ...p, contact: e.target.value }))}
                    placeholder="Sales / Dispatch Manager"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={vendorModal.email}
                    onChange={(e) => setVendorModal((p) => ({ ...p, email: e.target.value }))}
                    placeholder="orders@supplier.com"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">GSTIN</label>
                  <input
                    type="text"
                    value={vendorModal.gstin}
                    onChange={(e) => setVendorModal((p) => ({ ...p, gstin: e.target.value }))}
                    placeholder="32AAACP..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono uppercase text-slate-800"
                  />
                </div>
              </div>
              {!vendorModal.isEdit && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Primary Supplied Item *</label>
                    <input
                      type="text"
                      required
                      value={vendorModal.material}
                      onChange={(e) => setVendorModal((p) => ({ ...p, material: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                    <select
                      value={vendorModal.category}
                      onChange={(e) => setVendorModal((p) => ({ ...p, category: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                    >
                      {(vendorModal.group === 'chemical'
                        ? ['Industrial Chemicals', 'Fine Perfumes', 'Industrial Dyes']
                        : ['Bottles', 'Caps', 'Outer Boxes', 'Pouches & Sacks', 'Sleeves', 'Stickers']
                      ).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVendorModal((p) => ({ ...p, open: false }))}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={vendorModal.saving}
                className="px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{vendorModal.saving ? 'Saving...' : vendorModal.isEdit ? 'Save Contact' : 'Register Vendor'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default PurchaseManagerVendorsDirectoryView;
