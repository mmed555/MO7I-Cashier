export interface InvoiceItem {
  id?: number;
  productId: number;
  productUnitId?: number | null;
  unitName?: string;
  conversionFactor?: number;
  productName: string;
  barcode: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
}

export type PaymentMethod = 'cash' | 'card' | 'wallet' | 'credit';

export interface SalesInvoice {
  id?: number;
  clientUuid: string;
  tenantId: number;
  invoiceNumber: string;
  cashierId: number;
  customerId?: number | null;
  shiftId: number;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  paidAmount: number;
  remainingAmount: number;
  paymentMethod: PaymentMethod;
  items: InvoiceItem[];
  isSynced: boolean;
  createdAt: string;
}
