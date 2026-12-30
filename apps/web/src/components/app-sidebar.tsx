"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MuqtarinMark } from "@/components/brand/MuqtarinLogo";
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
  ChevronDown,
  Sparkles,
  FolderTree,
  History,
  Printer,
  Calendar,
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
  Search,
  X,
  ExternalLink,
  LogOut,
  Store,
  Clock,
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
  QrCode,
  Send,
  Coins,
  CreditCard,
  Palette,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AUTH_CHANGED_EVENT, clearAuthSession } from "@/lib/api";
import { buildStorefrontSubdomainUrl } from "@/lib/round7-helpers";
import { usePermissions } from "@/lib/use-permissions";
import {
  canAccessAdminPath,
  canPreviewStorefront,
  getDefaultLandingRoute,
  resolveRoleLabel,
  type AuthUserLike,
} from "@/lib/access-policy";

interface NavSubItem {
  title: string;
  url: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

interface NavItem {
  title: string;
  url?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  items?: NavSubItem[];
}

interface NavSection {
  groupTitle: string;
  items: NavItem[];
}

function getUserInitials(name?: string | null): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "م ت";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0].charAt(0)} ${parts[1].charAt(0)}`;
}

const NAVIGATION_ITEMS: NavSection[] = [
  {
    groupTitle: "العمليات السريعة والذكاء الاصطناعي",
    items: [
      {
        title: "لوحة التحكم الرئيسية",
        url: "/admin",
        icon: LayoutDashboard,
      },
      {
        title: "مساعد صقر الذكي",
        url: "/admin/nova",
        icon: Sparkles,
      },
      {
        title: "نقطة البيع (الكاشير)",
        url: "/admin/pos",
        icon: ShoppingCart,
      },
    ],
  },
  {
    groupTitle: "المخزون والأصناف",
    items: [
      {
        title: "إدارة المنتجات",
        icon: Package,
        url: "/admin/products",
        items: [
          { title: "دليل وقائمة الأصناف", url: "/admin/products", icon: Package },
          { title: "إضافة صنف جديد", url: "/admin/products/new", icon: Sparkles },
          { title: "إدارة الأقسام والتصنيفات", url: "/admin/products/categories", icon: FolderTree },
          { title: "العلامات التجارية والشركات", url: "/admin/products/brands", icon: Tag },
          { title: "إدارة الباركود والموازين", url: "/admin/products/barcodes", icon: Printer },
          { title: "سجل حركة الصنف والتدقيق", url: "/admin/products/movement", icon: History },
          { title: "متابعة الصلاحيات والتشغيلات", url: "/admin/products/expiries", icon: Calendar },
        ],
      },
      {
        title: "إدارة المخازن والجرد",
        icon: Boxes,
        url: "/admin/inventory",
        items: [
          { title: "نظرة عامة ومؤشرات", url: "/admin/inventory", icon: Boxes },
          { title: "دليل وإدارة المخازن", url: "/admin/inventory/warehouses", icon: Warehouse },
          { title: "مصفوفة أرصدة المستودعات", url: "/admin/inventory/matrix", icon: Layers },
          { title: "التحويلات بين المخازن", url: "/admin/inventory/transfers", icon: ArrowRightLeft },
          { title: "الجرد الفعلي والتسويات", url: "/admin/inventory/audits", icon: FileCheck2 },
          { title: "الجرد الدوري (ABC)", url: "/admin/inventory/cycle-counts", icon: Clock },
          { title: "الدُفعات وتواريخ الصلاحية", url: "/admin/inventory/batches", icon: Calendar },
          { title: "سجل حركات المخزون الموحّد", url: "/admin/inventory/ledger", icon: History },
          { title: "التالف والهوالك", url: "/admin/inventory/waste", icon: AlertTriangle },
        ],
      },
    ],
  },
  {
    groupTitle: "المبيعات والمالية",
    items: [
      {
        title: "المبيعات ونقاط البيع",
        icon: ReceiptText,
        url: "/admin/sales",
        items: [
          { title: "شاشة الكاشير السريع", url: "/admin/pos", icon: ShoppingCart },
          { title: "شاشة المطبخ الذكية", url: "/admin/kds", icon: ChefHat },
          { title: "الخدمات الرقمية وشحن الرصيد", url: "/admin/digital-services", icon: Zap },
          { title: "سجل فواتير المبيعات", url: "/admin/sales", icon: ReceiptText },
          { title: "فاتورة مبيعات جديدة (إدارة)", url: "/admin/sales/invoices/new", icon: Plus },
          { title: "فواتير الوردية الحالية", url: "/admin/sales/shift-invoices", icon: Clock },
          { title: "إدارة الفواتير المعلقة", url: "/admin/sales/held-invoices", icon: Layers },
          { title: "فواتير المرتجعات", url: "/admin/sales/returns", icon: RotateCcw },
          { title: "شاشة فحص الأسعار", url: "/admin/sales/price-checker", icon: Eye },
        ],
      },
      {
        title: "التوصيل ومناديب الدليفري",
        icon: Truck,
        url: "/admin/delivery",
        items: [
          { title: "لوحة توجيه الطلبات", url: "/admin/delivery", icon: LayoutDashboard },
          { title: "سجل ودليل المناديب", url: "/admin/delivery/agents", icon: Users },
          { title: "تسويات عهد النقدية والخزائن", url: "/admin/delivery/settlements", icon: Wallet },
          { title: "بوابة السائق الميداني", url: "/delivery/driver", icon: ExternalLink },
        ],
      },
      {
        title: "المشتريات والموردين",
        icon: Truck,
        url: "/admin/purchases",
        items: [
          { title: "نظرة عامة ومؤشرات المشتريات", url: "/admin/purchases", icon: Truck },
          { title: "تسجيل فاتورة شراء جديدة", url: "/admin/purchases/invoices/new", icon: Plus },
          { title: "سجل فواتير المشتريات", url: "/admin/purchases/invoices", icon: ReceiptText },
          { title: "مرتجعات الشراء للموردين", url: "/admin/purchases/returns", icon: RotateCcw },
          { title: "دليل وسجل الموردين", url: "/admin/suppliers", icon: Building2 },
          { title: "سندات صرف دفعات الموردين", url: "/admin/suppliers/payments", icon: Wallet },
        ],
      },
      {
        title: "الخزينة والمالية والورديات",
        icon: Wallet,
        url: "/admin/treasury",
        items: [
          { title: "حسابات الخزائن والسيولة", url: "/admin/treasury", icon: Building2 },
          { title: "سجل المصروفات النثرية", url: "/admin/treasury/expenses", icon: ReceiptText },
          { title: "أمان الأدراج وطلبات الفكة", url: "/admin/treasury/drawer-security", icon: Lock },
          { title: "تسوية وإغلاق الوردية", url: "/admin/treasury/shift-closing", icon: Clock },
        ],
      },
      {
        title: "المحاسبة العامة والقوائم المالية",
        icon: Scale,
        url: "/admin/accounting/chart-of-accounts",
        items: [
          { title: "دليل وشجرة الحسابات", url: "/admin/accounting/chart-of-accounts", icon: FolderTree },
          { title: "دفتر اليومية وسجل القيود", url: "/admin/accounting/journal", icon: BookOpen },
          { title: "القوائم المالية الختامية", url: "/admin/accounting/statements", icon: Scale },
        ],
      },
    ],
  },
  {
    groupTitle: "العروض والتسويق والولاء",
    items: [
      {
        title: "العروض الترويجية والخصومات",
        url: "/admin/promotions",
        icon: Tag,
      },
      {
        title: "كوبونات وقسائم الخصم",
        url: "/admin/coupons",
        icon: Ticket,
      },
      {
        title: "برنامج ولاء العملاء (نقاط)",
        url: "/admin/loyalty",
        icon: Award,
      },
      {
        title: "عروض الأسعار الرسمية",
        url: "/admin/quotations",
        icon: FileText,
      },
      {
        title: "واتساب والتسويق الآلي",
        icon: MessageSquare,
        url: "/admin/whatsapp",
        items: [
          { title: "جلسات الربط والرمز المربع", url: "/admin/whatsapp/settings", icon: QrCode },
          { title: "حملات البث الجماعي", url: "/admin/whatsapp/campaigns", icon: Send },
          { title: "قوالب الرسائل الجاهزة", url: "/admin/whatsapp/templates", icon: FileText },
          { title: "سجل الإرسال والإحصائيات", url: "/admin/whatsapp/logs", icon: History },
        ],
      },
    ],
  },
  {
    groupTitle: "خدمات الصيانة والضمان",
    items: [
      {
        title: "الصيانة والورشة الفنية",
        icon: Wrench,
        url: "/admin/maintenance",
        items: [
          { title: "سجل تذاكر الصيانة", url: "/admin/maintenance", icon: Wrench },
          { title: "استلام جهاز جديد", url: "/admin/maintenance/new", icon: Plus },
          { title: "إدارة وفحص الضمانات", url: "/admin/maintenance/warranty", icon: ShieldCheck },
        ],
      },
    ],
  },
  {
    groupTitle: "واجهة المتجر",
    items: [
      {
        title: "ثيمات المتجر",
        icon: Store,
        url: "/admin/storefront/themes",
        items: [
          { title: "السوق والثيمات المثبتة", url: "/admin/storefront/themes", icon: Palette },
        ],
      },
    ],
  },
  {
    groupTitle: "الإدارة والتقارير",
    items: [
      {
        title: "إدارة العملاء وحسابات الآجل",
        icon: Users,
        url: "/admin/customers",
        items: [
          { title: "دليل وقائمة العملاء", url: "/admin/customers", icon: Users },
          { title: "إضافة عميل جديد", url: "/admin/customers/new", icon: Plus },
          { title: "المدفوعات الشهرية والتحصيل", url: "/admin/customers/monthly-payments", icon: Calendar },
          { title: "تحليلات وسلوك العملاء", url: "/admin/customers/analytics", icon: BarChart3 },
        ],
      },
      {
        title: "الموظفين والكاشيرية",
        icon: UserCheck,
        url: "/admin/employees",
        items: [
          { title: "دليل وقائمة الموظفين", url: "/admin/employees", icon: Users },
          { title: "سجل الحضور والانصراف", url: "/admin/employees/attendance", icon: Clock },
          { title: "قوالب الورديات", url: "/admin/employees/shifts", icon: Calendar },
          { title: "الإجازات", url: "/admin/employees/leaves", icon: Calendar },
          { title: "مسيرات الرواتب الشهرية", url: "/admin/employees/payroll", icon: ReceiptText },
          { title: "سلف ومستحقات الموظفين", url: "/admin/employees/advances", icon: Wallet },
        ],
      },
      {
        title: "التقارير والتحليلات الشاملة",
        url: "/admin/reports",
        icon: BarChart3,
        items: [
          { title: "قائمة الأرباح والخسائر", url: "/admin/reports/pnl", icon: Coins },
          { title: "تقرير المبيعات والكاشيرية", url: "/admin/reports/sales", icon: ShoppingCart },
          { title: "تقرير المشتريات والموردين", url: "/admin/reports/purchases", icon: FileText },
          { title: "المخزون وسرعة دوران الأصناف", url: "/admin/reports/inventory", icon: Package },
          { title: "حركات الخزائن والسيولة", url: "/admin/reports/treasury", icon: Wallet },
          { title: "أعمار ديون العملاء", url: "/admin/reports/customers", icon: Users },
          { title: "أداء التوصيل والمناديب", url: "/admin/reports/couriers", icon: Truck },
        ],
      },
      {
        title: "الأدوار ومصفوفة الصلاحيات",
        url: "/admin/settings/roles",
        icon: ShieldCheck,
      },
      {
        title: "الاشتراك والفوترة",
        url: "/admin/subscription",
        icon: CreditCard,
      },
      {
        title: "قوالب الفواتير والـ PDF",
        url: "/admin/settings/invoice-templates",
        icon: Printer,
      },
      {
        title: "إعدادات النظام والفرع",
        url: "/admin/settings",
        icon: Settings,
      },
    ],
  },
];

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname();
  const { state, isMobile, setOpen, setOpenMobile } = useSidebar();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedBranch, setSelectedBranch] = React.useState("الفرع الرئيسي");
  const isCollapsed = !isMobile && state === "collapsed";
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (isMobile) {
      setOpenMobile(false);
    }
  }, [pathname, isMobile, setOpenMobile]);
  const [currentUser, setCurrentUser] = React.useState<AuthUserLike | null>(null);
  const perms = usePermissions();
  const [storeName, setStoreName] = React.useState("متجري");
  const [storeSlug, setStoreSlug] = React.useState<string>("");

  React.useEffect(() => {
    const onOpenForTour = () => {
      if (isMobile) {
        setOpenMobile(true);
      } else {
        setOpen(true);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (isMobile) {
          setOpenMobile(true);
        } else {
          setOpen(true);
        }
        window.setTimeout(() => searchInputRef.current?.focus(), 60);
      }
    };
    window.addEventListener("casher:open-sidebar-for-tour", onOpenForTour);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("casher:open-sidebar-for-tour", onOpenForTour);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isMobile, setOpen, setOpenMobile]);

  React.useEffect(() => {
    let cancelled = false;
    const applyStoredUser = (user: AuthUserLike | null) => {
      if (cancelled) return;
      setCurrentUser(user);
      if (user?.tenant?.name) {
        setStoreName(user.tenant.name);
      }
      const slug =
        user?.tenant?.slug ||
        user?.tenant?.subdomain ||
        (user?.tenant_id ? String(user.tenant_id) : "");
      if (slug) {
        setStoreSlug(slug);
      }
    };

    const loadStoreName = async () => {
      try {
        const { API_BASE, getAuthHeaders, getStoredUser } = await import("@/lib/api");
        const cached = getStoredUser<AuthUserLike>();
        if (cached) {
          applyStoredUser(cached);
        }
        const res = await fetch(`${API_BASE}/store/settings`, { headers: getAuthHeaders() });
        if (!res.ok) return;
        const json = await res.json().catch(() => null);
        if (!cancelled && json?.data?.store_name) {
          setStoreName(json.data.store_name);
        }
        const apiSlug = json?.data?.slug || json?.data?.subdomain;
        if (!cancelled && apiSlug) {
          setStoreSlug(String(apiSlug));
        }
      } catch {
        // keep fallback
      }
    };
    loadStoreName();

    const onProfileChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ store_name?: string }>).detail;
      if (detail?.store_name) setStoreName(detail.store_name);
    };
    const onAuthChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ user?: AuthUserLike | null }>).detail;
      applyStoredUser(detail?.user ?? null);
    };
    window.addEventListener("casher:store-profile-changed", onProfileChanged);
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    return () => {
      cancelled = true;
      window.removeEventListener("casher:store-profile-changed", onProfileChanged);
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    };
  }, []);

  const handleLogout = () => {
    clearAuthSession();
    window.location.href = "/login";
  };

  const accessCtx = React.useMemo(
    () => ({
      user: currentUser,
      role: perms.role,
      permissions: perms.permissions,
      isFullAdmin: perms.isFullAdmin,
      permissionsLoaded: perms.loaded,
    }),
    [currentUser, perms.role, perms.permissions, perms.isFullAdmin, perms.loaded],
  );

  const roleLabel = resolveRoleLabel(currentUser, perms.role);
  const landingHref = getDefaultLandingRoute(accessCtx);
  const showStorePreview = canPreviewStorefront(accessCtx);

  const navigationForRole = React.useMemo(() => {
    return NAVIGATION_ITEMS.map((section) => ({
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
        .filter(Boolean) as NavItem[],
    })).filter((section) => section.items.length > 0);
  }, [accessCtx]);

  // Filter sections by search query
  const filteredSections = React.useMemo(() => {
    if (!searchQuery.trim()) return navigationForRole;
    const q = searchQuery.toLowerCase().trim();

    return navigationForRole.map((section) => {
      const items = section.items
        .map((item) => {
          const itemMatches = item.title.toLowerCase().includes(q);
          const filteredChildren = item.items?.filter((sub) =>
            sub.title.toLowerCase().includes(q)
          );

          if (itemMatches || (filteredChildren && filteredChildren.length > 0)) {
            return {
              ...item,
              items: filteredChildren || item.items,
            };
          }
          return null;
        })
        .filter(Boolean) as NavItem[];

      return {
        ...section,
        items,
      };
    }).filter((section) => section.items.length > 0);
  }, [navigationForRole, searchQuery]);

  return (
    <Sidebar dir="rtl" side="right" collapsible="icon" className="border-slate-200 bg-white shadow-xs" {...props}>
      {/* 1. Sticky Header */}
      <SidebarHeader>
        {/* Brand Bar */}
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild className="hover:bg-slate-50">
              <Link href={landingHref} className={`flex items-center ${isCollapsed ? "justify-center" : "gap-3"}`}>
                <div className="flex aspect-square size-10 items-center justify-center shrink-0 overflow-hidden rounded-xl ring-1 ring-[#4ADE80]/30 shadow-sm">
                  <MuqtarinMark size={40} className="rounded-xl" />
                </div>
                {!isCollapsed && (
                  <div className="grid flex-1 text-right text-xs leading-tight">
                    <span className="truncate font-black text-slate-900 text-sm">
                      {storeName}
                    </span>
                    <span className="truncate text-[10px] font-extrabold text-[var(--mq-pine,#0F4C3A)] flex items-center gap-1 mt-0.5">
                      <Sparkles className="size-2.5 text-[var(--mq-emerald,#22C55E)]" /> MUQTAREN Cashier
                    </span>
                  </div>
                )}
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>

        {/* Branch Selector (Hidden if collapsed) */}
        {!isCollapsed && (
          <div className="mt-1 px-1">
            <Select value={selectedBranch} onValueChange={setSelectedBranch}>
              <SelectTrigger
                icon={<Store className="size-3.5 text-primary shrink-0" />}
                className="h-8.5 bg-slate-50 border-slate-200 text-xs font-bold text-slate-800 rounded-xl hover:bg-slate-100/70"
              >
                <SelectValue placeholder="اختر الفرع" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="الفرع الرئيسي">الفرع الرئيسي</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Search Bar (Hidden if collapsed) */}
        {!isCollapsed && (
          <div className="relative mt-1 px-1" data-tour="sidebar-search">
            <Search className="size-3.5 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isMobile ? "بحث في القوائم..." : "بحث سريع (Ctrl+K)..."}
              className="h-10 sm:h-8.5 bg-slate-100/80 border-slate-200 text-base sm:text-xs font-bold text-slate-900 placeholder:text-slate-400 pr-8 pl-7 rounded-xl focus-visible:ring-primary focus-visible:bg-white"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded"
              >
                <X className="size-3" />
              </button>
            )}
          </div>
        )}
      </SidebarHeader>

      {/* 2. Scrollable Navigation Content */}
      <SidebarContent>
        {filteredSections.map((section, idx) => (
          <SidebarGroup key={section.groupTitle + idx}>
            {!isCollapsed ? (
              <SidebarGroupLabel>{section.groupTitle}</SidebarGroupLabel>
            ) : (
              idx > 0 && <div className="w-8 h-px bg-slate-200 my-1.5 mx-auto" />
            )}

            <SidebarGroupContent>
              <SidebarMenu>
                {section.items.map((item) => {
                  const ItemIcon = item.icon;
                  const hasChildren = item.items && item.items.length > 0;

                  // 1. Single Direct Link
                  if (!hasChildren) {
                    const isActive = pathname === item.url;
                    return (
                      <SidebarMenuItem key={item.title}>
                        <SidebarMenuButton
                          asChild
                          isActive={isActive}
                          tooltip={item.title}
                        >
                          <Link href={item.url!}>
                            <ItemIcon className={isActive ? "text-white" : "text-slate-500"} />
                            {!isCollapsed && <span>{item.title}</span>}
                          </Link>
                        </SidebarMenuButton>
                        {!isCollapsed && item.badge && (
                          <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>
                        )}
                      </SidebarMenuItem>
                    );
                  }

                  // 2. In Collapsed Icon Mode: Direct Link with Tooltip (Clean & Uncluttered)
                  if (isCollapsed) {
                    const isAnyChildActive = item.items!.some(
                      (sub) =>
                        pathname === sub.url ||
                        (sub.url !== "/admin/products" &&
                          sub.url !== "/admin/inventory" &&
                          pathname.startsWith(sub.url))
                    );

                    return (
                      <SidebarMenuItem key={item.title}>
                        <SidebarMenuButton
                          asChild
                          isActive={isAnyChildActive}
                          tooltip={item.title}
                        >
                          <Link href={item.url || item.items?.[0]?.url || "#"}>
                            <ItemIcon className={isAnyChildActive ? "text-white" : "text-slate-500"} />
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  }

                  // 3. In Expanded Mode: Collapsible Accordion with Submenus
                  const isAnyChildActive = item.items!.some(
                    (sub) =>
                      pathname === sub.url ||
                      (sub.url !== "/admin/products" &&
                        sub.url !== "/admin/inventory" &&
                        pathname.startsWith(sub.url))
                  );

                  return (
                    <Collapsible
                      key={item.title}
                      asChild
                      defaultOpen={isAnyChildActive || searchQuery.length > 0}
                      className="group/collapsible"
                    >
                      <SidebarMenuItem>
                        <CollapsibleTrigger asChild>
                          <SidebarMenuButton
                            tooltip={item.title}
                            className={
                              isAnyChildActive
                                ? "text-[#052E1C] font-extrabold bg-[#ECFDF5] border border-[#BBF7D0]/80"
                                : "text-slate-700 hover:bg-slate-100 hover:text-slate-900 font-bold"
                            }
                          >
                            <ItemIcon className={isAnyChildActive ? "text-[#0A3A2C]" : "text-slate-500"} />
                            <span>{item.title}</span>
                            <ChevronDown className="mr-auto size-3.5 text-slate-400 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-180 group-data-[state=open]/collapsible:text-[#0A3A2C]" />
                          </SidebarMenuButton>
                        </CollapsibleTrigger>

                        {item.badge && (
                          <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>
                        )}

                        <CollapsibleContent>
                          <SidebarMenuSub>
                            {item.items!.map((subItem) => {
                              const SubIcon = subItem.icon;
                              const isSubActive = pathname === subItem.url;

                              return (
                                <SidebarMenuSubItem key={subItem.title}>
                                  <SidebarMenuSubButton
                                    asChild
                                    isActive={isSubActive}
                                  >
                                    <Link href={subItem.url}>
                                      <SubIcon className={isSubActive ? "text-white" : "text-slate-400"} />
                                      <span>{subItem.title}</span>
                                    </Link>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              );
                            })}
                          </SidebarMenuSub>
                        </CollapsibleContent>
                      </SidebarMenuItem>
                    </Collapsible>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      {/* 3. Sticky Footer */}
      <SidebarFooter>
        <SidebarMenu>
          {/* Store Preview Link (Hidden if collapsed or unauthorized) */}
          {!isCollapsed && showStorePreview && (
            <SidebarMenuItem>
              <SidebarMenuButton asChild size="sm">
                {storeSlug && !/^\d+$/.test(storeSlug) ? (
                  <a
                    href={`${buildStorefrontSubdomainUrl(storeSlug)}/shop`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-600 hover:text-[#0A3A2C] hover:bg-slate-100 font-bold"
                  >
                    <ExternalLink className="size-3.5" />
                    <span>معاينة واجهة المتجر (وضع العرض)</span>
                  </a>
                ) : (
                  <Link
                    href={
                      storeSlug
                        ? `/?mode=storefront&tenant=${encodeURIComponent(storeSlug)}`
                        : "/?mode=storefront"
                    }
                    target="_blank"
                    className="text-slate-600 hover:text-[#0A3A2C] hover:bg-slate-100 font-bold"
                  >
                    <ExternalLink className="size-3.5" />
                    <span>معاينة واجهة المتجر (وضع العرض)</span>
                  </Link>
                )}
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}

          {/* User Profile Pill */}
          <SidebarMenuItem>
            {isCollapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="size-9 rounded-xl bg-gradient-to-tr from-[#0F4C3A] to-[#22C55E] text-white flex items-center justify-center font-bold text-xs ring-1 ring-[#22C55E]/30 shadow-2xs mx-auto cursor-pointer">
                    {getUserInitials(currentUser?.name)}
                  </div>
                </TooltipTrigger>
                <TooltipContent side="left" align="center" className="bg-slate-900 text-white border-slate-800 text-xs font-bold px-2.5 py-1.5 shadow-xl rounded-lg">
                  {currentUser?.name || roleLabel} ({roleLabel})
                </TooltipContent>
              </Tooltip>
            ) : (
              <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-200 shadow-2xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <div className="size-7 rounded-lg bg-gradient-to-tr from-[#0F4C3A] to-[#22C55E] text-white flex items-center justify-center font-bold text-xs ring-1 ring-[#22C55E]/20 shadow-2xs">
                      {getUserInitials(currentUser?.name)}
                    </div>
                    <span className="absolute -bottom-0.5 -right-0.5 size-2 bg-[#22C55E] border-2 border-white rounded-full" />
                  </div>
                  <div className="grid flex-1 text-right text-xs leading-tight">
                    <span className="truncate font-bold text-slate-900 text-xs">
                      {currentUser?.name || roleLabel}
                    </span>
                    <span className="truncate text-[10px] font-medium text-slate-500">
                      {roleLabel}
                    </span>
                  </div>
                </div>

                <button
                  onClick={handleLogout}
                  title="تسجيل الخروج"
                  className="text-slate-400 hover:text-rose-600 p-1.5 rounded-md hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <LogOut className="size-3.5" />
                </button>
              </div>
            )}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      {/* 4. Interactive Resize/Toggle Rail */}
      <SidebarRail />
    </Sidebar>
  );
}
