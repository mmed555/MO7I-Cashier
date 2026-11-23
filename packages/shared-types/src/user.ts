export type UserRole = 'super_admin' | 'tenant_owner' | 'manager' | 'cashier' | 'accountant' | 'delivery' | 'customer';

export interface User {
  id: number;
  tenantId?: number | null;
  name: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  isActive: boolean;
  avatarUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSession {
  user: User;
  token: string;
  tenant?: import('./tenant').Tenant | null;
}
