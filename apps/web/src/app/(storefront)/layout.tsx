import { headers } from "next/headers";
import StorefrontShell from "../../components/storefront/StorefrontShell";
import { fetchInitialStorefrontCatalog } from "@/lib/storefront-server";

export default async function StorefrontLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  const customDomain = headersList.get("x-tenant-custom-domain");
  const initialCatalog = await fetchInitialStorefrontCatalog({ slug: tenantSlug, customDomain });

  return (
    <StorefrontShell
      initialTenantSlug={tenantSlug}
      initialCustomDomain={customDomain}
      initialCatalog={initialCatalog}
    >
      {children}
    </StorefrontShell>
  );
}
