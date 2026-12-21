/**
 * Server-side storefront catalog loader (R8-6).
 *
 * The storefront provider used to start empty and fetch the catalog in the browser, so every full page
 * load painted grey skeletons and a generic "المتجر الإلكتروني" title before the real store identity
 * arrived. Server Components now call this helper and hand the result to the provider, so the very first
 * HTML already carries the correct store name, footer and categories.
 *
 * It never throws: any failure returns null and the provider falls back to its client-side fetch.
 */
import type {
  StorefrontBrand,
  StorefrontCategory,
  StorefrontProduct,
  StorefrontProductFamily,
  StorefrontPromotion,
  StorefrontStoreInfo,
} from "@/components/storefront/StorefrontProvider";

export interface InitialStorefrontCatalog {
  store: StorefrontStoreInfo;
  categories: StorefrontCategory[];
  brands: StorefrontBrand[];
  product_families: StorefrontProductFamily[];
  products: StorefrontProduct[];
  promotions: StorefrontPromotion[];
}

/** Mirrors the provider's `requestKey` so seeded state is only used for the matching tenant. */
export function buildInitialCatalogKey(slug: string | null | undefined, customDomain: string | null | undefined): string {
  if (!slug && !customDomain) return "";
  return `${slug ?? ""}|${customDomain ?? ""}`;
}

export function parseStorefrontCatalogPayload(payload: unknown): InitialStorefrontCatalog | null {
  const data = (payload as { data?: Record<string, unknown> } | null | undefined)?.data;
  if (!data || typeof data !== "object" || !data.store) return null;
  return {
    store: data.store as StorefrontStoreInfo,
    categories: Array.isArray(data.categories) ? (data.categories as StorefrontCategory[]) : [],
    brands: Array.isArray(data.brands) ? (data.brands as StorefrontBrand[]) : [],
    product_families: Array.isArray(data.product_families)
      ? (data.product_families as StorefrontProductFamily[])
      : [],
    products: Array.isArray(data.products) ? (data.products as StorefrontProduct[]) : [],
    promotions: Array.isArray(data.promotions) ? (data.promotions as StorefrontPromotion[]) : [],
  };
}

function defaultBackendOrigin(): string {
  return (
    process.env.BACKEND_ORIGIN ||
    process.env.NEXT_PUBLIC_BACKEND_ORIGIN ||
    "http://127.0.0.1:8001"
  ).replace(/\/+$/, "");
}

export async function fetchInitialStorefrontCatalog({
  slug,
  customDomain,
  origin,
  fetchImpl,
  timeoutMs = 2500,
}: {
  slug: string | null | undefined;
  customDomain: string | null | undefined;
  origin?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<InitialStorefrontCatalog | null> {
  if (!slug && !customDomain) return null;

  const base = (origin ?? defaultBackendOrigin()).replace(/\/+$/, "");
  const query = slug ? `?tenant=${encodeURIComponent(slug)}` : "";
  const headers: Record<string, string> = { Accept: "application/json" };
  if (slug) headers["X-Tenant-Slug"] = slug;
  if (customDomain) headers["X-Tenant-Custom-Domain"] = customDomain;

  try {
    const run = fetchImpl ?? fetch;
    const res = await run(`${base}/api/public/storefront${query}`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return parseStorefrontCatalogPayload(await res.json());
  } catch {
    return null;
  }
}
