"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MuqtarinMark } from "@/components/brand/MuqtarinLogo";
import {
  ChevronDown,
  Search,
  SearchX,
  X,
  ExternalLink,
  LogOut,
  Sparkles,
  Building2,
  Check,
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
import { OPEN_COMMAND_PALETTE_EVENT } from "@/components/CommandPalette";
import {
  API_BASE,
  AUTH_CHANGED_EVENT,
  BRANCH_CHANGED_EVENT,
  clearAuthSession,
  getActiveBranchId,
  getAuthHeaders,
  setActiveBranchId,
} from "@/lib/api";
import { buildStorefrontSubdomainUrl } from "@/lib/round7-helpers";
import { usePermissions } from "@/lib/use-permissions";
import {
  canPreviewStorefront,
  getDefaultLandingRoute,
  resolveRoleLabel,
  type AuthUserLike,
} from "@/lib/access-policy";
import {
  filterAdminSectionsByQuery,
  filterAdminSectionsByRole,
  resolveActiveAdminHref,
  type AdminNavItem,
} from "@/lib/sidebar-nav";

interface SidebarBranch {
  id: number;
  name: string;
  code: string;
  is_main: boolean;
  is_active: boolean;
}

interface SidebarSectionTheme {
  container: string;
  collapsedContainer: string;
  bar: string;
  label: string;
  countChip: string;
  iconIdle: string;
  iconHover: string;
  divider: string;
}

const DEFAULT_SECTION_THEME: SidebarSectionTheme = {
  container:
    "bg-slate-50/70 dark:bg-slate-800/30 border-slate-200/75 dark:border-slate-700/60",
  collapsedContainer:
    "bg-slate-50/80 dark:bg-slate-800/35 border-slate-200/80 dark:border-slate-700/65",
  bar: "bg-slate-400 dark:bg-slate-500",
  label: "text-slate-600 dark:text-slate-300",
  countChip:
    "bg-slate-200/70 text-slate-600 dark:bg-slate-700/70 dark:text-slate-300",
  iconIdle: "text-slate-500 dark:text-slate-400",
  iconHover: "group-hover/menu-item:text-slate-800 dark:group-hover/menu-item:text-slate-200",
  divider: "border-slate-200/60 dark:border-slate-700/50",
};

const SIDEBAR_SECTION_THEMES: Record<string, SidebarSectionTheme> = {
  "quick-ops": {
    container:
      "bg-emerald-50/45 dark:bg-emerald-950/20 border-emerald-200/70 dark:border-emerald-800/45",
    collapsedContainer:
      "bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-200/80 dark:border-emerald-800/50",
    bar: "bg-[#0F4C3A] dark:bg-emerald-400",
    label: "text-[#0F4C3A] dark:text-emerald-300",
    countChip:
      "bg-emerald-100/90 text-[#0F4C3A] dark:bg-emerald-900/60 dark:text-emerald-200",
    iconIdle: "text-emerald-700/80 dark:text-emerald-400/85",
    iconHover: "group-hover/menu-item:text-[#0F4C3A] dark:group-hover/menu-item:text-emerald-300",
    divider: "border-emerald-200/60 dark:border-emerald-800/40",
  },
  "catalog-inventory": {
    container:
      "bg-sky-50/45 dark:bg-sky-950/20 border-sky-200/70 dark:border-sky-800/45",
    collapsedContainer:
      "bg-sky-50/60 dark:bg-sky-950/25 border-sky-200/80 dark:border-sky-800/50",
    bar: "bg-sky-500 dark:bg-sky-400",
    label: "text-sky-800 dark:text-sky-300",
    countChip:
      "bg-sky-100/90 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200",
    iconIdle: "text-sky-700/80 dark:text-sky-400/85",
    iconHover: "group-hover/menu-item:text-sky-800 dark:group-hover/menu-item:text-sky-300",
    divider: "border-sky-200/60 dark:border-sky-800/40",
  },
  "sales-finance": {
    container:
      "bg-amber-50/50 dark:bg-amber-950/20 border-amber-200/75 dark:border-amber-800/45",
    collapsedContainer:
      "bg-amber-50/65 dark:bg-amber-950/25 border-amber-200/85 dark:border-amber-800/50",
    bar: "bg-amber-500 dark:bg-amber-400",
    label: "text-amber-800 dark:text-amber-300",
    countChip:
      "bg-amber-100/90 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200",
    iconIdle: "text-amber-700/80 dark:text-amber-400/85",
    iconHover: "group-hover/menu-item:text-amber-800 dark:group-hover/menu-item:text-amber-300",
    divider: "border-amber-200/60 dark:border-amber-800/40",
  },
  "marketing-service": {
    container:
      "bg-violet-50/45 dark:bg-violet-950/20 border-violet-200/70 dark:border-violet-800/45",
    collapsedContainer:
      "bg-violet-50/60 dark:bg-violet-950/25 border-violet-200/80 dark:border-violet-800/50",
    bar: "bg-violet-500 dark:bg-violet-400",
    label: "text-violet-800 dark:text-violet-300",
    countChip:
      "bg-violet-100/90 text-violet-800 dark:bg-violet-900/60 dark:text-violet-200",
    iconIdle: "text-violet-700/80 dark:text-violet-400/85",
    iconHover: "group-hover/menu-item:text-violet-800 dark:group-hover/menu-item:text-violet-300",
    divider: "border-violet-200/60 dark:border-violet-800/40",
  },
  "people-reports": {
    container:
      "bg-teal-50/45 dark:bg-teal-950/20 border-teal-200/70 dark:border-teal-800/45",
    collapsedContainer:
      "bg-teal-50/60 dark:bg-teal-950/25 border-teal-200/80 dark:border-teal-800/50",
    bar: "bg-teal-600 dark:bg-teal-400",
    label: "text-teal-800 dark:text-teal-300",
    countChip:
      "bg-teal-100/90 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200",
    iconIdle: "text-teal-700/80 dark:text-teal-400/85",
    iconHover: "group-hover/menu-item:text-teal-800 dark:group-hover/menu-item:text-teal-300",
    divider: "border-teal-200/60 dark:border-teal-800/40",
  },
  "system-settings": DEFAULT_SECTION_THEME,
};

function getSectionTheme(sectionId: string): SidebarSectionTheme {
  return SIDEBAR_SECTION_THEMES[sectionId] ?? DEFAULT_SECTION_THEME;
}

function SidebarCollapsedFlyout({
  item,
  activeHref,
  isAnyChildActive,
  sectionTheme,
}: {
  item: AdminNavItem;
  activeHref: string | null;
  isAnyChildActive: boolean;
  sectionTheme: SidebarSectionTheme;
}) {
  const ItemIcon = item.icon;
  const [open, setOpen] = React.useState(false);
  const [coords, setCoords] = React.useState<{ top: number; right: number }>({
    top: 80,
    right: 80,
  });
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const closeTimerRef = React.useRef<number | undefined>(undefined);

  const clearCloseTimer = React.useCallback(() => {
    if (closeTimerRef.current !== undefined) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = undefined;
    }
  }, []);

  const updateCoords = React.useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const estimatedHeight = Math.min(420, (item.items?.length ?? 1) * 38 + 56);
    const maxTop = Math.max(12, window.innerHeight - estimatedHeight - 12);
    setCoords({
      top: Math.max(12, Math.min(rect.top - 4, maxTop)),
      right: Math.max(12, window.innerWidth - rect.left + 10),
    });
  }, [item.items]);

  const openFlyout = React.useCallback(() => {
    clearCloseTimer();
    updateCoords();
    setOpen(true);
  }, [clearCloseTimer, updateCoords]);

  const scheduleClose = React.useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => setOpen(false), 140);
  }, [clearCloseTimer]);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onViewportChange = () => setOpen(false);
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onViewportChange);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onViewportChange);
    };
  }, [open]);

  React.useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  return (
    <SidebarMenuItem
      onMouseEnter={openFlyout}
      onMouseLeave={scheduleClose}
    >
      <SidebarMenuButton
        ref={triggerRef}
        type="button"
        isActive={isAnyChildActive}
        aria-label={item.title}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            openFlyout();
          }
        }}
      >
        <ItemIcon
          className={
            isAnyChildActive
              ? "text-white"
              : `${sectionTheme.iconIdle} ${sectionTheme.iconHover} transition-colors`
          }
        />
      </SidebarMenuButton>

      {open && (
        <div
          ref={panelRef}
          dir="rtl"
          role="menu"
          aria-label={item.title}
          onMouseEnter={clearCloseTimer}
          onMouseLeave={scheduleClose}
          style={{ top: coords.top, right: coords.right }}
          className="fixed z-50 w-56 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-1.5 overflow-hidden"
        >
          <div className="px-2.5 py-2 mb-1 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="text-xs font-black text-slate-900 dark:text-white truncate flex items-center gap-1.5">
              <span className={`w-1 h-3.5 rounded-full shrink-0 ${sectionTheme.bar}`} />
              <span className="truncate">{item.title}</span>
            </span>
            {item.badge && (
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#DCFCE7] text-[#0F4C3A] dark:bg-emerald-950 dark:text-emerald-300 shrink-0">
                {item.badge}
              </span>
            )}
          </div>
          <div className="sidebar-scroll max-h-[min(22rem,70vh)] overflow-y-auto space-y-0.5">
            {item.items!.map((subItem) => {
              const SubIcon = subItem.icon;
              const isSubActive = subItem.url === activeHref;
              return (
                <Link
                  key={subItem.url}
                  href={subItem.url}
                  role="menuitem"
                  aria-current={isSubActive ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-bold transition-colors ${
                    isSubActive
                      ? "bg-[#0F4C3A] text-white shadow-xs"
                      : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white"
                  }`}
                >
                  <SubIcon
                    className={`size-3.5 shrink-0 ${
                      isSubActive ? "text-white" : sectionTheme.iconIdle
                    }`}
                  />
                  <span className="truncate">{subItem.title}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </SidebarMenuItem>
  );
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

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname();
  const { state, isMobile, setOpen, setOpenMobile } = useSidebar();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>({});
  const isCollapsed = !isMobile && state === "collapsed";
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);

  const [currentUser, setCurrentUser] = React.useState<AuthUserLike | null>(null);
  const perms = usePermissions();
  const [storeName, setStoreName] = React.useState("متجري");
  const [storeSlug, setStoreSlug] = React.useState<string>("");
  const [branches, setBranches] = React.useState<SidebarBranch[]>([]);
  const [activeBranchId, setActiveBranchIdState] = React.useState<string | null>(null);
  const [branchMenuOpen, setBranchMenuOpen] = React.useState(false);
  const branchMenuRef = React.useRef<HTMLDivElement>(null);

  const [prevPathname, setPrevPathname] = React.useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setBranchMenuOpen(false);
  }

  React.useEffect(() => {
    if (isMobile) {
      setOpenMobile(false);
    }
  }, [pathname, isMobile, setOpenMobile]);

  React.useEffect(() => {
    const onOpenForTour = () => {
      if (isMobile) {
        setOpenMobile(true);
      } else {
        setOpen(true);
      }
    };
    window.addEventListener("casher:open-sidebar-for-tour", onOpenForTour);
    return () => {
      window.removeEventListener("casher:open-sidebar-for-tour", onOpenForTour);
    };
  }, [isMobile, setOpen, setOpenMobile]);

  React.useEffect(() => {
    if (!branchMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (branchMenuRef.current && !branchMenuRef.current.contains(e.target as Node)) {
        setBranchMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBranchMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [branchMenuOpen]);

  React.useEffect(() => {
    const syncBranch = () => setActiveBranchIdState(getActiveBranchId());
    syncBranch();
    const onBranchChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ branchId?: string | null }>).detail;
      setActiveBranchIdState(detail?.branchId ?? getActiveBranchId());
    };
    window.addEventListener(BRANCH_CHANGED_EVENT, onBranchChanged);
    return () => window.removeEventListener(BRANCH_CHANGED_EVENT, onBranchChanged);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    const loadBranches = async () => {
      if (!currentUser?.tenant_id) {
        setBranches([]);
        return;
      }
      try {
        const res = await fetch(`${API_BASE}/branches`, { headers: getAuthHeaders() });
        if (!res.ok) return;
        const json = (await res.json().catch(() => null)) as {
          status?: string;
          data?: SidebarBranch[];
        } | null;
        if (cancelled || json?.status !== "success" || !Array.isArray(json.data)) return;
        const active = json.data.filter((b) => b.is_active !== false);
        setBranches(active);
        const stored = getActiveBranchId();
        const storedValid = stored && active.some((b) => String(b.id) === stored);
        if (!storedValid && active.length > 0) {
          const fallback = active.find((b) => b.is_main) ?? active[0];
          setActiveBranchId(fallback.id);
        }
      } catch {
        // Silent fallback when branches API is unavailable
      }
    };
    void loadBranches();
    return () => {
      cancelled = true;
    };
  }, [currentUser?.tenant_id]);

  React.useEffect(() => {
    let cancelled = false;
    let lastTenantKey: string | null = null;

    const applyStoredUser = (user: AuthUserLike | null) => {
      if (cancelled) return;
      setCurrentUser(user);
      if (!user) {
        setStoreName("متجري");
        setStoreSlug("");
        lastTenantKey = null;
        return;
      }
      if (user.tenant?.name) {
        setStoreName(user.tenant.name);
      } else {
        setStoreName("متجري");
      }
      const slug = user.tenant?.slug || user.tenant?.subdomain || "";
      setStoreSlug(slug ? String(slug) : "");
      lastTenantKey = user.tenant_id ? String(user.tenant_id) : null;
    };

    const loadStoreProfile = async () => {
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
          setStoreName(String(json.data.store_name));
        }
        const apiSlug = json?.data?.slug || json?.data?.subdomain;
        if (!cancelled && apiSlug) {
          setStoreSlug(String(apiSlug));
        }
      } catch {
        // Keep fallback from stored user
      }
    };

    void loadStoreProfile();

    const onProfileChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ store_name?: string; slug?: string }>).detail;
      if (detail?.store_name) setStoreName(detail.store_name);
      if (detail?.slug) setStoreSlug(detail.slug);
    };
    const onAuthChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ user?: AuthUserLike | null }>).detail;
      const nextUser = detail?.user ?? null;
      const nextTenantKey = nextUser?.tenant_id ? String(nextUser.tenant_id) : null;
      const tenantChanged = nextTenantKey !== lastTenantKey;
      applyStoredUser(nextUser);
      if (nextUser && tenantChanged) {
        void loadStoreProfile();
      }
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

  const navigationForRole = React.useMemo(
    () => filterAdminSectionsByRole(accessCtx),
    [accessCtx],
  );

  const activeHref = React.useMemo(
    () => resolveActiveAdminHref(pathname, navigationForRole),
    [pathname, navigationForRole],
  );

  const activeGroupTitle = React.useMemo(() => {
    if (!activeHref) return null;
    for (const section of navigationForRole) {
      for (const item of section.items) {
        if (item.items?.some((sub) => sub.url === activeHref)) {
          return item.title;
        }
      }
    }
    return null;
  }, [activeHref, navigationForRole]);

  // Auto-open the accordion containing the active route whenever navigation changes
  const [prevActiveGroupTitle, setPrevActiveGroupTitle] = React.useState<string | null>(
    activeGroupTitle,
  );
  if (prevActiveGroupTitle !== activeGroupTitle) {
    setPrevActiveGroupTitle(activeGroupTitle);
    if (activeGroupTitle && !openGroups[activeGroupTitle]) {
      setOpenGroups((prev) => ({ ...prev, [activeGroupTitle]: true }));
    }
  }

  const trimmedQuery = searchQuery.trim();
  const isSearching = trimmedQuery.length > 0;

  const filteredSections = React.useMemo(
    () => filterAdminSectionsByQuery(navigationForRole, trimmedQuery),
    [navigationForRole, trimmedQuery],
  );

  const storePreviewHref = React.useMemo(() => {
    if (storeSlug && !/^\d+$/.test(storeSlug)) {
      return `${buildStorefrontSubdomainUrl(storeSlug)}/shop`;
    }
    const tenantId = currentUser?.tenant_id ? String(currentUser.tenant_id) : "";
    if (tenantId) {
      return `/?mode=storefront&tenant=${encodeURIComponent(tenantId)}`;
    }
    return "/?mode=storefront";
  }, [storeSlug, currentUser]);

  const isExternalPreview = Boolean(storeSlug && !/^\d+$/.test(storeSlug));
  const userDisplayName = currentUser?.name?.trim() || "";
  const userTooltipLabel =
    userDisplayName && userDisplayName !== roleLabel
      ? `${userDisplayName} (${roleLabel})`
      : roleLabel;

  return (
    <Sidebar
      dir="rtl"
      side="right"
      collapsible="icon"
      className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs"
      {...props}
    >
      {/* 1. Sticky Header */}
      <SidebarHeader>
        <div className="flex items-center gap-2">
          <SidebarMenu className="min-w-0 flex-1">
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                asChild
                className="hover:bg-slate-50 dark:hover:bg-slate-800"
                tooltip={storeName}
              >
                <Link
                  href={landingHref}
                  className={`flex items-center ${isCollapsed ? "justify-center" : "gap-3"}`}
                >
                  <div className="flex aspect-square size-10 items-center justify-center shrink-0 overflow-hidden rounded-xl ring-1 ring-[#4ADE80]/30 shadow-sm bg-white dark:bg-slate-800">
                    <MuqtarinMark size={38} className="rounded-xl" />
                  </div>
                  {!isCollapsed && (
                    <div className="grid flex-1 text-start text-xs leading-tight min-w-0">
                      <span className="truncate font-black text-slate-900 dark:text-white text-sm">
                        {storeName}
                      </span>
                      <span className="truncate text-[10px] font-extrabold text-[var(--mq-pine,#0F4C3A)] dark:text-emerald-400 flex items-center gap-1 mt-0.5">
                        <Sparkles className="size-2.5 text-[var(--mq-emerald,#22C55E)] shrink-0" />
                        <span dir="ltr" className="truncate">MUQTAREN Cashier</span>
                      </span>
                    </div>
                  )}
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>

          {isMobile && (
            <button
              type="button"
              onClick={() => setOpenMobile(false)}
              aria-label="إغلاق القائمة الجانبية"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <X className="size-5" />
            </button>
          )}
        </div>

        {/* Real Multi-Branch Switcher (shown only when tenant has multiple active branches) */}
        {branches.length > 1 && (() => {
          const activeBranch =
            branches.find((b) => String(b.id) === activeBranchId) ??
            branches.find((b) => b.is_main) ??
            branches[0];

          return (
            <div className="relative mt-0.5 px-0.5" ref={branchMenuRef}>
              <button
                type="button"
                onClick={() => setBranchMenuOpen((prev) => !prev)}
                aria-label={`تبديل الفرع: ${activeBranch.name}`}
                aria-expanded={branchMenuOpen}
                aria-haspopup="listbox"
                title={isCollapsed ? `الفرع: ${activeBranch.name}` : "تبديل الفرع النشط"}
                className={`flex w-full items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${
                  isCollapsed ? "justify-center size-10 mx-auto" : "justify-between gap-2 h-9 px-2.5"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Building2 className="size-3.5 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
                  {!isCollapsed && (
                    <span className="text-xs font-bold truncate">{activeBranch.name}</span>
                  )}
                </span>
                {!isCollapsed && (
                  <ChevronDown
                    className={`size-3.5 text-slate-400 shrink-0 transition-transform ${
                      branchMenuOpen ? "rotate-180" : ""
                    }`}
                  />
                )}
              </button>

              {branchMenuOpen && (
                <div
                  role="listbox"
                  aria-label="اختيار الفرع"
                  dir="rtl"
                  className={
                    isCollapsed
                      ? "fixed start-auto right-[4.75rem] top-16 z-50 w-56 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-1.5 space-y-0.5"
                      : "absolute top-full inset-x-0 mt-1.5 z-50 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5 space-y-0.5"
                  }
                >
                  <p className="px-2.5 py-1 text-[10px] font-black text-slate-500 dark:text-slate-400">
                    الفروع المتاحة ({branches.length})
                  </p>
                  {branches.map((branch) => {
                    const isSelected = branch.id === activeBranch.id;
                    return (
                      <button
                        key={branch.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setActiveBranchId(branch.id);
                          setBranchMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-start text-xs font-bold transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[#ECFDF5] text-[#0F4C3A] dark:bg-emerald-950/70 dark:text-emerald-200"
                            : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        <span className="min-w-0 truncate">
                          {branch.name}
                          {branch.is_main && (
                            <span className="ms-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                              (رئيسي)
                            </span>
                          )}
                        </span>
                        {isSelected && <Check className="size-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* Search Bar / Command Palette Trigger */}
        {isCollapsed ? (
          <div className="mt-0.5 flex justify-center">
            <Tooltip delayDuration={80}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE_EVENT))}
                  aria-label="لوحة الأوامر والبحث السريع (Ctrl+K)"
                  className="inline-flex size-10 items-center justify-center rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <Search className="size-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent
                side="left"
                align="center"
                sideOffset={8}
                className="bg-slate-900 text-white border-slate-800 text-xs font-bold px-2.5 py-1.5 shadow-xl rounded-lg z-50"
              >
                بحث وأوامر سريعة (Ctrl+K)
              </TooltipContent>
            </Tooltip>
          </div>
        ) : (
          <div className="relative mt-0.5 px-0.5 flex items-center gap-1.5" data-tour="sidebar-search">
            <div className="relative flex-1 min-w-0">
              <Search className="size-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && searchQuery) {
                    e.stopPropagation();
                    setSearchQuery("");
                  }
                }}
                placeholder="تصفية القوائم..."
                aria-label="تصفية قوائم لوحة التحكم"
                className="h-10 sm:h-9 bg-slate-100/80 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-base sm:text-xs font-bold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 ps-8 pe-7 rounded-xl focus-visible:ring-[#22C55E] focus-visible:bg-white dark:focus-visible:bg-slate-800 [&::-webkit-search-cancel-button]:hidden"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="مسح البحث"
                  className="absolute end-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 rounded-md cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE_EVENT))}
              title="فتح لوحة الأوامر والبحث الشامل (Ctrl+K)"
              aria-label="فتح لوحة الأوامر (Ctrl+K)"
              className="hidden sm:inline-flex items-center justify-center h-9 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 hover:text-[#0F4C3A] dark:hover:text-emerald-300 hover:border-[#0F4C3A]/30 transition-colors shrink-0 cursor-pointer"
            >
              ⌘K
            </button>
          </div>
        )}
      </SidebarHeader>

      {/* 2. Scrollable Navigation Content */}
      <SidebarContent>
        {filteredSections.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
            <div className="flex size-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400">
              <SearchX className="size-5" />
            </div>
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
              لا توجد نتائج مطابقة
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              جرّب كلمة أخرى مثل «فواتير» أو «مخزون».
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="mt-1 inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              إظهار كل القوائم
            </button>
          </div>
        ) : (
          filteredSections.map((section) => {
            const theme = getSectionTheme(section.id);
            return (
              <SidebarGroup
                key={section.id}
                className={
                  isCollapsed
                    ? `rounded-2xl border py-1.5 px-1 gap-1 ${theme.collapsedContainer}`
                    : `rounded-2xl border p-1.5 ${theme.container}`
                }
              >
                {!isCollapsed ? (
                  <SidebarGroupLabel
                    className={`justify-between gap-2 h-7 px-2 mb-1 pb-1 border-b rounded-none ${theme.divider}`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className={`w-1.5 h-3.5 rounded-full shrink-0 ${theme.bar}`} />
                      <span className={`truncate text-[11px] font-black ${theme.label}`}>
                        {section.groupTitle}
                      </span>
                    </span>
                    <span
                      className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${theme.countChip}`}
                    >
                      {section.items.length}
                    </span>
                  </SidebarGroupLabel>
                ) : (
                  <Tooltip delayDuration={80}>
                    <TooltipTrigger asChild>
                      <div
                        aria-label={section.groupTitle}
                        className="flex w-full items-center justify-center py-0.5 cursor-default"
                      >
                        <span className={`w-5 h-1 rounded-full ${theme.bar}`} />
                      </div>
                    </TooltipTrigger>
                    <TooltipContent
                      side="left"
                      align="center"
                      sideOffset={10}
                      className="bg-slate-900 text-white border-slate-800 text-[11px] font-bold px-2.5 py-1 shadow-xl rounded-lg z-50"
                    >
                      {section.groupTitle}
                    </TooltipContent>
                  </Tooltip>
                )}

                <SidebarGroupContent>
                  <SidebarMenu>
                    {section.items.map((item) => {
                      const ItemIcon = item.icon;
                      const hasChildren = Boolean(item.items && item.items.length > 0);

                      // 1. Single Direct Link
                      if (!hasChildren) {
                        const isActive = item.url === activeHref;
                        return (
                          <SidebarMenuItem key={item.title}>
                            <SidebarMenuButton
                              asChild
                              isActive={isActive}
                              tooltip={item.title}
                              className={
                                isActive
                                  ? ""
                                  : "hover:bg-white/90 dark:hover:bg-slate-800/80"
                              }
                            >
                              <Link
                                href={item.url!}
                                aria-current={isActive ? "page" : undefined}
                              >
                                <ItemIcon
                                  className={
                                    isActive
                                      ? "text-white"
                                      : `${theme.iconIdle} ${theme.iconHover} transition-colors`
                                  }
                                />
                                {!isCollapsed && <span>{item.title}</span>}
                              </Link>
                            </SidebarMenuButton>
                            {!isCollapsed && item.badge && (
                              <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>
                            )}
                          </SidebarMenuItem>
                        );
                      }

                      const isAnyChildActive = item.items!.some((sub) => sub.url === activeHref);

                      // 2. Collapsed Icon Mode: Interactive Flyout Popover with sub-items
                      if (isCollapsed) {
                        return (
                          <SidebarCollapsedFlyout
                            key={item.title}
                            item={item}
                            activeHref={activeHref}
                            isAnyChildActive={isAnyChildActive}
                            sectionTheme={theme}
                          />
                        );
                      }

                      // 3. Expanded Mode: Controlled Collapsible Accordion
                      const isGroupOpen = isSearching || Boolean(openGroups[item.title]);

                      return (
                        <Collapsible
                          key={item.title}
                          asChild
                          open={isGroupOpen}
                          onOpenChange={(nextOpen) => {
                            if (isSearching) return;
                            setOpenGroups((prev) => ({ ...prev, [item.title]: nextOpen }));
                          }}
                          className="group/collapsible"
                        >
                          <SidebarMenuItem>
                            <CollapsibleTrigger asChild>
                              <SidebarMenuButton
                                tooltip={item.title}
                                className={
                                  isAnyChildActive
                                    ? "text-[#052E1C] dark:text-emerald-200 font-extrabold bg-white dark:bg-emerald-950/60 border border-[#BBF7D0]/90 dark:border-emerald-800/80 hover:bg-[#DCFCE7] dark:hover:bg-emerald-950/80 hover:text-[#052E1C] dark:hover:text-emerald-100 shadow-2xs"
                                    : "text-slate-700 dark:text-slate-300 hover:bg-white/90 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white font-bold border border-transparent"
                                }
                              >
                                <ItemIcon
                                  className={
                                    isAnyChildActive
                                      ? "text-[#0A3A2C] dark:text-emerald-300"
                                      : `${theme.iconIdle} ${theme.iconHover} transition-colors`
                                  }
                                />
                                <span>{item.title}</span>
                                <ChevronDown className="ms-auto size-3.5 text-slate-400 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-180 group-data-[state=open]/collapsible:text-[#0A3A2C] dark:group-data-[state=open]/collapsible:text-emerald-300" />
                              </SidebarMenuButton>
                            </CollapsibleTrigger>

                            {item.badge && (
                              <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>
                            )}

                            <CollapsibleContent>
                              <SidebarMenuSub className={theme.divider}>
                                {item.items!.map((subItem) => {
                                  const SubIcon = subItem.icon;
                                  const isSubActive = subItem.url === activeHref;

                                  return (
                                    <SidebarMenuSubItem key={subItem.url}>
                                      <SidebarMenuSubButton
                                        asChild
                                        isActive={isSubActive}
                                      >
                                        <Link
                                          href={subItem.url}
                                          aria-current={isSubActive ? "page" : undefined}
                                        >
                                          <SubIcon
                                            className={
                                              isSubActive
                                                ? "text-white"
                                                : theme.iconIdle
                                            }
                                          />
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
            );
          })
        )}
      </SidebarContent>

      {/* 3. Sticky Footer */}
      <SidebarFooter>
        <SidebarMenu>
          {/* Store Preview Link (available in both expanded and collapsed modes) */}
          {showStorePreview && (
            <SidebarMenuItem>
              <SidebarMenuButton asChild size="sm" tooltip="معاينة واجهة المتجر">
                {isExternalPreview ? (
                  <a
                    href={storePreviewHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="معاينة واجهة المتجر"
                    className="text-slate-600 dark:text-slate-300 hover:text-[#0A3A2C] dark:hover:text-emerald-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold"
                  >
                    <ExternalLink className="size-3.5" />
                    {!isCollapsed && <span>معاينة واجهة المتجر</span>}
                  </a>
                ) : (
                  <Link
                    href={storePreviewHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="معاينة واجهة المتجر"
                    className="text-slate-600 dark:text-slate-300 hover:text-[#0A3A2C] dark:hover:text-emerald-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold"
                  >
                    <ExternalLink className="size-3.5" />
                    {!isCollapsed && <span>معاينة واجهة المتجر</span>}
                  </Link>
                )}
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}

          {/* User Profile & Logout */}
          <SidebarMenuItem>
            {isCollapsed ? (
              <div className="flex flex-col items-center gap-1.5 pt-1">
                <Tooltip delayDuration={80}>
                  <TooltipTrigger asChild>
                    <div
                      tabIndex={0}
                      aria-label={userTooltipLabel}
                      className="size-9 rounded-xl bg-gradient-to-tr from-[#0F4C3A] to-[#22C55E] text-white flex items-center justify-center font-bold text-xs ring-1 ring-[#22C55E]/30 shadow-2xs"
                    >
                      {getUserInitials(userDisplayName)}
                    </div>
                  </TooltipTrigger>
                  <TooltipContent
                    side="left"
                    align="center"
                    sideOffset={8}
                    className="bg-slate-900 text-white border-slate-800 text-xs font-bold px-2.5 py-1.5 shadow-xl rounded-lg z-50"
                  >
                    {userTooltipLabel}
                  </TooltipContent>
                </Tooltip>

                <Tooltip delayDuration={80}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleLogout}
                      aria-label="تسجيل الخروج"
                      className="inline-flex size-9 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                    >
                      <LogOut className="size-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent
                    side="left"
                    align="center"
                    sideOffset={8}
                    className="bg-slate-900 text-white border-slate-800 text-xs font-bold px-2.5 py-1.5 shadow-xl rounded-lg z-50"
                  >
                    تسجيل الخروج
                  </TooltipContent>
                </Tooltip>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-2xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <div className="size-8 rounded-lg bg-gradient-to-tr from-[#0F4C3A] to-[#22C55E] text-white flex items-center justify-center font-bold text-xs ring-1 ring-[#22C55E]/20 shadow-2xs">
                      {getUserInitials(userDisplayName)}
                    </div>
                    <span className="absolute -bottom-0.5 -end-0.5 size-2 bg-[#22C55E] border-2 border-white dark:border-slate-800 rounded-full" />
                  </div>
                  <div className="grid flex-1 text-start text-xs leading-tight min-w-0">
                    <span className="truncate font-bold text-slate-900 dark:text-white text-xs">
                      {userDisplayName || roleLabel}
                    </span>
                    <span className="truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {roleLabel}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  title="تسجيل الخروج"
                  aria-label="تسجيل الخروج"
                  className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-2 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="size-4" />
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
