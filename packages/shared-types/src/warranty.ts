export type WarrantyCoverageType = 'full' | 'parts_only' | 'labor_only';
export type WarrantyStatus = 'active' | 'expired' | 'voided' | 'claimed';

export interface WarrantyPolicy {
  id: number;
  tenant_id: number;
  name: string;
  code?: string | null;
  duration_days: number;
  coverage_type: WarrantyCoverageType;
  terms_conditions?: string | null;
  is_active: boolean;
  warranties_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface ProductWarranty {
  id: number;
  tenant_id: number;
  warranty_policy_id?: number | null;
  product_id?: number | null;
  product_name?: string | null;
  serial_number: string;
  invoice_barcode?: string | null;
  sales_invoice_id?: number | null;
  maintenance_ticket_id?: number | null;
  customer_id?: number | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  start_date: string;
  end_date: string;
  status: WarrantyStatus;
  claims_count: number;
  terms?: string | null;
  notes?: string | null;
  policy?: WarrantyPolicy;
  product?: {
    id: number;
    name: string;
    barcode?: string;
  };
  ticket?: {
    id: number;
    ticket_number: string;
    status: string;
  };
  customer?: {
    id: number;
    name: string;
    phone_1?: string;
    phone?: string;
  };
  created_at?: string;
  updated_at?: string;
}

export interface WarrantyCheckResult {
  found: boolean;
  is_valid: boolean;
  status?: WarrantyStatus;
  days_remaining?: number;
  message: string;
  data?: ProductWarranty | Record<string, unknown> | null;
}
