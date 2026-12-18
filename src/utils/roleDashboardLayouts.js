// =============================================================================
// NYGRA ERP — Canonical Per-Role Dashboard Cards & Modules Layout Engine (v2)
// Shared by frontend (Wix Studio Visual Builder + Live Dashboards) & backend.
// Pure ESM JS (zero JSX) so Node.js server.js imports it directly.
// =============================================================================

export const ROLE_LAYOUT_EDITOR_NAV_ID = 'Role Dashboard Layout Editor';
export const LAYOUT_SCHEMA_VERSION = 2;

export const BREAKPOINT_SPECS = {
  desktop: { key: 'desktop', label: 'Desktop', cols: 12, viewportWidth: 1200, rowHeight: 74, minW: 3 },
  tablet: { key: 'tablet', label: 'Tablet', cols: 8, viewportWidth: 768, rowHeight: 72, minW: 2 },
  mobile: { key: 'mobile', label: 'Mobile', cols: 4, viewportWidth: 390, rowHeight: 70, minW: 2 }
};

export const BREAKPOINT_KEYS = ['desktop', 'tablet', 'mobile'];

export const DEFAULT_WIDGET_PROPS = Object.freeze({
  showHeader: true,
  showSubtitle: true,
  showBadges: true,
  density: 'comfortable',
  maxRows: 8
});

export const DEFAULT_VISIBILITY_RULES = Object.freeze({
  condition: 'always',
  hideWhenEmpty: false
});

const VALID_PADDING = new Set(['compact', 'normal', 'spacious']);
const VALID_ACCENT = new Set(['default', 'indigo', 'emerald', 'amber', 'rose', 'teal']);
const VALID_VIS_COND = new Set(['always', 'when_alerts_present', 'desktop_and_tablet_only']);

/**
 * Default dashboard cards and sidebar/workspace modules per ERP role.
 * - `span`: default desktop column span on a 12-col grid
 * - `defaultH`: default vertical grid rows (1 row ≈ 74px)
 * - `widgetKind`: visual renderer hint for Live Preview & Studio Canvas
 * - `pairId`: optional partner card ID in a 7/5 or 6/6 split for live dashboard auto-reflow
 * - `kpiGroup`: marks cards belonging to the 3-card top telemetry strip
 * - `required`: true if hiding this card/module impacts a core workflow for this role
 * - `locked`: true ONLY for Super Admin self-recovery modules so Super Admin cannot lock themselves out
 */
export const ROLE_DASHBOARD_DEFINITIONS = {
  super_admin: {
    roleKey: 'super_admin',
    label: 'Super Admin (MD)',
    shortLabel: 'Super Admin',
    department: 'Executive Governance',
    accent: 'indigo',
    description: 'Full enterprise oversight, cross-godown monitoring, user RBAC, and system customization.',
    dashboardTitle: 'Super Admin Monitoring Dashboard',
    cards: [
      {
        id: 'kpi_status_donut',
        label: 'Quick Status Overview (Donut)',
        category: 'KPI Telemetry',
        widgetKind: 'kpi_donut',
        description: 'Healthy, Low Stock, and Critical SKU counts across all godowns with interactive donut filter.',
        span: 4,
        defaultH: 3,
        minW: 3,
        minH: 2,
        kpiGroup: true,
        required: false,
        requiredReason: 'Removes the top-level SKU status filter donut from the Executive Monitoring Dashboard.'
      },
      {
        id: 'kpi_godown_mix',
        label: '3-Godown SKU Mix (Concentric Arcs)',
        category: 'KPI Telemetry',
        widgetKind: 'kpi_arcs',
        description: 'Concentric radial comparison of FG, Chemical, and Packing Material catalogs.',
        span: 4,
        defaultH: 3,
        minW: 3,
        minH: 2,
        kpiGroup: true,
        required: false,
        requiredReason: 'Hides the side-by-side 3-godown SKU mix chart.'
      },
      {
        id: 'kpi_health_gauge',
        label: 'Enterprise Stock Health Gauge',
        category: 'KPI Telemetry',
        widgetKind: 'kpi_gauge',
        description: 'Semi-circular 4-band speedometer gauge showing live enterprise stock health percentage.',
        span: 4,
        defaultH: 3,
        minW: 3,
        minH: 2,
        kpiGroup: true,
        required: false,
        requiredReason: 'Hides the composite stock health percentage gauge.'
      },
      {
        id: 'floor_map',
        label: 'Interactive Multi-Godown Floor Map',
        category: 'Operations',
        widgetKind: 'floor_map',
        description: 'Visual multi-godown warehouse map with tappable Healthy, Low, and Critical status zones.',
        span: 7,
        defaultH: 4,
        minW: 4,
        minH: 3,
        pairId: 'shortage_queue',
        required: true,
        requiredReason: 'Super Admin uses the Multi-Godown Floor Map to spot warehouse-wide bottlenecks across FG, Chemicals, and Packing.'
      },
      {
        id: 'shortage_queue',
        label: 'Cross-Godown Shortage & Priority Alert Queue',
        category: 'Alerts',
        widgetKind: 'alert_queue',
        description: 'Live priority queue of Critical and Low Stock items across every godown.',
        span: 5,
        defaultH: 4,
        minW: 4,
        minH: 3,
        pairId: 'floor_map',
        required: true,
        requiredReason: 'Hiding the Cross-Godown Shortage Queue removes executive visibility into urgent stockouts.'
      },
      {
        id: 'executive_pillars',
        label: '4-Pillar Executive Summary Strip',
        category: 'Executive KPIs',
        widgetKind: 'kpi_strip',
        description: 'Enterprise Valuation, 5-Stage Production Floor, Procurement Requests, and Despatch & Fleet pillars.',
        span: 12,
        defaultH: 2,
        minW: 6,
        minH: 2,
        required: true,
        requiredReason: 'Removes enterprise valuation, active production batches, procurement totals, and despatch counters.'
      },
      {
        id: 'operations_matrix',
        label: 'Cross-Godown Matrix, Audit Stream & Facility Monitor',
        category: 'Deep Inspection',
        widgetKind: 'data_matrix',
        description: 'Tabbed live inventory matrix, cross-godown transaction audit stream, and 5-hub facility health table.',
        span: 12,
        defaultH: 4,
        minW: 6,
        minH: 3,
        required: true,
        requiredReason: 'Super Admin relies on the tabbed matrix and live audit stream for cross-godown inspection and traceability.'
      }
    ],
    modules: [
      { id: 'Dashboard', label: 'Monitoring Dashboard', category: 'Core', required: true, locked: true, requiredReason: 'Primary executive landing dashboard cannot be hidden from Super Admin.' },
      { id: 'Brand & Product Master', label: 'Brand & Product Master', category: 'Master Data', required: false, requiredReason: 'Manages relational brand, SKU, and master product profiles.' },
      { id: 'Catalog Setup', label: 'Catalog Setup', category: 'Master Data', required: false, requiredReason: 'Used to seed and synchronize new product profiles and catalog mappings.' },
      { id: 'Main Godown FG', label: 'Main Godown FG', category: 'Inventory', required: true, requiredReason: 'Central Finished Goods stock, daybook, and dispatch management.' },
      { id: 'Sub-Godowns', label: 'Sub-Godowns', category: 'Inventory', required: true, requiredReason: 'Manages Calicut, Nadapuram, Malappuram, Nilambur, and dynamic decoupled Sub-Godowns and their independent FG ledgers.' },
      { id: 'Chemicals Inventory', label: 'Chemicals Inventory', category: 'Inventory', required: true, requiredReason: 'Raw chemical stock register, reactor dispensing, and reorder management.' },
      { id: 'Packing Materials', label: 'Packing Materials', category: 'Inventory', required: true, requiredReason: 'Packing stock register, Smart Packing Allocation, and Packaging Journal Studio.' },
      { id: 'Production & Formulas', label: 'Production & Formulas', category: 'Manufacturing', required: false, requiredReason: 'Master formulation recipes and batch cost/dosage references.' },
      { id: 'Production Planner', label: 'Production Planner', category: 'Manufacturing', required: true, requiredReason: 'Production vouchers, packing journals, and manufacturing floor control.' },
      { id: 'Logs', label: 'System Audit Logs', category: 'Governance', required: true, requiredReason: 'Provides Super Admin audit trail and operational activity visibility.' },
      { id: 'Advanced Export', label: 'Advanced Export', category: 'Governance', required: false, requiredReason: 'Exports Excel/CSV workbooks for finance and executive reporting.' },
      { id: 'Admin', label: 'Admin Console', category: 'Governance', required: true, requiredReason: 'User account administration, role assignment, and granular permissions.' },
      { id: 'Hyper Jump', label: 'Hyper Jump', category: 'Governance', required: true, locked: true, requiredReason: 'Required for Super Admin live perspective switching and support.' },
      { id: 'System Customizer', label: 'Enterprise Config Studio', category: 'Governance', required: true, locked: true, requiredReason: 'Required so Super Admin can always recover branding, terminology, and per-role dashboard layouts.' },
      { id: ROLE_LAYOUT_EDITOR_NAV_ID, label: 'Role Canvas Shortcut (Legacy Alias)', category: 'Governance', required: true, locked: true, requiredReason: 'Legacy route alias opening the Enterprise Configuration Studio directly on the Role Dashboard Canvas.' }
    ]
  },

  admin: {
    roleKey: 'admin',
    label: 'Admin (CEO)',
    shortLabel: 'Admin',
    department: 'Executive Management',
    accent: 'blue',
    description: 'Executive monitoring across FG, Chemicals, Packing, and Production without Super Admin system controls.',
    dashboardTitle: 'Admin Monitoring Dashboard',
    cards: [
      { id: 'kpi_status_donut', label: 'Quick Status Overview (Donut)', category: 'KPI Telemetry', widgetKind: 'kpi_donut', description: 'Healthy, Low Stock, and Critical SKU counts across all godowns.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the quick stock status filter ring on the Admin dashboard.' },
      { id: 'kpi_godown_mix', label: '3-Godown SKU Mix (Concentric Arcs)', category: 'KPI Telemetry', widgetKind: 'kpi_arcs', description: 'Concentric radial breakdown of FG, Chemical, and Packing inventory.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the 3-godown SKU catalog distribution chart.' },
      { id: 'kpi_health_gauge', label: 'Enterprise Stock Health Gauge', category: 'KPI Telemetry', widgetKind: 'kpi_gauge', description: 'Live 4-band stock health gauge across the company.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the headline stock health percentage speedometer.' },
      { id: 'floor_map', label: 'Interactive Multi-Godown Floor Map', category: 'Operations', widgetKind: 'floor_map', description: 'Interactive multi-godown warehouse status map.', span: 7, defaultH: 4, minW: 4, minH: 3, pairId: 'shortage_queue', required: true, requiredReason: 'Admin uses the Multi-Godown Floor Map for live operational health across all godowns.' },
      { id: 'shortage_queue', label: 'Cross-Godown Shortage & Priority Alert Queue', category: 'Alerts', widgetKind: 'alert_queue', description: 'Priority shortage queue across FG, Chemicals, and Packing Materials.', span: 5, defaultH: 4, minW: 4, minH: 3, pairId: 'floor_map', required: true, requiredReason: 'Hiding this card prevents Admin from seeing urgent stockouts and shortage escalations.' },
      { id: 'executive_pillars', label: '4-Pillar Executive Summary Strip', category: 'Executive KPIs', widgetKind: 'kpi_strip', description: 'Valuation, Production Floor, Procurement, and Despatch summary metrics.', span: 12, defaultH: 2, minW: 6, minH: 2, required: true, requiredReason: 'Admin relies on the 4-pillar executive summary for daily operational KPIs.' },
      { id: 'operations_matrix', label: 'Cross-Godown Matrix, Audit Stream & Facility Monitor', category: 'Deep Inspection', widgetKind: 'data_matrix', description: 'Live cross-godown SKU table, movement stream, and 5-facility health panel.', span: 12, defaultH: 4, minW: 6, minH: 3, required: true, requiredReason: 'Removes Admin access to the live cross-godown inventory table and facility status breakdown.' }
    ],
    modules: [
      { id: 'Dashboard', label: 'Monitoring Dashboard', category: 'Core', required: true, requiredReason: 'Primary executive dashboard for Admin (CEO) daily monitoring.' },
      { id: 'Main Godown FG', label: 'Main Godown FG', category: 'Inventory', required: true, requiredReason: 'Admin monitors finished goods balances and outward dispatches here.' },
      { id: 'Sub-Godowns', label: 'Sub-Godowns', category: 'Inventory', required: true, requiredReason: 'Admin monitors all Sub-Godown balances, ledgers, and Stock Correction approval requests.' },
      { id: 'Chemicals Inventory', label: 'Chemicals Inventory', category: 'Inventory', required: true, requiredReason: 'Admin reviews raw chemical stock levels and consumption here.' },
      { id: 'Packing Materials', label: 'Packing Materials', category: 'Inventory', required: true, requiredReason: 'Admin oversees packing material inventory and allocations here.' },
      { id: 'Production & Formulas', label: 'Production & Formulas', category: 'Manufacturing', required: false, requiredReason: 'Provides read/management access to master production formulas.' },
      { id: 'Production Planner', label: 'Production Planner', category: 'Manufacturing', required: true, requiredReason: 'Admin tracks issued production vouchers and packing schedules here.' }
    ]
  },

  main_godown_fg: {
    roleKey: 'main_godown_fg',
    label: 'Main Godown FG (Manager & In-Charge)',
    shortLabel: 'Main Godown FG',
    department: 'Central Finished Goods',
    accent: 'emerald',
    description: 'Finished Goods stock monitoring, FG ledger & daybook, damage logging, and outward despatch/returns.',
    dashboardTitle: 'Main Godown FG Monitor Dashboard',
    cards: [
      { id: 'fg_status_donut', label: 'Quick FG Status Overview (Donut)', category: 'KPI Telemetry', widgetKind: 'kpi_donut', description: 'Healthy, Low Stock, and Critical FG SKU breakdown with interactive status filtering.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Removes quick status donut filtering from the FG monitor.' },
      { id: 'fg_brand_mix', label: 'Brand Portfolio Mix (Concentric Arcs)', category: 'KPI Telemetry', widgetKind: 'kpi_arcs', description: 'Concentric arcs comparing FG SKU counts across major brands.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the brand-level FG portfolio distribution chart.' },
      { id: 'fg_health_gauge', label: 'FG Stock Health Gauge', category: 'KPI Telemetry', widgetKind: 'kpi_gauge', description: '4-band semi-circular speedometer tracking Finished Goods health percentage.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the FG stock health gauge.' },
      { id: 'fg_kpi_strip', label: 'FG Stock Units, Boxes, Valuation & Damage Strip', category: 'KPI Summary', widgetKind: 'kpi_strip', description: '4-card strip showing closing units, master cartons, stock value, and logged damages.', span: 12, defaultH: 2, minW: 6, minH: 2, required: true, requiredReason: 'Main Godown FG staff need closing unit counts, box totals, and damage summaries for shift handovers.' },
      { id: 'fg_floor_map', label: 'Interactive Main Godown FG Floor Map', category: 'Operations', widgetKind: 'floor_map', description: 'Blueprint SVG warehouse floor map with tappable Healthy, Low, and Critical zones.', span: 7, defaultH: 4, minW: 4, minH: 3, pairId: 'fg_shortage_queue', required: true, requiredReason: 'Provides live visual overview of FG warehouse health and quick status filtering.' },
      { id: 'fg_shortage_queue', label: 'FG Shortage & Production Replenishment Queue', category: 'Alerts', widgetKind: 'alert_queue', description: 'Ranked shortage list highlighting FG SKUs requiring urgent production replenishment.', span: 5, defaultH: 4, minW: 4, minH: 3, pairId: 'fg_floor_map', required: true, requiredReason: 'Main Godown FG staff rely on this queue to escalate out-of-stock SKUs to Production Planning.' },
      { id: 'fg_matrix_stream', label: 'Live FG Inventory Matrix, Movement Stream & Brand Channels', category: 'Ledger & Stream', widgetKind: 'data_matrix', description: 'Tabbed FG stock table, inward/outward/damage movement feed, and brand/channel breakdown.', span: 12, defaultH: 4, minW: 6, minH: 3, required: true, requiredReason: 'Core operational table for checking exact FG closing balances and dispatch receipts.' }
    ],
    modules: [
      { id: 'Main Godown FG', label: 'Main Godown FG', category: 'Core', required: true, requiredReason: 'Primary FG monitoring dashboard and quick inward/dispatch workspace.' },
      { id: 'Main Godown FG Ledger', label: 'Main Godown FG Ledger', category: 'Inventory', required: true, requiredReason: 'Required for FG Stock Register, Brand Master, Daybook, and Factory Batch Receipts.' },
      { id: 'Critical & Current FG Stock', label: 'Critical & Current FG Stock', category: 'Monitoring', required: true, requiredReason: 'Used daily by FG staff to check critical shortages and stock thresholds.' },
      { id: 'Log FG Damage', label: 'Log FG Damage', category: 'Operations', required: false, requiredReason: 'Used to record damaged/broken finished goods incidents.' },
      { id: 'Despatch & Return', label: 'Despatch & Return', category: 'Operations', required: true, requiredReason: 'Required for outward distributor/branch dispatches and stock returns.' },
      { id: 'ro-issued-production-voucher', label: 'Issued Production Voucher', category: 'Vouchers (Read-Only)', required: false, requiredReason: 'Read-only visibility into active production batches scheduled to arrive in FG.' },
      { id: 'ro-issued-packing-voucher', label: 'Issued Packing Voucher', category: 'Vouchers (Read-Only)', required: false, requiredReason: 'Read-only visibility into active packing runs delivering finished goods to Main Godown.' }
    ]
  },

  chemical_godown: {
    roleKey: 'chemical_godown',
    label: 'Chemicals Stock (Manager & In-Charge)',
    shortLabel: 'Chemicals Godown',
    department: 'Central Chemicals Godown',
    accent: 'cyan',
    description: 'Chemical stock monitoring, master stock register, reactor batch daybook & extra issues, and reorder planning.',
    dashboardTitle: 'Chemical Monitor Dashboard',
    cards: [
      { id: 'chem_status_donut', label: 'Quick Status Overview (Donut)', category: 'KPI Telemetry', widgetKind: 'kpi_donut', description: 'Healthy, Low Stock, and Critical chemical counts with clickable filter ring.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides quick chemical status counts and filter ring.' },
      { id: 'chem_catalog_mix', label: 'SKU Catalog Mix (Concentric Arcs)', category: 'KPI Telemetry', widgetKind: 'kpi_arcs', description: 'Concentric breakdown of Industrial Chemicals, Fine Perfumes, and Dyes & Colours.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the 3-group chemical category mix chart.' },
      { id: 'chem_health_gauge', label: 'Chemical Stock Health Gauge', category: 'KPI Telemetry', widgetKind: 'kpi_gauge', description: 'Semi-circular speedometer showing overall chemical godown health percentage.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the composite chemical health gauge.' },
      { id: 'chem_floor_map', label: 'Interactive Chemical Warehouse Floor Map', category: 'Operations', widgetKind: 'floor_map', description: 'Visual chemical godown floor map with status zones and live stock bars.', span: 7, defaultH: 4, minW: 4, minH: 3, pairId: 'chem_shortage_queue', required: true, requiredReason: 'Chemical staff use the floor map to monitor warehouse stock zones at a glance.' },
      { id: 'chem_shortage_queue', label: 'Chemical Shortage & Reorder Action Queue', category: 'Alerts', widgetKind: 'alert_queue', description: 'Ranked shortage list showing critical/low chemicals and remaining KG vs reorder level.', span: 5, defaultH: 4, minW: 4, minH: 3, pairId: 'chem_floor_map', required: true, requiredReason: 'Essential for catching chemical shortages before reactor batches stall.' },
      { id: 'chem_inventory_matrix', label: 'Live Chemical Inventory Matrix', category: 'Register', widgetKind: 'data_matrix', description: 'Searchable live table of every chemical SKU, exact on-hand KG, and status.', span: 12, defaultH: 4, minW: 6, minH: 3, required: true, requiredReason: 'Chemical team relies on the live inventory matrix to verify exact KG balances.' }
    ],
    modules: [
      { id: 'chem-dashboard', label: 'Chemical Monitor', category: 'Core', required: true, requiredReason: 'Primary landing monitor for chemical stock health and shortage queues.' },
      { id: 'chem-register', label: 'Stock Register', category: 'Inventory', required: true, requiredReason: 'Required to view chemical master stock register and add/update materials.' },
      { id: 'chem-daybook', label: 'Daybook & Movements', category: 'Operations', required: true, requiredReason: 'Required to post chemical inward receipts, reactor batch issues (-Out), and Extra Issued entries.' },
      { id: 'chem-vendor-dir', label: 'Vendor Directory', category: 'Procurement', required: false, requiredReason: 'Approved chemical supplier directory (available to Chemical Manager).' },
      { id: 'chem-mrp', label: 'Ingredients Reorder', category: 'Replenishment', required: true, requiredReason: 'Required for submitting ingredient purchase requests when chemicals run low.' },
      { id: 'chem-reports', label: 'Safety & Audit', category: 'Compliance', required: false, requiredReason: 'MSDS hazard classification and safety storage compliance view.' },
      { id: 'ro-issued-production-voucher', label: 'Issued Production Voucher', category: 'Vouchers (Read-Only)', required: true, requiredReason: 'Chemical staff must inspect issued Production Vouchers to dispense exact batch formulas.' },
      { id: 'ro-issued-packing-voucher', label: 'Issued Packing Voucher', category: 'Vouchers (Read-Only)', required: false, requiredReason: 'Read-only reference for issued packing vouchers.' }
    ]
  },

  packing_materials: {
    roleKey: 'packing_materials',
    label: 'Packing Materials (Manager & In-Charge)',
    shortLabel: 'Packing Materials',
    department: 'Packing Materials Godown',
    accent: 'teal',
    description: 'Packing monitor, stock register, Smart Packing Allocation, Unit Weight Master, Packaging Journal Studio, and Daybook.',
    dashboardTitle: 'Packing Materials Monitor Dashboard',
    cards: [
      { id: 'pack_status_donut', label: 'Quick Status Overview (Donut)', category: 'KPI Telemetry', widgetKind: 'kpi_donut', description: 'Healthy, Low Stock, and Critical packing SKU counts with filter ring.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides quick status counts on the Packing Monitor.' },
      { id: 'pack_catalog_mix', label: 'Packing Catalog Mix (Concentric Arcs)', category: 'KPI Telemetry', widgetKind: 'kpi_arcs', description: 'Concentric radial chart of Stickers/Labels, Bottles/Caps/Boxes, and Pouches/Sleeves.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the packing category breakdown chart.' },
      { id: 'pack_health_gauge', label: 'Packing Health Gauge', category: 'KPI Telemetry', widgetKind: 'kpi_gauge', description: 'Semi-circular speedometer showing live packing godown health percentage.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the packing stock health gauge.' },
      { id: 'pack_floor_map', label: 'Interactive Packing Warehouse Floor Map', category: 'Operations', widgetKind: 'floor_map', description: 'Visual packing warehouse map with clickable status zones and health bars.', span: 7, defaultH: 4, minW: 4, minH: 3, pairId: 'pack_shortage_queue', required: true, requiredReason: 'Packing staff use the floor map to inspect godown status and filter categories.' },
      { id: 'pack_shortage_queue', label: 'Packing Shortage & Reorder Queue', category: 'Alerts', widgetKind: 'alert_queue', description: 'Priority alert queue listing Critical and Low packing SKUs.', span: 5, defaultH: 4, minW: 4, minH: 3, pairId: 'pack_floor_map', required: true, requiredReason: 'Essential for spotting bottle, cap, sticker, or carton shortages before packing runs.' },
      { id: 'pack_inventory_matrix', label: 'Live Packing Inventory Matrix', category: 'Register', widgetKind: 'data_matrix', description: 'Searchable live matrix of all tracked packing SKUs, balances, and stock statuses.', span: 12, defaultH: 4, minW: 6, minH: 3, required: true, requiredReason: 'Packing team relies on this live matrix to verify available packing stock.' }
    ],
    modules: [
      { id: 'pack-monitor', label: 'Packing Monitor', category: 'Core', required: true, requiredReason: 'Primary packing godown health dashboard and shortage view.' },
      { id: 'pack-register', label: 'Packing Materials', category: 'Inventory', required: true, requiredReason: 'Master packing stock register for caps, stickers, sleeves, pouches, and boxes.' },
      { id: 'pack-calculator', label: 'Smart Packing Allocation', category: 'Operations', required: true, requiredReason: 'Core batch allocation calculator and planner voucher reconciliation engine.' },
      { id: 'pack-stickers', label: 'Sticker Batch Selector', category: 'Operations', required: false, requiredReason: 'Manages brand-based single and combo offer sticker selections.' },
      { id: 'pack-weights', label: 'Unit Weight Master', category: 'Master Data', required: true, requiredReason: 'Required for accurate NOS <-> KG conversion during weight-based dispensing.' },
      { id: 'pack-kits', label: 'Packaging Journal Studio', category: 'Master Data', required: true, requiredReason: 'Defines BOM kits and component ratios consumed by Smart Packing Allocation.' },
      { id: 'pack-daybook', label: 'Godown Daybook & Ledger', category: 'Operations', required: true, requiredReason: 'Required for recording packing inward receipts, outward issues, ledger checks, and Extra Issued.' },
      { id: 'pack-reorder', label: 'Packing Materials Reorder', category: 'Replenishment', required: false, requiredReason: 'Used to raise replenishment requests to Purchase Manager.' },
      { id: 'pack-vendor-dir', label: 'Vendor Directory', category: 'Procurement', required: false, requiredReason: 'Approved packing supplier directory (available to Packing Manager).' },
      { id: 'ro-issued-production-voucher', label: 'Issued Production Voucher', category: 'Vouchers (Read-Only)', required: false, requiredReason: 'Read-only visibility into active production batches.' },
      { id: 'ro-issued-packing-voucher', label: 'Issued Packing Voucher', category: 'Vouchers (Read-Only)', required: true, requiredReason: 'Packing team needs issued packing vouchers to prepare and verify material kits.' }
    ]
  },

  production_planner: {
    roleKey: 'production_planner',
    label: 'Production Planner',
    shortLabel: 'Production Planner',
    department: 'Production Planning & Control',
    accent: 'violet',
    description: 'Manufacturing monitoring, Production Vouchers, Issued Production, Packing Journals, Issued Packing, and Finished Production Register.',
    dashboardTitle: 'Production Planner — Manufacturing Monitoring Dashboard',
    cards: [
      { id: 'pp_lifecycle_donut', label: 'Batch Lifecycle Status (Donut)', category: 'KPI Telemetry', widgetKind: 'kpi_donut', description: 'Packed & FG Synced, Done Awaiting Pack, and In Progress batch breakdown.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Removes quick batch lifecycle filtering from the Production Monitor.' },
      { id: 'pp_pipeline_arcs', label: '4-Stage Pipeline Throughput (Concentric Arcs)', category: 'KPI Telemetry', widgetKind: 'kpi_arcs', description: 'Concentric comparison of Vouchers, Packing Journals, FG Synced, and Active Today.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the 4-stage pipeline throughput chart.' },
      { id: 'pp_completion_gauge', label: 'Production Completion Health Gauge', category: 'KPI Telemetry', widgetKind: 'kpi_gauge', description: '4-band speedometer tracking overall batch completion percentage.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the batch completion rate gauge.' },
      { id: 'pp_telemetry_strip', label: '4-Card Operational Telemetry Strip', category: 'KPI Summary', widgetKind: 'kpi_strip', description: 'Today Planned Output, Chemical RM Consumed, FG Credited, and Master Cartons telemetry.', span: 12, defaultH: 2, minW: 6, minH: 2, required: false, requiredReason: 'Hides summary output and consumption KPI counters.' },
      { id: 'pp_floor_queue', label: 'Interactive 4-Stage Pipeline & Today Live Floor Queue', category: 'Operations', widgetKind: 'floor_map', description: 'Live active floor batches with stage pills and status tracking.', span: 7, defaultH: 4, minW: 4, minH: 3, pairId: 'pp_readiness_radar', required: true, requiredReason: 'Production Planner relies on Today Live Floor Queue to track active manufacturing runs.' },
      { id: 'pp_readiness_radar', label: 'Material Readiness Bottleneck Radar & Top Products', category: 'Alerts', widgetKind: 'alert_queue', description: 'Low Chemical & Packing readiness radar plus top produced products summary.', span: 5, defaultH: 4, minW: 4, minH: 3, pairId: 'pp_floor_queue', required: true, requiredReason: 'Alerts the planner to low chemical/packing stock before issuing new production vouchers.' },
      { id: 'pp_traceability_matrix', label: 'End-to-End Batch Traceability Monitor Matrix', category: 'Traceability', widgetKind: 'data_matrix', description: 'Searchable batch table connecting vouchers, chemical usage, packing journals, and FG sync.', span: 12, defaultH: 4, minW: 6, minH: 3, required: true, requiredReason: 'Core end-to-end batch register used by Production Planner to verify batch completion.' }
    ],
    modules: [
      { id: 'pp-monitor', label: 'Production Monitor', category: 'Core', required: true, requiredReason: 'Primary manufacturing monitoring dashboard.' },
      { id: 'pp-today', label: 'Issued Production', category: 'Manufacturing', required: true, requiredReason: 'Required to monitor active issued production batches and mark production finished.' },
      { id: 'pp-voucher', label: 'Production Voucher', category: 'Manufacturing', required: true, requiredReason: 'Required to create, confirm, and issue new Production Vouchers.' },
      { id: 'pp-issued-packing', label: 'Issued Packing', category: 'Packing', required: true, requiredReason: 'Required to manage active issued packing runs and mark packing confirmed.' },
      { id: 'pp-packing', label: 'Packing Journal', category: 'Packing', required: true, requiredReason: 'Required to create, confirm, and issue Packing Journals.' },
      { id: 'pp-logs', label: 'Finished Production Register', category: 'History', required: false, requiredReason: 'Historical archive of completed production runs.' },
      { id: 'pp-packing-logs', label: 'Packing Journal Voucher Logs', category: 'History', required: false, requiredReason: 'Historical archive of confirmed packing journals.' },
      { id: 'fg-ledger-daybook', label: 'FG Ledger', category: 'Reference', required: false, requiredReason: 'Finished goods daybook visibility for verifying FG credits.' }
    ]
  },

  purchase_manager: {
    roleKey: 'purchase_manager',
    label: 'Purchase Manager',
    shortLabel: 'Purchase Manager',
    department: 'Procurement & Purchase',
    accent: 'amber',
    description: 'Unified Chemicals and Packing procurement dashboard, purchase requests, vendor directory, and PO workflows.',
    dashboardTitle: 'Purchase Manager Dashboard',
    cards: [
      { id: 'pm_health_donut', label: 'Combined Cross-Department Stock Health Donut', category: 'KPI Telemetry', widgetKind: 'kpi_donut', description: 'Unified Healthy, Low, and Critical SKU counts across Chemicals and Packing.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the combined procurement stock health ring.' },
      { id: 'pm_po_pipeline', label: 'Active PO Pipeline Concentric Rings', category: 'KPI Telemetry', widgetKind: 'kpi_arcs', description: 'Open Chemical and Packing PO counts and total pipeline value.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the active PO pipeline visual summary.' },
      { id: 'pm_readiness_gauge', label: 'Supply Readiness Speedometer Gauge', category: 'KPI Telemetry', widgetKind: 'kpi_gauge', description: 'Composite supply readiness gauge across both procurement departments.', span: 4, defaultH: 3, minW: 3, minH: 2, kpiGroup: true, required: false, requiredReason: 'Hides the supply readiness percentage gauge.' },
      { id: 'pm_chem_command', label: 'Chemical Procurement Command Panel', category: 'Procurement', widgetKind: 'command_panel', description: 'Top chemical shortages, open chemical POs, and quick links to Chemical Monitor & POs.', span: 6, defaultH: 4, minW: 4, minH: 3, pairId: 'pm_pack_command', required: true, requiredReason: 'Purchase Manager needs the Chemical Procurement panel to act on critical raw material shortages.' },
      { id: 'pm_pack_command', label: 'Packing Materials Procurement Command Panel', category: 'Procurement', widgetKind: 'command_panel', description: 'Top packing shortages, open packing POs, and quick links to Packing Monitor & POs.', span: 6, defaultH: 4, minW: 4, minH: 3, pairId: 'pm_chem_command', required: true, requiredReason: 'Purchase Manager needs the Packing Procurement panel to replenish bottles, caps, stickers, and cartons.' }
    ],
    modules: [
      { id: 'pm-overview', label: 'Purchase Dashboard', category: 'Core', required: true, requiredReason: 'Primary unified procurement command dashboard.' },
      { id: 'pm-purchase-requests', label: 'Purchase Requests', category: 'Procurement', required: true, requiredReason: 'Required to review and process incoming Chemical and Packing purchase requests.' },
      { id: 'pm-vendors-directory', label: 'Vendors Directory', category: 'Master Data', required: true, requiredReason: 'Required to manage approved chemical and packing vendors.' },
      { id: 'pm-chem-monitor', label: 'Chemical Monitor', category: 'Monitoring', required: false, requiredReason: 'Provides read-only chemical stock health visibility.' },
      { id: 'pm-chem-vendors', label: 'Chemical POs', category: 'Procurement', required: true, requiredReason: 'Required to raise and track Chemical Purchase Orders.' },
      { id: 'pm-pack-monitor', label: 'Packing Monitor', category: 'Monitoring', required: false, requiredReason: 'Provides read-only packing stock health visibility.' },
      { id: 'pm-pack-vendors', label: 'Packing Materials POs', category: 'Procurement', required: true, requiredReason: 'Required to raise and track Packing Materials Purchase Orders.' },
      { id: 'ro-issued-production-voucher', label: 'Issued Production Voucher', category: 'Vouchers (Read-Only)', required: false, requiredReason: 'Read-only visibility into active production demand.' },
      { id: 'ro-issued-packing-voucher', label: 'Issued Packing Voucher', category: 'Vouchers (Read-Only)', required: false, requiredReason: 'Read-only visibility into active packing demand.' }
    ]
  }
};

export const ROLE_LAYOUT_KEYS = Object.keys(ROLE_DASHBOARD_DEFINITIONS);

export function getRoleDefinition(roleKey) {
  return ROLE_DASHBOARD_DEFINITIONS[String(roleKey || '').trim()] || null;
}

// =============================================================================
// 1. MULTI-BREAKPOINT GRID PLACEMENT & COLLISION / MAGNETIC SNAP ENGINE
// =============================================================================

function mapSpanToBreakpoint(desktopSpan, breakpointKey) {
  const cols = BREAKPOINT_SPECS[breakpointKey]?.cols || 12;
  if (breakpointKey === 'desktop') return Math.max(1, Math.min(12, Math.round(desktopSpan || 12)));
  if (breakpointKey === 'tablet') {
    if (desktopSpan >= 10) return 8;
    if (desktopSpan >= 6) return 4;
    if (desktopSpan >= 4) return 4;
    return Math.max(2, Math.min(8, Math.round((desktopSpan / 12) * 8)));
  }
  // mobile (4 cols)
  return cols;
}

/**
 * Deterministically packs a sequence of cards into a clean, collision-free grid for a given breakpoint.
 */
export function buildDefaultBreakpointGrid(roleKey, breakpointKey = 'desktop', legacyCardEntries = null) {
  const def = getRoleDefinition(roleKey);
  if (!def) return [];
  const spec = BREAKPOINT_SPECS[breakpointKey] || BREAKPOINT_SPECS.desktop;
  const cols = spec.cols;

  const defById = new Map(def.cards.map((c) => [c.id, c]));
  const orderedMeta = [];
  const seen = new Set();

  if (Array.isArray(legacyCardEntries) && legacyCardEntries.length > 0) {
    const sorted = [...legacyCardEntries].sort((a, b) => Number(a?.order ?? 9999) - Number(b?.order ?? 9999));
    for (const c of sorted) {
      const meta = defById.get(String(c?.id || '').trim());
      if (!meta || seen.has(meta.id)) continue;
      seen.add(meta.id);
      orderedMeta.push({
        meta,
        visible: c.visible !== false,
        customSpan: Number.isFinite(Number(c.span)) ? Number(c.span) : null,
        customH: Number.isFinite(Number(c.rowSpan)) ? Number(c.rowSpan) : null,
        padding: VALID_PADDING.has(c.padding) ? c.padding : 'normal',
        customTitle: typeof c.customTitle === 'string' ? c.customTitle : ''
      });
    }
  }
  for (const meta of def.cards) {
    if (seen.has(meta.id)) continue;
    seen.add(meta.id);
    orderedMeta.push({ meta, visible: true, customSpan: null, customH: null, padding: 'normal', customTitle: '' });
  }

  let cursorX = 0;
  let cursorY = 0;
  let rowMaxH = 0;
  const nodes = [];

  for (let i = 0; i < orderedMeta.length; i += 1) {
    const { meta, visible, customSpan, customH, padding, customTitle } = orderedMeta[i];
    const baseSpan = customSpan ?? meta.span ?? 12;
    const w = Math.max(1, Math.min(cols, mapSpanToBreakpoint(baseSpan, breakpointKey)));
    const h = Math.max(2, Math.min(12, Math.round(customH ?? meta.defaultH ?? 3)));

    if (visible) {
      if (cursorX + w > cols) {
        cursorX = 0;
        cursorY += rowMaxH || h;
        rowMaxH = 0;
      }
      nodes.push({
        id: meta.id,
        x: cursorX,
        y: cursorY,
        w,
        h,
        visible: true,
        order: i + 1,
        padding,
        customTitle,
        accentTone: 'default',
        visibilityRules: { ...DEFAULT_VISIBILITY_RULES },
        props: { ...DEFAULT_WIDGET_PROPS }
      });
      cursorX += w;
      rowMaxH = Math.max(rowMaxH, h);
      if (cursorX >= cols) {
        cursorX = 0;
        cursorY += rowMaxH;
        rowMaxH = 0;
      }
    } else {
      nodes.push({
        id: meta.id,
        x: 0,
        y: cursorY + rowMaxH,
        w,
        h,
        visible: false,
        order: i + 1,
        padding,
        customTitle,
        accentTone: 'default',
        visibilityRules: { ...DEFAULT_VISIBILITY_RULES },
        props: { ...DEFAULT_WIDGET_PROPS }
      });
    }
  }

  return nodes;
}

export function rectsOverlap(a, b) {
  if (!a || !b || a.id === b.id) return false;
  if (a.visible === false || b.visible === false) return false;
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function clampWidgetToBreakpoint(node, breakpointKey = 'desktop', meta = null) {
  const spec = BREAKPOINT_SPECS[breakpointKey] || BREAKPOINT_SPECS.desktop;
  const cols = spec.cols;
  const minW = Math.min(cols, Math.max(1, meta?.minW ? Math.min(meta.minW, cols) : spec.minW));
  const minH = Math.max(2, meta?.minH || 2);
  const w = Math.max(minW, Math.min(cols, Math.round(Number(node.w ?? cols))));
  const h = Math.max(minH, Math.min(12, Math.round(Number(node.h ?? 3))));
  const x = Math.max(0, Math.min(cols - w, Math.round(Number(node.x ?? 0))));
  const y = Math.max(0, Math.min(200, Math.round(Number(node.y ?? 0))));
  return { ...node, x, y, w, h };
}

/**
 * Resolves overlapping visible widgets deterministically by pushing collided nodes downward,
 * then optionally compacting empty vertical gaps while keeping the active/pinned widget in place.
 */
export function resolveGridCollisions(nodes, breakpointKey = 'desktop', pinnedId = null, compact = true) {
  const cols = BREAKPOINT_SPECS[breakpointKey]?.cols || 12;
  const cloned = nodes.map((n) => ({
    ...n,
    w: Math.max(1, Math.min(cols, Math.round(Number(n.w ?? cols)))),
    h: Math.max(2, Math.min(12, Math.round(Number(n.h ?? 3)))),
    x: Math.max(0, Math.min(cols - Math.max(1, Math.min(cols, Math.round(Number(n.w ?? cols)))), Math.round(Number(n.x ?? 0)))),
    y: Math.max(0, Math.round(Number(n.y ?? 0)))
  }));

  const visible = cloned.filter((n) => n.visible !== false);
  const hidden = cloned.filter((n) => n.visible === false);

  // Order visible widgets: pinned first so it keeps its user-dropped slot, then top-to-bottom left-to-right
  const sorted = [...visible].sort((a, b) => {
    if (pinnedId && a.id === pinnedId) return -1;
    if (pinnedId && b.id === pinnedId) return 1;
    if (a.y !== b.y) return a.y - b.y;
    if (a.x !== b.x) return a.x - b.x;
    return Number(a.order || 0) - Number(b.order || 0);
  });

  const placed = [];
  for (const item of sorted) {
    let safety = 0;
    while (safety < 200) {
      const blocker = placed.find((p) => rectsOverlap(item, p));
      if (!blocker) break;
      item.y = blocker.y + blocker.h;
      safety += 1;
    }
    placed.push(item);
  }

  // Vertical compaction (gravity): float non-pinned items up into empty gaps when enabled
  if (compact) {
    const compactOrder = [...placed].sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
    for (const item of compactOrder) {
      if (pinnedId && item.id === pinnedId) continue;
      while (item.y > 0) {
        const candidate = { ...item, y: item.y - 1 };
        const blocked = placed.some((other) => other.id !== item.id && rectsOverlap(candidate, other));
        if (blocked) break;
        item.y -= 1;
      }
    }
  }

  // Recompute deterministic reading order (y, then x)
  const finalVisible = [...placed].sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
  const combined = [...finalVisible, ...hidden].map((n, idx) => ({ ...n, order: idx + 1 }));
  return combined;
}

/**
 * Computes Wix Studio-style magnetic snap adjustments and alignment guide lines
 * while dragging or resizing a widget in fractional grid units.
 */
export function computeMagneticSnapGuides(
  rawRect,
  siblings = [],
  breakpointKey = 'desktop',
  { snapThresholdCols = 0.28, snapThresholdRows = 0.25 } = {}
) {
  const cols = BREAKPOINT_SPECS[breakpointKey]?.cols || 12;
  const guides = [];
  let snappedX = rawRect.x;
  let snappedY = rawRect.y;
  let snappedW = rawRect.w;
  let snappedH = rawRect.h;

  const activeSiblings = siblings.filter((s) => s.id !== rawRect.id && s.visible !== false);

  // Collect candidate vertical grid positions (sibling left/right/center + canvas center)
  const vTargets = [{ pos: cols / 2, kind: 'canvas_center', minY: 0, maxY: 16 }];
  for (const s of activeSiblings) {
    vTargets.push({ pos: s.x, kind: 'edge', minY: s.y, maxY: s.y + s.h });
    vTargets.push({ pos: s.x + s.w, kind: 'edge', minY: s.y, maxY: s.y + s.h });
    vTargets.push({ pos: s.x + s.w / 2, kind: 'center', minY: s.y, maxY: s.y + s.h });
  }

  // Check left edge, right edge, or center alignment
  let bestVDiff = snapThresholdCols;
  let bestVSnap = null;
  for (const t of vTargets) {
    const leftDiff = Math.abs(rawRect.x - t.pos);
    if (leftDiff <= bestVDiff && Number.isInteger(t.pos)) {
      bestVDiff = leftDiff;
      bestVSnap = { nextX: t.pos, target: t };
    }
    const rightDiff = Math.abs(rawRect.x + rawRect.w - t.pos);
    if (rightDiff <= bestVDiff && Number.isInteger(t.pos - rawRect.w)) {
      bestVDiff = rightDiff;
      bestVSnap = { nextX: t.pos - rawRect.w, target: t };
    }
    const centerDiff = Math.abs(rawRect.x + rawRect.w / 2 - t.pos);
    if (centerDiff <= bestVDiff && Number.isInteger(t.pos - rawRect.w / 2)) {
      bestVDiff = centerDiff;
      bestVSnap = { nextX: t.pos - rawRect.w / 2, target: t };
    }
  }
  if (bestVSnap) {
    snappedX = Math.max(0, Math.min(cols - Math.round(rawRect.w), Math.round(bestVSnap.nextX)));
  } else {
    snappedX = Math.max(0, Math.min(cols - Math.round(rawRect.w), Math.round(rawRect.x)));
  }
  snappedW = Math.max(1, Math.min(cols - snappedX, Math.round(rawRect.w)));

  // Horizontal alignment candidates (sibling top/bottom)
  const hTargets = [];
  for (const s of activeSiblings) {
    hTargets.push({ pos: s.y, kind: 'edge', minX: s.x, maxX: s.x + s.w });
    hTargets.push({ pos: s.y + s.h, kind: 'edge', minX: s.x, maxX: s.x + s.w });
  }
  let bestHDiff = snapThresholdRows;
  let bestHSnap = null;
  for (const t of hTargets) {
    const topDiff = Math.abs(rawRect.y - t.pos);
    if (topDiff <= bestHDiff) {
      bestHDiff = topDiff;
      bestHSnap = { nextY: t.pos, target: t };
    }
    const botDiff = Math.abs(rawRect.y + rawRect.h - t.pos);
    if (botDiff <= bestHDiff && t.pos - rawRect.h >= 0) {
      bestHDiff = botDiff;
      bestHSnap = { nextY: t.pos - rawRect.h, target: t };
    }
  }
  snappedY = Math.max(0, Math.round(bestHSnap ? bestHSnap.nextY : rawRect.y));
  snappedH = Math.max(2, Math.min(12, Math.round(rawRect.h)));

  // Emit visual guide lines for all aligned vertical & horizontal lines after snapping
  const seenV = new Set();
  for (const t of vTargets) {
    const matchesLeft = Math.abs(snappedX - t.pos) < 0.01;
    const matchesRight = Math.abs(snappedX + snappedW - t.pos) < 0.01;
    const matchesCenter = Math.abs(snappedX + snappedW / 2 - t.pos) < 0.01;
    if ((matchesLeft || matchesRight || matchesCenter) && !seenV.has(`${t.pos}:${t.kind}`)) {
      seenV.add(`${t.pos}:${t.kind}`);
      guides.push({
        orientation: 'vertical',
        position: t.pos,
        start: Math.min(snappedY, t.minY),
        end: Math.max(snappedY + snappedH, t.maxY),
        kind: t.kind
      });
    }
  }

  const seenH = new Set();
  for (const t of hTargets) {
    const matchesTop = Math.abs(snappedY - t.pos) < 0.01;
    const matchesBottom = Math.abs(snappedY + snappedH - t.pos) < 0.01;
    if ((matchesTop || matchesBottom) && !seenH.has(`${t.pos}`)) {
      seenH.add(`${t.pos}`);
      guides.push({
        orientation: 'horizontal',
        position: t.pos,
        start: Math.min(snappedX, t.minX),
        end: Math.max(snappedX + snappedW, t.maxX),
        kind: t.kind
      });
    }
  }

  return {
    rect: { x: snappedX, y: snappedY, w: snappedW, h: snappedH },
    guides
  };
}

// =============================================================================
// 2. CANONICAL SCHEMA V2 BUILDER & BACKWARD-COMPATIBLE NORMALIZER
// =============================================================================

function deriveLegacyCardsFromDesktop(desktopNodes = []) {
  const visible = desktopNodes
    .filter((n) => n.visible !== false)
    .sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
  const hidden = desktopNodes
    .filter((n) => n.visible === false)
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
  return [...visible, ...hidden].map((n, idx) => ({
    id: n.id,
    visible: n.visible !== false,
    order: idx + 1,
    span: n.w,
    rowSpan: n.h,
    padding: n.padding || 'normal',
    customTitle: n.customTitle || ''
  }));
}

export function buildDefaultRoleLayout(roleKey) {
  const def = getRoleDefinition(roleKey);
  if (!def) {
    return {
      schemaVersion: LAYOUT_SCHEMA_VERSION,
      roleKey: String(roleKey || ''),
      breakpoints: { desktop: [], tablet: [], mobile: [] },
      cards: [],
      modules: []
    };
  }
  const desktop = resolveGridCollisions(buildDefaultBreakpointGrid(roleKey, 'desktop'), 'desktop', null, true);
  const tablet = resolveGridCollisions(buildDefaultBreakpointGrid(roleKey, 'tablet'), 'tablet', null, true);
  const mobile = resolveGridCollisions(buildDefaultBreakpointGrid(roleKey, 'mobile'), 'mobile', null, true);
  return {
    schemaVersion: LAYOUT_SCHEMA_VERSION,
    roleKey,
    breakpoints: { desktop, tablet, mobile },
    cards: deriveLegacyCardsFromDesktop(desktop),
    modules: def.modules.map((m, idx) => ({ id: m.id, visible: true, order: idx + 1 }))
  };
}

function normalizeGridNode(rawNode, meta, breakpointKey, fallbackNode, orderIdx) {
  const spec = BREAKPOINT_SPECS[breakpointKey] || BREAKPOINT_SPECS.desktop;
  const cols = spec.cols;
  const base = rawNode || fallbackNode || {};
  const clamped = clampWidgetToBreakpoint(
    {
      x: base.x ?? fallbackNode?.x ?? 0,
      y: base.y ?? fallbackNode?.y ?? 0,
      w: base.w ?? fallbackNode?.w ?? mapSpanToBreakpoint(meta.span || 12, breakpointKey),
      h: base.h ?? fallbackNode?.h ?? meta.defaultH ?? 3
    },
    breakpointKey,
    meta
  );

  const rawRules = base.visibilityRules && typeof base.visibilityRules === 'object' ? base.visibilityRules : {};
  const rawProps = base.props && typeof base.props === 'object' ? base.props : {};

  return {
    id: meta.id,
    x: Math.max(0, Math.min(cols - clamped.w, clamped.x)),
    y: clamped.y,
    w: clamped.w,
    h: clamped.h,
    visible: base.visible !== false,
    order: orderIdx + 1,
    padding: VALID_PADDING.has(base.padding) ? base.padding : 'normal',
    customTitle: typeof base.customTitle === 'string' ? base.customTitle.trim().slice(0, 120) : '',
    accentTone: VALID_ACCENT.has(base.accentTone) ? base.accentTone : 'default',
    visibilityRules: {
      condition: VALID_VIS_COND.has(rawRules.condition) ? rawRules.condition : 'always',
      hideWhenEmpty: Boolean(rawRules.hideWhenEmpty)
    },
    props: {
      showHeader: rawProps.showHeader !== false,
      showSubtitle: rawProps.showSubtitle !== false,
      showBadges: rawProps.showBadges !== false,
      density: rawProps.density === 'compact' ? 'compact' : 'comfortable',
      maxRows: Math.max(3, Math.min(25, Math.round(Number(rawProps.maxRows || DEFAULT_WIDGET_PROPS.maxRows))))
    }
  };
}

/**
 * Normalizes ANY persisted or incoming payload (v1 `{ cards, modules }` OR v2 `{ schemaVersion: 2, breakpoints, cards, modules }`)
 * into a deterministic, collision-free, RBAC-safe Canonical Schema v2 document.
 * - Strips unknown card/module IDs (prevents unauthorized cross-role module escalation)
 * - Appends any newly added default cards/modules cleanly
 * - Locks Super Admin safety modules (`locked: true`) to `visible: true`
 */
export function normalizeRoleLayout(roleKey, savedLayout = null) {
  const def = getRoleDefinition(roleKey);
  if (!def) {
    return {
      schemaVersion: LAYOUT_SCHEMA_VERSION,
      roleKey: String(roleKey || ''),
      breakpoints: { desktop: [], tablet: [], mobile: [] },
      cards: [],
      modules: []
    };
  }

  const defCardById = new Map(def.cards.map((c) => [c.id, c]));
  const defModById = new Map(def.modules.map((m) => [m.id, m]));
  const hasV2Breakpoints =
    savedLayout &&
    typeof savedLayout === 'object' &&
    savedLayout.breakpoints &&
    typeof savedLayout.breakpoints === 'object' &&
    (Array.isArray(savedLayout.breakpoints.desktop) ||
      Array.isArray(savedLayout.breakpoints.tablet) ||
      Array.isArray(savedLayout.breakpoints.mobile));

  // Build normalized breakpoints
  const breakpoints = {};
  for (const bp of BREAKPOINT_KEYS) {
    const defaultGrid = buildDefaultBreakpointGrid(
      roleKey,
      bp,
      !hasV2Breakpoints && Array.isArray(savedLayout?.cards) ? savedLayout.cards : null
    );
    const defaultById = new Map(defaultGrid.map((n) => [n.id, n]));
    const rawBpList = hasV2Breakpoints && Array.isArray(savedLayout.breakpoints[bp]) ? savedLayout.breakpoints[bp] : null;

    if (!rawBpList) {
      breakpoints[bp] = resolveGridCollisions(defaultGrid, bp, null, true);
      continue;
    }

    const seen = new Set();
    const out = [];
    for (const rawNode of rawBpList) {
      const id = String(rawNode?.id || '').trim();
      const meta = defCardById.get(id);
      if (!meta || seen.has(id)) continue;
      seen.add(id);
      out.push(normalizeGridNode(rawNode, meta, bp, defaultById.get(id), out.length));
    }
    for (const meta of def.cards) {
      if (seen.has(meta.id)) continue;
      seen.add(meta.id);
      const maxY = out.reduce((acc, n) => (n.visible ? Math.max(acc, n.y + n.h) : acc), 0);
      const fb = { ...(defaultById.get(meta.id) || {}), x: 0, y: maxY };
      out.push(normalizeGridNode(null, meta, bp, fb, out.length));
    }
    breakpoints[bp] = resolveGridCollisions(out, bp, null, true);
  }

  // Normalize sidebar/workspace modules (strip foreign module IDs, enforce `locked` safety)
  const seenMods = new Set();
  const modules = [];
  if (Array.isArray(savedLayout?.modules)) {
    const sortedMods = [...savedLayout.modules].sort(
      (a, b) => Number(a?.order ?? 9999) - Number(b?.order ?? 9999)
    );
    for (const entry of sortedMods) {
      const id = String(entry?.id || '').trim();
      const meta = defModById.get(id);
      if (!meta || seenMods.has(id)) continue;
      seenMods.add(id);
      modules.push({
        id,
        visible: meta.locked ? true : entry?.visible !== false,
        order: modules.length + 1
      });
    }
  }
  for (const meta of def.modules) {
    if (seenMods.has(meta.id)) continue;
    seenMods.add(meta.id);
    modules.push({
      id: meta.id,
      visible: true,
      order: modules.length + 1
    });
  }

  return {
    schemaVersion: LAYOUT_SCHEMA_VERSION,
    roleKey,
    breakpoints,
    cards: deriveLegacyCardsFromDesktop(breakpoints.desktop),
    modules
  };
}

// =============================================================================
// 3. RFC 6902 JSON PATCH GENERATOR & PROTOTYPE-POLLUTION-SAFE APPLIER
// =============================================================================

const FORBIDDEN_PATCH_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

function decodePointerSegment(seg) {
  return seg.replace(/~1/g, '/').replace(/~0/g, '~');
}

function encodePointerSegment(seg) {
  return String(seg).replace(/~/g, '~0').replace(/\//g, '~1');
}

function parseJsonPointer(pointer) {
  if (typeof pointer !== 'string' || (pointer !== '' && !pointer.startsWith('/'))) {
    throw new Error(`Invalid RFC 6902 JSON Pointer: "${pointer}"`);
  }
  if (pointer === '') return [];
  const segs = pointer.slice(1).split('/').map(decodePointerSegment);
  for (const s of segs) {
    if (FORBIDDEN_PATCH_SEGMENTS.has(s)) {
      throw new Error(`Forbidden JSON Patch path segment: "${s}"`);
    }
  }
  return segs;
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Generates minimal RFC 6902 JSON Patch operations transforming `prevDoc` into `nextDoc`.
 */
export function generateJsonPatch(prevDoc, nextDoc, basePath = '') {
  if (deepEqual(prevDoc, nextDoc)) return [];
  const ops = [];

  if (
    prevDoc === null ||
    nextDoc === null ||
    typeof prevDoc !== 'object' ||
    typeof nextDoc !== 'object' ||
    Array.isArray(prevDoc) !== Array.isArray(nextDoc)
  ) {
    ops.push({ op: 'replace', path: basePath || '/', value: deepClone(nextDoc) });
    return ops;
  }

  if (Array.isArray(prevDoc)) {
    // Emit index-level diffs when lengths match (common for grid mutations), else replace array atomically
    if (prevDoc.length === nextDoc.length) {
      for (let i = 0; i < prevDoc.length; i += 1) {
        if (!deepEqual(prevDoc[i], nextDoc[i])) {
          ops.push(...generateJsonPatch(prevDoc[i], nextDoc[i], `${basePath}/${i}`));
        }
      }
      return ops;
    }
    ops.push({ op: 'replace', path: basePath, value: deepClone(nextDoc) });
    return ops;
  }

  const prevKeys = new Set(Object.keys(prevDoc));
  const nextKeys = new Set(Object.keys(nextDoc));
  for (const k of prevKeys) {
    if (!nextKeys.has(k)) {
      ops.push({ op: 'remove', path: `${basePath}/${encodePointerSegment(k)}` });
    }
  }
  for (const k of nextKeys) {
    const childPath = `${basePath}/${encodePointerSegment(k)}`;
    if (!prevKeys.has(k)) {
      ops.push({ op: 'add', path: childPath, value: deepClone(nextDoc[k]) });
    } else if (!deepEqual(prevDoc[k], nextDoc[k])) {
      ops.push(...generateJsonPatch(prevDoc[k], nextDoc[k], childPath));
    }
  }
  return ops;
}

/**
 * Applies an array of RFC 6902 JSON Patch operations to a cloned copy of `doc`.
 */
export function applyJsonPatch(doc, operations = []) {
  if (!Array.isArray(operations)) {
    throw new Error('JSON Patch payload must be an array of RFC 6902 operations.');
  }
  let target = deepClone(doc);

  const resolveParent = (root, segments) => {
    let curr = root;
    for (let i = 0; i < segments.length - 1; i += 1) {
      const seg = segments[i];
      if (curr === null || typeof curr !== 'object' || !(seg in curr)) {
        throw new Error(`JSON Patch path not found at "${seg}"`);
      }
      curr = curr[seg];
    }
    return { parent: curr, key: segments[segments.length - 1] };
  };

  for (const opObj of operations) {
    if (!opObj || typeof opObj !== 'object') {
      throw new Error('Invalid JSON Patch operation object.');
    }
    const { op, path, value, from } = opObj;
    const segments = parseJsonPointer(path);

    if (segments.length === 0) {
      if (op === 'replace' || op === 'add') {
        target = deepClone(value);
        continue;
      }
      if (op === 'test') {
        if (!deepEqual(target, value)) throw new Error('JSON Patch test operation failed.');
        continue;
      }
      throw new Error(`Unsupported root-level JSON Patch op: "${op}"`);
    }

    const { parent, key } = resolveParent(target, segments);
    if (parent === null || typeof parent !== 'object') {
      throw new Error(`JSON Patch target parent is not an object for "${path}"`);
    }

    if (op === 'add') {
      if (Array.isArray(parent)) {
        if (key === '-') parent.push(deepClone(value));
        else {
          const idx = Number(key);
          if (!Number.isInteger(idx) || idx < 0 || idx > parent.length) throw new Error(`Invalid array index "${key}"`);
          parent.splice(idx, 0, deepClone(value));
        }
      } else {
        parent[key] = deepClone(value);
      }
    } else if (op === 'replace') {
      if (Array.isArray(parent)) {
        const idx = Number(key);
        if (!Number.isInteger(idx) || idx < 0 || idx >= parent.length) throw new Error(`Invalid array index "${key}"`);
        parent[idx] = deepClone(value);
      } else {
        parent[key] = deepClone(value);
      }
    } else if (op === 'remove') {
      if (Array.isArray(parent)) {
        const idx = Number(key);
        if (!Number.isInteger(idx) || idx < 0 || idx >= parent.length) throw new Error(`Invalid array index "${key}"`);
        parent.splice(idx, 1);
      } else {
        delete parent[key];
      }
    } else if (op === 'test') {
      const actual = Array.isArray(parent) ? parent[Number(key)] : parent[key];
      if (!deepEqual(actual, value)) throw new Error(`JSON Patch test failed at "${path}"`);
    } else if (op === 'move' || op === 'copy') {
      const fromSegs = parseJsonPointer(from);
      const fromResolved = resolveParent(target, fromSegs);
      const extracted = Array.isArray(fromResolved.parent)
        ? fromResolved.parent[Number(fromResolved.key)]
        : fromResolved.parent[fromResolved.key];
      if (op === 'move') {
        if (Array.isArray(fromResolved.parent)) fromResolved.parent.splice(Number(fromResolved.key), 1);
        else delete fromResolved.parent[fromResolved.key];
      }
      if (Array.isArray(parent)) {
        const idx = key === '-' ? parent.length : Number(key);
        parent.splice(idx, 0, deepClone(extracted));
      } else {
        parent[key] = deepClone(extracted);
      }
    } else {
      throw new Error(`Unsupported RFC 6902 operation: "${op}"`);
    }
  }

  return target;
}

// =============================================================================
// 4. ROLE RESOLVER, LIVE DASHBOARD CARD RESOLVER & SIDEBAR ADAPTER
// =============================================================================

export function resolveDashboardRoleKey(user, scope = null, isSuperAdminFlag = null) {
  if (!user) return 'admin';
  const roleLower = String(user.role_title || '').toLowerCase();
  const catLower = String(user.role_category || '').toLowerCase();
  const isSA =
    typeof isSuperAdminFlag === 'boolean'
      ? isSuperAdminFlag
      : user.id === 'USR-01' ||
        roleLower.includes('super admin') ||
        roleLower.includes('managing director') ||
        catLower.includes('super admin');
  if (isSA) return 'super_admin';

  if (scope) {
    if (scope.isSubGodownStaff) return 'sub_godown_staff';
    if (scope.isPurchaseManager) return 'purchase_manager';
    if (scope.isProductionTeam || scope.isProductionPlanner) return 'production_planner';
    if (scope.isFg) return 'main_godown_fg';
    if (scope.isChem || scope.lockedChemSubTab) return 'chemical_godown';
    if (scope.isPack) return 'packing_materials';
  }

  const unitUpper = String(user.unit_id || '').toUpperCase();
  if (unitUpper.startsWith('SG-') && (roleLower.includes('sub-godown') || catLower.includes('sub-godown'))) {
    return 'sub_godown_staff';
  }
  if (user.id === 'USR-18' || unitUpper === 'U-DEPT-PROC' || roleLower.includes('purchase manager') || roleLower.includes('procurement')) {
    return 'purchase_manager';
  }
  if (user.id === 'USR-19' || unitUpper === 'U-DEPT-PRODUCTION' || roleLower.includes('production planner') || catLower.includes('production')) {
    return 'production_planner';
  }
  if (user.id === 'USR-11' || user.id === 'USR-12' || unitUpper === 'U-GODOWN-FG' || roleLower.includes('main godown') || roleLower.includes('fg ')) {
    return 'main_godown_fg';
  }
  if (user.id === 'USR-14' || user.id === 'USR-15' || unitUpper === 'U-GODOWN-CHEM' || roleLower.includes('chemical')) {
    return 'chemical_godown';
  }
  if (user.id === 'USR-16' || user.id === 'USR-17' || unitUpper === 'U-GODOWN-PACK' || roleLower.includes('packing')) {
    return 'packing_materials';
  }
  return 'admin';
}

const SPAN_TO_TW = {
  1: 'lg:col-span-1',
  2: 'lg:col-span-2',
  3: 'lg:col-span-3',
  4: 'lg:col-span-4',
  5: 'lg:col-span-5',
  6: 'lg:col-span-6',
  7: 'lg:col-span-7',
  8: 'lg:col-span-8',
  9: 'lg:col-span-9',
  10: 'lg:col-span-10',
  11: 'lg:col-span-11',
  12: 'lg:col-span-12'
};

/**
 * Returns ordered visible card definitions for live ERP dashboards.
 * Respects both v2 Studio custom widths/spans/padding/titles AND legacy auto-reflow when using default spans.
 */
export function resolveOrderedDashboardCards(roleKey, savedRoleLayout = null, breakpointKey = 'desktop') {
  const def = getRoleDefinition(roleKey);
  if (!def) return [];
  const normalized = normalizeRoleLayout(roleKey, savedRoleLayout);
  const defById = new Map(def.cards.map((c) => [c.id, c]));
  const gridNodes = normalized.breakpoints?.[breakpointKey] || normalized.breakpoints?.desktop || [];

  const visibleNodes = gridNodes
    .filter((node) => node.visible !== false && defById.has(node.id))
    .sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));

  const visibleIdSet = new Set(visibleNodes.map((n) => n.id));
  const visibleKpiCount = visibleNodes.filter((n) => defById.get(n.id)?.kpiGroup).length;

  return visibleNodes.map((node, idx) => {
    const meta = defById.get(node.id);
    const hasCustomSpan = Number(node.w) !== Number(meta.span || 12);
    let effectiveSpan = Math.max(1, Math.min(12, Number(node.w || meta.span || 12)));

    if (!hasCustomSpan) {
      if (meta.kpiGroup) {
        effectiveSpan = visibleKpiCount === 1 ? 12 : visibleKpiCount === 2 ? 6 : 4;
      } else if (meta.pairId && !visibleIdSet.has(meta.pairId)) {
        effectiveSpan = 12;
      }
    }

    return {
      ...meta,
      order: idx + 1,
      x: node.x,
      y: node.y,
      w: node.w,
      h: node.h,
      padding: node.padding || 'normal',
      customTitle: node.customTitle || '',
      accentTone: node.accentTone || 'default',
      visibilityRules: node.visibilityRules || { ...DEFAULT_VISIBILITY_RULES },
      props: node.props || { ...DEFAULT_WIDGET_PROPS },
      effectiveSpan,
      colSpanClass: SPAN_TO_TW[effectiveSpan] || 'lg:col-span-12'
    };
  });
}

export function applyRoleModuleLayoutToSidebar(roleKey, sidebarItems = [], savedRoleLayout = null) {
  if (!Array.isArray(sidebarItems) || sidebarItems.length === 0) return sidebarItems;
  const def = getRoleDefinition(roleKey);
  if (!def || !savedRoleLayout) return sidebarItems;

  const normalized = normalizeRoleLayout(roleKey, savedRoleLayout);
  const layoutById = new Map(normalized.modules.map((m, idx) => [m.id, { ...m, _idx: idx }]));
  const defById = new Map(def.modules.map((m) => [m.id, m]));

  const filtered = sidebarItems.filter((item) => {
    const entry = layoutById.get(item.id);
    if (!entry) return true;
    const meta = defById.get(item.id);
    if (meta?.locked) return true;
    return entry.visible !== false;
  });

  const safeList = filtered.length > 0 ? filtered : [sidebarItems[0]];

  return safeList
    .map((item, origIdx) => {
      const entry = layoutById.get(item.id);
      return {
        item,
        sortKey: entry ? entry._idx : 1000 + origIdx
      };
    })
    .sort((a, b) => a.sortKey - b.sortKey)
    .map((x) => x.item);
}

export function getHiddenRequiredItems(roleKey, layout = null) {
  const def = getRoleDefinition(roleKey);
  if (!def) return [];
  const normalized = normalizeRoleLayout(roleKey, layout);
  const hidden = [];

  const cardDefMap = new Map(def.cards.map((c) => [c.id, c]));
  for (const c of normalized.breakpoints.desktop) {
    const meta = cardDefMap.get(c.id);
    if (meta?.required && c.visible === false) {
      hidden.push({ kind: 'card', ...meta });
    }
  }

  const modDefMap = new Map(def.modules.map((m) => [m.id, m]));
  for (const m of normalized.modules) {
    const meta = modDefMap.get(m.id);
    if (meta?.required && m.visible === false) {
      hidden.push({ kind: 'module', ...meta });
    }
  }

  return hidden;
}

export function isRoleLayoutCustomized(roleKey, layout = null) {
  if (!layout) return false;
  const def = buildDefaultRoleLayout(roleKey);
  const norm = normalizeRoleLayout(roleKey, layout);
  return JSON.stringify(norm) !== JSON.stringify(def);
}

/**
 * Checks whether a single widget node should be visible in Live Preview / Runtime given role telemetry.
 */
export function evaluateWidgetVisibility(node, { breakpoint = 'desktop', alertCount = 0 } = {}) {
  if (!node || node.visible === false) return false;
  const cond = node.visibilityRules?.condition || 'always';
  if (cond === 'desktop_and_tablet_only' && breakpoint === 'mobile') return false;
  if (cond === 'when_alerts_present' && Number(alertCount || 0) <= 0) return false;
  return true;
}
