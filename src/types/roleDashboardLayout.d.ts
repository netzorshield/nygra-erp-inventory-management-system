// =============================================================================
// NYGRA ERP — Canonical TypeScript Contracts for Per-Role Visual Layout Studio
// Schema Version 2: Multi-Breakpoint Grid, RFC 6902 Sync, Draft/Publish/Rollback
// =============================================================================

export type BreakpointKey = 'desktop' | 'tablet' | 'mobile';

export type RoleLayoutKey =
  | 'super_admin'
  | 'admin'
  | 'main_godown_fg'
  | 'chemical_godown'
  | 'packing_materials'
  | 'production_planner'
  | 'purchase_manager';

export type WidgetPaddingPreset = 'compact' | 'normal' | 'spacious';
export type WidgetAccentTone = 'default' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'teal';
export type WidgetVisibilityCondition = 'always' | 'when_alerts_present' | 'desktop_and_tablet_only';
export type WidgetKind = 'kpi_donut' | 'kpi_arcs' | 'kpi_gauge' | 'kpi_strip' | 'floor_map' | 'alert_queue' | 'command_panel' | 'data_matrix';

export interface BreakpointSpec {
  key: BreakpointKey;
  label: string;
  cols: number;
  viewportWidth: number;
  rowHeight: number;
}

export interface WidgetPropsConfig {
  showHeader: boolean;
  showSubtitle: boolean;
  showBadges: boolean;
  density: 'compact' | 'comfortable';
  maxRows: number;
}

export interface WidgetVisibilityRules {
  condition: WidgetVisibilityCondition;
  hideWhenEmpty: boolean;
}

export interface GridWidgetNode {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  visible: boolean;
  order: number;
  padding: WidgetPaddingPreset;
  customTitle: string;
  accentTone: WidgetAccentTone;
  visibilityRules: WidgetVisibilityRules;
  props: WidgetPropsConfig;
}

export interface RoleModuleEntry {
  id: string;
  visible: boolean;
  order: number;
}

export interface LegacyCardEntry {
  id: string;
  visible: boolean;
  order: number;
  span?: number;
  rowSpan?: number;
  padding?: WidgetPaddingPreset;
  customTitle?: string;
}

export interface RoleLayoutDocumentV2 {
  schemaVersion: 2;
  roleKey: RoleLayoutKey;
  breakpoints: Record<BreakpointKey, GridWidgetNode[]>;
  /** Synchronized canonical reading order derived from desktop grid (backward-compatible with v1 consumers). */
  cards: LegacyCardEntry[];
  modules: RoleModuleEntry[];
}

export type JsonPatchOpType = 'add' | 'remove' | 'replace' | 'move' | 'copy' | 'test';

export interface JsonPatchOperation {
  op: JsonPatchOpType;
  path: string;
  value?: unknown;
  from?: string;
}

export interface MagneticGuideLine {
  orientation: 'vertical' | 'horizontal';
  position: number; // grid column (vertical) or grid row (horizontal)
  start: number;
  end: number;
  kind: 'edge' | 'center' | 'canvas_center';
}

export interface RoleLayoutVersionSnapshot {
  id: string;
  roleKey: RoleLayoutKey;
  version: number;
  status: 'published' | 'rollback' | 'reset';
  changeSummary: string;
  actorId: string;
  actorName: string;
  createdAt: string;
  snapshot?: RoleLayoutDocumentV2;
}

export interface RoleLayoutRecordState {
  roleKey: RoleLayoutKey;
  /** Published layout consumed by live role sessions. */
  layout: RoleLayoutDocumentV2;
  /** Latest published v2 document (explicit alias of `layout`). */
  published: RoleLayoutDocumentV2;
  /** Work-in-progress Super Admin draft (never served to non-Super-Admin users). */
  draft?: RoleLayoutDocumentV2;
  isCustomized: boolean;
  hasUnpublishedChanges: boolean;
  draftVersion: number;
  publishedVersion: number;
  etag: string;
  updatedById: string | null;
  updatedByName: string | null;
  updatedAt: string | null;
  publishedById: string | null;
  publishedByName: string | null;
  publishedAt: string | null;
}

export interface DraftPatchRequest {
  expectedVersion?: number;
  patch?: JsonPatchOperation[];
  draft?: Partial<RoleLayoutDocumentV2>;
  changeSummary?: string;
}

export interface PublishLayoutRequest {
  changeSummary?: string;
  expectedVersion?: number;
}

export interface RollbackLayoutRequest {
  targetVersion: number;
  publishImmediately?: boolean;
}

export interface LayoutCommand {
  id: string;
  label: string;
  timestamp: number;
  before: RoleLayoutDocumentV2;
  after: RoleLayoutDocumentV2;
}
