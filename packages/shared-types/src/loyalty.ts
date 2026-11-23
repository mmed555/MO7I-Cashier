export type LoyaltyTransactionType = 'earn' | 'redeem' | 'adjust';

export interface LoyaltyPointRecord {
  id: number;
  tenant_id: number;
  customer_id: number;
  sales_invoice_id?: number | null;
  type: LoyaltyTransactionType;
  points_earned: number;
  points_redeemed: number;
  balance_after: number;
  amount_spent?: number | null;
  discount_received?: number | null;
  notes?: string | null;
  created_at?: string;
  invoice?: {
    id: number;
    invoice_no: string;
    total_net: number;
    created_at: string;
  } | null;
}

export interface LoyaltyBalanceResponse {
  success: boolean;
  customer_id: number;
  customer_name: string;
  loyalty_points: number;
  discount_value: number;
  spend_per_point: number;
  discount_per_point: number;
}

export interface EarnLoyaltyRequest {
  customer_id: number;
  amount_spent: number;
  sales_invoice_id?: number | null;
  notes?: string | null;
}

export interface RedeemLoyaltyRequest {
  customer_id: number;
  points: number;
  sales_invoice_id?: number | null;
  notes?: string | null;
}

export interface RedeemLoyaltyResponse {
  success: boolean;
  message: string;
  discount_amount: number;
  points_redeemed: number;
  remaining_balance: number;
  record?: LoyaltyPointRecord;
}

export interface AdjustLoyaltyRequest {
  customer_id: number;
  points_change: number;
  notes: string;
}
