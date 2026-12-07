import { headers } from "next/headers";
import StorefrontShell from "../../components/storefront/StorefrontShell";

export default async function StorefrontLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  const customDomain = headersList.get("x-tenant-custom-domain");

  return (
    <StorefrontShell
      initialTenantSlug={tenantSlug}
      initialCustomDomain={customDomain}
    >
      {children}
    </StorefrontShell>
  );
}
