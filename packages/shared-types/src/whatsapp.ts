export interface WhatsAppSession {
  id: number;
  tenant_id?: number | null;
  session_name: string;
  phone_number?: string | null;
  status: 'connected' | 'connecting' | 'disconnected' | 'qr_ready';
  qr_code?: string | null;
  provider: string;
  external_session_id?: string | null;
  webhook_url?: string | null;
  battery_level?: number | null;
  is_default: boolean;
  last_active_at?: string | null;
  campaigns_count?: number;
  logs_count?: number;
  created_at?: string;
  updated_at?: string;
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
  status: 'sent' | 'delivered' | 'read' | 'failed';
  external_message_id?: string | null;
  error_message?: string | null;
  sent_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface WhatsAppStats {
  total_messages_sent: number;
  delivered_count: number;
  failed_count: number;
  delivery_rate: number;
  active_sessions_count: number;
  total_campaigns_count: number;
}
