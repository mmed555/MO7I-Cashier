export type NovaQueryType =
  | 'general'
  | 'sales_summary'
  | 'sales_top_products'
  | 'treasury_balance'
  | 'stock_replenishment'
  | 'dead_stock'
  | 'anomalies'
  | 'customer_debts'
  | 'help'
  | 'voice_command'
  | 'ocr_scan';

export type NovaActionType =
  | 'pos_add_item'
  | 'navigate'
  | 'search'
  | 'customer_lookup'
  | 'unknown'
  | 'product_not_found';

export interface NovaSuggestedAction {
  label: string;
  route?: string;
  prompt?: string;
  type?: string;
  payload?: Record<string, unknown>;
}

export interface NovaChatMessage {
  id?: string | number;
  sender: 'user' | 'nova';
  text: string;
  queryType?: NovaQueryType;
  actions?: NovaSuggestedAction[];
  widgetData?: Record<string, unknown>;
  timestamp?: string;
  feedbackRating?: number | null;
}

export interface NovaVoiceCommandResponse {
  command: string;
  action_type: NovaActionType;
  action_payload: {
    product_id?: number;
    product_name?: string;
    barcode?: string;
    price?: number;
    quantity?: number;
    route?: string;
    screen_name?: string;
    query?: string;
    [key: string]: unknown;
  };
  feedback_message: string;
}

export interface NovaReplenishmentItem {
  id: number;
  product_id: number;
  product_name: string;
  barcode?: string;
  current_stock: number;
  min_stock_level: number;
  daily_burn_rate: number;
  days_until_depletion: number;
  suggested_reorder_qty: number;
  unit_cost: number;
  estimated_cost: number;
  urgency: 'critical' | 'high' | 'medium' | 'low';
  status: 'pending' | 'ordered' | 'dismissed';
}

export interface NovaReplenishmentResponse {
  suggestions: NovaReplenishmentItem[];
  total_items_to_replenish: number;
  total_estimated_budget: number;
}

export interface NovaAnomalyItem {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  metric?: string;
  action_label?: string;
  action_route?: string;
}

export interface NovaAnomaliesResponse {
  total_anomalies: number;
  risk_score: string;
  anomalies: NovaAnomalyItem[];
}

export interface NovaOcrItem {
  line_no: number;
  raw_description: string;
  matched_product_id?: number | null;
  matched_product_name?: string;
  barcode?: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  match_confidence: number;
}

export interface NovaOcrExtractedData {
  supplier_name: string;
  supplier_tax_number?: string;
  invoice_number: string;
  invoice_date: string;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  confidence_score: number;
  items: NovaOcrItem[];
  raw_text_sample?: string;
}

export interface NovaOcrScan {
  id: number;
  file_name?: string;
  document_type: string;
  extracted_data: NovaOcrExtractedData;
  confidence_score: number;
  status: 'parsed' | 'converted_to_invoice' | 'rejected';
  converted_purchase_invoice_id?: number | null;
  created_at: string;
}

export type NovaProviderSource = 'tenant' | 'platform';

export interface NovaProviderConfigDto {
  baseUrl: string;
  model: string;
  source: NovaProviderSource;
}

export interface NovaProviderSettingsPublic {
  base_url: string | null;
  model: string | null;
  /** Masked secret (e.g. ••••abcd) when configured */
  api_key: string | null;
  api_key_configured: boolean;
}

export interface NovaTenantProviderSettingsInput {
  nova_base_url?: string | null;
  nova_model?: string | null;
  nova_api_key?: string | null;
  clear_nova_provider?: boolean;
}

export interface NovaPlanGateStatus {
  enabled: boolean;
  monthlyRequestLimit: number | null;
}

export interface NovaAiLog {
  id: number;
  session_id?: string;
  query_type: string;
  prompt: string;
  response_text: string;
  actions_triggered?: NovaSuggestedAction[];
  feedback_rating?: number | null;
  created_at: string;
  user?: {
    id: number;
    name: string;
    email: string;
  };
}
