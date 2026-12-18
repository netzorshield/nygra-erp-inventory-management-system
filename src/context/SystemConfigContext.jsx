// =============================================================================
// NYGRA ERP — Global No-Code System Configuration Provider & Hook (useSystemConfig)
// Provides:
//   - High-speed cached configuration state + instant SSE invalidation across tabs/computers
//   - Real-time CSS variable injector (--primary-color, --secondary-color, --erp-radius, font)
//   - Dynamic terminology translator `t(str)` (e.g. "Godown" -> "Warehouse")
//   - Dynamic Form Field & Custom JSON Field Renderer (<DynamicCustomFields />)
// =============================================================================

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { apiFetch } from '../utils/apiClient.js';
import { buildFormRules, resolveCustomFieldOptions } from '../utils/formFieldCatalog.js';

const FALLBACK_CONFIG = {
  branding: {
    appName: 'NYGRA',
    appTagline: 'Manufacturing & Depots',
    companyLegalName: 'MALABAR MYLEGACY LLP',
    monogram: 'NY',
    logoLightUrl: '',
    logoDarkUrl: '',
    faviconUrl: '',
    loginBannerUrl: '',
    footerText: 'NYGRA Enterprise Resource Planning • ISO 9001:2015 Verified',
    supportEmail: 'support@nygra-erp.com',
    supportPhone: '+91 85476 23017',
    invoiceHeaderNote: 'GST Tax Invoice • Subject to Kozhikode Jurisdiction'
  },
  theme: {
    primaryColor: '#0F3460',
    secondaryColor: '#1D4ED8',
    accentColor: '#10B981',
    fontFamily: 'Inter',
    borderRadius: '1rem',
    density: 'comfortable'
  },
  navigation: [
    { id: 'Dashboard', label: 'Dashboard', icon: 'LayoutGrid', group: 'CORE', order: 1, enabled: true, superAdminOnly: false },
    { id: 'Brand & Product Master', label: 'Brand & Product Master', icon: 'Layers', group: 'MASTER_DATA', order: 2, enabled: true, superAdminOnly: true },
    { id: 'Catalog Setup', label: 'Catalog Setup', icon: 'Sparkles', group: 'MASTER_DATA', order: 3, enabled: true, superAdminOnly: true },
    { id: 'Main Godown FG', label: 'Main Godown FG', icon: 'Factory', group: 'INVENTORY', order: 4, enabled: true, superAdminOnly: false },
    { id: 'Chemicals Inventory', label: 'Chemicals Inventory', icon: 'Droplets', group: 'INVENTORY', order: 5, enabled: true, superAdminOnly: false },
    { id: 'Packing Materials', label: 'Packing Materials', icon: 'Package', group: 'INVENTORY', order: 6, enabled: true, superAdminOnly: false },
    { id: 'Production & Formulas', label: 'Production & Formulas', icon: 'FlaskConical', group: 'MANUFACTURING', order: 7, enabled: true, superAdminOnly: false },
    { id: 'Production Planner', label: 'Production Planner', icon: 'ClipboardList', group: 'MANUFACTURING', order: 7.5, enabled: true, superAdminOnly: false },
    { id: 'Logs', label: 'Logs', icon: 'History', group: 'GOVERNANCE', order: 8, enabled: true, superAdminOnly: true },
    { id: 'Advanced Export', label: 'Advanced Export', icon: 'FileSpreadsheet', group: 'GOVERNANCE', order: 9, enabled: true, superAdminOnly: true },
    { id: 'Admin', label: 'Admin', icon: 'Shield', group: 'GOVERNANCE', order: 10, enabled: true, superAdminOnly: true },
    { id: 'Hyper Jump', label: 'Hyper Jump', icon: 'Zap', group: 'GOVERNANCE', order: 10.5, enabled: true, superAdminOnly: true },
    { id: 'System Customizer', label: 'Enterprise Config Studio', icon: 'SlidersHorizontal', group: 'GOVERNANCE', order: 11, enabled: true, superAdminOnly: true }
  ],
  terminology: {
    Godown: 'Godown',
    Despatch: 'Despatch',
    Formula: 'Formula',
    Batch: 'Batch',
    SKU: 'SKU',
    Vendor: 'Vendor',
    Clients: 'Customers'
  },
  forms: {},
  dropdowns: {},
  dashboardWidgets: [
    { id: 'kpi_strip', title: '6 Live Enterprise KPI Cards', category: 'KPIS', order: 1, enabled: true, visibleRoles: ['Super Admin', 'Admin'] },
    { id: 'exception_engine', title: 'Smart Decision & Live Exception Engine', category: 'INTELLIGENCE', order: 2, enabled: true, visibleRoles: ['Super Admin', 'Admin'] },
    { id: 'analytics_studio', title: 'Interactive Enterprise Analytics & Live 5-Stage Batch Floor', category: 'ANALYTICS', order: 3, enabled: true, visibleRoles: ['Super Admin', 'Admin'] },
    { id: 'facility_matrix', title: '5-Pillar Multi-Facility & Supply Chain Command Matrix', category: 'OPERATIONS', order: 4, enabled: true, visibleRoles: ['Super Admin', 'Admin'] },
    { id: 'audit_stream', title: 'Live Cross-Godown Transaction Stream & Super Admin Command Suite', category: 'GOVERNANCE', order: 5, enabled: true, visibleRoles: ['Super Admin'] }
  ]
};

const SystemConfigContext = createContext(null);

/**
 * Inject dynamic CSS variables, font family, border radius, document title, and favicon in real time.
 */
export function applyThemeAndBrandingToDom(config) {
  if (typeof document === 'undefined' || !config) return;
  const root = document.documentElement;
  const theme = config.theme || FALLBACK_CONFIG.theme;
  const branding = config.branding || FALLBACK_CONFIG.branding;

  root.style.setProperty('--primary-color', theme.primaryColor || '#0F3460');
  root.style.setProperty('--secondary-color', theme.secondaryColor || '#1D4ED8');
  root.style.setProperty('--accent-color', theme.accentColor || '#10B981');
  root.style.setProperty('--erp-radius', theme.borderRadius || '1rem');
  root.style.setProperty(
    '--erp-font-family',
    `'${theme.fontFamily || 'Inter'}', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
  );
  document.body.style.fontFamily = `var(--erp-font-family)`;

  if (branding.appName) {
    document.title = `${branding.appName} ERP — ${branding.appTagline || 'Enterprise System'}`;
  }
  // index.html ships several icon links (ico + 16/32 px PNGs) and browsers pick the
  // best size match, so a custom favicon must replace every one of them. The shipped
  // href is remembered so clearing the custom favicon (reset, rollback, discard)
  // brings the NYGRA logo back without a reload.
  const iconLinks = document.querySelectorAll("link[rel~='icon']");
  iconLinks.forEach((link) => {
    if (!link.dataset.defaultHref) link.dataset.defaultHref = link.getAttribute('href') || '';
    if (link.dataset.defaultType === undefined) link.dataset.defaultType = link.getAttribute('type') || '';
    if (branding.faviconUrl) {
      link.href = branding.faviconUrl;
      link.removeAttribute('type');
    } else if (link.dataset.defaultHref) {
      link.setAttribute('href', link.dataset.defaultHref);
      if (link.dataset.defaultType) link.setAttribute('type', link.dataset.defaultType);
    }
  });
  if (branding.faviconUrl && iconLinks.length === 0) {
    const link = document.createElement('link');
    link.rel = 'icon';
    link.href = branding.faviconUrl;
    document.head.appendChild(link);
  }
}

export function SystemConfigProvider({ children, currentUser }) {
  const [configState, setConfigState] = useState({
    version: 1,
    config: FALLBACK_CONFIG,
    versions: [],
    auditLogs: [],
    loading: true,
    saving: false
  });

  const fetchSystemConfig = useCallback(async () => {
    try {
      const res = await apiFetch('/api/system-config');
      if (res?.config) {
        const merged = {
          ...FALLBACK_CONFIG,
          ...res.config,
          branding: { ...FALLBACK_CONFIG.branding, ...(res.config.branding || {}) },
          theme: { ...FALLBACK_CONFIG.theme, ...(res.config.theme || {}) }
        };
        setConfigState({
          version: res.version || 1,
          config: merged,
          versions: res.versions || [],
          auditLogs: res.auditLogs || [],
          updatedBy: res.updatedBy,
          updatedAt: res.updatedAt,
          loading: false,
          saving: false
        });
        applyThemeAndBrandingToDom(merged);
      }
    } catch (err) {
      console.warn('[SystemConfig Load Warning]:', err?.message);
      setConfigState((p) => ({ ...p, loading: false }));
    }
  }, []);

  useEffect(() => {
    fetchSystemConfig();
  }, [fetchSystemConfig]);

  // Apply DOM variables whenever theme or branding changes
  useEffect(() => {
    applyThemeAndBrandingToDom(configState.config);
  }, [configState.config]);

  // Save partial or full configuration update (Super Admin only)
  const updateSystemConfig = useCallback(
    async (partialConfig, section = 'SYSTEM_CONFIG', changeSummary = '', actorOverride = null) => {
      const actor = actorOverride || currentUser;
      setConfigState((p) => ({ ...p, saving: true }));
      try {
        const res = await apiFetch('/api/system-config', {
          method: 'PATCH',
          headers: actor?.id ? { 'x-actor-id': actor.id, 'x-actor-user-id': actor.id } : {},
          body: {
            config: partialConfig,
            section,
            change_summary: changeSummary,
            actor_id: actor?.id || '',
            actor_name: actor?.full_name || 'Super Admin',
            actor_role: actor?.role_title || 'Super Admin'
          }
        });
        const merged = {
          ...FALLBACK_CONFIG,
          ...res.config,
          branding: { ...FALLBACK_CONFIG.branding, ...(res.config.branding || {}) },
          theme: { ...FALLBACK_CONFIG.theme, ...(res.config.theme || {}) }
        };
        setConfigState({
          version: res.version || 1,
          config: merged,
          versions: res.versions || [],
          auditLogs: res.auditLogs || [],
          updatedBy: res.updatedBy,
          updatedAt: res.updatedAt,
          loading: false,
          saving: false
        });
        applyThemeAndBrandingToDom(merged);
        return res;
      } catch (err) {
        setConfigState((p) => ({ ...p, saving: false }));
        throw err;
      }
    },
    [currentUser]
  );

  // 1-Click Version Rollback
  const rollbackSystemConfig = useCallback(
    async (targetVersion, actorOverride = null) => {
      const actor = actorOverride || currentUser;
      setConfigState((p) => ({ ...p, saving: true }));
      try {
        const res = await apiFetch('/api/system-config/rollback', {
          method: 'POST',
          headers: actor?.id ? { 'x-actor-id': actor.id, 'x-actor-user-id': actor.id } : {},
          body: {
            target_version: targetVersion,
            actor_id: actor?.id || '',
            actor_name: actor?.full_name || 'Super Admin',
            actor_role: actor?.role_title || 'Super Admin'
          }
        });
        const merged = {
          ...FALLBACK_CONFIG,
          ...(res.config || {}),
          branding: { ...FALLBACK_CONFIG.branding, ...(res.config?.branding || {}) },
          theme: { ...FALLBACK_CONFIG.theme, ...(res.config?.theme || {}) }
        };
        setConfigState({
          version: res.version || 1,
          config: merged,
          versions: res.versions || [],
          auditLogs: res.auditLogs || [],
          updatedBy: res.updatedBy,
          updatedAt: res.updatedAt,
          loading: false,
          saving: false
        });
        applyThemeAndBrandingToDom(merged);
        return res;
      } catch (err) {
        setConfigState((p) => ({ ...p, saving: false }));
        throw err;
      }
    },
    [currentUser]
  );

  // Factory Reset Configuration
  const resetSystemConfig = useCallback(async (actorOverride = null) => {
    const actor = actorOverride || currentUser;
    setConfigState((p) => ({ ...p, saving: true }));
    try {
      const res = await apiFetch('/api/system-config/reset', {
        method: 'POST',
        headers: actor?.id ? { 'x-actor-id': actor.id, 'x-actor-user-id': actor.id } : {},
        body: {
          actor_id: actor?.id || '',
          actor_name: actor?.full_name || 'Super Admin',
          actor_role: actor?.role_title || 'Super Admin'
        }
      });
      const merged = {
        ...FALLBACK_CONFIG,
        ...(res.config || {}),
        branding: { ...FALLBACK_CONFIG.branding, ...(res.config?.branding || {}) },
        theme: { ...FALLBACK_CONFIG.theme, ...(res.config?.theme || {}) }
      };
      setConfigState({
        version: res.version || 1,
        config: merged,
        versions: res.versions || [],
        auditLogs: res.auditLogs || [],
        updatedBy: res.updatedBy,
        updatedAt: res.updatedAt,
        loading: false,
        saving: false
      });
      applyThemeAndBrandingToDom(merged);
      return res;
    } catch (err) {
      setConfigState((p) => ({ ...p, saving: false }));
      throw err;
    }
  }, [currentUser]);

  // Dynamic Terminology Translator `t(str)` — replaces configured terms globally
  const t = useCallback(
    (inputStr) => {
      if (!inputStr || typeof inputStr !== 'string') return inputStr;
      const dict = configState.config?.terminology || {};
      let out = inputStr;
      for (const [orig, replacement] of Object.entries(dict)) {
        if (!orig || !replacement || orig === replacement) continue;
        const regex = new RegExp(`\\b${orig.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s?)\\b`, 'gi');
        out = out.replace(regex, (match, pluralSuffix) => {
          const isUpper = match === match.toUpperCase() && match.length > 1;
          const base = isUpper ? replacement.toUpperCase() : replacement;
          return `${base}${pluralSuffix || ''}`;
        });
      }
      return out;
    },
    [configState.config?.terminology]
  );

  // Helper: Get Dropdown Options by Registry Key
  const getDropdownOptions = useCallback(
    (listKey) => {
      const list = configState.config?.dropdowns?.[listKey];
      if (!Array.isArray(list)) return [];
      return list.filter((item) => item.enabled !== false);
    },
    [configState.config?.dropdowns]
  );

  // Helper: Get Form Schema (Standard Field Rules + Custom Fields)
  const getFormSchema = useCallback(
    (formKey) => {
      return configState.config?.forms?.[formKey] || { standardFields: [], customFields: [] };
    },
    [configState.config?.forms]
  );

  const value = useMemo(
    () => ({
      ...configState,
      branding: configState.config?.branding || FALLBACK_CONFIG.branding,
      theme: configState.config?.theme || FALLBACK_CONFIG.theme,
      navigation: configState.config?.navigation || FALLBACK_CONFIG.navigation,
      terminology: configState.config?.terminology || FALLBACK_CONFIG.terminology,
      forms: configState.config?.forms || {},
      dropdowns: configState.config?.dropdowns || {},
      dashboardWidgets: configState.config?.dashboardWidgets || FALLBACK_CONFIG.dashboardWidgets,
      t,
      getDropdownOptions,
      getFormSchema,
      refreshSystemConfig: fetchSystemConfig,
      updateSystemConfig,
      rollbackSystemConfig,
      resetSystemConfig
    }),
    [
      configState,
      t,
      getDropdownOptions,
      getFormSchema,
      fetchSystemConfig,
      updateSystemConfig,
      rollbackSystemConfig,
      resetSystemConfig
    ]
  );

  return <SystemConfigContext.Provider value={value}>{children}</SystemConfigContext.Provider>;
}

export function useSystemConfig() {
  const ctx = useContext(SystemConfigContext);
  if (!ctx) {
    return {
      version: 1,
      config: FALLBACK_CONFIG,
      branding: FALLBACK_CONFIG.branding,
      theme: FALLBACK_CONFIG.theme,
      navigation: FALLBACK_CONFIG.navigation,
      terminology: FALLBACK_CONFIG.terminology,
      forms: {},
      dropdowns: {},
      dashboardWidgets: FALLBACK_CONFIG.dashboardWidgets,
      versions: [],
      auditLogs: [],
      loading: false,
      saving: false,
      t: (s) => s,
      getDropdownOptions: () => [],
      getFormSchema: () => ({ standardFields: [], customFields: [] }),
      refreshSystemConfig: async () => {},
      updateSystemConfig: async () => {},
      rollbackSystemConfig: async () => {},
      resetSystemConfig: async () => {}
    };
  }
  return ctx;
}

/**
 * Field rules the Studio set for one form (see utils/formFieldCatalog.js):
 * rule/isHidden/isReadOnly/isRequired/label per standard field, the custom fields
 * (select options resolved from central dropdown lists), withCustomDefaults and validate.
 */
export function useFormRules(formKey) {
  const { getFormSchema, dropdowns } = useSystemConfig();
  const schema = getFormSchema(formKey);
  return useMemo(() => buildFormRules(formKey, schema, dropdowns), [formKey, schema, dropdowns]);
}

/**
 * Reusable Drop-in Component to Render No-Code Custom Fields for Any ERP Form
 */
export function DynamicCustomFields({ formKey, values = {}, onChange, customFieldsOverride = null, dropdownsOverride = null }) {
  const { getFormSchema, dropdowns, t } = useSystemConfig();
  const schema = getFormSchema(formKey);
  const optionLists = dropdownsOverride || dropdowns || {};
  const rawFields = Array.isArray(customFieldsOverride)
    ? customFieldsOverride
    : Array.isArray(schema?.customFields)
      ? schema.customFields
      : [];
  const customFields = rawFields.map((cf) =>
    cf.type === 'select' ? { ...cf, options: resolveCustomFieldOptions(cf, optionLists) } : cf
  );

  if (customFields.length === 0) return null;

  const handleFieldChange = (key, val) => {
    if (onChange) {
      onChange({ ...values, [key]: val });
    }
  };

  return (
    <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-3">
      <div className="text-[11px] font-black uppercase tracking-wider text-indigo-900">
        {t('Custom ERP Extension Fields')} ({customFields.length})
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {customFields.map((cf) => {
          const currentVal =
            values[cf.key] !== undefined
              ? values[cf.key]
              : cf.type === 'select'
                ? cf.defaultValue || (cf.options || [])[0] || ''
                : cf.defaultValue || '';
          return (
            <div key={cf.id || cf.key}>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                {t(cf.label)} {cf.required && <span className="text-rose-600">*</span>}
              </label>
              {cf.type === 'select' ? (
                <select
                  required={cf.required}
                  value={currentVal}
                  onChange={(e) => handleFieldChange(cf.key, e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white text-slate-800"
                >
                  {(cf.options || []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : cf.type === 'toggle' ? (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 mt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(currentVal === true || currentVal === 'true')}
                    onChange={(e) => handleFieldChange(cf.key, e.target.checked)}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>{currentVal ? 'Enabled' : 'Disabled'}</span>
                </label>
              ) : (
                <input
                  type={cf.type === 'number' ? 'number' : cf.type === 'date' ? 'date' : 'text'}
                  required={cf.required}
                  value={currentVal}
                  onChange={(e) => handleFieldChange(cf.key, e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white text-slate-800"
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
