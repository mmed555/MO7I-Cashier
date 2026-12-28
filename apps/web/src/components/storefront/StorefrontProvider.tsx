"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { API_BASE } from "@/lib/api";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { buildInitialCatalogKey, type InitialStorefrontCatalog } from "@/lib/storefront-server";
import { buildTenantHref } from "@/lib/round7-helpers";
import { calcTax, currencySymbol, formatCurrency, type VatMode } from "@/lib/store-currency";
import type {
  StoreContact,
  StoreLogos,
  StorePolicies,
} from "@/lib/store-settings-types";

export interface StorefrontStoreInfo {
  id: number;
  name: string;
  store_name_en?: string | null;
  tagline?: string | null;
  about_us?: string | null;
  slug: string;
  subdomain?: string | null;
  business_type?: string | null;
  phone?: string | null;
  address?: string | null;
  logo_url?: string | null;
  currency: string;
  currency_symbol?: string;
  vat_rate: number;
  vat_mode: VatMode;
  primary_color?: string | null;
  secondary_color?: string | null;
  logos?: Partial<StoreLogos> | null;
  contact?: Partial<StoreContact> | null;
  policies?: Partial<StorePolicies> | null;
}

export interface StorefrontCategory {
  id: number;
  name: string;
  name_en?: string | null;
  slug?: string | null;
}

export interface StorefrontProductImage {
  id?: number;
  product_id?: number;
  product_unit_id?: number | null;
  url: string;
  thumbnail_url?: string | null;
  alt_text?: string | null;
  is_primary?: boolean;
  sort_order?: number;
}

export interface StorefrontProductUnit {
  id?: number | null;
  product_id?: number;
  name: string;
  unit_type?: string;
  factor: number;
  barcode?: string | null;
  is_default_sale?: boolean;
  show_in_store?: boolean;
  price: number;
  selling_price?: number;
  available_stock?: number;
  stock_in_unit?: number;
  image_url?: string | null;
  thumbnail_url?: string | null;
  images?: StorefrontProductImage[];
}

export interface StorefrontBrand {
  id: number;
  name: string;
  name_en?: string | null;
  slug?: string | null;
  logo_url?: string | null;
}

export interface StorefrontFamilyAxisValue {
  id: number;
  attribute_id: number;
  value: string;
  color_hex?: string | null;
  sort_order?: number;
}

export interface StorefrontFamilyAxis {
  id: number;
  name: string;
  code: string;
  sort_order?: number;
  values: StorefrontFamilyAxisValue[];
}

export interface StorefrontFamilyAttributeAssignment {
  attribute_id: number;
  attribute_name: string;
  attribute_code: string;
  attribute_value_id: number;
  value: string;
  color_hex?: string | null;
}

export interface StorefrontProduct {
  id: number;
  name: string;
  sku?: string | null;
  barcode?: string | null;
  category: string;
  category_id?: number | null;
  price: number;
  sale_price?: number;
  selling_price?: number;
  stock_quantity: number;
  unit?: string | null;
  brand_id?: number | null;
  brand?: string | null;
  product_family_id?: number | null;
  description?: string | null;
  image_url?: string | null;
  thumbnail_url?: string | null;
  images?: StorefrontProductImage[];
  units?: StorefrontProductUnit[];
}

export interface StorefrontProductFamilyMember extends Omit<StorefrontProduct, "brand" | "category"> {
  product_family_id?: number | null;
  variant_signature?: string | null;
  brand?: StorefrontBrand | string | null;
  category?: StorefrontCategory | string | null;
  is_active?: boolean;
  attribute_values?: StorefrontFamilyAttributeAssignment[];
}

export interface StorefrontProductFamily {
  id: number;
  tenant_id?: number;
  name: string;
  name_en?: string | null;
  slug: string;
  description?: string | null;
  category_id?: number | null;
  category?: StorefrontCategory | null;
  brand_id?: number | null;
  brand?: StorefrontBrand | null;
  primary_image_url?: string | null;
  is_taxable?: boolean;
  show_in_store?: boolean;
  is_active?: boolean;
  axes: StorefrontFamilyAxis[];
  members_count: number;
  active_members_count?: number;
  total_stock_quantity?: number;
  price_min: number | null;
  price_max: number | null;
  members: StorefrontProductFamilyMember[];
}

export interface StorefrontPromotion {
  id: number;
  name: string;
  type?: string | null;
  rules_payload?: Record<string, unknown> | null;
  start_date?: string | null;
  end_date?: string | null;
  description?: string | null;
}

export interface StorefrontCartItem {
  cartKey?: string;
  productId: number;
  productUnitId?: number | null;
  factor?: number;
  name: string;
  price: number;
  qty: number;
  unit: string;
  image_url?: string | null;
}

export function getStorefrontCartKey(item: Pick<StorefrontCartItem, "cartKey" | "productId" | "productUnitId" | "unit">): string {
  return item.cartKey || `${item.productId}::${item.productUnitId ?? item.unit}`;
}

export interface CustomerAddress {
  id: string;
  label: string;
  city: string;
  details: string;
  phone: string;
  isDefault: boolean;
}

export interface CustomerOrderItem {
  id: number;
  name: string;
  price: number;
  qty: number;
  unit: string;
  image_url?: string | null;
}

export interface CustomerOrderRecord {
  id: string;
  date: string;
  status: string;
  paymentMethod: string;
  shippingAddress: string;
  subtotal: number;
  tax: number;
  total: number;
  items: CustomerOrderItem[];
}

export interface StorefrontCustomer {
  name: string;
  email: string;
  phone: string;
  addresses: CustomerAddress[];
  orders: CustomerOrderRecord[];
  walletBalance: number;
  loyaltyPoints: number;
}

interface StorefrontContextValue {
  tenantSlug: string | null;
  customDomain: string | null;
  isTenantContext: boolean;
  hasQueryTenant: boolean;
  storageReady: boolean;
  store: StorefrontStoreInfo | null;
  categories: StorefrontCategory[];
  brands: StorefrontBrand[];
  productFamilies: StorefrontProductFamily[];
  products: StorefrontProduct[];
  promotions: StorefrontPromotion[];
  selectedBrandId: number | null;
  setSelectedBrandId: (brandId: number | null) => void;
  loading: boolean;
  storeUnavailable: boolean;
  currencyCode: string;
  currencyLabel: string;
  formatPrice: (amount: number | string | null | undefined) => string;
  storeHref: (path: string) => string;
  // Cart
  cartItems: StorefrontCartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartTax: { tax: number; net: number; gross: number };
  cartTotal: number;
  addToCart: (product: StorefrontProduct, qty?: number, unit?: StorefrontProductUnit | null) => void;
  updateCartQty: (itemKeyOrProductId: number | string, deltaOrQty: number, mode?: "delta" | "set") => void;
  removeFromCart: (itemKeyOrProductId: number | string) => void;
  clearCart: () => void;
  // Wishlist & Compare
  wishlistIds: number[];
  toggleWishlist: (productId: number) => void;
  isWishlisted: (productId: number) => boolean;
  compareIds: number[];
  toggleCompare: (productId: number) => void;
  removeFromCompare: (productId: number) => void;
  // Customer session (starts null — never pre-authenticated)
  customer: StorefrontCustomer | null;
  loginCustomer: (payload: { name: string; email: string; phone: string }) => void;
  logoutCustomer: () => void;
  updateCustomerProfile: (patch: { name?: string; email?: string; phone?: string }) => void;
  addCustomerAddress: (addr: Omit<CustomerAddress, "id">) => void;
  removeCustomerAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;
  recordCustomerOrder: (order: CustomerOrderRecord) => void;
}

const StorefrontContext = createContext<StorefrontContextValue | null>(null);

const RESERVED_PLATFORM_HOSTS = new Set([
  "casher.app",
  "www.casher.app",
  "mo7i-cashier.com",
  "www.mo7i-cashier.com",
  "cashier.muqtaren.com",
  "muqtaren.com",
  "www.muqtaren.com",
  "localhost",
  "127.0.0.1",
]);

const RESERVED_LABELS = new Set([
  "cashier",
  "www",
  "api",
  "admin",
  "super-admin",
  "app",
  "landing",
]);

function detectClientTenant(): { slug: string | null; fromQuery: boolean } {
  if (typeof window === "undefined") return { slug: null, fromQuery: false };

  const params = new URLSearchParams(window.location.search);
  const queryTenant = params.get("tenant")?.trim();
  if (queryTenant) {
    return { slug: queryTenant, fromQuery: true };
  }
  if (params.get("mode") === "storefront") {
    return { slug: "store", fromQuery: true };
  }

  const pathname = window.location.pathname;
  if (pathname === "/store" || pathname === "/demo" || pathname === "/demo-store") {
    return { slug: "store", fromQuery: false };
  }

  const host = window.location.hostname.toLowerCase();
  if (RESERVED_PLATFORM_HOSTS.has(host)) {
    return { slug: null, fromQuery: false };
  }

  const parts = host.split(".");
  if (parts.length === 2 && parts[1] === "localhost" && !RESERVED_LABELS.has(parts[0])) {
    return { slug: parts[0], fromQuery: false };
  }
  if (
    parts.length === 3 &&
    ((parts[1] === "muqtaren" && parts[2] === "com") ||
      (parts[1] === "casher" && parts[2] === "app") ||
      (parts[1] === "mo7i-cashier" && parts[2] === "com")) &&
    !RESERVED_LABELS.has(parts[0])
  ) {
    return { slug: parts[0], fromQuery: false };
  }

  return { slug: null, fromQuery: false };
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // ignore quota errors
  }
}

const EMPTY_CATEGORIES: StorefrontCategory[] = [];
const EMPTY_BRANDS: StorefrontBrand[] = [];
const EMPTY_PRODUCT_FAMILIES: StorefrontProductFamily[] = [];
const EMPTY_PRODUCTS: StorefrontProduct[] = [];
const EMPTY_PROMOTIONS: StorefrontPromotion[] = [];

type CachedCatalogState = {
  store: StorefrontStoreInfo;
  categories: StorefrontCategory[];
  brands?: StorefrontBrand[];
  productFamilies?: StorefrontProductFamily[];
  products: StorefrontProduct[];
  promotions: StorefrontPromotion[];
};

const catalogMemoryCache = new Map<string, CachedCatalogState>();

function readCachedCatalog(requestKey: string): CachedCatalogState | null {
  if (!requestKey) return null;
  const inMem = catalogMemoryCache.get(requestKey);
  if (inMem) return inMem;
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(`muqtaren_catalog_${requestKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedCatalogState;
    if (parsed?.store) {
      catalogMemoryCache.set(requestKey, parsed);
      return parsed;
    }
  } catch {
    // ignore invalid cache
  }
  return null;
}

function writeCachedCatalog(requestKey: string, payload: CachedCatalogState): void {
  if (!requestKey) return;
  catalogMemoryCache.set(requestKey, payload);
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(`muqtaren_catalog_${requestKey}`, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

const LOCATION_EVENT = "casher:locationchange";
let historyHookRefCount = 0;
let origPushState: History["pushState"] | null = null;
let origReplaceState: History["replaceState"] | null = null;

function notifyLocationListeners() {
  if (typeof window === "undefined") return;
  queueMicrotask(() => {
    window.dispatchEvent(new Event(LOCATION_EVENT));
  });
}

function subscribeLocation(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  if (historyHookRefCount === 0) {
    origPushState = window.history.pushState.bind(window.history);
    origReplaceState = window.history.replaceState.bind(window.history);
    window.history.pushState = function (...args) {
      const result = origPushState?.apply(this, args);
      notifyLocationListeners();
      return result;
    };
    window.history.replaceState = function (...args) {
      const result = origReplaceState?.apply(this, args);
      notifyLocationListeners();
      return result;
    };
  }
  historyHookRefCount += 1;

  window.addEventListener("popstate", callback);
  window.addEventListener("hashchange", callback);
  window.addEventListener(LOCATION_EVENT, callback);

  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener("hashchange", callback);
    window.removeEventListener(LOCATION_EVENT, callback);
    historyHookRefCount = Math.max(0, historyHookRefCount - 1);
    if (historyHookRefCount === 0 && origPushState && origReplaceState) {
      window.history.pushState = origPushState;
      window.history.replaceState = origReplaceState;
      origPushState = null;
      origReplaceState = null;
    }
  };
}

function getClientTenantSnapshot(): string {
  const detected = detectClientTenant();
  if (!detected.slug) return "";
  return `${detected.fromQuery ? "query" : "auto"}:${detected.slug}`;
}

function getServerTenantSnapshot(): string {
  return "";
}

export function StorefrontProvider({
  children,
  initialTenantSlug = null,
  initialCustomDomain = null,
  initialHasQueryTenant = false,
  initialCatalog = null,
}: {
  children: React.ReactNode;
  initialTenantSlug?: string | null;
  initialCustomDomain?: string | null;
  initialHasQueryTenant?: boolean;
  /** Catalog resolved on the server so the first paint already carries the real store identity (R8-6). */
  initialCatalog?: InitialStorefrontCatalog | null;
}) {
  const clientTenantKey = useSyncExternalStore(
    subscribeLocation,
    getClientTenantSnapshot,
    getServerTenantSnapshot
  );

  const clientFromQuery = clientTenantKey.startsWith("query:");
  const clientSlug = clientTenantKey ? clientTenantKey.slice(clientTenantKey.indexOf(":") + 1) : null;

  const effectiveSlug =
    clientFromQuery && clientSlug ? clientSlug : initialTenantSlug || clientSlug || null;
  const customDomain = initialCustomDomain;
  const hasQueryTenant =
    (clientFromQuery && Boolean(clientSlug)) ||
    (initialHasQueryTenant && Boolean(effectiveSlug));

  const isTenantContext = Boolean(effectiveSlug || customDomain);
  const storageScope = effectiveSlug || customDomain || "platform";
  const requestKey = isTenantContext ? `${effectiveSlug ?? ""}|${customDomain ?? ""}` : "";

  const [fetchState, setFetchState] = useState<{
    key: string;
    store: StorefrontStoreInfo | null;
    categories: StorefrontCategory[];
    brands: StorefrontBrand[];
    productFamilies: StorefrontProductFamily[];
    products: StorefrontProduct[];
    promotions: StorefrontPromotion[];
    unavailable: boolean;
  }>(() => {
    if (initialCatalog?.store) {
      return {
        key: buildInitialCatalogKey(initialTenantSlug, initialCustomDomain),
        store: initialCatalog.store,
        categories: initialCatalog.categories,
        brands: Array.isArray(initialCatalog.brands) ? initialCatalog.brands : EMPTY_BRANDS,
        productFamilies: Array.isArray(initialCatalog.product_families)
          ? initialCatalog.product_families
          : EMPTY_PRODUCT_FAMILIES,
        products: initialCatalog.products,
        promotions: initialCatalog.promotions,
        unavailable: false,
      };
    }
    return {
      key: "",
      store: null,
      categories: EMPTY_CATEGORIES,
      brands: EMPTY_BRANDS,
      productFamilies: EMPTY_PRODUCT_FAMILIES,
      products: EMPTY_PRODUCTS,
      promotions: EMPTY_PROMOTIONS,
      unavailable: false,
    };
  });

  const [selectedBrandId, setSelectedBrandId] = useState<number | null>(null);

  const [cartItems, setCartItems] = useState<StorefrontCartItem[]>([]);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [customer, setCustomer] = useState<StorefrontCustomer | null>(null);
  const [loadedScope, setLoadedScope] = useState<string>("");

  // Load tenant-scoped persisted cart/wishlist/compare/customer asynchronously
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      const savedCart = safeReadJson<StorefrontCartItem[]>(`muqtaren_cart_${storageScope}`, []);
      const savedWish = safeReadJson<number[]>(`muqtaren_wishlist_${storageScope}`, []);
      const savedComp = safeReadJson<number[]>(`muqtaren_compare_${storageScope}`, []);
      const savedCustomer = safeReadJson<StorefrontCustomer | null>(
        `muqtaren_customer_${storageScope}`,
        null
      );

      setCartItems(Array.isArray(savedCart) ? savedCart : []);
      setWishlistIds(Array.isArray(savedWish) ? savedWish : []);
      setCompareIds(Array.isArray(savedComp) ? savedComp : []);
      setCustomer(savedCustomer && typeof savedCustomer === "object" ? savedCustomer : null);
      setLoadedScope(storageScope);
    });
    return () => {
      cancelled = true;
    };
  }, [storageScope]);

  const storageReady = loadedScope === storageScope;

  useEffect(() => {
    if (!storageReady) return;
    safeWriteJson(`muqtaren_cart_${storageScope}`, cartItems);
  }, [cartItems, storageScope, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    safeWriteJson(`muqtaren_wishlist_${storageScope}`, wishlistIds);
  }, [wishlistIds, storageScope, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    safeWriteJson(`muqtaren_compare_${storageScope}`, compareIds);
  }, [compareIds, storageScope, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    safeWriteJson(`muqtaren_customer_${storageScope}`, customer);
  }, [customer, storageScope, storageReady]);

  // Hydrate cached store identity immediately and fetch fresh public storefront catalog
  useEffect(() => {
    if (!isTenantContext) return;

    let cancelled = false;
    const cached = readCachedCatalog(requestKey);
    if (cached) {
      Promise.resolve().then(() => {
        if (cancelled) return;
        setFetchState((prev) =>
          prev.key === requestKey && prev.store
            ? prev
            : {
                key: requestKey,
                store: cached.store,
                categories: cached.categories,
                brands: Array.isArray(cached.brands) ? cached.brands : EMPTY_BRANDS,
                productFamilies: Array.isArray(cached.productFamilies)
                  ? cached.productFamilies
                  : EMPTY_PRODUCT_FAMILIES,
                products: cached.products,
                promotions: cached.promotions,
                unavailable: false,
              }
        );
      });
    }

    const controller = new AbortController();

    const query = effectiveSlug ? `?tenant=${encodeURIComponent(effectiveSlug)}` : "";
    const headers: Record<string, string> = { Accept: "application/json" };
    if (effectiveSlug) headers["X-Tenant-Slug"] = effectiveSlug;
    if (customDomain) headers["X-Tenant-Custom-Domain"] = customDomain;

    fetch(`${API_BASE}/public/storefront${query}`, {
      headers,
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.json();
      })
      .then((payload) => {
        if (cancelled) return;
        const data = payload?.data;
        if (!data?.store) {
          setFetchState({
            key: requestKey,
            store: null,
            categories: EMPTY_CATEGORIES,
            brands: EMPTY_BRANDS,
            productFamilies: EMPTY_PRODUCT_FAMILIES,
            products: EMPTY_PRODUCTS,
            promotions: EMPTY_PROMOTIONS,
            unavailable: true,
          });
          return;
        }
        const nextState: Required<CachedCatalogState> = {
          store: data.store,
          categories: Array.isArray(data.categories) ? data.categories : EMPTY_CATEGORIES,
          brands: Array.isArray(data.brands) ? data.brands : EMPTY_BRANDS,
          productFamilies: Array.isArray(data.product_families)
            ? data.product_families
            : EMPTY_PRODUCT_FAMILIES,
          products: Array.isArray(data.products) ? data.products : EMPTY_PRODUCTS,
          promotions: Array.isArray(data.promotions) ? data.promotions : EMPTY_PROMOTIONS,
        };
        writeCachedCatalog(requestKey, nextState);
        setFetchState({
          key: requestKey,
          ...nextState,
          unavailable: false,
        });
      })
      .catch((err: unknown) => {
        if (cancelled || (err as { name?: string })?.name === "AbortError") return;
        if (cached) return;
        setFetchState({
          key: requestKey,
          store: null,
          categories: EMPTY_CATEGORIES,
          brands: EMPTY_BRANDS,
          productFamilies: EMPTY_PRODUCT_FAMILIES,
          products: EMPTY_PRODUCTS,
          promotions: EMPTY_PROMOTIONS,
          unavailable: true,
        });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [isTenantContext, effectiveSlug, customDomain, requestKey]);

  const loading = isTenantContext && fetchState.key !== requestKey;
  const store = isTenantContext && fetchState.key === requestKey ? fetchState.store : null;
  const categories =
    isTenantContext && fetchState.key === requestKey ? fetchState.categories : EMPTY_CATEGORIES;
  const brands =
    isTenantContext && fetchState.key === requestKey ? fetchState.brands : EMPTY_BRANDS;
  const productFamilies =
    isTenantContext && fetchState.key === requestKey
      ? fetchState.productFamilies
      : EMPTY_PRODUCT_FAMILIES;
  const products =
    isTenantContext && fetchState.key === requestKey ? fetchState.products : EMPTY_PRODUCTS;
  const promotions =
    isTenantContext && fetchState.key === requestKey ? fetchState.promotions : EMPTY_PROMOTIONS;
  const storeUnavailable =
    isTenantContext && fetchState.key === requestKey ? fetchState.unavailable : false;

  // Apply tenant brand identity (title, favicon, primary color) on storefront pages
  useEffect(() => {
    if (!isTenantContext || !store || typeof document === "undefined") return;

    const previousTitle = document.title;
    const subtitle = store.tagline?.trim() || store.store_name_en?.trim() || "";
    document.title = subtitle ? `${store.name} | ${subtitle}` : store.name;

    const rawIcon = store.logos?.favicon || store.logos?.logo_primary || store.logo_url || null;
    const resolvedIcon = rawIcon ? resolveMediaPreviewUrl(rawIcon) || rawIcon : null;
    let createdIconLink: HTMLLinkElement | null = null;

    if (resolvedIcon) {
      let iconLink = document.querySelector<HTMLLinkElement>('link[data-tenant-favicon="true"]');
      if (!iconLink) {
        iconLink = document.createElement("link");
        iconLink.rel = "icon";
        iconLink.setAttribute("data-tenant-favicon", "true");
        document.head.appendChild(iconLink);
        createdIconLink = iconLink;
      }
      iconLink.href = resolvedIcon;
    }

    if (store.primary_color && /^#[0-9a-fA-F]{3,8}$/.test(store.primary_color)) {
      document.documentElement.style.setProperty("--mq-store-primary", store.primary_color);
    }

    return () => {
      document.documentElement.style.removeProperty("--mq-store-primary");
      if (createdIconLink && createdIconLink.parentNode) {
        createdIconLink.parentNode.removeChild(createdIconLink);
      }
      document.title = previousTitle;
    };
  }, [isTenantContext, store]);

  const currencyCode = (store?.currency || "SAR").toUpperCase();
  const currencyLabel = currencySymbol(currencyCode);
  const vatRate = Number(store?.vat_rate ?? 15);
  const vatMode: VatMode = store?.vat_mode === "exclusive" ? "exclusive" : "inclusive";

  const formatPrice = useCallback(
    (amount: number | string | null | undefined) => formatCurrency(amount, currencyCode),
    [currencyCode]
  );

  const storeHref = useCallback(
    (path: string) => buildTenantHref(path, effectiveSlug, hasQueryTenant),
    [hasQueryTenant, effectiveSlug]
  );

  const addToCart = useCallback(
    (product: StorefrontProduct, qty = 1, explicitUnit: StorefrontProductUnit | null = null) => {
      const resolvedUnit =
        explicitUnit ??
        product.units?.find((u) => u.is_default_sale) ??
        product.units?.[0] ??
        null;

      const unitName = resolvedUnit?.name || product.unit || "قطعة";
      const productUnitId = resolvedUnit?.id ?? null;
      const factor = Number(resolvedUnit?.factor ?? 1) || 1;
      const cartKey = `${product.id}::${productUnitId ?? unitName}`;

      const unitPrice = Number(
        resolvedUnit?.price ??
          resolvedUnit?.selling_price ??
          product.price ??
          product.selling_price ??
          product.sale_price ??
          0
      );

      const rawImg =
        resolvedUnit?.thumbnail_url ||
        resolvedUnit?.image_url ||
        resolvedUnit?.images?.[0]?.thumbnail_url ||
        resolvedUnit?.images?.[0]?.url ||
        product.thumbnail_url ||
        product.image_url ||
        product.images?.[0]?.thumbnail_url ||
        product.images?.[0]?.url ||
        null;
      const resolvedImg = resolveMediaPreviewUrl(rawImg);

      setCartItems((prev) => {
        const idx = prev.findIndex((item) => getStorefrontCartKey(item) === cartKey);
        if (idx >= 0) {
          return prev.map((item, i) =>
            i === idx
              ? {
                  ...item,
                  cartKey,
                  productUnitId,
                  factor,
                  unit: unitName,
                  qty: item.qty + qty,
                  price: unitPrice,
                  image_url: resolvedImg ?? item.image_url,
                }
              : item
          );
        }
        return [
          ...prev,
          {
            cartKey,
            productId: product.id,
            productUnitId,
            factor,
            name: product.name,
            price: unitPrice,
            qty,
            unit: unitName,
            image_url: resolvedImg,
          },
        ];
      });
    },
    []
  );

  const updateCartQty = useCallback(
    (
      itemKeyOrProductId: number | string,
      deltaOrQty: number,
      mode: "delta" | "set" = "delta"
    ) => {
      const matches = (item: StorefrontCartItem) =>
        typeof itemKeyOrProductId === "string"
          ? getStorefrontCartKey(item) === itemKeyOrProductId
          : item.productId === itemKeyOrProductId;

      setCartItems((prev) =>
        prev
          .map((item) => {
            if (!matches(item)) return item;
            const nextQty = mode === "set" ? deltaOrQty : item.qty + deltaOrQty;
            return { ...item, qty: Math.max(0, nextQty) };
          })
          .filter((item) => item.qty > 0)
      );
    },
    []
  );

  const removeFromCart = useCallback((itemKeyOrProductId: number | string) => {
    setCartItems((prev) =>
      prev.filter((item) =>
        typeof itemKeyOrProductId === "string"
          ? getStorefrontCartKey(item) !== itemKeyOrProductId
          : item.productId !== itemKeyOrProductId
      )
    );
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
  }, []);

  const toggleWishlist = useCallback((productId: number) => {
    setWishlistIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  }, []);

  const isWishlisted = useCallback(
    (productId: number) => wishlistIds.includes(productId),
    [wishlistIds]
  );

  const toggleCompare = useCallback((productId: number) => {
    setCompareIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : prev.length >= 4
          ? [...prev.slice(1), productId]
          : [...prev, productId]
    );
  }, []);

  const removeFromCompare = useCallback((productId: number) => {
    setCompareIds((prev) => prev.filter((id) => id !== productId));
  }, []);

  const loginCustomer = useCallback((payload: { name: string; email: string; phone: string }) => {
    setCustomer({
      name: payload.name.trim(),
      email: payload.email.trim(),
      phone: payload.phone.trim(),
      addresses: [],
      orders: [],
      walletBalance: 0,
      loyaltyPoints: 0,
    });
  }, []);

  const logoutCustomer = useCallback(() => {
    setCustomer(null);
  }, []);

  const updateCustomerProfile = useCallback(
    (patch: { name?: string; email?: string; phone?: string }) => {
      setCustomer((prev) => (prev ? { ...prev, ...patch } : prev));
    },
    []
  );

  const addCustomerAddress = useCallback((addr: Omit<CustomerAddress, "id">) => {
    const id = `addr-${Date.now()}`;
    setCustomer((prev) => {
      if (!prev) return prev;
      const shouldDefault = addr.isDefault || prev.addresses.length === 0;
      const normalized = prev.addresses.map((a) => ({
        ...a,
        isDefault: shouldDefault ? false : a.isDefault,
      }));
      return {
        ...prev,
        addresses: [...normalized, { ...addr, id, isDefault: shouldDefault }],
      };
    });
  }, []);

  const removeCustomerAddress = useCallback((id: string) => {
    setCustomer((prev) => {
      if (!prev) return prev;
      const filtered = prev.addresses.filter((a) => a.id !== id);
      if (filtered.length > 0 && !filtered.some((a) => a.isDefault)) {
        filtered[0] = { ...filtered[0], isDefault: true };
      }
      return { ...prev, addresses: filtered };
    });
  }, []);

  const setDefaultAddress = useCallback((id: string) => {
    setCustomer((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        addresses: prev.addresses.map((a) => ({ ...a, isDefault: a.id === id })),
      };
    });
  }, []);

  const recordCustomerOrder = useCallback((order: CustomerOrderRecord) => {
    setCustomer((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        orders: [order, ...prev.orders],
      };
    });
  }, []);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.qty, 0),
    [cartItems]
  );

  const cartSubtotal = useMemo(
    () => Math.round(cartItems.reduce((sum, item) => sum + item.price * item.qty, 0) * 100) / 100,
    [cartItems]
  );

  const cartTax = useMemo(
    () => calcTax(cartSubtotal, vatRate, vatMode),
    [cartSubtotal, vatRate, vatMode]
  );

  const cartTotal = cartTax.gross;

  const value: StorefrontContextValue = {
    tenantSlug: effectiveSlug,
    customDomain,
    isTenantContext,
    hasQueryTenant,
    storageReady,
    store,
    categories,
    brands,
    productFamilies,
    products,
    promotions,
    selectedBrandId,
    setSelectedBrandId,
    loading,
    storeUnavailable,
    currencyCode,
    currencyLabel,
    formatPrice,
    storeHref,
    cartItems,
    cartCount,
    cartSubtotal,
    cartTax,
    cartTotal,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    wishlistIds,
    toggleWishlist,
    isWishlisted,
    compareIds,
    toggleCompare,
    removeFromCompare,
    customer,
    loginCustomer,
    logoutCustomer,
    updateCustomerProfile,
    addCustomerAddress,
    removeCustomerAddress,
    setDefaultAddress,
    recordCustomerOrder,
  };

  return <StorefrontContext.Provider value={value}>{children}</StorefrontContext.Provider>;
}

export function useStorefront(): StorefrontContextValue {
  const ctx = useContext(StorefrontContext);
  if (!ctx) {
    throw new Error("useStorefront must be used inside StorefrontProvider");
  }
  return ctx;
}
