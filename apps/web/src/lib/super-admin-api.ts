import { apiFetch, API_BASE, type QueryParamValue } from './api';
import type {
  FeedbackAttachmentItem,
  FeedbackAuthorType,
  FeedbackContextInfo,
  FeedbackEffort,
  FeedbackImpactArea,
  FeedbackPriority,
  FeedbackSeverity,
  FeedbackStatus,
  FeedbackType,
  FeedbackUpdateItem,
  FeedbackUpdateVisibility,
  FeedbackVisibility,
  FeedbackWebhookEventItem,
  FeedbackWebhookStatus,
} from './feedback-api';

export type {
  FeedbackAttachmentItem,
  FeedbackAuthorType,
  FeedbackContextInfo,
  FeedbackEffort,
  FeedbackImpactArea,
  FeedbackPriority,
  FeedbackSeverity,
  FeedbackStatus,
  FeedbackType,
  FeedbackUpdateItem,
  FeedbackUpdateVisibility,
  FeedbackVisibility,
  FeedbackWebhookEventItem,
  FeedbackWebhookStatus,
};

// ---------------------------------------------------------------------------
// Auth & Session DTOs
// ---------------------------------------------------------------------------

export type PlatformRole = 'owner' | 'support' | 'billing';

export interface SuperAdminUser {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  user_type: 'super_admin' | 'admin' | 'cashier' | 'customer' | string;
  platform_role?: PlatformRole | string | null;
  tenant_id?: number | null;
  is_active: boolean;
  two_factor_enabled?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ImpersonationClaim {
  session_id?: number;
  id?: number;
  tenant_id: number;
  tenant_name?: string | null;
  actor_id?: number;
  actor_name?: string | null;
  started_at?: string;
  expires_at: string;
}

export interface StoredImpersonationState extends ImpersonationClaim {
  original_token?: string | null;
  original_user?: SuperAdminUser | Record<string, unknown> | null;
}

export interface AuthLoginPayload {
  email: string;
  password: string;
  device_name?: string;
  device_fingerprint?: string;
}

export interface AuthVerifyOtpPayload {
  email: string;
  otp: string;
  device_name?: string;
  device_fingerprint?: string;
}

export interface AuthLoginResponse {
  token?: string;
  user?: SuperAdminUser;
  tenant?: TenantRecord | null;
  requires_otp?: boolean;
  message?: string;
}

export interface AuthMeResponse {
  user: SuperAdminUser;
  tenant?: TenantRecord | null;
  impersonation?: ImpersonationClaim | null;
}

// ---------------------------------------------------------------------------
// Audit Logs DTOs
// ---------------------------------------------------------------------------

export interface AuditLogRecord {
  id: number;
  actor_id?: number | null;
  actor_name?: string | null;
  actor_role?: string | null;
  action: string;
  target_type?: string | null;
  target_id?: number | string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  metadata?: Record<string, unknown> | null;
  created_at: string;
}

export interface AuditLogQueryParams {
  page?: number;
  per_page?: number;
  action?: string;
  actor_id?: number;
  target_type?: string;
  search?: string;
  from?: string;
  to?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  current_page?: number;
  last_page?: number;
  per_page?: number;
  total?: number;
}

// ---------------------------------------------------------------------------
// Platform Staff DTOs
// ---------------------------------------------------------------------------

export interface PlatformStaffMember {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  user_type: 'super_admin';
  platform_role: PlatformRole;
  is_active: boolean;
  two_factor_enabled: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CreatePlatformStaffDto {
  name: string;
  email: string;
  password: string;
  phone?: string;
  platform_role: PlatformRole;
  is_active?: boolean;
  two_factor_enabled?: boolean;
}

export interface UpdatePlatformStaffDto {
  name?: string;
  email?: string;
  password?: string;
  phone?: string;
  platform_role?: PlatformRole;
  is_active?: boolean;
  two_factor_enabled?: boolean;
}

// ---------------------------------------------------------------------------
// Tenants, Provisioning, Demo, Impersonation, KillSwitch, Overrides, Devices
// ---------------------------------------------------------------------------

export interface TenantRecord {
  id: number;
  name: string;
  slug: string;
  subdomain: string;
  domain?: string | null;
  domain_verified_at?: string | null;
  plan_id?: number | null;
  subscription_plan?: string | null;
  plan?: SubscriptionPlanRecord | null;
  is_active: boolean;
  is_demo?: boolean;
  currency?: string | null;
  demo_expires_at?: string | null;
  subscription_expires_at?: string | null;
  grace_period_expires_at?: string | null;
  theme_settings?: Record<string, unknown> | null;
  users_count?: number;
  products_count?: number;
  invoices_count?: number;
  devices_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface TenantListParams {
  page?: number;
  per_page?: number;
  search?: string;
  status?: 'active' | 'inactive' | 'demo' | 'expired';
  plan_id?: number;
}

export interface CreateTenantDto {
  name: string;
  slug?: string;
  subdomain?: string;
  plan_id?: number;
  subscription_plan?: string;
  owner_name: string;
  owner_email: string;
  owner_password: string;
  owner_phone?: string;
  is_demo?: boolean;
  demo_hours?: number;
  demo_days?: number;
  subscription_expires_at?: string;
}

export interface CreateDemoTenantDto {
  name: string;
  owner_name?: string;
  owner_email?: string;
  owner_password?: string;
  plan_id?: number;
  duration_hours?: number;
  duration_days?: number;
}

export interface UpdateTenantDto {
  name?: string;
  slug?: string;
  subdomain?: string;
  domain?: string | null;
  plan_id?: number | null;
  subscription_plan?: string;
  is_active?: boolean;
  subscription_expires_at?: string | null;
  grace_period_expires_at?: string | null;
  theme_settings?: Record<string, unknown>;
}

export interface StartImpersonationResponse {
  token: string;
  user: SuperAdminUser;
  tenant: TenantRecord;
  impersonation: ImpersonationClaim;
  message?: string;
}

export interface EndImpersonationPayload {
  session_id?: number;
}

export type KillSwitchScope = 'global' | 'tenant' | 'user' | 'device';

export interface KillSwitchRecord {
  id: number;
  scope: KillSwitchScope;
  target_id?: number | string | null;
  tenant_id?: number | null;
  user_id?: number | null;
  device_id?: number | null;
  reason: string;
  is_active: boolean;
  activated_by?: number | null;
  activated_at?: string;
  deactivated_at?: string | null;
  created_at?: string;
}

export interface TriggerKillSwitchDto {
  scope: KillSwitchScope;
  target_id?: number | string;
  tenant_id?: number;
  user_id?: number;
  device_id?: number;
  reason: string;
}

export interface TenantOverrideRecord {
  id: number;
  tenant_id: number;
  key?: string;
  limit_key?: string;
  feature_key?: string;
  value: string | number | boolean;
  reason?: string | null;
  expires_at?: string | null;
  created_by?: number | null;
  created_at?: string;
}

export interface CreateTenantOverrideDto {
  key?: string;
  limit_key?: string;
  feature_key?: string;
  value: string | number | boolean;
  reason?: string;
  expires_at?: string | null;
}

export type RegisteredDeviceStatus = 'pending' | 'approved' | 'active' | 'revoked';

export interface RegisteredDeviceRecord {
  id: number;
  tenant_id: number;
  user_id?: number | null;
  device_name: string;
  device_fingerprint: string;
  platform?: string | null;
  app_version?: string | null;
  status?: RegisteredDeviceStatus;
  is_approved?: boolean;
  is_revoked?: boolean;
  last_seen_at?: string | null;
  created_at?: string;
}

export interface CustomDomainVerificationResponse {
  domain: string | null;
  verified: boolean;
  domain_verified_at?: string | null;
  expected_cname?: string | null;
  message?: string;
}

// ---------------------------------------------------------------------------
// Plans DTOs
// ---------------------------------------------------------------------------

export interface PlanFeaturesMap {
  whatsapp?: boolean;
  whatsapp_monthly_messages?: number | null;
  whatsapp_max_sessions?: number | null;
  ai?: boolean;
  saqr_live_voice?: boolean;
  kds?: boolean;
  delivery?: boolean;
  maintenance?: boolean;
  loyalty?: boolean;
  multi_warehouse?: boolean;
  reports?: boolean;
  nova_monthly_requests?: number | null;
  saqr_live_voice_monthly_minutes?: number | null;
  image_search_monthly_requests?: number | null;
  [key: string]: boolean | number | null | undefined;
}

export interface SubscriptionPlanRecord {
  id: number;
  name: string;
  slug?: string;
  description?: string | null;
  monthly_price: number;
  yearly_price?: number | null;
  currency?: string;
  trial_days?: number;
  max_employees: number;
  max_branches: number;
  max_products?: number | null;
  max_warehouses?: number | null;
  max_invoices?: number | null;
  max_devices?: number | null;
  sort_order?: number;
  is_active?: boolean;
  features_json?: PlanFeaturesMap | null;
  tenants_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface CreatePlanDto {
  name: string;
  slug?: string;
  description?: string | null;
  monthly_price: number;
  yearly_price?: number | null;
  currency?: string;
  trial_days?: number;
  max_employees: number;
  max_branches: number;
  max_products?: number | null;
  max_warehouses?: number | null;
  max_invoices?: number | null;
  max_devices?: number | null;
  sort_order?: number;
  is_active?: boolean;
  features_json?: PlanFeaturesMap;
}

export type UpdatePlanDto = Partial<CreatePlanDto>;

// ---------------------------------------------------------------------------
// Billing / PlatformInvoice DTOs
// ---------------------------------------------------------------------------

export type PlatformInvoiceStatus = 'draft' | 'pending' | 'paid' | 'failed' | 'refunded' | 'void';
export type PlatformInvoiceGateway = 'stripe' | 'paymob' | 'bank_transfer' | 'cash' | 'manual';

export interface PlatformInvoiceRecord {
  id: number;
  invoice_number: string;
  tenant_id: number;
  tenant?: TenantRecord | null;
  plan_id?: number | null;
  plan?: SubscriptionPlanRecord | null;
  amount: number;
  currency: string;
  status: PlatformInvoiceStatus;
  gateway: PlatformInvoiceGateway;
  external_reference?: string | null;
  period_start?: string | null;
  period_end?: string | null;
  paid_at?: string | null;
  due_date?: string | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreatePlatformInvoiceDto {
  tenant_id: number;
  plan_id?: number | null;
  amount: number;
  currency?: string;
  status?: PlatformInvoiceStatus;
  gateway?: PlatformInvoiceGateway;
  period_start?: string;
  period_end?: string;
  due_date?: string;
  notes?: string;
}

export interface RecordManualPaymentDto {
  tenant_id: number;
  plan_id?: number | null;
  amount: number;
  currency?: string;
  gateway?: 'bank_transfer' | 'cash' | 'manual';
  external_reference?: string;
  extend_days?: number;
  notes?: string;
}

export interface InvoiceListParams {
  page?: number;
  per_page?: number;
  tenant_id?: number;
  status?: PlatformInvoiceStatus;
  gateway?: PlatformInvoiceGateway;
}

// ---------------------------------------------------------------------------
// Analytics DTOs
// ---------------------------------------------------------------------------

export interface PlanSubscriberSummary {
  id?: number;
  name: string;
  slug?: string;
  subscribers: number;
  revenue?: number;
}

export interface RenewalAlertItem {
  tenant_id: number;
  tenant_name: string;
  subdomain?: string;
  plan_name?: string;
  subscription_expires_at: string;
  grace_period_expires_at?: string | null;
  days_remaining: number;
  in_grace_period?: boolean;
}

export interface SaaSAnalyticsResponse {
  mrr: number;
  arr: number;
  active_tenants: number;
  total_tenants?: number;
  demo_tenants?: number;
  suspended_tenants?: number;
  churn_rate: number;
  top_plans: PlanSubscriberSummary[];
  plan_distribution?: PlanSubscriberSummary[];
  expiring_renewals?: RenewalAlertItem[];
  grace_period_tenants?: RenewalAlertItem[];
}

// ---------------------------------------------------------------------------
// System Health, Queue, Error Logs & Backups DTOs
// ---------------------------------------------------------------------------

export interface SystemHealthResponse {
  database: 'connected' | 'disconnected' | string;
  db_latency_ms?: number | null;
  queue_connection?: string;
  pending_jobs?: number;
  failed_jobs_count?: number;
  scheduler_last_heartbeat?: string | null;
  scheduler_healthy?: boolean;
  cpu?: string;
  ram?: string;
  memory_used_mb?: number;
  memory_limit_mb?: number;
  disk_space?: string;
  disk_free_gb?: number;
  disk_total_gb?: number;
  php_version?: string;
  laravel_version?: string;
  last_backup?: string | null;
}

export interface FailedJobRecord {
  id: number;
  uuid: string;
  connection: string;
  queue: string;
  payload?: string;
  exception: string;
  failed_at: string;
}

export interface ErrorLogEntry {
  timestamp: string;
  level: string;
  environment?: string;
  message: string;
  context?: string;
}

export interface ErrorLogQueryParams {
  level?: string;
  search?: string;
  limit?: number;
}

export interface BackupRecord {
  filename: string;
  size_bytes: number;
  size_human?: string;
  driver?: string;
  created_at: string;
  download_url?: string;
}

// ---------------------------------------------------------------------------
// System Pages & Page Sections DTOs
// ---------------------------------------------------------------------------

export type SystemPageStatus = 'active' | 'maintenance' | 'disabled' | 'coming_soon';

export interface PageActionMetaRecord {
  id?: number;
  page_id?: number;
  action_key: string;
  name_ar: string;
  name_en: string;
}

export interface PageSectionRecord {
  id: number;
  section_key: string;
  name_ar: string;
  name_en: string;
  icon_class?: string | null;
  color?: string | null;
  sort_order?: number;
  is_active: boolean;
}

export interface SystemPageRecord {
  id: number;
  parent_id?: number | null;
  section_id?: number | null;
  section?: PageSectionRecord | null;
  page_key: string;
  name_ar: string;
  name_en: string;
  route_path?: string | null;
  icon_class?: string | null;
  sort_order?: number;
  is_menu_item: boolean;
  is_active: boolean;
  status: SystemPageStatus;
  status_message?: string | null;
  required_feature?: string | null;
  actions?: PageActionMetaRecord[];
}

export interface UpsertSystemPageDto {
  parent_id?: number | null;
  section_id?: number | null;
  page_key: string;
  name_ar: string;
  name_en: string;
  route_path?: string | null;
  icon_class?: string | null;
  sort_order?: number;
  is_menu_item?: boolean;
  is_active?: boolean;
  status?: SystemPageStatus;
  status_message?: string | null;
  required_feature?: string | null;
  actions?: PageActionMetaRecord[];
}

export interface UpsertPageSectionDto {
  section_key: string;
  name_ar: string;
  name_en: string;
  icon_class?: string | null;
  color?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

// ---------------------------------------------------------------------------
// Feedbacks DTOs (unified v2 — ADR-0035)
// ---------------------------------------------------------------------------

export interface CustomerFeedbackRecord {
  id: number;
  tenant_id?: number | null;
  tenant?: TenantRecord | null;
  user_id?: number | null;
  user?: { id: number; name: string; email?: string | null } | null;
  type: FeedbackType;
  title: string;
  description: string;
  status: FeedbackStatus;
  visibility: FeedbackVisibility;
  impact_area: FeedbackImpactArea;
  severity?: FeedbackSeverity | null;
  priority: FeedbackPriority;
  effort?: FeedbackEffort | null;
  priority_score: number | string;
  votes_count?: number;
  unique_tenants_count?: number;
  context_json?: FeedbackContextInfo | null;
  duplicate_of_id?: number | null;
  duplicate_of?: {
    id: number;
    title: string;
    status: FeedbackStatus;
    visibility: FeedbackVisibility;
  } | null;
  public_resolution_note?: string | null;
  external_ref?: string | null;
  admin_reply?: string | null;
  replied_at?: string | null;
  webhook_status?: FeedbackWebhookStatus;
  webhook_attempts?: number;
  webhook_last_error?: string | null;
  webhook_last_sent_at?: string | null;
  all_updates?: FeedbackUpdateItem[];
  all_updates_count?: number;
  attachments?: FeedbackAttachmentItem[];
  attachments_count?: number;
  webhook_events?: FeedbackWebhookEventItem[];
  created_at?: string;
  updated_at?: string;
}

export interface SuperAdminFeedbackListParams {
  type?: FeedbackType;
  status?: FeedbackStatus;
  priority?: FeedbackPriority;
  severity?: FeedbackSeverity;
  impact_area?: FeedbackImpactArea;
  visibility?: FeedbackVisibility;
  webhook_status?: FeedbackWebhookStatus;
  tenant_id?: number;
  q?: string;
  sort?: 'priority_score' | 'tenants' | 'votes' | 'newest';
  page?: number;
  per_page?: number;
}

export interface SuperAdminFeedbackListResponse {
  data: CustomerFeedbackRecord[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface UpdateFeedbackDto {
  status?: FeedbackStatus;
  priority?: FeedbackPriority;
  effort?: FeedbackEffort | null;
  severity?: FeedbackSeverity | null;
  visibility?: FeedbackVisibility;
  duplicate_of_id?: number | null;
  public_resolution_note?: string | null;
  external_ref?: string | null;
  admin_reply?: string | null;
}

export interface ResendFeedbackWebhookResponse {
  feedback_id: number;
  event_id?: string;
  event_type?: string;
  webhook_status: FeedbackWebhookStatus;
  webhook_attempts: number;
  message?: string;
}

// ---------------------------------------------------------------------------
// Settings & Themes DTOs
// ---------------------------------------------------------------------------

export type SystemSettingGroup =
  | 'gateways'
  | 'smtp'
  | 'whatsapp'
  | 'demo'
  | 'security'
  | 'branding'
  | 'nova'
  | 'media_search';

export type SystemSettingsMap = Record<string, string | number | boolean | null | unknown>;

export interface ThemeRecord {
  id: number;
  name: string;
  slug?: string;
  is_default?: boolean;
  is_active?: boolean;
  properties: Record<string, string | number | boolean>;
  created_at?: string;
  updated_at?: string;
}

export interface UpsertThemeDto {
  name: string;
  slug?: string;
  is_default?: boolean;
  properties: Record<string, string | number | boolean>;
}

// ---------------------------------------------------------------------------
// Unified SuperAdmin API Client
// ---------------------------------------------------------------------------

function toParams<T extends object>(obj?: T): Record<string, QueryParamValue> | undefined {
  return obj as Record<string, QueryParamValue> | undefined;
}

export const superAdminApi = {
  // --- Auth & Session ---
  login(payload: AuthLoginPayload) {
    return apiFetch<AuthLoginResponse>('/auth/login', {
      method: 'POST',
      body: payload,
      skipAuthClear: true,
    });
  },

  verifyOtp(payload: AuthVerifyOtpPayload) {
    return apiFetch<AuthLoginResponse>('/auth/verify-otp', {
      method: 'POST',
      body: payload,
      skipAuthClear: true,
    });
  },

  getMe() {
    return apiFetch<AuthMeResponse>('/auth/me', {
      method: 'GET',
      skipAuthClear: true,
    });
  },

  logout() {
    return apiFetch<{ message: string }>('/auth/logout', {
      method: 'POST',
      skipAuthClear: true,
    });
  },

  // --- Audit Logs ---
  listAuditLogs(params?: AuditLogQueryParams) {
    return apiFetch<PaginatedResponse<AuditLogRecord> | AuditLogRecord[]>(
      '/super-admin/audit-logs',
      { method: 'GET', params: toParams(params) },
    );
  },

  // --- Platform Staff ---
  listStaff() {
    return apiFetch<PlatformStaffMember[]>('/super-admin/staff', { method: 'GET' });
  },

  createStaff(payload: CreatePlatformStaffDto) {
    return apiFetch<PlatformStaffMember>('/super-admin/staff', {
      method: 'POST',
      body: payload,
    });
  },

  updateStaff(id: number, payload: UpdatePlatformStaffDto) {
    return apiFetch<PlatformStaffMember>(`/super-admin/staff/${id}`, {
      method: 'PUT',
      body: payload,
    });
  },

  deleteStaff(id: number) {
    return apiFetch<void>(`/super-admin/staff/${id}`, { method: 'DELETE' });
  },

  // --- Tenants (CRUD, Provisioning, Demo, Impersonation, KillSwitch, Overrides, Devices, Domains) ---
  listTenants(params?: TenantListParams) {
    return apiFetch<TenantRecord[] | PaginatedResponse<TenantRecord>>('/super-admin/tenants', {
      method: 'GET',
      params: toParams(params),
    });
  },

  getTenant(id: number) {
    return apiFetch<TenantRecord>(`/super-admin/tenants/${id}`, { method: 'GET' });
  },

  createTenant(payload: CreateTenantDto) {
    return apiFetch<TenantRecord>('/super-admin/tenants', {
      method: 'POST',
      body: payload,
    });
  },

  createDemoTenant(payload: CreateDemoTenantDto) {
    return apiFetch<TenantRecord>('/super-admin/tenants/demo', {
      method: 'POST',
      body: payload,
    });
  },

  updateTenant(id: number, payload: UpdateTenantDto) {
    return apiFetch<TenantRecord>(`/super-admin/tenants/${id}`, {
      method: 'PUT',
      body: payload,
    });
  },

  deleteTenant(id: number) {
    return apiFetch<void>(`/super-admin/tenants/${id}`, { method: 'DELETE' });
  },

  startImpersonation(tenantId: number) {
    return apiFetch<StartImpersonationResponse>(
      `/super-admin/tenants/${tenantId}/impersonate`,
      { method: 'POST' },
    );
  },

  endImpersonation(payload?: EndImpersonationPayload) {
    return apiFetch<{ message: string }>('/super-admin/impersonation/end', {
      method: 'POST',
      body: payload ?? {},
      skipAuthClear: true,
    });
  },

  listKillSwitches() {
    return apiFetch<KillSwitchRecord[]>('/super-admin/kill-switches', { method: 'GET' });
  },

  triggerKillSwitch(payload: TriggerKillSwitchDto) {
    return apiFetch<KillSwitchRecord>('/super-admin/kill-switches', {
      method: 'POST',
      body: payload,
    });
  },

  deactivateKillSwitch(id: number) {
    return apiFetch<KillSwitchRecord>(`/super-admin/kill-switches/${id}/deactivate`, {
      method: 'POST',
    });
  },

  listTenantOverrides(tenantId: number) {
    return apiFetch<TenantOverrideRecord[]>(`/super-admin/tenants/${tenantId}/overrides`, {
      method: 'GET',
    });
  },

  createTenantOverride(tenantId: number, payload: CreateTenantOverrideDto) {
    return apiFetch<TenantOverrideRecord>(`/super-admin/tenants/${tenantId}/overrides`, {
      method: 'POST',
      body: payload,
    });
  },

  deleteTenantOverride(tenantId: number, overrideId: number) {
    return apiFetch<void>(`/super-admin/tenants/${tenantId}/overrides/${overrideId}`, {
      method: 'DELETE',
    });
  },

  listTenantDevices(tenantId: number) {
    return apiFetch<RegisteredDeviceRecord[]>(`/super-admin/tenants/${tenantId}/devices`, {
      method: 'GET',
    });
  },

  approveTenantDevice(tenantId: number, deviceId: number) {
    return apiFetch<RegisteredDeviceRecord>(
      `/super-admin/tenants/${tenantId}/devices/${deviceId}/approve`,
      { method: 'POST' },
    );
  },

  revokeTenantDevice(tenantId: number, deviceId: number) {
    return apiFetch<RegisteredDeviceRecord>(
      `/super-admin/tenants/${tenantId}/devices/${deviceId}/revoke`,
      { method: 'POST' },
    );
  },

  deleteTenantDevice(tenantId: number, deviceId: number) {
    return apiFetch<void>(`/super-admin/tenants/${tenantId}/devices/${deviceId}`, {
      method: 'DELETE',
    });
  },

  updateCustomDomain(tenantId: number, domain: string | null) {
    return apiFetch<TenantRecord>(`/super-admin/tenants/${tenantId}/domain`, {
      method: 'PUT',
      body: { domain },
    });
  },

  verifyCustomDomain(tenantId: number) {
    return apiFetch<CustomDomainVerificationResponse>(
      `/super-admin/tenants/${tenantId}/domain/verify`,
      { method: 'POST' },
    );
  },

  // --- Plans ---
  listPlans() {
    return apiFetch<SubscriptionPlanRecord[]>('/super-admin/plans', { method: 'GET' });
  },

  getPlan(id: number) {
    return apiFetch<SubscriptionPlanRecord>(`/super-admin/plans/${id}`, { method: 'GET' });
  },

  createPlan(payload: CreatePlanDto) {
    return apiFetch<SubscriptionPlanRecord>('/super-admin/plans', {
      method: 'POST',
      body: payload,
    });
  },

  updatePlan(id: number, payload: UpdatePlanDto) {
    return apiFetch<SubscriptionPlanRecord>(`/super-admin/plans/${id}`, {
      method: 'PUT',
      body: payload,
    });
  },

  deletePlan(id: number) {
    return apiFetch<void>(`/super-admin/plans/${id}`, { method: 'DELETE' });
  },

  // --- Billing & Invoices ---
  listInvoices(params?: InvoiceListParams) {
    return apiFetch<PaginatedResponse<PlatformInvoiceRecord> | PlatformInvoiceRecord[]>(
      '/super-admin/invoices',
      { method: 'GET', params: toParams(params) },
    );
  },

  getInvoice(id: number) {
    return apiFetch<PlatformInvoiceRecord>(`/super-admin/invoices/${id}`, { method: 'GET' });
  },

  createInvoice(payload: CreatePlatformInvoiceDto) {
    return apiFetch<PlatformInvoiceRecord>('/super-admin/invoices', {
      method: 'POST',
      body: payload,
    });
  },

  updateInvoice(id: number, payload: Partial<CreatePlatformInvoiceDto>) {
    return apiFetch<PlatformInvoiceRecord>(`/super-admin/invoices/${id}`, {
      method: 'PUT',
      body: payload,
    });
  },

  recordManualPayment(payload: RecordManualPaymentDto) {
    return apiFetch<PlatformInvoiceRecord>('/super-admin/invoices/manual-payment', {
      method: 'POST',
      body: payload,
    });
  },

  // --- Analytics ---
  getAnalytics(params?: { range?: string }) {
    return apiFetch<SaaSAnalyticsResponse>('/super-admin/analytics', {
      method: 'GET',
      params: toParams(params),
    });
  },

  // --- System Health, Queues, Error Logs & Backups ---
  getSystemHealth() {
    return apiFetch<SystemHealthResponse>('/super-admin/system-health', { method: 'GET' });
  },

  listFailedJobs() {
    return apiFetch<FailedJobRecord[]>('/super-admin/queue/failed-jobs', { method: 'GET' });
  },

  retryFailedJob(id: number | string) {
    return apiFetch<{ message: string }>(`/super-admin/queue/failed-jobs/${id}/retry`, {
      method: 'POST',
    });
  },

  retryAllFailedJobs() {
    return apiFetch<{ message: string }>('/super-admin/queue/failed-jobs/retry-all', {
      method: 'POST',
    });
  },

  flushFailedJobs() {
    return apiFetch<{ message: string }>('/super-admin/queue/failed-jobs', {
      method: 'DELETE',
    });
  },

  listErrorLogs(params?: ErrorLogQueryParams) {
    return apiFetch<ErrorLogEntry[]>('/super-admin/error-logs', {
      method: 'GET',
      params: toParams(params),
    });
  },

  listBackups() {
    return apiFetch<BackupRecord[]>('/super-admin/backups', { method: 'GET' });
  },

  triggerBackup() {
    return apiFetch<BackupRecord>('/super-admin/backups', { method: 'POST' });
  },

  getBackupDownloadUrl(filename: string) {
    return `${API_BASE.replace(/\/+$/, '')}/super-admin/backups/${encodeURIComponent(filename)}/download`;
  },

  downloadBackup(filename: string) {
    return apiFetch<Blob>(`/super-admin/backups/${encodeURIComponent(filename)}/download`, {
      method: 'GET',
      responseType: 'blob',
    });
  },

  // --- System Pages & Page Sections ---
  listSystemPages() {
    return apiFetch<SystemPageRecord[]>('/super-admin/system-pages', { method: 'GET' });
  },

  getSystemPage(id: number) {
    return apiFetch<SystemPageRecord>(`/super-admin/system-pages/${id}`, { method: 'GET' });
  },

  createSystemPage(payload: UpsertSystemPageDto) {
    return apiFetch<SystemPageRecord>('/super-admin/system-pages', {
      method: 'POST',
      body: payload,
    });
  },

  updateSystemPage(id: number, payload: UpsertSystemPageDto) {
    return apiFetch<SystemPageRecord>(`/super-admin/system-pages/${id}`, {
      method: 'PUT',
      body: payload,
    });
  },

  deleteSystemPage(id: number) {
    return apiFetch<void>(`/super-admin/system-pages/${id}`, { method: 'DELETE' });
  },

  listPageSections() {
    return apiFetch<PageSectionRecord[]>('/super-admin/page-sections', { method: 'GET' });
  },

  createPageSection(payload: UpsertPageSectionDto) {
    return apiFetch<PageSectionRecord>('/super-admin/page-sections', {
      method: 'POST',
      body: payload,
    });
  },

  updatePageSection(id: number, payload: UpsertPageSectionDto) {
    return apiFetch<PageSectionRecord>(`/super-admin/page-sections/${id}`, {
      method: 'PUT',
      body: payload,
    });
  },

  deletePageSection(id: number) {
    return apiFetch<void>(`/super-admin/page-sections/${id}`, { method: 'DELETE' });
  },

  // --- Feedbacks ---
  listFeedbacks(params?: SuperAdminFeedbackListParams) {
    return apiFetch<SuperAdminFeedbackListResponse>('/super-admin/feedbacks', {
      method: 'GET',
      params: toParams(params),
    });
  },

  getFeedback(id: number) {
    return apiFetch<CustomerFeedbackRecord>(`/super-admin/feedbacks/${id}`, {
      method: 'GET',
    });
  },

  updateFeedback(id: number, payload: UpdateFeedbackDto) {
    return apiFetch<CustomerFeedbackRecord>(`/super-admin/feedbacks/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  createFeedbackUpdate(
    id: number,
    payload: { body: string; visibility: FeedbackUpdateVisibility },
  ) {
    return apiFetch<FeedbackUpdateItem>(`/super-admin/feedbacks/${id}/updates`, {
      method: 'POST',
      body: payload,
    });
  },

  resendFeedbackWebhook(
    id: number,
    event_type: 'feedback.created' | 'feedback.reopened' | 'feedback.escalated' = 'feedback.escalated',
  ) {
    return apiFetch<ResendFeedbackWebhookResponse>(
      `/super-admin/feedbacks/${id}/resend-webhook`,
      {
        method: 'POST',
        body: { event_type },
      },
    );
  },

  replyFeedback(id: number, admin_reply: string, status?: FeedbackStatus) {
    return apiFetch<CustomerFeedbackRecord>(`/super-admin/feedbacks/${id}`, {
      method: 'PATCH',
      body: { admin_reply, ...(status ? { status } : {}) },
    });
  },

  deleteFeedback(id: number) {
    return apiFetch<void>(`/super-admin/feedbacks/${id}`, { method: 'DELETE' });
  },

  // --- Settings ---
  getSettings(group?: SystemSettingGroup) {
    return apiFetch<SystemSettingsMap>('/super-admin/settings', {
      method: 'GET',
      params: group ? { group } : undefined,
    });
  },

  updateSettings(payload: SystemSettingsMap, group?: SystemSettingGroup) {
    return apiFetch<{ message: string; settings?: SystemSettingsMap }>('/super-admin/settings', {
      method: 'POST',
      body: group ? { group, settings: payload } : payload,
    });
  },

  // --- Legacy ThemeEngine (archive; prefer catalog themes) ---
  listThemes() {
    return apiFetch<ThemeRecord[]>('/super-admin/themes', { method: 'GET' });
  },

  getActiveTheme() {
    return apiFetch<{ deprecated?: boolean; theme: ThemeRecord | null }>('/theme/active', {
      method: 'GET',
    });
  },

  createTheme(payload: UpsertThemeDto) {
    return apiFetch<ThemeRecord>('/super-admin/themes', {
      method: 'POST',
      body: payload,
    });
  },

  updateTheme(id: number, payload: Partial<UpsertThemeDto>) {
    return apiFetch<ThemeRecord>(`/super-admin/themes/${id}`, {
      method: 'PUT',
      body: payload,
    });
  },

  deleteTheme(id: number) {
    return apiFetch<void>(`/super-admin/themes/${id}`, { method: 'DELETE' });
  },

  activateTheme(id: number) {
    return apiFetch<{ message: string }>('/super-admin/settings', {
      method: 'POST',
      body: { active_theme_id: id },
    });
  },

  // --- Storefront Theme Marketplace catalog ---
  listCatalogThemes() {
    return apiFetch<{ data: CatalogThemeRecord[] }>('/super-admin/catalog-themes', {
      method: 'GET',
    });
  },

  publishReferenceCatalogTheme() {
    return apiFetch<{ data: CatalogThemeRecord }>('/super-admin/catalog-themes/publish-reference', {
      method: 'POST',
    });
  },

  async publishCatalogTheme(input: {
    package: File;
    pricing_model?: 'free' | 'one_time' | 'subscription';
    handle?: string;
    name?: string;
    description?: string;
    is_platform_default?: boolean;
  }) {
    const form = new FormData();
    form.append('package', input.package);
    if (input.pricing_model) form.append('pricing_model', input.pricing_model);
    if (input.handle) form.append('handle', input.handle);
    if (input.name) form.append('name', input.name);
    if (input.description) form.append('description', input.description);
    if (input.is_platform_default !== undefined) {
      form.append('is_platform_default', input.is_platform_default ? '1' : '0');
    }
    return apiFetch<{ data: CatalogThemeRecord }>('/super-admin/catalog-themes/publish', {
      method: 'POST',
      body: form,
    });
  },

  // -------------------------------------------------------------------------
  // Central WhatsApp Control Plane
  // -------------------------------------------------------------------------

  async getWhatsAppOverview() {
    return apiFetch<{ success: boolean; data: SuperAdminWhatsAppOverview }>('/super-admin/whatsapp/overview');
  },

  async updateWhatsAppSettings(payload: Record<string, unknown>) {
    return apiFetch<{ success: boolean; message: string; data: SuperAdminWhatsAppConfig }>('/super-admin/whatsapp/settings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async testWhatsAppSettings(payload: {
    wasender_base_url?: string;
    personal_access_token?: string;
    session_api_key?: string;
  }) {
    return apiFetch<{ success: boolean; mode: string; status: number; message: string }>('/super-admin/whatsapp/settings/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async toggleTenantWhatsApp(tenantId: number, enabled: boolean, reason?: string) {
    return apiFetch<{ success: boolean; message: string }>(`/super-admin/whatsapp/tenants/${tenantId}/toggle`, {
      method: 'POST',
      body: JSON.stringify({ enabled, reason }),
    });
  },

  async listCentralWhatsAppSessions() {
    return apiFetch<{ success: boolean; data: SuperAdminWhatsAppSession[] }>('/super-admin/whatsapp/sessions');
  },

  async createCentralWhatsAppSession(payload: {
    session_name: string;
    phone_number?: string;
    provider?: string;
    is_default?: boolean;
    api_key?: string;
    webhook_secret?: string;
  }) {
    return apiFetch<{ success: boolean; message: string; data: SuperAdminWhatsAppSession }>('/super-admin/whatsapp/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async generateCentralWhatsAppQr(sessionId: number) {
    return apiFetch<{ success: boolean; data: { session_id: number; qr_code: string | null; status: string } }>(
      `/super-admin/whatsapp/sessions/${sessionId}/qr`,
      { method: 'POST' },
    );
  },

  async syncCentralWhatsAppSessionStatus(sessionId: number) {
    return apiFetch<{ success: boolean; data: SuperAdminWhatsAppSession }>(
      `/super-admin/whatsapp/sessions/${sessionId}/sync-status`,
      { method: 'POST' },
    );
  },

  async disconnectCentralWhatsAppSession(sessionId: number) {
    return apiFetch<{ success: boolean; message: string; data: SuperAdminWhatsAppSession }>(
      `/super-admin/whatsapp/sessions/${sessionId}/disconnect`,
      { method: 'POST' },
    );
  },

  async deleteCentralWhatsAppSession(sessionId: number, force = false) {
    return apiFetch<{ success: boolean; message: string }>(
      `/super-admin/whatsapp/sessions/${sessionId}${force ? '?force=1' : ''}`,
      { method: 'DELETE' },
    );
  },

  async testCentralWhatsAppSend(payload: { phone: string; message?: string; session_id?: number }) {
    return apiFetch<{ success: boolean; message: string }>('/super-admin/whatsapp/test-send', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getCentralWhatsAppWebhookInfo(sessionId: number) {
    return apiFetch<{ success: boolean; data: import('@mo7i/shared-types').WhatsAppWebhookInfo }>(
      `/super-admin/whatsapp/sessions/${sessionId}/webhook-info`,
    );
  },

  async updateCentralWhatsAppWebhookSecret(sessionId: number, webhookSecret: string) {
    return apiFetch<{ success: boolean; message: string; data: import('@mo7i/shared-types').WhatsAppWebhookInfo }>(
      `/super-admin/whatsapp/sessions/${sessionId}/webhook-secret`,
      {
        method: 'POST',
        body: JSON.stringify({ webhook_secret: webhookSecret }),
      },
    );
  },
};

export interface SuperAdminWhatsAppConfig {
  global_enabled: boolean;
  default_provider: string;
  wasender_base_url: string;
  wasender_pat_configured: boolean;
  wasender_pat_source: 'database' | 'env' | 'none';
  wasender_pat_masked: string | null;
  wasender_account_protection: boolean;
  wasender_campaign_min_interval_seconds: number;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  app_url: string;
  app_url_is_local: boolean;
}

export interface SuperAdminWhatsAppSession {
  id: number;
  session_name: string;
  phone_number?: string | null;
  status: 'connected' | 'connecting' | 'disconnected' | 'qr_ready';
  qr_code?: string | null;
  provider: string;
  is_byo_key?: boolean;
  has_webhook_secret?: boolean;
  webhook_url?: string | null;
  is_default: boolean;
  last_active_at?: string | null;
  logs_count?: number;
}

export interface SuperAdminWhatsAppTenantStat {
  tenant_id: number;
  name: string;
  slug: string;
  plan_name?: string | null;
  enabled: boolean;
  disabled_reason: string | null;
  sessions_count: number;
  connected_sessions_count: number;
  max_sessions: number | null;
  monthly_messages_used: number;
  monthly_message_limit: number | null;
  failed_this_month: number;
}

export interface SuperAdminWhatsAppOverview {
  config: SuperAdminWhatsAppConfig;
  totals: {
    total_sessions: number;
    connected_sessions: number;
    disconnected_sessions: number;
    central_connected: boolean;
    messages_this_month: number;
    sent_this_month: number;
    delivered_this_month: number;
    read_this_month: number;
    failed_this_month: number;
  };
  top_errors: Array<{ error_message: string; occurrences: number }>;
  tenants: SuperAdminWhatsAppTenantStat[];
}

export interface CatalogThemeRecord {
  id: number;
  handle: string;
  name: string;
  description?: string | null;
  pricing_model: 'free' | 'one_time' | 'subscription';
  status: string;
  cover_path?: string | null;
  author_label?: string;
  is_platform_default?: boolean;
  current_package_version_id?: number | null;
  published_at?: string | null;
}
