export type CouponDiscountType = 'percentage' | 'fixed';

export interface Coupon {
  id: number;
  tenant_id: number;
  code: string;
  discount_type: CouponDiscountType;
  discount_value: number;
  min_spend: number;
  max_discount?: number | null;
  usage_limit?: number | null;
  times_used: number;
  expires_at?: string | null;
  is_active: boolean;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ValidateCouponRequest {
  code: string;
  subtotal: number;
}

export interface ValidateCouponResponse {
  success: boolean;
  valid: boolean;
  discount: number;
  code?: string;
  discount_type?: CouponDiscountType;
  discount_value?: number;
  message: string;
  coupon_id?: number;
}

export interface RedeemCouponRequest {
  code: string;
  subtotal?: number;
}
