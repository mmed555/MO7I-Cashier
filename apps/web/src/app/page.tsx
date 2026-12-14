import { headers } from "next/headers";
import SaaSPlatformLandingPage from "@/components/saas/SaaSPlatformLandingPage";
import StorefrontHomeView from "@/components/storefront/StorefrontHomeView";
import StorefrontShell from "@/components/storefront/StorefrontShell";
import { fetchInitialStorefrontCatalog } from "@/lib/storefront-server";

export default async function RootHomePage({
  searchParams,
}: {
  searchParams?: Promise<{ mode?: string; tenant?: string }>;
}) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  const customDomain = headersList.get("x-tenant-custom-domain");
  const params = searchParams ? await searchParams : {};

  // When explicitly requesting storefront mode, or accessed via tenant subdomain/custom domain:
  if (tenantSlug || customDomain || params.mode === "storefront" || params.tenant) {
    const resolvedSlug = params.tenant || tenantSlug || (params.mode === "storefront" ? "store" : null);
    const hasQueryTenant = Boolean(!tenantSlug && !customDomain && (params.tenant || params.mode === "storefront"));
    const initialCatalog = await fetchInitialStorefrontCatalog({ slug: resolvedSlug, customDomain });
    return (
      <StorefrontShell
        initialTenantSlug={resolvedSlug}
        initialCustomDomain={customDomain}
        initialHasQueryTenant={hasQueryTenant}
        initialCatalog={initialCatalog}
        forceStorefrontChrome
      >
        <StorefrontHomeView />
      </StorefrontShell>
    );
  }

  // Root platform domain (casher.app, mo7i-cashier.com, localhost):
  return <SaaSPlatformLandingPage />;
}
