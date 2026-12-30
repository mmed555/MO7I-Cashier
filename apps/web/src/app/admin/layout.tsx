"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ShoppingCart, Search, Wifi, WifiOff, Clock, Maximize, Minimize, Sparkles } from "lucide-react";
import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { AdminNotificationsBell } from "@/components/AdminNotificationsBell";
import { CommandPalette, OPEN_COMMAND_PALETTE_EVENT } from "@/components/CommandPalette";
import { CashierAccessDenied } from "@/components/CashierAccessDenied";
import { cacheStoreCurrency } from "@/lib/store-currency";
import { NovaAiDrawer } from "@/components/nova-ai-drawer";
import { SaqrFloatingWidget } from "@/components/saqr/SaqrFloatingWidget";
import {
  OPEN_PAGE_GUIDE_EVENT,
  PAGE_GUIDE_SEEN_KEY,
  type OpenPageGuideDetail,
  type PageGuideTab,
} from "@/components/PageGuideModal";
import { TourProvider } from "@/components/tours/TourProvider";
import { TourLauncherButton, TourPromptBanner } from "@/components/tours/TourLauncher";
import { HelpCenterModal, type HelpCenterMode } from "@/components/tours/HelpCenterModal";
import { OnboardingResumeBanner } from "@/components/onboarding/OnboardingResumeBanner";
import { ImpersonationBanner } from "@/components/ImpersonationBanner";
import {
  API_BASE,
  ApiError,
  clearAuthSession,
  getAuthHeaders,
  getStoredToken,
  IMPERSONATION_STORAGE_KEY,
  setAuthInvalidHandler,
  setAuthSession,
} from "@/lib/api";
import {
  superAdminApi,
  type ImpersonationClaim,
  type StoredImpersonationState,
} from "@/lib/super-admin-api";

import { usePermissions } from "@/lib/use-permissions";
import {
  canAccessAdminPath,
  canUseAssistant,
  getDefaultLandingRoute,
  isRestrictedOperator,
  resolveRoleLabel,
  type AuthUserLike,
} from "@/lib/access-policy";
import {
  parseSidebarCookie,
  resolveAdminHeaderMeta,
} from "@/lib/sidebar-nav";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [sessionUser, setSessionUser] = useState<Record<string, unknown> | null>(null);
  const [isNovaOpen, setIsNovaOpen] = useState(false);
  const [autoStartSaqrVoice, setAutoStartSaqrVoice] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [guideOptions, setGuideOptions] = useState<{
    mode: HelpCenterMode;
    tab: PageGuideTab;
    guideId?: string;
    imageIndex?: number;
  }>({ mode: "hub", tab: "current" });
  const [hasSeenGuide, setHasSeenGuide] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      return Boolean(localStorage.getItem(PAGE_GUIDE_SEEN_KEY));
    } catch {
      return true;
    }
  });
  const [impersonationState, setImpersonationState] = useState<ImpersonationClaim | null>(null);
  const [shiftState, setShiftState] = useState<"loading" | "active" | "inactive">("loading");
  const [shiftLabel, setShiftLabel] = useState<string>("جاري التحقق...");
  const router = useRouter();
  const pathname = usePathname();
  const isPosPage = pathname === "/admin/pos" || pathname.startsWith("/admin/pos/");
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);

  // Sync sidebar open state on mount (cookie preference, tablet icon-rail default, always collapsed on POS)
  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (window.location.pathname.startsWith("/admin/pos")) {
        setSidebarOpen(false);
        return;
      }
      const saved = parseSidebarCookie(document.cookie);
      if (saved !== null) {
        setSidebarOpen(saved);
      } else if (window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const [prevIsPosPage, setPrevIsPosPage] = useState(isPosPage);
  if (prevIsPosPage !== isPosPage) {
    setPrevIsPosPage(isPosPage);
    if (isPosPage) {
      setSidebarOpen(false);
    } else if (typeof window !== "undefined") {
      const saved = parseSidebarCookie(document.cookie);
      setSidebarOpen(saved !== null ? saved : window.innerWidth >= 1024);
    }
  }

  // Real browser connectivity tracking
  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncOnline = () => setIsOnline(navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, []);

  useEffect(() => {
    const handleOpenGuide = (event: Event) => {
      const detail = (event as CustomEvent<OpenPageGuideDetail | undefined>).detail;
      setGuideOptions({
        mode: "guide",
        tab: detail?.tab ?? "current",
        guideId: detail?.guideId,
        imageIndex: detail?.imageIndex,
      });
      setIsGuideOpen(true);
      setHasSeenGuide(true);
    };

    window.addEventListener(OPEN_PAGE_GUIDE_EVENT, handleOpenGuide);
    return () => window.removeEventListener(OPEN_PAGE_GUIDE_EVENT, handleOpenGuide);
  }, []);

  const openCurrentPageGuide = () => {
    setGuideOptions({ mode: "hub", tab: "current" });
    setIsGuideOpen(true);
    setHasSeenGuide(true);
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const unregister = setAuthInvalidHandler(() => {
      if (!cancelled) {
        setAuthorized(false);
        router.replace("/login");
      }
    });

    const validateSession = async () => {
      const token = getStoredToken();
      if (!token) {
        clearAuthSession();
        if (!cancelled) {
          setAuthorized(false);
          router.replace("/login");
        }
        return;
      }

      try {
        const me = await superAdminApi.getMe();
        if (!me?.user || me.user.is_active === false) {
          clearAuthSession();
          if (!cancelled) {
            setAuthorized(false);
            router.replace("/login");
          }
          return;
        }

        if (me.tenant && me.tenant.is_active === false) {
          clearAuthSession();
          if (!cancelled) {
            setAuthorized(false);
            router.replace("/login");
          }
          return;
        }

        const resolvedTenantId = me.tenant?.id ?? me.user.tenant_id ?? null;
        setAuthSession(token, me.user as unknown as Record<string, unknown>, resolvedTenantId);
        if (me.tenant?.currency) {
          cacheStoreCurrency(String(me.tenant.currency));
        }
        if (!cancelled) {
          setSessionUser(me.user as unknown as Record<string, unknown>);
        }

        const userType = (me.user as { user_type?: string }).user_type;
        const onboardingDone = Boolean(
          (me.tenant as { onboarding_completed_at?: string | null } | null | undefined)
            ?.onboarding_completed_at,
        );
        if (
          !cancelled &&
          userType !== "super_admin" &&
          userType !== "cashier" &&
          userType !== "driver" &&
          userType !== "courier" &&
          me.tenant &&
          !onboardingDone
        ) {
          let isDeferred = false;
          try {
            const onbRes = await fetch(`${API_BASE}/store/onboarding-status`, {
              headers: getAuthHeaders(),
            });
            if (onbRes.ok) {
              const onbData = (await onbRes.json().catch(() => null)) as {
                completed?: boolean;
                state?: { deferred?: boolean };
              } | null;
              isDeferred = Boolean(onbData?.completed || onbData?.state?.deferred);
            }
          } catch {
            isDeferred = false;
          }

          if (!cancelled && !isDeferred) {
            router.replace("/onboarding");
            return;
          }
        }

        if ("impersonation" in me) {
          if (me.impersonation) {
            let existingBackup: Partial<StoredImpersonationState> = {};
            try {
              const raw = localStorage.getItem(IMPERSONATION_STORAGE_KEY);
              if (raw) {
                existingBackup = JSON.parse(raw) as Partial<StoredImpersonationState>;
              }
            } catch {
              existingBackup = {};
            }

            const merged: StoredImpersonationState = {
              ...existingBackup,
              ...me.impersonation,
              tenant_name:
                me.impersonation.tenant_name ??
                me.tenant?.name ??
                existingBackup.tenant_name ??
                null,
            };
            localStorage.setItem(IMPERSONATION_STORAGE_KEY, JSON.stringify(merged));
            window.dispatchEvent(new Event("casher:impersonation-changed"));
            if (!cancelled) {
              setImpersonationState(merged);
            }
          } else {
            localStorage.removeItem(IMPERSONATION_STORAGE_KEY);
            window.dispatchEvent(new Event("casher:impersonation-changed"));
            if (!cancelled) {
              setImpersonationState(null);
            }
          }
        }

        if (!cancelled) {
          setAuthorized(true);
        }
      } catch (err: unknown) {
        const isRevokedOrUnauthorized =
          err instanceof ApiError &&
          (err.status === 401 ||
            err.code === "KILL_SWITCH_ACTIVE" ||
            err.code === "TENANT_INACTIVE" ||
            err.code === "DEVICE_REVOKED" ||
            err.status === 403);

        // Only clear the session on definitive auth failures.
        // Transient network/parse errors used to bounce the first login attempt.
        if (isRevokedOrUnauthorized) {
          clearAuthSession();
          if (!cancelled) {
            setAuthorized(false);
            router.replace("/login");
          }
          return;
        }

        // Soft retry once for transient failures while keeping the token.
        try {
          await new Promise((resolve) => setTimeout(resolve, 400));
          const retryMe = await superAdminApi.getMe();
          if (!retryMe?.user) {
            throw new Error("retry_failed");
          }
          const resolvedTenantId = retryMe.tenant?.id ?? retryMe.user.tenant_id ?? null;
          setAuthSession(token, retryMe.user as unknown as Record<string, unknown>, resolvedTenantId);
          if (!cancelled) {
            setSessionUser(retryMe.user as unknown as Record<string, unknown>);
            setAuthorized(true);
          }
        } catch {
          if (!cancelled) {
            // Keep token; show shell only if local user payload exists.
            const localUser = (() => {
              try {
                const raw = localStorage.getItem("casher_user");
                return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
              } catch {
                return null;
              }
            })();
            if (localUser) {
              setSessionUser(localUser);
              setAuthorized(true);
            } else {
              setAuthorized(false);
              router.replace("/login");
            }
          }
        }
      }
    };

    validateSession();

    return () => {
      cancelled = true;
      unregister();
    };
  }, [router]);

  const perms = usePermissions();
  const accessCtx = React.useMemo(
    () => ({
      user: sessionUser as AuthUserLike | null,
      role: perms.role,
      permissions: perms.permissions,
      isFullAdmin: perms.isFullAdmin,
      permissionsLoaded: perms.loaded,
    }),
    [sessionUser, perms.role, perms.permissions, perms.isFullAdmin, perms.loaded],
  );
  const isCashier = isRestrictedOperator(accessCtx);
  const showAssistant = canUseAssistant(accessCtx);
  const roleLabel = resolveRoleLabel(sessionUser as AuthUserLike | null, perms.role);
  const landingHref = getDefaultLandingRoute(accessCtx);

  useEffect(() => {
    if (!authorized) return;
    let cancelled = false;
    let receivedPosDetail = false;

    const applyShiftPayload = (payload: {
      shift?: { id?: number; cashier?: { name?: string }; cashier_name?: string; tenant_shift_number?: number } | null;
      tenant_shift_number?: number | null;
    } | null) => {
      const shift = payload?.shift;
      if (shift?.id) {
        const cashierName =
          shift.cashier?.name || shift.cashier_name || sessionUser?.name || "الكاشير";
        const shiftNo =
          shift.tenant_shift_number ?? payload?.tenant_shift_number ?? shift.id;
        setShiftState("active");
        setShiftLabel(`وردية #${shiftNo} — ${cashierName}`);
      } else {
        setShiftState("inactive");
        setShiftLabel("لا توجد وردية نشطة");
      }
    };

    const loadShift = async () => {
      try {
        const res = await fetch(`${API_BASE}/sales/shifts/current`, {
          headers: getAuthHeaders(),
        });
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        const shift = data?.data?.shift ?? data?.data;
        if (data?.status === "success" && shift?.id) {
          applyShiftPayload({
            shift,
            tenant_shift_number: data?.data?.tenant_shift_number ?? shift.tenant_shift_number,
          });
        } else {
          setShiftState("inactive");
          setShiftLabel("لا توجد وردية نشطة");
        }
      } catch {
        if (!cancelled) {
          setShiftState("inactive");
          setShiftLabel("لا توجد وردية نشطة");
        }
      }
    };

    let fallbackTimer: number | undefined;
    if (isPosPage) {
      fallbackTimer = window.setTimeout(() => {
        if (!receivedPosDetail && !cancelled) {
          void loadShift();
        }
      }, 1500);
    } else {
      void loadShift();
    }

    const handleShiftChanged = (event: Event) => {
      const detail = (event as CustomEvent<{
        shift?: { id?: number; cashier?: { name?: string }; cashier_name?: string; tenant_shift_number?: number } | null;
        tenant_shift_number?: number | null;
      } | undefined>).detail;
      if (detail && "shift" in detail) {
        receivedPosDetail = true;
        if (fallbackTimer !== undefined) {
          window.clearTimeout(fallbackTimer);
          fallbackTimer = undefined;
        }
        applyShiftPayload(detail);
        return;
      }
      void loadShift();
    };
    window.addEventListener("casher:shift-changed", handleShiftChanged);
    return () => {
      cancelled = true;
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      window.removeEventListener("casher:shift-changed", handleShiftChanged);
    };
  }, [authorized, isPosPage, sessionUser?.name]);

  const canViewCurrentRoute = canAccessAdminPath(pathname, accessCtx);
  const canOpenPos = canAccessAdminPath("/admin/pos", accessCtx);
  const canOpenShiftClosing = canAccessAdminPath("/admin/treasury/shift-closing", accessCtx);
  const isCashierBlockedRoute = !canViewCurrentRoute;
  const headerMeta = React.useMemo(() => resolveAdminHeaderMeta(pathname), [pathname]);

  // Global F1 shortcut outside POS to open the quick cashier screen (matches the F1 badge)
  useEffect(() => {
    if (!authorized || isPosPage || !canOpenPos) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "F1" || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      router.push("/admin/pos");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [authorized, isPosPage, canOpenPos, router]);

  useEffect(() => {
    if (!authorized) return;
    if (pathname === "/admin" && !canViewCurrentRoute && landingHref !== "/admin") {
      router.replace(landingHref);
    }
  }, [authorized, canViewCurrentRoute, landingHref, pathname, router]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
  };

  if (!authorized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-slate-950" dir="rtl">
        <div className="text-center space-y-4">
          <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">جاري التحقق من صلاحيات الدخول...</p>
        </div>
      </div>
    );
  }

  const shiftBadgeClass =
    shiftState === "active"
      ? "bg-[#ECFDF5] hover:bg-[#DCFCE7] dark:bg-emerald-950/60 dark:hover:bg-emerald-950/80 text-[#0F4C3A] dark:text-emerald-200 border-[#BBF7D0]/80 dark:border-emerald-800"
      : shiftState === "inactive"
        ? "bg-amber-50 hover:bg-amber-100/80 dark:bg-amber-950/50 dark:hover:bg-amber-950/70 text-amber-800 dark:text-amber-200 border-amber-200/80 dark:border-amber-800"
        : "bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700";

  return (
    <TourProvider>
      <SidebarProvider open={sidebarOpen} onOpenChange={setSidebarOpen}>
        {/* 1. Composable AppSidebar Component */}
        <div className="print:hidden">
          <AppSidebar />
        </div>

        {/* 2. Main Content Inset with ImpersonationBanner, Header & Body */}
        <SidebarInset className="bg-[#F8FAFC] dark:bg-slate-950 print:bg-white">
          <div className="print:hidden">
            <ImpersonationBanner impersonation={impersonationState} />
          </div>

          {/* Top Header */}
          <header className="sticky top-0 z-30 flex h-14 sm:h-16 shrink-0 items-center justify-between gap-2 sm:gap-3 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 px-2.5 sm:px-4 backdrop-blur-md shadow-xs lg:px-6 print:hidden">
            {/* Start Section: Sidebar Trigger & Current Page Orientation */}
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
              <SidebarTrigger className="size-10 sm:size-9 shrink-0" />

              <div className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

              <div className="min-w-0 flex-1">
                {(headerMeta.parentTitle || headerMeta.section) && (
                  <p className="hidden xl:block text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate leading-none mb-0.5">
                    {headerMeta.parentTitle ?? headerMeta.section}
                  </p>
                )}
                <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate leading-tight">
                  {headerMeta.title}
                </p>
              </div>
            </div>

            {/* End Section: Operational Status & Primary Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Real Connectivity Indicator */}
              <span
                className={`hidden md:inline-flex items-center gap-1.5 h-9 px-2.5 xl:px-3 rounded-xl border text-xs font-bold shrink-0 transition-colors ${
                  isOnline
                    ? "bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#0F4C3A] dark:text-emerald-300 border-[#BBF7D0]/70 dark:border-emerald-800"
                    : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                }`}
                title={isOnline ? "الاتصال السحابي نشط" : "أنت الآن بدون اتصال بالإنترنت"}
                aria-label={isOnline ? "متصل" : "غير متصل"}
              >
                {isOnline ? (
                  <Wifi className="size-3.5 text-[#16A34A] dark:text-emerald-400 shrink-0" />
                ) : (
                  <WifiOff className="size-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                )}
                <span className="hidden xl:inline whitespace-nowrap">
                  {isOnline ? "متصل" : "غير متصل"}
                </span>
              </span>

              {/* Clickable Shift Status Pill */}
              {canOpenShiftClosing ? (
                <Link
                  href="/admin/treasury/shift-closing"
                  className={`hidden lg:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold max-w-[180px] xl:max-w-[220px] transition-colors shadow-2xs ${shiftBadgeClass}`}
                  title={`${shiftLabel} — اضغط لإدارة الوردية`}
                >
                  <Clock className="size-3.5 shrink-0" />
                  <span className="truncate">{shiftLabel}</span>
                </Link>
              ) : (
                <span
                  className={`hidden lg:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold max-w-[180px] xl:max-w-[220px] shadow-2xs ${shiftBadgeClass}`}
                  title={shiftLabel}
                >
                  <Clock className="size-3.5 shrink-0" />
                  <span className="truncate">{shiftLabel}</span>
                </span>
              )}

              {/* Fullscreen Toggle (desktop/wide screens) */}
              <button
                type="button"
                onClick={toggleFullscreen}
                className="hidden xl:inline-flex items-center justify-center size-9 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shadow-2xs transition-colors cursor-pointer active:scale-95 shrink-0"
                title={isFullscreen ? "إنهاء وضع الشاشة الكاملة" : "تفعيل وضع الشاشة الكاملة"}
                aria-label={isFullscreen ? "إنهاء وضع الشاشة الكاملة" : "تفعيل وضع الشاشة الكاملة"}
              >
                {isFullscreen ? (
                  <Minimize className="size-4" />
                ) : (
                  <Maximize className="size-4" />
                )}
              </button>

              <div className="hidden md:block h-5 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

              {/* Command Palette Quick Search Trigger */}
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE_EVENT))}
                className="inline-flex items-center justify-center gap-1.5 min-h-9 min-w-9 px-2 xl:px-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 shadow-2xs transition-colors shrink-0 cursor-pointer"
                title="البحث والأوامر السريعة (Ctrl+K)"
                aria-label="البحث والأوامر السريعة (Ctrl+K)"
              >
                <Search className="size-4 shrink-0" />
                <span className="hidden xl:inline text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">
                  Ctrl+K
                </span>
              </button>

              {/* Unified Help Center & Tours */}
              <TourLauncherButton
                onOpenHelpCenter={openCurrentPageGuide}
                hasUnreadBadge={!hasSeenGuide}
              />

              {/* Saqr AI Trigger Button (calm secondary button, hidden for restricted roles) */}
              {showAssistant && (
                <button
                  type="button"
                  onClick={() => setIsNovaOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-9 min-w-9 px-2.5 xl:px-3 py-1.5 rounded-xl text-xs font-bold bg-[#0F4C3A]/8 hover:bg-[#0F4C3A]/15 dark:bg-emerald-950/70 dark:hover:bg-emerald-900/80 text-[#0F4C3A] dark:text-emerald-200 border border-[#0F4C3A]/20 dark:border-emerald-700/70 transition-colors active:scale-95 cursor-pointer shrink-0"
                  title="مساعد صقر الذكي"
                  aria-label="مساعد صقر الذكي"
                >
                  <Sparkles className="size-4 text-[#0F4C3A] dark:text-[#F6C667] shrink-0" />
                  <span className="hidden xl:inline whitespace-nowrap">مساعد صقر</span>
                </button>
              )}

              {/* Primary Action: Quick POS Screen Button */}
              {!isPosPage && canOpenPos && (
                <Link
                  href="/admin/pos"
                  className="group relative inline-flex items-center justify-center gap-1.5 bg-[#0F4C3A] hover:bg-[#0A3A2C] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white min-h-9 min-w-9 px-2.5 sm:px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-sm shadow-[#0F4C3A]/20 transition-colors active:scale-98 shrink-0"
                  aria-label="شاشة الكاشير السريع (F1)"
                  title="شاشة الكاشير السريع (F1)"
                >
                  <ShoppingCart className="size-4 shrink-0" />
                  <span className="hidden sm:inline whitespace-nowrap">الكاشير</span>
                  <span className="bg-white/15 text-[10px] font-mono px-1.5 py-0.5 rounded border border-white/25 hidden xl:inline-block leading-none">
                    F1
                  </span>
                </Link>
              )}

              {/* Real Operational Notifications Bell */}
              <AdminNotificationsBell
                showNovaLink={showAssistant && canAccessAdminPath("/admin/nova", accessCtx)}
              />
            </div>
          </header>

          {/* Non-intrusive banner when user deferred /onboarding */}
          <div className="print:hidden">
            <OnboardingResumeBanner />
          </div>

          {/* Page Content */}
          <main className="flex-1 min-w-0 w-full overflow-x-hidden print:overflow-visible">
            <div className={isPosPage ? "h-full p-2 lg:p-2.5 print:p-0" : "p-3 sm:p-4 lg:p-6 print:p-0"}>
              {isCashierBlockedRoute ? (
                <CashierAccessDenied
                  roleLabel={roleLabel}
                  landingHref={landingHref}
                  blockedPath={pathname}
                />
              ) : (
                children
              )}
            </div>
          </main>

          {/* Global Saqr 3D Companion Widget (hidden on POS and for restricted roles) */}
          {showAssistant && !isPosPage && (
            <SaqrFloatingWidget
              onOpenAssistant={() => {
                setAutoStartSaqrVoice(false);
                setIsNovaOpen(true);
              }}
              onStartLiveVoice={() => {
                setAutoStartSaqrVoice(true);
                setIsNovaOpen(true);
              }}
              isAssistantOpen={isNovaOpen}
            />
          )}

          {/* Global Saqr AI Assistant Drawer */}
          {showAssistant && (
            <NovaAiDrawer
              isOpen={isNovaOpen}
              onClose={() => {
                setIsNovaOpen(false);
                setAutoStartSaqrVoice(false);
              }}
              autoStartLiveVoice={autoStartSaqrVoice}
              onAutoStartLiveVoiceHandled={() => setAutoStartSaqrVoice(false)}
            />
          )}

          {/* Unified Help Center (Live Spotlight Tours + Illustrated Page Guide) */}
          <HelpCenterModal
            isOpen={isGuideOpen}
            onClose={() => setIsGuideOpen(false)}
            initialMode={guideOptions.mode}
            initialGuideTab={guideOptions.tab}
            initialGuideId={guideOptions.guideId}
            initialImageIndex={guideOptions.imageIndex}
            isCashier={isCashier}
          />

          {/* Non-blocking invitation card for secondary pages & tour v2+ updates */}
          <TourPromptBanner />

          {/* Global Ctrl+K Command Palette */}
          <CommandPalette accessCtx={accessCtx} />
        </SidebarInset>
      </SidebarProvider>
    </TourProvider>
  );
}
