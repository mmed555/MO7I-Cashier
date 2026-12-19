"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, LogOut, Shield } from "lucide-react";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
import {
  clearAuthSession,
  getStoredToken,
  setAuthInvalidHandler,
  setAuthSession,
} from "@/lib/api";
import { superAdminApi, type SuperAdminUser } from "@/lib/super-admin-api";
import {
  filterNavGroupsForRole,
  flattenSuperAdminNav,
  isSuperAdminNavActive,
  type SuperAdminNavLink,
} from "@/lib/super-admin-nav";

const PLATFORM_ROLE_LABELS: Record<string, { label: string; className: string }> = {
  owner: {
    label: "مالك المنصة",
    className:
      "bg-[var(--mq-emerald,#22C55E)]/15 text-[var(--mq-pine,#0F4C3A)] border-[var(--mq-emerald,#22C55E)]/30",
  },
  support: {
    label: "دعم فني",
    className: "bg-sky-50 text-sky-800 border-sky-200",
  },
  billing: {
    label: "فوترة",
    className: "bg-amber-50 text-amber-900 border-amber-200",
  },
};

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
      // Clear local session even if backend token was already invalidated
    } finally {
      clearAuthSession();
      setCurrentUser(null);
      setAuthorized(false);
      setLoggingOut(false);
      router.replace("/super-admin/login");
    }
  };

  const platformRole = currentUser?.platform_role || null;
  const navGroups = useMemo(
    () => filterNavGroupsForRole(platformRole),
    [platformRole],
  );
  const navMatchLinks: SuperAdminNavLink[] = useMemo(
    () =>
      flattenSuperAdminNav(navGroups).map(({ href, exact }) => ({
        href,
        exact,
      })),
    [navGroups],
  );

  const roleBadge = platformRole
    ? PLATFORM_ROLE_LABELS[platformRole] ?? {
        label: platformRole,
        className: "bg-slate-100 text-slate-700 border-slate-200",
      }
    : null;

  const activeHref = useMemo(
    () =>
      flattenSuperAdminNav(navGroups).find((item) =>
        isSuperAdminNavActive(pathname, navMatchLinks, item.href),
      )?.href ?? null,
    [navGroups, navMatchLinks, pathname],
  );

  const pageTitle =
    flattenSuperAdminNav(navGroups).find((item) => item.href === activeHref)?.label ||
    "لوحة التحكم المركزية";

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (!authorized) {
    return (
      <div
        className="min-h-screen flex items-center justify-center bg-[var(--mq-canvas,#F8FAFC)]"
        dir="rtl"
      >
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-[var(--mq-pine,#0F4C3A)] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-bold text-[var(--mq-text-muted,#4B5563)]">
            جاري التحقق من الصلاحيات...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex h-screen bg-[var(--mq-canvas,#F8FAFC)] text-[var(--mq-text,#1F2937)] overflow-hidden"
      dir="rtl"
    >
      <aside className="w-72 bg-white border-e border-[var(--mq-pine,#0F4C3A)]/10 flex flex-col h-full z-10">
        <div className="p-5 border-b border-white/10 bg-[var(--mq-pine,#0F4C3A)] text-white">
          <MuqtarinLogo
            size={44}
            wordmarkVariant="light"
            layout="stacked"
            productName="MUQTAREN Cashier"
          />
          <p className="mt-3 text-[11px] font-semibold text-white/70">منصة الإدارة العليا</p>
        </div>

        <div className="p-4 border-b border-[var(--mq-pine,#0F4C3A)]/10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-[var(--mq-radius,8px)] bg-[var(--mq-pine,#0F4C3A)]/10 flex items-center justify-center font-bold text-[var(--mq-pine,#0F4C3A)] shrink-0">
            {currentUser?.name ? currentUser.name.slice(0, 2) : "SA"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold truncate">{currentUser?.name || "مشغّل المنصة"}</p>
            {roleBadge && (
              <span
                className={`inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-[var(--mq-radius,8px)] text-[11px] font-bold border ${roleBadge.className}`}
              >
                <Shield className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                <span>{roleBadge.label}</span>
              </span>
            )}
          </div>
        </div>

        <nav className="flex-1 p-3 overflow-y-auto space-y-5">
          {navGroups.map((group) => (
            <div key={group.id} className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-bold tracking-wide text-[var(--mq-muted,#5D796F)]">
                {group.label}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.href === activeHref;
                return (
                  <Link
                    key={item.href}
                    href={item.href.split("#")[0]}
                    className={`group flex items-center gap-3 px-3 py-2.5 rounded-[var(--mq-radius,8px)] text-sm font-bold transition-colors ${
                      isActive
                        ? "bg-[var(--mq-pine,#0F4C3A)] text-white"
                        : "text-[var(--mq-text-muted,#4B5563)] hover:bg-[var(--mq-pine,#0F4C3A)]/8 hover:text-[var(--mq-pine,#0F4C3A)]"
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" strokeWidth={1.75} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[var(--mq-pine,#0F4C3A)]/10">
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex items-center justify-center gap-2 w-full min-h-11 rounded-[var(--mq-radius,8px)] bg-red-50 text-red-700 px-4 py-2.5 font-bold hover:bg-red-600 hover:text-white transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mq-emerald,#22C55E)]"
          >
            <LogOut className="w-5 h-5" strokeWidth={1.75} />
            <span>{loggingOut ? "جاري الخروج..." : "تسجيل الخروج"}</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col h-full overflow-hidden">
        <header className="h-16 bg-white/90 backdrop-blur border-b border-[var(--mq-pine,#0F4C3A)]/10 flex items-center justify-between px-6">
          <div>
            <p className="text-[11px] font-bold text-[var(--mq-pine,#0F4C3A)]">MUQTAREN Control</p>
            <h1 className="text-lg font-black text-[var(--mq-text,#1F2937)] leading-tight">
              {pageTitle}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {roleBadge && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-[var(--mq-radius,8px)] text-xs font-bold border ${roleBadge.className}`}
              >
                <Shield className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{roleBadge.label}</span>
              </span>
            )}
            <Link
              href="/super-admin/health"
              className="relative p-2.5 text-[var(--mq-text-muted,#4B5563)] hover:bg-[var(--mq-pine,#0F4C3A)]/8 hover:text-[var(--mq-pine,#0F4C3A)] rounded-[var(--mq-radius,8px)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mq-emerald,#22C55E)]"
              aria-label="صحة النظام والتنبيهات"
            >
              <Bell className="w-5 h-5" strokeWidth={1.75} />
            </Link>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6 scroll-smooth">{children}</main>
      </div>
    </div>
  );
}
