import { headers } from "next/headers";
import { StorefrontNotFoundView } from "@/components/errors/StorefrontNotFoundView";
import { fetchInitialStorefrontCatalog } from "@/lib/storefront-server";

export const dynamic = "force-dynamic";

export default async function StorefrontNotFoundPage() {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  const customDomain = headersList.get("x-tenant-custom-domain");
  const initialCatalog = await fetchInitialStorefrontCatalog({
    slug: tenantSlug,
    customDomain,
  });

  return <StorefrontNotFoundView store={initialCatalog?.store ?? null} />;
}
