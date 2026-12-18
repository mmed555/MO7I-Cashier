"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  CreditCard,
  MessageSquare,
  Settings,
  LogOut,
  Bell,
  Layers,
  ReceiptText,
  Activity,
  Shield,
  Palette,
  Sparkles,
  Image as ImageIcon,
  BookCheck,
} from "lucide-react";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
import {
  clearAuthSession,
  getStoredToken,
  setAuthInvalidHandler,
  setAuthSession,
} from "@/lib/api";
import { superAdminApi, type SuperAdminUser } from "@/lib/super-admin-api";
import {
  isSuperAdminNavActive,
  type SuperAdminNavLink,
} from "@/lib/super-admin-nav";

const PLATFORM_ROLE_LABELS: Record<string, { label: string; className: string }> = {
  owner: {
    label: "مالك المنصة (Owner)",
    className: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  support: {
    label: "دعم فني (Support)",
    className: "bg-sky-100 text-sky-800 border-sky-200",
  },
  billing: {
    label: "الفوترة والاشتراكات (Billing)",
    className: "bg-amber-100 text-amber-800 border-amber-200",
  },
};

const NAV_LINKS: Array<{
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
}> = [
  { href: "/super-admin", label: "الرئيسية والإحصائيات", icon: LayoutDashboard, exact: true },
  { href: "/super-admin/tenants", label: "إدارة المشتركين", icon: Users, exact: false },
  { href: "/super-admin/catalog", label: "الكتالوج العام والمراجعة", icon: BookCheck, exact: false },
  { href: "/super-admin/plans", label: "منشئ الباقات", icon: CreditCard, exact: false },
  { href: "/super-admin/billing", label: "الفوترة والاشتراكات", icon: ReceiptText, exact: false },
  { href: "/super-admin/health", label: "صحة النظام والسجلات", icon: Activity, exact: false },
  { href: "/super-admin/feedbacks", label: "مقترحات وشكاوى", icon: MessageSquare, exact: false },
  { href: "/super-admin/pages", label: "إدارة صفحات النظام", icon: Layers, exact: false },
  { href: "/super-admin/themes", label: "الثيمات والتصميم", icon: Palette, exact: false },
  {
    href: "/super-admin/settings",
    label: "إعدادات المنصة والمظهر",
    icon: Settings,
    exact: false,
  },
  {
    href: "/super-admin/settings/nova",
    label: "مزود نوفا AI",
    icon: Sparkles,
    exact: false,
  },
  {
    href: "/super-admin/settings/media-search",
    label: "بحث صور المنتجات",
    icon: ImageIcon,
    exact: false,
  },
];

const NAV_MATCH_LINKS: SuperAdminNavLink[] = NAV_LINKS.map(({ href, exact }) => ({ href, exact }));

export default function SuperAdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === "/super-admin/login";

  const [authorized, setAuthorized] = useState(false);
  const [currentUser, setCurrentUser] = useState<SuperAdminUser | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (isLoginPage) {
      setAuthorized(true);
      return;
    }

    let cancelled = false;

    const unregister = setAuthInvalidHandler(() => {
      if (!cancelled) {
        setAuthorized(false);
        setCurrentUser(null);
        router.replace("/super-admin/login");
      }
    });

    const verifySession = async () => {
      const token = getStoredToken();
      if (!token) {
        clearAuthSession();
        if (!cancelled) {
          setAuthorized(false);
          router.replace("/super-admin/login");
        }
        return;
      }

      try {
        const me = await superAdminApi.getMe();
        if (
          !me?.user ||
          me.user.user_type !== "super_admin" ||
          me.user.is_active === false
        ) {
          clearAuthSession();
          if (!cancelled) {
            setAuthorized(false);
            router.replace("/super-admin/login");
          }
          return;
        }

        setAuthSession(token, me.user as unknown as Record<string, unknown>, null);
        if (!cancelled) {
          setCurrentUser(me.user);
          setAuthorized(true);
        }
      } catch {
        clearAuthSession();
        if (!cancelled) {
          setAuthorized(false);
          router.replace("/super-admin/login");
        }
      }
    };

    setAuthorized(false);
    verifySession();

    return () => {
      cancelled = true;
      unregister();
    };
  }, [pathname, isLoginPage, router]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await superAdminApi.logout();
    } catch {
      // Proceed to clear local session even if backend token was already invalidated
    } finally {
      clearAuthSession();
      setCurrentUser(null);
      setAuthorized(false);
      setLoggingOut(false);
      router.replace("/super-admin/login");
    }
  };

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (!authorized) {
    return (
      <div
        className="min-h-screen flex items-center justify-center bg-[var(--bg-color,#f9fafb)]"
        dir="rtl"
      >
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-bold text-gray-500">جاري التحقق من الصلاحيات...</p>
        </div>
      </div>
    );
  }

  const platformRole = currentUser?.platform_role || null;
  const roleBadge = platformRole
    ? PLATFORM_ROLE_LABELS[platformRole] ?? {
        label: platformRole,
        className: "bg-slate-100 text-slate-700 border-slate-200",
      }
    : null;

  return (
    <div className="flex h-screen bg-[var(--bg-color,#f9fafb)] overflow-hidden" dir="rtl">
      {/* Sidebar */}
      <aside className="w-72 bg-surface border-l border-border flex flex-col h-full shadow-sm z-10 transition-all">
        <div className="p-5 border-b border-border flex items-center justify-center bg-[#0F4C3A] text-white">
          <MuqtarinLogo size={48} wordmarkVariant="light" layout="stacked" productName="MO7I-Cashier" />
        </div>
        <div className="p-5 bg-gray-50 border-b border-border flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center font-bold text-primary shadow-inner shrink-0">
            {currentUser?.name ? currentUser.name.slice(0, 2) : "SA"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-foreground truncate">
              {currentUser?.name || "المدير الخارق"}
            </p>
            <p className="text-xs text-[var(--success-color,#10b981)] font-bold mt-1 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[var(--success-color,#10b981)] animate-pulse" />
              متصل الآن ({currentUser?.user_type || "super_admin"})
            </p>
            {roleBadge && (
              <span
                className={`inline-flex items-center gap-1 mt-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${roleBadge.className}`}
              >
                <Shield className="w-3 h-3 shrink-0" />
                <span>{roleBadge.label}</span>
              </span>
            )}
          </div>
        </div>
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          {NAV_LINKS.map((item) => {
            const Icon = item.icon;
            const isActive = isSuperAdminNavActive(pathname, NAV_MATCH_LINKS, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`group flex items-center gap-3 px-4 py-3.5 rounded-[var(--radius)] font-bold transition-colors duration-200 ${
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "text-text-muted hover:bg-primary/10 hover:text-primary"
                }`}
              >
                <Icon className="w-5 h-5 group-hover:scale-110 transition-transform" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-border bg-gray-50">
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="group flex items-center justify-center gap-2 w-full bg-red-50 text-[var(--danger-color,#ef4444)] px-4 py-3.5 rounded-[var(--radius)] font-bold hover:bg-[var(--danger-color,#ef4444)] hover:text-white transition-all duration-300 cursor-pointer disabled:opacity-60"
          >
            <LogOut className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            <span>{loggingOut ? "جاري تسجيل الخروج..." : "تسجيل الخروج"}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-full relative overflow-hidden bg-[var(--bg-color,#f9fafb)]">
        {/* Navbar */}
        <header className="h-20 bg-surface border-b border-border flex items-center justify-between px-8 shadow-sm">
          <div className="font-bold text-xl text-foreground">
            إدارة النظام المركزية (SaaS Control)
          </div>
          <div className="flex items-center gap-6">
            {roleBadge && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${roleBadge.className}`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{roleBadge.label}</span>
              </span>
            )}
            <button
              type="button"
              className="relative p-2.5 text-text-muted hover:bg-gray-100 hover:text-primary rounded-full transition-colors"
            >
              <Bell className="w-6 h-6 animate-[wiggle_1s_ease-in-out_infinite]" />
              <span className="absolute top-2 right-2 w-2.5 h-2.5 bg-[var(--danger-color,#ef4444)] rounded-full border-2 border-white" />
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-6 scroll-smooth">
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
