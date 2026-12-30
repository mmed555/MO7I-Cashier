export type GranularActionCode =
  | 'void_item_after_print'
  | 'reprint_receipt'
  | 'open_cash_drawer_manual'
  | 'apply_custom_discount'
  | 'view_cost_price'
  | 'edit_completed_invoice'
  | 'override_credit_limit'
  | 'delete_transaction'
  | 'change_sale_price'
  | 'void_invoice'
  | string;

export interface ActionDefinition {
  code: GranularActionCode;
  name_ar: string;
  name_en: string;
  category: string;
  category_ar?: string;
  description?: string;
  requires_supervisor_override: boolean;
  default_roles?: string[];
}

export interface ActionPermission {
  id?: number;
  tenant_id?: number | null;
  role_id: number;
  page_identifier?: string;
  action_code: GranularActionCode;
  action_name_ar?: string;
  action_name_en?: string;
  is_allowed: boolean;
  requires_supervisor_override: boolean;
}

export interface Role {
  id: number;
  tenant_id?: number | null;
  name_ar: string;
  name_en: string;
  description?: string | null;
  is_active: boolean;
  is_system?: boolean;
  permissions_count?: number;
  total_actions?: number;
  employees_count?: number;
  users_count?: number;
  action_permissions?: ActionPermission[];
}

export type RaciLetter = 'R' | 'A' | 'C' | 'I' | '—';

export type EnforcementLevel = 'enforced' | 'partial' | 'planned';

export interface RaciCell {
  role_id: number;
  role_name: string;
  raci: RaciLetter;
  derived_raci?: RaciLetter;
  is_override?: boolean;
  is_allowed: boolean;
}

export interface RaciRow {
  action_code: GranularActionCode;
  action_name_ar: string;
  action_name_en: string;
  category: string;
  category_ar: string;
  requires_supervisor_override: boolean;
  enforcement: EnforcementLevel;
  has_accountable?: boolean;
  assignments: Record<string, RaciCell>;
}

export interface RaciResponse {
  has_native_raci_table: boolean;
  note_ar: string;
  roles: Array<{
    id: number;
    name_ar: string;
    name_en: string;
    is_system: boolean;
  }>;
  rows: RaciRow[];
}

export interface MyPermissionsResponse {
  is_full_admin: boolean;
  role: {
    id: number;
    name_ar: string;
    name_en: string;
  } | null;
  permissions: Record<string, boolean>;
}

export interface SupervisorOverride {
  id: number;
  tenant_id: number;
  supervisor_id?: number | null;
  supervisor_type: 'employee' | 'user';
  supervisor_name: string;
  cashier_id?: number | null;
  cashier_type?: string | null;
  cashier_name?: string | null;
  action_name: string;
  action_code: GranularActionCode;
  reason?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  metadata?: Record<string, any> | null;
  override_token?: string | null;
  status: 'approved' | 'flagged' | 'rejected';
  is_suspicious: boolean;
  suspicion_reason?: string | null;
  authorized_at: string;
  created_at?: string;
  updated_at?: string;
}

export interface FraudAlert {
  id: number;
  tenant_id: number;
  cashier_id?: number | null;
  cashier_name?: string | null;
  alert_type: string;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  frequency_count: number;
  time_window_minutes: number;
  is_resolved: boolean;
  shift_locked: boolean;
  resolved_at?: string | null;
  resolved_by?: string | null;
  created_at?: string;
}

export interface SupervisorOverrideRequest {
  pin_code?: string;
  password?: string;
  supervisor_id?: number;
  cashier_id?: number;
  action_code: GranularActionCode;
  action_name?: string;
  reason?: string;
  metadata?: Record<string, any>;
}

export interface SupervisorOverrideResponse {
  success: boolean;
  message: string;
  data: {
    override: SupervisorOverride;
    override_token: string;
    fraud_guard: {
      is_suspicious: boolean;
      suspicion_reason?: string | null;
      recent_count: number;
      shift_locked: boolean;
      alert?: FraudAlert | null;
    };
  };
}
