// =============================================================================
// NYGRA ERP — Form field catalog for the Enterprise Configuration Studio
// The Studio's "Dynamic Forms" tab stores a rule per standard field
// (required / visible / readonly / hidden) and a list of custom fields per form.
// This catalog is the single source of truth for which standard fields really exist
// on each form, and which rules each field can safely take: a field the server or
// the form's own logic depends on cannot be hidden or made optional.
// =============================================================================

export const FIELD_RULES = ['required', 'visible', 'readonly', 'hidden'];

const ANY = FIELD_RULES;

export const FORM_FIELD_CATALOG = {
  productMaster: {
    title: 'Brand & Product Master Form',
    usedIn: 'Brand & Product Master → Add / Edit Product',
    fields: [
      { key: 'product_name', label: 'Finished Product Variant Name', allowed: ['required'], lockReason: 'Every product needs a name.' },
      { key: 'sku_code', label: 'Master SKU Code', allowed: ANY, defaultRule: 'visible' },
      { key: 'brand_code', label: 'Brand', allowed: ['required', 'readonly'], defaultRule: 'required', lockReason: 'Every product belongs to a brand.' },
      { key: 'product_family', label: 'Product Family', allowed: ['required', 'visible', 'readonly'], defaultRule: 'visible', lockReason: 'Batch sizing uses the family, so it cannot be hidden.' },
      { key: 'unit_mrp', label: 'Unit MRP (₹)', allowed: ANY, defaultRule: 'required' },
      { key: 'standard_batch_size', label: 'Standard Batch Size', allowed: ANY, defaultRule: 'visible' },
      { key: 'damage_buffer_pct', label: 'Damage Buffer %', allowed: ANY, defaultRule: 'visible' },
      { key: 'notes', label: 'Formulation & Pack Notes', allowed: ANY, defaultRule: 'visible' }
    ]
  },
  productionFormula: {
    title: 'Production Formula Form',
    usedIn: 'Production & Formulas → Formula builder',
    fields: [
      { key: 'formula_name', label: 'Formula Title', allowed: ['required'], lockReason: 'Every formula needs a title.' },
      { key: 'product_name', label: 'Target Finished Product', allowed: ['required'], lockReason: 'A formula must point at the product it makes.' },
      { key: 'bom_code', label: 'BOM Formula Code', allowed: ANY, defaultRule: 'visible' },
      { key: 'reactor_type', label: 'Designated Reactor / Mixer', allowed: ANY, defaultRule: 'visible' },
      { key: 'target_ph', label: 'Target pH Range', allowed: ANY, defaultRule: 'visible' },
      { key: 'target_viscosity', label: 'Target Viscosity (cP)', allowed: ANY, defaultRule: 'visible' }
    ]
  },
  chemicalPurchaseOrder: {
    title: 'Chemical Purchase Order Form',
    usedIn: 'Chemicals Inventory / Purchase Manager → Smart Purchase Order',
    fields: [
      { key: 'vendor', label: 'Supplier / Vendor', allowed: ['required'], lockReason: 'A purchase order needs a supplier.' },
      { key: 'payment_terms', label: 'Payment Terms', allowed: ANY, defaultRule: 'visible' },
      { key: 'delivery_location', label: 'Delivery Location', allowed: ANY, defaultRule: 'visible' },
      { key: 'special_notes', label: 'Special Notes', allowed: ANY, defaultRule: 'visible' }
    ]
  },
  userOnboarding: {
    title: 'Staff & User Onboarding Form',
    usedIn: 'Admin → Add User, and Edit Member',
    fields: [
      { key: 'full_name', label: 'Employee Full Name', allowed: ['required'], lockReason: 'Every account needs a name.' },
      { key: 'phone', label: 'Mobile Phone Number', allowed: ['required'], lockReason: 'Staff can sign in with their phone number.' },
      { key: 'bank_account_no', label: 'Bank Account Number', allowed: ANY, defaultRule: 'visible' },
      { key: 'id_number', label: 'Government ID Number', allowed: ANY, defaultRule: 'visible' }
    ]
  }
};

export function getCatalogField(formKey, fieldKey) {
  return FORM_FIELD_CATALOG[formKey]?.fields.find((f) => f.key === fieldKey) || null;
}

// The rule actually applied to a field: the stored rule if this field allows it,
// otherwise the field's default (or its first allowed rule).
export function resolveFieldRule(formKey, fieldKey, storedRule) {
  const meta = getCatalogField(formKey, fieldKey);
  if (!meta) return FIELD_RULES.includes(storedRule) ? storedRule : 'visible';
  if (storedRule && meta.allowed.includes(storedRule)) return storedRule;
  return meta.defaultRule && meta.allowed.includes(meta.defaultRule) ? meta.defaultRule : meta.allowed[0];
}

// Standard fields shown in the Studio: the catalog's real fields, carrying any stored
// label/rule. Stored entries for fields that are not on the form are dropped.
export function catalogStandardFields(formKey, storedStandardFields = []) {
  const catalog = FORM_FIELD_CATALOG[formKey];
  if (!catalog) return storedStandardFields;
  const storedByKey = new Map((storedStandardFields || []).map((f) => [f.key, f]));
  return catalog.fields.map((meta) => {
    const stored = storedByKey.get(meta.key);
    return {
      key: meta.key,
      label: (stored?.label && String(stored.label).trim()) || meta.label,
      rule: resolveFieldRule(formKey, meta.key, stored?.rule),
      allowed: meta.allowed,
      lockReason: meta.lockReason || ''
    };
  });
}

function isBlank(value) {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string') return value.trim() === '';
  return false;
}

// Options for a custom select field: its own list, or a central Dropdown list.
export function resolveCustomFieldOptions(field, dropdowns = {}) {
  if (field?.optionsSource && Array.isArray(dropdowns?.[field.optionsSource])) {
    return dropdowns[field.optionsSource]
      .filter((o) => o && o.enabled !== false)
      .map((o) => String(o.label || '').trim())
      .filter(Boolean);
  }
  return Array.isArray(field?.options) ? field.options : [];
}

// Build the rule helpers a form uses. `schema` is the stored form config
// ({ standardFields, customFields }); `dropdowns` is the stored dropdown registry.
export function buildFormRules(formKey, schema = {}, dropdowns = {}) {
  const storedByKey = new Map((schema?.standardFields || []).map((f) => [f.key, f]));
  const ruleOf = (key) => resolveFieldRule(formKey, key, storedByKey.get(key)?.rule);
  const labelOf = (key, fallback) => {
    const stored = storedByKey.get(key)?.label;
    return (stored && String(stored).trim()) || fallback || getCatalogField(formKey, key)?.label || key;
  };
  const customFields = (Array.isArray(schema?.customFields) ? schema.customFields : []).map((cf) => ({
    ...cf,
    options: cf.type === 'select' ? resolveCustomFieldOptions(cf, dropdowns) : cf.options || []
  }));

  // Custom values with each field's default filled in where nothing was entered, so
  // a default shown in the form is also what gets saved.
  const withCustomDefaults = (values = {}) => {
    const out = { ...(values || {}) };
    for (const cf of customFields) {
      if (out[cf.key] !== undefined) continue;
      if (cf.type === 'toggle') out[cf.key] = cf.defaultValue === true || cf.defaultValue === 'true';
      else if (cf.type === 'select') out[cf.key] = cf.defaultValue || cf.options[0] || '';
      else if (!isBlank(cf.defaultValue)) out[cf.key] = cf.defaultValue;
    }
    return out;
  };

  // First problem with the entered values, or '' when the form may be saved.
  const validate = (standardValues = {}, customValues = {}) => {
    for (const meta of FORM_FIELD_CATALOG[formKey]?.fields || []) {
      if (ruleOf(meta.key) === 'required' && isBlank(standardValues[meta.key])) {
        return `${labelOf(meta.key)} is required.`;
      }
    }
    const filled = withCustomDefaults(customValues);
    for (const cf of customFields) {
      if (cf.required && cf.type !== 'toggle' && isBlank(filled[cf.key])) {
        return `${cf.label} is required.`;
      }
    }
    return '';
  };

  return {
    rule: ruleOf,
    label: labelOf,
    isHidden: (key) => ruleOf(key) === 'hidden',
    isReadOnly: (key) => ruleOf(key) === 'readonly',
    isRequired: (key) => ruleOf(key) === 'required',
    customFields,
    withCustomDefaults,
    validate
  };
}
