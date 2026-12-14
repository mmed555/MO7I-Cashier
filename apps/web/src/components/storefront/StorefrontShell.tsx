"use client";

import { usePathname } from "next/navigation";
import TopBar from "@/components/TopBar";
import Header from "@/components/Header";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SaaSNavbar from "@/components/saas/SaaSNavbar";
import SaaSFooter from "@/components/saas/SaaSFooter";
import type { InitialStorefrontCatalog } from "@/lib/storefront-server";
import { StorefrontProvider, useStorefront } from "./StorefrontProvider";

const TRUST_PATHS = new Set([
  "/terms",
  "/privacy",
  "/contact",
  "/about",
  "/returns",
  "/return-policy",
]);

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
      <div className="flex flex-col min-h-screen overflow-x-hidden bg-white">
        <SaaSNavbar />
        <main className="flex-1">{children}</main>
        <SaaSFooter />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen overflow-x-hidden">
      <TopBar />
      <Header />
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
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
