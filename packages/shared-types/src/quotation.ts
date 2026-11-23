export type PriceQuotationStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'converted';

export interface PriceQuotationItem {
  id?: number;
  price_quotation_id?: number;
  product_id?: number | null;
  product_name: string;
  unit_name?: string | null;
  quantity: number;
  unit_price: number;
  discount_rate?: number;
  discount_amount?: number;
  tax_rate?: number;
  tax_amount?: number;
  subtotal?: number;
  total_amount?: number;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface PriceQuotation {
  id: number;
  tenant_id: number;
  quote_number: string;
  customer_id?: number | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  issue_date?: string | null;
  valid_until?: string | null;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  status: PriceQuotationStatus;
  converted_sales_invoice_id?: number | null;
  notes?: string | null;
  terms_conditions?: string | null;
  created_by?: number | null;
  items?: PriceQuotationItem[];
  customer?: {
    id: number;
    name: string;
    phone_1?: string;
    code?: string;
  } | null;
  converted_invoice?: {
    id: number;
    invoice_no: string;
    total_net: number;
  } | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreatePriceQuotationRequest {
  quote_number?: string;
  customer_id?: number | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  issue_date?: string;
  valid_until?: string;
  notes?: string;
  terms_conditions?: string;
  items: Array<{
    product_id?: number | null;
    product_name: string;
    unit_name?: string;
    quantity: number;
    unit_price: number;
    discount_rate?: number;
    tax_rate?: number;
    notes?: string;
  }>;
}

export interface ConvertQuotationResponse {
  success: boolean;
  message: string;
  data: {
    quotation_id: number;
    quote_number: string;
    sales_invoice_id: number;
    invoice_no: string;
    total_net: number;
  };
}
