import type { Product } from './product';
import type { Warehouse } from './warehouse';

export type SupplierBalanceType = 'credit' | 'debit';
export type SupplierStatus = 'active' | 'inactive';

export interface Supplier {
  id: number;
  tenant_id?: number;
  code: string;
  name: string;
  phone?: string | null;
  address?: string | null;
  tax_number?: string | null;
  opening_balance: number;
  balance_type: SupplierBalanceType;
  current_balance: number;
  notes?: string | null;
  status: SupplierStatus;
  invoices_count?: number;
  payments_count?: number;
  returns_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface SupplierSummaryKPIs {
  total_payables: number; // عليا كام (دائن - credit liabilities)
  total_receivables: number; // ليا كام (مدين - debit prepayments/advances)
  net_balance: number; // صافي الرصيد = عليا - ليا
  active_suppliers_count: number;
  suppliers_with_balance_count: number;
}

export interface CreateSupplierDto {
  code?: string;
  name: string;
  phone?: string | null;
  address?: string | null;
  tax_number?: string | null;
  opening_balance?: number;
  balance_type?: SupplierBalanceType;
  notes?: string | null;
}

export interface UpdateSupplierDto {
  code?: string;
  name?: string;
  phone?: string | null;
  address?: string | null;
  tax_number?: string | null;
  notes?: string | null;
  status?: SupplierStatus;
}

export type PurchasePaymentStatus = 'paid' | 'partial' | 'credit';
export type SupplierPaymentMethod = 'cash' | 'bank_transfer' | 'check' | 'card';

export interface PurchaseInvoiceItem {
  id: number;
  purchase_invoice_id: number;
  product_id: number;
  unit_name: string;
  unit_factor: number;
  quantity: number;
  unit_price: number;
  subtotal: number;
  batch_number?: string | null;
  expiry_date?: string | null;
  landed_cost: number;
  product?: {
    id: number;
    name: string;
    barcode?: string;
    price?: number;
    selling_price?: number;
    purchase_price?: number;
    unit?: string;
    [key: string]: any;
  } | Product;
  created_at?: string;
  updated_at?: string;
}

export interface PurchaseInvoice {
  id: number;
  tenant_id?: number;
  invoice_number: string;
  supplier_id: number;
  warehouse_id: number;
  safe_id?: number | null;
  invoice_date: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  shipping_cost: number;
  total_amount: number;
  paid_amount: number;
  remaining_amount: number;
  payment_status: PurchasePaymentStatus;
  payment_method?: SupplierPaymentMethod | null;
  notes?: string | null;
  created_by?: number | null;
  supplier?: Supplier;
  warehouse?: Warehouse;
  safe?: {
    id: number;
    name: string;
    current_balance?: number;
  } | null;
  items?: PurchaseInvoiceItem[];
  creator?: {
    id: number;
    name: string;
  } | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreatePurchaseInvoiceItemDto {
  product_id: number;
  unit_name?: string;
  unit_factor?: number;
  quantity: number;
  unit_price: number;
  batch_number?: string | null;
  expiry_date?: string | null;
}

export interface MarginAlertItem {
  product_id: number;
  product_name: string;
  last_cost: number;
  new_cost: number;
  current_selling_price: number;
  current_wholesale_price?: number;
  suggested_selling_price: number;
  suggested_wholesale_price: number;
}

export interface CreatePurchaseInvoiceDto {
  invoice_number?: string;
  supplier_id: number;
  warehouse_id: number;
  safe_id?: number | null;
  invoice_date: string;
  discount_amount?: number;
  tax_amount?: number;
  shipping_cost?: number;
  paid_amount?: number;
  payment_method?: SupplierPaymentMethod;
  notes?: string | null;
  items: CreatePurchaseInvoiceItemDto[];
  price_updates?: Array<{
    product_id: number;
    selling_price?: number;
    wholesale_price?: number;
  }>;
}

export type PurchaseReturnRefundMethod = 'credit_balance' | 'safe_refund';

export interface PurchaseReturnItem {
  id: number;
  purchase_return_id: number;
  product_id: number;
  unit_name: string;
  unit_factor: number;
  quantity: number;
  unit_price: number;
  subtotal: number;
  batch_number?: string | null;
  product?: {
    id: number;
    name: string;
    barcode?: string;
    price?: number;
    selling_price?: number;
    purchase_price?: number;
    unit?: string;
    [key: string]: any;
  } | Product;
  created_at?: string;
  updated_at?: string;
}

export interface PurchaseReturn {
  id: number;
  tenant_id?: number;
  return_number: string;
  purchase_invoice_id?: number | null;
  supplier_id: number;
  warehouse_id: number;
  safe_id?: number | null;
  return_date: string;
  total_amount: number;
  refund_method: PurchaseReturnRefundMethod;
  refund_status: 'completed' | 'pending';
  notes?: string | null;
  created_by?: number | null;
  supplier?: Supplier;
  warehouse?: Warehouse;
  invoice?: PurchaseInvoice | null;
  safe?: {
    id: number;
    name: string;
  } | null;
  items?: PurchaseReturnItem[];
  created_at?: string;
  updated_at?: string;
}

export interface CreatePurchaseReturnItemDto {
  product_id: number;
  unit_name?: string;
  unit_factor?: number;
  quantity: number;
  unit_price: number;
  batch_number?: string | null;
}

export interface CreatePurchaseReturnDto {
  return_number?: string;
  purchase_invoice_id?: number | null;
  supplier_id: number;
  warehouse_id: number;
  safe_id?: number | null;
  return_date: string;
  refund_method: PurchaseReturnRefundMethod;
  notes?: string | null;
  items: CreatePurchaseReturnItemDto[];
}

export interface SupplierPayment {
  id: number;
  tenant_id?: number;
  payment_number: string;
  supplier_id: number;
  safe_id: number;
  amount: number;
  payment_method: SupplierPaymentMethod;
  payment_date: string;
  reference_number?: string | null;
  notes?: string | null;
  created_by?: number | null;
  supplier?: Supplier;
  safe?: {
    id: number;
    name: string;
    current_balance?: number;
  } | null;
  creator?: {
    id: number;
    name: string;
  } | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreateSupplierPaymentDto {
  payment_number?: string;
  supplier_id: number;
  safe_id: number;
  amount: number;
  payment_method?: SupplierPaymentMethod;
  payment_date: string;
  reference_number?: string | null;
  notes?: string | null;
}
