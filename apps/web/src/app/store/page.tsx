import { headers } from "next/headers";
import StorefrontHomeView from "@/components/storefront/StorefrontHomeView";
import StorefrontShell from "@/components/storefront/StorefrontShell";

/**
 * Platform Host demo Storefront path (`/store` on cashier.muqtaren.com, etc.).
 * Tenant context comes from middleware (`x-tenant-slug` / DEMO_TENANT_SLUG).
 */
export default async function StoreDemoPage() {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug") || "store";
  const customDomain = headersList.get("x-tenant-custom-domain");

  return (
    <StorefrontShell
      initialTenantSlug={tenantSlug}
      initialCustomDomain={customDomain}
      forceStorefrontChrome
    >
      <StorefrontHomeView />
    </StorefrontShell>
  );
}
