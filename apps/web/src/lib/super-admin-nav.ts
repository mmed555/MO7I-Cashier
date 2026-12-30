import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Users,
  CreditCard,
  MessageSquare,
  Settings,
  Layers,
  ReceiptText,
  Activity,
  Palette,
  Sparkles,
  Image as ImageIcon,
  BookCheck,
  Compass,
  Inbox,
} from "lucide-react";

export type SuperAdminNavLink = {
  href: string;
  exact?: boolean;
};

export type SuperAdminNavItem = SuperAdminNavLink & {
  label: string;
  icon: LucideIcon;
  /** Roles allowed to see this item. Empty/undefined = all platform staff */
  roles?: Array<"owner" | "support" | "billing">;
};

export type SuperAdminNavGroup = {
  id: string;
  label: string;
  items: SuperAdminNavItem[];
};

export const SUPER_ADMIN_NAV_GROUPS: SuperAdminNavGroup[] = [
  {
    id: "overview",
    label: "نظرة عامة",
    items: [
      {
        href: "/super-admin",
        label: "لوحة التحكم",
        icon: LayoutDashboard,
        exact: true,
      },
    ],
  },
  {
    id: "growth",
    label: "النمو",
    items: [
      { href: "/super-admin/tenants", label: "المشتركون", icon: Users },
      { href: "/super-admin/catalog", label: "الكتالوج العام", icon: BookCheck },
      {
        href: "/super-admin/plans",
        label: "الباقات",
        icon: CreditCard,
        roles: ["owner", "billing"],
      },
      {
        href: "/super-admin/billing",
        label: "الفوترة",
        icon: ReceiptText,
        roles: ["owner", "billing"],
      },
    ],
  },
  {
    id: "ops",
    label: "التشغيل",
    items: [
      { href: "/super-admin/health", label: "صحة النظام", icon: Activity },
      { href: "/super-admin/feedbacks", label: "المقترحات", icon: Inbox },
      { href: "/super-admin/pages", label: "صفحات النظام", icon: Layers },
      {
        href: "/super-admin/tours",
        label: "الجولات الإرشادية",
        icon: Compass,
        roles: ["owner", "support"],
      },
    ],
  },
  {
    id: "brand",
    label: "الهوية",
    items: [
      {
        href: "/super-admin/themes",
        label: "الثيمات",
        icon: Palette,
        roles: ["owner"],
      },
      {
        href: "/super-admin/settings",
        label: "إعدادات المنصة",
        icon: Settings,
        roles: ["owner"],
        exact: true,
      },
    ],
  },
  {
    id: "integrations",
    label: "التكاملات",
    items: [
      {
        href: "/super-admin/settings/nova",
        label: "صقر الذكي (AI)",
        icon: Sparkles,
        roles: ["owner"],
      },
      {
        href: "/super-admin/settings/media-search",
        label: "بحث الصور",
        icon: ImageIcon,
        roles: ["owner"],
      },
      {
        href: "/super-admin/whatsapp",
        label: "إدارة الواتساب",
        icon: MessageSquare,
        roles: ["owner", "support"],
      },
    ],
  },
];

export function flattenSuperAdminNav(
  groups: SuperAdminNavGroup[] = SUPER_ADMIN_NAV_GROUPS,
): SuperAdminNavItem[] {
  return groups.flatMap((group) => group.items);
}

export function filterNavGroupsForRole(
  role: string | null | undefined,
  groups: SuperAdminNavGroup[] = SUPER_ADMIN_NAV_GROUPS,
): SuperAdminNavGroup[] {
  const validRoles = new Set<"owner" | "support" | "billing">(["owner", "support", "billing"]);
  const candidate = typeof role === "string" ? role.trim().toLowerCase() : "";
  const normalized = validRoles.has(candidate as "owner" | "support" | "billing")
    ? (candidate as "owner" | "support" | "billing")
    : null;

  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (!item.roles || item.roles.length === 0) return true;
        if (!normalized) return false;
        return item.roles.includes(normalized);
      }),
    }))
    .filter((group) => group.items.length > 0);
}

/**
 * Pick the single most specific nav href that matches the current path.
 * Prevents broader items (e.g. billing) from staying active on sibling routes (e.g. themes).
 */
export function resolveSuperAdminActiveHref(
  pathname: string | null,
  links: SuperAdminNavLink[],
): string | null {
  if (!pathname) {
    return null;
  }

  const normalizedPath =
    pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;

  let best: { href: string; score: number } | null = null;

  for (const item of links) {
    const rawHref = item.href.split("#")[0] || item.href;
    const href =
      rawHref.length > 1 && rawHref.endsWith("/") ? rawHref.slice(0, -1) : rawHref;

    const matches = item.exact
      ? normalizedPath === href
      : normalizedPath === href || normalizedPath.startsWith(`${href}/`);

    if (!matches) {
      continue;
    }

    const score = item.exact ? href.length + 0.5 : href.length;
    if (!best || score > best.score) {
      best = { href: item.href, score };
    }
  }

  return best?.href ?? null;
}

export function isSuperAdminNavActive(
  pathname: string | null,
  links: SuperAdminNavLink[],
  href: string,
): boolean {
  return resolveSuperAdminActiveHref(pathname, links) === href;
}
