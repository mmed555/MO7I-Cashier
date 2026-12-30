"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, LogOut, Menu, Shield, X } from "lucide-react";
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setMobileMenuOpen(false);
  }

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  const verifiedRef = useRef(false);

  useEffect(() => {
    if (isLoginPage) {
      verifiedRef.current = false;
      return;
    }

    if (verifiedRef.current) {
      return;
    }

    let cancelled = false;

    const unregister = setAuthInvalidHandler(() => {
      if (!cancelled) {
        verifiedRef.current = false;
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
          verifiedRef.current = false;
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
            verifiedRef.current = false;
            setAuthorized(false);
            router.replace("/super-admin/login");
          }
          return;
        }

        setAuthSession(token, me.user as unknown as Record<string, unknown>, null);
        if (!cancelled) {
          verifiedRef.current = true;
          setCurrentUser(me.user);
          setAuthorized(true);
        }
      } catch {
        clearAuthSession();
        if (!cancelled) {
          verifiedRef.current = false;
          setAuthorized(false);
          router.replace("/super-admin/login");
        }
      }
    };

    setAuthorized(false);
    void verifySession();

    return () => {
      cancelled = true;
      unregister();
    };
  }, [isLoginPage, router]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await superAdminApi.logout();
    } catch {
      // Clear local session even if backend token was already invalidated
    } finally {
      verifiedRef.current = false;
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

  const userInitials = useMemo(() => {
    const parts = String(currentUser?.name || "").trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "SA";
    if (parts.length === 1) return parts[0].slice(0, 2);
    return `${parts[0].charAt(0)} ${parts[1].charAt(0)}`;
  }, [currentUser?.name]);

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (!authorized) {
    return (
      <div
        className="min-h-dvh flex items-center justify-center bg-[var(--mq-canvas,#F8FAFC)]"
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

  const renderSidebarContent = (showCloseButton: boolean) => (
    <>
      <div className="p-4 sm:p-5 border-b border-white/10 bg-[var(--mq-pine,#0F4C3A)] text-white flex items-start justify-between gap-2">
        <div className="min-w-0">
          <MuqtarinLogo
            size={40}
            wordmarkVariant="light"
            layout="stacked"
            productName="MUQTAREN Cashier"
          />
          <p className="mt-2.5 text-[11px] font-semibold text-white/75">منصة الإدارة العليا</p>
        </div>
        {showCloseButton && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="inline-flex items-center justify-center size-11 -m-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="إغلاق القائمة الجانبية"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="p-4 border-b border-[var(--mq-pine,#0F4C3A)]/10 flex items-center gap-3">
        <div className="w-11 h-11 rounded-[var(--mq-radius,8px)] bg-[var(--mq-pine,#0F4C3A)]/10 flex items-center justify-center font-bold text-[var(--mq-pine,#0F4C3A)] shrink-0">
          {userInitials}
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
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`group flex items-center gap-3 px-3 min-h-11 py-2.5 rounded-[var(--mq-radius,8px)] text-sm font-bold transition-colors ${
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

      <div className="p-3 border-t border-[var(--mq-pine,#0F4C3A)]/10 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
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
    </>
  );

  return (
    <div
      className="flex h-dvh bg-[var(--mq-canvas,#F8FAFC)] text-[var(--mq-text,#1F2937)] overflow-hidden"
      dir="rtl"
    >
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-72 shrink-0 bg-white border-e border-[var(--mq-pine,#0F4C3A)]/10 flex-col h-full z-10">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" dir="rtl" role="dialog" aria-modal="true" aria-label="قائمة الإدارة العليا">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[18.5rem] max-w-[85vw] bg-white border-e border-[var(--mq-pine,#0F4C3A)]/10 flex flex-col h-full shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
        <header className="h-14 sm:h-16 shrink-0 bg-white/95 backdrop-blur border-b border-[var(--mq-pine,#0F4C3A)]/10 flex items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden inline-flex items-center justify-center size-11 rounded-[var(--mq-radius,8px)] border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-[var(--mq-pine,#0F4C3A)] transition-colors shrink-0 cursor-pointer"
              aria-label="فتح القائمة الجانبية"
              aria-expanded={mobileMenuOpen}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[var(--mq-pine,#0F4C3A)] truncate">MUQTAREN Control</p>
              <h1 className="text-base sm:text-lg font-black text-[var(--mq-text,#1F2937)] leading-tight truncate">
                {pageTitle}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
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
              className="relative inline-flex items-center justify-center size-11 text-[var(--mq-text-muted,#4B5563)] hover:bg-[var(--mq-pine,#0F4C3A)]/8 hover:text-[var(--mq-pine,#0F4C3A)] rounded-[var(--mq-radius,8px)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mq-emerald,#22C55E)]"
              aria-label="صحة النظام والتنبيهات"
              title="صحة النظام والتنبيهات"
            >
              <Bell className="w-5 h-5" strokeWidth={1.75} />
            </Link>
          </div>
        </header>

        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3 sm:p-6 scroll-smooth">{children}</main>
      </div>
    </div>
  );
}
