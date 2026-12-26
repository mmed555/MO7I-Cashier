export interface DigitalWalletSupplierSummary {
  id: number;
  code?: string | null;
  name: string;
  phone?: string | null;
  current_balance?: number | string;
}

export type DigitalWalletType = 'machine' | 'ewallet';
export type DigitalServiceMode =
  | 'bill_payment'
  | 'recharge_card'
  | 'airtime'
  | 'wallet_transfer'
  | 'wallet_receive';
export type DigitalTransactionDirection = 'in' | 'out';

export interface DigitalWallet {
  id: number;
  tenant_id?: number | null;
  supplier_id?: number | null;
  name: string;
  provider_code: string;
  wallet_type?: DigitalWalletType;
  current_balance: number | string;
  currency: string;
  account_number?: string | null;
  alert_threshold: number | string;
  receive_fee_type?: 'percentage' | 'fixed';
  receive_fee_rate?: number | string;
  send_fee_type?: 'percentage' | 'fixed';
  send_fee_rate?: number | string;
  is_active: boolean;
  notes?: string | null;
  supplier?: DigitalWalletSupplierSummary | null;
  services_count?: number;
  transactions_count?: number;
  topups_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface DigitalWalletTopup {
  id: number;
  tenant_id?: number | null;
  invoice_number: string;
  wallet_id: number;
  supplier_id?: number | null;
  safe_id?: number | null;
  invoice_date: string;
  amount: number | string;
  commission_discount: number | string;
  net_cost: number | string;
  paid_amount: number | string;
  remaining_amount: number | string;
  payment_status: 'paid' | 'partial' | 'credit';
  payment_method: string;
  reference_number?: string | null;
  notes?: string | null;
  created_by?: number | null;
  wallet?: Pick<DigitalWallet, 'id' | 'name' | 'provider_code' | 'currency'> | null;
  supplier?: DigitalWalletSupplierSummary | null;
  safe?: { id: number; name_ar?: string; name?: string; type?: string } | null;
  creator?: { id: number; name: string } | null;
  created_at?: string;
  updated_at?: string;
}

export type DigitalFeeMode = 'exclusive' | 'inclusive';

export interface DigitalCardPreset {
  label: string;
  customer_price: number;
  wallet_cost: number;
  profit?: number;
}

export interface DigitalService {
  id: number;
  tenant_id?: number | null;
  wallet_id: number | null;
  name: string;
  code?: string | null;
  category: string;
  service_mode?: DigitalServiceMode;
  fee_mode?: DigitalFeeMode;
  provider_name: string;
  commission_type: 'percentage' | 'fixed';
  commission_rate: number | string;
  customer_fee: number | string;
  allow_variable_fee?: boolean;
  min_amount: number | string;
  max_amount: number | string;
  fixed_amounts?: number[] | null;
  card_presets?: DigitalCardPreset[] | null;
  requires_inquiry: boolean;
  is_active: boolean;
  instructions?: string | null;
  wallet?: DigitalWallet | null;
  created_at?: string;
  updated_at?: string;
}

export interface DigitalServiceTransaction {
  id: number;
  tenant_id?: number | null;
  service_id: number | null;
  wallet_id: number;
  direction?: DigitalTransactionDirection;
  safe_id?: number | null;
  shift_id?: number | null;
  cashier_id?: number | null;
  sales_invoice_id?: number | null;
  sales_invoice_item_id?: number | null;
  transaction_ref: string;
  customer_identifier: string;
  customer_name?: string | null;
  service_amount: number | string;
  customer_fee?: number | string;
  customer_charged: number | string;
  commission_earned: number | string;
  status: 'completed' | 'pending' | 'failed' | 'refunded';
  external_ref?: string | null;
  notes?: string | null;
  service?: DigitalService | null;
  wallet?: DigitalWallet;
  safe?: { id: number; name_ar?: string; name?: string; type?: string } | null;
  cashier?: { id: number; name: string };
  sales_invoice?: { id: number; invoice_no: string } | null;
  created_at: string;
  updated_at: string;
}

export interface DigitalWalletStats {
  total_wallets_count: number;
  total_balance: number;
  low_balance_wallets_count: number;
  today_transactions_count: number;
  today_total_collected: number;
  today_in_total?: number;
  today_out_total?: number;
  today_commission_earned: number;
}
