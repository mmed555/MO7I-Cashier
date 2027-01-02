import type { ComponentType } from "react";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  ReceiptText,
  Truck,
  Wallet,
  Users,
  UserCheck,
  BarChart3,
  Settings,
  Sparkles,
  FolderTree,
  History,
  Printer,
  Calendar,
  CalendarClock,
  CalendarDays,
  FileCheck2,
  ArrowRightLeft,
  Plus,
  RotateCcw,
  Layers,
  Eye,
  Building2,
  Lock,
  Scale,
  BookOpen,
  ExternalLink,
  Tag,
  Ticket,
  Award,
  FileText,
  Warehouse,
  AlertTriangle,
  Wrench,
  ShieldCheck,
  ChefHat,
  Zap,
  MessageSquare,
  MessageSquarePlus,
  QrCode,
  Send,
  Coins,
  CreditCard,
  Palette,
  Clock,
  Inbox,
  ImagePlus,
  PackagePlus,
  BadgePercent,
  ClipboardList,
  Route,
  UserCog,
} from "lucide-react";
import { canAccessAdminPath, type AccessContext } from "./access-policy";

export type NavIcon = ComponentType<{ className?: string }>;

export interface AdminNavSubItem {
  title: string;
  url: string;
  icon: NavIcon;
  badge?: string;
  /** Additional path prefixes that should highlight this item (e.g. /admin/sales/returns/new). */
  matchPrefixes?: string[];
  exact?: boolean;
}

export interface AdminNavItem {
  title: string;
  url?: string;
  icon: NavIcon;
  badge?: string;
  exact?: boolean;
  matchPrefixes?: string[];
  items?: AdminNavSubItem[];
}

export interface AdminNavSection {
  id: string;
  groupTitle: string;
  items: AdminNavItem[];
}

export interface AdminHeaderMeta {
  title: string;
  section?: string;
  parentTitle?: string;
}

export const SIDEBAR_COOKIE_NAME = "sidebar:state";

/**
 * Parse the saved sidebar open/collapsed state from document.cookie.
 * Returns null when no cookie is present.
 */
export function parseSidebarCookie(cookieHeader: string | undefined | null): boolean | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [rawKey, rawVal] = part.trim().split("=");
    if (rawKey === SIDEBAR_COOKIE_NAME) {
      if (rawVal === "true") return true;
      if (rawVal === "false") return false;
    }
  }
  return null;
}

/**
 * Normalize Arabic and Latin text for forgiving sidebar search:
 * strips tashkeel/tatweel, unifies alef/ya/ta marbuta, and lowercases.
 */
export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizePath(pathname: string | null | undefined): string {
  if (!pathname) return "/";
  const clean = pathname.split("?")[0]?.split("#")[0] || "/";
  return clean.length > 1 && clean.endsWith("/") ? clean.slice(0, -1) : clean;
}

/**
 * Single source of truth for the Merchant Admin sidebar navigation.
 * Every URL appears at most once across the tree to avoid duplicate active highlights.
 */
export const ADMIN_NAV_SECTIONS: AdminNavSection[] = [
  {
    id: "quick-ops",
    groupTitle: "العمليات السريعة",
    items: [
      {
        title: "لوحة التحكم الرئيسية",
        url: "/admin",
        icon: LayoutDashboard,
        exact: true,
      },
      {
        title: "نقطة البيع (الكاشير)",
        url: "/admin/pos",
        icon: ShoppingCart,
      },
      {
        title: "شاشة المطبخ (KDS)",
        url: "/admin/kds",
        icon: ChefHat,
      },
      {
        title: "مساعد صقر الذكي",
        url: "/admin/nova",
        icon: Sparkles,
      },
    ],
  },
  {
    id: "catalog-inventory",
    groupTitle: "المخزون والأصناف",
    items: [
      {
        title: "إدارة المنتجات",
        icon: Package,
        url: "/admin/products",
        items: [
          { title: "دليل وقائمة الأصناف", url: "/admin/products", icon: Package, exact: true },
          { title: "إضافة صنف جديد", url: "/admin/products/new", icon: PackagePlus },
          { title: "الأقسام والتصنيفات", url: "/admin/products/categories", icon: FolderTree, matchPrefixes: ["/admin/categories"] },
          { title: "العلامات التجارية", url: "/admin/products/brands", icon: Tag },
          { title: "الباركود والموازين", url: "/admin/products/barcodes", icon: Printer },
          { title: "الكتالوج وقائمة الأسعار", url: "/admin/products/catalog", icon: BookOpen },
          { title: "رفع الصور بالجملة", url: "/admin/products/bulk-media", icon: ImagePlus },
          { title: "سجل حركة الصنف", url: "/admin/products/movement", icon: History },
          { title: "متابعة الصلاحيات", url: "/admin/products/expiries", icon: Calendar },
        ],
      },
      {
        title: "إدارة المخازن والجرد",
        icon: Boxes,
        url: "/admin/inventory",
        items: [
          { title: "نظرة عامة ومؤشرات", url: "/admin/inventory", icon: Boxes, exact: true },
          { title: "دليل وإدارة المخازن", url: "/admin/inventory/warehouses", icon: Warehouse },
          { title: "مصفوفة أرصدة المستودعات", url: "/admin/inventory/matrix", icon: Layers },
          { title: "التحويلات بين المخازن", url: "/admin/inventory/transfers", icon: ArrowRightLeft },
          { title: "الجرد الفعلي والتسويات", url: "/admin/inventory/audits", icon: FileCheck2 },
          { title: "الجرد الدوري (ABC)", url: "/admin/inventory/cycle-counts", icon: Clock },
          { title: "الدُفعات وتواريخ الصلاحية", url: "/admin/inventory/batches", icon: CalendarDays },
          { title: "سجل حركات المخزون", url: "/admin/inventory/ledger", icon: History },
          { title: "التالف والهوالك", url: "/admin/inventory/waste", icon: AlertTriangle },
        ],
      },
    ],
  },
  {
    id: "sales-finance",
    groupTitle: "المبيعات والمالية",
    items: [
      {
        title: "المبيعات والفواتير",
        icon: ReceiptText,
        url: "/admin/sales",
        items: [
          { title: "سجل فواتير المبيعات", url: "/admin/sales", icon: ReceiptText, exact: true },
          { title: "فاتورة مبيعات جديدة", url: "/admin/sales/invoices/new", icon: Plus },
          { title: "الخدمات الرقمية والشحن", url: "/admin/digital-services", icon: Zap },
          { title: "فواتير الوردية الحالية", url: "/admin/sales/shift-invoices", icon: Clock },
          { title: "الفواتير المعلقة", url: "/admin/sales/held-invoices", icon: Layers },
          { title: "فواتير المرتجعات", url: "/admin/sales/returns", icon: RotateCcw },
          { title: "شاشة فحص الأسعار", url: "/admin/sales/price-checker", icon: Eye },
        ],
      },
      {
        title: "المشتريات والموردون",
        icon: ClipboardList,
        url: "/admin/purchases",
        items: [
          { title: "نظرة عامة للمشتريات", url: "/admin/purchases", icon: ClipboardList, exact: true },
          { title: "تسجيل فاتورة شراء جديدة", url: "/admin/purchases/invoices/new", icon: Plus },
          { title: "سجل فواتير المشتريات", url: "/admin/purchases/invoices", icon: ReceiptText },
          { title: "مرتجعات الشراء للموردين", url: "/admin/purchases/returns", icon: RotateCcw },
          { title: "دليل وسجل الموردين", url: "/admin/suppliers", icon: Building2, exact: true },
          { title: "سندات صرف الموردين", url: "/admin/suppliers/payments", icon: Wallet },
        ],
      },
      {
        title: "التوصيل والمناديب",
        icon: Route,
        url: "/admin/delivery",
        items: [
          { title: "لوحة توجيه الطلبات", url: "/admin/delivery", icon: Truck, exact: true },
          { title: "سجل ودليل المناديب", url: "/admin/delivery/agents", icon: Users },
          { title: "تسويات عهد النقدية", url: "/admin/delivery/settlements", icon: Wallet },
          { title: "بوابة السائق الميداني", url: "/delivery/driver", icon: ExternalLink },
        ],
      },
      {
        title: "الخزينة والورديات",
        icon: Wallet,
        url: "/admin/treasury",
        items: [
          { title: "حسابات الخزائن والسيولة", url: "/admin/treasury", icon: Building2, exact: true },
          { title: "سجل المصروفات النثرية", url: "/admin/treasury/expenses", icon: ReceiptText },
          { title: "أمان الأدراج وطلبات الفكة", url: "/admin/treasury/drawer-security", icon: Lock },
          { title: "تسوية وإغلاق الوردية", url: "/admin/treasury/shift-closing", icon: Clock },
        ],
      },
      {
        title: "المحاسبة العامة",
        icon: Scale,
        url: "/admin/accounting/chart-of-accounts",
        matchPrefixes: ["/admin/accounting"],
        items: [
          { title: "دليل وشجرة الحسابات", url: "/admin/accounting/chart-of-accounts", icon: FolderTree },
          { title: "دفتر اليومية والقيود", url: "/admin/accounting/journal", icon: BookOpen },
          { title: "القوائم المالية الختامية", url: "/admin/accounting/statements", icon: Scale },
        ],
      },
    ],
  },
  {
    id: "marketing-service",
    groupTitle: "التسويق والخدمات",
    items: [
      {
        title: "العروض والخصومات",
        url: "/admin/promotions",
        icon: BadgePercent,
      },
      {
        title: "كوبونات الخصم",
        url: "/admin/coupons",
        icon: Ticket,
      },
      {
        title: "برنامج ولاء العملاء",
        url: "/admin/loyalty",
        icon: Award,
      },
      {
        title: "عروض الأسعار الرسمية",
        url: "/admin/quotations",
        icon: FileText,
      },
      {
        title: "مركز القوالب والإشعارات",
        url: "/admin/templates",
        matchPrefixes: [
          "/admin/notifications",
          "/admin/whatsapp/templates",
          "/admin/settings/invoice-templates",
        ],
        icon: Layers,
      },
      {
        title: "واتساب والتسويق الآلي",
        icon: MessageSquare,
        url: "/admin/whatsapp",
        items: [
          { title: "مركز الواتساب", url: "/admin/whatsapp", icon: MessageSquare, exact: true },
          { title: "صندوق المحادثات", url: "/admin/whatsapp/inbox", icon: Inbox },
          { title: "جلسات الربط والباركود", url: "/admin/whatsapp/settings", icon: QrCode },
          { title: "حملات البث الجماعي", url: "/admin/whatsapp/campaigns", icon: Send },
          { title: "سجل الإرسال والإحصائيات", url: "/admin/whatsapp/logs", icon: History },
        ],
      },
      {
        title: "الصيانة والضمان",
        icon: Wrench,
        url: "/admin/maintenance",
        items: [
          { title: "سجل تذاكر الصيانة", url: "/admin/maintenance", icon: Wrench, exact: true },
          { title: "استلام جهاز جديد", url: "/admin/maintenance/new", icon: Plus },
          { title: "إدارة وفحص الضمانات", url: "/admin/maintenance/warranty", icon: ShieldCheck },
        ],
      },
      {
        title: "ثيمات واجهة المتجر",
        url: "/admin/storefront/themes",
        icon: Palette,
      },
    ],
  },
  {
    id: "people-reports",
    groupTitle: "العملاء والموظفون والتقارير",
    items: [
      {
        title: "العملاء وحسابات الآجل",
        icon: Users,
        url: "/admin/customers",
        items: [
          { title: "دليل وقائمة العملاء", url: "/admin/customers", icon: Users, exact: true },
          { title: "إضافة عميل جديد", url: "/admin/customers/new", icon: Plus },
          { title: "المدفوعات والتحصيل الشهري", url: "/admin/customers/monthly-payments", icon: Calendar },
          { title: "تحليلات سلوك العملاء", url: "/admin/customers/analytics", icon: BarChart3 },
        ],
      },
      {
        title: "الموظفون والرواتب",
        icon: UserCheck,
        url: "/admin/employees",
        items: [
          { title: "دليل وقائمة الموظفين", url: "/admin/employees", icon: Users, exact: true },
          { title: "سجل الحضور والانصراف", url: "/admin/employees/attendance", icon: Clock },
          { title: "قوالب الورديات", url: "/admin/employees/shifts", icon: CalendarClock },
          { title: "الإجازات", url: "/admin/employees/leaves", icon: CalendarDays },
          { title: "مسيرات الرواتب الشهرية", url: "/admin/employees/payroll", icon: ReceiptText },
          { title: "السلف والمستحقات", url: "/admin/employees/advances", icon: Wallet },
        ],
      },
      {
        title: "التقارير والتحليلات",
        url: "/admin/reports",
        icon: BarChart3,
        items: [
          { title: "مركز التقارير", url: "/admin/reports", icon: BarChart3, exact: true },
          { title: "الأرباح والخسائر", url: "/admin/reports/pnl", icon: Coins },
          { title: "المبيعات والكاشيرية", url: "/admin/reports/sales", icon: ShoppingCart },
          { title: "المشتريات والموردين", url: "/admin/reports/purchases", icon: FileText },
          { title: "أداء الموردين", url: "/admin/reports/suppliers", icon: Building2 },
          { title: "المخزون ودوران الأصناف", url: "/admin/reports/inventory", icon: Package },
          { title: "حركات الخزائن والسيولة", url: "/admin/reports/treasury", icon: Wallet },
          { title: "أعمار ديون العملاء", url: "/admin/reports/customers", icon: Users },
          { title: "أداء الموظفين", url: "/admin/reports/employees", icon: UserCheck },
          { title: "فعالية العروض", url: "/admin/reports/promotions", icon: BadgePercent },
          { title: "أداء التوصيل والمناديب", url: "/admin/reports/couriers", icon: Truck },
        ],
      },
    ],
  },
  {
    id: "system-settings",
    groupTitle: "النظام والإعدادات",
    items: [
      {
        title: "الأدوار والصلاحيات",
        url: "/admin/settings/roles",
        matchPrefixes: ["/admin/settings/permissions"],
        icon: UserCog,
      },
      {
        title: "الاشتراك والفوترة",
        url: "/admin/subscription",
        matchPrefixes: ["/admin/settings/subscription"],
        icon: CreditCard,
      },
      {
        title: "البلاغات والاقتراحات",
        url: "/admin/feedback",
        icon: MessageSquarePlus,
      },
      {
        title: "إعدادات النظام والفرع",
        url: "/admin/settings",
        exact: true,
        icon: Settings,
      },
    ],
  },
];

export function filterAdminSectionsByRole(
  accessCtx: AccessContext,
  sections: AdminNavSection[] = ADMIN_NAV_SECTIONS,
): AdminNavSection[] {
  return sections
    .map((section) => ({
      ...section,
      items: section.items
        .map((item) => {
          if (item.items && item.items.length > 0) {
            const subItems = item.items.filter((sub) => canAccessAdminPath(sub.url, accessCtx));
            if (subItems.length === 0) return null;
            return {
              ...item,
              url: canAccessAdminPath(item.url, accessCtx) ? item.url : subItems[0].url,
              items: subItems,
            };
          }
          if (!canAccessAdminPath(item.url, accessCtx)) return null;
          return item;
        })
        .filter(Boolean) as AdminNavItem[],
    }))
    .filter((section) => section.items.length > 0);
}

/**
 * Filter sidebar sections using normalized Arabic/Latin matching.
 * - If a section title matches, keep all items inside it.
 * - If a parent title matches and no children match, keep all children (fixes empty-array truthy bug).
 * - If specific children match, keep only the matching children.
 */
export function filterAdminSectionsByQuery(
  sections: AdminNavSection[],
  rawQuery: string,
): AdminNavSection[] {
  const q = normalizeSearchText(rawQuery);
  if (!q) return sections;

  return sections
    .map((section) => {
      const sectionMatches = normalizeSearchText(section.groupTitle).includes(q);
      if (sectionMatches) {
        return section;
      }

      const items = section.items
        .map((item) => {
          const itemMatches = normalizeSearchText(item.title).includes(q);
          const matchingChildren = item.items?.filter((sub) =>
            normalizeSearchText(sub.title).includes(q),
          );

          if (matchingChildren && matchingChildren.length > 0) {
            return { ...item, items: matchingChildren };
          }
          if (itemMatches) {
            return item;
          }
          return null;
        })
        .filter(Boolean) as AdminNavItem[];

      return { ...section, items };
    })
    .filter((section) => section.items.length > 0);
}

interface CandidateMatch {
  url: string;
  section: string;
  parentTitle?: string;
  title: string;
  score: number;
}

function getPrefixScore(pathname: string, candidate: string, exact?: boolean): number {
  const target = normalizePath(candidate);
  if (pathname === target) {
    return target.length + 1000;
  }
  if (!exact && target !== "/admin" && target !== "/" && pathname.startsWith(`${target}/`)) {
    return target.length;
  }
  return -1;
}

function collectMatches(pathname: string, sections: AdminNavSection[]): CandidateMatch | null {
  const normalized = normalizePath(pathname);
  let best: CandidateMatch | null = null;

  for (const section of sections) {
    for (const item of section.items) {
      if (item.items && item.items.length > 0) {
        for (const sub of item.items) {
          const candidates = [
            { path: sub.url, exact: sub.exact },
            ...(sub.matchPrefixes?.map((p) => ({ path: p, exact: false })) ?? []),
          ];
          for (const cand of candidates) {
            const score = getPrefixScore(normalized, cand.path, cand.exact);
            if (score >= 0 && (!best || score > best.score)) {
              best = {
                url: sub.url,
                section: section.groupTitle,
                parentTitle: item.title,
                title: sub.title,
                score,
              };
            }
          }
        }
        // Fallback: if path belongs to a nested detail page under the group base (e.g. /admin/employees/42 or /admin/products/9/edit)
        if (item.url) {
          const baseCandidates = [item.url, ...(item.matchPrefixes ?? [])];
          for (const base of baseCandidates) {
            const score = getPrefixScore(normalized, base, false);
            if (score >= 0 && (!best || score > best.score)) {
              best = {
                url: item.items[0].url,
                section: section.groupTitle,
                parentTitle: item.title,
                title: item.title,
                score: Math.max(0, score - 0.5),
              };
            }
          }
        }
      } else if (item.url) {
        const candidates = [
          { path: item.url, exact: item.exact },
          ...(item.matchPrefixes?.map((p) => ({ path: p, exact: false })) ?? []),
        ];
        for (const cand of candidates) {
          const score = getPrefixScore(normalized, cand.path, cand.exact);
          if (score >= 0 && (!best || score > best.score)) {
            best = {
              url: item.url,
              section: section.groupTitle,
              title: item.title,
              score,
            };
          }
        }
      }
    }
  }

  return best;
}

/**
 * Returns the single best-matching sidebar nav URL for the given pathname.
 * Prevents duplicate highlights and supports nested detail pages (e.g. /admin/products/5/edit).
 */
export function resolveActiveAdminHref(
  pathname: string | null | undefined,
  sections: AdminNavSection[] = ADMIN_NAV_SECTIONS,
): string | null {
  if (!pathname) return null;
  return collectMatches(pathname, sections)?.url ?? null;
}

/**
 * Returns the page title and breadcrumb context for the Admin top header bar.
 */
export function resolveAdminHeaderMeta(
  pathname: string | null | undefined,
  sections: AdminNavSection[] = ADMIN_NAV_SECTIONS,
): AdminHeaderMeta {
  if (!pathname) {
    return { title: "لوحة التحكم" };
  }
  const match = collectMatches(pathname, sections);
  if (match) {
    return {
      title: match.title,
      section: match.section,
      parentTitle: match.parentTitle,
    };
  }
  return { title: "لوحة التحكم" };
}
