"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Store, ShoppingCart, Heart, User } from "lucide-react";
import TopBar from "@/components/TopBar";
import Header from "@/components/Header";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SaaSNavbar from "@/components/saas/SaaSNavbar";
import SaaSFooter from "@/components/saas/SaaSFooter";
import type { InitialStorefrontCatalog } from "@/lib/storefront-server";
import { shouldShowCountBadge } from "@/lib/round8-helpers";
import { StorefrontProvider, useStorefront } from "./StorefrontProvider";

const TRUST_PATHS = new Set([
  "/terms",
  "/privacy",
  "/contact",
  "/about",
  "/returns",
  "/return-policy",
]);

function MobileBottomNav() {
  const pathname = usePathname() || "/";
  const { storeHref, cartCount, wishlistIds, storageReady } = useStorefront();

  const items = [
    { href: "/", label: "الرئيسية", icon: Home, active: pathname === "/" || pathname === "/store" },
    { href: "/shop", label: "المتجر", icon: Store, active: pathname.startsWith("/shop") },
    { href: "/cart", label: "السلة", icon: ShoppingCart, active: pathname.startsWith("/cart") || pathname.startsWith("/checkout"), badge: cartCount },
    { href: "/wishlist", label: "المفضلة", icon: Heart, active: pathname.startsWith("/wishlist"), badge: wishlistIds.length },
    { href: "/account", label: "حسابي", icon: User, active: pathname.startsWith("/account") },
  ];

  return (
    <nav
      aria-label="التنقل السريع للمتجر"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-16">
        {items.map((item) => {
          const Icon = item.icon;
          const showBadge = typeof item.badge === "number" && item.badge > 0 && shouldShowCountBadge(storageReady);
          return (
            <Link
              key={item.href}
              href={storeHref(item.href)}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors ${
                item.active ? "text-[#0F4C3A]" : "text-gray-500 hover:text-gray-800"
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon size={20} strokeWidth={item.active ? 2.4 : 1.9} />
                {showBadge && (
                  <span className="absolute -top-1.5 -start-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#0F4C3A] text-white text-[10px] font-bold flex items-center justify-center leading-none">
                    {item.badge! > 99 ? "99+" : item.badge}
                  </span>
                )}
              </span>
              <span className="leading-tight truncate max-w-full px-1">{item.label}</span>
              {item.active && (
                <span className="absolute top-0 inset-x-3 h-0.5 rounded-full bg-[#0F4C3A]" />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function InnerShell({
  children,
  forceStorefrontChrome = false,
}: {
  children: React.ReactNode;
  forceStorefrontChrome?: boolean;
}) {
  const pathname = usePathname();
  const { isTenantContext } = useStorefront();

  const isTrustPageOnPlatform = !forceStorefrontChrome && !isTenantContext && TRUST_PATHS.has(pathname || "");

  if (isTrustPageOnPlatform) {
    return (
      <div className="flex flex-col min-h-dvh overflow-x-clip bg-white">
        <SaaSNavbar />
        <main className="flex-1">{children}</main>
        <SaaSFooter />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-dvh overflow-x-clip bg-[#F8FAFC] pb-16 md:pb-0">
      <TopBar />
      <Header />
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}

export default function StorefrontShell({
  children,
  initialTenantSlug = null,
  initialCustomDomain = null,
  initialHasQueryTenant = false,
  forceStorefrontChrome = false,
  initialCatalog = null,
}: {
  children: React.ReactNode;
  initialTenantSlug?: string | null;
  initialCustomDomain?: string | null;
  initialHasQueryTenant?: boolean;
  forceStorefrontChrome?: boolean;
  initialCatalog?: InitialStorefrontCatalog | null;
}) {
  return (
    <StorefrontProvider
      initialTenantSlug={initialTenantSlug}
      initialCustomDomain={initialCustomDomain}
      initialHasQueryTenant={initialHasQueryTenant}
      initialCatalog={initialCatalog}
    >
      <InnerShell forceStorefrontChrome={forceStorefrontChrome}>{children}</InnerShell>
    </StorefrontProvider>
  );
}
