import type { Product, SalesInvoice, Tenant } from '@mo7i/shared-types';

export type AppMode = 'STOREFRONT' | 'MERCHANT_POS';

export interface MobileCartItem {
  product: Product;
  productUnitId?: number | null;
  unitName?: string;
  conversionFactor?: number;
  barcode?: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface MobileTenantContext {
  tenantId: number;
  tenantSlug: string;
  tenantName: string;
  currency: string;
}

export interface MobileAppState {
  mode: AppMode;
  tenant: MobileTenantContext;
  cart: MobileCartItem[];
  terminalId: string;
}
