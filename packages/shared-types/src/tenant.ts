export interface TenantPlan {
  id: number;
  name: string;
  slug: string;
  maxUsers: number;
  maxProducts: number;
  maxInvoicesPerMonth: number;
  maxBranches: number;
  allowNovaAi: boolean;
  allowWhatsapp: boolean;
  allowCustomDomain: boolean;
  priceMonthly: number;
  priceYearly: number;
}

export interface Tenant {
  id: number;
  name: string;
  slug: string;
  domain?: string | null;
  ownerName: string;
  email: string;
  phone: string;
  currency: string;
  isActive: boolean;
  planId: number;
  plan?: TenantPlan;
  subscriptionExpiresAt?: string | null;
  gracePeriodExpiresAt?: string | null;
  themeSettings?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}
