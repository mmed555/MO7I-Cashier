export interface AuthRoleLike {
  id?: number;
  name_ar?: string | null;
  name_en?: string | null;
  is_active?: boolean;
}

export interface AuthUserLike {
  id?: number | string | null;
  name?: string | null;
  user_type?: string | null;
  role_id?: number | string | null;
  role?: AuthRoleLike | null;
  tenant_id?: number | string | null;
  tenant?: {
    name?: string | null;
    slug?: string | null;
    subdomain?: string | null;
    onboarding_completed_at?: string | null;
  } | null;
}

export interface AccessContext {
  user?: AuthUserLike | null;
  role?: AuthRoleLike | null;
  permissions?: Record<string, boolean>;
  isFullAdmin?: boolean;
  permissionsLoaded?: boolean;
}

const FULL_ADMIN_USER_TYPES = new Set(["super_admin", "owner", "admin", "tenant_admin"]);
const MANAGEMENT_USER_TYPES = new Set(["super_admin", "owner", "admin", "tenant_admin", "manager", "accountant"]);
const RESTRICTED_USER_TYPES = new Set(["cashier", "driver", "courier", "tenant_user", "staff"]);
const RESTRICTED_ROLE_NAMES = new Set(["cashier", "driver", "courier"]);
const FULL_ADMIN_ROLE_NAMES = new Set(["super admin", "store admin"]);
const MANAGEMENT_ROLE_NAMES = new Set(["super admin", "store admin", "manager", "supervisor", "accountant"]);

function normalizeType(value?: string | null): string {
  return String(value ?? "").trim().toLowerCase();
}

function resolveEffectiveRole(ctx: AccessContext): AuthRoleLike | null {
  return ctx.role ?? ctx.user?.role ?? null;
}

export function isFullStoreAdmin(ctx: AccessContext): boolean {
  if (ctx.isFullAdmin) return true;
  const userType = normalizeType(ctx.user?.user_type);
  if (userType === "super_admin") return true;

  const role = resolveEffectiveRole(ctx);
  const roleNameEn = normalizeType(role?.name_en);
  if (roleNameEn && FULL_ADMIN_ROLE_NAMES.has(roleNameEn)) {
    return role?.is_active !== false;
  }

  // If the user has an explicit non-admin role assigned, never grant full-admin bypass.
  if (ctx.user?.role_id !== undefined && ctx.user?.role_id !== null && ctx.user?.role_id !== "") {
    return false;
  }

  return FULL_ADMIN_USER_TYPES.has(userType);
}

export function isDriverOnly(ctx: AccessContext): boolean {
  if (isFullStoreAdmin(ctx)) return false;
  const userType = normalizeType(ctx.user?.user_type);
  const roleNameEn = normalizeType(resolveEffectiveRole(ctx)?.name_en);
  return (
    userType === "driver" ||
    userType === "courier" ||
    roleNameEn === "driver" ||
    roleNameEn === "courier"
  );
}

export function isAccountantRole(ctx: AccessContext): boolean {
  if (isFullStoreAdmin(ctx)) return false;
  const userType = normalizeType(ctx.user?.user_type);
  const roleNameEn = normalizeType(resolveEffectiveRole(ctx)?.name_en);
  return userType === "accountant" || roleNameEn === "accountant";
}

export function isManagerLike(ctx: AccessContext): boolean {
  if (isFullStoreAdmin(ctx)) return true;

  const role = resolveEffectiveRole(ctx);
  const roleNameEn = normalizeType(role?.name_en);
  if (role) {
    if (role.is_active === false) return false;
    if (RESTRICTED_ROLE_NAMES.has(roleNameEn)) return false;
    if (MANAGEMENT_ROLE_NAMES.has(roleNameEn)) return true;
  }

  const userType = normalizeType(ctx.user?.user_type);
  if (RESTRICTED_USER_TYPES.has(userType)) return false;
  return MANAGEMENT_USER_TYPES.has(userType);
}

export function isRestrictedOperator(ctx: AccessContext): boolean {
  return !isManagerLike(ctx);
}

export function resolveRoleLabel(user?: AuthUserLike | null, roleOverride?: AuthRoleLike | null): string {
  const role = roleOverride ?? user?.role ?? null;
  if (role?.name_ar && role.name_ar.trim() !== "") {
    return role.name_ar.trim();
  }

  const userType = normalizeType(user?.user_type);
  switch (userType) {
    case "super_admin":
      return "مدير المنصة";
    case "owner":
      return "مالك المتجر";
    case "admin":
    case "tenant_admin":
      return "مدير المتجر";
    case "manager":
      return "مشرف الوردية";
    case "accountant":
      return "محاسب مالي";
    case "cashier":
      return "كاشير مبيعات";
    case "driver":
    case "courier":
      return "مندوب توصيل";
    case "tenant_user":
    case "staff":
      return "مستخدم محدود";
    default:
      return "موظف";
  }
}

export function hasPerm(ctx: AccessContext, actionCode: string): boolean {
  if (isFullStoreAdmin(ctx)) return true;
  if (!ctx.permissions) return false;
  return Boolean(ctx.permissions[actionCode]);
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * Single source of truth for whether the authenticated user may see/open a given route.
 * Used identically by AppSidebar navigation filtering and AdminLayout route guarding.
 */
export function canAccessAdminPath(rawPath: string | undefined, ctx: AccessContext): boolean {
  if (!rawPath) return true;
  const pathname = rawPath.split("?")[0] || "/";

  // Non-admin external portal links (e.g. driver portal)
  if (matchesPrefix(pathname, "/delivery/driver")) {
    return isDriverOnly(ctx) || isManagerLike(ctx);
  }

  if (isFullStoreAdmin(ctx)) return true;

  // Root dashboard: managers, accountants, or users with financial reports permission
  if (pathname === "/admin") {
    return isManagerLike(ctx) || hasPerm(ctx, "reports_view_financial");
  }

  // POS screen: open to operational staff (cashiers, supervisors, admins), closed to driver-only
  if (matchesPrefix(pathname, "/admin/pos")) {
    return !isDriverOnly(ctx);
  }

  // Back-office manual invoice creation: restricted from basic cashiers
  if (matchesPrefix(pathname, "/admin/sales/invoices/new")) {
    return (
      hasPerm(ctx, "sales_create_invoice") ||
      hasPerm(ctx, "edit_completed_invoice") ||
      (isManagerLike(ctx) && !ctx.permissionsLoaded)
    );
  }

  // Sales returns screen
  if (matchesPrefix(pathname, "/admin/sales/returns")) {
    return (
      hasPerm(ctx, "sales_process_return") ||
      (!isDriverOnly(ctx) && !ctx.permissionsLoaded)
    );
  }

  // Operational sales views (current shift, held, price checker, sales log)
  if (matchesPrefix(pathname, "/admin/sales")) {
    return !isDriverOnly(ctx);
  }

  // HR & Payroll (strictly granular permission driven)
  if (
    matchesPrefix(pathname, "/admin/employees/attendance") ||
    matchesPrefix(pathname, "/admin/employees/shifts") ||
    matchesPrefix(pathname, "/admin/employees/leaves")
  ) {
    return hasPerm(ctx, "hr_manage_attendance");
  }
  if (matchesPrefix(pathname, "/admin/employees/advances")) {
    return hasPerm(ctx, "hr_manage_advances");
  }
  if (matchesPrefix(pathname, "/admin/employees/payroll")) {
    return hasPerm(ctx, "hr_manage_payroll");
  }
  if (matchesPrefix(pathname, "/admin/employees")) {
    return hasPerm(ctx, "hr_manage_employees");
  }

  // Roles & RBAC settings
  if (
    matchesPrefix(pathname, "/admin/settings/roles") ||
    matchesPrefix(pathname, "/admin/settings/permissions")
  ) {
    return hasPerm(ctx, "settings_manage_roles");
  }

  // Storefront themes
  if (matchesPrefix(pathname, "/admin/storefront/themes")) {
    return hasPerm(ctx, "storefront.themes");
  }

  // Financial Reports
  if (matchesPrefix(pathname, "/admin/reports")) {
    return hasPerm(ctx, "reports_view_financial");
  }

  // Granular Inventory sub-routes
  if (matchesPrefix(pathname, "/admin/inventory/transfers")) {
    return (
      hasPerm(ctx, "inventory_create_transfer") ||
      hasPerm(ctx, "inventory_approve_transfer") ||
      (isManagerLike(ctx) && !ctx.permissionsLoaded)
    );
  }
  if (matchesPrefix(pathname, "/admin/inventory/audits") || matchesPrefix(pathname, "/admin/inventory/cycle-counts")) {
    return (
      hasPerm(ctx, "inventory_create_audit") ||
      hasPerm(ctx, "inventory_approve_audit") ||
      hasPerm(ctx, "inventory_manage_batches") ||
      (isManagerLike(ctx) && !ctx.permissionsLoaded)
    );
  }
  if (matchesPrefix(pathname, "/admin/inventory/waste")) {
    return hasPerm(ctx, "inventory_record_waste") || (isManagerLike(ctx) && !ctx.permissionsLoaded);
  }
  if (matchesPrefix(pathname, "/admin/inventory/batches")) {
    return hasPerm(ctx, "inventory_manage_batches") || (isManagerLike(ctx) && !ctx.permissionsLoaded);
  }

  // Subscription & General System Settings
  if (matchesPrefix(pathname, "/admin/subscription") || matchesPrefix(pathname, "/admin/settings")) {
    return hasPerm(ctx, "settings_general");
  }

  // ProductFeedback submission & tracking: available to all authenticated store users
  if (matchesPrefix(pathname, "/admin/feedback")) {
    return true;
  }

  // Accounting
  if (matchesPrefix(pathname, "/admin/accounting")) {
    return (
      hasPerm(ctx, "accounting_view") ||
      hasPerm(ctx, "accounting_post") ||
      (isManagerLike(ctx) && !ctx.permissionsLoaded)
    );
  }

  // Treasury
  if (matchesPrefix(pathname, "/admin/treasury")) {
    return hasPerm(ctx, "treasury_manage") || (isManagerLike(ctx) && !ctx.permissionsLoaded);
  }

  // Purchases & Suppliers
  if (matchesPrefix(pathname, "/admin/purchases") || matchesPrefix(pathname, "/admin/suppliers")) {
    return hasPerm(ctx, "purchases_manage") || (isManagerLike(ctx) && !ctx.permissionsLoaded);
  }

  // Customers (back-office directory & analytics)
  if (matchesPrefix(pathname, "/admin/customers")) {
    return hasPerm(ctx, "customers_manage") || (isManagerLike(ctx) && !ctx.permissionsLoaded);
  }

  // Delivery management
  if (matchesPrefix(pathname, "/admin/delivery")) {
    return hasPerm(ctx, "delivery_manage") || (isManagerLike(ctx) && !ctx.permissionsLoaded);
  }

  // Promotions, Coupons, Loyalty, Quotations
  if (
    matchesPrefix(pathname, "/admin/promotions") ||
    matchesPrefix(pathname, "/admin/coupons") ||
    matchesPrefix(pathname, "/admin/loyalty") ||
    matchesPrefix(pathname, "/admin/quotations")
  ) {
    return hasPerm(ctx, "marketing_manage") || (isManagerLike(ctx) && !ctx.permissionsLoaded);
  }

  // Maintenance & Warranties
  if (matchesPrefix(pathname, "/admin/maintenance")) {
    return hasPerm(ctx, "maintenance_manage") || (isManagerLike(ctx) && !ctx.permissionsLoaded);
  }

  // KDS (default allowed for Cashier via kds_manage)
  if (matchesPrefix(pathname, "/admin/kds")) {
    return hasPerm(ctx, "kds_manage") || (!isDriverOnly(ctx) && !ctx.permissionsLoaded);
  }

  // Digital Services & Wallets
  if (matchesPrefix(pathname, "/admin/digital-services")) {
    return hasPerm(ctx, "digital_services_manage") || (isManagerLike(ctx) && !ctx.permissionsLoaded);
  }

  // Remaining back-office modules: fail-closed for cashiers, drivers, tenant_user, and unknown paths
  const backOfficePrefixes = [
    "/admin/products",
    "/admin/categories",
    "/admin/inventory",
    "/admin/whatsapp",
    "/admin/nova",
    "/admin/storefront",
  ];

  if (backOfficePrefixes.some((prefix) => matchesPrefix(pathname, prefix))) {
    return isManagerLike(ctx);
  }

  // Default fail-closed for any unknown /admin/* route
  if (pathname.startsWith("/admin/")) {
    return isManagerLike(ctx);
  }

  return true;
}

export function canUseAssistant(ctx: AccessContext): boolean {
  return isManagerLike(ctx);
}

export function canPreviewStorefront(ctx: AccessContext): boolean {
  return isFullStoreAdmin(ctx) || hasPerm(ctx, "storefront.themes") || isManagerLike(ctx);
}

export function getDefaultLandingRoute(ctx: AccessContext): string {
  const userType = normalizeType(ctx.user?.user_type);
  if (userType === "super_admin") return "/super-admin";
  if (isDriverOnly(ctx)) return "/delivery/driver";
  if (isManagerLike(ctx) || hasPerm(ctx, "reports_view_financial")) return "/admin";
  if (hasPerm(ctx, "hr_manage_employees")) return "/admin/employees";
  if (hasPerm(ctx, "hr_manage_attendance")) return "/admin/employees/attendance";
  if (hasPerm(ctx, "hr_manage_advances")) return "/admin/employees/advances";
  if (hasPerm(ctx, "hr_manage_payroll")) return "/admin/employees/payroll";
  if (hasPerm(ctx, "settings_manage_roles")) return "/admin/settings/roles";
  return "/admin/pos";
}

export function canBypassOnboarding(user?: AuthUserLike | null): boolean {
  const userType = normalizeType(user?.user_type);
  return userType === "super_admin" || RESTRICTED_USER_TYPES.has(userType);
}
