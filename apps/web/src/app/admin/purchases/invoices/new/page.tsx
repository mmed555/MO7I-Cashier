"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ReceiptText,
  Plus,
  Minus,
  Trash2,
  Boxes,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Building2,
  Wallet,
  Save,
  ScanLine,
  Truck,
  Search,
  RefreshCw,
  Tag,
  Sparkles,
  X,
  Loader2,
  Camera,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { useStoreCurrency, formatArNumber } from "@/lib/store-currency";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/searchable-select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CameraBarcodeScannerModal,
  type CameraScanFeedback,
} from "@/components/CameraBarcodeScannerModal";
import type { Supplier, Warehouse } from "@/lib/domain-types";

interface ProductBarcodeOption {
  id: number;
  barcode: string;
  type?: string;
  is_primary?: boolean;
}

interface ProductUnitOption {
  id: number | null;
  name: string;
  unit_type?: string;
  factor: number;
  barcode: string | null;
  barcodes?: ProductBarcodeOption[];
  is_default_purchase?: boolean;
  is_default_sale?: boolean;
  purchase_price: number;
  selling_price: number;
  wholesale_price: number | null;
  available_stock: number;
}

interface ProductOption {
  id: number;
  name: string;
  name_en: string;
  sku: string;
  barcode: string;
  purchase_price: number;
  selling_price: number;
  wholesale_price: number;
  stock_quantity: number;
  is_taxable: boolean;
  unit: string;
  thumbnail_url: string | null;
  units: ProductUnitOption[];
}

interface SafeOption {
  id: number;
  name?: string;
  name_ar?: string;
  code?: string;
  current_balance: number;
  allow_overdraft?: boolean;
}

interface InvoiceLineItem {
  key: string;
  product_id: number;
  product_name: string;
  barcode: string;
  sku: string;
  is_taxable: boolean;
  product_unit_id: number | null;
  unit_name: string;
  unit_factor: number;
  quantity: number;
  unit_price: number;
  batch_number: string;
  expiry_date: string;
  /** Last base-unit purchase cost on product record */
  last_base_cost: number;
  current_selling_price: number;
  current_wholesale_price: number;
  new_selling_price?: number;
  new_wholesale_price?: number;
  show_margin_override: boolean;
  units: ProductUnitOption[];
}

function getLocalIsoDate(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offsetMs).toISOString().split("T")[0];
}

function formatMoneyLtr(value: number, currencySymbol: string, prefix = ""): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${prefix}${formatArNumber(safe, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currencySymbol}`;
}

function formatClockTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function isMeaningfulCostIncrease(baseLanded: number, lastBaseCost: number): boolean {
  if (!(lastBaseCost > 0) || !Number.isFinite(baseLanded)) return false;
  const diff = baseLanded - lastBaseCost;
  // Ignore rounding noise (e.g. 100 / 24 = 4.1667 vs stored 4.16)
  const minThreshold = Math.max(0.02, lastBaseCost * 0.01);
  return diff >= minThreshold;
}

function blurOnWheel(e: React.WheelEvent<HTMLInputElement>) {
  e.currentTarget.blur();
}

const ARABIC_DIGIT_MAP: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

function normalizeSearchDigits(raw: string): string {
  return raw.replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGIT_MAP[ch] ?? ch);
}

function mergeProducts(prev: ProductOption[], incoming: ProductOption[]): ProductOption[] {
  if (incoming.length === 0) return prev;
  const byId = new Map<number, ProductOption>();
  for (const item of prev) byId.set(item.id, item);
  for (const item of incoming) byId.set(item.id, item);
  return Array.from(byId.values());
}

function getMatchedBarcodeForUnit(
  product: ProductOption,
  code: string
): ProductUnitOption | null {
  const normalized = normalizeSearchDigits(code).trim().toLowerCase();
  if (!normalized) return null;

  for (const unit of product.units) {
    if (unit.barcode && normalizeSearchDigits(unit.barcode).trim().toLowerCase() === normalized) {
      return unit;
    }
    if (
      Array.isArray(unit.barcodes) &&
      unit.barcodes.some(
        (bc) => bc.barcode && normalizeSearchDigits(bc.barcode).trim().toLowerCase() === normalized
      )
    ) {
      return unit;
    }
  }

  return null;
}

function getDefaultPurchaseUnit(product: ProductOption): ProductUnitOption {
  const preferred =
    product.units.find((u) => u.is_default_purchase) ??
    product.units.find((u) => u.is_default_sale) ??
    product.units[0];

  if (preferred) return preferred;

  return {
    id: null,
    name: product.unit || "قطعة",
    unit_type: "base",
    factor: 1,
    barcode: product.barcode || null,
    is_default_purchase: true,
    purchase_price: product.purchase_price,
    selling_price: product.selling_price,
    wholesale_price: product.wholesale_price || null,
    available_stock: product.stock_quantity,
  };
}

/**
 * When scanning a product barcode on a purchase invoice:
 * - Always pick the default purchase unit if the barcode matches the base/product barcode
 *   (common case: merchant scans a piece inside a carton while carton is default purchase unit).
 * - Only override to a matched non-base packaging unit if it has its own distinct barcode
 *   with factor > 1 (e.g. a dedicated outer-carton barcode).
 */
function resolveUnitForBarcodeMatch(
  product: ProductOption,
  matchedUnit: ProductUnitOption | null,
  code: string
): ProductUnitOption {
  const defaultPurchase = getDefaultPurchaseUnit(product);
  if (!matchedUnit) return defaultPurchase;

  const normalizedCode = normalizeSearchDigits(code).trim().toLowerCase();
  const productBaseCode = normalizeSearchDigits(product.barcode || "").trim().toLowerCase();
  const isBaseOrPrimaryCode =
    matchedUnit.unit_type === "base" ||
    matchedUnit.factor <= 1 ||
    (productBaseCode.length > 0 && normalizedCode === productBaseCode);

  if (defaultPurchase.is_default_purchase && isBaseOrPrimaryCode) {
    return defaultPurchase;
  }

  return matchedUnit;
}

function resolveUnitPurchasePrice(product: ProductOption, unit: ProductUnitOption): number {
  if (Number(unit.purchase_price) > 0) return Number(unit.purchase_price);
  if (Number(product.purchase_price) > 0) {
    return Number((product.purchase_price * Math.max(0.0001, unit.factor)).toFixed(2));
  }
  return 0;
}

function parseBooleanFlag(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized === "1" || normalized === "true";
  }
  return false;
}

function mapRawProduct(p: Record<string, unknown>): ProductOption {
  const baseUnitName = String(p.unit || p.base_unit || "قطعة");
  const baseBarcode = String(p.barcode || "");
  const basePurchase = Number(p.purchase_price || p.cost_price || 0);
  const baseSelling = Number(p.selling_price || p.price || p.sale_price || 0);
  const baseWholesale = Number(p.wholesale_price || 0);
  const stockQty = Number(p.stock_quantity ?? p.current_stock ?? 0);

  const rawUnits = Array.isArray(p.units) ? p.units : [];
  const units: ProductUnitOption[] = rawUnits
    .map((raw) => {
      const u = raw as Record<string, unknown>;
      const rawBarcodes = Array.isArray(u.barcodes) ? u.barcodes : [];
      return {
        id: u.id != null ? Number(u.id) : null,
        name: String(u.name || baseUnitName),
        unit_type: u.unit_type ? String(u.unit_type) : undefined,
        factor: Math.max(0.0001, Number(u.factor ?? 1)),
        barcode: u.barcode ? String(u.barcode) : null,
        barcodes: rawBarcodes.map((b) => {
          const bc = b as Record<string, unknown>;
          return {
            id: Number(bc.id ?? 0),
            barcode: String(bc.barcode || ""),
            type: bc.type ? String(bc.type) : undefined,
            is_primary: parseBooleanFlag(bc.is_primary),
          };
        }),
        is_default_purchase: parseBooleanFlag(u.is_default_purchase),
        is_default_sale: parseBooleanFlag(u.is_default_sale),
        purchase_price: Number(u.purchase_price ?? 0),
        selling_price: Number(u.selling_price ?? 0),
        wholesale_price: u.wholesale_price != null ? Number(u.wholesale_price) : null,
        available_stock: Number(u.available_stock ?? stockQty),
      };
    })
    .filter((u) => u.name.trim().length > 0);

  if (units.length === 0) {
    units.push({
      id: null,
      name: baseUnitName,
      unit_type: "base",
      factor: 1,
      barcode: baseBarcode || null,
      is_default_purchase: true,
      purchase_price: basePurchase,
      selling_price: baseSelling,
      wholesale_price: baseWholesale || null,
      available_stock: stockQty,
    });
  }

  return {
    id: Number(p.id),
    name: String(p.name || ""),
    name_en: String(p.name_en || ""),
    sku: String(p.sku || ""),
    barcode: baseBarcode,
    purchase_price: basePurchase,
    selling_price: baseSelling,
    wholesale_price: baseWholesale,
    stock_quantity: stockQty,
    is_taxable: p.is_taxable !== false,
    unit: baseUnitName,
    thumbnail_url: p.thumbnail_url ? String(p.thumbnail_url) : p.image_url ? String(p.image_url) : null,
    units,
  };
}

export default function NewPurchaseInvoicePage() {
  const router = useRouter();
  const { symbol: currencySymbol, vatRate: storeVatRate } = useStoreCurrency();

  // Live reference data
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [safes, setSafes] = useState<SafeOption[]>([]);
  const [isLoadingRefs, setIsLoadingRefs] = useState(true);
  const [refErrors, setRefErrors] = useState<string[]>([]);
  const [isRefreshingSafes, setIsRefreshingSafes] = useState(false);
  const [lastSafesUpdatedAt, setLastSafesUpdatedAt] = useState<number | null>(null);

  // Invoice Header State
  const [supplierId, setSupplierId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [safeId, setSafeId] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(() => getLocalIsoDate());
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [notes, setNotes] = useState("");

  // Unified Barcode & Searchable Product Picker
  const [autoAddBarcode, setAutoAddBarcode] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [activeResultIdx, setActiveResultIdx] = useState(0);
  const [isRefreshingProducts, setIsRefreshingProducts] = useState(false);
  const [isSearchingServer, setIsSearchingServer] = useState(false);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<{
    type: "added" | "updated";
    message: string;
  } | null>(null);
  const [lastAddedKey, setLastAddedKey] = useState<string | null>(null);
  const [confirmClearItems, setConfirmClearItems] = useState(false);
  const [hideMarginBanner, setHideMarginBanner] = useState(false);
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [expandedBatchKeys, setExpandedBatchKeys] = useState<Record<string, boolean>>({});
  const searchInputRef = useRef<HTMLInputElement>(null);
  const pickerContainerRef = useRef<HTMLDivElement>(null);
  const lastProductsRefreshRef = useRef<number>(0);
  const lastSafesRefreshRef = useRef<number>(0);
  const serverLookupSeqRef = useRef<number>(0);
  const scanNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Additional Charges
  const [shippingCost, setShippingCost] = useState<number>(0);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [taxRate, setTaxRate] = useState<number>(storeVatRate);
  const [paidAmount, setPaidAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "bank_transfer" | "check" | "card">("cash");
  const vatInitializedRef = useRef(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Status & Feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Line items
  const [items, setItems] = useState<InvoiceLineItem[]>([]);
  const itemsRef = useRef<InvoiceLineItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    if (!vatInitializedRef.current && Number.isFinite(storeVatRate)) {
      setTaxRate(storeVatRate);
      vatInitializedRef.current = true;
    }
  }, [storeVatRate]);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
      if (scanNoticeTimerRef.current) clearTimeout(scanNoticeTimerRef.current);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        pickerContainerRef.current &&
        !pickerContainerRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const showScanFeedback = useCallback((type: "added" | "updated", message: string) => {
    setScanNotice({ type, message });
    if (scanNoticeTimerRef.current) clearTimeout(scanNoticeTimerRef.current);
    scanNoticeTimerRef.current = setTimeout(() => {
      setScanNotice(null);
    }, 2800);
  }, []);

  const flashRowHighlight = useCallback((key: string) => {
    setLastAddedKey(key);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => {
      setLastAddedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  }, []);

  const refreshProducts = useCallback(async (force = false): Promise<ProductOption[]> => {
    const now = Date.now();
    if (!force && now - lastProductsRefreshRef.current < 2500) {
      return [];
    }
    lastProductsRefreshRef.current = now;
    setIsRefreshingProducts(true);
    try {
      const res = await authFetch("/api/products?pos_compact=1");
      if (!res.ok) return [];
      const prodJson = await res.json();
      const rawList = Array.isArray(prodJson?.data?.data)
        ? prodJson.data.data
        : Array.isArray(prodJson?.data)
        ? prodJson.data
        : [];
      const mapped = rawList.map((p: Record<string, unknown>) => mapRawProduct(p));
      setProducts(mapped);
      return mapped;
    } catch (err) {
      console.error("Failed to refresh products catalog:", err);
      return [];
    } finally {
      setIsRefreshingProducts(false);
    }
  }, []);

  const refreshSafes = useCallback(async (force = false): Promise<SafeOption[] | null> => {
    const now = Date.now();
    if (!force && now - lastSafesRefreshRef.current < 2500) {
      return null;
    }
    lastSafesRefreshRef.current = now;
    setIsRefreshingSafes(true);
    try {
      const [safeRes, supRes] = await Promise.allSettled([
        authFetch("/api/treasury/safes"),
        authFetch("/api/suppliers"),
      ]);

      let nextSafes: SafeOption[] | null = null;
      if (safeRes.status === "fulfilled" && safeRes.value.ok) {
        const safeJson = await safeRes.value.json();
        const list: SafeOption[] = Array.isArray(safeJson?.data)
          ? safeJson.data
          : Array.isArray(safeJson?.safes)
          ? safeJson.safes
          : [];
        nextSafes = list;
        setSafes(list);
        setSafeId((prev) => {
          if (prev && list.some((s) => String(s.id) === prev)) return prev;
          return list.length > 0 ? String(list[0].id) : "";
        });
        setLastSafesUpdatedAt(Date.now());
      }

      if (supRes.status === "fulfilled" && supRes.value.ok) {
        const supJson = await supRes.value.json();
        const list: Supplier[] = Array.isArray(supJson?.data) ? supJson.data : [];
        setSuppliers(list);
        setSupplierId((prev) => {
          if (prev && list.some((s) => String(s.id) === prev)) return prev;
          return list.length > 0 ? String(list[0].id) : "";
        });
      }

      return nextSafes;
    } catch (err) {
      console.error("Failed to refresh safes/suppliers balances:", err);
      return null;
    } finally {
      setIsRefreshingSafes(false);
    }
  }, []);

  const lookupProductsOnServer = useCallback(async (rawQuery: string): Promise<ProductOption[]> => {
    const normalized = normalizeSearchDigits(rawQuery).trim();
    if (!normalized) return [];

    const seq = ++serverLookupSeqRef.current;
    setIsSearchingServer(true);
    try {
      const res = await authFetch(
        `/api/products?pos_compact=1&search=${encodeURIComponent(normalized)}`
      );
      if (!res.ok) return [];
      const json = await res.json();
      const rawList = Array.isArray(json?.data?.data)
        ? json.data.data
        : Array.isArray(json?.data)
        ? json.data
        : [];
      const mapped = rawList.map((p: Record<string, unknown>) => mapRawProduct(p));
      if (mapped.length > 0) {
        setProducts((prev) => mergeProducts(prev, mapped));
      }
      return seq === serverLookupSeqRef.current ? mapped : [];
    } catch (err) {
      console.error("Failed live product lookup:", err);
      return [];
    } finally {
      if (seq === serverLookupSeqRef.current) {
        setIsSearchingServer(false);
      }
    }
  }, []);

  const loadReferenceData = useCallback(async (isInitialMount = false) => {
    if (!isInitialMount) {
      setIsLoadingRefs(true);
      setRefErrors([]);
    }
    const errors: string[] = [];

    try {
      const [prodRes, supRes, whRes, safeRes] = await Promise.allSettled([
        authFetch("/api/products?pos_compact=1"),
        authFetch("/api/suppliers"),
        authFetch("/api/inventory/warehouses"),
        authFetch("/api/treasury/safes"),
      ]);

      if (prodRes.status === "fulfilled" && prodRes.value.ok) {
        const prodJson = await prodRes.value.json();
        const rawList = Array.isArray(prodJson?.data?.data)
          ? prodJson.data.data
          : Array.isArray(prodJson?.data)
          ? prodJson.data
          : [];
        setProducts(rawList.map((p: Record<string, unknown>) => mapRawProduct(p)));
        lastProductsRefreshRef.current = Date.now();
      } else {
        errors.push("المنتجات");
      }

      if (supRes.status === "fulfilled" && supRes.value.ok) {
        const supJson = await supRes.value.json();
        const list: Supplier[] = Array.isArray(supJson?.data) ? supJson.data : [];
        setSuppliers(list);
        setSupplierId((prev) => {
          if (prev && list.some((s) => String(s.id) === prev)) return prev;
          return list.length > 0 ? String(list[0].id) : "";
        });
      } else {
        errors.push("الموردين");
      }

      if (whRes.status === "fulfilled" && whRes.value.ok) {
        const whJson = await whRes.value.json();
        const list: Warehouse[] = Array.isArray(whJson?.data) ? whJson.data : [];
        setWarehouses(list);
        setWarehouseId((prev) => {
          if (prev && list.some((w) => String(w.id) === prev)) return prev;
          return list.length > 0 ? String(list[0].id) : "";
        });
      } else {
        errors.push("المستودعات");
      }

      if (safeRes.status === "fulfilled" && safeRes.value.ok) {
        const safeJson = await safeRes.value.json();
        const list: SafeOption[] = Array.isArray(safeJson?.data)
          ? safeJson.data
          : Array.isArray(safeJson?.safes)
          ? safeJson.safes
          : [];
        setSafes(list);
        setSafeId((prev) => {
          if (prev && list.some((s) => String(s.id) === prev)) return prev;
          return list.length > 0 ? String(list[0].id) : "";
        });
        const now = Date.now();
        lastSafesRefreshRef.current = now;
        setLastSafesUpdatedAt(now);
      } else {
        errors.push("الخزائن");
      }

      if (errors.length > 0) {
        setRefErrors(errors);
      }
    } catch (err) {
      console.error("Failed to load reference data for new purchase invoice:", err);
      setRefErrors(["الموردين", "المستودعات", "الخزائن", "المنتجات"]);
    } finally {
      setIsLoadingRefs(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadReferenceData(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadReferenceData]);

  // Automatically sync products, safes & supplier balances when switching back from POS or another tab
  useEffect(() => {
    const syncAll = () => {
      void refreshProducts(false);
      void refreshSafes(false);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncAll();
      }
    };
    window.addEventListener("focus", syncAll);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("focus", syncAll);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshProducts, refreshSafes]);

  // Selected header reference records
  const selectedSupplier = useMemo(
    () => suppliers.find((s) => String(s.id) === supplierId) ?? null,
    [suppliers, supplierId]
  );
  const supplierOptions = useMemo<SearchableSelectOption[]>(
    () =>
      suppliers.map((sup) => {
        const balance = Number(sup.current_balance ?? 0);
        const subtitleParts = [sup.code, sup.phone].filter(Boolean);
        return {
          value: String(sup.id),
          label: sup.name,
          subtitle: subtitleParts.length > 0 ? subtitleParts.join(" • ") : undefined,
          meta: formatMoneyLtr(balance, currencySymbol),
          metaTone: balance > 0 ? "danger" : "primary",
          searchText: [sup.code, sup.phone, sup.address].filter(Boolean).join(" "),
        };
      }),
    [suppliers, currencySymbol]
  );
  const selectedSafe = useMemo(
    () => safes.find((s) => String(s.id) === safeId) ?? null,
    [safes, safeId]
  );

  // Calculations
  const itemsSubtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0),
    [items]
  );
  const totalQuantity = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );
  const totalBasePieces = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity * Math.max(0.0001, item.unit_factor), 0),
    [items]
  );
  const taxableSubtotal = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + (item.is_taxable ? item.quantity * item.unit_price : 0),
        0
      ),
    [items]
  );

  const effectiveDiscount = Math.min(Math.max(0, discountAmount), itemsSubtotal);
  const isDiscountExcessive = discountAmount > itemsSubtotal && itemsSubtotal > 0;
  const taxableShareRatio = itemsSubtotal > 0 ? taxableSubtotal / itemsSubtotal : 0;
  const taxableBase = Math.max(0, taxableSubtotal - effectiveDiscount * taxableShareRatio);
  const taxAmount = taxableBase * (Math.max(0, taxRate) / 100);
  const netGrandTotal = Math.max(
    0,
    itemsSubtotal - effectiveDiscount + taxAmount + Math.max(0, shippingCost)
  );
  const remainingAmount = Math.max(0, netGrandTotal - Math.max(0, paidAmount));
  const isPaidExcessive = paidAmount > netGrandTotal + 0.009;
  const isSafeBalanceInsufficient =
    paidAmount > 0 &&
    selectedSafe != null &&
    !selectedSafe.allow_overdraft &&
    Number(selectedSafe.current_balance) < paidAmount;

  const getLandedUnitCost = useCallback(
    (item: InvoiceLineItem) => {
      if (item.quantity <= 0) return item.unit_price;
      const lineSubtotal = item.quantity * item.unit_price;
      const lineFreight =
        itemsSubtotal > 0 && shippingCost > 0
          ? shippingCost * (lineSubtotal / itemsSubtotal)
          : 0;
      return (lineSubtotal + lineFreight) / item.quantity;
    },
    [itemsSubtotal, shippingCost]
  );

  const getBaseLandedUnitCost = useCallback(
    (item: InvoiceLineItem) => {
      const landed = getLandedUnitCost(item);
      return landed / Math.max(0.0001, item.unit_factor);
    },
    [getLandedUnitCost]
  );

  // Ranked product suggestions (exact barcode/SKU -> startsWith -> contains; fast cap at 20)
  const searchResults = useMemo(() => {
    const q = normalizeSearchDigits(searchTerm).trim().toLowerCase();
    if (!q) return products.slice(0, 12);

    const scored: { product: ProductOption; score: number }[] = [];
    for (const p of products) {
      const name = p.name.toLowerCase();
      const nameEn = p.name_en.toLowerCase();
      const sku = normalizeSearchDigits(p.sku).toLowerCase();
      const barcode = normalizeSearchDigits(p.barcode).toLowerCase();
      const hasExactUnitBarcode = p.units.some(
        (u) =>
          (u.barcode && normalizeSearchDigits(u.barcode).toLowerCase() === q) ||
          (u.barcodes?.some((bc) => normalizeSearchDigits(bc.barcode).toLowerCase() === q) ?? false)
      );
      const hasPartialUnitBarcode =
        !hasExactUnitBarcode &&
        p.units.some(
          (u) =>
            (u.barcode && normalizeSearchDigits(u.barcode).toLowerCase().includes(q)) ||
            (u.barcodes?.some((bc) =>
              normalizeSearchDigits(bc.barcode).toLowerCase().includes(q)
            ) ?? false)
        );

      let score = -1;
      if (barcode === q || sku === q || hasExactUnitBarcode) score = 0;
      else if (barcode.startsWith(q) || sku.startsWith(q)) score = 1;
      else if (name.startsWith(q) || nameEn.startsWith(q)) score = 2;
      else if (name.includes(q) || nameEn.includes(q)) score = 3;
      else if (barcode.includes(q) || sku.includes(q) || hasPartialUnitBarcode) score = 4;

      if (score >= 0) {
        scored.push({ product: p, score });
      }
    }

    scored.sort((a, b) => a.score - b.score);
    return scored.slice(0, 20).map((s) => s.product);
  }, [products, searchTerm]);

  // Live debounced server fallback when user types >= 2 chars with no local matches
  useEffect(() => {
    const trimmed = normalizeSearchDigits(searchTerm).trim();
    if (isLoadingRefs || trimmed.length < 2 || searchResults.length > 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      void lookupProductsOnServer(trimmed);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchTerm, searchResults.length, isLoadingRefs, lookupProductsOnServer]);

  const addProductToInvoice = useCallback(
    (
      product: ProductOption,
      forcedUnit?: ProductUnitOption | null,
      options?: { skipFocus?: boolean }
    ) => {
      setErrorMessage(null);
      setNotFoundCode(null);
      setConfirmClearItems(false);
      const unit = forcedUnit ?? getDefaultPurchaseUnit(product);
      const unitPrice = resolveUnitPurchasePrice(product, unit);

      const currentItems = itemsRef.current;
      const existingIndex = currentItems.findIndex(
        (i) =>
          i.product_id === product.id &&
          (i.product_unit_id ?? null) === (unit.id ?? null) &&
          i.unit_name === unit.name
      );

      let nextItems: InvoiceLineItem[];
      let feedbackType: "added" | "updated";
      let feedbackQty: number;
      let targetKey: string;

      if (existingIndex > -1) {
        const existing = currentItems[existingIndex];
        const nextQty = Number((existing.quantity + 1).toFixed(2));
        feedbackType = "updated";
        feedbackQty = nextQty;
        targetKey = existing.key;
        const bumpedItem: InvoiceLineItem = {
          ...existing,
          quantity: nextQty,
        };
        // Move the most recently updated item to the top of the table
        const rest = currentItems.filter((_, idx) => idx !== existingIndex);
        nextItems = [bumpedItem, ...rest];
      } else {
        feedbackType = "added";
        feedbackQty = 1;
        targetKey = `item-${Date.now()}-${product.id}-${unit.id ?? "base"}-${Math.random()
          .toString(36)
          .slice(2, 6)}`;
        const newItem: InvoiceLineItem = {
          key: targetKey,
          product_id: product.id,
          product_name: product.name,
          barcode: unit.barcode || product.barcode,
          sku: product.sku,
          is_taxable: product.is_taxable,
          product_unit_id: unit.id,
          unit_name: unit.name,
          unit_factor: unit.factor,
          quantity: 1,
          unit_price: unitPrice,
          batch_number: "",
          expiry_date: "",
          last_base_cost: product.purchase_price,
          current_selling_price: product.selling_price,
          current_wholesale_price: product.wholesale_price,
          new_selling_price: product.selling_price > 0 ? product.selling_price : undefined,
          new_wholesale_price: product.wholesale_price > 0 ? product.wholesale_price : undefined,
          show_margin_override: false,
          units: product.units,
        };
        // Prepend newest item at the top of the invoice
        nextItems = [newItem, ...currentItems];
      }

      itemsRef.current = nextItems;
      setItems(nextItems);

      flashRowHighlight(targetKey);
      showScanFeedback(
        feedbackType,
        feedbackType === "updated"
          ? `تم تحديث الكمية: ${product.name} (${unit.name}) ← ${feedbackQty}`
          : `تمت الإضافة: ${product.name} (${unit.name}${unit.factor !== 1 ? ` ×${unit.factor}` : ""})`
      );

      setSearchTerm("");
      setIsDropdownOpen(false);
      setActiveResultIdx(0);
      if (!options?.skipFocus) {
        searchInputRef.current?.focus();
      }

      return {
        type: feedbackType,
        quantity: feedbackQty,
        productName: product.name,
        unitName: unit.name,
        unitFactor: unit.factor,
      };
    },
    [flashRowHighlight, showScanFeedback]
  );

  const findExactProductMatch = useCallback(
    (
      rawCode: string,
      list: ProductOption[] = products
    ): { product: ProductOption; unit: ProductUnitOption } | null => {
      const code = normalizeSearchDigits(rawCode).trim().toLowerCase();
      if (!code) return null;

      for (const product of list) {
        const matchedUnit = getMatchedBarcodeForUnit(product, code);
        if (matchedUnit) {
          return {
            product,
            unit: resolveUnitForBarcodeMatch(product, matchedUnit, code),
          };
        }
        if (product.barcode && normalizeSearchDigits(product.barcode).trim().toLowerCase() === code) {
          return { product, unit: getDefaultPurchaseUnit(product) };
        }
        if (product.sku && normalizeSearchDigits(product.sku).trim().toLowerCase() === code) {
          return { product, unit: getDefaultPurchaseUnit(product) };
        }
      }
      return null;
    },
    [products]
  );

  const performServerScanLookup = useCallback(
    async (rawQuery: string) => {
      const trimmed = normalizeSearchDigits(rawQuery).trim();
      if (!trimmed) return;

      const remoteMatches = await lookupProductsOnServer(trimmed);
      if (remoteMatches.length > 0) {
        const remoteExact = findExactProductMatch(trimmed, remoteMatches);
        if (remoteExact && autoAddBarcode) {
          addProductToInvoice(remoteExact.product, remoteExact.unit);
          return;
        }
        if (remoteMatches.length === 1 && autoAddBarcode) {
          addProductToInvoice(remoteMatches[0]);
          return;
        }
        setNotFoundCode(null);
        setErrorMessage(null);
        setIsDropdownOpen(true);
        setActiveResultIdx(0);
        return;
      }

      setNotFoundCode(trimmed);
      setIsDropdownOpen(false);
    },
    [lookupProductsOnServer, findExactProductMatch, autoAddBarcode, addProductToInvoice]
  );

  const handleCameraScan = useCallback(
    async (rawCode: string): Promise<CameraScanFeedback | null> => {
      const trimmed = normalizeSearchDigits(rawCode).trim();
      if (!trimmed) return null;

      // 1) Fast local exact match (always honors default purchase unit for base barcode)
      const localExact = findExactProductMatch(trimmed);
      if (localExact) {
        const res = addProductToInvoice(localExact.product, localExact.unit, {
          skipFocus: true,
        });
        return {
          type: res.type,
          code: trimmed,
          message:
            res.type === "updated"
              ? `تمت زيادة الكمية: ${res.productName} (${res.unitName}) ← ${res.quantity}`
              : `تمت الإضافة: ${res.productName} (${res.unitName}${res.unitFactor !== 1 ? ` ×${res.unitFactor}` : ""})`,
          timestamp: Date.now(),
        };
      }

      // 2) Live server fallback (finds products newly added in another tab/device)
      const remoteMatches = await lookupProductsOnServer(trimmed);
      if (remoteMatches.length > 0) {
        const remoteExact = findExactProductMatch(trimmed, remoteMatches);
        const targetProduct = remoteExact?.product ?? (remoteMatches.length === 1 ? remoteMatches[0] : null);
        if (targetProduct) {
          const res = addProductToInvoice(targetProduct, remoteExact?.unit ?? null, {
            skipFocus: true,
          });
          return {
            type: res.type,
            code: trimmed,
            message:
              res.type === "updated"
                ? `تمت زيادة الكمية: ${res.productName} (${res.unitName}) ← ${res.quantity}`
                : `تمت الإضافة: ${res.productName} (${res.unitName}${res.unitFactor !== 1 ? ` ×${res.unitFactor}` : ""})`,
            timestamp: Date.now(),
          };
        }
      }

      return {
        type: "error",
        code: trimmed,
        message: "لم يتم العثور على صنف مطابق لهذا الباركود في دليل المنتجات.",
        timestamp: Date.now(),
      };
    },
    [findExactProductMatch, addProductToInvoice, lookupProductsOnServer]
  );

  const handleCameraRefreshAndRetry = useCallback(
    async (code: string): Promise<CameraScanFeedback | null> => {
      await refreshProducts(true);
      return handleCameraScan(code);
    },
    [refreshProducts, handleCameraScan]
  );

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIsDropdownOpen(true);
      setActiveResultIdx((idx) =>
        searchResults.length > 0 ? Math.min(idx + 1, searchResults.length - 1) : 0
      );
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveResultIdx((idx) => Math.max(idx - 1, 0));
      return;
    }

    if (e.key === "Escape") {
      setIsDropdownOpen(false);
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      const trimmed = normalizeSearchDigits(searchTerm).trim();
      if (!trimmed) return;

      const exact = findExactProductMatch(trimmed);
      if (exact && autoAddBarcode) {
        addProductToInvoice(exact.product, exact.unit);
        return;
      }

      if (exact && !autoAddBarcode) {
        setIsDropdownOpen(true);
        setActiveResultIdx(0);
        return;
      }

      if (searchResults.length === 1 && autoAddBarcode) {
        addProductToInvoice(searchResults[0]);
        return;
      }

      if (isDropdownOpen && searchResults[activeResultIdx]) {
        addProductToInvoice(searchResults[activeResultIdx]);
        return;
      }

      // Not found in local snapshot — check the server live (handles products added in another tab)
      void performServerScanLookup(trimmed);
    }
  };

  const focusProductSearch = () => {
    searchInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => {
      searchInputRef.current?.focus();
      setIsDropdownOpen(true);
    }, 150);
  };

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key));
  };

  const updateItem = (key: string, updates: Partial<InvoiceLineItem>) => {
    setItems((prev) =>
      prev.map((i) => (i.key === key ? { ...i, ...updates } : i))
    );
  };

  const handleUnitChange = (item: InvoiceLineItem, unitKey: string) => {
    const selectedUnit = item.units.find(
      (u) => `${u.id ?? "base"}::${u.name}` === unitKey
    );
    if (!selectedUnit) return;

    const product = products.find((p) => p.id === item.product_id);
    const nextPrice = product
      ? resolveUnitPurchasePrice(product, selectedUnit)
      : item.unit_price;

    updateItem(item.key, {
      product_unit_id: selectedUnit.id,
      unit_name: selectedUnit.name,
      unit_factor: selectedUnit.factor,
      barcode: selectedUnit.barcode || item.barcode,
      unit_price: nextPrice,
    });
  };

  const computeSuggestedPrices = useCallback(
    (item: InvoiceLineItem): { suggestedSell: number | undefined; suggestedWholesale: number | undefined } | null => {
      const baseLanded = getBaseLandedUnitCost(item);
      if (!isMeaningfulCostIncrease(baseLanded, item.last_base_cost)) return null;
      const ratio = (baseLanded - item.last_base_cost) / item.last_base_cost;
      const suggestedSell =
        item.current_selling_price > 0
          ? Number((item.current_selling_price * (1 + ratio)).toFixed(2))
          : undefined;
      // Only suggest wholesale price when the product already has wholesale pricing configured
      const suggestedWholesale =
        item.current_wholesale_price > 0
          ? Number((item.current_wholesale_price * (1 + ratio)).toFixed(2))
          : undefined;
      return { suggestedSell, suggestedWholesale };
    },
    [getBaseLandedUnitCost]
  );

  const applySuggestedSellingPrice = (item: InvoiceLineItem) => {
    const suggested = computeSuggestedPrices(item);
    if (!suggested) return;

    updateItem(item.key, {
      show_margin_override: true,
      new_selling_price: suggested.suggestedSell,
      new_wholesale_price: suggested.suggestedWholesale,
    });
  };

  // Margin alerts (ignores tiny rounding differences < max(0.02, 1%))
  const marginAlertItems = useMemo(
    () => items.filter((item) => isMeaningfulCostIncrease(getBaseLandedUnitCost(item), item.last_base_cost)),
    [items, getBaseLandedUnitCost]
  );

  const applyAllSuggestedPrices = () => {
    setItems((prev) =>
      prev.map((item) => {
        const suggested = computeSuggestedPrices(item);
        if (!suggested) return item;
        return {
          ...item,
          show_margin_override: true,
          new_selling_price: suggested.suggestedSell,
          new_wholesale_price: suggested.suggestedWholesale,
        };
      })
    );
    showScanFeedback("updated", "تم تطبيق أسعار البيع المقترحة على البنود المتأثرة.");
  };

  // Re-show margin banner whenever the alert count grows
  const prevAlertCountRef = useRef(0);
  useEffect(() => {
    if (marginAlertItems.length > prevAlertCountRef.current) {
      setHideMarginBanner(false);
    }
    prevAlertCountRef.current = marginAlertItems.length;
  }, [marginAlertItems.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!supplierId) {
      setErrorMessage("يرجى اختيار المورد أولاً.");
      return;
    }
    if (!warehouseId) {
      setErrorMessage("يرجى اختيار المستودع المستلم.");
      return;
    }
    if (items.length === 0) {
      setErrorMessage("يرجى إضافة صنف واحد على الأقل في الفاتورة.");
      focusProductSearch();
      return;
    }
    if (items.some((it) => !Number.isFinite(it.quantity) || it.quantity <= 0)) {
      setErrorMessage("تأكد من أن جميع الكميات أكبر من صفر.");
      return;
    }
    if (isPaidExcessive) {
      setErrorMessage("المبلغ المسدد يتجاوز صافي إجمالي الفاتورة.");
      return;
    }
    if (paidAmount > 0 && !safeId) {
      setErrorMessage("يرجى اختيار الخزينة المسدد منها عند تسجيل دفعة نقدية.");
      return;
    }

    // Verify latest safe balance from server before submitting cash disbursement
    let activeSafe = selectedSafe;
    if (paidAmount > 0 && safeId) {
      const freshSafes = await refreshSafes(true);
      if (freshSafes) {
        activeSafe = freshSafes.find((s) => String(s.id) === safeId) ?? null;
      }
      if (
        activeSafe != null &&
        !activeSafe.allow_overdraft &&
        Number(activeSafe.current_balance) < paidAmount
      ) {
        setErrorMessage(
          `رصيد الخزينة [${activeSafe.name_ar || activeSafe.name}] المحدّث (${formatMoneyLtr(
            Number(activeSafe.current_balance),
            currencySymbol
          )}) غير كافٍ لسداد هذه الدفعة.`
        );
        return;
      }
    } else if (isSafeBalanceInsufficient && selectedSafe) {
      setErrorMessage(
        `رصيد الخزينة [${selectedSafe.name_ar || selectedSafe.name}] غير كافٍ لسداد هذه الدفعة.`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const priceUpdates = items
        .filter(
          (item) =>
            item.show_margin_override &&
            ((item.new_selling_price != null && item.new_selling_price > 0) ||
              (item.new_wholesale_price != null && item.new_wholesale_price > 0))
        )
        .map((item) => ({
          product_id: item.product_id,
          selling_price:
            item.new_selling_price != null && item.new_selling_price > 0
              ? item.new_selling_price
              : undefined,
          wholesale_price:
            item.new_wholesale_price != null && item.new_wholesale_price > 0
              ? item.new_wholesale_price
              : undefined,
        }));

      const payload = {
        supplier_id: Number(supplierId),
        warehouse_id: Number(warehouseId),
        safe_id: paidAmount > 0 && safeId ? Number(safeId) : null,
        invoice_date: invoiceDate,
        invoice_number: invoiceNumber.trim() || undefined,
        discount_amount: Number(effectiveDiscount.toFixed(2)),
        tax_amount: Number(taxAmount.toFixed(2)),
        shipping_cost: Number(Math.max(0, shippingCost).toFixed(2)),
        paid_amount: Number(Math.max(0, paidAmount).toFixed(2)),
        payment_method: paymentMethod,
        notes: notes.trim() || undefined,
        items: items.map((item) => ({
          product_id: item.product_id,
          product_unit_id: item.product_unit_id ?? undefined,
          unit_name: item.unit_name,
          unit_factor: Number(item.unit_factor) || 1,
          quantity: Number(item.quantity),
          unit_price: Number(item.unit_price),
          batch_number: item.batch_number.trim() || undefined,
          expiry_date: item.expiry_date || undefined,
        })),
        price_updates: priceUpdates.length > 0 ? priceUpdates : undefined,
      };

      const res = await authFetch("/api/purchases/invoices", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok || json.status !== "success") {
        throw new Error(json.message || "تعذر حفظ فاتورة الشراء.");
      }

      setSuccessMessage(
        json.message || "تم حفظ وتأكيد فاتورة الشراء وتوريد الأصناف للمخزن بنجاح!"
      );
      redirectTimerRef.current = setTimeout(() => {
        router.push("/admin/purchases/invoices");
      }, 900);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء ترحيل الفاتورة.";
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
    <form onSubmit={handleSubmit} className="space-y-6 pb-28">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-border dark:border-slate-800 shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              href="/admin/purchases"
              className="text-xs text-text-muted dark:text-slate-400 hover:text-primary transition-colors"
            >
              المشتريات
            </Link>
            <span className="text-xs text-text-muted dark:text-slate-500">/</span>
            <span className="text-xs font-bold text-foreground dark:text-slate-100">
              تسجيل فاتورة شراء واردة
            </span>
          </div>
          <h1 className="text-xl font-black text-foreground dark:text-slate-50 flex items-center gap-2">
            <ReceiptText className="w-5 h-5 text-primary dark:text-emerald-400" />
            <span>تسجيل فاتورة شراء واردة جديدة</span>
          </h1>
          <p className="text-xs text-text-muted dark:text-slate-400 mt-1">
            إدخال بضاعة للمستودع مع التوزيع النسبي لتكاليف الشحن وحماية هوامش الربح
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <Link
            href="/admin/purchases"
            className="flex-1 sm:flex-none text-center bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground dark:text-slate-100 border border-border dark:border-slate-700 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors"
          >
            إلغاء وعودة
          </Link>
          <button
            type="submit"
            disabled={
              isSubmitting ||
              isLoadingRefs ||
              warehouses.length === 0 ||
              isPaidExcessive ||
              isSafeBalanceInsufficient
            }
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-[#0A3A2C] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{isSubmitting ? "جاري الحفظ والترحيل..." : "تأكيد وترحيل الفاتورة"}</span>
          </button>
        </div>
      </div>

      {/* Reference Load Error Banner */}
      {refErrors.length > 0 && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 text-rose-800 dark:text-rose-200 rounded-2xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div>
              <p className="font-black">تعذر تحميل: {refErrors.join("، ")}</p>
              <p className="text-[11px] opacity-90 mt-0.5">
                تحقق من الاتصال بالخادم والصلاحيات ثم أعد المحاولة قبل ترحيل الفاتورة.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadReferenceData(false)}
            className="inline-flex items-center justify-center gap-1.5 bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 px-3 py-1.5 rounded-xl font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            إعادة المحاولة
          </button>
        </div>
      )}

      {successMessage && (
        <div className="p-4 bg-[#22C55E]/10 border border-[#22C55E]/30 text-primary dark:text-emerald-300 rounded-2xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 rounded-2xl text-xs font-bold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="إغلاق رسالة الخطأ"
            className="p-1 hover:bg-rose-500/15 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Global Margin Protection Warning Banner */}
      {marginAlertItems.length > 0 && !hideMarginBanner && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-100 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <div className="font-black text-amber-800 dark:text-amber-200 text-sm">
                تنبيه حماية هامش الربح: {marginAlertItems.length} صنف بارتفاع حقيقي في تكلفة الوحدة
              </div>
              <p className="text-amber-700 dark:text-amber-300">
                يُتجاهل فرق التقريب البسيط (أقل من 1% أو 0.02 {currencySymbol}). لن تتغير أسعار البيع إلا إذا عدّلتها أو طبّقت المقترح.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={applyAllSuggestedPrices}
              className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>تطبيق المقترح على الكل</span>
            </button>
            <button
              type="button"
              onClick={() => setHideMarginBanner(true)}
              aria-label="إخفاء التنبيه"
              className="p-1.5 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Invoice Header Details Card */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-border dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border dark:border-slate-800 pb-3">
          <h3 className="font-bold text-xs text-foreground dark:text-slate-100 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-primary dark:text-emerald-400" />
            <span>البيانات الأساسية للفاتورة والاستلام</span>
          </h3>
          {!isLoadingRefs && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-text-muted dark:text-slate-400">
                <span dir="ltr" className="tabular-nums">{formatArNumber(products.length)}</span> صنف جاهز للبحث
              </span>
              <button
                type="button"
                disabled={isRefreshingProducts}
                onClick={() => void refreshProducts(true)}
                title="تحديث دليل المنتجات لجلب الأصناف الجديدة"
                className="inline-flex items-center gap-1 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-foreground dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${isRefreshingProducts ? "animate-spin" : ""}`} />
                <span>{isRefreshingProducts ? "جاري التحديث..." : "تحديث الأصناف"}</span>
              </button>
            </div>
          )}
        </div>

        {isLoadingRefs ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="space-y-2">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-10 w-full rounded-xl" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {/* Supplier */}
            <div className="space-y-1.5">
              <label className="font-bold text-foreground dark:text-slate-200 block">
                المورد والشركة <span className="text-rose-500">*</span>
              </label>
              <SearchableSelect
                value={supplierId}
                options={supplierOptions}
                onChange={setSupplierId}
                ariaLabel="المورد والشركة"
                placeholder="-- اختر المورد --"
                searchPlaceholder="ابحث باسم المورد أو الكود أو الهاتف..."
                emptyLabel="لا يوجد موردون مسجلون"
              />
              {selectedSupplier ? (
                <div className="flex items-center justify-between text-[11px] px-1 text-text-muted dark:text-slate-400">
                  <span>الرصيد الحالي:</span>
                  <span
                    dir="ltr"
                    className={`font-bold tabular-nums ${
                      Number(selectedSupplier.current_balance) > 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-primary dark:text-emerald-400"
                    }`}
                  >
                    {formatMoneyLtr(Number(selectedSupplier.current_balance), currencySymbol)}
                  </span>
                </div>
              ) : suppliers.length === 0 ? (
                <Link
                  href="/admin/suppliers"
                  className="text-[11px] font-bold text-primary dark:text-emerald-400 hover:underline px-1 inline-block"
                >
                  + إضافة مورد جديد
                </Link>
              ) : null}
            </div>

            {/* Destination Warehouse */}
            <div className="space-y-1.5">
              <label className="font-bold text-foreground dark:text-slate-200 block">
                مستودع الاستلام الوارد <span className="text-rose-500">*</span>
              </label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                required
                className="w-full h-10 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-xl px-3 text-xs font-medium text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
              >
                <option value="">-- اختر المستودع --</option>
                {warehouses.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name} {wh.code ? `(${wh.code})` : ""}
                  </option>
                ))}
              </select>
              {warehouses.length === 0 && (
                <Link
                  href="/admin/inventory/warehouses"
                  className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline px-1 inline-block"
                >
                  لا توجد مستودعات — أضف مستودعاً أولاً
                </Link>
              )}
            </div>

            {/* Invoice Date */}
            <div className="space-y-1.5">
              <label className="font-bold text-foreground dark:text-slate-200 block">
                تاريخ الفاتورة <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                dir="ltr"
                lang="en"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                required
                className="w-full h-10 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-xl px-3 text-xs font-medium text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
              />
            </div>

            {/* Invoice Number */}
            <div className="space-y-1.5">
              <label className="font-bold text-foreground dark:text-slate-200 block">
                رقم فاتورة الشراء (اختياري)
              </label>
              <input
                type="text"
                dir="ltr"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="توليد تلقائي (PINV-...)"
                className="w-full h-10 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-xl px-3 text-xs font-bold text-foreground dark:text-slate-100 placeholder:text-right placeholder:font-normal focus:outline-none focus:border-primary"
              />
            </div>
          </div>
        )}

        {/* Unified Barcode & Searchable Product Picker */}
        <div
          ref={pickerContainerRef}
          className="relative bg-primary/5 dark:bg-emerald-950/30 p-4 rounded-xl border border-primary/20 dark:border-emerald-800/50 space-y-3 mt-2"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shrink-0">
                <ScanLine className="w-5 h-5" />
              </div>
              <div>
                <span className="font-black text-xs text-foreground dark:text-slate-100 block">
                  البحث والإدخال السريع بالباركود أو اسم الصنف
                </span>
                <span className="text-[11px] text-text-muted dark:text-slate-400">
                  يدعم باركود الوحدة والعبوة والكرتونة وكود الصنف والاسم العربي والإنجليزي
                </span>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-foreground dark:text-slate-200 select-none">
              <input
                type="checkbox"
                checked={autoAddBarcode}
                onChange={(e) => setAutoAddBarcode(e.target.checked)}
                className="w-4 h-4 rounded accent-[#0F4C3A]"
              />
              <span>إضافة فورية عند مطابقة الباركود</span>
            </label>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-text-muted dark:text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onFocus={() => setIsDropdownOpen(true)}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setNotFoundCode(null);
                  setActiveResultIdx(0);
                  setIsDropdownOpen(true);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="امسح الباركود أو اكتب اسم الصنف / SKU ثم اضغط Enter..."
                className="w-full h-11 bg-white dark:bg-slate-900 border border-primary/30 dark:border-emerald-700/60 rounded-xl pr-10 pl-10 text-xs font-bold text-foreground dark:text-slate-100 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 shadow-sm"
              />
              {isSearchingServer ? (
                <Loader2 className="w-4 h-4 text-primary dark:text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2 animate-spin pointer-events-none" />
              ) : searchTerm ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setNotFoundCode(null);
                    searchInputRef.current?.focus();
                  }}
                  aria-label="مسح البحث"
                  className="absolute left-3 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-foreground dark:hover:text-white rounded-md cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}

            {isDropdownOpen && !isLoadingRefs && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white dark:bg-slate-900 border border-border dark:border-slate-700 rounded-xl shadow-xl max-h-72 overflow-y-auto divide-y divide-border dark:divide-slate-800">
                {searchResults.length === 0 ? (
                  <div className="p-4 text-center text-xs text-text-muted dark:text-slate-400 space-y-2.5">
                    {isSearchingServer ? (
                      <div className="inline-flex items-center gap-2 font-bold text-primary dark:text-emerald-400">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جاري البحث المباشر في الخادم عن &quot;{searchTerm}&quot;...</span>
                      </div>
                    ) : (
                      <>
                        <div>لا توجد منتجات مطابقة للبحث &quot;{searchTerm}&quot;</div>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await refreshProducts(true);
                              if (searchTerm.trim()) {
                                await performServerScanLookup(searchTerm);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-foreground dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${isRefreshingProducts ? "animate-spin" : ""}`} />
                            <span>تحديث والبحث مجدداً</span>
                          </button>
                          <a
                            href="/admin/products/new"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-white px-3 py-1.5 text-[11px] font-bold hover:bg-[#0A3A2C] transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                            <span>إضافة صنف جديد (نافذة جديدة)</span>
                          </a>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  searchResults.map((product, idx) => {
                    const matchedUnit = getMatchedBarcodeForUnit(product, searchTerm);
                    const unitToShow = matchedUnit
                      ? resolveUnitForBarcodeMatch(product, matchedUnit, searchTerm)
                      : getDefaultPurchaseUnit(product);
                    const priceToShow = resolveUnitPurchasePrice(product, unitToShow);
                    const isActive = idx === Math.min(activeResultIdx, searchResults.length - 1);

                    return (
                      <button
                        key={product.id}
                        type="button"
                        onMouseEnter={() => setActiveResultIdx(idx)}
                        onClick={() => addProductToInvoice(product, unitToShow)}
                        className={`w-full text-right px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs transition-colors cursor-pointer ${
                          isActive
                            ? "bg-primary/10 dark:bg-emerald-900/40"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-foreground dark:text-slate-100 truncate">
                            {product.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-muted dark:text-slate-400 mt-0.5">
                            {(unitToShow.barcode || product.barcode) && (
                              <span dir="ltr" className="font-mono tabular-nums">
                                {unitToShow.barcode || product.barcode}
                              </span>
                            )}
                            {product.sku && (
                              <span dir="ltr" className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                                {product.sku}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1">
                              <span>
                                الوحدة: <strong className="text-foreground dark:text-slate-200">{unitToShow.name}</strong>
                                {unitToShow.factor !== 1 ? ` (×${unitToShow.factor})` : ""}
                              </span>
                              {unitToShow.is_default_purchase && (
                                <span className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded text-[9px] font-bold">
                                  افتراضية للشراء
                                </span>
                              )}
                            </span>
                            <span>
                              المتوفر: <span dir="ltr" className="tabular-nums font-bold">{formatArNumber(product.stock_quantity)}</span>
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0 text-left">
                          <span dir="ltr" className="font-black text-primary dark:text-emerald-400 tabular-nums block">
                            {formatMoneyLtr(priceToShow, currencySymbol)}
                          </span>
                          <span className="text-[10px] text-text-muted dark:text-slate-400">
                            سعر الشراء
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
            </div>

            <button
              type="button"
              onClick={() => {
                setIsDropdownOpen(false);
                setIsCameraScannerOpen(true);
              }}
              className="h-11 px-4 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white text-xs font-black shadow-sm shadow-primary/20 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>مسح بالكاميرا</span>
            </button>
          </div>

          {scanNotice && (
            <div
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[11px] font-bold border ${
                scanNotice.type === "added"
                  ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-200"
                  : "bg-sky-500/10 border-sky-500/25 text-sky-800 dark:text-sky-200"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{scanNotice.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setScanNotice(null)}
                aria-label="إغلاق الإشعار"
                className="p-0.5 hover:opacity-70 cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {notFoundCode && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-[11px] font-bold bg-rose-500/10 border border-rose-500/25 text-rose-800 dark:text-rose-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>
                  لم يتم العثور على صنف مطابق لـ{" "}
                  <span dir="ltr" className="font-mono">
                    [{notFoundCode}]
                  </span>{" "}
                  في دليل المنتجات.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isRefreshingProducts || isSearchingServer}
                  onClick={async () => {
                    await refreshProducts(true);
                    await performServerScanLookup(notFoundCode);
                  }}
                  className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-200 px-2.5 py-1 rounded-lg text-[11px] font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3 h-3 ${isRefreshingProducts || isSearchingServer ? "animate-spin" : ""}`} />
                  <span>تحديث وإعادة البحث</span>
                </button>
                <a
                  href="/admin/products/new"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 bg-primary text-white px-2.5 py-1 rounded-lg text-[11px] font-bold hover:bg-[#0A3A2C]"
                >
                  <Plus className="w-3 h-3" />
                  <span>إضافة صنف جديد</span>
                </a>
                <button
                  type="button"
                  onClick={() => setNotFoundCode(null)}
                  aria-label="إغلاق التنبيه"
                  className="p-1 hover:bg-rose-500/15 rounded-lg cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Items Table Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60">
          <div className="flex flex-wrap items-center gap-2">
            <Boxes className="w-4 h-4 text-primary dark:text-emerald-400" />
            <h3 className="font-bold text-xs text-foreground dark:text-slate-100">
              جدول أصناف وبنود الشحنة المستلمة
            </h3>
            <span className="text-[11px] font-bold text-text-muted dark:text-slate-300 bg-white dark:bg-slate-900 px-2.5 py-0.5 rounded-full border border-border dark:border-slate-700 tabular-nums">
              {items.length} أصناف
            </span>
            {items.length > 0 && (
              <span className="text-[11px] font-medium text-text-muted dark:text-slate-400 hidden sm:inline">
                (إجمالي الوحدات الأساسية:{" "}
                <strong dir="ltr" className="tabular-nums text-foreground dark:text-slate-200">
                  {formatArNumber(totalBasePieces, { maximumFractionDigits: 2 })}
                </strong>
                {" — "}الأحدث في الأعلى)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {items.length > 0 &&
              (confirmClearItems ? (
                <div className="inline-flex items-center gap-1.5 bg-rose-500/10 border border-rose-500/30 rounded-xl px-2.5 py-1 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  <span>تأكيد إفراغ الجدول؟</span>
                  <button
                    type="button"
                    onClick={() => {
                      setItems([]);
                      setConfirmClearItems(false);
                    }}
                    className="bg-rose-600 hover:bg-rose-700 text-white px-2 py-0.5 rounded-lg cursor-pointer"
                  >
                    نعم
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearItems(false)}
                    className="hover:underline px-1 cursor-pointer"
                  >
                    تراجع
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearItems(true)}
                  className="inline-flex items-center gap-1 text-text-muted hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 px-2.5 py-1.5 rounded-xl text-[11px] font-bold hover:bg-rose-500/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>إفراغ الجدول</span>
                </button>
              ))}
            <button
              type="button"
              onClick={() => {
                setIsDropdownOpen(false);
                setIsCameraScannerOpen(true);
              }}
              className="flex items-center gap-1.5 bg-primary text-white hover:bg-[#0A3A2C] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">مسح بالكاميرا</span>
              <span className="sm:hidden">مسح</span>
            </button>
            <button
              type="button"
              onClick={focusProductSearch}
              className="flex items-center gap-1.5 bg-primary/10 dark:bg-emerald-500/15 text-primary dark:text-emerald-300 hover:bg-primary/20 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة صنف</span>
            </button>
          </div>
        </div>

        {/* Mobile Cards View (Zero Horizontal Scroll) */}
        <div className="md:hidden divide-y divide-border dark:divide-slate-800">
          {items.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={Camera}
                title="لم يتم إضافة أصناف بعد"
                description="اضغط زر مسح بالكاميرا لتصوير الباركود وإضافة الأصناف بسرعة من هاتفك، أو ابحث باسم الصنف."
                actionLabel="مسح باركود بالكاميرا"
                onAction={() => {
                  setIsDropdownOpen(false);
                  setIsCameraScannerOpen(true);
                }}
                compact
              />
            </div>
          ) : (
            items.map((item, idx) => {
              const landed = getLandedUnitCost(item);
              const baseLanded = getBaseLandedUnitCost(item);
              const isCostIncreased = isMeaningfulCostIncrease(baseLanded, item.last_base_cost);
              const costIncreasePct =
                item.last_base_cost > 0
                  ? ((baseLanded - item.last_base_cost) / item.last_base_cost) * 100
                  : 0;
              const unitKey = `${item.product_unit_id ?? "base"}::${item.unit_name}`;
              const isHighlighted = lastAddedKey === item.key;
              const isBatchExpanded = Boolean(expandedBatchKeys[item.key] || item.batch_number || item.expiry_date);
              const retailMarginPct =
                baseLanded > 0 && item.current_selling_price > 0
                  ? ((item.current_selling_price - baseLanded) / baseLanded) * 100
                  : null;

              return (
                <div
                  key={`mobile-${item.key}`}
                  className={`p-3.5 space-y-3 transition-colors ${
                    isHighlighted ? "bg-emerald-500/10 dark:bg-emerald-900/25" : ""
                  }`}
                >
                  {/* Card Header: Index + Name + Delete */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <span
                        dir="ltr"
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-[11px] font-bold tabular-nums shrink-0 mt-0.5 ${
                          idx === 0
                            ? "bg-primary text-white"
                            : "bg-slate-100 dark:bg-slate-800 text-text-muted dark:text-slate-400"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-xs text-foreground dark:text-slate-100 leading-snug">
                            {item.product_name}
                          </span>
                          {idx === 0 && isHighlighted && (
                            <span className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded text-[9px] font-bold">
                              أحدث إضافة
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[10px] text-text-muted dark:text-slate-400">
                          {item.barcode && (
                            <span dir="ltr" className="font-mono tabular-nums">
                              {item.barcode}
                            </span>
                          )}
                          {item.current_selling_price > 0 && (
                            <span>
                              البيع:{" "}
                              <strong dir="ltr" className="tabular-nums text-foreground dark:text-slate-200">
                                {formatMoneyLtr(item.current_selling_price, currencySymbol)}
                              </strong>
                              {retailMarginPct !== null && (
                                <span
                                  dir="ltr"
                                  className={`mr-1 font-bold tabular-nums ${
                                    retailMarginPct < 5
                                      ? "text-rose-600 dark:text-rose-400"
                                      : "text-emerald-600 dark:text-emerald-400"
                                  }`}
                                >
                                  ({retailMarginPct >= 0 ? "+" : ""}
                                  {retailMarginPct.toFixed(0)}%)
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeItem(item.key)}
                      aria-label={`حذف ${item.product_name}`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-text-muted hover:text-rose-600 hover:bg-rose-500/10 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Unit Picker */}
                  <div className="space-y-1">
                    {item.units.length > 1 ? (
                      <select
                        value={unitKey}
                        onChange={(e) => handleUnitChange(item, e.target.value)}
                        aria-label="وحدة الشراء"
                        className="w-full h-10 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-xl px-3 text-xs font-bold text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
                      >
                        {item.units.map((u) => (
                          <option
                            key={`${u.id ?? "base"}::${u.name}`}
                            value={`${u.id ?? "base"}::${u.name}`}
                          >
                            {u.name} {u.factor !== 1 ? `(×${u.factor})` : ""}
                            {u.is_default_purchase ? " ★" : ""}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-xl px-3 h-9 text-xs font-bold text-foreground dark:text-slate-100">
                        <span>{item.unit_name}</span>
                        <span dir="ltr" className="text-[10px] font-mono text-text-muted">
                          ×{item.unit_factor}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Quantity Stepper & Unit Price */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-text-muted dark:text-slate-400 block">
                        الكمية
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(item.key, {
                              quantity: Number(Math.max(1, item.quantity - 1).toFixed(2)),
                            })
                          }
                          aria-label="تقليل الكمية"
                          className="w-9 h-10 shrink-0 flex items-center justify-center rounded-xl border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 active:bg-slate-200 text-foreground dark:text-slate-200 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          dir="ltr"
                          lang="en"
                          inputMode="decimal"
                          min="0.01"
                          step="0.01"
                          onFocus={(e) => e.currentTarget.select()}
                          onWheel={blurOnWheel}
                          value={item.quantity === 0 ? "" : item.quantity}
                          onChange={(e) =>
                            updateItem(item.key, {
                              quantity: e.target.value === "" ? 0 : Math.max(0, Number(e.target.value)),
                            })
                          }
                          className="w-full min-w-0 h-10 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-xl px-1.5 text-center text-xs font-black tabular-nums text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(item.key, {
                              quantity: Number((item.quantity + 1).toFixed(2)),
                            })
                          }
                          aria-label="زيادة الكمية"
                          className="w-9 h-10 shrink-0 flex items-center justify-center rounded-xl border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 active:bg-slate-200 text-foreground dark:text-slate-200 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-text-muted dark:text-slate-400 block">
                        سعر الشراء ({currencySymbol})
                      </span>
                      <input
                        type="number"
                        dir="ltr"
                        lang="en"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        onFocus={(e) => e.currentTarget.select()}
                        onWheel={blurOnWheel}
                        value={item.unit_price === 0 ? "" : item.unit_price}
                        placeholder="0.00"
                        onChange={(e) =>
                          updateItem(item.key, {
                            unit_price: e.target.value === "" ? 0 : Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="w-full h-10 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-xl px-3 text-xs font-black tabular-nums text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  {/* Subtotal & Landed Breakdown */}
                  <div className="flex items-center justify-between gap-2 bg-slate-50/90 dark:bg-slate-800/60 border border-border/70 dark:border-slate-700/70 rounded-xl px-3 py-2 text-[11px]">
                    <div className="text-text-muted dark:text-slate-400">
                      {item.unit_factor > 1 ? (
                        <span>
                          للقطعة:{" "}
                          <strong dir="ltr" className="tabular-nums text-primary dark:text-emerald-400">
                            {formatMoneyLtr(baseLanded, currencySymbol)}
                          </strong>
                        </span>
                      ) : (
                        <span>
                          بعد الشحن:{" "}
                          <strong dir="ltr" className="tabular-nums text-primary dark:text-emerald-400">
                            {formatMoneyLtr(landed, currencySymbol)}
                          </strong>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-text-muted dark:text-slate-400">الإجمالي:</span>
                      <strong dir="ltr" className="text-xs font-black tabular-nums text-foreground dark:text-slate-100">
                        {formatMoneyLtr(item.quantity * item.unit_price, currencySymbol)}
                      </strong>
                    </div>
                  </div>

                  {/* Cost Increase Alert */}
                  {isCostIncreased && (
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-amber-800 dark:text-amber-200 bg-amber-500/10 px-2.5 py-2 rounded-xl border border-amber-500/25 font-bold">
                      <div className="flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>
                          ارتفاع التكلفة{" "}
                          <span dir="ltr" className="tabular-nums">
                            +{costIncreasePct.toFixed(1)}%
                          </span>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => applySuggestedSellingPrice(item)}
                        className="inline-flex items-center gap-1 text-primary dark:text-emerald-300 underline cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        تطبيق المقترح
                      </button>
                    </div>
                  )}

                  {/* Quick Toggles: Price Override & Batch/Expiry */}
                  <div className="flex items-center gap-3 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() =>
                        updateItem(item.key, {
                          show_margin_override: !item.show_margin_override,
                        })
                      }
                      className="inline-flex items-center gap-1 text-primary dark:text-emerald-400 cursor-pointer"
                    >
                      <Tag className="w-3 h-3" />
                      <span>{item.show_margin_override ? "إخفاء التسعير" : "تعديل سعر البيع"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBatchKeys((prev) => ({
                          ...prev,
                          [item.key]: !prev[item.key],
                        }))
                      }
                      className="inline-flex items-center gap-1 text-text-muted dark:text-slate-400 cursor-pointer"
                    >
                      {isBatchExpanded ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                      <span>تشغيلة / صلاحية</span>
                    </button>
                  </div>

                  {item.show_margin_override && (
                    <div className="p-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl border border-border dark:border-slate-700 grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <span className="text-text-muted dark:text-slate-400 block mb-1 font-bold">
                          البيع الجديد ({currencySymbol})
                        </span>
                        <input
                          type="number"
                          dir="ltr"
                          lang="en"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          placeholder="اتركه للإبقاء"
                          onFocus={(e) => e.currentTarget.select()}
                          onWheel={blurOnWheel}
                          value={item.new_selling_price ?? ""}
                          onChange={(e) =>
                            updateItem(item.key, {
                              new_selling_price:
                                e.target.value === "" ? undefined : Number(e.target.value),
                            })
                          }
                          className="w-full h-9 bg-white dark:bg-slate-900 border border-border dark:border-slate-700 rounded-lg px-2 font-bold tabular-nums text-foreground dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <span className="text-text-muted dark:text-slate-400 block mb-1 font-bold">
                          الجملة الجديد ({currencySymbol})
                        </span>
                        <input
                          type="number"
                          dir="ltr"
                          lang="en"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          placeholder="اختياري"
                          onFocus={(e) => e.currentTarget.select()}
                          onWheel={blurOnWheel}
                          value={item.new_wholesale_price ?? ""}
                          onChange={(e) =>
                            updateItem(item.key, {
                              new_wholesale_price:
                                e.target.value === "" ? undefined : Number(e.target.value),
                            })
                          }
                          className="w-full h-9 bg-white dark:bg-slate-900 border border-border dark:border-slate-700 rounded-lg px-2 font-bold tabular-nums text-foreground dark:text-slate-100"
                        />
                      </div>
                    </div>
                  )}

                  {isBatchExpanded && (
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <input
                        type="text"
                        placeholder="رقم التشغيلة"
                        aria-label="رقم التشغيلة"
                        value={item.batch_number}
                        onChange={(e) =>
                          updateItem(item.key, { batch_number: e.target.value })
                        }
                        className="w-full h-9 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-lg px-2.5 text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
                      />
                      <input
                        type="date"
                        dir="ltr"
                        lang="en"
                        aria-label="تاريخ الصلاحية"
                        value={item.expiry_date}
                        onChange={(e) =>
                          updateItem(item.key, { expiry_date: e.target.value })
                        }
                        className="w-full h-9 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-lg px-2 text-text-muted dark:text-slate-300 focus:outline-none focus:border-primary"
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-right text-xs min-w-[960px]">
            <thead className="bg-slate-100/80 dark:bg-slate-800/80 text-text-muted dark:text-slate-300 font-bold border-b border-border dark:border-slate-700">
              <tr>
                <th className="py-3 px-2.5 w-10 text-center">#</th>
                <th className="py-3 px-3 min-w-[245px]">الصنف</th>
                <th className="py-3 px-3 min-w-[155px]">الوحدة والمعامل</th>
                <th className="py-3 px-3 w-32 text-center">الكمية</th>
                <th className="py-3 px-3 w-28">سعر الشراء ({currencySymbol})</th>
                <th className="py-3 px-3 w-32">التكلفة بعد الشحن</th>
                <th className="py-3 px-3 min-w-[155px]">التشغيلة والصلاحية</th>
                <th className="py-3 px-3 w-28">الإجمالي</th>
                <th className="py-3 px-2.5 w-12 text-center">حذف</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border dark:divide-slate-800">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <EmptyState
                      icon={ScanLine}
                      title="لم يتم إضافة أصناف بعد"
                      description="امسح الباركود أو ابحث باسم الصنف في الشريط أعلاه لإضافته فوراً بوحدة الشراء الافتراضية وآخر سعر شراء مسجّل."
                      actionLabel="البحث عن صنف"
                      onAction={focusProductSearch}
                      compact
                    />
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => {
                  const landed = getLandedUnitCost(item);
                  const baseLanded = getBaseLandedUnitCost(item);
                  const isCostIncreased = isMeaningfulCostIncrease(baseLanded, item.last_base_cost);
                  const costIncreasePct =
                    item.last_base_cost > 0
                      ? ((baseLanded - item.last_base_cost) / item.last_base_cost) * 100
                      : 0;
                  const unitKey = `${item.product_unit_id ?? "base"}::${item.unit_name}`;
                  const isHighlighted = lastAddedKey === item.key;
                  const retailMarginPct =
                    baseLanded > 0 && item.current_selling_price > 0
                      ? ((item.current_selling_price - baseLanded) / baseLanded) * 100
                      : null;

                  return (
                    <tr
                      key={item.key}
                      className={`transition-colors align-top ${
                        isHighlighted
                          ? "bg-emerald-500/10 dark:bg-emerald-900/25"
                          : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      }`}
                    >
                      {/* Row Number */}
                      <td className="py-3 px-2.5 text-center">
                        <span
                          dir="ltr"
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-[11px] font-bold tabular-nums ${
                            idx === 0
                              ? "bg-primary text-white"
                              : "bg-slate-100 dark:bg-slate-800 text-text-muted dark:text-slate-400"
                          }`}
                        >
                          {idx + 1}
                        </span>
                      </td>

                      {/* Product Info & Price Override */}
                      <td className="py-3 px-3 min-w-[245px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-foreground dark:text-slate-100 leading-snug">
                            {item.product_name}
                          </span>
                          {idx === 0 && isHighlighted && (
                            <span className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded text-[9px] font-bold">
                              أحدث إضافة
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[10px] text-text-muted dark:text-slate-400">
                          {item.barcode && (
                            <span dir="ltr" className="font-mono tabular-nums">
                              {item.barcode}
                            </span>
                          )}
                          {item.current_selling_price > 0 && (
                            <span>
                              البيع:{" "}
                              <strong dir="ltr" className="tabular-nums text-foreground dark:text-slate-200">
                                {formatMoneyLtr(item.current_selling_price, currencySymbol)}
                              </strong>
                              {retailMarginPct !== null && (
                                <span
                                  dir="ltr"
                                  className={`mr-1 font-bold tabular-nums ${
                                    retailMarginPct < 5
                                      ? "text-rose-600 dark:text-rose-400"
                                      : "text-emerald-600 dark:text-emerald-400"
                                  }`}
                                >
                                  ({retailMarginPct >= 0 ? "+" : ""}
                                  {retailMarginPct.toFixed(0)}%)
                                </span>
                              )}
                            </span>
                          )}
                          {!item.is_taxable && (
                            <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded font-bold">
                              معفى ضريبياً
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(item.key, {
                                show_margin_override: !item.show_margin_override,
                              })
                            }
                            className="inline-flex items-center gap-1 text-primary dark:text-emerald-400 hover:underline font-bold cursor-pointer"
                          >
                            <Tag className="w-3 h-3" />
                            <span>
                              {item.show_margin_override ? "إخفاء التسعير" : "تعديل سعر البيع"}
                            </span>
                          </button>
                        </div>

                        {isCostIncreased && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-amber-800 dark:text-amber-200 bg-amber-500/10 px-2 py-1 rounded-lg border border-amber-500/25 font-bold">
                            <AlertTriangle className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>
                              ارتفعت التكلفة{" "}
                              <span dir="ltr" className="tabular-nums">
                                ({formatMoneyLtr(item.last_base_cost, currencySymbol)} ← {formatMoneyLtr(baseLanded, currencySymbol)})
                              </span>{" "}
                              <span dir="ltr" className="text-amber-700 dark:text-amber-300 tabular-nums">
                                +{costIncreasePct.toFixed(1)}%
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => applySuggestedSellingPrice(item)}
                              className="inline-flex items-center gap-1 text-primary dark:text-emerald-300 underline hover:opacity-80 cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" />
                              تطبيق المقترح
                            </button>
                          </div>
                        )}

                        {item.show_margin_override && (
                          <div className="mt-2 p-2.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-border dark:border-slate-700 space-y-2 text-[11px]">
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <span className="text-text-muted dark:text-slate-400 block mb-0.5 font-bold">
                                  سعر البيع الجديد ({currencySymbol}):
                                </span>
                                <input
                                  type="number"
                                  dir="ltr"
                                  lang="en"
                                  inputMode="decimal"
                                  step="0.01"
                                  min="0"
                                  placeholder="اتركه للإبقاء"
                                  onFocus={(e) => e.currentTarget.select()}
                                  onWheel={blurOnWheel}
                                  value={item.new_selling_price ?? ""}
                                  onChange={(e) =>
                                    updateItem(item.key, {
                                      new_selling_price:
                                        e.target.value === "" ? undefined : Number(e.target.value),
                                    })
                                  }
                                  className="w-full bg-white dark:bg-slate-900 border border-border dark:border-slate-700 rounded-md px-2 py-1 font-bold tabular-nums text-foreground dark:text-slate-100"
                                />
                              </div>
                              <div>
                                <span className="text-text-muted dark:text-slate-400 block mb-0.5 font-bold">
                                  سعر الجملة الجديد ({currencySymbol}):
                                </span>
                                <input
                                  type="number"
                                  dir="ltr"
                                  lang="en"
                                  inputMode="decimal"
                                  step="0.01"
                                  min="0"
                                  placeholder="اختياري"
                                  onFocus={(e) => e.currentTarget.select()}
                                  onWheel={blurOnWheel}
                                  value={item.new_wholesale_price ?? ""}
                                  onChange={(e) =>
                                    updateItem(item.key, {
                                      new_wholesale_price:
                                        e.target.value === "" ? undefined : Number(e.target.value),
                                    })
                                  }
                                  className="w-full bg-white dark:bg-slate-900 border border-border dark:border-slate-700 rounded-md px-2 py-1 font-bold tabular-nums text-foreground dark:text-slate-100"
                                />
                              </div>
                            </div>
                            <p className="text-[10px] text-text-muted dark:text-slate-400">
                              سيُحدّث سعر الوحدة الأساسية للمنتج بالقيم المدخلة عند ترحيل الفاتورة.
                            </p>
                          </div>
                        )}
                      </td>

                      {/* Unit Picker */}
                      <td className="py-3 px-3">
                        {item.units.length > 1 ? (
                          <div className="space-y-1">
                            <select
                              value={unitKey}
                              onChange={(e) => handleUnitChange(item, e.target.value)}
                              className="w-full h-9 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-lg px-2.5 text-xs font-bold text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
                            >
                              {item.units.map((u) => (
                                <option
                                  key={`${u.id ?? "base"}::${u.name}`}
                                  value={`${u.id ?? "base"}::${u.name}`}
                                >
                                  {u.name} {u.factor !== 1 ? `(×${u.factor})` : ""}
                                  {u.is_default_purchase ? " ★" : ""}
                                </option>
                              ))}
                            </select>
                            <span className="text-[10px] text-text-muted dark:text-slate-400 block px-0.5">
                              معامل: <span dir="ltr" className="font-mono font-bold">×{item.unit_factor}</span>
                              {item.quantity > 0 && item.unit_factor !== 1 && (
                                <span className="mr-1.5">
                                  ({formatArNumber(item.quantity * item.unit_factor, { maximumFractionDigits: 2 })} وحدة أساسية)
                                </span>
                              )}
                            </span>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <div className="text-xs font-bold text-foreground dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-lg px-2.5 py-2">
                              {item.unit_name}
                            </div>
                            <span className="text-[10px] text-text-muted dark:text-slate-400 block px-0.5">
                              معامل: <span dir="ltr" className="font-mono font-bold">×{item.unit_factor}</span>
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Quantity with quick steppers */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(item.key, {
                                quantity: Number(Math.max(1, item.quantity - 1).toFixed(2)),
                              })
                            }
                            aria-label="تقليل الكمية"
                            className="w-7 h-9 shrink-0 flex items-center justify-center rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-foreground dark:text-slate-200 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            dir="ltr"
                            lang="en"
                            inputMode="decimal"
                            min="0.01"
                            step="0.01"
                            onFocus={(e) => e.currentTarget.select()}
                            onWheel={blurOnWheel}
                            value={item.quantity === 0 ? "" : item.quantity}
                            onChange={(e) =>
                              updateItem(item.key, {
                                quantity: e.target.value === "" ? 0 : Math.max(0, Number(e.target.value)),
                              })
                            }
                            className="w-full min-w-[48px] h-9 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-lg px-1.5 text-center text-xs font-bold tabular-nums text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(item.key, {
                                quantity: Number((item.quantity + 1).toFixed(2)),
                              })
                            }
                            aria-label="زيادة الكمية"
                            className="w-7 h-9 shrink-0 flex items-center justify-center rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-foreground dark:text-slate-200 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </td>

                      {/* Unit Price */}
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          dir="ltr"
                          lang="en"
                          inputMode="decimal"
                          min="0"
                          step="0.01"
                          onFocus={(e) => e.currentTarget.select()}
                          onWheel={blurOnWheel}
                          value={item.unit_price === 0 ? "" : item.unit_price}
                          placeholder="0.00"
                          onChange={(e) =>
                            updateItem(item.key, {
                              unit_price: e.target.value === "" ? 0 : Math.max(0, Number(e.target.value)),
                            })
                          }
                          className="w-full h-9 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-lg px-2.5 text-xs font-bold tabular-nums text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
                        />
                      </td>

                      {/* Landed Unit Cost */}
                      <td className="py-3 px-3">
                        <span
                          dir="ltr"
                          className="font-black text-primary dark:text-emerald-400 tabular-nums block text-right"
                        >
                          {formatMoneyLtr(landed, currencySymbol)}
                        </span>
                        {item.unit_factor > 1 ? (
                          <span className="text-[10px] text-text-muted dark:text-slate-400 block">
                            للقطعة:{" "}
                            <strong dir="ltr" className="tabular-nums text-foreground dark:text-slate-200">
                              {formatMoneyLtr(baseLanded, currencySymbol)}
                            </strong>
                          </span>
                        ) : (
                          <span className="text-[10px] text-text-muted dark:text-slate-400 block">
                            {shippingCost > 0 ? "شامل نصيب الشحن" : "بدون شحن"}
                          </span>
                        )}
                      </td>

                      {/* Batch & Expiry */}
                      <td className="py-3 px-3">
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            placeholder="رقم التشغيلة"
                            aria-label="رقم التشغيلة"
                            value={item.batch_number}
                            onChange={(e) =>
                              updateItem(item.key, { batch_number: e.target.value })
                            }
                            className="w-full h-8 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-lg px-2 text-[11px] text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
                          />
                          <input
                            type="date"
                            dir="ltr"
                            lang="en"
                            aria-label="تاريخ الصلاحية"
                            title="تاريخ الصلاحية"
                            value={item.expiry_date}
                            onChange={(e) =>
                              updateItem(item.key, { expiry_date: e.target.value })
                            }
                            className="w-full h-8 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-lg px-2 text-[11px] text-text-muted dark:text-slate-300 focus:outline-none focus:border-primary"
                          />
                        </div>
                      </td>

                      {/* Line Subtotal */}
                      <td className="py-3 px-3">
                        <span
                          dir="ltr"
                          className="font-black text-foreground dark:text-slate-100 tabular-nums block text-right"
                        >
                          {formatMoneyLtr(item.quantity * item.unit_price, currencySymbol)}
                        </span>
                      </td>

                      {/* Delete Action */}
                      <td className="py-3 px-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => removeItem(item.key)}
                          title="حذف الصنف"
                          aria-label={`حذف ${item.product_name}`}
                          className="p-2 text-text-muted dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer Calculation & Payment Settlement Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Safe & Payment Details */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-border dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-xs text-foreground dark:text-slate-100 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-primary dark:text-emerald-400" />
                <span>تسوية السداد والخزينة</span>
              </h3>
              <button
                type="button"
                disabled={isRefreshingSafes}
                onClick={() => void refreshSafes(true)}
                title="تحديث أرصدة الخزائن والموردين"
                className="inline-flex items-center gap-1 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-text-muted dark:text-slate-300 hover:text-foreground hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${isRefreshingSafes ? "animate-spin" : ""}`} />
                <span>{isRefreshingSafes ? "تحديث..." : "تحديث الخزن"}</span>
              </button>
            </div>

            {/* Quick Payment Buttons */}
            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setPaidAmount(0)}
                className={`px-2.5 py-1 rounded-lg font-bold border transition-colors cursor-pointer ${
                  paidAmount === 0
                    ? "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
                    : "bg-slate-50 dark:bg-slate-800 border-border dark:border-slate-700 text-text-muted dark:text-slate-300 hover:bg-slate-100"
                }`}
              >
                آجل بالكامل
              </button>
              <button
                type="button"
                disabled={netGrandTotal <= 0}
                onClick={() => {
                  setPaidAmount(Number((netGrandTotal / 2).toFixed(2)));
                  void refreshSafes(false);
                }}
                className="px-2.5 py-1 rounded-lg font-bold border bg-slate-50 dark:bg-slate-800 border-border dark:border-slate-700 text-text-muted dark:text-slate-300 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                50%
              </button>
              <button
                type="button"
                disabled={netGrandTotal <= 0}
                onClick={() => {
                  setPaidAmount(Number(netGrandTotal.toFixed(2)));
                  void refreshSafes(false);
                }}
                className="px-2.5 py-1 rounded-lg font-bold border bg-primary/10 border-primary/30 text-primary dark:text-emerald-300 hover:bg-primary/20 disabled:opacity-50 cursor-pointer"
              >
                سداد كامل
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <label className="font-bold text-foreground dark:text-slate-200 block">
                طريقة الدفع
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(
                    e.target.value as "cash" | "bank_transfer" | "check" | "card"
                  )
                }
                className="w-full h-10 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-xl px-3 text-xs font-medium text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
              >
                <option value="cash">نقداً من الخزينة</option>
                <option value="bank_transfer">تحويل بنكي</option>
                <option value="check">شيك بنكي</option>
                <option value="card">بطاقة دفع</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-bold text-foreground dark:text-slate-200 block">
                  الخزينة المسدد منها
                </label>
                {lastSafesUpdatedAt && (
                  <span className="text-[10px] text-text-muted dark:text-slate-400 tabular-nums" dir="ltr">
                    آخر تحديث: {formatClockTime(lastSafesUpdatedAt)}
                  </span>
                )}
              </div>
              <select
                value={safeId}
                onChange={(e) => {
                  setSafeId(e.target.value);
                  void refreshSafes(false);
                }}
                disabled={paidAmount <= 0}
                className="w-full h-10 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-xl px-3 text-xs font-medium text-foreground dark:text-slate-100 focus:outline-none focus:border-primary disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <option value="">-- اختر الخزينة --</option>
                {safes.map((sf) => (
                  <option key={sf.id} value={sf.id}>
                    {sf.name_ar || sf.name || sf.code} ({formatMoneyLtr(Number(sf.current_balance), currencySymbol)})
                  </option>
                ))}
              </select>
              {selectedSafe && (
                <div className="flex items-center justify-between text-[11px] px-1 text-text-muted dark:text-slate-400">
                  <span>الرصيد المتاح:</span>
                  <span
                    dir="ltr"
                    className={`font-bold tabular-nums ${
                      isSafeBalanceInsufficient
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-primary dark:text-emerald-400"
                    }`}
                  >
                    {formatMoneyLtr(Number(selectedSafe.current_balance), currencySymbol)}
                  </span>
                </div>
              )}
              {isSafeBalanceInsufficient && (
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 px-1">
                  رصيد الخزينة غير كافٍ لسداد هذه الدفعة. حدّث الخزن إذا تم تحصيل مبيعات جديدة.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-foreground dark:text-slate-200 block">
                المبلغ المدفوع فوراً ({currencySymbol})
              </label>
              <input
                type="number"
                dir="ltr"
                lang="en"
                inputMode="decimal"
                step="0.01"
                min="0"
                onFocus={(e) => {
                  e.currentTarget.select();
                  void refreshSafes(false);
                }}
                onWheel={blurOnWheel}
                value={paidAmount === 0 ? "" : paidAmount}
                placeholder="0.00"
                onChange={(e) =>
                  setPaidAmount(e.target.value === "" ? 0 : Math.max(0, Number(e.target.value)))
                }
                className={`w-full h-10 bg-slate-50 dark:bg-slate-800 border rounded-xl px-3 text-xs font-bold tabular-nums focus:outline-none ${
                  isPaidExcessive
                    ? "border-rose-500 text-rose-600 dark:text-rose-400"
                    : "border-border dark:border-slate-700 text-primary dark:text-emerald-400 focus:border-primary"
                }`}
              />
              {isPaidExcessive && (
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 px-1">
                  المبلغ يتجاوز صافي الفاتورة.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-foreground dark:text-slate-200 block">
                المتبقي لحساب المورد (آجل)
              </label>
              <div
                dir="ltr"
                className="w-full h-10 flex items-center bg-slate-100 dark:bg-slate-800/70 border border-border dark:border-slate-700 rounded-xl px-3 text-xs font-black tabular-nums text-rose-600 dark:text-rose-400"
              >
                {formatMoneyLtr(remainingAmount, currencySymbol)}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-foreground dark:text-slate-200 block text-xs">
              ملاحظات وبيان الشحنة
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="سجل أي ملاحظات خاصة بالشحنة أو رقم إذن الاستلام المخزني..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-xl p-3 text-xs text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        {/* Financial Breakdown */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-border dark:border-slate-800 shadow-sm space-y-3 text-xs">
          <h3 className="font-bold text-xs text-foreground dark:text-slate-100 flex items-center gap-2 border-b border-border dark:border-slate-800 pb-3">
            <ReceiptText className="w-4 h-4 text-primary dark:text-emerald-400" />
            <span>حساب الإجماليات والضرائب والشحن</span>
          </h3>

          <div className="space-y-2.5">
            <div className="flex justify-between items-center">
              <span className="text-text-muted dark:text-slate-400">مجموع الأصناف:</span>
              <span dir="ltr" className="font-bold tabular-nums text-foreground dark:text-slate-100">
                {formatMoneyLtr(itemsSubtotal, currencySymbol)}
              </span>
            </div>

            <div className="flex justify-between items-center gap-3">
              <span className="text-text-muted dark:text-slate-400 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-primary dark:text-emerald-400 shrink-0" />
                <span>مصاريف الشحن والتفريغ (توزع على التكلفة):</span>
              </span>
              <div className="relative w-32 shrink-0">
                <input
                  type="number"
                  dir="ltr"
                  lang="en"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  onFocus={(e) => e.currentTarget.select()}
                  onWheel={blurOnWheel}
                  value={shippingCost === 0 ? "" : shippingCost}
                  placeholder="0.00"
                  onChange={(e) =>
                    setShippingCost(e.target.value === "" ? 0 : Math.max(0, Number(e.target.value)))
                  }
                  className="w-full h-9 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-lg pr-2 pl-9 text-xs font-bold tabular-nums text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
                />
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-text-muted dark:text-slate-400 pointer-events-none">
                  {currencySymbol}
                </span>
              </div>
            </div>

            <div className="flex justify-between items-center gap-3">
              <span className="text-text-muted dark:text-slate-400">خصم تجاري / ترويجي:</span>
              <div className="relative w-32 shrink-0">
                <input
                  type="number"
                  dir="ltr"
                  lang="en"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  onFocus={(e) => e.currentTarget.select()}
                  onWheel={blurOnWheel}
                  value={discountAmount === 0 ? "" : discountAmount}
                  placeholder="0.00"
                  onChange={(e) =>
                    setDiscountAmount(
                      e.target.value === "" ? 0 : Math.max(0, Number(e.target.value))
                    )
                  }
                  className="w-full h-9 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-lg pr-2 pl-9 text-xs font-bold tabular-nums text-primary dark:text-emerald-400 focus:outline-none focus:border-primary"
                />
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-text-muted dark:text-slate-400 pointer-events-none">
                  {currencySymbol}
                </span>
              </div>
            </div>
            {isDiscountExcessive && (
              <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                الخصم أكبر من مجموع الأصناف — تم تقييده عند{" "}
                <span dir="ltr" className="tabular-nums">
                  {formatMoneyLtr(itemsSubtotal, currencySymbol)}
                </span>
                .
              </p>
            )}

            <div className="flex justify-between items-center gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-text-muted dark:text-slate-400">
                  ضريبة القيمة المضافة (%):
                </span>
                <button
                  type="button"
                  onClick={() => setTaxRate(taxRate === 0 ? storeVatRate : 0)}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-md border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-text-muted dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                >
                  {taxRate === 0 ? `تطبيق ${storeVatRate}%` : "إعفاء 0%"}
                </button>
              </div>
              <div className="relative w-32 shrink-0">
                <input
                  type="number"
                  dir="ltr"
                  lang="en"
                  inputMode="decimal"
                  min="0"
                  max="100"
                  step="0.5"
                  onFocus={(e) => e.currentTarget.select()}
                  onWheel={blurOnWheel}
                  value={taxRate}
                  onChange={(e) =>
                    setTaxRate(
                      e.target.value === ""
                        ? 0
                        : Math.min(100, Math.max(0, Number(e.target.value)))
                    )
                  }
                  className="w-full h-9 bg-slate-50 dark:bg-slate-800 border border-border dark:border-slate-700 rounded-lg pr-2 pl-7 text-xs font-bold tabular-nums text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
                />
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-text-muted dark:text-slate-400 pointer-events-none">
                  %
                </span>
              </div>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-text-muted dark:text-slate-400">
                قيمة الضريبة ({taxRate}% على البنود الخاضعة بعد الخصم):
              </span>
              <span dir="ltr" className="font-bold tabular-nums text-foreground dark:text-slate-100">
                {formatMoneyLtr(taxAmount, currencySymbol, "+")}
              </span>
            </div>

            <div className="border-t border-border dark:border-slate-800 pt-3 flex justify-between items-center text-sm">
              <span className="font-black text-foreground dark:text-slate-50">
                صافي إجمالي الفاتورة:
              </span>
              <span dir="ltr" className="font-black text-xl tabular-nums text-primary dark:text-emerald-400">
                {formatMoneyLtr(netGrandTotal, currencySymbol)}
              </span>
            </div>

            <div className="flex justify-between items-center font-bold text-primary dark:text-emerald-400 pt-1">
              <span>المبلغ المسدد (يخصم من الخزينة):</span>
              <span dir="ltr" className="tabular-nums">
                {formatMoneyLtr(Math.max(0, paidAmount), currencySymbol)}
              </span>
            </div>

            <div className="flex justify-between items-center font-bold text-rose-600 dark:text-rose-400">
              <span>المتبقي (يزيد مديونية المورد):</span>
              <span dir="ltr" className="tabular-nums">
                {formatMoneyLtr(remainingAmount, currencySymbol)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Summary & Submit Bar */}
      <div className="sticky bottom-3 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-border dark:border-slate-700 rounded-2xl shadow-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
          <div className="text-text-muted dark:text-slate-400">
            البنود:{" "}
            <strong dir="ltr" className="text-foreground dark:text-slate-100 tabular-nums">
              {items.length}
            </strong>
          </div>
          <div className="text-text-muted dark:text-slate-400">
            الكميات:{" "}
            <strong dir="ltr" className="text-foreground dark:text-slate-100 tabular-nums">
              {formatArNumber(totalQuantity, { maximumFractionDigits: 2 })}
            </strong>
          </div>
          <div className="text-text-muted dark:text-slate-400">
            الصافي:{" "}
            <strong dir="ltr" className="text-primary dark:text-emerald-400 text-sm tabular-nums">
              {formatMoneyLtr(netGrandTotal, currencySymbol)}
            </strong>
          </div>
          {remainingAmount > 0 && (
            <div className="text-text-muted dark:text-slate-400">
              آجل:{" "}
              <strong dir="ltr" className="text-rose-600 dark:text-rose-400 tabular-nums">
                {formatMoneyLtr(remainingAmount, currencySymbol)}
              </strong>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsDropdownOpen(false);
              setIsCameraScannerOpen(true);
            }}
            className="md:hidden flex items-center justify-center gap-1.5 bg-primary/10 dark:bg-emerald-500/15 text-primary dark:text-emerald-300 border border-primary/25 dark:border-emerald-500/30 px-3.5 py-2.5 rounded-xl text-xs font-black cursor-pointer shrink-0"
          >
            <Camera className="w-4 h-4" />
            <span>مسح</span>
          </button>

          <button
            type="submit"
            disabled={
              isSubmitting ||
              isLoadingRefs ||
              warehouses.length === 0 ||
              isPaidExcessive ||
              isSafeBalanceInsufficient
            }
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-primary text-white px-6 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-[#0A3A2C] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>{isSubmitting ? "جاري الحفظ والترحيل..." : "تأكيد وترحيل الفاتورة"}</span>
          </button>
        </div>
      </div>
    </form>

    <CameraBarcodeScannerModal
      open={isCameraScannerOpen}
      onClose={() => setIsCameraScannerOpen(false)}
      onScan={handleCameraScan}
      onRefreshAndRetry={handleCameraRefreshAndRetry}
      summary={{
        itemCount: items.length,
        totalLabel: formatMoneyLtr(netGrandTotal, currencySymbol),
      }}
      addProductHref="/admin/products/new"
      title="مسح باركود المشتريات بالكاميرا"
      subtitle="يضيف الصنف تلقائياً بوحدة الشراء الافتراضية"
    />
    </>
  );
}
