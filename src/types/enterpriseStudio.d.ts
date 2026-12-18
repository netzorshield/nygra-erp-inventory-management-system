// =============================================================================
// NYGRA ERP — Strict End-to-End TypeScript Contracts for Enterprise Configuration Studio
// Zero `any` types across DB snapshots, API contracts, and UI state store.
// =============================================================================

import type {
  RoleLayoutKey,
  RoleLayoutDocumentV2,
  RoleLayoutRecordState
} from './roleDashboardLayout';

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonArray;
export interface JsonObject {
  [key: string]: JsonValue;
}
export type JsonArray = Array<JsonValue>;

export type AllowedFontFamily =
  | 'Inter'
  | 'Plus Jakarta Sans'
  | 'Roboto'
  | 'JetBrains Mono';

export type AllowedBorderRadius = '0.5rem' | '0.75rem' | '1rem' | '1.25rem';
export type ThemeDensity = 'compact' | 'comfortable';

export interface BrandingConfig {
  appName: string;
  appTagline: string;
  companyLegalName: string;
  monogram: string;
  logoLightUrl: string;
  logoDarkUrl: string;
  faviconUrl: string;
  loginBannerUrl: string;
  footerText: string;
  supportEmail: string;
  supportPhone: string;
  invoiceHeaderNote: string;
}

export interface ThemeConfig {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fontFamily: AllowedFontFamily;
  borderRadius: AllowedBorderRadius;
  density: ThemeDensity;
}

export interface NavigationMenuItemConfig {
  id: string;
  label: string;
  icon: string;
  group: 'CORE' | 'MASTER_DATA' | 'INVENTORY' | 'MANUFACTURING' | 'GOVERNANCE';
  order: number;
  enabled: boolean;
  superAdminOnly?: boolean;
}

export interface StandardFormFieldRule {
  key: string;
  label: string;
  rule: 'required' | 'visible' | 'readonly' | 'hidden';
}

export interface CustomFormFieldDefinition {
  id: string;
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'date' | 'toggle';
  required: boolean;
  defaultValue: string;
  options: string[];
}

export interface FormSchemaDefinition {
  title: string;
  standardFields: StandardFormFieldRule[];
  customFields: CustomFormFieldDefinition[];
}

export interface DropdownOptionConfig {
  id: string;
  label: string;
  enabled: boolean;
}

export interface SystemConfigPayload {
  branding: BrandingConfig;
  theme: ThemeConfig;
  navigation: NavigationMenuItemConfig[];
  terminology: Record<string, string>;
  forms: Record<string, FormSchemaDefinition>;
  dropdowns: Record<string, DropdownOptionConfig[]>;
  dashboardWidgets?: Array<{
    id: string;
    title: string;
    category: string;
    order: number;
    enabled: boolean;
    visibleRoles: string[];
  }>;
}

export interface EnterpriseStudioSnapshotPayload {
  schemaVersion: 3;
  systemConfig: SystemConfigPayload;
  roleLayouts: Record<RoleLayoutKey, RoleLayoutDocumentV2>;
}

export interface EnterpriseStudioSnapshotSummary {
  id: string;
  tenantId: string;
  version: number;
  isActive: boolean;
  status: 'published' | 'rollback' | 'reset';
  changeSummary: string;
  etag: string;
  createdById: string;
  createdByName: string;
  createdByRole: string;
  createdAt: string;
  brandingSummary: {
    appName: string;
    primaryColor: string;
    fontFamily: string;
  };
  customizedRolesCount: number;
  customizedRoleKeys: RoleLayoutKey[];
}

export interface EnterpriseStudioStateResponse {
  success: true;
  activeVersion: number;
  etag: string;
  systemVersion: number;
  systemConfig: SystemConfigPayload;
  roleLayouts: Record<RoleLayoutKey, RoleLayoutRecordState>;
  snapshots: EnterpriseStudioSnapshotSummary[];
  auditLogs: Array<{
    id: string;
    version: number;
    section: string;
    action: string;
    summary: string;
    actor_name: string;
    actor_role: string;
    created_at: string;
  }>;
}

export interface EnterpriseStudioPublishRequest {
  systemConfig?: Partial<SystemConfigPayload>;
  roleLayouts?: Partial<Record<RoleLayoutKey, Partial<RoleLayoutDocumentV2>>>;
  changeSummary?: string;
  expectedVersion?: number;
  forceOverwrite?: boolean;
  acknowledgedRequiredWarnings?: string[];
}

export interface EnterpriseStudioRollbackRequest {
  targetVersion: number;
}
