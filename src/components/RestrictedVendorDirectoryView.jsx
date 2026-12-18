import React, { useMemo, useState } from 'react';
import {
  Building2,
  Search,
  Edit3,
  Check,
  X,
  ShieldCheck,
  Lock,
  Phone,
  MapPin
} from 'lucide-react';
import { apiFetch } from '../utils/apiClient.js';
import { canEditVendorNameField } from '../utils/granularPermissions.js';

/**
 * Approved Vendor Directory (Field-Level Permissions Enforced)
 *  - Vendor Name field is strictly READ-ONLY for Packing Manager, Packing Incharge,
 *    Chemical Manager, and Chemical Incharge roles.
 *  - Full edit access remains enabled for Purchase Manager, Admin, and Super Admin.
 */
export function RestrictedVendorDirectoryView({
  department = 'chemicals', // 'chemicals' | 'packing'
  vendors = [],
  currentUser = null,
  userPermissions = [],
  onRefresh = null
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [draftName, setDraftName] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [notice, setNotice] = useState(null);

  const isPacking = department === 'packing';
  const apiBase = isPacking ? '/api/packing-vendors' : '/api/chemical-vendors';

  // Field-level permission: read-only for Chemical/Packing Managers & In-Charges; editable for Purchase Manager, Admin & Super Admin
  const canEditVendorName = useMemo(
    () => canEditVendorNameField(currentUser, userPermissions),
    [currentUser, userPermissions]
  );

  const showNotice = (ok, text) => {
    setNotice({ ok, text });
    setTimeout(() => setNotice(null), 4500);
  };

  const filteredVendors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (vendors || []).filter((v) => {
      if (!q) return true;
      return `${v.vendor || ''} ${v.material || ''} ${v.category || ''} ${v.address || ''} ${v.city || ''} ${v.contact || ''} ${v.phone || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [vendors, searchQuery]);

  const startRename = (v) => {
    if (!canEditVendorName) return;
    setEditingId(v.id);
    setDraftName(v.vendor || '');
  };

  const cancelRename = () => {
    setEditingId(null);
    setDraftName('');
  };

  const handleSaveRename = async (v) => {
    if (!canEditVendorName) return;
    const nextName = draftName.trim();
    if (!nextName) {
      showNotice(false, 'Vendor name cannot be empty.');
      return;
    }
    if (nextName === String(v.vendor || '').trim()) {
      cancelRename();
      return;
    }

    setSavingId(v.id);
    try {
      await apiFetch(`${apiBase}/${encodeURIComponent(v.id)}`, {
        method: 'PUT',
        headers: {
          'x-actor-user-id': currentUser?.id || '',
          'x-actor-name': currentUser?.full_name || '',
          'x-actor-role': currentUser?.role_title || ''
        },
        body: {
          vendor: nextName,
          ...(v.updated_at ? { expected_updated_at: v.updated_at } : {}),
          actor_id: currentUser?.id || '',
          actor_name: currentUser?.full_name || '',
          actor_role: currentUser?.role_title || ''
        }
      });
      setEditingId(null);
      setDraftName('');
      showNotice(true, `Updated vendor name to "${nextName}".`);
      if (onRefresh) await onRefresh();
    } catch (err) {
      showNotice(false, err.message || 'Unable to update vendor name.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-10">
      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
            notice.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-black cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                {isPacking ? 'Packing Approved Vendor Directory' : 'Chemical Approved Vendor Directory'}
              </h2>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                  canEditVendorName
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                <Lock className={`w-3 h-3 ${canEditVendorName ? 'text-emerald-600' : 'text-slate-500'}`} />
                <span>{canEditVendorName ? 'Full Edit Access' : 'Vendor Name Read-Only'}</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {canEditVendorName
                ? 'Approved supplier directory with full Vendor Name edit privileges.'
                : 'Read-only approved supplier reference. Vendor Name editing, Purchase Orders, and vendor master changes are restricted to Purchase Manager, Admin, and Super Admin.'}
            </p>
          </div>
        </div>

        <span className="text-xs font-mono font-bold text-slate-600 bg-slate-100 border border-slate-200/80 px-3 py-1 rounded-full shrink-0">
          {filteredVendors.length} Approved Entries
        </span>
      </div>

      {/* Search & Approved Vendor Directory Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-4 py-3.5 sm:px-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search vendor name, material, address, or phone..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#0F3460] focus:outline-none pl-8 pr-3 py-2 text-xs font-semibold text-slate-900"
            />
          </div>

          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              {canEditVendorName
                ? 'Authorized Role: Full Vendor Name Edit Enabled'
                : 'Field-Level Lock: Vendor Name is Read-Only for Store Roles'}
            </span>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-3 px-4 sm:px-5 min-w-[230px]">
                  <span className="inline-flex items-center gap-1">
                    <span>Vendor Name</span>
                    {!canEditVendorName && (
                      <Lock className="w-3 h-3 text-slate-400" title="Read-only field for your role" />
                    )}
                  </span>
                </th>
                <th className="py-3 px-4 min-w-[200px]">Supplied Material</th>
                <th className="py-3 px-4 whitespace-nowrap">Category</th>
                <th className="py-3 px-4 min-w-[220px]">Address &amp; Contact</th>
                {canEditVendorName && (
                  <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">Edit</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredVendors.length === 0 ? (
                <tr>
                  <td colSpan={canEditVendorName ? 5 : 4} className="py-10 px-4 text-center text-xs font-semibold text-slate-400">
                    No vendors match your search.
                  </td>
                </tr>
              ) : (
                filteredVendors.map((v) => {
                  const isEditing = canEditVendorName && editingId === v.id;
                  const isSaving = savingId === v.id;
                  return (
                    <tr key={v.id || `${v.vendor}-${v.material}`} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 sm:px-5">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={draftName}
                              onChange={(e) => setDraftName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveRename(v);
                                if (e.key === 'Escape') cancelRename();
                              }}
                              autoFocus
                              className="w-full max-w-[260px] rounded-lg border border-[#0F3460] bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => handleSaveRename(v)}
                              title="Save Vendor Name"
                              className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={cancelRename}
                              title="Cancel"
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-slate-900 text-xs sm:text-sm select-text">
                              {v.vendor}
                            </span>
                            {!canEditVendorName && (
                              <span
                                title="Read-only for Packing/Chemical Manager & In-Charge roles"
                                className="inline-flex items-center px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 text-[9px] font-bold text-slate-500"
                              >
                                Read-Only
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 font-semibold text-slate-700">{v.material}</td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">
                          {v.category || (isPacking ? 'Packing' : 'Chemicals')}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-slate-600">
                        <div className="flex items-start gap-1 text-[11px]">
                          <MapPin className="w-3 h-3 text-rose-500 shrink-0 mt-0.5" />
                          <span>{v.address || v.city || '—'}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[10px] text-slate-500">
                          {v.contact && <span className="font-semibold">{v.contact}</span>}
                          {v.phone && (
                            <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700">
                              <Phone className="w-2.5 h-2.5" />
                              {v.phone}
                            </span>
                          )}
                        </div>
                      </td>

                      {canEditVendorName && (
                        <td className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">
                          {!isEditing && v.id && (
                            <button
                              type="button"
                              onClick={() => startRename(v)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#0F3460] border border-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit Name</span>
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
