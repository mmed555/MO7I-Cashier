export interface WhatsAppPlanStatus {
  global_enabled: boolean;
  enabled: boolean;
  disabled_reason: 'global_kill_switch' | 'plan_or_override' | null;
  monthly_message_limit: number | null;
  monthly_messages_used: number;
  max_sessions: number | null;
  sessions_count: number;
}

export interface WhatsAppConfigStatus {
  default_provider: string;
  wasender_pat_configured: boolean;
  wasender_account_protection: boolean;
  recommended_rate_limit_per_minute: number;
  quiet_hours_enabled?: boolean;
  quiet_hours_start?: string;
  quiet_hours_end?: string;
  app_url: string;
  app_url_is_local: boolean;
  plan_status?: WhatsAppPlanStatus;
}

export interface WhatsAppOptOut {
  id: number;
  tenant_id?: number | null;
  phone: string;
  reason?: string | null;
  source: string;
  created_at?: string;
  updated_at?: string;
}

export type WhatsAppSessionRole = 'general' | 'otp' | 'marketing';

export interface WhatsAppSessionUsage {
  allowed: boolean;
  reason?: string | null;
  sent_last_hour: number;
  sent_today: number;
  hourly_limit: number;
  daily_limit: number;
  is_warmup: boolean;
  warmup_day: number;
  is_official: boolean;
}

export interface WhatsAppSession {
  id: number;
  tenant_id?: number | null;
  session_name: string;
  phone_number?: string | null;
  status: 'connected' | 'connecting' | 'disconnected' | 'qr_ready';
  qr_code?: string | null;
  provider: string;
  external_session_id?: string | null;
  is_byo_key?: boolean;
  has_webhook_secret?: boolean;
  webhook_url?: string | null;
  battery_level?: number | null;
  is_default: boolean;
  role?: WhatsAppSessionRole;
  usage?: WhatsAppSessionUsage;
  last_active_at?: string | null;
  campaigns_count?: number;
  logs_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface WhatsAppWebhookInfo {
  session_id: number;
  provider: string;
  webhook_url: string;
  webhook_secret: string | null;
  verify_token: string | null;
  has_webhook_secret: boolean;
  signature_header: string;
  recommended_events: string[];
  app_url_is_local: boolean;
}

export interface WhatsAppTemplate {
  id: number;
  tenant_id?: number | null;
  name: string;
  code: string;
  category: string;
  message_body: string;
  media_type: 'none' | 'pdf' | 'image' | 'document';
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface WhatsAppCampaign {
  id: number;
  tenant_id?: number | null;
  session_id?: number | null;
  template_id?: number | null;
  name: string;
  target_segment: string;
  message_body: string;
  status: 'draft' | 'scheduled' | 'running' | 'completed' | 'cancelled';
  scheduled_at?: string | null;
  total_recipients: number;
  sent_count: number;
  failed_count: number;
  rate_limit_per_minute: number;
  session?: WhatsAppSession;
  template?: WhatsAppTemplate;
  created_at?: string;
  updated_at?: string;
}

export interface WhatsAppMessageLog {
  id: number;
  tenant_id?: number | null;
  session_id?: number | null;
  campaign_id?: number | null;
  recipient_phone: string;
  recipient_name?: string | null;
  message_body: string;
  media_url?: string | null;
  message_type: string;
  status: 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
  external_message_id?: string | null;
  error_message?: string | null;
  sent_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface WhatsAppStats {
  total_messages_sent: number;
  queued_count?: number;
  sent_only_count?: number;
  delivered_count: number;
  read_count?: number;
  failed_count: number;
  delivery_rate: number;
  active_sessions_count: number;
  total_campaigns_count: number;
}

export interface WhatsAppResendItemResult {
  log_id: number;
  new_log_id: number | null;
  outcome: 'sent' | 'queued' | 'failed' | 'skipped';
  status: string | null;
  reason: string | null;
}

export interface WhatsAppResendResult {
  requested_count: number;
  sent_count: number;
  queued_count: number;
  failed_count: number;
  skipped_count: number;
  results: WhatsAppResendItemResult[];
}

export interface WhatsAppConversation {
  id: number;
  tenant_id?: number | null;
  session_id?: number | null;
  customer_id?: number | null;
  contact_phone: string;
  contact_name?: string | null;
  last_message_preview?: string | null;
  last_message_at?: string | null;
  unread_count: number;
  status: 'open' | 'resolved' | 'bot';
  ai_auto_reply_enabled: boolean;
  customer?: {
    id: number;
    name: string;
    phone_1?: string | null;
    current_balance?: number;
  } | null;
  session?: {
    id: number;
    session_name: string;
    status: string;
    provider: string;
  } | null;
  created_at?: string;
  updated_at?: string;
}

export interface WhatsAppMessage {
  id: number;
  tenant_id?: number | null;
  conversation_id: number;
  session_id?: number | null;
  direction: 'inbound' | 'outbound';
  sender_type: 'customer' | 'staff' | 'ai' | 'system';
  external_message_id?: string | null;
  body: string;
  media_url?: string | null;
  status: 'received' | 'sent' | 'delivered' | 'read' | 'failed';
  meta?: Record<string, unknown> | null;
  created_at?: string;
  updated_at?: string;
}

export interface WhatsAppResolvedStore {
  store_name: string;
  store_url: string;
  support_phone: string;
  default_store_url?: string;
  default_support_phone?: string;
  store_url_source?: 'custom' | 'store_settings' | 'none';
  support_phone_source?: 'custom' | 'store_settings' | 'none';
}

export interface WhatsAppAutomationSettings {
  auto_invoice_receipt: boolean;
  auto_maintenance_updates: boolean;
  auto_order_updates: boolean;
  auto_debt_reminders: boolean;
  debt_reminder_min_balance: number;
  ai_auto_reply_enabled: boolean;
  anti_ban_enabled?: boolean;
  daily_limit_per_session?: number;
  hourly_limit_per_session?: number;
  min_delay_seconds?: number;
  max_delay_seconds?: number;
  warmup_enabled?: boolean;
  include_reply_hint?: boolean;
  include_branding_footer?: boolean;
  store_url?: string;
  support_phone?: string;
}
