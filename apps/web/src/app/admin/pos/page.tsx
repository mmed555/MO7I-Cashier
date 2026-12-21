"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Barcode,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  Pause,
  Play,
  RotateCcw,
  CheckCircle2,
  Printer,
  CreditCard,
  Banknote,
  Smartphone,
  User,
  Percent,
  X,
  Sparkles,
  ArrowRight,
  Maximize2,
  Clock,
  HelpCircle,
  ReceiptText,
  Scale,
  Layers,
  FileText,
  RefreshCw,
  AlertTriangle,
  Zap,
  Coins,
  ShieldAlert,
  ArrowDownToLine,
  Lock,
  Ticket,
  Award,
  Tag,
  Package,
  Image as ImageIcon,
  ZoomIn
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { SupervisorOverrideModal } from "@/components/supervisor-override-modal";
import FamilyVariantPickerDrawer, {
  type PosBrand,
  type PosProductBarcode,
  type PosProductFamily,
  type PosProductFamilyMember,
  type PosProductImage,
  type PosProductUnit,
} from "@/components/pos/FamilyVariantPickerDrawer";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { warmPosMediaCache } from "@/lib/offline-media-cache";
import {
  useStoreCurrency,
  formatCurrency,
  formatArDate,
  formatArNumber,
  getCurrencyDenominations,
} from "@/lib/store-currency";

interface Product {
  id: number;
  name: string;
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

function extractBrandName(rawBrand: unknown): string | null {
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

function extractBrandId(rawBrandId: unknown, rawBrand: unknown): number | null {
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

function normalizePosUnits(rawUnits: unknown, fallbackSalePrice: number, baseStock: number, fallbackUnitName: string): PosProductUnit[] {
  if (!Array.isArray(rawUnits)) return [];
  return rawUnits.map((u: any) => {
    const factor = Math.max(0.0001, Number(u.factor ?? 1));
    const barcodes: PosProductBarcode[] = Array.isArray(u.barcodes)
      ? u.barcodes
          .filter((bc: any) => bc && typeof bc.barcode === "string" && bc.barcode.trim() !== "")
          .map((bc: any) => ({
            id: bc.id ?? null,
            product_unit_id: bc.product_unit_id ?? u.id ?? null,
            barcode: String(bc.barcode).trim(),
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

interface CartItem {
  cart_key: string;
  product_id: number;
  product_unit_id?: number | null;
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
}

function parseSuspendedItems(held: any): any[] {
  const raw = held?.items_data ?? held?.items_payload ?? held?.items ?? [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const decoded = JSON.parse(raw);
      return Array.isArray(decoded) ? decoded : [];
    } catch {
      return [];
    }
  }
  return [];
}

function PosPageContent() {
  const searchParams = useSearchParams();
  const restoreIdParam = searchParams.get("restore_id");
  const { currencyCode, symbol: currencySymbol, vatRate, vatMode, calcTax } = useStoreCurrency();
  const currencyDenoms = getCurrencyDenominations(currencyCode);

  // Products & Categories
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>(["الكل"]);
  const [activeCategory, setActiveCategory] = useState("الكل");
  const [brands, setBrands] = useState<PosBrand[]>([]);
  const [selectedBrand, setSelectedBrand] = useState<string>("all");
  const [families, setFamilies] = useState<PosProductFamily[]>([]);
  const [activeFamily, setActiveFamily] = useState<PosProductFamily | null>(null);
  const [isBarcodeLookupLoading, setIsBarcodeLookupLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [selectedUnitKeyByProduct, setSelectedUnitKeyByProduct] = useState<Record<number, string>>({});
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [previewUnitKey, setPreviewUnitKey] = useState<string>("all");

  // Cart & State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isRestoringSuspended, setIsRestoringSuspended] = useState<boolean>(Boolean(restoreIdParam));
  const [customerName, setCustomerName] = useState("عميل نقدي");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [invoiceType, setInvoiceType] = useState<"retail" | "wholesale" | "delivery">("retail");
  const [manualDiscount, setManualDiscount] = useState<number>(0);
  // Customer & Loyalty State (Ticket 12)
  const [customersList, setCustomersList] = useState<any[]>([]);
  const [customerLoyalty, setCustomerLoyalty] = useState<{ points: number; discountValue: number } | null>(null);
  const [redeemedPoints, setRedeemedPoints] = useState<number>(0);
  const [loyaltyDiscount, setLoyaltyDiscount] = useState<number>(0);

  // Coupon State (Ticket 12)
  const [couponCodeInput, setCouponCodeInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<any | null>(null);
  const [couponDiscount, setCouponDiscount] = useState<number>(0);
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponError, setCouponError] = useState("");

  // Auto Promotion Evaluation State (Ticket 12)
  const [appliedPromotions, setAppliedPromotions] = useState<any[]>([]);
  const [promoDiscount, setPromoDiscount] = useState<number>(0);

  // Active Shift
  const [currentShift, setCurrentShift] = useState<any | null>(null);

  // Modals & Panels
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [heldInvoicesModalOpen, setHeldInvoicesModalOpen] = useState(false);
  const [heldInvoices, setHeldInvoices] = useState<any[]>([]);

  // Ticket 17: Supervisor Override Modal State
  const [supervisorOverrideModalOpen, setSupervisorOverrideModalOpen] = useState(false);
  const [overrideActionInfo, setOverrideActionInfo] = useState<{
    code: string;
    name: string;
    description: string;
  }>({
    code: "open_cash_drawer_manual",
    name: "فتح درج النقدية يدوياً",
    description: "فتح درج النقدية يدوياً بدون عملية بيع خاضع لموافقة المشرف والتدقيق",
  });

  // Payment State
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "wallet" | "split" | "credit">("cash");
  const [paidAmount, setPaidAmount] = useState<string>("");
  const [completedInvoice, setCompletedInvoice] = useState<any | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Scale Settings
  const [scalePrefix, setScalePrefix] = useState("20");

  const barcodeInputRef = useRef<HTMLInputElement>(null);

  // Module 11-G: Drawer Security, Safe-Drop & Change Request States
  const [drawerStatus, setDrawerStatus] = useState<any | null>(null);
  const [drawerOpenModalOpen, setDrawerOpenModalOpen] = useState(false);
  const [drawerOpenReason, setDrawerOpenReason] = useState("change_exchange");
  const [drawerOpenNotes, setDrawerOpenNotes] = useState("");
  const [drawerOpenPin, setDrawerOpenPin] = useState("");
  const [drawerOpenSubmitting, setDrawerOpenSubmitting] = useState(false);

  const [safeDropModalOpen, setSafeDropModalOpen] = useState(false);
  const [safeDropAmount, setSafeDropAmount] = useState("");
  const [safeDropNotes, setSafeDropNotes] = useState("");
  const [safeDropSubmitting, setSafeDropSubmitting] = useState(false);

  const [changeRequestModalOpen, setChangeRequestModalOpen] = useState(false);
  const [denominations, setDenominations] = useState<{ [key: string]: number }>({
    "500": 0,
    "200": 0,
    "100": 0,
    "50": 0,
    "20": 0,
    "10": 0,
    "5": 0,
    "1": 0,
    "0.50": 0,
  });
  const [changeRequestSubmitting, setChangeRequestSubmitting] = useState(false);

  // Fetch Drawer Status
  const fetchDrawerStatus = async () => {
    try {
      const res = await fetch(`${API_BASE}/treasury/drawer/status`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setDrawerStatus(json.data);
      }
    } catch (e) {
      console.error("Error fetching drawer status", e);
    }
  };

  const getUnitKey = (u: Pick<PosProductUnit, "id" | "name">) =>
    u.id !== undefined && u.id !== null ? String(u.id) : u.name;

  const getDefaultUnit = (product: Product): PosProductUnit => {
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
  };

  const getActiveUnitForProduct = (product: Product): PosProductUnit => {
    const selectedKey = selectedUnitKeyByProduct[product.id];
    if (selectedKey && product.units && product.units.length > 0) {
      const found = product.units.find((u) => getUnitKey(u) === selectedKey);
      if (found) return found;
    }
    return getDefaultUnit(product);
  };

  const resolveUnitImage = (product: Product, unit?: PosProductUnit | null): string | null => {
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
  };

  const getUnitPrice = (
    product: Product,
    unit: PosProductUnit,
    type: "retail" | "wholesale" | "delivery" = invoiceType,
  ): number => {
    if (type === "wholesale") {
      if (unit.wholesale_price !== undefined && unit.wholesale_price !== null && unit.wholesale_price > 0) {
        return Number(unit.wholesale_price);
      }
      if (product.wholesale_price && product.wholesale_price > 0) {
        return Number((product.wholesale_price * (unit.factor || 1)).toFixed(2));
      }
    }
    return Number(unit.selling_price ?? product.sale_price ?? 0);
  };

  // Fetch Brands
  const fetchBrands = async () => {
    try {
      const res = await fetch(`${API_BASE}/brands?active_only=1`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) return;
      const payload = await res.json();
      const rawBrands = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
          ? payload.data
          : [];
      if (Array.isArray(rawBrands)) {
        const normalized: PosBrand[] = rawBrands
          .filter((b: any) => b && b.id !== undefined && typeof b.name === "string" && b.name.trim() !== "")
          .map((b: any) => ({
            id: Number(b.id),
            name: String(b.name).trim(),
            name_en: b.name_en ?? null,
            slug: b.slug ?? null,
            logo_url: b.logo_url ?? null,
            products_count: Number(b.products_count ?? 0),
            families_count: Number(b.families_count ?? 0),
          }));
        setBrands(normalized);
      }
    } catch {
      // Graceful fallback to unique product.brand strings handled in derived list
    }
  };

  // Fetch Products
  const fetchProducts = async () => {
    setIsLoadingProducts(true);
    try {
      const res = await fetch(`${API_BASE}/products?per_page=100&group_by_family=1`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      const rawList = Array.isArray(data)
        ? data
        : Array.isArray(data?.data)
          ? data.data
          : data?.data?.data ?? [];

      const rawFamilies = Array.isArray(data?.data?.families)
        ? data.data.families
        : Array.isArray(data?.families)
          ? data.families
          : [];
      setFamilies(rawFamilies as PosProductFamily[]);

      if (Array.isArray(rawList)) {
        const fetched: Product[] = rawList.map((p: any) => {
          const baseSale =
            Number(p.sale_price) ||
            Number(p.selling_price) ||
            Number(p.price) ||
            0;
          const baseWholesale =
            Number(p.wholesale_price) || baseSale;
          const baseStock = Number(p.stock_quantity ?? p.stock ?? 0);
          const normalizedUnits = normalizePosUnits(p.units, baseSale, baseStock, p.unit || "قطعة");

          return {
            id: p.id,
            name: p.name,
            barcode: p.barcode || "",
            sale_price: baseSale,
            wholesale_price: baseWholesale,
            category: (typeof p.category === "object" ? p.category?.name : p.category) || "عام",
            brand_id: extractBrandId(p.brand_id, p.brand),
            brand: extractBrandName(p.brand),
            product_family_id:
              p.product_family_id !== undefined && p.product_family_id !== null
                ? Number(p.product_family_id)
                : null,
            stock: baseStock,
            stock_quantity: baseStock,
            unit: p.unit || "قطعة",
            is_scale_item: Boolean(p.is_scale_item),
            image_url: p.image_url || p.image || null,
            thumbnail_url: p.thumbnail_url || p.image_url || p.image || null,
            images: Array.isArray(p.images) ? p.images : [],
            units: normalizedUnits,
          };
        });
        setProducts(fetched);
        void warmPosMediaCache(fetched);

        const defaultUnitSelections: Record<number, string> = {};
        for (const prod of fetched) {
          if (prod.units && prod.units.length > 0) {
            const def = prod.units.find((u) => u.is_default_sale) ?? prod.units[0];
            defaultUnitSelections[prod.id] = getUnitKey(def);
          }
        }
        setSelectedUnitKeyByProduct((prev) => ({ ...defaultUnitSelections, ...prev }));

        const cats = Array.from(new Set(fetched.map((p: any) => p.category as string))) as string[];
        setCategories(["الكل", ...cats]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingProducts(false);
    }
  };

  // Fetch Current Shift
  const fetchShift = async () => {
    try {
      const res = await fetch(`${API_BASE}/sales/shifts/current`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (data.status === "success" && data.data) {
        const shiftPayload = data.data.shift ?? data.data;
        setCurrentShift(
          shiftPayload?.id
            ? {
                ...shiftPayload,
                tenant_shift_number:
                  data.data.tenant_shift_number ?? shiftPayload.tenant_shift_number,
              }
            : null,
        );
      } else {
        setCurrentShift(null);
      }
    } catch (err) {}
  };

  // Fetch Held Invoices
  const fetchHeldInvoices = async () => {
    try {
      const res = await fetch(`${API_BASE}/sales/suspended`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (data.status === "success") {
        setHeldInvoices(Array.isArray(data.data) ? data.data : data.data?.data ?? []);
      }
    } catch (err) {}
  };

  // Fetch Customers List for POS
  const fetchCustomersList = async () => {
    try {
      const res = await fetch(`${API_BASE}/customers?per_page=100`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      const list = Array.isArray(data?.data) ? data.data : data?.data?.data ?? [];
      if (Array.isArray(list)) {
        setCustomersList(list);
      }
    } catch (e) {}
  };

  useEffect(() => {
    fetchProducts();
    fetchBrands();
    fetchShift();
    fetchHeldInvoices();
    fetchDrawerStatus();
    fetchCustomersList();
    barcodeInputRef.current?.focus();

    // Auto-poll drawer status every 30 seconds
    const interval = setInterval(fetchDrawerStatus, 30000);
    return () => clearInterval(interval);
  }, []);

  // Fetch customer loyalty balance whenever selected customer changes
  useEffect(() => {
    if (!customerId) {
      setCustomerLoyalty(null);
      setRedeemedPoints(0);
      setLoyaltyDiscount(0);
      return;
    }
    fetch(`${API_BASE}/loyalty/balance/${customerId}`, {
      headers: getAuthHeaders(),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setCustomerLoyalty({
            points: data.loyalty_points,
            discountValue: data.discount_value,
          });
        }
      })
      .catch(() => {});
  }, [customerId]);

  // Evaluate active promotional rules whenever cart changes
  useEffect(() => {
    if (cart.length === 0) {
      setAppliedPromotions([]);
      setPromoDiscount(0);
      return;
    }

    const currentSubtotal = cart.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/promotions/evaluate`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            items: cart.map((i) => ({
              product_id: i.product_id,
              quantity: i.quantity,
              unit_price: i.unit_price,
            })),
            subtotal: currentSubtotal,
          }),
        });
        const data = await res.json();
        if (data.success) {
          setAppliedPromotions(data.applied_promotions || []);
          setPromoDiscount(data.total_discount || 0);
        }
      } catch (e) {}
    }, 250);

    return () => clearTimeout(timer);
  }, [cart]);

  const applyRestoredPayload = (parsed: any) => {
    const rawItems = parseSuspendedItems(parsed);
    if (rawItems.length === 0) return false;
    const items: CartItem[] = rawItems.map((i: any) => {
      const qty = Number(i.quantity ?? i.qty) || 1;
      const unitPrice = Number(i.price ?? i.unit_price) || 0;
      const pid = Number(i.product_id || i.id);
      const matchedProduct = products.find((p) => p.id === pid);
      const unitName = String(i.unit_name || i.unit || matchedProduct?.unit || "قطعة");
      const matchedUnit = matchedProduct?.units?.find(
        (u) => (i.product_unit_id && u.id === Number(i.product_unit_id)) || u.name === unitName,
      );
      const unitKey = matchedUnit ? getUnitKey(matchedUnit) : String(i.product_unit_id ?? unitName);
      return {
        cart_key: `${pid}::${unitKey}`,
        product_id: pid,
        product_unit_id: matchedUnit?.id ?? (i.product_unit_id ? Number(i.product_unit_id) : null),
        name: i.product_name || i.name || "صنف",
        barcode: i.barcode || matchedUnit?.barcode || matchedProduct?.barcode || "",
        unit_price: unitPrice,
        original_price: unitPrice,
        quantity: qty,
        unit: unitName,
        conversion_factor: Number(i.conversion_factor ?? matchedUnit?.factor ?? 1) || 1,
        discount_amount: Number(i.discount_amount) || 0,
        subtotal: qty * unitPrice - (Number(i.discount_amount) || 0),
        image_url:
          resolveMediaPreviewUrl(i.image_url) ||
          (matchedProduct ? resolveUnitImage(matchedProduct, matchedUnit) : null),
        available_units: matchedProduct?.units ?? [],
      };
    });
    setCart(items);
    setCustomerName(parsed.customer_name || parsed.client_name || "عميل نقدي");
    if (parsed.customer_id) {
      setCustomerId(Number(parsed.customer_id));
    }
    return true;
  };

  // Restore suspended invoice from ?restore_id=... or localStorage
  useEffect(() => {
    let active = true;

    const restore = async () => {
      let hasStoredRestore = false;
      try {
        hasStoredRestore = Boolean(localStorage.getItem("restored_suspended_invoice"));
      } catch {}
      if ((restoreIdParam || hasStoredRestore) && active) {
        setIsRestoringSuspended(true);
      }
      try {
        if (restoreIdParam) {
          try {
            const res = await fetch(`${API_BASE}/sales/suspended`, {
              headers: getAuthHeaders(),
            });
            const data = await res.json();
            const list = Array.isArray(data?.data) ? data.data : data?.data?.data ?? [];
            const matched = list.find((item: any) => String(item.id) === String(restoreIdParam));
            if (active && matched && applyRestoredPayload(matched)) {
              await fetch(`${API_BASE}/sales/suspended/${matched.id}`, {
                method: "DELETE",
                headers: getAuthHeaders(),
              }).catch(() => {});
              await fetchHeldInvoices();
              localStorage.removeItem("restored_suspended_invoice");
              return;
            }
          } catch {}
        }

        try {
          const restored = localStorage.getItem("restored_suspended_invoice");
          if (active && restored) {
            const parsed = JSON.parse(restored);
            if (applyRestoredPayload(parsed) && parsed?.id) {
              await fetch(`${API_BASE}/sales/suspended/${parsed.id}`, {
                method: "DELETE",
                headers: getAuthHeaders(),
              }).catch(() => {});
              await fetchHeldInvoices();
            }
            localStorage.removeItem("restored_suspended_invoice");
          }
        } catch (e) {}
      } finally {
        if (active) {
          setIsRestoringSuspended(false);
        }
      }
    };

    restore();
    return () => {
      active = false;
    };
  }, [restoreIdParam]);

  // Keyboard Shortcuts F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault();
        setShortcutsModalOpen((prev) => !prev);
      } else if (e.key === "F2") {
        e.preventDefault();
        // Quick Cash Checkout
        if (cart.length > 0) {
          setPaymentMethod("cash");
          setPaymentModalOpen(true);
        }
      } else if (e.key === "F3") {
        e.preventDefault();
        // Quick Card Checkout
        if (cart.length > 0) {
          setPaymentMethod("card");
          setPaymentModalOpen(true);
        }
      } else if (e.key === "F4") {
        e.preventDefault();
        if (cart.length > 0) {
          setPaymentMethod("split");
          setPaymentModalOpen(true);
        }
      } else if (e.key === "F5") {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      } else if (e.key === "F8") {
        e.preventDefault();
        if (cart.length > 0 && confirm("هل تريد مسح السلة بالكامل؟")) {
          setCart([]);
          setManualDiscount(0);
        }
      } else if (e.key === "F9") {
        e.preventDefault();
        handleHoldInvoice();
      } else if (e.key === "F10") {
        e.preventDefault();
        handleOpenCashDrawer();
      } else if (e.key === "Escape") {
        setPaymentModalOpen(false);
        setReceiptModalOpen(false);
        setShortcutsModalOpen(false);
        setHeldInvoicesModalOpen(false);
        setPreviewProduct(null);
        setActiveFamily(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  // Decode Scale Barcode, Unit Barcode (primary + aliases), or Product Barcode
  const parseBarcode = (code: string, allowPartialFallback = true) => {
    const trimmed = code.trim();
    if (!trimmed) return null;

    // Scale barcode: usually 13 digits starting with 20, 21, or 99
    if (trimmed.length === 13 && (trimmed.startsWith("20") || trimmed.startsWith("21") || trimmed.startsWith("99"))) {
      const plu = trimmed.substring(2, 6); // 4-digit PLU
      const valStr = trimmed.substring(6, 11); // 5-digit weight/price
      const val = parseInt(valStr, 10) / 1000; // e.g. 1.250 kg

      // Match product by PLU or partial barcode
      const matched = products.find(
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
          qty: val,
          isScale: true,
        };
      }
    }

    // 1. Exact unit-level barcode match (primary OR alias barcode from product_barcodes)
    for (const p of products) {
      if (p.units && p.units.length > 0) {
        const matchedUnit = p.units.find(
          (u) =>
            (u.barcode || "").trim() === trimmed ||
            Boolean(u.barcodes?.some((bc) => bc.barcode.trim() === trimmed)),
        );
        if (matchedUnit) {
          return {
            product: p,
            unit: matchedUnit,
            qty: 1,
            isScale: false,
          };
        }
      }
    }

    // 2. Exact product barcode match
    const exactProductMatch = products.find((p) => (p.barcode || "").trim() === trimmed);
    if (exactProductMatch) {
      return {
        product: exactProductMatch,
        unit: getDefaultUnit(exactProductMatch),
        qty: 1,
        isScale: false,
      };
    }

    // 3. Name partial fallback (only after backend barcode lookup fails)
    if (allowPartialFallback) {
      const lower = trimmed.toLowerCase();
      const nameMatch = products.find((p) => p.name.toLowerCase().includes(lower));
      if (nameMatch) {
        return {
          product: nameMatch,
          unit: getActiveUnitForProduct(nameMatch),
          qty: 1,
          isScale: false,
        };
      }
    }

    return null;
  };

  // Resolve scanned barcode via backend ProductBarcodeService (zero-modal)
  const lookupBarcodeFromApi = async (
    rawCode: string,
  ): Promise<{ product: Product; unit: PosProductUnit; qty: number; isScale: boolean } | null> => {
    const trimmed = rawCode.trim();
    if (!trimmed) return null;
    try {
      const res = await fetch(`${API_BASE}/sales/price-check/${encodeURIComponent(trimmed)}`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) return null;
      const json = await res.json();
      const item = json?.data;
      if (json?.status !== "success" || !item?.id) return null;

      const baseStock = Number(item.stock_quantity ?? item.stock ?? 0);
      const baseSale = Number(item.sale_price ?? item.price ?? 0);
      const units = normalizePosUnits(item.units, baseSale, baseStock, item.unit || "قطعة");

      const matchedUnitFromApi: PosProductUnit | undefined = item.matched_unit
        ? {
            id: item.matched_unit.id ?? null,
            product_id: item.id,
            name: String(item.matched_unit.name || item.unit || "قطعة"),
            unit_type: item.matched_unit.unit_type || "base",
            factor: Math.max(0.0001, Number(item.matched_unit.factor ?? item.conversion_factor ?? 1)),
            barcode: item.matched_barcode || item.matched_unit.barcode || item.barcode || null,
            is_default_sale: false,
            selling_price: Number(item.matched_unit.selling_price ?? baseSale),
            price: Number(item.matched_unit.selling_price ?? baseSale),
            image_url: item.matched_unit.image_url || item.image_url || null,
            thumbnail_url: item.matched_unit.image_url || item.image_url || null,
            available_stock: Number(
              (baseStock / Math.max(0.0001, Number(item.matched_unit.factor ?? item.conversion_factor ?? 1))).toFixed(2),
            ),
          }
        : undefined;

      const matchedUnit =
        (item.product_unit_id ? units.find((u) => u.id === Number(item.product_unit_id)) : undefined) ??
        matchedUnitFromApi ??
        units.find((u) => u.is_default_sale) ??
        units[0];

      const resolvedProduct: Product = {
        id: Number(item.id),
        name: String(item.name || "صنف"),
        barcode: String(item.matched_barcode || item.barcode || ""),
        sale_price: baseSale,
        wholesale_price: Number(item.wholesale_price ?? baseSale),
        category: (typeof item.category === "object" ? item.category?.name : item.category) || "عام",
        brand_id: extractBrandId(item.brand_id, item.brand),
        brand: extractBrandName(item.brand),
        product_family_id:
          item.product_family_id !== undefined && item.product_family_id !== null
            ? Number(item.product_family_id)
            : null,
        stock: baseStock,
        stock_quantity: baseStock,
        unit: item.unit || matchedUnit?.name || "قطعة",
        is_scale_item: Boolean(item.is_scale_item),
        image_url: item.image_url || null,
        thumbnail_url: item.image_url || null,
        images: [],
        units,
      };

      const isScale =
        Boolean(item.is_scale_item) &&
        trimmed.length === 13 &&
        (trimmed.startsWith("20") || trimmed.startsWith("21") || trimmed.startsWith("99"));
      const scaleQty = isScale ? parseInt(trimmed.substring(6, 11), 10) / 1000 || 1 : 1;

      return {
        product: resolvedProduct,
        unit: matchedUnit ?? getDefaultUnit(resolvedProduct),
        qty: scaleQty,
        isScale,
      };
    } catch {
      return null;
    }
  };

  // Add to cart (unit-aware)
  const addToCart = (
    product: Product,
    customQty = 1,
    isScale = false,
    explicitUnit?: PosProductUnit,
  ) => {
    const unit = explicitUnit ?? getActiveUnitForProduct(product);
    const unitKey = getUnitKey(unit);
    const cartKey = `${product.id}::${unitKey}`;
    const price = getUnitPrice(product, unit, invoiceType);
    const unitImage = resolveUnitImage(product, unit);

    setCart((prev) => {
      const existing = prev.find((i) => i.cart_key === cartKey);
      if (existing) {
        const newQty = isScale ? existing.quantity + customQty : existing.quantity + 1;
        return prev.map((item) =>
          item.cart_key === cartKey
            ? {
                ...item,
                quantity: newQty,
                subtotal: newQty * item.unit_price - item.discount_amount,
              }
            : item
        );
      }
      return [
        ...prev,
        {
          cart_key: cartKey,
          product_id: product.id,
          product_unit_id: unit.id ?? null,
          name: product.name,
          barcode: unit.barcode || product.barcode || "",
          unit_price: price,
          original_price: price,
          quantity: customQty,
          unit: unit.name || product.unit || "قطعة",
          conversion_factor: Number(unit.factor || 1),
          discount_amount: 0,
          subtotal: customQty * price,
          is_scale: isScale,
          image_url: unitImage,
          available_units: product.units && product.units.length > 0 ? product.units : [unit],
        },
      ];
    });
  };

  // Switch unit directly inside cart row
  const switchCartItemUnit = (cartKey: string, nextUnitKey: string) => {
    setCart((prev) => {
      const current = prev.find((i) => i.cart_key === cartKey);
      if (!current) return prev;
      const prod = products.find((p) => p.id === current.product_id);
      const candidates = prod?.units?.length ? prod.units : current.available_units ?? [];
      const nextUnit = candidates.find((u) => getUnitKey(u) === nextUnitKey);
      if (!nextUnit) return prev;

      const targetKey = `${current.product_id}::${getUnitKey(nextUnit)}`;
      if (targetKey === cartKey) return prev;

      const nextPrice = prod
        ? getUnitPrice(prod, nextUnit, invoiceType)
        : Number(nextUnit.selling_price ?? current.unit_price);
      const nextImage = prod
        ? resolveUnitImage(prod, nextUnit)
        : resolveMediaPreviewUrl(nextUnit.thumbnail_url || nextUnit.image_url) || current.image_url;

      const existingTarget = prev.find((i) => i.cart_key === targetKey);
      if (existingTarget) {
        return prev
          .filter((i) => i.cart_key !== cartKey)
          .map((i) =>
            i.cart_key === targetKey
              ? {
                  ...i,
                  quantity: i.quantity + current.quantity,
                  subtotal: (i.quantity + current.quantity) * i.unit_price - i.discount_amount,
                }
              : i
          );
      }

      return prev.map((i) =>
        i.cart_key === cartKey
          ? {
              ...i,
              cart_key: targetKey,
              product_unit_id: nextUnit.id ?? null,
              unit: nextUnit.name,
              conversion_factor: Number(nextUnit.factor || 1),
              barcode: nextUnit.barcode || prod?.barcode || i.barcode,
              unit_price: nextPrice,
              original_price: nextPrice,
              image_url: nextImage,
              subtotal: i.quantity * nextPrice - i.discount_amount,
            }
          : i
      );
    });
  };

  // Barcode input enter (zero-modal for bag, carton, and alias barcodes)
  const handleBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      alert("أدخل اسم صنف أو باركود للإضافة إلى السلة، أو استخدم «صنف جديد» لإنشاء منتج.");
      return;
    }

    const exactLocal = parseBarcode(trimmed, false);
    if (exactLocal) {
      addToCart(exactLocal.product, exactLocal.qty, exactLocal.isScale, exactLocal.unit);
      setSearchQuery("");
      return;
    }

    setIsBarcodeLookupLoading(true);
    try {
      const apiMatch = await lookupBarcodeFromApi(trimmed);
      if (apiMatch) {
        addToCart(apiMatch.product, apiMatch.qty, apiMatch.isScale, apiMatch.unit);
        setSearchQuery("");
        return;
      }
    } finally {
      setIsBarcodeLookupLoading(false);
    }

    const partialLocal = parseBarcode(trimmed, true);
    if (partialLocal) {
      addToCart(partialLocal.product, partialLocal.qty, partialLocal.isScale, partialLocal.unit);
      setSearchQuery("");
      return;
    }

    const createNew = window.confirm(
      "لم يتم العثور على الصنف. هل تريد فتح نموذج إضافة صنف جديد؟",
    );
    if (createNew) {
      window.location.href = "/admin/products/new";
    }
  };

  // Update Cart Quantity
  const updateQuantity = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.cart_key === cartKey) {
            const newQty = item.quantity + delta;
            if (newQty <= 0) return null;
            return {
              ...item,
              quantity: newQty,
              subtotal: newQty * item.unit_price - item.discount_amount,
            };
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  // Remove Item
  const removeFromCart = (cartKey: string) => {
    setCart((prev) => prev.filter((item) => item.cart_key !== cartKey));
  };

  // Suspend Invoice (F9)
  const handleHoldInvoice = async () => {
    if (cart.length === 0) {
      alert("السلة فارغة! لا يمكن تعليق فاتورة بدون أصناف.");
      return;
    }

    try {
      const normalizedItems = cart.map((i) => ({
        product_id: i.product_id,
        product_unit_id: i.product_unit_id ?? null,
        product_name: i.name,
        barcode: i.barcode,
        price: i.unit_price,
        quantity: i.quantity,
        unit: i.unit,
        unit_name: i.unit,
        conversion_factor: i.conversion_factor,
        image_url: i.image_url ?? null,
      }));
      const holdNote = `تعليق كاشير سريع (${cart.length} صنف)`;
      const payload = {
        customer_id: customerId,
        customer_name: customerName,
        client_name: customerName,
        total_amount: totalAmount,
        hold_reason: holdNote,
        reference_note: holdNote,
        items: normalizedItems,
        items_data: normalizedItems,
      };

      const res = await fetch(`${API_BASE}/sales/suspended`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || (data?.status && data.status !== "success")) {
        alert(data?.message || "تعذر حفظ الفاتورة المعلقة");
        return;
      }

      setCart([]);
      setManualDiscount(0);
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setRedeemedPoints(0);
      setLoyaltyDiscount(0);
      await fetchHeldInvoices();
      alert("تم تعليق الفاتورة بنجاح ويمكن استرجاعها عبر زر الفواتير المعلقة أو F9");
    } catch (e) {
      alert("تعذر حفظ الفاتورة المعلقة");
    }
  };

  // Open Cash Drawer (F10)
  const handleOpenCashDrawer = () => {
    setDrawerOpenModalOpen(true);
  };

  // Submit Drawer Open Audit Log (Module 11-G)
  const submitDrawerOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawerStatus?.safe?.id) {
      alert("لم يتم العثور على درج كاشير نشط في النظام.");
      return;
    }
    setDrawerOpenSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/treasury/drawer/open-log`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          safe_id: drawerStatus.safe.id,
          reason: drawerOpenReason,
          reason_notes: drawerOpenNotes,
          shift_id: currentShift?.id || drawerStatus?.shift?.id || null,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setDrawerOpenModalOpen(false);
        setDrawerOpenNotes("");
        setDrawerOpenPin("");
        alert("✅ تم إرسال إشارة فتح الدرج (Drawer Kick) وتوثيق العملية في سجل الأمان بنجاح.");
      } else {
        alert(data.message || "فشل تسجيل فتح الدرج");
      }
    } catch (err) {
      alert("حدث خطأ أثناء الاتصال بالخادم");
    } finally {
      setDrawerOpenSubmitting(false);
    }
  };

  // Submit Safe-Drop (Module 11-G)
  const submitSafeDrop = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseFloat(safeDropAmount);
    if (!amountNum || amountNum <= 0) {
      alert("يرجى إدخال مبلغ صحيح للإخلاء");
      return;
    }
    setSafeDropSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/treasury/drawer/safe-drop`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          from_safe_id: drawerStatus.safe.id,
          to_safe_id: drawerStatus.main_vault?.id || null,
          amount: amountNum,
          shift_id: currentShift?.id || drawerStatus?.shift?.id || null,
          notes: safeDropNotes || "إخلاء نقدية أمان (Safe-Drop)",
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSafeDropModalOpen(false);
        setSafeDropAmount("");
        setSafeDropNotes("");
        fetchDrawerStatus();
        alert(`✅ ${data.message}`);
      } else {
        alert(data.message || "فشل إخلاء النقدية");
      }
    } catch (err) {
      alert("تعذر الاتصال بالخادم لتنفيذ الإخلاء");
    } finally {
      setSafeDropSubmitting(false);
    }
  };

  // Calculate Total Change Requested
  const totalChangeRequested = Object.entries(denominations).reduce(
    (sum, [val, count]) => sum + parseFloat(val) * count,
    0
  );

  // Submit Change Request (Module 11-G)
  const submitChangeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (totalChangeRequested <= 0) {
      alert("يرجى اختيار فئة نقدية واحدة على الأقل لطلب الفكة");
      return;
    }
    setChangeRequestSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/treasury/change-requests`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          to_safe_id: drawerStatus.safe.id,
          shift_id: currentShift?.id || drawerStatus?.shift?.id || null,
          denominations_breakdown: denominations,
          total_amount: totalChangeRequested,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setChangeRequestModalOpen(false);
        setDenominations(Object.fromEntries(currencyDenoms.map((d) => [d.val, 0])));
        fetchDrawerStatus();
        alert("✅ تم إرسال إشعار طلب الفكة إلى المشرف بنجاح! سيتم إشعارك فور صرف التغذية.");
      } else {
        alert(data.message || "فشل إرسال طلب الفكة");
      }
    } catch (err) {
      alert("حدث خطأ أثناء إرسال طلب الفكة");
    } finally {
      setChangeRequestSubmitting(false);
    }
  };

  // Restore Held Invoice
  const restoreHeld = async (held: any) => {
    if (!applyRestoredPayload(held)) {
      alert("الفاتورة المعلقة لا تحتوي على أصناف صالحة للاسترجاع.");
      return;
    }
    setHeldInvoicesModalOpen(false);
    localStorage.removeItem("restored_suspended_invoice");
    if (held?.id) {
      await fetch(`${API_BASE}/sales/suspended/${held.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      }).catch(() => {});
      await fetchHeldInvoices();
    }
  };

  // Coupon & Loyalty Handlers (Ticket 12)
  const handleApplyCoupon = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!couponCodeInput.trim()) return;
    if (subtotal <= 0) {
      setCouponError("يرجى إضافة أصناف إلى السلة أولاً");
      return;
    }

    setCouponValidating(true);
    setCouponError("");

    try {
      const res = await fetch(`${API_BASE}/coupons/validate`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          code: couponCodeInput.trim(),
          subtotal,
        }),
      });

      const data = await res.json();
      if (data.success && data.valid) {
        setAppliedCoupon(data);
        setCouponDiscount(Number(data.discount) || 0);
        setCouponCodeInput("");
      } else {
        setCouponError(data.message || "الكوبون غير صالح للاستخدام");
      }
    } catch (err) {
      setCouponError("تعذر التحقق من صلاحية الكوبون");
    } finally {
      setCouponValidating(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponDiscount(0);
    setCouponError("");
  };

  const handleRedeemPoints = (pointsToRedeem: number) => {
    if (!customerLoyalty || pointsToRedeem <= 0) return;
    if (pointsToRedeem > customerLoyalty.points) {
      alert("عدد النقاط المطلوبة يتجاوز رصيد العميل");
      return;
    }
    const discountVal = Math.round(pointsToRedeem * 0.1 * 100) / 100;
    setRedeemedPoints(pointsToRedeem);
    setLoyaltyDiscount(Math.min(subtotal, discountVal));
  };

  const handleCancelRedeemPoints = () => {
    setRedeemedPoints(0);
    setLoyaltyDiscount(0);
  };

  // Calculations — VAT from store settings (inclusive extracts tax; exclusive adds tax)
  const subtotal = cart.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const totalDiscount = Math.min(
    subtotal,
    Math.max(0, manualDiscount || 0) +
      (couponDiscount || 0) +
      (loyaltyDiscount || 0) +
      (promoDiscount || 0),
  );
  const taxableBase = Math.max(0, subtotal - totalDiscount);
  const taxBreakdown = calcTax(taxableBase);
  const taxAmount = taxBreakdown.tax;
  const totalAmount = vatMode === "exclusive" ? taxBreakdown.gross : taxableBase;
  const totalItemsCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const numericPaid = parseFloat(paidAmount) || totalAmount;
  const changeAmount = Math.max(0, numericPaid - totalAmount);

  // Submit Completed Invoice
  const handleCompleteSale = async () => {
    if (cart.length === 0) return;
    setIsSubmitting(true);

    try {
      const payload = {
        invoice_type: invoiceType,
        customer_id: customerId,
        customer_name: customerName,
        payment_method: paymentMethod,
        subtotal: subtotal,
        discount_amount: totalDiscount,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        paid_amount: numericPaid,
        change_amount: changeAmount,
        items: cart.map((i) => ({
          product_id: i.product_id,
          product_unit_id: i.product_unit_id ?? null,
          product_name: i.name,
          barcode: i.barcode,
          quantity: i.quantity,
          unit: i.unit,
          unit_name: i.unit,
          conversion_factor: i.conversion_factor,
          unit_price: i.unit_price,
          discount_amount: i.discount_amount,
          subtotal: i.subtotal,
        })),
      };

      const res = await fetch(`${API_BASE}/sales/invoices`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.status === "success") {
        const createdInvoice = data.data;
        const normalizedInvoice = {
          ...createdInvoice,
          invoice_number:
            createdInvoice?.invoice_number ??
            createdInvoice?.invoice_no ??
            `INV-${Date.now().toString().slice(-6)}`,
          total_amount: Number(
            createdInvoice?.total_amount ?? createdInvoice?.total_net ?? totalAmount,
          ),
          paid_amount: Number(createdInvoice?.paid_amount ?? numericPaid),
          change_amount: Number(createdInvoice?.change_amount ?? changeAmount),
        };

        // 1. Redeem coupon usage if applied
        if (appliedCoupon?.code) {
          fetch(`${API_BASE}/coupons/redeem`, {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify({ code: appliedCoupon.code, subtotal }),
          }).catch(() => {});
        }

        // 2. Redeem loyalty points if selected
        if (customerId && redeemedPoints > 0) {
          fetch(`${API_BASE}/loyalty/redeem`, {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify({
              customer_id: customerId,
              points: redeemedPoints,
              sales_invoice_id: createdInvoice?.id,
              notes: `استبدال ${redeemedPoints} نقطة في فاتورة كاشير`,
            }),
          }).catch(() => {});
        } else if (customerId && totalAmount > 0) {
          // 3. Earn loyalty points automatically for spent amount
          fetch(`${API_BASE}/loyalty/earn`, {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify({
              customer_id: customerId,
              amount_spent: totalAmount,
              sales_invoice_id: createdInvoice?.id,
              notes: `نقاط مشتريات فاتورة كاشير`,
            }),
          }).catch(() => {});
        }

        // Keep POS catalog stock aligned with backend inventory after sale (in base units).
        const soldBaseQuantities = new Map<number, number>();
        for (const item of cart) {
          if (!item.product_id) continue;
          const baseSold = item.quantity * (item.conversion_factor || 1);
          soldBaseQuantities.set(
            item.product_id,
            (soldBaseQuantities.get(item.product_id) ?? 0) + baseSold,
          );
        }
        if (soldBaseQuantities.size > 0) {
          setProducts((prev) =>
            prev.map((product) => {
              const soldBaseQty = soldBaseQuantities.get(product.id);
              if (!soldBaseQty) return product;
              const nextStock = Math.max(0, Number(((product.stock ?? 0) - soldBaseQty).toFixed(3)));
              return {
                ...product,
                stock: nextStock,
                stock_quantity: nextStock,
                units: product.units?.map((u) => ({
                  ...u,
                  available_stock: Number((nextStock / Math.max(0.0001, u.factor || 1)).toFixed(2)),
                })),
              };
            }),
          );
          setFamilies((prev) =>
            prev.map((family) => {
              let touched = false;
              const nextMembers = (family.members ?? []).map((member) => {
                const soldBaseQty = soldBaseQuantities.get(member.id);
                if (!soldBaseQty) return member;
                touched = true;
                const nextStock = Math.max(0, Number(((member.stock_quantity ?? 0) - soldBaseQty).toFixed(3)));
                return {
                  ...member,
                  stock_quantity: nextStock,
                  units: member.units?.map((u) => ({
                    ...u,
                    available_stock: Number((nextStock / Math.max(0.0001, u.factor || 1)).toFixed(2)),
                  })),
                };
              });
              if (!touched) return family;
              const totalStock = nextMembers.reduce((sum, m) => sum + Number(m.stock_quantity ?? 0), 0);
              return {
                ...family,
                total_stock_quantity: Number(totalStock.toFixed(3)),
                members: nextMembers,
              };
            }),
          );
        }

        setCompletedInvoice(normalizedInvoice);
        setPaymentModalOpen(false);
        setReceiptModalOpen(true);
        setCart([]);
        setPaidAmount("");
        setManualDiscount(0);
        setAppliedCoupon(null);
        setCouponDiscount(0);
        setRedeemedPoints(0);
        setLoyaltyDiscount(0);
        fetchShift(); // refresh shift stats
      } else {
        alert(data?.message || "تعذر إتمام عملية البيع");
      }
    } catch (err) {
      alert("تعذر الاتصال بالخادم لإتمام عملية البيع. يرجى المحاولة مرة أخرى.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Derive Brand Filter Chips (API /api/brands with graceful fallback to unique product.brand strings)
  const brandFilterOptions: Array<{ key: string; label: string; brandId: number | null; logoUrl: string | null }> = (() => {
    if (brands.length > 0) {
      return brands.map((b) => ({
        key: `id:${b.id}`,
        label: b.name,
        brandId: b.id,
        logoUrl: resolveMediaPreviewUrl(b.logo_url ?? null),
      }));
    }
    const uniqueNames = new Set<string>();
    for (const p of products) {
      if (p.brand && p.brand.trim()) uniqueNames.add(p.brand.trim());
    }
    for (const f of families) {
      if (f.brand?.name && f.brand.name.trim()) uniqueNames.add(f.brand.name.trim());
    }
    return Array.from(uniqueNames).map((name) => ({
      key: `name:${name.toLowerCase()}`,
      label: name,
      brandId: null,
      logoUrl: null,
    }));
  })();

  const matchesBrandFilter = (brandId: number | null | undefined, brandName: string | null | undefined): boolean => {
    if (selectedBrand === "all") return true;
    if (selectedBrand.startsWith("id:")) {
      const targetId = Number(selectedBrand.slice(3));
      if (brandId !== null && brandId !== undefined && Number(brandId) === targetId) return true;
      const targetOption = brandFilterOptions.find((opt) => opt.key === selectedBrand);
      if (targetOption && brandName) {
        return brandName.trim().toLowerCase() === targetOption.label.trim().toLowerCase();
      }
      return false;
    }
    if (selectedBrand.startsWith("name:")) {
      const targetName = selectedBrand.slice(5);
      return Boolean(brandName && brandName.trim().toLowerCase() === targetName);
    }
    return true;
  };

  const filteredProducts = products.filter((p) => {
    const matchesCategory = activeCategory === "الكل" || p.category === activeCategory;
    const matchesBrand = matchesBrandFilter(p.brand_id, p.brand);
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      p.name.toLowerCase().includes(q) ||
      p.barcode.includes(searchQuery) ||
      Boolean(p.brand?.toLowerCase().includes(q)) ||
      Boolean(
        p.units?.some(
          (u) =>
            (u.barcode || "").includes(searchQuery) ||
            Boolean(u.barcodes?.some((bc) => bc.barcode.includes(searchQuery))),
        ),
      );
    return matchesCategory && matchesBrand && matchesSearch;
  });

  // Collapse SKUs sharing a product_family_id into one touch tile; standalone products stay direct-add.
  const gridEntries: Array<
    | { kind: "family"; key: string; family: PosProductFamily }
    | { kind: "product"; key: string; product: Product }
  > = (() => {
    const familyById = new Map<number, PosProductFamily>();
    for (const f of families) {
      if (f && f.id !== undefined && Array.isArray(f.members) && f.members.length > 0) {
        familyById.set(Number(f.id), f);
      }
    }

    const seenFamilyIds = new Set<number>();
    const entries: Array<
      | { kind: "family"; key: string; family: PosProductFamily }
      | { kind: "product"; key: string; product: Product }
    > = [];

    for (const p of filteredProducts) {
      const fid = p.product_family_id ? Number(p.product_family_id) : null;
      if (fid && familyById.has(fid)) {
        if (!seenFamilyIds.has(fid)) {
          seenFamilyIds.add(fid);
          entries.push({ kind: "family", key: `family-${fid}`, family: familyById.get(fid)! });
        }
        continue;
      }
      entries.push({ kind: "product", key: `product-${p.id}`, product: p });
    }

    // Also include families whose name/brand matches the current filters even if not yet represented in filteredProducts
    const q = searchQuery.toLowerCase();
    for (const family of familyById.values()) {
      if (seenFamilyIds.has(family.id)) continue;
      const catName = family.category?.name || "عام";
      const matchesCat = activeCategory === "الكل" || catName === activeCategory;
      const matchesBr = matchesBrandFilter(family.brand_id ?? family.brand?.id, family.brand?.name);
      const matchesQ =
        q === "" ||
        family.name.toLowerCase().includes(q) ||
        Boolean(family.brand?.name?.toLowerCase().includes(q)) ||
        family.members.some(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            (m.barcode || "").includes(searchQuery) ||
            Boolean(
              m.units?.some(
                (u) =>
                  (u.barcode || "").includes(searchQuery) ||
                  Boolean(u.barcodes?.some((bc) => bc.barcode.includes(searchQuery))),
              ),
            ),
        );
      if (matchesCat && matchesBr && matchesQ) {
        seenFamilyIds.add(family.id);
        entries.push({ kind: "family", key: `family-${family.id}`, family });
      }
    }

    return entries;
  })();

  const handleSelectFamilyVariant = (member: PosProductFamilyMember, selectedUnit: PosProductUnit) => {
    const baseSale = Number(member.sale_price ?? member.selling_price ?? member.price ?? 0);
    const baseStock = Number(member.stock_quantity ?? 0);
    const normalizedUnits =
      Array.isArray(member.units) && member.units.length > 0
        ? member.units
        : [selectedUnit];

    const mappedProduct: Product = {
      id: member.id,
      name: member.name,
      barcode: String(selectedUnit.barcode || member.barcode || ""),
      sale_price: baseSale,
      wholesale_price: Number(member.wholesale_price ?? baseSale),
      category:
        (typeof member.category === "object" ? member.category?.name : member.category) || "عام",
      brand_id: extractBrandId(member.brand_id, member.brand),
      brand: extractBrandName(member.brand),
      product_family_id: member.product_family_id ?? null,
      stock: baseStock,
      stock_quantity: baseStock,
      unit: member.unit || selectedUnit.name || "قطعة",
      is_scale_item: Boolean(member.is_scale_item),
      image_url: member.image_url || member.image || null,
      thumbnail_url: member.thumbnail_url || member.image_url || member.image || null,
      images: Array.isArray(member.images) ? member.images : [],
      units: normalizedUnits,
    };

    addToCart(mappedProduct, 1, false, selectedUnit);
  };

  return (
    <div className="h-[calc(100vh-5rem)] flex flex-col gap-3">
      {/* Top POS Action & Shift Bar */}
      <div className="bg-white px-4 py-2.5 rounded-2xl border border-border shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Shift & Cashier Info */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-[#ECFDF5] text-[#0F4C3A] px-3 py-1.5 rounded-xl border border-[#DCFCE7] font-bold">
            <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] animate-ping" />
            <span>
              الوردية:{" "}
              {currentShift?.id
                ? `#${currentShift.tenant_shift_number ?? currentShift.id} - ${currentShift.cashier?.name || currentShift.cashier_name || "الكاشير"}`
                : "لا توجد وردية نشطة"}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-slate-500 bg-slate-50 px-3 py-1.5 rounded-xl border border-border">
            <Clock className="w-4 h-4 text-slate-400" />
            <span>{formatArDate(new Date())}</span>
          </div>
        </div>

        {/* Quick Actions & Shortcuts */}
        <div className="flex items-center gap-2">
          {/* Price Checker Link */}
          {/* Drawer Balance Chip */}
          {drawerStatus?.safe && (
            <div className={`hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-bold ${
              drawerStatus.is_limit_exceeded
                ? "bg-rose-50 border-rose-200 text-rose-700"
                : "bg-slate-50 border-border text-slate-700"
            }`}>
              <Coins className="w-3.5 h-3.5" />
              <span>نقدية الدرج: {Number(drawerStatus.current_balance).toFixed(2)} {currencySymbol}</span>
              {drawerStatus.is_limit_exceeded && (
                <span className="bg-rose-600 text-white text-[9px] px-1.5 py-0.5 rounded-md animate-pulse">
                  تجاوز الحد
                </span>
              )}
            </div>
          )}

          {/* Price Checker Link */}
          <Link
            href="/admin/sales/price-checker"
            target="_blank"
            className="p-2 bg-slate-50 hover:bg-slate-100 border border-border text-slate-700 rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="شاشة فحص الأسعار"
          >
            <Barcode className="w-4 h-4 text-primary" />
            <span className="hidden md:inline">فاحص الأسعار</span>
          </Link>

          {/* Digital Services & Quick Top-Up */}
          <Link
            href="/admin/digital-services"
            target="_blank"
            className="p-2 bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="شحن رصيد ودفع فواتير رقمية"
          >
            <Zap className="w-4 h-4 text-sky-600" />
            <span className="hidden md:inline">خدمات وفواتير</span>
          </Link>

          {/* Change Request Button (Module 11-G) */}
          <button
            type="button"
            onClick={() => setChangeRequestModalOpen(true)}
            className="relative p-2 bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="طلب فكة وتغذية نقدية من الخزينة الرئيسية"
          >
            <Coins className="w-4 h-4 text-purple-600" />
            <span className="hidden md:inline">طلب فكة</span>
            {(drawerStatus?.pending_change_requests_count > 0) && (
              <span className="absolute -top-1.5 -right-1.5 bg-purple-600 text-white w-5 h-5 rounded-full text-[10px] flex items-center justify-center font-bold animate-pulse">
                {drawerStatus.pending_change_requests_count}
              </span>
            )}
          </button>

          {/* Safe-Drop Button (Module 11-G) */}
          <button
            type="button"
            onClick={() => {
              setSafeDropAmount(drawerStatus?.excess_amount > 0 ? String(drawerStatus.excess_amount) : "");
              setSafeDropModalOpen(true);
            }}
            className={`p-2 rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              drawerStatus?.is_limit_exceeded
                ? "bg-rose-600 hover:bg-rose-700 text-white animate-pulse shadow-md shadow-rose-500/30"
                : "bg-slate-50 hover:bg-slate-100 border border-border text-slate-700"
            }`}
            title="إخلاء نقدية أمان للدرج (Safe-Drop)"
          >
            <ArrowDownToLine className="w-4 h-4" />
            <span className="hidden md:inline">إخلاء الدرج</span>
          </button>

          {/* Held Invoices Button */}
          <button
            type="button"
            onClick={() => setHeldInvoicesModalOpen(true)}
            className="relative p-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="الفواتير المعلقة (F9)"
          >
            <Pause className="w-4 h-4" />
            <span className="hidden md:inline">المعلقة (F9)</span>
            {heldInvoices.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-amber-600 text-white w-5 h-5 rounded-full text-[10px] flex items-center justify-center font-bold">
                {heldInvoices.length}
              </span>
            )}
          </button>

          {/* Cash Drawer F10 */}
          <button
            type="button"
            onClick={handleOpenCashDrawer}
            className="p-2 bg-slate-50 hover:bg-slate-100 border border-border text-slate-700 rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="فتح الخزينة (F10)"
          >
            <Coins className="w-4 h-4 text-slate-600" />
            <span className="hidden md:inline">الدرج (F10)</span>
          </button>

          {/* Shortcuts F1 */}
          <button
            type="button"
            onClick={() => setShortcutsModalOpen(true)}
            className="p-2 bg-slate-50 hover:bg-slate-100 border border-border text-slate-700 rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="دليل الاختصارات (F1)"
          >
            <HelpCircle className="w-4 h-4 text-blue-600" />
            <span className="hidden md:inline">مساعدة (F1)</span>
          </button>
        </div>
      </div>

      {/* Safe-Drop Limit Pulsing Alert Banner (Module 11-G) */}
      {drawerStatus?.is_limit_exceeded && (
        <div className="bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 text-white px-4 py-2.5 rounded-2xl flex items-center justify-between shadow-lg shadow-rose-600/20 animate-pulse border border-rose-400/40">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-xs font-black flex items-center gap-2">
                <span>⚠️ تنبيه أمان للدرج [{drawerStatus.safe?.name_ar || "درج 1"}]: تم تجاوز سقف الأمان النقدي المسموح به!</span>
                <span className="bg-white text-rose-700 px-2 py-0.5 rounded-full text-[10px] font-extrabold shadow-xs">
                  فائض: {Number(drawerStatus.excess_amount).toFixed(2)} {currencySymbol}
                </span>
              </div>
              <p className="text-[11px] text-rose-100 font-medium">
                الرصيد الفعلي بالدرج ({Number(drawerStatus.current_balance).toFixed(2)} {currencySymbol}) تخطى السقف المسموح به ({Number(drawerStatus.max_balance_limit).toFixed(2)} {currencySymbol}). يرجى إيداع الفائض بالخزينة الرئيسية فوراً.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSafeDropAmount(String(drawerStatus.excess_amount));
              setSafeDropModalOpen(true);
            }}
            className="bg-white hover:bg-rose-50 text-rose-700 px-4 py-2 rounded-xl font-black text-xs shadow-md transition-all shrink-0 cursor-pointer flex items-center gap-1.5"
          >
            <ArrowDownToLine className="w-4 h-4" />
            إخلاء نقدية الآن
          </button>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0">
        {/* Right Side: Products Catalog & Search (Col 7) */}
        <div className="lg:col-span-7 flex flex-col bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
          {/* Barcode & Search Input */}
          <div className="p-3 border-b border-border bg-slate-50/50 space-y-2">
            <form onSubmit={handleBarcodeSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Barcode className="w-5 h-5 text-slate-400 absolute right-3.5 top-2.5" />
                <input
                  ref={barcodeInputRef}
                  data-tour="pos-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="امسح الباركود السريع أو ابحث باسم الصنف (Enter للإضافة)..."
                  className="w-full bg-white border border-border rounded-xl pr-11 pl-4 py-2 text-xs font-bold focus:outline-hidden focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
              <button
                type="submit"
                disabled={isBarcodeLookupLoading}
                className="bg-primary hover:bg-[#0A3A2C] disabled:opacity-70 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                title="إضافة الصنف المطابق إلى السلة"
              >
                {isBarcodeLookupLoading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                إضافة للسلة
              </button>
              <Link
                href="/admin/products/new"
                className="bg-white hover:bg-slate-50 text-primary border border-primary/30 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                title="إنشاء صنف جديد في الكتالوج"
              >
                صنف جديد
              </Link>
            </form>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    activeCategory === cat
                      ? "bg-primary text-white shadow-xs"
                      : "bg-white text-slate-600 hover:bg-slate-100 border border-border"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Brand Filter Chip Strip */}
            {brandFilterOptions.length > 0 && (
              <div
                data-tour="pos-brand-chips"
                aria-label="تصفية حسب الشركة أو العلامة التجارية"
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none"
              >
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 shrink-0 pe-1">
                  <Tag className="w-3 h-3 text-[#0F4C3A] dark:text-[#22C55E]" />
                  <span>الشركة:</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedBrand("all")}
                  className={`min-h-[32px] px-3 py-1 rounded-[8px] text-[11px] font-bold whitespace-nowrap transition-all duration-150 motion-reduce:transition-none cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] dark:focus-visible:ring-[#22C55E] ${
                    selectedBrand === "all"
                      ? "bg-[#0F4C3A] text-white shadow-xs"
                      : "bg-white dark:bg-slate-800 text-[#334155] dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-[#0F4C3A]/60"
                  }`}
                >
                  الكل
                </button>
                {brandFilterOptions.map((opt) => {
                  const isSelected = selectedBrand === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setSelectedBrand(opt.key)}
                      className={`min-h-[32px] px-3 py-1 rounded-[8px] text-[11px] font-bold whitespace-nowrap flex items-center gap-1.5 transition-all duration-150 motion-reduce:transition-none cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] dark:focus-visible:ring-[#22C55E] ${
                        isSelected
                          ? "bg-[#0F4C3A] text-white shadow-xs"
                          : "bg-white dark:bg-slate-800 text-[#334155] dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-[#0F4C3A]/60"
                      }`}
                    >
                      {opt.logoUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={opt.logoUrl}
                          alt={opt.label}
                          className="w-3.5 h-3.5 rounded-sm object-cover shrink-0"
                        />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Products Grid */}
          <div data-tour="pos-products-grid" className="flex-1 p-3 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 content-start">
            {isLoadingProducts ? (
              Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="p-3 bg-white border border-border rounded-xl space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="size-4 rounded" />
                  </div>
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-3/4" />
                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <Skeleton className="h-3 w-8" />
                    <Skeleton className="h-4 w-14" />
                  </div>
                </div>
              ))
            ) : gridEntries.length === 0 ? (
              <div className="col-span-full py-16 text-center text-slate-400">
                <Barcode className="w-10 h-10 stroke-1 mx-auto mb-2 text-slate-300" />
                <p className="text-xs font-bold">لا توجد أصناف مطابقة للبحث</p>
              </div>
            ) : (
              gridEntries.map((entry) => {
                if (entry.kind === "family") {
                  const fam = entry.family;
                  const famMembers = (fam.members ?? []).filter((m) => m.is_active !== false);
                  const activeCount = famMembers.length > 0 ? famMembers.length : (fam.members ?? []).length;
                  const firstMember = famMembers[0] ?? fam.members?.[0];
                  const famImage = resolveMediaPreviewUrl(
                    fam.primary_image_url ||
                      firstMember?.thumbnail_url ||
                      firstMember?.image_url ||
                      firstMember?.image ||
                      null,
                  );
                  const famBrandLogo = resolveMediaPreviewUrl(fam.brand?.logo_url ?? null);
                  const priceValues = (famMembers.length > 0 ? famMembers : fam.members ?? []).map((m) =>
                    Number(m.sale_price ?? m.selling_price ?? m.price ?? 0),
                  );
                  const priceMin =
                    fam.price_min !== null && fam.price_min !== undefined
                      ? Number(fam.price_min)
                      : priceValues.length > 0
                        ? Math.min(...priceValues)
                        : 0;
                  const priceMax =
                    fam.price_max !== null && fam.price_max !== undefined
                      ? Number(fam.price_max)
                      : priceValues.length > 0
                        ? Math.max(...priceValues)
                        : priceMin;
                  const priceRangeText =
                    priceMax > priceMin
                      ? `${priceMin.toFixed(0)} - ${priceMax.toFixed(0)} ${currencySymbol}`
                      : `${priceMin.toFixed(2)} ${currencySymbol}`;
                  const famStock =
                    fam.total_stock_quantity !== undefined && fam.total_stock_quantity !== null
                      ? Number(fam.total_stock_quantity)
                      : (fam.members ?? []).reduce((sum, m) => sum + Number(m.stock_quantity ?? 0), 0);

                  return (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => setActiveFamily(fam)}
                      className="p-2.5 bg-[#ECFDF5]/45 dark:bg-[#0F4C3A]/20 hover:bg-[#ECFDF5] dark:hover:bg-[#0F4C3A]/35 border border-[#0F4C3A]/25 dark:border-[#22C55E]/35 hover:border-[#0F4C3A] dark:hover:border-[#22C55E] rounded-[8px] text-start flex flex-col justify-between transition-all duration-150 motion-reduce:transition-none cursor-pointer group active:scale-[0.98] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] dark:focus-visible:ring-[#22C55E]"
                    >
                      <div className="w-full">
                        <div className="relative h-20 rounded-[8px] bg-white dark:bg-slate-800 border border-[#0F4C3A]/15 dark:border-slate-700 mb-2 overflow-hidden flex items-center justify-center">
                          {famImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={famImage}
                              alt={fam.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <Package className="w-7 h-7 text-[#0F4C3A]/40 dark:text-slate-500" />
                          )}

                          <span className="absolute top-1 start-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] bg-[#0F4C3A] text-white text-[9px] font-bold shadow-xs">
                            <Layers className="w-2.5 h-2.5 text-[#22C55E]" />
                            <span>{`${formatArNumber(activeCount)} خيارات`}</span>
                          </span>

                          <span className="absolute bottom-1 start-1 px-1.5 py-0.5 rounded bg-black/65 text-white text-[9px] font-bold">
                            {famStock <= 0 ? "نفد" : `متاح: ${formatArNumber(famStock)}`}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 mb-1 min-h-[1rem]">
                          {fam.brand?.name && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] bg-[#0F4C3A]/10 dark:bg-[#22C55E]/15 text-[#0F4C3A] dark:text-[#4ADE80] text-[9px] font-bold max-w-full">
                              {famBrandLogo ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={famBrandLogo}
                                  alt={fam.brand.name}
                                  className="w-3 h-3 rounded-sm object-cover shrink-0"
                                />
                              ) : (
                                <Tag className="w-2.5 h-2.5 shrink-0" />
                              )}
                              <span className="truncate">{fam.brand.name}</span>
                            </span>
                          )}
                        </div>

                        <p className="font-bold text-xs text-[#1F2937] dark:text-slate-100 line-clamp-2 group-hover:text-[#0F4C3A] dark:group-hover:text-[#4ADE80]">
                          {fam.name}
                        </p>
                      </div>

                      <div className="w-full mt-2.5 pt-2 border-t border-[#0F4C3A]/15 dark:border-slate-700 flex items-baseline justify-between gap-1">
                        <span className="text-[10px] font-bold text-[#16A34A] dark:text-[#4ADE80]">
                          اختر الخيار
                        </span>
                        <span className="font-black text-xs text-[#0F4C3A] dark:text-emerald-200 font-mono">
                          {priceRangeText}
                        </span>
                      </div>
                    </button>
                  );
                }

                const p = entry.product;
                const activeUnit = getActiveUnitForProduct(p);
                const price = getUnitPrice(p, activeUnit, invoiceType);
                const cardImage = resolveUnitImage(p, activeUnit);
                const unitStock =
                  activeUnit.available_stock !== undefined
                    ? activeUnit.available_stock
                    : Number(((p.stock ?? 0) / Math.max(0.0001, activeUnit.factor || 1)).toFixed(2));
                const unitCount = p.units?.length ?? 0;

                return (
                  <div
                    key={p.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => addToCart(p, 1, false, activeUnit)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        addToCart(p, 1, false, activeUnit);
                      }
                    }}
                    className="p-2.5 bg-slate-50/70 hover:bg-[#ECFDF5]/60 hover:border-[#86EFAC] border border-border rounded-xl text-right flex flex-col justify-between transition-all cursor-pointer group active:scale-[0.98]"
                  >
                    <div>
                      {/* Thumbnail Banner */}
                      <div className="relative h-20 rounded-lg bg-white border border-border/80 mb-2 overflow-hidden flex items-center justify-center">
                        {cardImage ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={cardImage}
                            alt={`${p.name} - ${activeUnit.name}`}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        ) : (
                          <Package className="w-7 h-7 text-slate-300" />
                        )}

                        {p.is_scale_item && (
                          <span className="absolute top-1 right-1 p-1 bg-blue-600 text-white rounded-md text-[9px] font-bold shadow-xs">
                            <Scale className="w-3 h-3" />
                          </span>
                        )}

                        <button
                          type="button"
                          title="معاينة صور الصنف والوحدات"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewProduct(p);
                            setPreviewUnitKey(getUnitKey(activeUnit));
                          }}
                          className="absolute top-1 left-1 p-1 rounded-md bg-white/90 hover:bg-primary text-slate-600 hover:text-white border border-border/70 opacity-0 group-hover:opacity-100 transition-all shadow-xs cursor-pointer"
                        >
                          <ZoomIn className="w-3 h-3" />
                        </button>

                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/65 text-white text-[9px] font-bold">
                          متاح: {formatArNumber(unitStock)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between mb-1 gap-1">
                        <span className="text-[10px] text-slate-400 font-mono truncate">
                          {activeUnit.barcode || p.barcode || `#${p.id}`}
                        </span>
                        {unitCount > 1 && (
                          <span className="text-[9px] font-bold text-[#0F4C3A] bg-[#ECFDF5] px-1.5 py-0.5 rounded">
                            {unitCount} وحدات
                          </span>
                        )}
                      </div>

                      <p className="font-bold text-xs text-slate-800 line-clamp-2 group-hover:text-[#0F4C3A]">
                        {p.name}
                      </p>

                      {/* Unit Switcher Pills (Piece / Box / Carton) */}
                      {p.units && p.units.length > 1 && (
                        <div
                          className="flex flex-wrap gap-1 mt-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {p.units.map((u) => {
                            const uKey = getUnitKey(u);
                            const isSelected = getUnitKey(activeUnit) === uKey;
                            return (
                              <button
                                key={uKey}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedUnitKeyByProduct((prev) => ({
                                    ...prev,
                                    [p.id]: uKey,
                                  }));
                                }}
                                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer border ${
                                  isSelected
                                    ? "bg-[#0F4C3A] text-white border-[#0F4C3A] shadow-2xs"
                                    : "bg-white text-slate-600 border-border hover:border-[#4ADE80]"
                                }`}
                              >
                                {u.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-border flex items-baseline justify-between">
                      <span className="text-[10px] font-bold text-slate-500">
                        {activeUnit.name}
                        {activeUnit.factor > 1 ? ` (${activeUnit.factor})` : ""}
                      </span>
                      <span className="font-black text-xs text-primary font-mono">
                        {price.toFixed(2)} {currencySymbol}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Left Side: Cart & Payment Checkout (Col 5) */}
        <div data-tour="pos-cart-panel" className="lg:col-span-5 flex flex-col bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
          {/* Cart Header */}
          <div className="p-3 border-b border-border bg-slate-50/50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-primary" />
              <h3 className="font-bold text-xs text-slate-800">فاتورة المبيعات الحالية</h3>
              <span
                className={`px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#0F4C3A] font-bold text-[10px] ${
                  isRestoringSuspended ? "animate-pulse" : ""
                }`}
              >
                {isRestoringSuspended ? "جارٍ التحميل..." : `${totalItemsCount} وحدة`}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                data-tour="pos-hold-btn"
                onClick={handleHoldInvoice}
                disabled={cart.length === 0}
                className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors disabled:opacity-40 cursor-pointer"
                title="تعليق الفاتورة (F9)"
              >
                <Pause className="w-3.5 h-3.5" />
                تعليق (F9)
              </button>
              <button
                type="button"
                onClick={() => {
                  setCart([]);
                  setManualDiscount(0);
                }}
                disabled={cart.length === 0}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors disabled:opacity-40 cursor-pointer"
                title="مسح السلة (F8)"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Customer Selection & Loyalty Points Bar (Ticket 12) */}
          <div className="p-2.5 bg-slate-50 border-b border-border space-y-2">
            <div className="flex items-center gap-2">
              <User className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                value={customerId || ""}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) {
                    setCustomerId(null);
                    setCustomerName("عميل نقدي");
                  } else {
                    const id = parseInt(val);
                    setCustomerId(id);
                    const found = customersList.find((c) => c.id === id);
                    if (found) setCustomerName(found.name);
                  }
                }}
                className="flex-1 bg-white border border-border rounded-lg text-xs font-bold py-1 px-2 focus:outline-hidden"
              >
                <option value="">عميل نقدي يومي</option>
                {customersList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.loyalty_points || 0} نقطة ولاء)
                  </option>
                ))}
              </select>
            </div>

            {/* Loyalty Points Status & Redeem Button */}
            {customerLoyalty && customerLoyalty.points > 0 && (
              <div className="flex items-center justify-between bg-amber-50 border border-amber-200/80 rounded-lg p-2 text-[11px]">
                <div className="flex items-center gap-1.5 font-bold text-amber-800">
                  <Coins className="w-3.5 h-3.5 text-amber-600" />
                  <span>نقاط الولاء: {customerLoyalty.points} نقطة ({customerLoyalty.discountValue} {currencySymbol})</span>
                </div>
                {redeemedPoints > 0 ? (
                  <button
                    type="button"
                    onClick={handleCancelRedeemPoints}
                    className="text-rose-600 hover:text-rose-700 font-bold underline cursor-pointer"
                  >
                    إلغاء الخصم ({loyaltyDiscount} {currencySymbol})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRedeemPoints(Math.min(customerLoyalty.points, Math.ceil(subtotal * 10)))}
                    className="bg-amber-600 hover:bg-amber-700 text-white px-2 py-0.5 rounded-md font-bold transition-colors cursor-pointer text-[10px]"
                  >
                    استبدال النقاط
                  </button>
                )}
              </div>
            )}

            {/* Applied Promotion Banner if active */}
            {appliedPromotions.length > 0 && (
              <div className="flex items-center gap-1.5 bg-blue-50 border border-blue-200/80 text-blue-800 rounded-lg p-2 text-[11px] font-bold">
                <Tag className="w-3.5 h-3.5 text-blue-600" />
                <span>عروض ترويجية نشطة: وفرت {promoDiscount.toFixed(2)} {currencySymbol} تلقائياً</span>
              </div>
            )}
          </div>

          {/* Cart Items Table / List */}
          <div className="flex-1 overflow-y-auto divide-y divide-border">
            {isRestoringSuspended ? (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center text-slate-400">
                <RefreshCw className="w-8 h-8 animate-spin text-primary mb-2" />
                <p className="text-xs font-bold text-slate-600">جاري استعادة الفاتورة المعلقة...</p>
                <p className="text-[11px] text-slate-400 mt-0.5">يتم تحميل الأصناف والعميل والكميات المحفوظة</p>
              </div>
            ) : cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center text-slate-400">
                <ShoppingCart className="w-12 h-12 stroke-1 text-slate-300 mb-2" />
                <p className="text-xs font-bold text-slate-600">السلة فارغة</p>
                <p className="text-[11px] text-slate-400 mt-0.5">امسح الباركود أو اضغط على الأصناف لإضافتها</p>
              </div>
            ) : (
              cart.map((item) => {
                const liveProduct = products.find((p) => p.id === item.product_id);
                const unitOptions = liveProduct?.units?.length ? liveProduct.units : item.available_units ?? [];
                const currentUnitKey =
                  item.product_unit_id !== undefined && item.product_unit_id !== null
                    ? String(item.product_unit_id)
                    : item.unit;

                return (
                <div key={item.cart_key} className="p-2.5 hover:bg-slate-50/60 transition-colors flex items-center justify-between gap-2">
                  {/* Unit Thumbnail */}
                  <div className="w-10 h-10 rounded-lg bg-slate-100 border border-border overflow-hidden shrink-0 flex items-center justify-center">
                    {item.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                    ) : (
                      <Package className="w-4 h-4 text-slate-400" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-xs text-slate-800 truncate">{item.name}</p>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-500 flex-wrap">
                      <span>{item.unit_price.toFixed(2)} {currencySymbol}</span>
                      <span>/</span>
                      {unitOptions.length > 1 ? (
                        <select
                          aria-label={`تغيير وحدة ${item.name}`}
                          value={currentUnitKey}
                          onChange={(e) => switchCartItemUnit(item.cart_key, e.target.value)}
                          className="bg-slate-100 border border-border rounded px-1.5 py-0.5 text-[10px] font-bold text-[#0F4C3A] focus:outline-hidden cursor-pointer"
                        >
                          {unitOptions.map((u) => (
                            <option key={getUnitKey(u)} value={getUnitKey(u)}>
                              {u.name} ({Number(u.selling_price || 0).toFixed(2)})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-bold text-[#0F4C3A]">{item.unit}</span>
                      )}
                      {item.is_scale && <span className="text-blue-600 font-bold">• ميزان</span>}
                    </div>
                  </div>

                  {/* Quantity Controller */}
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl shrink-0 relative z-10">
                    <button
                      type="button"
                      aria-label={`إنقاص كمية ${item.name}`}
                      onClick={() => updateQuantity(item.cart_key, -1)}
                      className="w-7 h-7 shrink-0 rounded-lg bg-white hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-xs transition-colors cursor-pointer select-none"
                    >
                      -
                    </button>
                    <span className="w-8 text-center font-black text-xs font-mono text-slate-800 select-none">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`زيادة كمية ${item.name}`}
                      onClick={() => updateQuantity(item.cart_key, 1)}
                      className="w-7 h-7 shrink-0 rounded-lg bg-white hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-xs transition-colors cursor-pointer select-none"
                    >
                      +
                    </button>
                  </div>

                  {/* Total Item Price */}
                  <div className="text-left min-w-[4.5rem] shrink-0">
                    <span className="font-black text-xs text-[#0A3A2C] font-mono block">
                      {item.subtotal.toFixed(2)} {currencySymbol}
                    </span>
                  </div>

                  {/* Delete Item */}
                  <button
                    type="button"
                    aria-label={`حذف ${item.name}`}
                    onClick={() => removeFromCart(item.cart_key)}
                    className="p-1 text-slate-300 hover:text-rose-600 transition-colors shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                );
              })
            )}
          </div>

          {/* Cart Summary & Fast Checkout Box */}
          <div className="p-3.5 bg-slate-50 border-t border-border space-y-3">
            {/* Direct Invoice Discount & Coupon Code Input */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 bg-white border border-border rounded-xl px-2.5 py-1.5">
                <Percent className="w-3.5 h-3.5 text-primary shrink-0" />
                <label className="text-[11px] font-bold text-slate-600 whitespace-nowrap">
                  خصم مباشر ({currencySymbol}):
                </label>
                <input
                  type="number"
                  min={0}
                  max={subtotal || undefined}
                  step="0.5"
                  value={manualDiscount > 0 ? manualDiscount : ""}
                  onChange={(e) => {
                    const raw = parseFloat(e.target.value);
                    setManualDiscount(Number.isFinite(raw) && raw > 0 ? raw : 0);
                  }}
                  disabled={cart.length === 0}
                  placeholder="0.00"
                  className="flex-1 min-w-0 bg-transparent text-xs font-mono font-bold text-slate-800 focus:outline-hidden disabled:opacity-50 text-left"
                />
                {manualDiscount > 0 && (
                  <button
                    type="button"
                    onClick={() => setManualDiscount(0)}
                    className="text-slate-400 hover:text-rose-600 p-0.5 rounded cursor-pointer"
                    title="مسح الخصم المباشر"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {appliedCoupon ? (
                <div className="flex items-center justify-between bg-[#ECFDF5] border border-[#BBF7D0] text-[#0F4C3A] px-2.5 py-1.5 rounded-xl text-xs font-bold">
                  <div className="flex items-center gap-1.5">
                    <Ticket className="w-3.5 h-3.5 text-primary" />
                    <span>كوبون {appliedCoupon.code}: وفرت {couponDiscount.toFixed(2)} {currencySymbol}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    className="text-slate-400 hover:text-rose-600 p-0.5 rounded cursor-pointer"
                    title="إزالة الكوبون"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Ticket className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="أدخل كود الكوبون..."
                      value={couponCodeInput}
                      onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                      className="w-full bg-white border border-border rounded-xl pr-8 pl-2 py-1.5 text-xs font-mono font-bold uppercase focus:outline-hidden focus:border-primary"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    disabled={couponValidating || !couponCodeInput.trim() || cart.length === 0}
                    className="bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0"
                  >
                    {couponValidating ? "..." : "تطبيق"}
                  </button>
                </div>
              )}
              {couponError && (
                <p className="text-[10px] text-rose-600 font-bold">{couponError}</p>
              )}
            </div>

            {/* Quick Pricing Summary */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>
                  {vatMode === "inclusive"
                    ? "صافي المبلغ قبل الضريبة:"
                    : "المجموع قبل الضريبة والخصم:"}
                </span>
                <span className="font-bold text-slate-800 font-mono">
                  {isRestoringSuspended
                    ? "—"
                    : `${(vatMode === "inclusive" ? taxBreakdown.net : subtotal).toFixed(2)} ${currencySymbol}`}
                </span>
              </div>
              {!isRestoringSuspended && totalDiscount > 0 && (
                <div className="flex justify-between text-[#0A3A2C] font-bold">
                  <span>إجمالي الخصومات والكوبونات:</span>
                  <span className="font-mono">{`-${totalDiscount.toFixed(2)} ${currencySymbol}`}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-500">
                <span>
                  ضريبة القيمة المضافة ({vatRate}%
                  {vatMode === "inclusive" ? " شامل" : " غير شامل"}):
                </span>
                <span className="font-bold text-slate-800 font-mono">
                  {isRestoringSuspended ? "—" : `${taxAmount.toFixed(2)} ${currencySymbol}`}
                </span>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-border">
                <span className="font-bold text-slate-800 text-sm">المجموع الكلي:</span>
                <span className="font-black text-xl text-[#0A3A2C] font-mono">
                  {isRestoringSuspended ? "—" : `${totalAmount.toFixed(2)} ${currencySymbol}`}
                </span>
              </div>
            </div>

            {/* Fast Pay Action Buttons */}
            <div data-tour="pos-checkout-btn" className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod("cash");
                  setPaymentModalOpen(true);
                }}
                disabled={cart.length === 0 || isRestoringSuspended}
                className="bg-primary hover:bg-[#0A3A2C] disabled:opacity-50 text-white py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Banknote className="w-4 h-4" />
                دفع نقدي (F2)
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod("card");
                  setPaymentModalOpen(true);
                }}
                disabled={cart.length === 0 || isRestoringSuspended}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                دفع شبكة / بطاقة (F3)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Payment Settlement Modal */}
      {paymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-border shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Coins className="w-5 h-5 text-primary" />
                <h3 className="font-bold text-slate-800 text-sm">تحصيل قيمة الفاتورة</h3>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Total Required */}
            <div className="bg-[#ECFDF5]/70 p-4 rounded-2xl border border-[#DCFCE7] text-center space-y-1">
              <span className="text-xs font-bold text-[#0F4C3A]">المبلغ المطلوب سداده</span>
              <div className="text-3xl font-black text-[#0A3A2C] font-mono">
                {totalAmount.toFixed(2)} <span className="text-sm font-bold">{currencySymbol}</span>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div className="grid grid-cols-3 gap-2 text-xs font-bold">
              {[
                { id: "cash", label: "نقدي", icon: Banknote },
                { id: "card", label: "شبكة/مدى", icon: CreditCard },
                { id: "split", label: "مزدوج", icon: Layers },
              ].map((m) => {
                const Icon = m.icon;
                const isSelected = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id as any)}
                    className={`p-3 rounded-xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                      isSelected
                        ? "border-[#22C55E] bg-[#ECFDF5] text-[#0F4C3A] shadow-xs"
                        : "border-border bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Paid Amount Input */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">المبلغ المدفوع من العميل</label>
              <input
                type="number"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                placeholder={totalAmount.toFixed(2)}
                className="w-full bg-slate-50 border border-border rounded-xl px-4 py-3 text-center text-xl font-black font-mono focus:outline-hidden focus:border-primary"
                autoFocus
              />
            </div>

            {/* Quick Change Badges */}
            <div className="flex gap-2">
              {[50, 100, 200, 500].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setPaidAmount(String(amt))}
                  className="flex-1 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-700 transition-colors"
                >
                  {amt} {currencySymbol}
                </button>
              ))}
            </div>

            {/* Change calculation */}
            <div className="bg-slate-50 p-3 rounded-xl border border-border flex justify-between items-center text-xs">
              <span className="font-bold text-slate-600">المتبقي للعميل (الباقي):</span>
              <span className="font-black text-sm text-rose-600 font-mono">
                {changeAmount.toFixed(2)} {currencySymbol}
              </span>
            </div>

            {/* Submit */}
            <button
              type="button"
              onClick={handleCompleteSale}
              disabled={isSubmitting}
              className="w-full bg-primary hover:bg-[#0A3A2C] disabled:opacity-50 text-white py-3.5 rounded-xl font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  جاري طباعة الفاتورة...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  إتمام البيع وطباعة الإيصال (Enter)
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {receiptModalOpen && completedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full border border-border shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 bg-[#ECFDF5] text-primary border border-[#DCFCE7] rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>

            <div>
              <h3 className="font-bold text-base text-slate-800">تم حفظ وطباعة الفاتورة!</h3>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                {completedInvoice.invoice_number}
              </p>
            </div>

            {/* Receipt Summary Slip */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-border text-xs text-right space-y-2 font-mono">
              <div className="flex justify-between">
                <span className="text-slate-500">إجمالي الفاتورة:</span>
                <span className="font-bold text-slate-800">
                  {Number(
                    completedInvoice.total_amount ?? completedInvoice.total_net ?? 0,
                  ).toFixed(2)}{" "}
                  {currencySymbol}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">المدفوع:</span>
                <span className="font-bold text-slate-800">
                  {Number(
                    completedInvoice.paid_amount ??
                      completedInvoice.total_amount ??
                      completedInvoice.total_net ??
                      0,
                  ).toFixed(2)}{" "}
                  {currencySymbol}
                </span>
              </div>
              <div className="flex justify-between text-[#0A3A2C] font-bold border-t border-border pt-1.5">
                <span>الباقي للعميل:</span>
                <span>{Number(completedInvoice.change_amount || 0).toFixed(2)} {currencySymbol}</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                إعادة طباعة
              </button>
              <button
                type="button"
                onClick={() => setReceiptModalOpen(false)}
                className="flex-1 bg-primary hover:bg-[#0A3A2C] text-white py-2.5 rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                فاتورة جديدة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Held Invoices Modal */}
      {heldInvoicesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full border border-border shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Pause className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-slate-800 text-sm">الفواتير المعلقة في النظام</h3>
              </div>
              <button
                type="button"
                onClick={() => setHeldInvoicesModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {heldInvoices.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs">لا توجد فواتير معلقة حالياً</div>
              ) : (
                heldInvoices.map((h) => (
                  <div
                    key={h.id}
                    className="p-3 bg-slate-50 hover:bg-amber-50/50 border border-border rounded-xl flex items-center justify-between text-xs transition-all"
                  >
                    <div>
                      <p className="font-bold text-slate-800">
                        {h.customer_name || h.client_name || "عميل نقدي"}{" "}
                        <span className="font-mono text-slate-400">#{h.id}</span>
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {parseSuspendedItems(h).length} صنف •{" "}
                        {formatCurrency(Number(h.total_amount || 0), currencyCode)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => restoreHeld(h)}
                      className="bg-primary hover:bg-[#0A3A2C] text-white px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      استرجاع
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Shortcuts Guide Modal */}
      {shortcutsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-border shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-800 text-sm">اختصارات لوحة المفاتيح السريعة (POS)</h3>
              </div>
              <button
                type="button"
                onClick={() => setShortcutsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { key: "F1", desc: "دليل الاختصارات" },
                { key: "F2", desc: "دفع نقدي سريع" },
                { key: "F3", desc: "دفع بالشبكة / بطاقة" },
                { key: "F4", desc: "دفع مزدوج / متعدد" },
                { key: "F5", desc: "التركيز على حقل الباركود" },
                { key: "F8", desc: "مسح السلة بالكامل" },
                { key: "F9", desc: "تعليق / استرجاع فاتورة" },
                { key: "F10", desc: "فتح درج النقدية" },
                { key: "Esc", desc: "إغلاق أي نافذة منبثقة" },
                { key: "Enter", desc: "إضافة صنف بالباركود" },
              ].map((s) => (
                <div key={s.key} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-border">
                  <span className="font-bold text-slate-600">{s.desc}</span>
                  <kbd className="px-2 py-1 bg-white border border-slate-300 rounded-md font-mono font-bold text-slate-800 text-[11px] shadow-2xs">
                    {s.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Module 11-G: 1. No-Sale Drawer Open Modal (F10) */}
      {drawerOpenModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full border border-border shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">إذن فتح درج النقدية يدوياً بدون بيع (F10)</h3>
                  <p className="text-[11px] text-slate-500">حركة خاضعة لسجل المراقبة والتدقيق الأمني</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpenModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-3 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                يُسجل النظام اسم الكاشير وتاريخ ووقت الفتح بالثانية. يرجى اختيار السبب الصحيح للفتح اليدوي لتجنب المساءلة الرقابية.
              </p>
            </div>

            <form onSubmit={submitDrawerOpen} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">سبب فتح الدرج بدون عملية بيع <span className="text-rose-500">*</span></label>
                <select
                  value={drawerOpenReason}
                  onChange={(e) => setDrawerOpenReason(e.target.value)}
                  className="w-full bg-slate-50 border border-border rounded-xl px-3 py-2 font-bold text-slate-800 focus:outline-hidden focus:border-primary"
                >
                  <option value="change_exchange">🪙 تبديل نقدي / فكة (Exchange Change)</option>
                  <option value="safe_drop">🚚 تسليم نقدية للمشرف / إخلاء أمان (Safe-Drop)</option>
                  <option value="audit_inspection">🔍 مراجعة وجرد عشوائي للرصيد (Audit Inspection)</option>
                  <option value="customer_refund_pending">↩️ إرجاع متبقي معلق لزبون سابق</option>
                  <option value="other">📝 سبب آخر (Other)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">ملاحظات وتفاصيل إضافية</label>
                <textarea
                  rows={2}
                  value={drawerOpenNotes}
                  onChange={(e) => setDrawerOpenNotes(e.target.value)}
                  placeholder={drawerOpenReason === "other" ? "يرجى كتابة سبب الفتح بالتفصيل..." : "ملاحظات اختيارية..."}
                  required={drawerOpenReason === "other"}
                  className="w-full bg-slate-50 border border-border rounded-xl p-3 text-slate-800 font-medium focus:outline-hidden focus:border-primary"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">رمز مرور الكاشير / المشرف (PIN)</label>
                <input
                  type="password"
                  value={drawerOpenPin}
                  onChange={(e) => setDrawerOpenPin(e.target.value)}
                  placeholder="••••"
                  maxLength={6}
                  className="w-full bg-slate-50 border border-border rounded-xl px-3 py-2 font-mono text-center tracking-widest text-base font-black text-slate-800 focus:outline-hidden focus:border-primary"
                />
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setOverrideActionInfo({
                      code: "open_cash_drawer_manual",
                      name: "فتح درج النقدية يدوياً",
                      description: "طلب إذن المشرف لفتح درج النقدية يدوياً بدون عملية بيع",
                    });
                    setSupervisorOverrideModalOpen(true);
                  }}
                  className="w-full text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300 py-2 rounded-xl flex items-center justify-center gap-1.5 transition"
                >
                  <ShieldAlert className="w-3.5 h-3.5" /> طلب تفويض المشرف المباشر (PIN Override)
                </button>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDrawerOpenModalOpen(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={drawerOpenSubmitting}
                  className="flex-1 bg-amber-600 hover:bg-amber-700 text-white py-2.5 rounded-xl font-bold shadow-md shadow-amber-600/20 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {drawerOpenSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  فتح الدرج وتوثيق الحركة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Module 11-G: 2. Safe-Drop Modal (إخلاء النقدية الفائضة) */}
      {safeDropModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-border shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-rose-100 flex items-center justify-center text-rose-700">
                  <ArrowDownToLine className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">إخلاء نقدية أمان للدرج (Safe-Drop)</h3>
                  <p className="text-[11px] text-slate-500">ترحيل فائض السيولة النقدية للخزينة الرئيسية</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSafeDropModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Balance Stats */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 bg-slate-50 rounded-xl border border-border">
                <span className="text-[10px] text-slate-400 font-bold block">رصيد الدرج</span>
                <span className="font-black text-slate-800 text-xs">{Number(drawerStatus?.current_balance || 0).toFixed(2)} {currencySymbol}</span>
              </div>
              <div className="p-2.5 bg-slate-50 rounded-xl border border-border">
                <span className="text-[10px] text-slate-400 font-bold block">سقف الأمان</span>
                <span className="font-black text-slate-800 text-xs">{Number(drawerStatus?.max_balance_limit || 5000).toFixed(2)} {currencySymbol}</span>
              </div>
              <div className="p-2.5 bg-rose-50 rounded-xl border border-rose-200 text-rose-700">
                <span className="text-[10px] font-bold block">الفائض المقترح</span>
                <span className="font-black text-xs">{Number(drawerStatus?.excess_amount || 0).toFixed(2)} {currencySymbol}</span>
              </div>
            </div>

            <form onSubmit={submitSafeDrop} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">المبلغ المراد إخلاؤه ({currencySymbol}) <span className="text-rose-500">*</span></label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    max={drawerStatus?.current_balance || undefined}
                    value={safeDropAmount}
                    onChange={(e) => setSafeDropAmount(e.target.value)}
                    placeholder="أدخل المبلغ المراد ترحيله..."
                    required
                    className="w-full bg-slate-50 border border-border rounded-xl px-3 py-2.5 font-black text-slate-800 focus:outline-hidden focus:border-rose-500 text-sm"
                  />
                  {drawerStatus?.excess_amount > 0 && (
                    <button
                      type="button"
                      onClick={() => setSafeDropAmount(String(drawerStatus.excess_amount))}
                      className="absolute left-2 top-2 bg-rose-100 hover:bg-rose-200 text-rose-700 px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer"
                    >
                      إخلاء الفائض كاملاً
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">الخزينة المستلمة</label>
                <div className="p-2.5 bg-slate-50 rounded-xl border border-border text-slate-600 font-bold flex items-center justify-between">
                  <span>{drawerStatus?.main_vault?.name_ar || "الخزينة الرئيسية للمتجر"}</span>
                  <span className="text-[10px] text-slate-400">إيداع فوري</span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={safeDropNotes}
                  onChange={(e) => setSafeDropNotes(e.target.value)}
                  placeholder="ملاحظات الإخلاء (اختياري)..."
                  className="w-full bg-slate-50 border border-border rounded-xl px-3 py-2 text-slate-800 font-medium focus:outline-hidden focus:border-rose-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSafeDropModalOpen(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={safeDropSubmitting}
                  className="flex-1 bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-xl font-bold shadow-md shadow-rose-600/20 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {safeDropSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowDownToLine className="w-4 h-4" />}
                  ترحيل النقدية الآن
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Module 11-G: 3. Change Request Modal (طلب فكة وتغذية أدراج) */}
      {changeRequestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full border border-border shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-purple-100 flex items-center justify-center text-purple-700">
                  <Coins className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">طلب فكة وتغذية نقدية (Change Request)</h3>
                  <p className="text-[11px] text-slate-500">تواصل سريع مع أمين الخزينة الرئيسية لتجهيز الفكة</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChangeRequestModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 font-medium">
              حدد عدد الأوراق النقدية المطلوبة لكل فئة ليتم إرسال إشعار فوري وتغذية الدرج:
            </p>

            <form onSubmit={submitChangeRequest} className="space-y-4 text-xs">
              {/* Denominations Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {currencyDenoms.map((denom) => {
                  const count = denominations[denom.val] || 0;
                  const subtotal = count * parseFloat(denom.val);
                  return (
                    <div
                      key={denom.val}
                      className={`p-3 rounded-2xl border transition-all text-center ${
                        count > 0 ? "bg-purple-50/80 border-purple-300 ring-1 ring-purple-300" : "bg-slate-50/60 border-border"
                      }`}
                    >
                      <span className="font-black text-slate-800 text-xs block mb-1">{denom.label}</span>
                      <div className="flex items-center justify-center gap-2 my-1">
                        <button
                          type="button"
                          onClick={() => setDenominations((prev) => ({ ...prev, [denom.val]: Math.max(0, count - 1) }))}
                          className="w-6 h-6 rounded-lg bg-white border border-border hover:bg-slate-100 flex items-center justify-center font-black text-slate-700 cursor-pointer text-xs"
                        >
                          -
                        </button>
                        <span className="font-mono font-black text-purple-900 w-7 text-center">{count}</span>
                        <button
                          type="button"
                          onClick={() => setDenominations((prev) => ({ ...prev, [denom.val]: count + 1 }))}
                          className="w-6 h-6 rounded-lg bg-purple-600 hover:bg-purple-700 text-white flex items-center justify-center font-black cursor-pointer text-xs"
                        >
                          +
                        </button>
                      </div>
                      <span className="text-[10px] text-slate-400 font-bold block">{subtotal.toFixed(1)} {currencySymbol}</span>
                    </div>
                  );
                })}
              </div>

              {/* Total Requested Card */}
              <div className="bg-purple-900 text-white rounded-2xl p-4 flex items-center justify-between shadow-lg shadow-purple-950/20">
                <div>
                  <span className="text-purple-300 text-xs font-bold block">إجمالي قيمة الفكة المطلوبة:</span>
                  <span className="text-xl font-black">{totalChangeRequested.toFixed(2)} {currencySymbol}</span>
                </div>
                <div className="text-left">
                  <span className="text-[11px] text-purple-200 block">إلى: {drawerStatus?.safe?.name_ar || "درج كاشير 1"}</span>
                  <span className="text-[10px] text-purple-300">من: الخزينة الرئيسية</span>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setChangeRequestModalOpen(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={changeRequestSubmitting || totalChangeRequested <= 0}
                  className="flex-1 bg-purple-600 hover:bg-purple-700 text-white py-2.5 rounded-xl font-bold shadow-md shadow-purple-600/20 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {changeRequestSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Coins className="w-4 h-4" />}
                  إرسال طلب الفكة للمشرف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Ticket 17: Global Supervisor Override Modal */}
      <SupervisorOverrideModal
        isOpen={supervisorOverrideModalOpen}
        onClose={() => setSupervisorOverrideModalOpen(false)}
        actionCode={overrideActionInfo.code}
        actionName={overrideActionInfo.name}
        actionDescription={overrideActionInfo.description}
        cashierName="كاشير نقطة البيع"
        onSuccess={(data) => {
          alert(`✅ تم اعتماد تفويض المشرف (${data.override.supervisor_name}) بنجاح! كود الترخيص: ${data.override_token?.slice(0, 8)}`);
          if (overrideActionInfo.code === "open_cash_drawer_manual") {
            setDrawerOpenModalOpen(false);
          }
        }}
      />
      {/* Product & Per-Unit Gallery Modal */}
      {previewProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4 animate-in fade-in duration-200"
          onClick={() => setPreviewProduct(null)}
        >
          <div
            className="bg-white rounded-3xl p-5 max-w-lg w-full border border-border shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-primary" />
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">{previewProduct.name}</h3>
                  <p className="text-[11px] text-slate-500">معرض صور الصنف والوحدات</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const allUnits = previewProduct.units?.length
                ? previewProduct.units
                : [getDefaultUnit(previewProduct)];
              const activeUnit =
                previewUnitKey === "all"
                  ? null
                  : allUnits.find((u) => getUnitKey(u) === previewUnitKey) ?? allUnits[0];
              const generalImgs = (previewProduct.images ?? []).map((img) => ({
                url: img.url,
                thumb: img.thumbnail_url || img.url,
                label: "عام",
              }));
              const unitImgs = allUnits.flatMap((u) => {
                if (u.images && u.images.length > 0) {
                  return u.images.map((img) => ({
                    unitKey: getUnitKey(u),
                    url: img.url,
                    thumb: img.thumbnail_url || img.url,
                    label: u.name,
                  }));
                }
                if (u.image_url) {
                  return [
                    {
                      unitKey: getUnitKey(u),
                      url: u.image_url,
                      thumb: u.thumbnail_url || u.image_url,
                      label: u.name,
                    },
                  ];
                }
                return [];
              });

              const visible =
                previewUnitKey === "all"
                  ? [...generalImgs, ...unitImgs]
                  : unitImgs.filter((img) => img.unitKey === previewUnitKey);

              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewUnitKey("all")}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        previewUnitKey === "all"
                          ? "bg-primary text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      كل الصور ({generalImgs.length + unitImgs.length})
                    </button>
                    {allUnits.map((u) => {
                      const uKey = getUnitKey(u);
                      const count = u.images?.length || (u.image_url ? 1 : 0);
                      return (
                        <button
                          key={uKey}
                          type="button"
                          onClick={() => setPreviewUnitKey(uKey)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                            previewUnitKey === uKey
                              ? "bg-[#0F4C3A] text-white"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                        >
                          {u.name} ({count})
                        </button>
                      );
                    })}
                  </div>

                  {visible.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {visible.map((img, idx) => {
                        const src = resolveMediaPreviewUrl(img.thumb || img.url) || img.url;
                        return (
                          <div
                            key={`${img.url}-${idx}`}
                            className="relative aspect-square rounded-xl overflow-hidden border border-border bg-slate-50"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={src} alt={img.label} className="w-full h-full object-cover" />
                            <span className="absolute bottom-1 right-1 bg-black/65 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                              {img.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="py-8 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-border">
                      لا توجد صور مضافة لهذا الاختيار
                    </div>
                  )}

                  <div className="space-y-1.5 pt-2 border-t border-border">
                    <p className="text-[11px] font-bold text-slate-600">إضافة سريعة للسلة حسب الوحدة:</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {allUnits.map((u) => {
                        const uPrice = getUnitPrice(previewProduct, u, invoiceType);
                        const uKey = getUnitKey(u);
                        return (
                          <button
                            key={uKey}
                            type="button"
                            onClick={() => {
                              setSelectedUnitKeyByProduct((prev) => ({
                                ...prev,
                                [previewProduct.id]: uKey,
                              }));
                              addToCart(previewProduct, 1, false, u);
                              setPreviewProduct(null);
                            }}
                            className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                              activeUnit && getUnitKey(activeUnit) === uKey
                                ? "bg-[#ECFDF5] border-[#22C55E] text-[#0A3A2C]"
                                : "bg-slate-50 border-border hover:bg-[#ECFDF5]"
                            }`}
                          >
                            <span>
                              + {u.name} {u.factor > 1 ? `(${u.factor})` : ""}
                            </span>
                            <span className="font-mono text-primary">
                              {uPrice.toFixed(2)} {currencySymbol}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Product Family Variant Picker Drawer */}
      <FamilyVariantPickerDrawer
        open={activeFamily !== null}
        family={activeFamily}
        invoiceType={invoiceType}
        currencySymbol={currencySymbol}
        onClose={() => setActiveFamily(null)}
        onSelect={handleSelectFamilyVariant}
      />
    </div>
  );
}

export default function PosPage() {
  return (
    <Suspense
      fallback={
        <div className="h-[calc(100vh-5rem)] flex items-center justify-center text-xs font-bold text-slate-500">
          جاري تحميل شاشة الكاشير...
        </div>
      }
    >
      <PosPageContent />
    </Suspense>
  );
}
