export type PromotionType = 'percentage' | 'fixed_amount' | 'bogo' | 'bundle';

export interface PromotionRulesPayload {
  discount_percentage?: number;
  applicable_product_ids?: number[];
  discount_amount?: number;
  buy_product_id?: number;
  buy_quantity?: number;
  get_product_id?: number;
  get_quantity?: number;
  bundle_product_ids?: number[];
  bundle_price?: number;
  bundle_discount_amount?: number;
}

export interface Promotion {
  id: number;
  tenant_id: number;
  name: string;
  type: PromotionType;
  rules_payload?: PromotionRulesPayload | null;
  start_date?: string | null;
  end_date?: string | null;
  min_purchase_amount: number;
  is_active: boolean;
  priority: number;
  description?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface EvaluateCartItem {
  product_id: number;
  quantity: number;
  unit_price: number;
}

export interface EvaluatePromotionsRequest {
  items: EvaluateCartItem[];
  subtotal?: number;
}

export interface AppliedPromotionResult {
  applies: boolean;
  discount: number;
  reason: string;
  promotion_id: number;
  promotion_name: string;
  type: PromotionType;
}

export interface EvaluatePromotionsResponse {
  success: boolean;
  cart_subtotal: number;
  total_discount: number;
  final_total: number;
  applied_promotions: AppliedPromotionResult[];
}
