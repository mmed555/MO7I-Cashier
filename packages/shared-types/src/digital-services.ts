export interface DigitalWallet {
  id: number;
  tenant_id?: number | null;
  name: string;
  provider_code: string;
  current_balance: number | string;
  currency: string;
  account_number?: string | null;
  alert_threshold: number | string;
  is_active: boolean;
  notes?: string | null;
  services_count?: number;
  transactions_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface DigitalService {
  id: number;
  tenant_id?: number | null;
  wallet_id: number;
  name: string;
  code?: string | null;
  category: string;
  provider_name: string;
  commission_type: 'percentage' | 'fixed';
  commission_rate: number | string;
  customer_fee: number | string;
  min_amount: number | string;
  max_amount: number | string;
  fixed_amounts?: number[] | null;
  requires_inquiry: boolean;
  is_active: boolean;
  instructions?: string | null;
  wallet?: DigitalWallet;
  created_at?: string;
  updated_at?: string;
}

export interface DigitalServiceTransaction {
  id: number;
  tenant_id?: number | null;
  service_id: number;
  wallet_id: number;
  shift_id?: number | null;
  cashier_id?: number | null;
  transaction_ref: string;
  customer_identifier: string;
  customer_name?: string | null;
  service_amount: number | string;
  customer_charged: number | string;
  commission_earned: number | string;
  status: 'completed' | 'pending' | 'failed' | 'refunded';
  external_ref?: string | null;
  notes?: string | null;
  service?: DigitalService;
  wallet?: DigitalWallet;
  cashier?: { id: number; name: string };
  created_at: string;
  updated_at: string;
}

export interface DigitalWalletStats {
  total_wallets_count: number;
  total_balance: number;
  low_balance_wallets_count: number;
  today_transactions_count: number;
  today_total_collected: number;
  today_commission_earned: number;
}
