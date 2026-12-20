// =============================================================================
// NYGRA ERP — Strict backend request-schema validation (Zod)
//
// Every schema lists exactly the fields its handler reads; unknown top-level fields are
// STRIPPED (removed) before the handler runs, so mass-assignment / unexpected fields can
// never reach SQL. Types, lengths, enums and non-negative quantities are enforced here,
// independently of any frontend validation.
// =============================================================================
import { z } from 'zod';

// ---- primitives ------------------------------------------------------------
const NUMERIC_STRING = /^\s*-?\d+(\.\d+)?\s*$/;
const text = (max = 500) => z.string().max(max, `must be at most ${max} characters`);
const optText = (max = 500) => text(max).nullable().optional();
const anyNumber = z.union([z.number().finite(), z.string().regex(NUMERIC_STRING, 'must be numeric')]);
const nonNeg = anyNumber.refine((v) => Number(v) >= 0, 'must be a non-negative number');
const positive = anyNumber.refine((v) => Number(v) > 0, 'must be greater than 0');
const optNonNeg = z.union([nonNeg, z.literal(''), z.null()]).optional();
const flag = z.union([z.boolean(), z.literal(0), z.literal(1), z.literal('0'), z.literal('1'), z.literal('true'), z.literal('false')]);
const optFlag = flag.nullable().optional();
const isoDate = z.string().max(40).regex(/^\d{4}-\d{2}-\d{2}/, 'must be a YYYY-MM-DD date');
const optDate = z.union([isoDate, z.literal('')]).nullable().optional();
const id = text(120);
const lowerEnum = (values) => z.preprocess((v) => (typeof v === 'string' ? v.trim().toLowerCase() : v), z.enum(values));
// Strict recursive JSON value validator (replaces z.any() everywhere for zero-any type safety)
const jsonValueSchema = z.lazy(() =>
  z.union([
    z.string().max(10000),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema).max(200),
    z.record(z.string().max(120), jsonValueSchema)
  ])
);

// Anti-XSS & safe asset URL validators for Enterprise Configuration Studio
const UNSAFE_HTML_PATTERN = /<\s*\/?\s*(script|iframe|object|embed|style|svg)\b|javascript\s*:|vbscript\s*:|on[a-z]+\s*=/i;
const safePlainText = (max = 500, min = 0) =>
  (min > 0 ? text(max).min(min, `must be at least ${min} characters`) : text(max)).refine(
    (v) => !UNSAFE_HTML_PATTERN.test(v),
    'contains disallowed HTML or script content'
  );
const optSafePlainText = (max = 500) => safePlainText(max).nullable().optional();

const HEX_COLOR_PATTERN = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;
const SAFE_DATA_IMAGE_PATTERN = /^data:image\/(png|jpeg|jpg|webp|gif|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=\s]+$/i;
const safeAssetUrl = z
  .string()
  .max(2_500_000, 'asset payload exceeds maximum size')
  .refine((val) => {
    const trimmed = val.trim();
    if (!trimmed) return true;
    if (/^(javascript|vbscript|data:text\/html|data:image\/svg\+xml)/i.test(trimmed)) return false;
    if (trimmed.startsWith('data:')) return SAFE_DATA_IMAGE_PATTERN.test(trimmed);
    if (trimmed.startsWith('/')) return !trimmed.startsWith('//') && !UNSAFE_HTML_PATTERN.test(trimmed);
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'must be an empty string, https/http URL, relative path, or safe raster image data URI');
const optSafeAssetUrl = safeAssetUrl.nullable().optional();
const optId = optText(120);
const actorFields = {
  actor_id: optId,
  actor_user_id: optId,
  actor_name: optText(160),
  actor_role: optText(160),
  by_user: optText(160),
  by_role: optText(160),
  user_id: optId
};

const materialLine = z
  .object({
    material: optText(200),
    name: optText(200),
    qty: nonNeg,
    uom: optText(20)
  })
  .strip()
  .refine((l) => Boolean(String(l.material || l.name || '').trim()), 'material is required');
const materialLines = z.array(materialLine).max(500, 'too many material lines');

const signatureFields = {
  verifier_name: optText(160),
  verifier_role: optText(160),
  verification_date: optText(40),
  verification_checkpoint: optText(200),
  digital_signature: optText(200000), // data-URL signature image
  signature_timestamp: optText(60),
  signature_hash: optText(200),
  is_verified: optFlag
};

// ---- route schemas ---------------------------------------------------------
const loginSchema = z
  .object({
    identifier: text(160).min(1, 'is required'),
    password: text(256).min(1, 'is required')
  })
  .strip();

const userProfileFields = {
  full_name: optText(160),
  email: optText(160),
  employee_id: optText(40),
  phone: optText(40),
  country_code: optText(20),
  place: optText(120),
  language: optText(60),
  dob: optText(40),
  marital_status: optText(40),
  spouse_name: optText(160),
  children_count: optNonNeg,
  address: optText(1000),
  secular_edu: optText(300),
  other_edu: optText(300),
  role_category: optText(160),
  role_title: optText(160),
  unit_id: optText(120),
  unit_name: optText(200),
  reports_to_role: optText(160),
  independence_badge: optText(160),
  bank_account_name: optText(160),
  bank_account_no: optText(60),
  bank_ifsc: optText(30),
  bank_name: optText(160),
  is_special_coordinator: optFlag,
  special_program: optText(200),
  profile_photo: optText(3_000_000),
  id_type: optText(80),
  id_number: optText(80),
  id_other_label: optText(80),
  id_document_url: optText(3_000_000),
  username: optText(60)
};

// Values of Studio custom fields (Enterprise Configuration Studio → Dynamic Forms).
// server.js sanitizeCustomFieldsJson bounds keys and sizes before storing.
const customFieldValues = z
  .record(z.string().max(60), z.union([z.string().max(500), z.number(), z.boolean()]))
  .optional();

const createUserSchema = z
  .object({
    ...userProfileFields,
    full_name: text(160).min(1, 'is required'),
    phone: text(40).min(1, 'is required'),
    password: optText(256),
    must_change_password: optFlag,
    threshold_scope: optText(60),
    can_edit_thresholds: optFlag,
    custom_fields: customFieldValues
  })
  .strip();

const updateUserSchema = z
  .object({
    ...userProfileFields,
    ...actorFields,
    new_password: optText(256),
    current_password: optText(256),
    require_current_password: optFlag,
    must_change_password: optFlag,
    threshold_scope: optText(60),
    can_edit_thresholds: optFlag,
    custom_fields: customFieldValues
  })
  .strip();

// current_password is optional at the schema level because a Super Admin resetting ANOTHER
// user's forgotten password cannot know it. The route still demands it for a self-change —
// see the handler, which is where that distinction belongs.
const passwordSchema = z
  .object({ current_password: optText(256), new_password: text(256).min(6, 'must be at least 6 characters'), force_change: optFlag })
  .strip();

const userStatusSchema = z
  .object({
    is_active: flag.optional(),
    status: lowerEnum(['active', 'inactive', 'suspended']).optional(),
    reason: optText(500),
    actor: z.object({}).passthrough().optional()
  })
  .strip();

const godownOpSchema = z
  .object({
    ...actorFields,
    id: optId,
    k: lowerEnum(['tx', 'po', 'post', 'pkpo', 'pkpost', 'dmg']).optional(),
    m: lowerEnum(['fg', 'ch', 'pk', '']).nullable().optional(),
    d: optText(40),
    i: optText(200),
    o: optNonNeg,
    n: optNonNeg,
    q: optNonNeg,
    boxes: optNonNeg,
    entry_unit: z.enum(['PCS', 'BOX', 'pcs', 'box']).optional(),
    pr: optNonNeg,
    p: optText(200),
    r: optText(200),
    no: optText(120),
    v: optText(200),
    mat: optText(200),
    eta: optText(40),
    st: optText(60),
    c: optText(500),
    t: optText(500),
    s: optText(120),
    notes: optText(2000),
    description: optText(2000),
    category: optText(120),
    sku_name: optText(200),
    batch_no: optText(120),
    production_batch_no: optText(120),
    productionBatchNo: optText(120),
    packing_no: optText(120),
    packingNo: optText(120),
    packing_number: optText(120),
    autoReceive: optFlag,
    custom_fields: customFieldValues,
    updated_by: optText(160),
    calibration_method: optText(120),
    sample_count: optNonNeg,
    sample_total_grams: optNonNeg,
    sheet_weight_grams: optNonNeg,
    stickers_per_sheet: optNonNeg,
    tare_weight_grams: optNonNeg,
    unit_weight_grams: optNonNeg
  })
  .strip();

const voucherFields = {
  ...actorFields,
  ...signatureFields,
  voucher_date: optDate,
  batch_no: optText(120),
  formula_id: optText(120),
  formula_name: optText(200),
  finished_product: optText(200),
  planned_qty: optNonNeg,
  uom: optText(20),
  notes: optText(4000),
  raw_materials: materialLines.optional(),
  expected_updated_at: optText(60)
};
const createVoucherSchema = z
  .object({
    ...voucherFields,
    voucher_no: optText(120),
    voucher_date: isoDate,
    batch_no: text(120).min(1, 'is required'),
    formula_name: text(200).min(1, 'is required'),
    finished_product: text(200).min(1, 'is required'),
    raw_materials: materialLines.min(1, 'at least one raw material is required')
  })
  .strip();
const updateVoucherSchema = z.object(voucherFields).strip();

const journalFields = {
  ...actorFields,
  ...signatureFields,
  packing_date: optDate,
  production_voucher_id: optId,
  batch_no: optText(120),
  finished_product: optText(200),
  finished_qty: optNonNeg,
  uom: optText(20),
  units_per_box: optNonNeg,
  notes: optText(4000),
  packing_materials: materialLines.optional(),
  expected_updated_at: optText(60)
};
const createJournalSchema = z
  .object({
    ...journalFields,
    journal_no: optText(120),
    packing_date: isoDate,
    production_voucher_id: id.min(1, 'is required'),
    finished_product: text(200).min(1, 'is required'),
    finished_qty: positive,
    packing_materials: materialLines.min(1, 'at least one packing material is required')
  })
  .strip();
const updateJournalSchema = z.object(journalFields).strip();

const extraIssueFields = {
  ...actorFields,
  reference_id: optId,
  reference_no: optText(120),
  batch_no: optText(120),
  packing_no: optText(120),
  finished_product: optText(200),
  items: materialLines.optional(),
  reason: optText(2000),
  issued_at: optText(40),
  expected_updated_at: optText(60)
};
const createExtraIssueSchema = z
  .object({
    ...extraIssueFields,
    module_type: z.enum(['chemical', 'packing']),
    items: materialLines.min(1, 'at least one material is required')
  })
  .strip();
const updateExtraIssueSchema = z.object(extraIssueFields).strip();

const branchTxSchema = z
  .object({
    ...actorFields,
    item_id: id.min(1, 'is required'),
    tx_type: z.enum(['IN', 'OUT', 'DAMAGE']),
    qty: positive,
    tx_date: optDate,
    party_or_route: optText(200),
    reference_no: optText(120)
  })
  .strip();

const thresholdSchema = z
  .object({
    ...actorFields,
    category: lowerEnum(['fg', 'ch', 'pk']),
    item_name: text(200).min(1, 'is required'),
    critical_limit: nonNeg,
    reorder_limit: nonNeg,
    current_stock: optNonNeg,
    old_critical_limit: optNonNeg,
    old_reorder_limit: optNonNeg,
    uom: optText(20),
    reason: optText(1000)
  })
  .strip()
  .refine((t) => Number(t.reorder_limit) >= Number(t.critical_limit), 'reorder_limit must be >= critical_limit');

const permissionsSchema = z
  .object({
    override_enabled: optFlag,
    notes: optText(2000),
    permissions: z.record(z.string().max(60), z.record(z.string().max(80), z.boolean())).optional()
  })
  .strip();

const purchaseRequestFields = {
  ...actorFields,
  item_name: optText(200),
  itemName: optText(200),
  requested_qty: optNonNeg,
  requestedQty: optNonNeg,
  current_qty: optNonNeg,
  currentQty: optNonNeg,
  stock_status: optText(60),
  stockStatus: optText(60),
  uom: optText(20),
  category: optText(120),
  notes: optText(2000),
  request_date: optDate
};
const purchaseRequestSchema = z
  .object(purchaseRequestFields)
  .strip()
  .refine((p) => String(p.item_name || p.itemName || '').trim().length > 0, 'item_name is required')
  .refine((p) => Number(p.requested_qty ?? p.requestedQty ?? 0) > 0, 'requested_qty must be greater than 0');

const batchIssueSchema = z
  .object({
    ...actorFields,
    items: z.array(z.object({}).passthrough()).max(500).optional(),
    batchRef: optText(120),
    date: optText(40),
    kitId: optText(120),
    productName: optText(200),
    productionLine: optText(120),
    productionVoucherId: optText(120),
    productionVoucherNo: optText(120),
    packingVoucherId: optText(120),
    packingVoucherNo: optText(120),
    closureSystem: optText(120),
    comboBundleSize: optNonNeg,
    isComboBatch: optFlag,
    totalMasterCartons: optNonNeg,
    totalPrimaryUnits: optNonNeg,
    hasUnresolvedVariance: optFlag,
    varianceSummary: jsonValueSchema.optional(),
    adminOverride: optFlag,
    adminOverrideReason: optText(1000),
    authorizedOverride: optFlag,
    overrideReason: optText(1000),
    allowNegativeStockOverride: optFlag
  })
  .strip();

const roleLayoutEntrySchema = z
  .object({
    id: text(120).min(1, 'item id is required'),
    visible: z.boolean(),
    order: nonNeg.optional(),
    span: nonNeg.optional(),
    rowSpan: nonNeg.optional(),
    padding: optText(40),
    customTitle: optText(120)
  })
  .strip();

const gridWidgetNodeSchema = z
  .object({
    id: text(120).min(1, 'widget id is required'),
    x: nonNeg,
    y: nonNeg,
    w: positive,
    h: positive,
    visible: z.boolean().optional(),
    order: nonNeg.optional(),
    padding: z.enum(['compact', 'normal', 'spacious']).optional(),
    customTitle: optText(120),
    accentTone: z.enum(['default', 'indigo', 'emerald', 'amber', 'rose', 'teal']).optional(),
    visibilityRules: z
      .object({
        condition: z.enum(['always', 'when_alerts_present', 'desktop_and_tablet_only']).optional(),
        hideWhenEmpty: z.boolean().optional()
      })
      .strip()
      .optional(),
    props: z
      .object({
        showHeader: z.boolean().optional(),
        showSubtitle: z.boolean().optional(),
        showBadges: z.boolean().optional(),
        density: z.enum(['compact', 'comfortable']).optional(),
        maxRows: positive.optional()
      })
      .strip()
      .optional()
  })
  .strip();

const layoutDocumentV2Fields = {
  schemaVersion: nonNeg.optional(),
  roleKey: optText(80),
  breakpoints: z
    .object({
      desktop: z.array(gridWidgetNodeSchema).max(60).optional(),
      tablet: z.array(gridWidgetNodeSchema).max(60).optional(),
      mobile: z.array(gridWidgetNodeSchema).max(60).optional()
    })
    .strip()
    .optional(),
  cards: z.array(roleLayoutEntrySchema).max(60, 'too many dashboard cards').optional(),
  modules: z.array(roleLayoutEntrySchema).max(60, 'too many modules').optional()
};

const jsonPatchOpSchema = z
  .object({
    op: z.enum(['add', 'remove', 'replace', 'move', 'copy', 'test']),
    path: text(300).min(1, 'patch path is required'),
    value: jsonValueSchema.optional(),
    from: optText(300)
  })
  .strip();

const brandingConfigSchema = z
  .object({
    appName: optSafePlainText(80),
    appTagline: optSafePlainText(140),
    companyLegalName: optSafePlainText(160),
    monogram: optSafePlainText(6),
    logoLightUrl: optSafeAssetUrl,
    logoDarkUrl: optSafeAssetUrl,
    faviconUrl: optSafeAssetUrl,
    loginBannerUrl: optSafeAssetUrl,
    footerText: optSafePlainText(240),
    supportEmail: optSafePlainText(160),
    supportPhone: optSafePlainText(60),
    invoiceHeaderNote: optSafePlainText(240)
  })
  .strip();

const themeConfigSchema = z
  .object({
    primaryColor: z.string().regex(HEX_COLOR_PATTERN, 'primaryColor must be a valid hex color').optional(),
    secondaryColor: z.string().regex(HEX_COLOR_PATTERN, 'secondaryColor must be a valid hex color').optional(),
    accentColor: z.string().regex(HEX_COLOR_PATTERN, 'accentColor must be a valid hex color').optional(),
    fontFamily: z.enum(['Inter', 'Plus Jakarta Sans', 'Roboto', 'JetBrains Mono']).optional(),
    borderRadius: z.enum(['0.5rem', '0.75rem', '1rem', '1.25rem']).optional(),
    density: z.enum(['compact', 'comfortable']).optional()
  })
  .strip();

const navMenuItemSchema = z
  .object({
    id: safePlainText(120, 1),
    label: safePlainText(120, 1),
    icon: safePlainText(60).optional(),
    group: z.enum(['CORE', 'MASTER_DATA', 'INVENTORY', 'MANUFACTURING', 'GOVERNANCE']).optional(),
    order: nonNeg.optional(),
    enabled: z.boolean().optional(),
    superAdminOnly: z.boolean().optional()
  })
  .strip();

const formSchemaEntry = z
  .object({
    title: optSafePlainText(160),
    standardFields: z
      .array(
        z
          .object({
            key: safePlainText(80, 1),
            label: safePlainText(120, 1),
            rule: z.enum(['required', 'visible', 'readonly', 'hidden'])
          })
          .strip()
      )
      .max(60)
      .optional(),
    customFields: z
      .array(
        z
          .object({
            id: safePlainText(100, 1),
            key: safePlainText(80, 1),
            label: safePlainText(120, 1),
            type: z.enum(['text', 'number', 'select', 'date', 'toggle']),
            required: z.boolean().optional(),
            defaultValue: optSafePlainText(240),
            options: z.array(safePlainText(120)).max(60).optional(),
            optionsSource: optSafePlainText(80)
          })
          .strip()
      )
      .max(60)
      .optional()
  })
  .strip();

const dropdownOptionEntry = z
  .object({
    id: safePlainText(100, 1),
    label: safePlainText(160, 1),
    enabled: z.boolean().optional()
  })
  .strip();

const systemConfigPartialSchema = z
  .object({
    branding: brandingConfigSchema.optional(),
    theme: themeConfigSchema.optional(),
    navigation: z.array(navMenuItemSchema).max(40).optional(),
    terminology: z.record(safePlainText(80), safePlainText(80)).optional(),
    forms: z.record(safePlainText(80), formSchemaEntry).optional(),
    dropdowns: z.record(safePlainText(80), z.array(dropdownOptionEntry).max(100)).optional(),
    dashboardWidgets: z
      .array(
        z
          .object({
            id: safePlainText(80, 1),
            title: safePlainText(200, 1),
            category: safePlainText(60).optional(),
            order: nonNeg.optional(),
            enabled: z.boolean().optional(),
            visibleRoles: z.array(safePlainText(60)).max(20).optional()
          })
          .strip()
      )
      .max(40)
      .optional()
  })
  .strip();

const systemConfigPatchEnvelopeSchema = z
  .object({
    ...actorFields,
    config: systemConfigPartialSchema.optional(),
    patch: systemConfigPartialSchema.optional(),
    section: optSafePlainText(80),
    change_summary: optSafePlainText(300),
    branding: brandingConfigSchema.optional(),
    theme: themeConfigSchema.optional(),
    navigation: z.array(navMenuItemSchema).max(40).optional(),
    terminology: z.record(safePlainText(80), safePlainText(80)).optional(),
    forms: z.record(safePlainText(80), formSchemaEntry).optional(),
    dropdowns: z.record(safePlainText(80), z.array(dropdownOptionEntry).max(100)).optional(),
    dashboardWidgets: systemConfigPartialSchema.shape.dashboardWidgets
  })
  .strip();

const enterpriseStudioPublishSchema = z
  .object({
    ...actorFields,
    systemConfig: systemConfigPartialSchema.optional(),
    roleLayouts: z.record(safePlainText(60), z.object(layoutDocumentV2Fields).strip()).optional(),
    changeSummary: optSafePlainText(300),
    expectedVersion: optNonNeg,
    forceOverwrite: optFlag,
    acknowledgedRequiredWarnings: z.array(safePlainText(120)).max(120).optional()
  })
  .strip();

const enterpriseStudioRollbackSchema = z
  .object({
    ...actorFields,
    targetVersion: positive
  })
  .strip();

const roleDashboardLayoutSchema = z
  .object({
    ...actorFields,
    ...layoutDocumentV2Fields,
    publishNow: optFlag,
    expectedVersion: optNonNeg,
    forceOverwrite: optFlag,
    changeSummary: optText(300),
    acknowledged_required_warnings: z.array(text(120)).max(60).optional()
  })
  .strip();

const roleDashboardDraftPatchSchema = z
  .object({
    ...actorFields,
    patch: z.array(jsonPatchOpSchema).max(200, 'too many JSON patch operations').optional(),
    draft: z.object(layoutDocumentV2Fields).strip().optional(),
    expectedVersion: optNonNeg,
    forceOverwrite: optFlag,
    changeSummary: optText(300)
  })
  .strip()
  .refine((b) => Boolean(b.patch || b.draft), 'either patch (RFC 6902 array) or draft layout object is required');

const roleDashboardPublishSchema = z
  .object({
    ...actorFields,
    draft: z.object(layoutDocumentV2Fields).strip().optional(),
    expectedVersion: optNonNeg,
    forceOverwrite: optFlag,
    changeSummary: optText(300),
    acknowledged_required_warnings: z.array(text(120)).max(60).optional()
  })
  .strip();

const roleDashboardRollbackSchema = z
  .object({
    ...actorFields,
    targetVersion: positive,
    publishImmediately: optFlag
  })
  .strip();

const subGodownStaffProvisionSchema = z
  .object({
    mode: z.enum(['none', 'create', 'assign']).optional(),
    existingUserId: optId,
    full_name: optSafePlainText(140),
    username: optSafePlainText(80),
    phone: optSafePlainText(40),
    password: optText(128)
  })
  .strip();

const createSubGodownSchema = z
  .object({
    ...actorFields,
    name: safePlainText(140, 2),
    code: safePlainText(32, 2),
    location: optSafePlainText(200),
    status: z.enum(['Active', 'Inactive']).optional(),
    notes: optSafePlainText(400),
    manager: subGodownStaffProvisionSchema.optional(),
    inCharge: subGodownStaffProvisionSchema.optional()
  })
  .strip();

const updateSubGodownSchema = z
  .object({
    ...actorFields,
    name: safePlainText(140, 2).optional(),
    code: safePlainText(32, 2).optional(),
    location: optSafePlainText(200),
    status: z.enum(['Active', 'Inactive']).optional(),
    notes: optSafePlainText(400),
    expected_updated_at: optText(60)
  })
  .strip();

const assignSubGodownStaffSchema = z
  .object({
    ...actorFields,
    action: z.enum(['create', 'assign', 'unassign']),
    roleType: z.enum(['manager', 'incharge']).optional(),
    userId: optId,
    full_name: optSafePlainText(140),
    username: optSafePlainText(80),
    phone: optSafePlainText(40),
    password: optText(128)
  })
  .strip();

const createSubGodownInventorySchema = z
  .object({
    ...actorFields,
    sku_code: optSafePlainText(80),
    brand: optSafePlainText(100),
    product_name: safePlainText(180, 2),
    pack_size: optSafePlainText(80),
    uom: optSafePlainText(30),
    units_per_carton: optNonNeg,
    opening_qty: optNonNeg,
    reorder_level: optNonNeg,
    unit_price: optNonNeg,
    reference_no: optSafePlainText(120),
    remarks: optSafePlainText(300)
  })
  .strip();

const updateSubGodownInventorySchema = z
  .object({
    ...actorFields,
    sku_code: optSafePlainText(80),
    brand: optSafePlainText(100),
    pack_size: optSafePlainText(80),
    uom: optSafePlainText(30),
    units_per_carton: optNonNeg,
    reorder_level: optNonNeg,
    unit_price: optNonNeg
  })
  .strip();

const subGodownLedgerLineSchema = z
  .object({
    fg_catalog_id: optSafePlainText(120),
    inventory_item_id: optSafePlainText(120),
    qty: positive.optional(),
    boxes: positive.optional(),
    entry_unit: z.enum(['PCS', 'BOX', 'pcs', 'box']).optional()
  })
  .strip()
  .refine((l) => l.qty !== undefined || l.boxes !== undefined, {
    message: 'Enter a quantity in Pcs or Boxes greater than 0.'
  });

// One voucher: either `lines` (several items) or a single item at the top level (older clients).
// Items must come from the FG master (fg_catalog_id) or an existing stock row (inventory_item_id).
const createSubGodownLedgerSchema = z
  .object({
    ...actorFields,
    inventory_item_id: optSafePlainText(120),
    fg_catalog_id: optSafePlainText(120),
    entry_date: optDate,
    movement_type: z.enum(['INWARD', 'VAN_DISPATCH', 'VAN_RETURN', 'DAMAGE', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'OUTWARD', 'ISSUE']),
    qty: positive.optional(),
    boxes: positive.optional(),
    entry_unit: z.enum(['PCS', 'BOX', 'pcs', 'box']).optional(),
    lines: z.array(subGodownLedgerLineSchema).min(1).max(100).optional(),
    reference_no: optSafePlainText(120),
    party_or_source: optSafePlainText(180),
    remarks: optSafePlainText(400),
    damage_cause: optSafePlainText(180),
    damage_disposition: optSafePlainText(180),
    damage_severity: z.enum(['Low', 'Medium', 'High', 'Critical', '']).nullable().optional(),
    damage_location: optSafePlainText(180),
    van_id: optSafePlainText(80),
    vehicle_no: optSafePlainText(40),
    driver_name: optSafePlainText(120),
    crew_names: optSafePlainText(300),
    destination: optSafePlainText(200)
  })
  .strip()
  .refine(
    (b) =>
      (Array.isArray(b.lines) && b.lines.length > 0) ||
      ((b.qty !== undefined || b.boxes !== undefined) && (b.inventory_item_id || b.fg_catalog_id)),
    {
      message: 'Add at least one item with a quantity.'
    }
  );

const createSubGodownCorrectionRequestSchema = z
  .object({
    ...actorFields,
    inventory_item_id: optSafePlainText(120),
    fg_catalog_id: optSafePlainText(120),
    entry_date: optDate,
    adjustment_type: z.enum(['ADD', 'SUBTRACT']).optional(),
    movement_type: z.enum(['ADJUSTMENT_IN', 'ADJUSTMENT_OUT']).optional(),
    qty: positive.optional(),
    boxes: positive.optional(),
    entry_unit: z.enum(['PCS', 'BOX', 'pcs', 'box']).optional(),
    lines: z.array(subGodownLedgerLineSchema).min(1).max(50).optional(),
    reference_no: optSafePlainText(120),
    reason: safePlainText(400, 3)
  })
  .strip()
  .refine((b) => Boolean(b.adjustment_type || b.movement_type), {
    message: 'Specify adjustment_type (ADD or SUBTRACT) or movement_type (ADJUSTMENT_IN or ADJUSTMENT_OUT).'
  })
  .refine(
    (b) =>
      (Array.isArray(b.lines) && b.lines.length > 0) ||
      ((b.qty !== undefined || b.boxes !== undefined) && (b.inventory_item_id || b.fg_catalog_id)),
    {
      message: 'Add at least one item with a quantity.'
    }
  );

const reviewSubGodownCorrectionSchema = z
  .object({
    ...actorFields,
    rejection_reason: optSafePlainText(400),
    remarks: optSafePlainText(400)
  })
  .strip();

const hyperJumpSwitchSchema = z
  .object({
    ...actorFields,
    target_user_id: id.min(1, 'target_user_id is required')
  })
  .strip();

const excelCellSchema = z.union([z.string().max(4000), z.number().finite(), z.boolean(), z.null()]);
const excelSheetSchema = z
  .object({
    name: text(64).min(1, 'sheet name is required'),
    aoa: z.array(z.array(excelCellSchema).max(100, 'too many columns')).min(1).max(50000, 'too many rows per sheet'),
    colWidths: z.array(z.number().finite().min(2).max(120)).max(100).optional()
  })
  .strip();

const excelExportSchema = z
  .object({
    ...actorFields,
    filename: optText(160),
    sheets: z.array(excelSheetSchema).min(1, 'at least one worksheet is required').max(25, 'too many worksheets')
  })
  .strip();

// [method, path regex, schema]
// Super Admin deletion requests (two-step approval). Passwords are length-capped only:
// they are compared against the stored hash and never stored or echoed.
const adminDeletionCreateSchema = z
  .object({
    target_admin_id: safePlainText(80, 1),
    reason: optSafePlainText(500)
  })
  .strip();
const adminDeletionApproveSchema = z
  .object({ password: z.string().min(1, 'password is required').max(200) })
  .strip();
const adminDeletionNoteSchema = z.object({ note: optSafePlainText(500) }).strip();
const userDeleteSchema = z.object({ reason: optSafePlainText(500) }).strip();

const ROUTE_SCHEMAS = [
  ['POST', /^\/api\/admin-deletion-requests\/?$/, adminDeletionCreateSchema],
  ['POST', /^\/api\/admin-deletion-requests\/[^/]+\/approve\/?$/, adminDeletionApproveSchema],
  ['POST', /^\/api\/admin-deletion-requests\/[^/]+\/(reject|cancel)\/?$/, adminDeletionNoteSchema],
  ['DELETE', /^\/api\/users\/[^/]+\/?$/, userDeleteSchema],
  ['POST', /^\/api\/auth\/login\/?$/, loginSchema],
  ['POST', /^\/api\/users\/?$/, createUserSchema],
  ['PUT', /^\/api\/users\/[^/]+\/?$/, updateUserSchema],
  ['POST', /^\/api\/users\/[^/]+\/password\/?$/, passwordSchema],
  ['PATCH', /^\/api\/users\/[^/]+\/status\/?$/, userStatusSchema],
  ['POST', /^\/api\/godown-ops\/?$/, godownOpSchema],
  ['POST', /^\/api\/godown-ops\/batch-issue\/?$/, batchIssueSchema],
  ['POST', /^\/api\/production-planner\/vouchers\/?$/, createVoucherSchema],
  ['PUT', /^\/api\/production-planner\/vouchers\/[^/]+\/?$/, updateVoucherSchema],
  ['POST', /^\/api\/production-planner\/packing-journals\/?$/, createJournalSchema],
  ['PUT', /^\/api\/production-planner\/packing-journals\/[^/]+\/?$/, updateJournalSchema],
  ['POST', /^\/api\/extra-issues\/?$/, createExtraIssueSchema],
  ['PUT', /^\/api\/extra-issues\/[^/]+\/?$/, updateExtraIssueSchema],
  ['POST', /^\/api\/branch-fg-tx\/?$/, branchTxSchema],
  ['PUT', /^\/api\/stock-thresholds\/?$/, thresholdSchema],
  ['PUT', /^\/api\/permissions\/[^/]+\/?$/, permissionsSchema],
  ['PUT', /^\/api\/role-dashboard-layouts\/[^/]+\/?$/, roleDashboardLayoutSchema],
  ['PATCH', /^\/api\/role-dashboard-layouts\/[^/]+\/draft\/?$/, roleDashboardDraftPatchSchema],
  ['POST', /^\/api\/role-dashboard-layouts\/[^/]+\/publish\/?$/, roleDashboardPublishSchema],
  ['POST', /^\/api\/role-dashboard-layouts\/[^/]+\/rollback\/?$/, roleDashboardRollbackSchema],
  ['PATCH', /^\/api\/system-config\/?$/, systemConfigPatchEnvelopeSchema],
  ['POST', /^\/api\/enterprise-studio\/publish\/?$/, enterpriseStudioPublishSchema],
  ['POST', /^\/api\/enterprise-studio\/rollback\/?$/, enterpriseStudioRollbackSchema],
  ['POST', /^\/api\/sub-godowns\/?$/, createSubGodownSchema],
  ['PUT', /^\/api\/sub-godowns\/[^/]+\/?$/, updateSubGodownSchema],
  ['POST', /^\/api\/sub-godowns\/[^/]+\/assign-staff\/?$/, assignSubGodownStaffSchema],
  ['POST', /^\/api\/sub-godowns\/[^/]+\/inventory\/?$/, createSubGodownInventorySchema],
  ['PUT', /^\/api\/sub-godowns\/[^/]+\/inventory\/[^/]+\/?$/, updateSubGodownInventorySchema],
  ['POST', /^\/api\/sub-godowns\/[^/]+\/ledger\/?$/, createSubGodownLedgerSchema],
  ['POST', /^\/api\/sub-godowns\/[^/]+\/correction-requests\/?$/, createSubGodownCorrectionRequestSchema],
  ['POST', /^\/api\/sub-godowns\/correction-requests\/[^/]+\/approve\/?$/, reviewSubGodownCorrectionSchema],
  ['POST', /^\/api\/sub-godowns\/correction-requests\/[^/]+\/reject\/?$/, reviewSubGodownCorrectionSchema],
  ['POST', /^\/api\/hyper-jump\/switch\/?$/, hyperJumpSwitchSchema],
  ['POST', /^\/api\/export\/excel\/?$/, excelExportSchema],
  ['POST', /^\/api\/ingredient-purchase-requests\/?$/, purchaseRequestSchema],
  ['POST', /^\/api\/packing-purchase-requests\/?$/, purchaseRequestSchema]
];

function formatIssues(error) {
  return error.issues
    .slice(0, 5)
    .map((i) => `${i.path.length ? i.path.join('.') : 'body'}: ${i.message}`)
    .join('; ');
}

/** Validates (and strips) req.body in place. Returns an error message, or null when valid. */
export function validateRequest(req) {
  for (const [method, re, schema] of ROUTE_SCHEMAS) {
    if (method !== req.method || !re.test(req.path)) continue;
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const result = schema.safeParse(body);
    if (!result.success) return `Invalid request: ${formatIssues(result.error)}`;
    req.body = result.data;
    return null;
  }
  return null;
}

export const VALIDATED_ROUTE_COUNT = ROUTE_SCHEMAS.length;
