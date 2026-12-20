import React from 'react';
import {
  X,
  User,
  Building2,
  FileText,
  Megaphone,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Trash2,
  CreditCard
} from 'lucide-react';
import { readProfileImageFile } from './UserAvatar.jsx';
import {
  GOVERNMENT_ID_TYPES,
  getIdTypeMeta,
  formatIdNumberInput,
  serializeStoredIdType,
  validateIdProof
} from '../utils/idProofUtils.js';
import { DynamicCustomFields, useFormRules } from '../context/SystemConfigContext.jsx';
import { userFormProblem } from '../utils/userAccountRules.js';

const createInitialAddUserForm = () => ({
  full_name: '',
  email: '',
  employee_id: '',
  username: '',
  password: '',
  must_change_password: true,
  dob: '',
  country_code: 'IN +91',
  phone: '',
  place: '',
  language: 'English',
  id_type: '',
  id_other_label: '',
  id_number: '',
  id_document_url: '',
  marital_status: 'Single',
  spouse_name: 'N/A',
  children_count: 0,
  address: '',
  secular_edu: '',
  other_edu: '',
  profile_photo: '',
  role_category: 'In-Charge',
  role_title: 'Godown In-Charge',
  unit_id: 'U-BR-CALICUT',
  unit_name: 'Calicut Branch Godown & Sales Depot',
  reports_to_role: 'Head of Sales & Marketing (Functional)',
  independence_badge: 'Segregated Role',
  is_special_coordinator: false,
  special_program: '',
  bank_account_name: '',
  bank_account_no: '',
  bank_ifsc: '',
  bank_name: '',
  custom_fields: {}
});

export function AddUserModal({ isOpen, onClose, units, subGodowns = [], onSave }) {
  const [tab, setTab] = React.useState('Basic Info');
  const [formError, setFormError] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  // Synchronous guard: `submitting` only disables the button after the next render, so a fast
  // double click / double Enter could still send the same new user twice.
  const submitInFlight = React.useRef(false);
  const fileInputRef = React.useRef(null);
  const idDocInputRef = React.useRef(null);
  const idNumberInputRef = React.useRef(null);
  const [form, setForm] = React.useState(createInitialAddUserForm);
  // Studio-controlled rules (Enterprise Configuration Studio → Forms → Staff & User Onboarding).
  const userRules = useFormRules('userOnboarding');

  if (!isOpen) return null;

  const selectedIdMeta = getIdTypeMeta(form.id_type);
  const idValidation = validateIdProof(form.id_type, form.id_number, form.id_other_label);
  const hasIdSelection = Boolean(form.id_type);

  const handleClose = () => {
    setFormError('');
    setTab('Basic Info');
    onClose();
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readProfileImageFile(file);
      setForm((prev) => ({ ...prev, profile_photo: dataUrl }));
    } catch {
      // ignore invalid image
    }
  };

  const handleIdDocUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readProfileImageFile(file);
      setForm((prev) => ({ ...prev, id_document_url: dataUrl }));
    } catch {
      // ignore invalid image
    }
  };

  const handleIdTypeChange = (nextType) => {
    setFormError('');
    setForm((prev) => ({
      ...prev,
      id_type: nextType,
      id_other_label: nextType === 'Other Government ID' ? prev.id_other_label : '',
      id_number: nextType ? formatIdNumberInput(nextType, '') : ''
    }));
    if (nextType && nextType !== 'Other Government ID') {
      setTimeout(() => idNumberInputRef.current?.focus(), 40);
    }
  };

  const handleUnitChange = (unitId) => {
    const foundUnit = (units || []).find((u) => u.id === unitId);
    const foundSub = (subGodowns || []).find((g) => g.id === unitId);
    setForm({
      ...form,
      unit_id: unitId,
      unit_name: foundSub ? foundSub.name : foundUnit ? foundUnit.name : ''
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.full_name.trim() || !form.phone.trim()) {
      setFormError('Full Name and Phone Number are required.');
      setTab('Basic Info');
      return;
    }
    if (form.password && form.password.trim().length > 0 && form.password.trim().length < 6) {
      setFormError('Initial Password must be at least 6 characters long (or leave blank for default).');
      setTab('Basic Info');
      return;
    }
    if (!idValidation.valid) {
      setFormError(idValidation.error);
      setTab('Basic Info');
      return;
    }
    const sharedProblem = userFormProblem(form, { mode: 'create' });
    if (sharedProblem) {
      setFormError(sharedProblem);
      setTab('Basic Info');
      return;
    }
    const ruleError = userRules.validate(form, form.custom_fields || {});
    if (ruleError) {
      setFormError(ruleError);
      setTab(userRules.isRequired('id_number') && !String(form.id_number || '').trim() ? 'Basic Info' : 'Documents & Bank');
      return;
    }
    const payload = {
      ...form,
      custom_fields: userRules.withCustomDefaults(form.custom_fields || {}),
      id_type: serializeStoredIdType(form.id_type, form.id_other_label),
      id_number: idValidation.normalizedNumber
    };
    if (submitInFlight.current) return;
    submitInFlight.current = true;
    setSubmitting(true);
    try {
      const result = await onSave(payload);
      if (result && result.error) {
        setFormError(result.error);
        if (['DUPLICATE_PHONE', 'DUPLICATE_EMAIL', 'DUPLICATE_EMPLOYEE_ID'].includes(result.code)) setTab('Basic Info');
        return;
      }
      setForm(createInitialAddUserForm());
      setTab('Basic Info');
      setFormError('');
      onClose();
    } catch (err) {
      setFormError(err?.message || 'Failed to add user. Please try again.');
    } finally {
      submitInFlight.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 flex items-start justify-between border-b border-slate-100">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Add New User</h2>
            <p className="text-xs text-slate-500 mt-1">
              Fill in the details. The user can log in immediately using their phone number.
            </p>
          </div>
          <button onClick={handleClose} className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Tab Segmented Bar matching Screenshot */}
        <div className="px-6 pt-3 bg-slate-50/60">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1 w-full">
            {[
              { id: 'Basic Info', icon: User },
              { id: 'Organization', icon: Building2 },
              { id: 'Documents & Bank', icon: FileText }
            ].map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.id}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 flex-1">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}
          {tab === 'Basic Info' && (
            <>
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3">
                  IDENTITY
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">{userRules.label('full_name', 'Full Name')}</label>
                    <input
                      type="text"
                      required
                      placeholder="John Doe"
                      value={form.full_name}
                      onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm focus:bg-white focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Birth</label>
                    <input
                      type="date"
                      value={form.dob}
                      onChange={(e) => setForm({ ...form, dob: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm focus:bg-white focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {userRules.label('phone', 'Phone Number')} <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={form.country_code}
                      onChange={(e) => setForm({ ...form, country_code: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm font-medium"
                    >
                      <option value="IN +91">IN +91</option>
                      <option value="AE +971">AE +971</option>
                      <option value="US +1">US +1</option>
                      <option value="GB +44">GB +44</option>
                    </select>
                    <input
                      type="text"
                      required
                      placeholder="9876543210"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm focus:bg-white focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Login Username
                    </label>
                    <input
                      type="text"
                      placeholder="Auto-generated if blank"
                      value={form.username}
                      onChange={(e) =>
                        setForm({ ...form, username: e.target.value.toLowerCase().replace(/\s+/g, '') })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm font-mono focus:bg-white focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Initial Password
                    </label>
                    <input
                      type="password"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      minLength={6}
                      placeholder="Min 6 characters — leave blank to use the server default"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm focus:bg-white focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                </div>
                <label className="mt-2 flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer" data-create-force-change>
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={Boolean(form.must_change_password)}
                    onChange={(e) => setForm({ ...form, must_change_password: e.target.checked })}
                  />
                  <span>Require a new password at first sign-in (the initial password works once).</span>
                </label>

                <div className="grid grid-cols-2 gap-3 mt-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                    <input
                      type="email"
                      data-field="email"
                      placeholder="name@company.com (optional)"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm focus:bg-white focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Employee ID</label>
                    <input
                      type="text"
                      data-field="employee_id"
                      placeholder="e.g. EMP-1024 (optional)"
                      value={form.employee_id}
                      onChange={(e) => setForm({ ...form, employee_id: e.target.value.toUpperCase() })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm font-mono focus:bg-white focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Place (City/Town)</label>
                    <input
                      type="text"
                      placeholder="Calicut / Nadapuram"
                      value={form.place}
                      onChange={(e) => setForm({ ...form, place: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm focus:bg-white focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Default Language</label>
                    <select
                      value={form.language}
                      onChange={(e) => setForm({ ...form, language: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm"
                    >
                      <option value="English">English</option>
                      <option value="Malayalam">Malayalam</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* GOVERNMENT ID CARD VERIFICATION (Dropdown -> Dynamic ID Number) */}
              <div className={`rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3 ${userRules.isHidden('id_number') ? 'hidden' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-[#0F3460]" />
                    <span>Government ID Card{userRules.isRequired('id_number') ? ' *' : ''}</span>
                  </h4>
                  {hasIdSelection && (
                    <button
                      type="button"
                      onClick={() => handleIdTypeChange('')}
                      className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      Clear ID
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Select ID Card Type
                  </label>
                  <select
                    value={form.id_type}
                    onChange={(e) => handleIdTypeChange(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:border-blue-800 focus:outline-none"
                  >
                    <option value="">-- Select ID Card (Aadhaar, Passport, PAN, etc.) --</option>
                    {GOVERNMENT_ID_TYPES.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                {form.id_type === 'Other Government ID' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Specify ID Card Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Ration Card, ESIC Card, Labour ID"
                      value={form.id_other_label}
                      onChange={(e) => {
                        setFormError('');
                        setForm({ ...form, id_other_label: e.target.value });
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                )}

                {hasIdSelection ? (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        {form.id_type === 'Other Government ID' && form.id_other_label.trim()
                          ? `${form.id_other_label.trim()} Number`
                          : selectedIdMeta?.numberLabel || 'ID Card Number'}{' '}
                        <span className="text-rose-500">*</span>
                      </label>
                      {form.id_number.trim() && (
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            idValidation.valid
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {idValidation.valid ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" /> Valid Format
                            </>
                          ) : (
                            'Incomplete / Invalid'
                          )}
                        </span>
                      )}
                    </div>
                    <input
                      ref={idNumberInputRef}
                      type="text"
                      required
                      inputMode={selectedIdMeta?.inputMode || 'text'}
                      maxLength={selectedIdMeta?.maxLength || 32}
                      placeholder={selectedIdMeta?.placeholder || 'Enter ID card number'}
                      value={form.id_number}
                      onChange={(e) => {
                        setFormError('');
                        setForm({
                          ...form,
                          id_number: formatIdNumberInput(form.id_type, e.target.value)
                        });
                      }}
                      className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-mono tracking-wider focus:outline-none ${
                        form.id_number.trim() && !idValidation.valid
                          ? 'border-amber-400 focus:border-amber-500'
                          : form.id_number.trim() && idValidation.valid
                            ? 'border-emerald-300 focus:border-emerald-500'
                            : 'border-slate-200 focus:border-blue-800'
                      }`}
                    />
                    <p
                      className={`text-[11px] mt-1 ${
                        form.id_number.trim() && !idValidation.valid ? 'text-amber-700 font-medium' : 'text-slate-500'
                      }`}
                    >
                      {form.id_number.trim() && !idValidation.valid
                        ? idValidation.error
                        : selectedIdMeta?.hint}
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Choose an ID card type from the dropdown above to enter the Aadhaar, Passport, PAN, Driving License, Voter ID, or other ID card number.
                  </p>
                )}
              </div>

              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3">
                  PERSONAL
                </h4>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Marital Status</label>
                    <select
                      value={form.marital_status}
                      onChange={(e) => setForm({ ...form, marital_status: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm"
                    >
                      <option value="Single">Single</option>
                      <option value="Married">Married</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Spouse Name</label>
                    <input
                      type="text"
                      placeholder="N/A"
                      value={form.spouse_name}
                      onChange={(e) => setForm({ ...form, spouse_name: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Number of Children</label>
                    <input
                      type="number"
                      min="0"
                      value={form.children_count}
                      onChange={(e) => setForm({ ...form, children_count: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="mt-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                  <textarea
                    rows="2"
                    placeholder="Full address"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3">
                  EDUCATION
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Secular Education</label>
                    <input
                      type="text"
                      placeholder="e.g. B.Tech, MBA (comma-separated)"
                      value={form.secular_edu}
                      onChange={(e) => setForm({ ...form, secular_edu: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = form.secular_edu.trim();
                          if (trimmed && !trimmed.endsWith(',')) {
                            setForm({ ...form, secular_edu: `${trimmed}, ` });
                          }
                        }
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Other Education</label>
                    <input
                      type="text"
                      placeholder="e.g. Diploma, Cert (comma-separated)"
                      value={form.other_edu}
                      onChange={(e) => setForm({ ...form, other_edu: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = form.other_edu.trim();
                          if (trimmed && !trimmed.endsWith(',')) {
                            setForm({ ...form, other_edu: `${trimmed}, ` });
                          }
                        }
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* PROFILE PHOTO UPLOAD BOX MATCHING SCREENSHOT */}
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3">
                  PROFILE PHOTO
                </h4>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                {!form.profile_photo ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full h-36 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 hover:bg-slate-100/70 hover:border-blue-300 transition-all flex flex-col items-center justify-center gap-2 cursor-pointer select-none"
                  >
                    <Upload className="w-6 h-6 text-slate-500" />
                    <span className="text-xs font-medium text-slate-500">
                      Click to upload image
                    </span>
                  </div>
                ) : (
                  <div className="w-full h-36 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/30 p-3 flex items-center justify-between px-6">
                    <div className="flex items-center gap-4">
                      <img
                        src={form.profile_photo}
                        alt="Profile Preview"
                        className="w-20 h-20 rounded-full object-cover border-2 border-white shadow-sm"
                      />
                      <div>
                        <p className="text-xs font-bold text-slate-800">Profile Photo Ready</p>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="text-[11px] font-semibold text-blue-700 hover:underline mt-1"
                        >
                          Change photo
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, profile_photo: '' })}
                      className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 transition-colors"
                      title="Remove image"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'Organization' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900">
                <strong>NYGRA Governance Rule:</strong> QC Inspectors report to <em>Head of Quality & R&D</em> and Stock Auditors report to <em>CFO</em> (never to the Main Godown Manager).
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role Directory Category</label>
                <select
                  value={form.role_category}
                  onChange={(e) => setForm({ ...form, role_category: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm"
                >
                  <option value="Super Admin">Super Admin</option>
                  <option value="Admin">Admin</option>
                  <option value="Production Team">Production Team (Production Planner)</option>
                  <option value="Procurement & Purchase">Procurement &amp; Purchase (Purchase Manager)</option>
                  <option value="Godown Manager">Godown Manager</option>
                  <option value="In-Charge">In-Charge</option>
                  <option value="Sub-Godown Staff">Sub-Godown Staff (Decoupled Godown)</option>
                  <option value="Quality Assurance & Lab QC">Quality Assurance &amp; Lab QC</option>
                  <option value="Managing Director & Board">Managing Director &amp; Board</option>
                  <option value="Branch Godown Staff">Branch Godown Staff</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Job Title / Designation</label>
                <select
                  value={form.role_title}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    const lower = nextTitle.toLowerCase();
                    const findUnit = (id, fallbackName) => {
                      const u = (units || []).find((x) => x.id === id);
                      return { id: u?.id || id, name: u?.name || fallbackName };
                    };
                    if (lower.includes('purchase manager')) {
                      const u = findUnit('U-DEPT-PROC', 'Central Procurement & Purchase Office');
                      setForm({
                        ...form,
                        role_title: nextTitle,
                        role_category: 'Procurement & Purchase',
                        unit_id: u.id,
                        unit_name: u.name,
                        reports_to_role: 'Admin (CEO)'
                      });
                    } else if (lower.includes('production planner') || lower.includes('production supervisor')) {
                      const u = findUnit('U-DEPT-PRODUCTION', 'Production Department');
                      setForm({
                        ...form,
                        role_title: nextTitle,
                        role_category: 'Production Team',
                        unit_id: u.id,
                        unit_name: u.name,
                        reports_to_role: 'Admin (CEO)'
                      });
                    } else if (lower.includes('chemical')) {
                      const u = findUnit('U-GODOWN-CHEM', 'Raw Material & Chemicals Godown');
                      setForm({
                        ...form,
                        role_title: nextTitle,
                        role_category: lower.includes('manager') ? 'Godown Manager' : 'In-Charge',
                        unit_id: u.id,
                        unit_name: u.name,
                        reports_to_role: lower.includes('manager') ? 'Admin (CEO)' : 'Chemicals Stock Manager'
                      });
                    } else if (lower.includes('packing')) {
                      const u = findUnit('U-GODOWN-PACK', 'Packing Materials Godown');
                      setForm({
                        ...form,
                        role_title: nextTitle,
                        role_category: lower.includes('manager') ? 'Godown Manager' : 'In-Charge',
                        unit_id: u.id,
                        unit_name: u.name,
                        reports_to_role: lower.includes('manager') ? 'Admin (CEO)' : 'Packing Materials Manager'
                      });
                    } else if (lower.includes('sub-godown')) {
                      const firstSub = (subGodowns || [])[0];
                      const nextId = firstSub?.id || 'SG-CALICUT';
                      const nextName = firstSub?.name || 'Calicut Godown';
                      setForm({
                        ...form,
                        role_title: nextTitle,
                        role_category: 'Sub-Godown Staff',
                        unit_id: nextId,
                        unit_name: nextName,
                        reports_to_role: lower.includes('manager') ? 'Super Admin (MD)' : 'Sub-Godown Manager'
                      });
                    } else if (lower.includes('main godown')) {
                      const u = findUnit('U-GODOWN-FG', 'Main Godown — Finished Goods (FG)');
                      setForm({
                        ...form,
                        role_title: nextTitle,
                        role_category: lower.includes('manager') ? 'Godown Manager' : 'In-Charge',
                        unit_id: u.id,
                        unit_name: u.name,
                        reports_to_role: lower.includes('manager') ? 'Admin (CEO)' : 'Main Godown FG Manager'
                      });
                    } else {
                      setForm({ ...form, role_title: nextTitle });
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm"
                >
                  <option value="Super Admin (MD)">Super Admin (MD)</option>
                  <option value="Admin (CEO)">Admin (CEO)</option>
                  <option value="Production Planner">Production Planner (Production Voucher Authority)</option>
                  <option value="Production Supervisor">Production Supervisor (Production Team)</option>
                  <option value="Purchase Manager">Purchase Manager (Chemicals &amp; Packing Procurement)</option>
                  <option value="Main Godown FG Manager">Main Godown FG Manager</option>
                  <option value="Main Godown FG In-Charge">Main Godown FG In-Charge</option>
                  <option value="Sub-Godown Manager">Sub-Godown Manager (Decoupled Sub-Godown)</option>
                  <option value="Sub-Godown In-Charge">Sub-Godown In-Charge (Decoupled Sub-Godown)</option>
                  <option value="Chemicals Stock Manager">Chemicals Stock Manager</option>
                  <option value="Chemical Stock In-Charge">Chemical Stock In-Charge</option>
                  <option value="Packing Materials Manager">Packing Materials Manager</option>
                  <option value="Packing Materials In-Charge">Packing Materials In-Charge</option>
                  <option value="Main Godown In-Charge">Main Godown In-Charge</option>
                  <option value="Godown In-Charge">Godown In-Charge</option>
                  <option value="Branch Godown In-Charge">Branch Godown In-Charge</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Godown / Factory Unit</label>
                <select
                  value={form.unit_id}
                  onChange={(e) => handleUnitChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm"
                >
                  {subGodowns.length > 0 && (
                    <optgroup label="Decoupled Sub-Godowns">
                      {subGodowns.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} ({g.code} • Sub-Godown)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Main Units &amp; Departments">
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.unit_type})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Direct Functional Reporting Line</label>
                <input
                  type="text"
                  value={form.reports_to_role}
                  onChange={(e) => setForm({ ...form, reports_to_role: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {tab === 'Documents & Bank' && (
            <div className="space-y-4">
              {/* Synced Government ID Document Copy Section */}
              <div className={`rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3 ${userRules.isHidden('id_number') ? 'hidden' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-[#0F3460]" />
                    <span>Government ID Proof &amp; Document Copy</span>
                  </h4>
                  {hasIdSelection && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
                      {form.id_type === 'Other Government ID' && form.id_other_label.trim()
                        ? form.id_other_label.trim()
                        : form.id_type}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ID Card Type</label>
                    <select
                      value={form.id_type}
                      onChange={(e) => handleIdTypeChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-800 focus:outline-none"
                    >
                      <option value="">-- Select ID Card Type --</option>
                      {GOVERNMENT_ID_TYPES.map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {hasIdSelection ? (selectedIdMeta?.numberLabel || 'ID Card Number') : 'ID Card Number'}
                    </label>
                    <input
                      type="text"
                      disabled={!hasIdSelection}
                      inputMode={selectedIdMeta?.inputMode || 'text'}
                      maxLength={selectedIdMeta?.maxLength || 32}
                      placeholder={hasIdSelection ? (selectedIdMeta?.placeholder || 'Enter ID number') : 'Select ID type first'}
                      value={form.id_number}
                      onChange={(e) => {
                        setFormError('');
                        setForm({
                          ...form,
                          id_number: formatIdNumberInput(form.id_type, e.target.value)
                        });
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-400 px-3 py-2 text-xs font-mono tracking-wider focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                </div>

                {form.id_type === 'Other Government ID' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Specify ID Card Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Ration Card, ESIC Card, Labour ID"
                      value={form.id_other_label}
                      onChange={(e) => setForm({ ...form, id_other_label: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-800 focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    ID Card Photo / Scan (Optional)
                  </label>
                  <input
                    ref={idDocInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleIdDocUpload}
                    className="hidden"
                  />
                  {!form.id_document_url ? (
                    <button
                      type="button"
                      onClick={() => idDocInputRef.current?.click()}
                      className="w-full py-3 px-4 rounded-xl border border-dashed border-slate-300 bg-white hover:bg-slate-50 hover:border-blue-400 text-xs font-semibold text-slate-600 flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-slate-500" />
                      <span>Upload ID Card Image (Aadhaar / Passport / PAN copy)</span>
                    </button>
                  ) : (
                    <div className="p-2.5 rounded-xl border border-blue-200 bg-blue-50/40 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={form.id_document_url}
                          alt="ID Document Preview"
                          className="w-14 h-10 rounded-lg object-cover border border-white shadow-2xs shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 truncate">ID Document Attached</div>
                          <button
                            type="button"
                            onClick={() => idDocInputRef.current?.click()}
                            className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                          >
                            Replace image
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, id_document_url: '' })}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                        title="Remove ID document"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                PAYROLL & BANK DETAILS
              </h4>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Account Holder Name</label>
                <input
                  type="text"
                  placeholder="Same as Full Name"
                  value={form.bank_account_name}
                  onChange={(e) => setForm({ ...form, bank_account_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {!userRules.isHidden('bank_account_no') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {userRules.label('bank_account_no', 'Account Number')}{userRules.isRequired('bank_account_no') ? ' *' : ''}
                  </label>
                  <input
                    type="text"
                    data-field="bank_account_no"
                    placeholder="e.g. 409120088192"
                    value={form.bank_account_no}
                    onChange={(e) => setForm({ ...form, bank_account_no: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm"
                  />
                </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">IFSC Code</label>
                  <input
                    type="text"
                    placeholder="e.g. FDRL0001201"
                    value={form.bank_ifsc}
                    onChange={(e) => setForm({ ...form, bank_ifsc: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Name & Branch</label>
                <input
                  type="text"
                  placeholder="e.g. Federal Bank, Mavoor Road Calicut"
                  value={form.bank_name}
                  onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm"
                />
              </div>

              <DynamicCustomFields
                formKey="userOnboarding"
                values={form.custom_fields || {}}
                onChange={(next) => setForm((prev) => ({ ...prev, custom_fields: next }))}
              />
            </div>
          )}

          {/* Footer */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (hasIdSelection && !idValidation.valid)}
              className="px-5 py-2 rounded-xl bg-[#0F3460] hover:bg-blue-950 disabled:opacity-50 text-white text-xs font-semibold shadow-xs cursor-pointer"
            >
              {submitting ? 'Adding User...' : 'Add User'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function BroadcastModal({ isOpen, onClose, onBroadcast }) {
  const [title, setTitle] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [targetRoles, setTargetRoles] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !message.trim() || sending) return;
    setSending(true);
    setErrorMsg('');
    try {
      const res = await onBroadcast({ title: title.trim(), message: message.trim(), target_roles: targetRoles || 'ALL' });
      if (res && (res.ok === false || res.error)) {
        setErrorMsg(res.error || 'Failed to send broadcast announcement.');
        return;
      }
      setTitle('');
      setMessage('');
      setTargetRoles('');
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to send broadcast announcement.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6">
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-slate-800" />
            <h3 className="text-base font-bold text-slate-900">Broadcast Announcement</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          Send a message to NYGRA ERP users. Leaving "Target Roles" empty will send to EVERYONE.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
            <input
              type="text"
              required
              placeholder="e.g. Monthly Stock Audit & Godown Cut-off Update"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-blue-800 px-3.5 py-2 text-sm focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Message</label>
            <textarea
              rows="3"
              required
              placeholder="Type your announcement here..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-800 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Target Roles (Optional - Empty for All)
            </label>
            <select
              value={targetRoles}
              onChange={(e) => setTargetRoles(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-600"
            >
              <option value="">Select specific roles... (Default: All NYGRA Staff)</option>
              <option value="Main Godown Staff">Main Godown Staff (Chem, Packing, FG)</option>
              <option value="Production Department">Production Department (Factory Floor Team)</option>
              <option value="Independent QC & Audit">Independent QC Inspectors & Stock Auditors</option>
              <option value="Branch Godown Managers">Malabar 4-Branch Managers (Calicut, Nadapuram, Nilambur, Malappuram)</option>
              <option value="Functional Heads">Functional Heads (Plant, SCM, Sales, QA, CFO)</option>
            </select>
            <p className="text-[11px] text-slate-400 mt-1">
              If empty, this announcement will be sent to all users in the system.
            </p>
          </div>
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={sending}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="px-5 py-2 rounded-xl bg-[#0F3460] hover:bg-blue-950 disabled:opacity-60 text-white text-xs font-semibold"
            >
              {sending ? 'Sending...' : 'Broadcast'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function NewProgramModal({ isOpen, onClose, onSave }) {
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [category, setCategory] = React.useState('General Program');
  const [isActive, setIsActive] = React.useState(true);
  const [fields, setFields] = React.useState(['Batch / Reference ID', 'Physical Verification Qty']);
  const [newField, setNewField] = React.useState('');
  const [scheduleFreq, setScheduleFreq] = React.useState('Weekly');
  const [reportFreq, setReportFreq] = React.useState('Every time it happens');

  if (!isOpen) return null;

  const handleAddField = () => {
    if (newField.trim()) {
      setFields([...fields, newField.trim()]);
      setNewField('');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title) return;
    onSave({
      title,
      description,
      category,
      is_active: isActive,
      data_fields: fields,
      schedule_freq: scheduleFreq.toLowerCase(),
      report_freq: reportFreq
    });
    setTitle('');
    setDescription('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-start justify-between mb-1">
          <h3 className="text-base font-bold text-slate-900">New Program / ERP Control SOP</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          Configure ERP workflow SOP details, schedule defaults, and report structure.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Program Title</label>
            <input
              type="text"
              required
              placeholder="e.g. Branch Weekly Stock & Damage Audit"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-blue-800 px-3.5 py-2 text-sm focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows="2"
              placeholder="Brief description of the ERP control program..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            >
              <option value="General Program">General Program (All Godowns & Branches)</option>
              <option value="Special Program">Special Program (QC / CFO / Batch Manufacturing)</option>
            </select>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsActive(!isActive)}
              className={`w-10 h-5 rounded-full transition-colors p-0.5 ${
                isActive ? 'bg-[#0F3460]' : 'bg-slate-300'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform ${
                  isActive ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
            <span className="text-xs font-semibold text-slate-700">Active</span>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <h4 className="text-xs font-bold text-slate-800">Report Data Fields</h4>
            <p className="text-[11px] text-slate-500 mb-2">
              Define what data needs to be collected specific to this program.
            </p>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {fields.map((f, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium"
                >
                  {f}
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="New field name..."
                value={newField}
                onChange={(e) => setNewField(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleAddField}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Field
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Default Schedule</label>
              <select
                value={scheduleFreq}
                onChange={(e) => setScheduleFreq(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="Daily">Daily</option>
                <option value="Weekly">Weekly</option>
                <option value="Monthly">Monthly</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Report Requirements</label>
              <select
                value={reportFreq}
                onChange={(e) => setReportFreq(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="Every time it happens">Every time it happens</option>
                <option value="Every week">Every week</option>
                <option value="Every month">Every month</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#0F3460] hover:bg-blue-950 text-white text-xs font-semibold"
            >
              Save Program
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
