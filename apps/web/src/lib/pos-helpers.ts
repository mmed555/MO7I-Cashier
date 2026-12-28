import type {
  PosProductBarcode,
  PosProductFamily,
  PosProductFamilyMember,
  PosProductImage,
  PosProductUnit,
} from "@/components/pos/FamilyVariantPickerDrawer";
import { resolveMediaPreviewUrl } from "./resolve-media-url";

export type PosInvoiceType = "retail" | "wholesale" | "delivery";
export type PosPaymentMethod = "cash" | "card" | "wallet" | "split" | "credit";

export interface PosProduct {
  id: number;
  name: string;
  sku?: string | null;
  barcode: string;
  sale_price: number;
  price?: number;
  wholesale_price?: number;
  category?: { name: string } | string;
  brand_id?: number | null;
  brand?: string | null;
  product_family_id?: number | null;
  stock_quantity?: number;
  stock?: number;
  unit?: string;
  is_scale_item?: boolean;
  image_url?: string | null;
  thumbnail_url?: string | null;
  images?: PosProductImage[];
  units?: PosProductUnit[];
}

export const POS_QUICK_PICK_CATEGORY = "بدون باركود";

export interface PosCartItem {
  cart_key: string;
  item_type?: "product" | "digital_service";
  product_id: number | null;
  product_unit_id?: number | null;
  digital_service_id?: number | null;
  digital_wallet_id?: number | null;
  customer_identifier?: string;
  customer_name?: string;
  service_amount?: number;
  service_fee?: number;
  name: string;
  barcode: string;
  unit_price: number;
  original_price: number;
  quantity: number;
  unit: string;
  conversion_factor: number;
  discount_amount: number;
  subtotal: number;
  is_scale?: boolean;
  image_url?: string | null;
  available_units?: PosProductUnit[];
  price_overridden?: boolean;
  line_price_mode?: PosInvoiceType;
}

export interface PosCustomer {
  id: number;
  code?: string | null;
  name: string;
  phone_1?: string | null;
  address?: string | null;
  current_balance?: number;
  credit_limit?: number;
  loyalty_points?: number;
  discount_percentage?: number;
  credit_status?: string | null;
}

export interface PosDeliveryAgent {
  id: number;
  name: string;
  phone?: string | null;
  vehicle_type?: string | null;
  status?: string | null;
  active_orders_count?: number;
}

export interface PosDeliveryDetails {
  agentId: number | null;
  fee: number;
  phone: string;
  address: string;
  notes: string;
}

export interface PosHistoryInvoiceItem {
  id?: number;
  product_name?: string;
  name?: string;
  unit_name?: string;
  unit?: string;
  quantity: number;
  unit_price: number;
  total_price?: number;
  subtotal?: number;
  customer_identifier?: string | null;
}

export interface PosHistoryInvoice {
  id?: number;
  invoice_no?: string;
  invoice_number?: string;
  invoice_type?: string;
  status?: string;
  payment_method?: string;
  client_name?: string;
  customer_name?: string;
  client_phone?: string | null;
  cashier?: { id?: number; name?: string | null } | null;
  cashier_name?: string | null;
  created_at?: string;
  subtotal?: number;
  discount_amount?: number;
  tax_amount?: number;
  delivery_fee?: number;
  total_net?: number;
  total_amount?: number;
  paid_amount?: number;
  change_amount?: number;
  remaining_amount?: number;
  notes?: string | null;
  items?: PosHistoryInvoiceItem[];
}

export interface PosToastItem {
  id: string;
  variant: "success" | "error" | "warning" | "info";
  title: string;
  description?: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}

export interface PosBarcodeEntry {
  product: PosProduct;
  unit: PosProductUnit;
}

export interface PosBarcodeIndex {
  exactMap: Map<string, PosBarcodeEntry>;
  lowerMap: Map<string, PosBarcodeEntry>;
  productById: Map<number, PosProduct>;
}

export interface PosBarcodeMatch {
  product: PosProduct;
  unit: PosProductUnit;
  qty: number;
  isScale: boolean;
}

export interface PersistedPosState {
  cart: PosCartItem[];
  customerId: number | null;
  customerName: string;
  invoiceType: PosInvoiceType;
  manualDiscount: number;
  savedAt: number;
}

export interface PosShiftSummary {
  id: number;
  tenant_shift_number?: number;
  status?: string;
  opened_at?: string;
  closed_at?: string | null;
  starting_cash?: number;
  cashier?: { name?: string | null } | null;
  cashier_name?: string | null;
}

export interface PosDrawerSummary {
  id?: number;
  current_balance: number;
  max_balance_limit: number;
  excess_amount: number;
  alert_needed?: boolean;
  is_limit_exceeded?: boolean;
  pending_change_requests_count?: number;
  safe?: { id?: number; name_ar?: string; name?: string } | null;
  shift?: { id?: number } | null;
  main_vault?: { id?: number; name_ar?: string; name?: string } | null;
}

export interface PosSuspendedLineItem {
  item_type?: "product" | "digital_service";
  product_id?: number | null;
  id?: number;
  product_unit_id?: number | null;
  digital_service_id?: number | null;
  digital_wallet_id?: number | null;
  customer_identifier?: string;
  customer_name?: string;
  service_amount?: number;
  service_fee?: number;
  product_name?: string;
  name?: string;
  barcode?: string;
  unit_name?: string;
  unit?: string;
  quantity?: number;
  qty?: number;
  price?: number;
  unit_price?: number;
  conversion_factor?: number;
  discount_amount?: number;
  image_url?: string | null;
}

export interface PosHeldInvoice {
  id: number;
  reference_number?: string;
  customer_id?: number | null;
  customer_name?: string;
  client_name?: string;
  total_amount?: number;
  created_at?: string;
  items?: PosSuspendedLineItem[] | string;
  items_data?: PosSuspendedLineItem[] | string;
  items_payload?: PosSuspendedLineItem[] | string;
}

export interface PosAppliedPromotion {
  id: number;
  name: string;
  discount?: number;
}

export interface PosAppliedCoupon {
  code: string;
  discount: number;
  valid?: boolean;
  message?: string;
}

export function extractBrandName(rawBrand: unknown): string | null {
  if (typeof rawBrand === "string") {
    const trimmed = rawBrand.trim();
    return trimmed ? trimmed : null;
  }
  if (rawBrand && typeof rawBrand === "object" && "name" in rawBrand) {
    const maybeName = (rawBrand as { name?: unknown }).name;
    if (typeof maybeName === "string" && maybeName.trim()) {
      return maybeName.trim();
    }
  }
  return null;
}

export function extractBrandId(rawBrandId: unknown, rawBrand: unknown): number | null {
  if (typeof rawBrandId === "number" && Number.isFinite(rawBrandId) && rawBrandId > 0) {
    return rawBrandId;
  }
  if (typeof rawBrandId === "string" && /^\d+$/.test(rawBrandId.trim())) {
    const parsed = Number(rawBrandId.trim());
    if (parsed > 0) return parsed;
  }
  if (rawBrand && typeof rawBrand === "object" && "id" in rawBrand) {
    const maybeId = (rawBrand as { id?: unknown }).id;
    if (typeof maybeId === "number" && Number.isFinite(maybeId) && maybeId > 0) {
      return maybeId;
    }
  }
  return null;
}

interface RawApiBarcode {
  id?: number | null;
  product_unit_id?: number | null;
  barcode?: unknown;
  type?: PosProductBarcode["type"];
  is_primary?: unknown;
}

interface RawApiUnit {
  id?: number | null;
  product_id?: number;
  name?: unknown;
  unit_type?: PosProductUnit["unit_type"];
  factor?: unknown;
  barcode?: string | null;
  barcodes?: RawApiBarcode[];
  is_default_sale?: unknown;
  selling_price?: unknown;
  price?: unknown;
  wholesale_price?: unknown;
  image_url?: string | null;
  image?: string | null;
  thumbnail_url?: string | null;
  images?: PosProductImage[];
  available_stock?: unknown;
}

export function normalizePosUnits(
  rawUnits: unknown,
  fallbackSalePrice: number,
  baseStock: number,
  fallbackUnitName: string,
): PosProductUnit[] {
  if (!Array.isArray(rawUnits)) return [];
  return rawUnits.map((raw) => {
    const u = (raw ?? {}) as RawApiUnit;
    const factor = Math.max(0.0001, Number(u.factor ?? 1));
    const barcodes: PosProductBarcode[] = Array.isArray(u.barcodes)
      ? u.barcodes
          .filter((bc): bc is RawApiBarcode & { barcode: string } =>
            Boolean(bc && typeof bc.barcode === "string" && bc.barcode.trim() !== ""),
          )
          .map((bc) => ({
            id: bc.id ?? null,
            product_unit_id: bc.product_unit_id ?? u.id ?? null,
            barcode: bc.barcode.trim(),
            type: bc.type || "manufacturer",
            is_primary: Boolean(bc.is_primary),
          }))
      : [];
    return {
      id: u.id ?? null,
      product_id: u.product_id ?? undefined,
      name: String(u.name || fallbackUnitName || "قطعة"),
      unit_type: u.unit_type || "base",
      factor,
      barcode: u.barcode || null,
      barcodes,
      is_default_sale: Boolean(u.is_default_sale),
      selling_price: Number(u.selling_price ?? u.price ?? fallbackSalePrice * factor),
      price: Number(u.price ?? u.selling_price ?? fallbackSalePrice * factor),
      wholesale_price:
        u.wholesale_price !== null && u.wholesale_price !== undefined
          ? Number(u.wholesale_price)
          : null,
      image_url: u.image_url || u.image || null,
      thumbnail_url: u.thumbnail_url || u.image_url || u.image || null,
      images: Array.isArray(u.images) ? u.images : [],
      available_stock:
        u.available_stock !== undefined
          ? Number(u.available_stock)
          : Number((baseStock / factor).toFixed(2)),
    };
  });
}

export function normalizeApiProduct(raw: Record<string, unknown>): PosProduct {
  const p = raw as {
    id?: unknown;
    name?: unknown;
    sku?: unknown;
    barcode?: unknown;
    sale_price?: unknown;
    selling_price?: unknown;
    price?: unknown;
    wholesale_price?: unknown;
    stock_quantity?: unknown;
    stock?: unknown;
    unit?: unknown;
    category?: { name?: string } | string | null;
    brand_id?: unknown;
    brand?: unknown;
    product_family_id?: unknown;
    is_scale_item?: unknown;
    image_url?: string | null;
    image?: string | null;
    thumbnail_url?: string | null;
    images?: PosProductImage[];
    units?: unknown;
  };
  const baseSale = Number(p.sale_price) || Number(p.selling_price) || Number(p.price) || 0;
  const baseWholesale = Number(p.wholesale_price) || baseSale;
  const baseStock = Number(p.stock_quantity ?? p.stock ?? 0);
  const normalizedUnits = normalizePosUnits(
    p.units,
    baseSale,
    baseStock,
    typeof p.unit === "string" && p.unit ? p.unit : "قطعة",
  );

  return {
    id: Number(p.id),
    name: String(p.name || "صنف"),
    sku: p.sku ? String(p.sku) : null,
    barcode: String(p.barcode || ""),
    sale_price: baseSale,
    wholesale_price: baseWholesale,
    category:
      (p.category && typeof p.category === "object" ? p.category.name : p.category) || "عام",
    brand_id: extractBrandId(p.brand_id, p.brand),
    brand: extractBrandName(p.brand),
    product_family_id:
      p.product_family_id !== undefined && p.product_family_id !== null
        ? Number(p.product_family_id)
        : null,
    stock: baseStock,
    stock_quantity: baseStock,
    unit: String(p.unit || "قطعة"),
    is_scale_item: Boolean(p.is_scale_item),
    image_url: p.image_url || p.image || null,
    thumbnail_url: p.thumbnail_url || p.image_url || p.image || null,
    images: Array.isArray(p.images) ? p.images : [],
    units: normalizedUnits,
  };
}

export function mapFamilyMemberToProduct(
  member: PosProductFamilyMember,
  selectedUnit?: PosProductUnit,
): PosProduct {
  const baseSale = Number(member.sale_price ?? member.selling_price ?? member.price ?? 0);
  const baseStock = Number(member.stock_quantity ?? 0);
  const normalizedUnits =
    Array.isArray(member.units) && member.units.length > 0
      ? member.units
      : selectedUnit
        ? [selectedUnit]
        : [];

  return {
    id: Number(member.id),
    name: member.name,
    sku: member.sku ?? null,
    barcode: String(selectedUnit?.barcode || member.barcode || ""),
    sale_price: baseSale,
    wholesale_price: Number(member.wholesale_price ?? baseSale),
    category:
      (typeof member.category === "object" ? member.category?.name : member.category) || "عام",
    brand_id: extractBrandId(member.brand_id, member.brand),
    brand: extractBrandName(member.brand),
    product_family_id: member.product_family_id ?? null,
    stock: baseStock,
    stock_quantity: baseStock,
    unit: member.unit || selectedUnit?.name || "قطعة",
    is_scale_item: Boolean(member.is_scale_item),
    image_url: member.image_url || member.image || null,
    thumbnail_url: member.thumbnail_url || member.image_url || member.image || null,
    images: Array.isArray(member.images) ? member.images : [],
    units: normalizedUnits,
  };
}

export function getUnitKey(u: Pick<PosProductUnit, "id" | "name">): string {
  return u.id !== undefined && u.id !== null ? String(u.id) : u.name;
}

export function getDefaultUnit(product: PosProduct): PosProductUnit {
  if (product.units && product.units.length > 0) {
    return product.units.find((u) => u.is_default_sale) ?? product.units[0];
  }
  return {
    id: null,
    name: product.unit || "قطعة",
    unit_type: "base",
    factor: 1,
    barcode: product.barcode,
    is_default_sale: true,
    selling_price: product.sale_price,
    wholesale_price: product.wholesale_price ?? product.sale_price,
    image_url: product.image_url ?? null,
    thumbnail_url: product.thumbnail_url ?? product.image_url ?? null,
    images: product.images ?? [],
    available_stock: product.stock ?? product.stock_quantity ?? 0,
  };
}

export function resolveUnitImage(
  product: PosProduct,
  unit?: PosProductUnit | null,
): string | null {
  const unitFirstImg =
    unit?.thumbnail_url ||
    unit?.image_url ||
    unit?.images?.[0]?.thumbnail_url ||
    unit?.images?.[0]?.url ||
    null;
  const productFallbackImg =
    product.thumbnail_url ||
    product.image_url ||
    product.images?.[0]?.thumbnail_url ||
    product.images?.[0]?.url ||
    null;
  return resolveMediaPreviewUrl(unitFirstImg || productFallbackImg);
}

export function getUnitPrice(
  product: PosProduct,
  unit: PosProductUnit,
  type: PosInvoiceType,
): number {
  if (type === "wholesale") {
    if (
      unit.wholesale_price !== undefined &&
      unit.wholesale_price !== null &&
      unit.wholesale_price > 0
    ) {
      return Number(unit.wholesale_price);
    }
    if (product.wholesale_price && product.wholesale_price > 0) {
      return Number((product.wholesale_price * (unit.factor || 1)).toFixed(2));
    }
  }
  return Number(unit.selling_price ?? product.sale_price ?? 0);
}

export function buildBarcodeIndex(
  products: PosProduct[],
  families: PosProductFamily[],
): PosBarcodeIndex {
  const exactMap = new Map<string, PosBarcodeEntry>();
  const lowerMap = new Map<string, PosBarcodeEntry>();
  const productById = new Map<number, PosProduct>();

  const registerCode = (code: string | null | undefined, entry: PosBarcodeEntry) => {
    const trimmed = (code || "").trim();
    if (!trimmed) return;
    if (!exactMap.has(trimmed)) {
      exactMap.set(trimmed, entry);
    }
    const lower = trimmed.toLowerCase();
    if (!lowerMap.has(lower)) {
      lowerMap.set(lower, entry);
    }
  };

  const indexProduct = (product: PosProduct) => {
    if (!productById.has(product.id)) {
      productById.set(product.id, product);
    }
    const defaultUnit = getDefaultUnit(product);
    if (product.units && product.units.length > 0) {
      for (const unit of product.units) {
        const entry: PosBarcodeEntry = { product, unit };
        registerCode(unit.barcode, entry);
        if (unit.barcodes && unit.barcodes.length > 0) {
          for (const bc of unit.barcodes) {
            registerCode(bc.barcode, entry);
          }
        }
      }
    }
    registerCode(product.barcode, { product, unit: defaultUnit });
    registerCode(product.sku, { product, unit: defaultUnit });
  };

  for (const product of products) {
    indexProduct(product);
  }

  for (const family of families) {
    for (const member of family.members ?? []) {
      if (member.is_active === false) continue;
      const mapped = mapFamilyMemberToProduct(member);
      indexProduct(mapped);
    }
  }

  return { exactMap, lowerMap, productById };
}

export function lookupBarcodeInIndex(
  code: string,
  index: PosBarcodeIndex,
  allProducts: PosProduct[],
  options?: { allowPartialFallback?: boolean; scalePrefix?: string },
): PosBarcodeMatch | null {
  const trimmed = code.trim();
  if (!trimmed) return null;

  const allowPartialFallback = options?.allowPartialFallback ?? false;
  const customPrefix = options?.scalePrefix || "20";

  // 1. Scale barcode (13 digits starting with 20, 21, 99, or configured scalePrefix)
  if (
    trimmed.length === 13 &&
    (trimmed.startsWith(customPrefix) ||
      trimmed.startsWith("20") ||
      trimmed.startsWith("21") ||
      trimmed.startsWith("99"))
  ) {
    const plu = trimmed.substring(2, 6);
    const valStr = trimmed.substring(6, 11);
    const weightQty = parseInt(valStr, 10) / 1000;
    const safeQty = Number.isFinite(weightQty) && weightQty > 0 ? weightQty : 1;

    const directPlu = index.exactMap.get(plu) ?? index.productById.get(Number(plu));
    if (directPlu) {
      if ("product" in directPlu) {
        return {
          product: directPlu.product,
          unit: directPlu.unit,
          qty: safeQty,
          isScale: true,
        };
      }
      return {
        product: directPlu,
        unit: getDefaultUnit(directPlu),
        qty: safeQty,
        isScale: true,
      };
    }

    const matched = allProducts.find(
      (p) =>
        p.barcode.includes(plu) ||
        String(p.id).padStart(4, "0") === plu ||
        p.name.includes(plu) ||
        p.units?.some(
          (u) =>
            (u.barcode || "").includes(plu) ||
            Boolean(u.barcodes?.some((bc) => bc.barcode.includes(plu))),
        ),
    );

    if (matched) {
      return {
        product: matched,
        unit: getDefaultUnit(matched),
        qty: safeQty,
        isScale: true,
      };
    }
  }

  // 2. O(1) exact barcode / unit barcode / alias barcode / SKU match
  const exact = index.exactMap.get(trimmed) ?? index.lowerMap.get(trimmed.toLowerCase());
  if (exact) {
    return {
      product: exact.product,
      unit: exact.unit,
      qty: 1,
      isScale: false,
    };
  }

  // 3. Partial name fallback (only when server barcode check also returned nothing)
  if (allowPartialFallback) {
    const lower = trimmed.toLowerCase();
    for (const p of index.productById.values()) {
      if (p.name.toLowerCase().includes(lower)) {
        return {
          product: p,
          unit: getDefaultUnit(p),
          qty: 1,
          isScale: false,
        };
      }
    }
  }

  return null;
}

export function productHasRegisteredBarcode(product: PosProduct): boolean {
  const codes = [
    product.barcode,
    ...(product.units ?? []).flatMap((unit) => [
      unit.barcode,
      ...(unit.barcodes ?? []).map((entry) => entry.barcode),
    ]),
  ];
  return codes.some((code) => String(code || "").trim() !== "");
}

export function getUnitAvailableStock(product: PosProduct, unit: PosProductUnit): number {
  if (unit.available_stock !== undefined && unit.available_stock !== null) {
    return Number(unit.available_stock);
  }
  const baseStock = Number(product.stock ?? product.stock_quantity ?? 0);
  return Number((baseStock / Math.max(0.0001, unit.factor || 1)).toFixed(3));
}

export function isPosQuickPickProduct(product: PosProduct): boolean {
  if (productHasRegisteredBarcode(product)) return false;
  return Number(product.stock ?? product.stock_quantity ?? 0) > 0;
}

export function looksLikeBarcodeQuery(query: string): boolean {
  const trimmed = query.trim();
  if (trimmed.length < 4 || /\s/.test(trimmed)) return false;
  if (!/\d/.test(trimmed)) return false;
  return /^[0-9A-Za-z._-]+$/.test(trimmed);
}

export function upsertCartItemFront(cart: PosCartItem[], nextItem: PosCartItem): PosCartItem[] {
  const existingIndex = cart.findIndex((item) => item.cart_key === nextItem.cart_key);
  if (existingIndex === -1) {
    return [nextItem, ...cart];
  }
  return [nextItem, ...cart.filter((_, index) => index !== existingIndex)];
}

export function applyCartItemUnitPrice(item: PosCartItem, price: number): PosCartItem {
  const unitPrice = Math.max(0, Number(Number(price).toFixed(2)));
  return {
    ...item,
    unit_price: unitPrice,
    price_overridden: true,
    subtotal: Math.max(0, Number((item.quantity * unitPrice - item.discount_amount).toFixed(2))),
  };
}

export function resolveCartLinePriceMode(
  item: PosCartItem,
  invoiceType: PosInvoiceType,
): PosInvoiceType {
  return item.line_price_mode ?? invoiceType;
}

export function repriceCartItems(
  cart: PosCartItem[],
  invoiceType: PosInvoiceType,
  productById: Map<number, PosProduct>,
): PosCartItem[] {
  return cart.map((item) => {
    if (item.item_type === "digital_service" || item.product_id === null) {
      return item;
    }
    if (item.price_overridden) {
      return {
        ...item,
        subtotal: Math.max(
          0,
          Number((item.quantity * item.unit_price - item.discount_amount).toFixed(2)),
        ),
      };
    }
    const lineMode = resolveCartLinePriceMode(item, invoiceType);
    const prod = productById.get(item.product_id);
    const units = prod?.units?.length ? prod.units : item.available_units ?? [];
    const matchedUnit =
      units.find(
        (u) =>
          (item.product_unit_id !== null &&
            item.product_unit_id !== undefined &&
            u.id === item.product_unit_id) ||
          u.name === item.unit,
      ) ?? null;

    let nextPrice = item.unit_price;
    if (prod && matchedUnit) {
      nextPrice = getUnitPrice(prod, matchedUnit, lineMode);
    } else if (matchedUnit) {
      nextPrice =
        lineMode === "wholesale" &&
        matchedUnit.wholesale_price !== null &&
        matchedUnit.wholesale_price !== undefined &&
        matchedUnit.wholesale_price > 0
          ? Number(matchedUnit.wholesale_price)
          : Number(matchedUnit.selling_price ?? item.original_price);
    }

    const subtotal = Math.max(
      0,
      Number((item.quantity * nextPrice - item.discount_amount).toFixed(2)),
    );
    return {
      ...item,
      unit_price: nextPrice,
      original_price: nextPrice,
      subtotal,
    };
  });
}

export function parseSuspendedItems(
  held: Partial<PosHeldInvoice> | null | undefined,
): PosSuspendedLineItem[] {
  const raw = held?.items_data ?? held?.items_payload ?? held?.items ?? [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const decoded: unknown = JSON.parse(raw);
      return Array.isArray(decoded) ? (decoded as PosSuspendedLineItem[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function getPosCartStorageKey(
  tenantId?: string | number | null,
  userId?: string | number | null,
): string {
  const t = tenantId !== undefined && tenantId !== null && String(tenantId).trim() !== ""
    ? String(tenantId).trim()
    : "default";
  const u = userId !== undefined && userId !== null && String(userId).trim() !== ""
    ? String(userId).trim()
    : "anon";
  return `mo7i_pos_cart_v1_${t}_${u}`;
}

const CART_PERSIST_TTL_MS = 24 * 60 * 60 * 1000;

export function readPersistedPosState(storageKey: string): PersistedPosState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedPosState> | null;
    if (!parsed || !Array.isArray(parsed.cart)) return null;
    if (parsed.savedAt && Date.now() - parsed.savedAt > CART_PERSIST_TTL_MS) {
      window.localStorage.removeItem(storageKey);
      return null;
    }
    const invoiceType: PosInvoiceType =
      parsed.invoiceType === "wholesale" || parsed.invoiceType === "delivery"
        ? parsed.invoiceType
        : "retail";
    return {
      cart: parsed.cart,
      customerId: typeof parsed.customerId === "number" ? parsed.customerId : null,
      customerName:
        typeof parsed.customerName === "string" && parsed.customerName.trim()
          ? parsed.customerName
          : "عميل نقدي",
      invoiceType,
      manualDiscount:
        typeof parsed.manualDiscount === "number" && Number.isFinite(parsed.manualDiscount)
          ? Math.max(0, parsed.manualDiscount)
          : 0,
      savedAt: parsed.savedAt ?? Date.now(),
    };
  } catch {
    return null;
  }
}

export function writePersistedPosState(storageKey: string, state: PersistedPosState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearPersistedPosState(storageKey: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // Ignore storage errors
  }
}

export function calculateSplitAmounts(
  totalAmount: number,
  cashInput: string,
  cardInput: string,
): {
  cashAmount: number;
  cardAmount: number;
  totalPaid: number;
  remaining: number;
  change: number;
} {
  const cashNum = Math.max(0, Number.parseFloat(cashInput) || 0);
  const cardNum = Math.max(0, Number.parseFloat(cardInput) || 0);
  const totalPaid = Number((cashNum + cardNum).toFixed(2));
  const remaining = Math.max(0, Number((totalAmount - totalPaid).toFixed(2)));
  const change = Math.max(0, Number((totalPaid - totalAmount).toFixed(2)));
  return {
    cashAmount: Number(cashNum.toFixed(2)),
    cardAmount: Number(cardNum.toFixed(2)),
    totalPaid,
    remaining,
    change,
  };
}

export function getPaymentMethodLabelAr(method: string): string {
  switch (method) {
    case "cash":
      return "نقدي";
    case "card":
    case "visa":
    case "mastercard":
      return "شبكة / بطاقة";
    case "wallet":
    case "instapay":
    case "vodafone_cash":
      return "محفظة إلكترونية";
    case "split":
    case "mixed":
      return "دفع مزدوج (نقدي + شبكة)";
    case "credit":
      return "آجل (ذمم عميل)";
    default:
      return method || "نقدي";
  }
}

export function getInvoiceTypeLabelAr(type: PosInvoiceType | string): string {
  switch (type) {
    case "wholesale":
      return "جملة";
    case "delivery":
      return "توصيل";
    case "retail":
    default:
      return "قطاعي";
  }
}

export const POS_AUTO_PRINT_STORAGE_KEY = "mo7i_pos_auto_print_v1";

export function readPosAutoPrintSetting(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(POS_AUTO_PRINT_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writePosAutoPrintSetting(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(POS_AUTO_PRINT_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Ignore storage errors
  }
}

export function normalizeArabicSearchText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي");
}

export function createEmptyDeliveryDetails(): PosDeliveryDetails {
  return {
    agentId: null,
    fee: 0,
    phone: "",
    address: "",
    notes: "",
  };
}

export function calculatePosDeliveryFee(invoiceType: PosInvoiceType, rawFee: number): number {
  if (invoiceType !== "delivery") return 0;
  if (!Number.isFinite(rawFee) || rawFee <= 0) return 0;
  return Number(rawFee.toFixed(2));
}

export function normalizeHistoryInvoiceType(rawType?: string | null): PosInvoiceType {
  if (rawType === "wholesale") return "wholesale";
  if (rawType === "delivery") return "delivery";
  return "retail";
}

const ARABIC_ALPHABETICAL_COLLATOR = new Intl.Collator("ar", {
  sensitivity: "base",
  numeric: true,
});

export function compareArabicAlphabetical(a: string, b: string): number {
  const normA = normalizeArabicSearchText(a || "");
  const normB = normalizeArabicSearchText(b || "");
  const primary = ARABIC_ALPHABETICAL_COLLATOR.compare(normA, normB);
  if (primary !== 0) return primary;
  return ARABIC_ALPHABETICAL_COLLATOR.compare((a || "").trim(), (b || "").trim());
}


