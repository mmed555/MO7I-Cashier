export const PLATFORM_ROOT_DOMAIN = "muqtaren.com";

export function buildStorefrontSubdomainUrl(slug?: string | null): string {
  const clean = (slug ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");
  const hostLabel = clean || "your-store";
  return `https://${hostLabel}.${PLATFORM_ROOT_DOMAIN}`;
}

export function buildStorefrontPreviewPath(slug?: string | null): string {
  const clean = (slug ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");
  if (!clean) {
    return "/?mode=storefront";
  }
  return `/?mode=storefront&tenant=${encodeURIComponent(clean)}`;
}

export function buildTenantHref(
  href: string,
  tenantSlug?: string | null,
  hasQueryTenant = false,
): string {
  const cleanSlug = (tenantSlug ?? "").trim();
  if (!hasQueryTenant || !cleanSlug) {
    return href;
  }

  const hashIdx = href.indexOf("#");
  const baseAndQuery = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
  const hash = hashIdx >= 0 ? href.slice(hashIdx) : "";

  const queryIdx = baseAndQuery.indexOf("?");
  const pathname = queryIdx >= 0 ? baseAndQuery.slice(0, queryIdx) : baseAndQuery;
  const search = queryIdx >= 0 ? baseAndQuery.slice(queryIdx + 1) : "";
  const params = new URLSearchParams(search);

  if (!params.get("tenant")) {
    params.set("tenant", cleanSlug);
  }

  const nextQuery = params.toString();
  return `${pathname}${nextQuery ? `?${nextQuery}` : ""}${hash}`;
}

export type ExpenseSafeCandidate = {
  id: number | string;
  type?: string | null;
  status?: string | null;
  current_balance?: number | string | null;
};

export function selectDefaultExpenseSafeId(safes: ExpenseSafeCandidate[]): string {
  if (!Array.isArray(safes) || safes.length === 0) {
    return "";
  }

  const activeSafes = safes.filter((s) => !s.status || s.status === "active");
  const pool = activeSafes.length > 0 ? activeSafes : safes;

  const balanceOf = (safe: ExpenseSafeCandidate): number => {
    const num = Number(safe.current_balance ?? 0);
    return Number.isFinite(num) ? num : 0;
  };

  // Prefer active pos_drawer with positive balance first
  const positiveDrawer = pool.find(
    (s) => s.type === "pos_drawer" && balanceOf(s) > 0,
  );
  if (positiveDrawer) {
    return String(positiveDrawer.id);
  }

  // Fallback to any active safe with positive balance
  const positiveAny = pool.find((s) => balanceOf(s) > 0);
  if (positiveAny) {
    return String(positiveAny.id);
  }

  // Fallback to pos_drawer even with zero balance, then first active safe
  const anyDrawer = pool.find((s) => s.type === "pos_drawer");
  return String((anyDrawer ?? pool[0]).id);
}

type SettingsPayload = {
  data?: {
    store_name?: string | null;
    name?: string | null;
  } | null;
} | null | undefined;

export function resolveStoreNameFromSettings(
  payload: SettingsPayload,
  fallback = "",
): string {
  const name = payload?.data?.store_name || payload?.data?.name || fallback;
  return String(name || "").trim();
}

const BUSINESS_TYPE_AR_MAP: Record<string, string> = {
  general: "متجر عام",
  supermarket: "سوبر ماركت وبقالة",
  pharmacy: "صيدلية ومستلزمات طبية",
  restaurant: "مطعم / كافيه",
  cafe: "كافيه ومشروبات",
  electronics: "إلكترونيات وهواتف وصيانة",
  clothing: "ملابس وأزياء وأحذية",
  fashion: "ملابس وأزياء",
  bakery: "مخبز وحلويات",
  cosmetics: "عطور ومستحضرات تجميل",
  services: "خدمات عامة",
  retail: "تجارة تجزئة",
  wholesale: "تجارة جملة",
};

export function formatBusinessTypeAr(businessType?: string | null): string {
  const raw = (businessType ?? "").trim();
  if (!raw) {
    return "";
  }
  const key = raw.toLowerCase();
  return BUSINESS_TYPE_AR_MAP[key] ?? raw;
}
