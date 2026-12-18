import React, { useState, useEffect } from 'react';
import {
  SlidersHorizontal,
  Palette,
  Layers,
  LayoutGrid,
  FileText,
  History,
  RotateCcw,
  Save,
  Upload,
  Trash2,
  Plus,
  GripVertical,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  AlertTriangle,
  Eye,
  EyeOff,
  Lock,
  Sparkles,
  Tag,
  ListFilter,
  ShieldCheck,
  RefreshCw,
  Check
} from 'lucide-react';
import { useSystemConfig, applyThemeAndBrandingToDom, DynamicCustomFields } from '../context/SystemConfigContext.jsx';
import { isSuperAdminUser } from './SystemLogsView.jsx';
import { ROLE_LAYOUT_EDITOR_NAV_ID } from '../utils/roleDashboardLayouts.js';

const AVAILABLE_ICONS = [
  'LayoutGrid',
  'Layers',
  'Sparkles',
  'Factory',
  'Droplets',
  'Package',
  'FlaskConical',
  'History',
  'FileSpreadsheet',
  'Shield',
  'SlidersHorizontal',
  'Truck',
  'Boxes',
  'Activity'
];

const MENU_GROUPS = ['CORE', 'MASTER_DATA', 'INVENTORY', 'MANUFACTURING', 'GOVERNANCE'];

const COLOR_PRESETS = [
  { name: 'NYGRA Navy (Default)', primary: '#0F3460', secondary: '#1D4ED8', accent: '#10B981' },
  { name: 'Enterprise Emerald', primary: '#064E3B', secondary: '#059669', accent: '#3B82F6' },
  { name: 'Royal Indigo', primary: '#1E1B4B', secondary: '#4F46E5', accent: '#06B6D4' },
  { name: 'Slate Graphite', primary: '#0F172A', secondary: '#334155', accent: '#F59E0B' },
  { name: 'Crimson Industrial', primary: '#4C0519', secondary: '#E11D48', accent: '#10B981' }
];

export default function SystemCustomizerView({
  currentUser,
  onNavigateNav,
  embeddedInUnifiedStudio = false,
  controlledConfig = null,
  onChangeControlledConfig = null,
  onOpenRoleCanvas = null,
  onPublishUnified = null,
  unifiedSaving = false
}) {
  const isSuperAdmin = isSuperAdminUser(currentUser);
  const {
    version,
    config,
    versions,
    auditLogs,
    saving: contextSaving,
    updateSystemConfig,
    rollbackSystemConfig,
    resetSystemConfig,
    t
  } = useSystemConfig();

  const isControlled = Boolean(embeddedInUnifiedStudio && controlledConfig && onChangeControlledConfig);
  const saving = isControlled ? Boolean(unifiedSaving) : contextSaving;

  const [activeTab, setActiveTab] = useState('branding'); // 'branding' | 'navigation' | 'terminology' | 'forms' | 'dashboard' | 'versions'
  const [banner, setBanner] = useState(null);

  // Local editable drafts synced with live config (used when running standalone)
  const [localBrandingDraft, setLocalBrandingDraft] = useState(config.branding);
  const [localThemeDraft, setLocalThemeDraft] = useState(config.theme);
  const [localNavDraft, setLocalNavDraft] = useState(config.navigation);
  const [localTermDraft, setLocalTermDraft] = useState(config.terminology);
  const [localFormsDraft, setLocalFormsDraft] = useState(config.forms);
  const [localDropdownsDraft, setLocalDropdownsDraft] = useState(config.dropdowns);
  const [localWidgetsDraft, setLocalWidgetsDraft] = useState(config.dashboardWidgets);

  const brandingDraft = isControlled ? (controlledConfig.branding || config.branding) : localBrandingDraft;
  const themeDraft = isControlled ? (controlledConfig.theme || config.theme) : localThemeDraft;
  const navDraft = isControlled
    ? [...(controlledConfig.navigation || [])].sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
    : localNavDraft;
  const termDraft = isControlled ? (controlledConfig.terminology || {}) : localTermDraft;
  const formsDraft = isControlled ? (controlledConfig.forms || {}) : localFormsDraft;
  const dropdownsDraft = isControlled ? (controlledConfig.dropdowns || {}) : localDropdownsDraft;
  const widgetsDraft = isControlled
    ? [...(controlledConfig.dashboardWidgets || [])].sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
    : localWidgetsDraft;

  const setBrandingDraft = (next) =>
    isControlled ? onChangeControlledConfig({ branding: next }) : setLocalBrandingDraft(next);
  const setThemeDraft = (next) =>
    isControlled ? onChangeControlledConfig({ theme: next }) : setLocalThemeDraft(next);
  const setNavDraft = (next) =>
    isControlled ? onChangeControlledConfig({ navigation: next }) : setLocalNavDraft(next);
  const setTermDraft = (next) =>
    isControlled ? onChangeControlledConfig({ terminology: next }) : setLocalTermDraft(next);
  const setFormsDraft = (next) =>
    isControlled ? onChangeControlledConfig({ forms: next }) : setLocalFormsDraft(next);
  const setDropdownsDraft = (next) =>
    isControlled ? onChangeControlledConfig({ dropdowns: next }) : setLocalDropdownsDraft(next);
  const setWidgetsDraft = (next) =>
    isControlled ? onChangeControlledConfig({ dashboardWidgets: next }) : setLocalWidgetsDraft(next);

  // Drag-and-drop state
  const [dragNavIdx, setDragNavIdx] = useState(null);
  const [dragWidgetIdx, setDragWidgetIdx] = useState(null);

  // Terminology new entry state
  const [newTermKey, setNewTermKey] = useState('');
  const [newTermVal, setNewTermVal] = useState('');

  // Form & Dropdown builder state
  const [selectedFormKey, setSelectedFormKey] = useState('productMaster');
  const [selectedDropdownKey, setSelectedDropdownKey] = useState('paymentModes');
  const [newCustomField, setNewCustomField] = useState({
    label: '',
    key: '',
    type: 'text',
    required: false,
    defaultValue: '',
    optionsText: ''
  });
  const [newDropdownOption, setNewDropdownOption] = useState('');
  const [sandboxValues, setSandboxValues] = useState({});

  useEffect(() => {
    if (isControlled) return;
    setLocalBrandingDraft(config.branding);
    setLocalThemeDraft(config.theme);
    setLocalNavDraft(
      [...(config.navigation || [])].sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
    );
    setLocalTermDraft(config.terminology || {});
    setLocalFormsDraft(config.forms || {});
    setLocalDropdownsDraft(config.dropdowns || {});
    setLocalWidgetsDraft(
      [...(config.dashboardWidgets || [])].sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
    );
  }, [config, isControlled]);

  const showNotice = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 5500);
  };

  // Live DOM preview while tweaking standalone; unified store handles DOM lifecycle when embedded
  useEffect(() => {
    if (isControlled) return undefined;
    return () => {
      applyThemeAndBrandingToDom(config);
    };
  }, [config, isControlled]);

  const handleThemeDraftChange = (patch) => {
    const next = { ...themeDraft, ...patch };
    setThemeDraft(next);
    applyThemeAndBrandingToDom({ branding: brandingDraft, theme: next });
  };

  // Asset Upload Helper (converts safe raster image to Data URL)
  const handleAssetUpload = (field, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
      showNotice('err', 'SVG uploads are blocked for XSS security. Please upload PNG, JPG, WebP, GIF, or ICO.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      showNotice('err', 'Please select a valid raster image file (PNG, JPG, WebP, GIF, ICO).');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result;
      if (typeof dataUrl === 'string') {
        const next = { ...brandingDraft, [field]: dataUrl };
        setBrandingDraft(next);
        applyThemeAndBrandingToDom({ branding: next, theme: themeDraft });
        showNotice('ok', `Loaded ${file.name} into live draft preview. Click Publish to persist.`);
      }
    };
    reader.readAsDataURL(file);
  };

  // Save Handlers per Section (routes through unified atomic publish when embedded in Enterprise Studio)
  const handleSaveBrandingAndTheme = async () => {
    try {
      const summary = `Updated white-label branding (${brandingDraft.appName}) & theme (${themeDraft.primaryColor})`;
      if (isControlled && onPublishUnified) {
        const res = await onPublishUnified(summary);
        showNotice('ok', `Published unified snapshot v${res?.activeVersion || ''} across all terminals!`);
        return;
      }
      const res = await updateSystemConfig(
        { branding: brandingDraft, theme: themeDraft },
        'BRANDING_AND_THEME',
        summary,
        currentUser
      );
      showNotice('ok', `Published Branding & Theme configuration (v${res.version}) across all terminals!`);
    } catch (err) {
      showNotice('err', err.message);
    }
  };

  const handleSaveNavigation = async () => {
    try {
      const ordered = navDraft.map((item, idx) => ({ ...item, order: idx + 1 }));
      const summary = `Updated sidebar navigation order & module visibility (${ordered.filter((n) => n.enabled).length} enabled)`;
      if (isControlled && onPublishUnified) {
        setNavDraft(ordered);
        const res = await onPublishUnified(summary);
        showNotice('ok', `Published unified snapshot v${res?.activeVersion || ''} (Sidebar & Module structure)!`);
        return;
      }
      const res = await updateSystemConfig(
        { navigation: ordered },
        'NAVIGATION',
        summary,
        currentUser
      );
      showNotice('ok', `Published Sidebar Navigation & Module structure (v${res.version})!`);
    } catch (err) {
      showNotice('err', err.message);
    }
  };

  const handleSaveTerminology = async () => {
    try {
      const summary = `Updated global terminology dictionary (${Object.keys(termDraft).length} rules)`;
      if (isControlled && onPublishUnified) {
        const res = await onPublishUnified(summary);
        showNotice('ok', `Published unified snapshot v${res?.activeVersion || ''} (Terminology Dictionary)!`);
        return;
      }
      const res = await updateSystemConfig(
        { terminology: termDraft },
        'TERMINOLOGY',
        summary,
        currentUser
      );
      showNotice('ok', `Published Custom Terminology Dictionary (v${res.version})!`);
    } catch (err) {
      showNotice('err', err.message);
    }
  };

  const handleSaveFormsAndDropdowns = async () => {
    try {
      const summary = `Updated dynamic form fields & dropdown registries (${selectedFormKey})`;
      if (isControlled && onPublishUnified) {
        const res = await onPublishUnified(summary);
        showNotice('ok', `Published unified snapshot v${res?.activeVersion || ''} (Forms & Dropdown Schemas)!`);
        return;
      }
      const res = await updateSystemConfig(
        { forms: formsDraft, dropdowns: dropdownsDraft },
        'FORMS_AND_DROPDOWNS',
        summary,
        currentUser
      );
      showNotice('ok', `Published Dynamic Forms & Dropdown Schemas (v${res.version})!`);
    } catch (err) {
      showNotice('err', err.message);
    }
  };

  const handleSaveDashboardWidgets = async () => {
    try {
      const ordered = widgetsDraft.map((w, idx) => ({ ...w, order: idx + 1 }));
      const summary = `Updated Super Admin Monitoring Dashboard widget layout (${ordered.filter((w) => w.enabled).length} active)`;
      if (isControlled && onPublishUnified) {
        setWidgetsDraft(ordered);
        const res = await onPublishUnified(summary);
        showNotice('ok', `Published unified snapshot v${res?.activeVersion || ''} (Dashboard Widget Layout)!`);
        return;
      }
      const res = await updateSystemConfig(
        { dashboardWidgets: ordered },
        'DASHBOARD_LAYOUT',
        summary,
        currentUser
      );
      showNotice('ok', `Published Dashboard Widget Layout (v${res.version})!`);
    } catch (err) {
      showNotice('err', err.message);
    }
  };

  const handleRollback = async (targetVer) => {
    if (!window.confirm(`Restore entire ERP configuration to version v${targetVer}?`)) return;
    try {
      const res = await rollbackSystemConfig(targetVer, currentUser);
      showNotice('ok', `Restored configuration snapshot v${targetVer} (now active as v${res.version})!`);
    } catch (err) {
      showNotice('err', err.message);
    }
  };

  const handleFactoryReset = async () => {
    if (!window.confirm('Reset all white-labeling, menu order, terminology, and custom fields to factory defaults? (A version snapshot will still be saved for rollback).')) return;
    try {
      const res = await resetSystemConfig(currentUser);
      showNotice('ok', `Reset to Factory Defaults (v${res.version}). You can still roll back anytime.`);
    } catch (err) {
      showNotice('err', err.message);
    }
  };

  // Drag-and-Drop Reorder Helpers for Navigation
  const moveNavItem = (fromIdx, toIdx) => {
    if (toIdx < 0 || toIdx >= navDraft.length || fromIdx === toIdx) return;
    const copy = [...navDraft];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setNavDraft(copy.map((item, i) => ({ ...item, order: i + 1 })));
  };

  // Drag-and-Drop Reorder Helpers for Dashboard Widgets
  const moveWidgetItem = (fromIdx, toIdx) => {
    if (toIdx < 0 || toIdx >= widgetsDraft.length || fromIdx === toIdx) return;
    const copy = [...widgetsDraft];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setWidgetsDraft(copy.map((item, i) => ({ ...item, order: i + 1 })));
  };

  // Form Builder Helpers
  const activeFormSchema = formsDraft[selectedFormKey] || {
    title: selectedFormKey,
    standardFields: [],
    customFields: []
  };

  const updateStandardFieldRule = (fieldKey, prop, val) => {
    const updatedFields = (activeFormSchema.standardFields || []).map((f) =>
      f.key === fieldKey ? { ...f, [prop]: val } : f
    );
    setFormsDraft({
      ...formsDraft,
      [selectedFormKey]: { ...activeFormSchema, standardFields: updatedFields }
    });
  };

  const handleAddCustomField = () => {
    const label = newCustomField.label.trim();
    if (!label) {
      showNotice('err', 'Please enter a label for the custom field.');
      return;
    }
    const key =
      newCustomField.key.trim() ||
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
    const options =
      newCustomField.type === 'select'
        ? newCustomField.optionsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    const nextField = {
      id: `cf_${Date.now()}`,
      key,
      label,
      type: newCustomField.type,
      required: newCustomField.required,
      defaultValue: newCustomField.defaultValue,
      options
    };
    setFormsDraft({
      ...formsDraft,
      [selectedFormKey]: {
        ...activeFormSchema,
        customFields: [...(activeFormSchema.customFields || []), nextField]
      }
    });
    setNewCustomField({ label: '', key: '', type: 'text', required: false, defaultValue: '', optionsText: '' });
  };

  const handleDeleteCustomField = (fieldId) => {
    setFormsDraft({
      ...formsDraft,
      [selectedFormKey]: {
        ...activeFormSchema,
        customFields: (activeFormSchema.customFields || []).filter((cf) => cf.id !== fieldId)
      }
    });
  };

  // Dropdown Manager Helpers
  const activeDropdownList = dropdownsDraft[selectedDropdownKey] || [];

  const handleAddDropdownOption = () => {
    const label = newDropdownOption.trim();
    if (!label) return;
    setDropdownsDraft({
      ...dropdownsDraft,
      [selectedDropdownKey]: [
        ...activeDropdownList,
        { id: `opt_${Date.now()}`, label, enabled: true }
      ]
    });
    setNewDropdownOption('');
  };

  const toggleDropdownOption = (id) => {
    setDropdownsDraft({
      ...dropdownsDraft,
      [selectedDropdownKey]: activeDropdownList.map((o) =>
        o.id === id ? { ...o, enabled: !o.enabled } : o
      )
    });
  };

  const removeDropdownOption = (id) => {
    setDropdownsDraft({
      ...dropdownsDraft,
      [selectedDropdownKey]: activeDropdownList.filter((o) => o.id !== id)
    });
  };

  if (!isSuperAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center space-y-3 shadow-sm max-w-xl mx-auto mt-10">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-black text-slate-900">Super Admin Access Required</h2>
        <p className="text-xs text-slate-500">
          The No-Code Dynamic Configuration &amp; White-Labeling Engine is restricted to Super Admin accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Live Feedback Banner */}
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between shadow-sm ${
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
          <button type="button" onClick={() => setBanner(null)} className="font-black cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Top Studio Header (Hidden when hosted inside Enterprise Configuration Studio shell) */}
      {embeddedInUnifiedStudio ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'branding', label: '1. White-Label & Theme', icon: Palette },
              { id: 'navigation', label: '2. Modules & Drag-Drop Menu', icon: Layers },
              { id: 'terminology', label: '3. Custom Terminology', icon: Tag },
              { id: 'forms', label: '4. Dynamic Forms & Dropdowns', icon: FileText },
              { id: 'dashboard', label: '5. Executive Widgets', icon: LayoutGrid }
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-global-subtab={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    active
                      ? 'bg-[#0F3460] text-white shadow-2xs'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/70'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
          {onOpenRoleCanvas && (
            <button
              type="button"
              onClick={onOpenRoleCanvas}
              className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Edit Per-Role Canvas →</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-start gap-4">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-sm"
                style={{ backgroundColor: themeDraft.primaryColor || '#0F3460' }}
              >
                <SlidersHorizontal className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-black uppercase tracking-wider">
                    NO-CODE WHITE-LABEL &amp; CONFIGURATION ENGINE
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                    Active Snapshot: v{version} • Zero-Deploy Live Sync
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  System Customizer &amp; White-Label Studio
                </h1>
                <p className="text-xs text-slate-500 max-w-3xl">
                  Customize ERP branding, theme CSS variables, module toggles, drag-and-drop sidebar order, global terminology, custom JSON form fields, and dashboard layouts in real time with 1-click version rollback.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isSuperAdmin && onNavigateNav && (
                <button
                  type="button"
                  onClick={() => onNavigateNav(ROLE_LAYOUT_EDITOR_NAV_ID)}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Per-Role Dashboard Layout Editor</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('versions')}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                <span>Version History ({versions.length})</span>
              </button>
              <button
                type="button"
                onClick={handleFactoryReset}
                className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>
            </div>
          </div>

          {/* 6-Capability Studio Tabs */}
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
            {[
              { id: 'branding', label: '1. White-Label & Theme', icon: Palette },
              { id: 'navigation', label: '2. Modules & Drag-Drop Menu', icon: Layers },
              { id: 'terminology', label: '3. Custom Terminology', icon: Tag },
              { id: 'forms', label: '4. Dynamic Forms & Dropdowns', icon: FileText },
              { id: 'dashboard', label: '5. Dashboard Widget Builder', icon: LayoutGrid },
              { id: 'versions', label: `6. Rollback & Audit (${versions.length})`, icon: History }
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                    active
                      ? 'bg-[#0F3460] text-white shadow-sm'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/70'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 1: WHITE-LABELING & DYNAMIC THEME ENGINE
         ===================================================================== */}
      {activeTab === 'branding' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
            <div>
              <h2 className="text-base font-black text-slate-900">1. Company Metadata &amp; Document Branding</h2>
              <p className="text-xs text-slate-500">
                Updates sidebar brand header, browser window title, footer text, and GST invoice headers immediately.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">ERP Application Name</label>
                <input
                  type="text"
                  data-testid="studio-app-name-input"
                  value={brandingDraft.appName || ''}
                  onChange={(e) => setBrandingDraft({ ...brandingDraft, appName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-black text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Sidebar Tagline</label>
                <input
                  type="text"
                  value={brandingDraft.appTagline || ''}
                  onChange={(e) => setBrandingDraft({ ...brandingDraft, appTagline: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">2-Letter Monogram</label>
                <input
                  type="text"
                  maxLength={3}
                  value={brandingDraft.monogram || ''}
                  onChange={(e) => setBrandingDraft({ ...brandingDraft, monogram: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-black text-center uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Legal Entity Name (Invoices &amp; POs)</label>
                <input
                  type="text"
                  value={brandingDraft.companyLegalName || ''}
                  onChange={(e) => setBrandingDraft({ ...brandingDraft, companyLegalName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Support Phone</label>
                <input
                  type="text"
                  value={brandingDraft.supportPhone || ''}
                  onChange={(e) => setBrandingDraft({ ...brandingDraft, supportPhone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Global Footer Text</label>
                <input
                  type="text"
                  value={brandingDraft.footerText || ''}
                  onChange={(e) => setBrandingDraft({ ...brandingDraft, footerText: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-700"
                />
              </div>
            </div>

            {/* Brand Assets Uploaders */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <h3 className="text-sm font-black text-slate-900">2. White-Label Brand Assets (Logo, Favicon &amp; Login Banner)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { key: 'logoLightUrl', label: 'Primary ERP Logo (Light Mode)' },
                  { key: 'logoDarkUrl', label: 'Dark / OLED Mode Logo' },
                  { key: 'faviconUrl', label: 'Browser Tab Favicon' },
                  { key: 'loginBannerUrl', label: 'Login Screen Hero Banner' }
                ].map((asset) => (
                  <div key={asset.key} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">{asset.label}</span>
                      {brandingDraft[asset.key] && (
                        <button
                          type="button"
                          onClick={() => setBrandingDraft({ ...brandingDraft, [asset.key]: '' })}
                          className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Paste cloud CDN URL or upload file..."
                        value={brandingDraft[asset.key] || ''}
                        onChange={(e) => setBrandingDraft({ ...brandingDraft, [asset.key]: e.target.value })}
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      />
                      <label className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleAssetUpload(asset.key, e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Dynamic CSS Variables Theme Engine */}
            <div className="pt-4 border-t border-slate-100 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-slate-900">3. Real-Time CSS Variable Theme Engine</h3>
                  <p className="text-xs text-slate-500">
                    Injected globally via <code className="font-mono">--primary-color</code>, <code className="font-mono">--secondary-color</code>, and <code className="font-mono">--erp-font-family</code> with zero reload delay.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() =>
                        handleThemeDraftChange({
                          primaryColor: preset.primary,
                          secondaryColor: preset.secondary,
                          accentColor: preset.accent
                        })
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: preset.primary }} />
                      <span>{preset.name.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 uppercase">Primary Brand Color</div>
                    <div className="font-mono text-xs font-black text-slate-900 mt-0.5">{themeDraft.primaryColor}</div>
                  </div>
                  <input
                    type="color"
                    data-testid="studio-primary-color-input"
                    value={themeDraft.primaryColor || '#0F3460'}
                    onChange={(e) => handleThemeDraftChange({ primaryColor: e.target.value })}
                    className="w-10 h-10 rounded-lg cursor-pointer border-0"
                  />
                </div>
                <div className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 uppercase">Secondary Accent</div>
                    <div className="font-mono text-xs font-black text-slate-900 mt-0.5">{themeDraft.secondaryColor}</div>
                  </div>
                  <input
                    type="color"
                    value={themeDraft.secondaryColor || '#1D4ED8'}
                    onChange={(e) => handleThemeDraftChange({ secondaryColor: e.target.value })}
                    className="w-10 h-10 rounded-lg cursor-pointer border-0"
                  />
                </div>
                <div className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 uppercase">Success / KPI Accent</div>
                    <div className="font-mono text-xs font-black text-slate-900 mt-0.5">{themeDraft.accentColor}</div>
                  </div>
                  <input
                    type="color"
                    value={themeDraft.accentColor || '#10B981'}
                    onChange={(e) => handleThemeDraftChange({ accentColor: e.target.value })}
                    className="w-10 h-10 rounded-lg cursor-pointer border-0"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Global Font Family</label>
                  <select
                    value={themeDraft.fontFamily || 'Inter'}
                    onChange={(e) => handleThemeDraftChange({ fontFamily: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                  >
                    <option value="Inter">Inter (Enterprise Sans — Default)</option>
                    <option value="Plus Jakarta Sans">Plus Jakarta Sans (Modern Geometric)</option>
                    <option value="Roboto">Roboto (High-Density Industrial)</option>
                    <option value="JetBrains Mono">JetBrains Mono (Technical Telemetry)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">UI Border Radius Preset</label>
                  <select
                    value={themeDraft.borderRadius || '1rem'}
                    onChange={(e) => handleThemeDraftChange({ borderRadius: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                  >
                    <option value="0.5rem">Sharp Industrial (8px / 0.5rem)</option>
                    <option value="0.75rem">Balanced Enterprise (12px / 0.75rem)</option>
                    <option value="1rem">Modern Rounded (16px / 1rem — Default)</option>
                    <option value="1.25rem">Soft Executive (20px / 1.25rem)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveBrandingAndTheme}
                className="px-5 py-2.5 rounded-xl text-white text-xs font-black inline-flex items-center gap-2 shadow-sm cursor-pointer"
                style={{ backgroundColor: themeDraft.primaryColor || '#0F3460' }}
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Publishing...' : 'Publish Branding & Theme'}</span>
              </button>
            </div>
          </div>

          {/* Right 4 cols: Live Interactive White-Label Preview Card */}
          <div className="xl:col-span-4 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
            <div className="text-xs font-black uppercase tracking-wider text-slate-500">
              Live White-Label Shell Preview
            </div>
            <div
              className="p-5 border border-slate-200 shadow-sm space-y-4 bg-slate-50"
              style={{ borderRadius: themeDraft.borderRadius || '1rem' }}
            >
              {/* Mock Sidebar Header */}
              <div className="flex items-center gap-3 bg-white p-3.5 rounded-xl border border-slate-200">
                {brandingDraft.logoLightUrl ? (
                  <img
                    src={brandingDraft.logoLightUrl}
                    alt="Custom Logo"
                    className="w-10 h-10 object-contain rounded-lg border border-slate-100"
                  />
                ) : (
                  <div
                    className="w-10 h-10 rounded-xl flex flex-col items-center justify-center text-white font-black text-xs"
                    style={{ backgroundColor: themeDraft.primaryColor || '#0F3460' }}
                  >
                    <span>{brandingDraft.monogram || 'NY'}</span>
                    <span className="text-[7px] opacity-80">ERP</span>
                  </div>
                )}
                <div>
                  <div className="text-sm font-black text-slate-900">{brandingDraft.appName || 'NYGRA'}</div>
                  <div className="text-[10px] font-semibold text-slate-500">{brandingDraft.appTagline}</div>
                </div>
              </div>

              {/* Sample Active Menu + KPI Card */}
              <div
                className="px-3.5 py-2.5 rounded-xl text-white text-xs font-bold flex items-center justify-between"
                style={{ backgroundColor: themeDraft.primaryColor || '#0F3460' }}
              >
                <span>Super Admin Monitoring Dashboard</span>
                <span className="px-2 py-0.5 rounded bg-white/20 text-[10px]">Active</span>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-1.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  {brandingDraft.companyLegalName}
                </div>
                <div className="text-lg font-black" style={{ color: themeDraft.secondaryColor || '#1D4ED8' }}>
                  ₹59.83 Lakhs
                </div>
                <div className="text-[11px] font-bold" style={{ color: themeDraft.accentColor || '#10B981' }}>
                  ✓ Live CSS Theme Variables Active
                </div>
              </div>

              <div className="text-[10px] text-slate-400 text-center pt-2 border-t border-slate-200">
                {brandingDraft.footerText}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: MODULAR CONTROL & DRAG-AND-DROP NAVIGATION BUILDER
         ===================================================================== */}
      {activeTab === 'navigation' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-slate-900">
                Modular Control &amp; Drag-and-Drop Sidebar Navigation Builder
              </h2>
              <p className="text-xs text-slate-500">
                Drag rows (or use arrows) to reorder the sidebar menu, rename navigation labels, change icons, assign collapsible groups, or disable modules globally.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveNavigation}
              className="px-5 py-2.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Publish Sidebar & Module Layout'}</span>
            </button>
          </div>

          <div className="space-y-2">
            {navDraft.map((item, idx) => {
              const isLockedCore = item.id === 'Dashboard' || item.id === 'System Customizer';
              return (
                <div
                  key={item.id}
                  draggable
                  onDragStart={() => setDragNavIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragNavIdx !== null) moveNavItem(dragNavIdx, idx);
                    setDragNavIdx(null);
                  }}
                  className={`p-3.5 rounded-xl border transition flex flex-wrap items-center justify-between gap-3 ${
                    item.enabled
                      ? 'bg-white border-slate-200 hover:border-indigo-300'
                      : 'bg-slate-50 border-slate-200/60 opacity-65'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-[240px] flex-1">
                    <div className="cursor-grab text-slate-400 hover:text-slate-700" title="Drag to reorder">
                      <GripVertical className="w-4 h-4" />
                    </div>
                    <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-700 font-mono text-xs font-black flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <div className="flex-1 max-w-xs">
                      <input
                        type="text"
                        value={item.label}
                        onChange={(e) => {
                          const next = [...navDraft];
                          next[idx] = { ...item, label: e.target.value };
                          setNavDraft(next);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-black text-slate-900 bg-white"
                      />
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                        Route ID: {item.id} {item.superAdminOnly ? '• Super Admin Exclusive' : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Group Selector */}
                    <select
                      value={item.group || 'CORE'}
                      onChange={(e) => {
                        const next = [...navDraft];
                        next[idx] = { ...item, group: e.target.value };
                        setNavDraft(next);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 bg-slate-50"
                    >
                      {MENU_GROUPS.map((g) => (
                        <option key={g} value={g}>
                          Group: {g}
                        </option>
                      ))}
                    </select>

                    {/* Icon Selector */}
                    <select
                      value={item.icon || 'LayoutGrid'}
                      onChange={(e) => {
                        const next = [...navDraft];
                        next[idx] = { ...item, icon: e.target.value };
                        setNavDraft(next);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 bg-white"
                    >
                      {AVAILABLE_ICONS.map((ic) => (
                        <option key={ic} value={ic}>
                          Icon: {ic}
                        </option>
                      ))}
                    </select>

                    {/* Precision Up/Down Buttons */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveNavItem(idx, idx - 1)}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === navDraft.length - 1}
                        onClick={() => moveNavItem(idx, idx + 1)}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Enable / Disable Toggle */}
                    <button
                      type="button"
                      disabled={isLockedCore}
                      onClick={() => {
                        const next = [...navDraft];
                        next[idx] = { ...item, enabled: !item.enabled };
                        setNavDraft(next);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer ${
                        item.enabled
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-200 text-slate-600'
                      } ${isLockedCore ? 'opacity-60 cursor-not-allowed' : ''}`}
                    >
                      {item.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{item.enabled ? 'Enabled' : 'Disabled'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: DYNAMIC RENAMING & SYSTEM TERMINOLOGY DICTIONARY
         ===================================================================== */}
      {activeTab === 'terminology' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-slate-900">
                Global System Terminology &amp; Custom Labels Dictionary
              </h2>
              <p className="text-xs text-slate-500">
                Rename industry terms across headers, navigation menus, and form labels (e.g., change &ldquo;Godown&rdquo; to &ldquo;Warehouse&rdquo; or &ldquo;Despatch&rdquo; to &ldquo;Dispatch&rdquo;).
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveTerminology}
              className="px-5 py-2.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Publish Terminology Rules'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {Object.entries(termDraft).map(([orig, replacement]) => (
              <div key={orig} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                  <span>System Term: <strong className="text-slate-800">{orig}</strong></span>
                  <button
                    type="button"
                    onClick={() => {
                      const copy = { ...termDraft };
                      delete copy[orig];
                      setTermDraft(copy);
                    }}
                    className="text-rose-500 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
                <input
                  type="text"
                  value={replacement}
                  onChange={(e) => setTermDraft({ ...termDraft, [orig]: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-black text-indigo-950 bg-white"
                  placeholder={`Custom label for ${orig}`}
                />
              </div>
            ))}
          </div>

          {/* Add New Terminology Mapping */}
          <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-200 flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-bold text-indigo-950 mb-1">Original ERP Term</label>
              <input
                type="text"
                placeholder="e.g. Godown"
                value={newTermKey}
                onChange={(e) => setNewTermKey(e.target.value)}
                className="px-3 py-2 rounded-lg border border-indigo-300 text-xs font-bold bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-indigo-950 mb-1">Custom White-Label Replacement</label>
              <input
                type="text"
                placeholder="e.g. Warehouse"
                value={newTermVal}
                onChange={(e) => setNewTermVal(e.target.value)}
                className="px-3 py-2 rounded-lg border border-indigo-300 text-xs font-bold bg-white"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (!newTermKey.trim() || !newTermVal.trim()) return;
                setTermDraft({ ...termDraft, [newTermKey.trim()]: newTermVal.trim() });
                setNewTermKey('');
                setNewTermVal('');
              }}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Term Rule
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 4: DYNAMIC FORM & FIELD CUSTOMIZER + DROPDOWN OPTION MANAGER
         ===================================================================== */}
      {activeTab === 'forms' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left 7 cols: Form Field Rules & Custom Fields Generator */}
          <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900">
                  No-Code Form Field Rules &amp; Custom JSON Fields Generator
                </h2>
                <p className="text-xs text-slate-500">
                  Control field visibility/requirement rules and append dynamic custom fields stored in JSON without schema migrations.
                </p>
              </div>
              <select
                value={selectedFormKey}
                onChange={(e) => setSelectedFormKey(e.target.value)}
                className="px-3 py-2 rounded-xl border border-indigo-300 bg-indigo-50/50 text-xs font-black text-indigo-950"
              >
                {Object.entries(formsDraft).map(([k, f]) => (
                  <option key={k} value={k}>
                    {f.title || k}
                  </option>
                ))}
              </select>
            </div>

            {/* Standard Fields Rules Table */}
            <div className="space-y-2">
              <div className="text-xs font-black uppercase tracking-wider text-slate-500">
                Standard Fields Visibility &amp; Validation Rules
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
                {(activeFormSchema.standardFields || []).map((sf) => (
                  <div key={sf.key} className="p-3 bg-white flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <input
                        type="text"
                        value={sf.label}
                        onChange={(e) => updateStandardFieldRule(sf.key, 'label', e.target.value)}
                        className="font-bold text-slate-900 border-b border-transparent hover:border-slate-300 focus:border-indigo-500 focus:outline-none"
                      />
                      <div className="text-[10px] font-mono text-slate-400">field: {sf.key}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      {['required', 'visible', 'readonly', 'hidden'].map((rule) => (
                        <button
                          key={rule}
                          type="button"
                          onClick={() => updateStandardFieldRule(sf.key, 'rule', rule)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                            sf.rule === rule
                              ? rule === 'required'
                                ? 'bg-indigo-600 text-white'
                                : rule === 'hidden'
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {rule}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Custom Fields List & Generator */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="text-xs font-black uppercase tracking-wider text-indigo-800">
                Dynamic Custom Extension Fields ({(activeFormSchema.customFields || []).length})
              </div>
              <div className="space-y-2">
                {(activeFormSchema.customFields || []).map((cf) => (
                  <div
                    key={cf.id}
                    className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-200 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-black text-slate-900">{cf.label}</span>{' '}
                      <span className="px-2 py-0.5 rounded bg-white border border-indigo-200 font-mono text-[10px] font-bold text-indigo-700">
                        {cf.type.toUpperCase()}
                      </span>
                      {cf.required && (
                        <span className="ml-1.5 text-[10px] font-black text-rose-600">REQUIRED</span>
                      )}
                      <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                        jsonKey: customFields.{cf.key}{' '}
                        {cf.options?.length ? `• Options: [${cf.options.join(', ')}]` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomField(cf.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add New Custom Field Builder */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-black text-slate-800">+ Add New Custom Field to {activeFormSchema.title}</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    placeholder="Field Label (e.g. Batch Barcode)"
                    value={newCustomField.label}
                    onChange={(e) => setNewCustomField({ ...newCustomField, label: e.target.value })}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white font-semibold"
                  />
                  <select
                    value={newCustomField.type}
                    onChange={(e) => setNewCustomField({ ...newCustomField, type: e.target.value })}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white font-bold"
                  >
                    <option value="text">Text Input</option>
                    <option value="number">Number Input</option>
                    <option value="select">Dropdown / Select</option>
                    <option value="date">Date Picker</option>
                    <option value="toggle">Boolean Toggle</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Default Value (optional)"
                    value={newCustomField.defaultValue}
                    onChange={(e) => setNewCustomField({ ...newCustomField, defaultValue: e.target.value })}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  />
                </div>
                {newCustomField.type === 'select' && (
                  <input
                    type="text"
                    placeholder="Comma-separated dropdown options (e.g. Option A, Option B, Option C)"
                    value={newCustomField.optionsText}
                    onChange={(e) => setNewCustomField({ ...newCustomField, optionsText: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-300 text-xs bg-white"
                  />
                )}
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newCustomField.required}
                      onChange={(e) => setNewCustomField({ ...newCustomField, required: e.target.checked })}
                      className="w-4 h-4 accent-indigo-600"
                    />
                    <span>Mark as Required Field</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleAddCustomField}
                    className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Custom Field
                  </button>
                </div>
              </div>
            </div>

            {/* Live Sandbox Preview of DynamicCustomFields */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-[11px] font-black uppercase text-slate-400">Live Form Extension Render Preview</div>
              <DynamicCustomFields
                formKey={selectedFormKey}
                values={sandboxValues}
                onChange={setSandboxValues}
                customFieldsOverride={activeFormSchema.customFields}
              />
            </div>
          </div>

          {/* Right 5 cols: Centralized Dropdown Option Manager */}
          <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-black text-slate-900">Centralized Dropdown Option Manager</h2>
                <p className="text-xs text-slate-500">
                  Add, enable/disable, or remove global dropdown choices across Payment Modes, GST Tax Slabs, Lab QC Tags, and Dispatch Channels.
                </p>
              </div>

              <select
                value={selectedDropdownKey}
                onChange={(e) => setSelectedDropdownKey(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-black bg-slate-50"
              >
                <option value="paymentModes">Payment Modes &amp; Credit Terms</option>
                <option value="taxCategories">GST &amp; Tax Slab Categories</option>
                <option value="qcStatusTags">Lab QC &amp; Quarantine Status Tags</option>
                <option value="dispatchChannels">Outward Dispatch &amp; Sales Channels</option>
              </select>

              <div className="space-y-2 max-h-80 overflow-y-auto">
                {activeDropdownList.map((opt) => (
                  <div
                    key={opt.id}
                    className="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs bg-white"
                  >
                    <span className={`font-bold ${opt.enabled ? 'text-slate-900' : 'line-through text-slate-400'}`}>
                      {opt.label}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleDropdownOption(opt.id)}
                        className={`px-2 py-0.5 rounded text-[10px] font-black cursor-pointer ${
                          opt.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {opt.enabled ? 'Active' : 'Disabled'}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeDropdownOption(opt.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Add new dropdown option..."
                  value={newDropdownOption}
                  onChange={(e) => setNewDropdownOption(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                />
                <button
                  type="button"
                  onClick={handleAddDropdownOption}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-black cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleSaveFormsAndDropdowns}
              className="w-full py-2.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Publishing...' : 'Publish All Form & Dropdown Schemas'}</span>
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 5: DYNAMIC DASHBOARD & WIDGET LAYOUT BUILDER
         ===================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-slate-900">
                Dynamic Dashboard &amp; Widget Layout Builder
              </h2>
              <p className="text-xs text-slate-500">
                Drag-and-drop to reorder the Super Admin Monitoring Dashboard widget sections and toggle which blocks render by default.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isSuperAdmin && (onOpenRoleCanvas || onNavigateNav) && (
                <button
                  type="button"
                  onClick={() => (onOpenRoleCanvas ? onOpenRoleCanvas() : onNavigateNav(ROLE_LAYOUT_EDITOR_NAV_ID))}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer"
                >
                  <LayoutGrid className="w-4 h-4" />
                  <span>Open Per-Role Dashboard Canvas</span>
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveDashboardWidgets}
                className="px-5 py-2.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Publish Dashboard Widget Order'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {widgetsDraft.map((w, idx) => (
              <div
                key={w.id}
                draggable
                onDragStart={() => setDragWidgetIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragWidgetIdx !== null) moveWidgetItem(dragWidgetIdx, idx);
                  setDragWidgetIdx(null);
                }}
                className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                  w.enabled ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-200/60 opacity-60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <GripVertical className="w-4 h-4 text-slate-400 cursor-grab" />
                  <span className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-800 font-mono text-xs font-black flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <div>
                    <div className="text-xs font-black text-slate-900">{w.title}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      Widget ID: {w.id} • Category: {w.category}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveWidgetItem(idx, idx - 1)}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === widgetsDraft.length - 1}
                    onClick={() => moveWidgetItem(idx, idx + 1)}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...widgetsDraft];
                      next[idx] = { ...w, enabled: !w.enabled };
                      setWidgetsDraft(next);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                      w.enabled
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {w.enabled ? 'Visible on Dashboard' : 'Hidden'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 6: VERSION HISTORY, 1-CLICK ROLLBACK & AUDIT LOGS
         ===================================================================== */}
      {activeTab === 'versions' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left 6 cols: Version Snapshots & 1-Click Rollback */}
          <div className="xl:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
            <div>
              <h2 className="text-base font-black text-slate-900">
                Configuration Version Snapshots &amp; 1-Click Rollback
              </h2>
              <p className="text-xs text-slate-500">
                Every configuration change creates an immutable JSON snapshot. Restore any previous version with 1 click.
              </p>
            </div>

            <div className="space-y-2.5 max-h-[460px] overflow-y-auto">
              {versions.map((v) => {
                const isCurrent = Number(v.version) === Number(version);
                return (
                  <div
                    key={v.id}
                    className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                      isCurrent ? 'bg-emerald-50/50 border-emerald-300' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-black">
                          v{v.version}
                        </span>
                        {isCurrent && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                            ACTIVE
                          </span>
                        )}
                        <span className="text-xs font-bold text-slate-900">{v.change_summary}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        By {v.created_by} ({v.created_by_role}) • {String(v.created_at || '').replace('T', ' ').slice(0, 19)}
                      </div>
                    </div>

                    {!isCurrent && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleRollback(v.version)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore v{v.version}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 6 cols: Granular Configuration Audit Logs */}
          <div className="xl:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
            <div>
              <h2 className="text-base font-black text-slate-900">Configuration Governance &amp; Audit Trail</h2>
              <p className="text-xs text-slate-500">
                Tracks who modified what configuration section, version number, and timestamp.
              </p>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs max-h-[460px] overflow-y-auto">
              {auditLogs.length === 0 ? (
                <div className="p-8 text-center text-slate-400">No configuration audit events recorded yet.</div>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="p-3 bg-white hover:bg-slate-50 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono text-[10px] font-black">
                        v{log.version} • {log.section} ({log.action})
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {String(log.created_at || '').replace('T', ' ').slice(0, 19)}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900">{log.summary}</div>
                    <div className="text-[11px] text-slate-500">
                      Actor: <strong>{log.actor_name}</strong> ({log.actor_role})
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
