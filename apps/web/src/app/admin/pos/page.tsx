"use client";

import React, {
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import type {
  DigitalService,
  DigitalTransactionDirection,
  DigitalWallet,
} from "@mo7i/shared-types";
import FamilyVariantPickerDrawer, {
  type PosBrand,
  type PosProductFamily,
  type PosProductFamilyMember,
  type PosProductUnit,
} from "@/components/pos/FamilyVariantPickerDrawer";
import { PosCartPanel } from "@/components/pos/PosCartPanel";
import {
  DIGITAL_SERVICES_CATEGORY,
  PosCatalogPanel,
  type BrandFilterOption,
  type PosGridEntry,
} from "@/components/pos/PosCatalogPanel";
import {
  PosDigitalServiceModal,
  type DigitalServiceCartAddition,
} from "@/components/pos/PosDigitalServiceModal";
import {
  PosEWalletTransferModal,
  type EWalletTransferSuccessPayload,
} from "@/components/pos/PosEWalletTransferModal";
import {
  PosEWalletThermalReceipt,
  type EWalletReceiptSnapshot,
} from "@/components/pos/PosEWalletThermalReceipt";
import {
  PosChangeRequestModal,
  PosDrawerOpenModal,
  PosHeldInvoicesModal,
  PosProductPreviewModal,
  PosSafeDropModal,
  PosShortcutsModal,
} from "@/components/pos/PosModals";
import {
  PosPaymentModal,
  type PaymentSubmitPayload,
} from "@/components/pos/PosPaymentModal";
import { PosPreviousInvoicesModal } from "@/components/pos/PosPreviousInvoicesModal";
import { PosQuickCustomerModal } from "@/components/pos/PosQuickCustomerModal";
import {
  PosThermalReceipt,
  type CompletedReceiptSnapshot,
} from "@/components/pos/PosThermalReceipt";
import { PosConfirmModal, PosToastBanner } from "@/components/pos/PosToastBanner";
import { PosTopBar } from "@/components/pos/PosTopBar";
import {
  CameraBarcodeScannerModal,
  type CameraScanFeedback,
} from "@/components/CameraBarcodeScannerModal";
import { SupervisorOverrideModal } from "@/components/supervisor-override-modal";
import { printPdfDocument } from "@/lib/pdf-print";
import {
  API_BASE,
  AUTH_TENANT_ID_KEY,
  getAuthHeaders,
  getStoredUser,
} from "@/lib/api";
import { warmPosMediaCache } from "@/lib/offline-media-cache";
import { playPosScanError } from "@/lib/pos-scan-feedback";
import {
  applyCartItemUnitPrice,
  buildBarcodeIndex,
  clearPersistedPosState,
  compareArabicAlphabetical,
  createEmptyDeliveryDetails,
  getDefaultUnit,
  getPosCartStorageKey,
  getUnitAvailableStock,
  getUnitKey,
  getUnitPrice,
  looksLikeBarcodeQuery,
  lookupBarcodeInIndex,
  mapFamilyMemberToProduct,
  normalizeApiProduct,
  parseSuspendedItems,
  POS_QUICK_PICK_CATEGORY,
  readPersistedPosState,
  readPosAutoPrintSetting,
  repriceCartItems,
  resolveCartLinePriceMode,
  resolveUnitImage,
  upsertCartItemFront,
  writePersistedPosState,
  writePosAutoPrintSetting,
  type PosAppliedCoupon,
  type PosAppliedPromotion,
  type PosCartItem,
  type PosCustomer,
  type PosDeliveryAgent,
  type PosDeliveryDetails,
  type PosDrawerSummary,
  type PosHeldInvoice,
  type PosInvoiceType,
  type PosPaymentMethod,
  type PosProduct,
  type PosShiftSummary,
  type PosSuspendedLineItem,
} from "@/lib/pos-helpers";
import { usePosDrawerActions } from "@/components/pos/hooks/usePosDrawerActions";
import { usePosShortcuts } from "@/components/pos/hooks/usePosShortcuts";
import { usePosToasts } from "@/components/pos/hooks/usePosToasts";
import { usePosTotals } from "@/components/pos/hooks/usePosTotals";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import {
  getCurrencyDenominations,
  useStoreCurrency,
} from "@/lib/store-currency";

function PosPageContent() {
  const searchParams = useSearchParams();
  const restoreIdParam = searchParams.get("restore_id");
  const {
    currencyCode,
    symbol: currencySymbol,
    vatRate,
    vatMode,
    storeName,
    taxNumber,
    calcTax,
  } = useStoreCurrency();
  const currencyDenoms = useMemo(
    () => getCurrencyDenominations(currencyCode),
    [currencyCode],
  );

  // Toast & Non-blocking Confirm State
  const { toasts, pushToast, dismissToast } = usePosToasts();
  const [clearCartConfirmOpen, setClearCartConfirmOpen] = useState(false);

  // Catalog & Pagination State
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [families, setFamilies] = useState<PosProductFamily[]>([]);
  const [brands, setBrands] = useState<PosBrand[]>([]);
  const [activeCategory, setActiveCategory] = useState(POS_QUICK_PICK_CATEGORY);
  const [quickPickProducts, setQuickPickProducts] = useState<PosProduct[]>([]);
  const [isLoadingQuickPick, setIsLoadingQuickPick] = useState(true);
  const [selectedBrand, setSelectedBrand] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearch = useDeferredValue(searchQuery);
  const catalogSearch = deferredSearch;

  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogLastPage, setCatalogLastPage] = useState(1);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [isLoadingMoreCatalog, setIsLoadingMoreCatalog] = useState(false);

  // Server Search Fallback State
  const [serverSearchProducts, setServerSearchProducts] = useState<PosProduct[]>([]);
  const [serverSearchFamilies, setServerSearchFamilies] = useState<PosProductFamily[]>([]);
  const [isSearchingServer, setIsSearchingServer] = useState(false);

  const [isBarcodeLookupLoading, setIsBarcodeLookupLoading] = useState(false);
  const [selectedUnitKeyByProduct, setSelectedUnitKeyByProduct] = useState<Record<number, string>>({});
  const [previewProduct, setPreviewProduct] = useState<PosProduct | null>(null);
  const [previewUnitKey, setPreviewUnitKey] = useState<string>("all");
  const [activeFamily, setActiveFamily] = useState<PosProductFamily | null>(null);
  const [digitalServices, setDigitalServices] = useState<DigitalService[]>([]);
  const [digitalWallets, setDigitalWallets] = useState<DigitalWallet[]>([]);
  const [activeDigitalService, setActiveDigitalService] = useState<DigitalService | null>(null);
  const [activeEWalletTransfer, setActiveEWalletTransfer] = useState<{
    wallet: DigitalWallet;
    direction: DigitalTransactionDirection;
  } | null>(null);

  // Cart & Customer State
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [isRestoringSuspended, setIsRestoringSuspended] = useState<boolean>(Boolean(restoreIdParam));
  const [customerName, setCustomerName] = useState("عميل نقدي");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [invoiceType, setInvoiceType] = useState<PosInvoiceType>("retail");
  const [manualDiscount, setManualDiscount] = useState<number>(0);

  const [customersList, setCustomersList] = useState<PosCustomer[]>([]);
  const [customerLoyalty, setCustomerLoyalty] = useState<{
    points: number;
    discountValue: number;
  } | null>(null);
  const [redeemedPoints, setRedeemedPoints] = useState<number>(0);
  const [loyaltyDiscount, setLoyaltyDiscount] = useState<number>(0);

  // Coupon & Promotions State
  const [couponCodeInput, setCouponCodeInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<PosAppliedCoupon | null>(null);
  const [couponDiscount, setCouponDiscount] = useState<number>(0);
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponError, setCouponError] = useState("");
  const [appliedPromotions, setAppliedPromotions] = useState<PosAppliedPromotion[]>([]);
  const [promoDiscount, setPromoDiscount] = useState<number>(0);

  // Shift & Modals State
  const [currentShift, setCurrentShift] = useState<PosShiftSummary | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [heldInvoicesModalOpen, setHeldInvoicesModalOpen] = useState(false);
  const [heldInvoices, setHeldInvoices] = useState<PosHeldInvoice[]>([]);
  const [previousInvoicesModalOpen, setPreviousInvoicesModalOpen] = useState(false);
  const [sessionReceipts, setSessionReceipts] = useState<CompletedReceiptSnapshot[]>([]);
  const [quickCustomerModalOpen, setQuickCustomerModalOpen] = useState(false);
  const [quickCustomerSeedQuery, setQuickCustomerSeedQuery] = useState("");
  const [autoPrintEnabled, setAutoPrintEnabled] = useState<boolean>(() => readPosAutoPrintSetting());
  const [deliveryAgents, setDeliveryAgents] = useState<PosDeliveryAgent[]>([]);
  const [deliveryDetails, setDeliveryDetails] = useState<PosDeliveryDetails>(() =>
    createEmptyDeliveryDetails(),
  );

  const [supervisorOverrideModalOpen, setSupervisorOverrideModalOpen] = useState(false);
  const [overrideActionInfo, setOverrideActionInfo] = useState({
    code: "open_cash_drawer_manual",
    name: "فتح درج النقدية يدوياً",
    description: "فتح درج النقدية يدوياً بدون عملية بيع خاضع لموافقة المشرف والتدقيق",
  });

  // Payment State
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>("cash");
  const [paidAmount, setPaidAmount] = useState<string>("");
  const [splitCashAmount, setSplitCashAmount] = useState<string>("");
  const [splitCardAmount, setSplitCardAmount] = useState<string>("");
  const [completedReceipt, setCompletedReceipt] = useState<CompletedReceiptSnapshot | null>(null);
  const [completedEWalletReceipt, setCompletedEWalletReceipt] =
    useState<EWalletReceiptSnapshot | null>(null);
  const [activePrintTarget, setActivePrintTarget] = useState<"invoice" | "ewallet">("invoice");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Drawer Security, Safe-Drop & Change Request State
  const [drawerStatus, setDrawerStatus] = useState<PosDrawerSummary | null>(null);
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
  const [denominations, setDenominations] = useState<Record<string, number>>(() =>
    Object.fromEntries(getCurrencyDenominations().map((d) => [d.val, 0])),
  );
  const [changeRequestSubmitting, setChangeRequestSubmitting] = useState(false);

  const [mobileActiveTab, setMobileActiveTab] = useState<"catalog" | "cart">("catalog");
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const hasHydratedCartRef = useRef(false);
  const submitInFlightRef = useRef(false);
  const holdInFlightRef = useRef(false);
  const restoreInFlightRef = useRef(false);

  const focusBarcodeInput = useCallback(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(pointer: coarse)").matches
    ) {
      return;
    }
    window.requestAnimationFrame(() => {
      barcodeInputRef.current?.focus();
    });
  }, []);

  const cartStorageKey = useMemo(() => {
    if (typeof window === "undefined") return "mo7i_pos_cart_v1_default_anon";
    const user = getStoredUser<{ id?: number | string; tenant_id?: number | string }>();
    const tenantId = user?.tenant_id ?? window.localStorage.getItem(AUTH_TENANT_ID_KEY);
    return getPosCartStorageKey(tenantId, user?.id);
  }, []);

  // Fetch Drawer Status
  const fetchDrawerStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/treasury/drawer/status`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setDrawerStatus(json.data);
      }
    } catch {
      // ignore transient drawer polling error
    }
  }, []);

  // Fetch Brands
  const fetchBrands = useCallback(async () => {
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
        interface RawBrand {
          id?: unknown;
          name?: unknown;
          name_en?: string | null;
          slug?: string | null;
          logo_url?: string | null;
          products_count?: unknown;
          families_count?: unknown;
        }
        const normalized: PosBrand[] = (rawBrands as RawBrand[])
          .filter(
            (b): b is RawBrand & { name: string } =>
              Boolean(b && b.id !== undefined && typeof b.name === "string" && b.name.trim() !== ""),
          )
          .map((b) => ({
            id: Number(b.id),
            name: b.name.trim(),
            name_en: b.name_en ?? null,
            slug: b.slug ?? null,
            logo_url: b.logo_url ?? null,
            products_count: Number(b.products_count ?? 0),
            families_count: Number(b.families_count ?? 0),
          }));
        setBrands(normalized);
      }
    } catch {
      // fallback handled in brandFilterOptions
    }
  }, []);

  const fetchQuickPickProducts = useCallback(async () => {
    setIsLoadingQuickPick(true);
    try {
      const res = await fetch(
        `${API_BASE}/products?pos_compact=1&pos_quick_pick=1&per_page=200`,
        { headers: getAuthHeaders() },
      );
      const data = await res.json();
      const rawList = Array.isArray(data)
        ? data
        : Array.isArray(data?.data)
          ? data.data
          : data?.data?.data ?? [];
      if (Array.isArray(rawList)) {
        setQuickPickProducts(rawList.map(normalizeApiProduct));
      }
    } catch {
      setQuickPickProducts([]);
    } finally {
      setIsLoadingQuickPick(false);
    }
  }, []);

  // Fetch Products (pos_compact=1 + pagination + idle media cache)
  const fetchProductsPage = useCallback(
    async (page: number, append: boolean) => {
      if (append) setIsLoadingMoreCatalog(true);
      else setIsLoadingProducts(true);

      try {
        const res = await fetch(
          `${API_BASE}/products?pos_compact=1&per_page=120&page=${page}&group_by_family=1`,
          { headers: getAuthHeaders() },
        );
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

        const nextLastPage = Number(data?.data?.last_page ?? data?.last_page ?? 1) || 1;
        setCatalogPage(page);
        setCatalogLastPage(nextLastPage);

        if (!append) {
          setFamilies(rawFamilies as PosProductFamily[]);
        } else if (rawFamilies.length > 0) {
          setFamilies((prev) => {
            const seen = new Set(prev.map((f) => f.id));
            const merged = [...prev];
            for (const f of rawFamilies as PosProductFamily[]) {
              if (!seen.has(f.id)) merged.push(f);
            }
            return merged;
          });
        }

        if (Array.isArray(rawList)) {
          const fetched: PosProduct[] = rawList.map(normalizeApiProduct);
          setProducts((prev) => {
            if (!append) return fetched;
            const seen = new Set(prev.map((p) => p.id));
            return [...prev, ...fetched.filter((p) => !seen.has(p.id))];
          });

          const defaultUnitSelections: Record<number, string> = {};
          for (const prod of fetched) {
            if (prod.units && prod.units.length > 0) {
              const def = prod.units.find((u) => u.is_default_sale) ?? prod.units[0];
              defaultUnitSelections[prod.id] = getUnitKey(def);
            }
          }
          setSelectedUnitKeyByProduct((prev) => ({ ...defaultUnitSelections, ...prev }));

          // Warm media cache during browser idle time only
          const warm = () => {
            void warmPosMediaCache(fetched, 60);
          };
          if (typeof window !== "undefined") {
            const win = window as Window & {
              requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
            };
            if (typeof win.requestIdleCallback === "function") {
              win.requestIdleCallback(warm, { timeout: 2500 });
            } else {
              window.setTimeout(warm, 1200);
            }
          }
        }
      } catch (err) {
        console.error(err);
        pushToast({
          variant: "error",
          title: "تعذر تحميل قائمة الأصناف",
          description: "تحقق من الاتصال بالخادم وأعد المحاولة.",
        });
      } finally {
        setIsLoadingProducts(false);
        setIsLoadingMoreCatalog(false);
      }
    },
    [pushToast],
  );

  // Fetch Current Shift & broadcast to AdminLayout to eliminate duplicate request
  const fetchShift = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/sales/shifts/current`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (data.status === "success" && data.data) {
        const shiftPayload = data.data.shift ?? data.data;
        const normalizedShift = shiftPayload?.id
          ? {
              ...shiftPayload,
              tenant_shift_number:
                data.data.tenant_shift_number ?? shiftPayload.tenant_shift_number,
            }
          : null;
        setCurrentShift(normalizedShift);
        window.dispatchEvent(
          new CustomEvent("casher:shift-changed", {
            detail: {
              shift: normalizedShift,
              tenant_shift_number: normalizedShift?.tenant_shift_number ?? null,
            },
          }),
        );
      } else {
        setCurrentShift(null);
        window.dispatchEvent(
          new CustomEvent("casher:shift-changed", { detail: { shift: null } }),
        );
      }
    } catch {
      // ignore
    }
  }, []);

  // Fetch Held Invoices
  const fetchHeldInvoices = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/sales/suspended`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (data.status === "success") {
        setHeldInvoices(Array.isArray(data.data) ? data.data : data.data?.data ?? []);
      }
    } catch {
      // ignore
    }
  }, []);

  // Fetch Lightweight Customers List for POS
  const fetchCustomersList = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/customers?per_page=100&light=1`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      const list = Array.isArray(data?.data) ? data.data : data?.data?.data ?? [];
      if (Array.isArray(list)) {
        setCustomersList(list);
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchDigitalServices = useCallback(async () => {
    try {
      const [srvRes, walRes] = await Promise.all([
        fetch(`${API_BASE}/digital-services?active_only=1`, {
          headers: getAuthHeaders(),
        }),
        fetch(`${API_BASE}/digital-wallets`, {
          headers: getAuthHeaders(),
        }),
      ]);
      if (srvRes.ok) {
        const json = await srvRes.json();
        const list = Array.isArray(json?.data) ? json.data : [];
        setDigitalServices(list);
      }
      if (walRes.ok) {
        const walJson = await walRes.json();
        const walList = Array.isArray(walJson?.data) ? walJson.data : [];
        setDigitalWallets(walList);
      }
    } catch {
      // ignore transient digital services load failure
    }
  }, []);

  // Fetch Delivery Agents for POS Delivery Mode
  const fetchDeliveryAgents = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/delivery/agents?per_page=100`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) return;
      const json = await res.json().catch(() => null);
      const list: PosDeliveryAgent[] = Array.isArray(json?.data?.data)
        ? json.data.data
        : Array.isArray(json?.data)
          ? json.data
          : [];
      setDeliveryAgents(list);
    } catch {
      // ignore transient delivery agents fetch failure
    }
  }, []);

  const triggerPrintReceipt = useCallback((snapshot: CompletedReceiptSnapshot) => {
    setActivePrintTarget("invoice");
    setCompletedReceipt(snapshot);
    if (typeof window === "undefined") return;
    if (snapshot.invoice_id && snapshot.invoice_id > 0) {
      void printPdfDocument("pos_receipt", snapshot.invoice_id).catch(() => {
        window.requestAnimationFrame(() => {
          window.setTimeout(() => {
            window.print();
          }, 80);
        });
      });
      return;
    }
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 80);
    });
  }, []);

  const triggerPrintEWalletReceipt = useCallback((snapshot: EWalletReceiptSnapshot) => {
    setActivePrintTarget("ewallet");
    setCompletedEWalletReceipt(snapshot);
    if (typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 80);
    });
  }, []);

  const handleToggleAutoPrint = useCallback(() => {
    setAutoPrintEnabled((prev) => {
      const next = !prev;
      writePosAutoPrintSetting(next);
      pushToast({
        variant: next ? "success" : "info",
        title: next ? "تم تشغيل الطباعة التلقائية" : "تم إيقاف الطباعة التلقائية",
        description: next
          ? "سيتم طباعة الإيصال تلقائياً فور حفظ كل فاتورة."
          : "لن تُفتح نافذة الطباعة تلقائياً؛ يمكنك الطباعة يدوياً من الإشعار أو الفواتير السابقة.",
      });
      return next;
    });
  }, [pushToast]);

  const handleSelectCustomer = useCallback(
    (id: number | null, name: string, customerObj?: PosCustomer | null) => {
      setCustomerId(id);
      setCustomerName(name);
      if (!id) {
        setCustomerLoyalty(null);
        setRedeemedPoints(0);
        setLoyaltyDiscount(0);
        return;
      }
      const resolved = customerObj ?? customersList.find((c) => c.id === id) ?? null;
      if (resolved) {
        setDeliveryDetails((prev) => ({
          ...prev,
          phone: resolved.phone_1 || prev.phone,
          address: resolved.address || prev.address,
        }));
      }
    },
    [customersList],
  );

  const handleOpenQuickCustomer = useCallback((initialQuery = "") => {
    setQuickCustomerSeedQuery(initialQuery);
    setQuickCustomerModalOpen(true);
  }, []);

  const handleQuickCustomerCreated = useCallback(
    (created: PosCustomer) => {
      setCustomersList((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
      setCustomerId(created.id);
      setCustomerName(created.name);
      setDeliveryDetails((prev) => ({
        ...prev,
        phone: created.phone_1 || prev.phone,
        address: created.address || prev.address,
      }));
      setQuickCustomerModalOpen(false);
      pushToast({
        variant: "success",
        title: `تم إضافة العميل "${created.name}" بنجاح`,
        description: "تم اختيار العميل تلقائياً في الفاتورة الحالية.",
      });
    },
    [pushToast],
  );

  useEffect(() => {
    void Promise.resolve().then(() => {
      void fetchProductsPage(1, false);
      void fetchQuickPickProducts();
      void fetchBrands();
      void fetchDigitalServices();
      void fetchShift();
      void fetchHeldInvoices();
      void fetchDrawerStatus();
      void fetchCustomersList();
      void fetchDeliveryAgents();
      focusBarcodeInput();
    });

    const interval = window.setInterval(() => {
      void fetchDrawerStatus();
    }, 30000);
    return () => window.clearInterval(interval);
  }, [
    fetchProductsPage,
    fetchQuickPickProducts,
    fetchBrands,
    fetchDigitalServices,
    fetchShift,
    fetchHeldInvoices,
    fetchDrawerStatus,
    fetchCustomersList,
    fetchDeliveryAgents,
    focusBarcodeInput,
  ]);

  // Combined catalog when server search results are active
  const hasServerSearch = catalogSearch.trim().length >= 2;
  const effectiveProducts = useMemo(() => {
    if (!hasServerSearch || serverSearchProducts.length === 0) return products;
    const seen = new Set(products.map((p) => p.id));
    return [...products, ...serverSearchProducts.filter((p) => !seen.has(p.id))];
  }, [hasServerSearch, products, serverSearchProducts]);

  const effectiveFamilies = useMemo(() => {
    if (!hasServerSearch || serverSearchFamilies.length === 0) return families;
    const seen = new Set(families.map((f) => f.id));
    return [...families, ...serverSearchFamilies.filter((f) => !seen.has(f.id))];
  }, [hasServerSearch, families, serverSearchFamilies]);

  const catalogProducts = useMemo(() => {
    const seen = new Set(effectiveProducts.map((product) => product.id));
    return [...effectiveProducts, ...quickPickProducts.filter((product) => !seen.has(product.id))];
  }, [effectiveProducts, quickPickProducts]);

  // O(1) Barcode Index + Product Lookup Map
  const barcodeIndex = useMemo(
    () => buildBarcodeIndex(catalogProducts, effectiveFamilies),
    [catalogProducts, effectiveFamilies],
  );

  // Category Pills derived from standalone products, families, plus Digital Services
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of effectiveProducts) {
      const cat = typeof p.category === "string" ? p.category : p.category?.name;
      if (cat && cat.trim()) set.add(cat.trim());
    }
    for (const f of effectiveFamilies) {
      const cat = f.category?.name;
      if (cat && cat.trim()) set.add(cat.trim());
    }
    return [POS_QUICK_PICK_CATEGORY, "الكل", DIGITAL_SERVICES_CATEGORY, ...Array.from(set)];
  }, [effectiveProducts, effectiveFamilies]);

  // Memoized Brand Filter Chips
  const brandFilterOptions = useMemo<BrandFilterOption[]>(() => {
    if (brands.length > 0) {
      return brands.map((b) => ({
        key: `id:${b.id}`,
        label: b.name,
        brandId: b.id,
        logoUrl: resolveMediaPreviewUrl(b.logo_url ?? null),
      }));
    }
    const uniqueNames = new Set<string>();
    for (const p of effectiveProducts) {
      if (p.brand && p.brand.trim()) uniqueNames.add(p.brand.trim());
    }
    for (const f of effectiveFamilies) {
      if (f.brand?.name && f.brand.name.trim()) uniqueNames.add(f.brand.name.trim());
    }
    return Array.from(uniqueNames).map((name) => ({
      key: `name:${name.toLowerCase()}`,
      label: name,
      brandId: null,
      logoUrl: null,
    }));
  }, [brands, effectiveProducts, effectiveFamilies]);

  const matchesBrandFilter = useCallback(
    (brandId: number | null | undefined, brandName: string | null | undefined): boolean => {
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
    },
    [selectedBrand, brandFilterOptions],
  );

  // Deferred Filtering & Grid Entries
  const filteredProducts = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (activeCategory === DIGITAL_SERVICES_CATEGORY && !q) return [];
    const source =
      !q && activeCategory === POS_QUICK_PICK_CATEGORY ? quickPickProducts : catalogProducts;
    return source.filter((p) => {
      const cat = typeof p.category === "string" ? p.category : p.category?.name || "عام";
      const matchesCategory =
        Boolean(q) ||
        activeCategory === "الكل" ||
        activeCategory === POS_QUICK_PICK_CATEGORY ||
        cat === activeCategory;
      const matchesBrand = matchesBrandFilter(p.brand_id, p.brand);
      if (!matchesCategory || !matchesBrand) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.barcode || "").toLowerCase().includes(q) ||
        Boolean(p.sku?.toLowerCase().includes(q)) ||
        Boolean(p.brand?.toLowerCase().includes(q)) ||
        Boolean(
          p.units?.some(
            (u) =>
              (u.barcode || "").toLowerCase().includes(q) ||
              Boolean(u.barcodes?.some((bc) => (bc.barcode || "").toLowerCase().includes(q))),
          ),
        )
      );
    });
  }, [catalogProducts, quickPickProducts, activeCategory, matchesBrandFilter, catalogSearch]);

  const filteredDigitalServices = useMemo(() => {
    const rawQ = catalogSearch.trim();
    const q = rawQ.toLowerCase();
    return digitalServices.filter((srv) => {
      if (!srv.is_active) return false;
      if (!q) return true;
      return (
        srv.name.toLowerCase().includes(q) ||
        srv.provider_name.toLowerCase().includes(q) ||
        Boolean(srv.code?.toLowerCase().includes(q)) ||
        Boolean(srv.wallet?.name?.toLowerCase().includes(q))
      );
    });
  }, [digitalServices, catalogSearch]);

  const filteredEWallets = useMemo(() => {
    const rawQ = catalogSearch.trim();
    const q = rawQ.toLowerCase();
    return digitalWallets.filter((w) => {
      if (!w.is_active) return false;
      if ((w.wallet_type ?? "machine") !== "ewallet") return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.provider_code.toLowerCase().includes(q) ||
        Boolean(w.account_number?.toLowerCase().includes(q))
      );
    });
  }, [digitalWallets, catalogSearch]);

  const gridEntries = useMemo<PosGridEntry[]>(() => {
    const rawSearch = catalogSearch.trim();
    if (activeCategory === DIGITAL_SERVICES_CATEGORY) {
      return [
        ...[...filteredEWallets]
          .sort((a, b) => compareArabicAlphabetical(a.name, b.name))
          .map((wallet) => ({
            kind: "digital_wallet" as const,
            key: `ewallet-${wallet.id}`,
            wallet,
          })),
        ...[...filteredDigitalServices]
          .sort((a, b) => compareArabicAlphabetical(a.name, b.name))
          .map((srv) => ({
            kind: "digital_service" as const,
            key: `digital-${srv.id}`,
            service: srv,
          })),
      ];
    }

    if (!rawSearch && activeCategory === POS_QUICK_PICK_CATEGORY) {
      return [...filteredProducts]
        .sort((a, b) => compareArabicAlphabetical(a.name, b.name))
        .map((product) => ({
          kind: "product" as const,
          key: `product-${product.id}`,
          product,
        }));
    }

    const familyById = new Map<number, PosProductFamily>();
    for (const f of effectiveFamilies) {
      if (f && f.id !== undefined && Array.isArray(f.members) && f.members.length > 0) {
        familyById.set(Number(f.id), f);
      }
    }

    const seenFamilyIds = new Set<number>();
    const entries: PosGridEntry[] = [];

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

    const q = catalogSearch.trim().toLowerCase();
    for (const family of familyById.values()) {
      if (seenFamilyIds.has(family.id)) continue;
      const catName = family.category?.name || "عام";
      const matchesCat = Boolean(q) || activeCategory === "الكل" || catName === activeCategory;
      const matchesBr = matchesBrandFilter(family.brand_id ?? family.brand?.id, family.brand?.name);
      if (!matchesCat || !matchesBr) continue;
      const matchesQ =
        q === "" ||
        family.name.toLowerCase().includes(q) ||
        Boolean(family.brand?.name?.toLowerCase().includes(q)) ||
        family.members.some(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            (m.barcode || "").toLowerCase().includes(q) ||
            Boolean(
              m.units?.some(
                (u) =>
                  (u.barcode || "").toLowerCase().includes(q) ||
                  Boolean(u.barcodes?.some((bc) => (bc.barcode || "").toLowerCase().includes(q))),
              ),
            ),
        );
      if (matchesQ) {
        seenFamilyIds.add(family.id);
        entries.push({ kind: "family", key: `family-${family.id}`, family });
      }
    }

    // Sort all displayed products & product families alphabetically (أ-ي / A-Z)
    entries.sort((a, b) => {
      const nameA = a.kind === "product" ? a.product.name : a.kind === "family" ? a.family.name : "";
      const nameB = b.kind === "product" ? b.product.name : b.kind === "family" ? b.family.name : "";
      return compareArabicAlphabetical(nameA, nameB);
    });

    // Also surface matching e-wallets & digital services when searching in "الكل"
    if ((activeCategory === "الكل" || activeCategory === POS_QUICK_PICK_CATEGORY) && selectedBrand === "all" && q !== "") {
      for (const wallet of [...filteredEWallets].sort((a, b) => compareArabicAlphabetical(a.name, b.name))) {
        entries.push({
          kind: "digital_wallet",
          key: `ewallet-${wallet.id}`,
          wallet,
        });
      }
      for (const srv of [...filteredDigitalServices].sort((a, b) => compareArabicAlphabetical(a.name, b.name))) {
        entries.push({
          kind: "digital_service",
          key: `digital-${srv.id}`,
          service: srv,
        });
      }
    }

    return entries;
  }, [
    filteredProducts,
    filteredEWallets,
    filteredDigitalServices,
    effectiveFamilies,
    activeCategory,
    catalogSearch,
    selectedBrand,
    matchesBrandFilter,
  ]);

  // Debounced Server Search Fallback (when query >= 2 chars & local results empty or catalog paginated)
  useEffect(() => {
    const term = catalogSearch.trim();
    if (term.length < 2 || activeCategory === DIGITAL_SERVICES_CATEGORY) {
      return;
    }

    const shouldQueryServer = catalogPage < catalogLastPage || gridEntries.length === 0;
    if (!shouldQueryServer) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearchingServer(true);
      try {
        const res = await fetch(
          `${API_BASE}/products?pos_compact=1&per_page=60&group_by_family=1&search=${encodeURIComponent(term)}`,
          { headers: getAuthHeaders(), signal: controller.signal },
        );
        if (!res.ok) return;
        const data = await res.json();
        const rawList = Array.isArray(data?.data?.data)
          ? data.data.data
          : Array.isArray(data?.data)
            ? data.data
            : [];
        const rawFamilies = Array.isArray(data?.data?.families)
          ? data.data.families
          : Array.isArray(data?.families)
            ? data.families
            : [];
        setServerSearchProducts(rawList.map(normalizeApiProduct));
        setServerSearchFamilies(rawFamilies as PosProductFamily[]);
      } catch (err: unknown) {
        if (!(err instanceof Error && err.name === "AbortError")) {
          setServerSearchProducts([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearchingServer(false);
        }
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [catalogSearch, activeCategory, catalogPage, catalogLastPage, gridEntries.length]);

  const [prevCustomerId, setPrevCustomerId] = useState(customerId);
  if (prevCustomerId !== customerId) {
    setPrevCustomerId(customerId);
    setCustomerLoyalty(null);
    setRedeemedPoints(0);
    setLoyaltyDiscount(0);
  }

  // Fetch Customer Loyalty Balance
  useEffect(() => {
    if (!customerId) return;
    const controller = new AbortController();
    fetch(`${API_BASE}/loyalty/balance/${customerId}`, {
      headers: getAuthHeaders(),
      signal: controller.signal,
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
    return () => controller.abort();
  }, [customerId]);

  const productItemsCount = cart.filter(
    (i) => i.item_type !== "digital_service" && i.product_id !== null,
  ).length;
  const [prevProductItemsCount, setPrevProductItemsCount] = useState(productItemsCount);
  if (prevProductItemsCount !== productItemsCount) {
    setPrevProductItemsCount(productItemsCount);
    if (productItemsCount === 0) {
      setAppliedPromotions([]);
      setPromoDiscount(0);
    }
  }

  // Evaluate Auto Promotions with AbortController (physical product items only)
  useEffect(() => {
    const productItems = cart.filter((i) => i.item_type !== "digital_service" && i.product_id !== null);
    if (productItems.length === 0) {
      return;
    }

    const controller = new AbortController();
    const currentSubtotal = productItems.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/promotions/evaluate`, {
          method: "POST",
          headers: getAuthHeaders(),
          signal: controller.signal,
          body: JSON.stringify({
            items: productItems.map((i) => ({
              product_id: i.product_id,
              quantity: i.quantity,
              unit_price: i.unit_price,
            })),
            subtotal: currentSubtotal,
          }),
        });
        const data = await res.json();
        if (!controller.signal.aborted && data.success) {
          setAppliedPromotions(data.applied_promotions || []);
          setPromoDiscount(data.total_discount || 0);
        }
      } catch {
        // ignore abort / network error
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [cart]);

  // Apply Restored Suspended Payload
  const applyRestoredPayload = useCallback(
    (parsed: Partial<PosHeldInvoice> | null | undefined) => {
      if (!parsed) return false;
      const rawItems = parseSuspendedItems(parsed);
      if (rawItems.length === 0) return false;
      const items: PosCartItem[] = rawItems.map((i: PosSuspendedLineItem, idx: number) => {
        if (i.item_type === "digital_service" || i.digital_service_id) {
          const serviceAmount = Number(i.service_amount ?? 0);
          const serviceFee = Number(i.service_fee ?? 0);
          const unitPrice = Number(i.price ?? i.unit_price ?? serviceAmount + serviceFee) || 0;
          const discountAmt = Number(i.discount_amount) || 0;
          const serviceId = Number(i.digital_service_id || 0);
          const customerIdStr = String(i.customer_identifier || "");
          return {
            cart_key: `digital::${serviceId}::${customerIdStr}::${idx}`,
            item_type: "digital_service",
            product_id: null,
            product_unit_id: null,
            digital_service_id: serviceId,
            digital_wallet_id: i.digital_wallet_id ? Number(i.digital_wallet_id) : null,
            customer_identifier: customerIdStr,
            customer_name: i.customer_name || "",
            service_amount: serviceAmount,
            service_fee: serviceFee,
            name: i.product_name || i.name || "خدمة رقمية",
            barcode: i.barcode || "",
            unit_price: unitPrice,
            original_price: unitPrice,
            quantity: 1,
            unit: "خدمة",
            conversion_factor: 1,
            discount_amount: discountAmt,
            subtotal: Math.max(0, Number((unitPrice - discountAmt).toFixed(2))),
            image_url: null,
            available_units: [],
          };
        }

        const qty = Number(i.quantity ?? i.qty) || 1;
        const unitPrice = Number(i.price ?? i.unit_price) || 0;
        const pid = Number(i.product_id || i.id);
        const matchedProduct = barcodeIndex.productById.get(pid);
        const unitName = String(i.unit_name || i.unit || matchedProduct?.unit || "قطعة");
        const matchedUnit = matchedProduct?.units?.find(
          (u) => (i.product_unit_id && u.id === Number(i.product_unit_id)) || u.name === unitName,
        );
        const unitKey = matchedUnit ? getUnitKey(matchedUnit) : String(i.product_unit_id ?? unitName);
        return {
          cart_key: `${pid}::${unitKey}`,
          item_type: "product",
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
    },
    [barcodeIndex.productById],
  );

  // Restore suspended invoice OR persisted localStorage cart on mount
  useEffect(() => {
    let active = true;

    const restore = async () => {
      let hasStoredRestore = false;
      try {
        hasStoredRestore = Boolean(window.localStorage.getItem("restored_suspended_invoice"));
      } catch {
        // ignore
      }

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
            const list: PosHeldInvoice[] = Array.isArray(data?.data)
              ? data.data
              : data?.data?.data ?? [];
            const matched = list.find((item) => String(item.id) === String(restoreIdParam));
            if (active && matched && applyRestoredPayload(matched)) {
              await fetch(`${API_BASE}/sales/suspended/${matched.id}`, {
                method: "DELETE",
                headers: getAuthHeaders(),
              }).catch(() => {});
              await fetchHeldInvoices();
              window.localStorage.removeItem("restored_suspended_invoice");
              return;
            }
          } catch {
            // ignore
          }
        }

        try {
          const restored = window.localStorage.getItem("restored_suspended_invoice");
          if (active && restored) {
            const parsed = JSON.parse(restored);
            if (applyRestoredPayload(parsed) && parsed?.id) {
              await fetch(`${API_BASE}/sales/suspended/${parsed.id}`, {
                method: "DELETE",
                headers: getAuthHeaders(),
              }).catch(() => {});
              await fetchHeldInvoices();
            }
            window.localStorage.removeItem("restored_suspended_invoice");
            return;
          }
        } catch {
          // ignore
        }

        // Otherwise hydrate saved active cart from localStorage
        if (active) {
          const persisted = readPersistedPosState(cartStorageKey);
          if (persisted && persisted.cart.length > 0) {
            setCart(persisted.cart);
            setCustomerId(persisted.customerId);
            setCustomerName(persisted.customerName);
            setInvoiceType(persisted.invoiceType);
            setManualDiscount(persisted.manualDiscount);
          }
        }
      } finally {
        if (active) {
          hasHydratedCartRef.current = true;
          setIsRestoringSuspended(false);
        }
      }
    };

    void restore();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoreIdParam, cartStorageKey]);

  // Persist active cart safely to localStorage
  useEffect(() => {
    if (!hasHydratedCartRef.current) return;
    if (cart.length === 0 && manualDiscount === 0 && !customerId) {
      clearPersistedPosState(cartStorageKey);
      return;
    }
    writePersistedPosState(cartStorageKey, {
      cart,
      customerId,
      customerName,
      invoiceType,
      manualDiscount,
      savedAt: Date.now(),
    });
  }, [cart, customerId, customerName, invoiceType, manualDiscount, cartStorageKey]);

  // Calculations (digital services are pass-through untaxed; product items follow tenant VAT rules)
  const {
    reservedWalletAmounts,
    productSubtotal,
    digitalSubtotal,
    subtotal,
    totalDiscount,
    productDiscount,
    remainingDiscount,
    taxableBase,
    taxBreakdown,
    taxAmount,
    digitalNet,
    effectiveDeliveryFee,
    totalAmount,
    totalItemsCount,
  } = usePosTotals({
    cart,
    manualDiscount,
    couponDiscount,
    loyaltyDiscount,
    promoDiscount,
    invoiceType,
    deliveryFee: deliveryDetails.fee,
    vatMode,
    calcTax,
  });

  // Add to cart (unit-aware + stock-capped)
  const addToCart = useCallback(
    (
      product: PosProduct,
      customQty = 1,
      isScale = false,
      explicitUnit?: PosProductUnit,
    ): boolean => {
      const selectedKey = selectedUnitKeyByProduct[product.id];
      const unit =
        explicitUnit ??
        (selectedKey ? product.units?.find((u) => getUnitKey(u) === selectedKey) : undefined) ??
        getDefaultUnit(product);
      const unitStock = getUnitAvailableStock(product, unit);
      if (unitStock <= 0) {
        playPosScanError();
        pushToast({
          variant: "error",
          title: `الصنف (${product.name}) غير متوفر في المخزن`,
          description: "لا يمكن إضافة صنف نافد إلى الفاتورة.",
        });
        return false;
      }
      const unitKey = getUnitKey(unit);
      const cartKey = `${product.id}::${unitKey}`;
      const price = getUnitPrice(product, unit, invoiceType);
      const unitImage = resolveUnitImage(product, unit);

      const existingItem = cart.find((i) => i.cart_key === cartKey);
      const existingBaseQty = cart
        .filter((i) => i.product_id === product.id && i.item_type !== "digital_service")
        .reduce((sum, i) => sum + i.quantity * (i.conversion_factor || 1), 0);
      const addedBaseQty = customQty * Number(unit.factor || 1);
      const maxBaseStock = Number(product.stock ?? product.stock_quantity ?? unitStock * Number(unit.factor || 1));
      if (Number.isFinite(maxBaseStock) && existingBaseQty + addedBaseQty > maxBaseStock + 0.001) {
        playPosScanError();
        pushToast({
          variant: "warning",
          title: `الكمية المطلوبة تتجاوز المتاح لـ (${product.name})`,
          description: `المتاح في المخزن: ${unitStock} ${unit.name || product.unit || "قطعة"}.`,
        });
        return false;
      }

      setCart((prev) => {
        const existing = existingItem ?? prev.find((i) => i.cart_key === cartKey);
        if (existing) {
          const newQty = Number((existing.quantity + customQty).toFixed(3));
          return upsertCartItemFront(prev, {
            ...existing,
            quantity: newQty,
            subtotal: Math.max(0, Number((newQty * existing.unit_price - existing.discount_amount).toFixed(2))),
          });
        }
        return upsertCartItemFront(prev, {
          cart_key: cartKey,
          item_type: "product",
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
          subtotal: Number((customQty * price).toFixed(2)),
          is_scale: isScale,
          image_url: unitImage,
          available_units: product.units && product.units.length > 0 ? product.units : [unit],
        });
      });
      return true;
    },
    [cart, invoiceType, pushToast, selectedUnitKeyByProduct],
  );

  const addDigitalServiceToCart = useCallback(
    ({
      service,
      walletId,
      customerIdentifier,
      customerName: srvCustomerName,
      serviceAmount,
      customerPaid,
      customerFee,
    }: DigitalServiceCartAddition) => {
      const fee = Number(customerFee ?? Math.max(0, customerPaid - serviceAmount));
      const totalLine = Number((customerPaid ?? serviceAmount + fee).toFixed(2));
      const cleanId = customerIdentifier.trim();
      const cartKey = `digital::${service.id}::${cleanId || "quick"}::${Date.now()}`;
      const displayName =
        srvCustomerName && !service.name.includes(srvCustomerName)
          ? `${service.name} — ${srvCustomerName}`
          : service.name;

      setCart((prev) =>
        upsertCartItemFront(prev, {
          cart_key: cartKey,
          item_type: "digital_service",
          product_id: null,
          product_unit_id: null,
          digital_service_id: service.id,
          digital_wallet_id: walletId ?? service.wallet_id,
          customer_identifier: cleanId,
          customer_name: srvCustomerName,
          service_amount: serviceAmount,
          service_fee: fee,
          name: displayName,
          barcode: service.code || "",
          unit_price: totalLine,
          original_price: totalLine,
          quantity: 1,
          unit: "خدمة",
          conversion_factor: 1,
          discount_amount: 0,
          subtotal: totalLine,
          image_url: null,
          available_units: [],
        }),
      );

      setActiveDigitalService(null);
      pushToast({
        variant: "success",
        title: `تمت إضافة (${displayName})`,
        description: `${cleanId ? `رقم: ${cleanId} • ` : ""}${totalLine.toFixed(2)} ${currencySymbol}`,
      });
      focusBarcodeInput();
    },
    [currencySymbol, focusBarcodeInput, pushToast],
  );

  const handleEWalletTransferSuccess = useCallback(
    ({
      wallet: updatedWallet,
      walletName,
      direction,
      amount,
      fee,
      cashAmount,
      customerCreditAmount = 0,
      customerName,
      customerNewBalance = null,
      transactionRef,
      customerIdentifier,
      notes = null,
      createdAt,
      shouldPrintReceipt = false,
    }: EWalletTransferSuccessPayload) => {
      if (updatedWallet?.id) {
        setDigitalWallets((prev) =>
          prev.map((w) => (w.id === updatedWallet.id ? { ...w, ...updatedWallet } : w)),
        );
      }
      setActiveEWalletTransfer(null);
      void fetchDigitalServices();
      void fetchDrawerStatus();
      const resolvedWalletName = updatedWallet?.name ?? walletName ?? "المحفظة";
      const receiptSnapshot: EWalletReceiptSnapshot = {
        wallet_name: resolvedWalletName,
        direction,
        amount,
        fee,
        cash_amount: cashAmount,
        customer_credit_amount: customerCreditAmount,
        customer_name: customerName ?? null,
        customer_new_balance: customerNewBalance,
        customer_identifier: customerIdentifier || undefined,
        transaction_ref: transactionRef,
        notes,
        cashier_name:
          currentShift?.cashier?.name || currentShift?.cashier_name || undefined,
        created_at: createdAt ?? new Date().toISOString(),
      };
      setCompletedEWalletReceipt(receiptSnapshot);
      if (shouldPrintReceipt) {
        triggerPrintEWalletReceipt(receiptSnapshot);
      }
      const actionLabel = direction === "in" ? "سحب / استقبال" : "إيداع / تحويل";
      const cashLabel = direction === "in" ? "صرف للعميل" : "تحصيل من العميل";
      const settlementParts: string[] = [];
      if (direction === "in" && customerCreditAmount > 0) {
        if (cashAmount > 0) {
          settlementParts.push(`صرف كاش: ${cashAmount.toFixed(2)} ${currencySymbol}`);
        }
        settlementParts.push(
          `لحساب ${customerName || "العميل"}: ${customerCreditAmount.toFixed(2)} ${currencySymbol}`,
        );
      } else {
        settlementParts.push(`${cashLabel}: ${cashAmount.toFixed(2)} ${currencySymbol}`);
      }
      pushToast(
        {
          variant: "success",
          title: `تم تسجيل ${actionLabel} (${resolvedWalletName})`,
          description: `${settlementParts.join(" • ")} • المبلغ: ${amount.toFixed(2)} • ربح: +${fee.toFixed(2)}${customerIdentifier ? ` • رقم: ${customerIdentifier}` : ""}${transactionRef ? ` • مرجع: ${transactionRef}` : ""}`,
          actionLabel: "طباعة إيصال",
          onAction: () => triggerPrintEWalletReceipt(receiptSnapshot),
        },
        10000,
      );
      focusBarcodeInput();
    },
    [
      currencySymbol,
      currentShift?.cashier?.name,
      currentShift?.cashier_name,
      fetchDigitalServices,
      fetchDrawerStatus,
      focusBarcodeInput,
      pushToast,
      triggerPrintEWalletReceipt,
    ],
  );

  const handleCardAdd = useCallback(
    (product: PosProduct, unit: PosProductUnit) => {
      addToCart(product, 1, false, unit);
    },
    [addToCart],
  );

  const handleSelectUnit = useCallback((productId: number, unitKey: string) => {
    setSelectedUnitKeyByProduct((prev) => ({
      ...prev,
      [productId]: unitKey,
    }));
  }, []);

  const handlePreviewProduct = useCallback((product: PosProduct, unitKey: string) => {
    setPreviewProduct(product);
    setPreviewUnitKey(unitKey);
  }, []);

  // Switch Invoice Type (retail / wholesale / delivery) & reprice active cart
  const handleChangeInvoiceType = useCallback(
    (nextType: PosInvoiceType) => {
      setInvoiceType(nextType);
      setCart((prev) =>
        prev.length > 0 ? repriceCartItems(prev, nextType, barcodeIndex.productById) : prev,
      );
      if (nextType === "delivery") {
        if (deliveryAgents.length === 0) {
          void fetchDeliveryAgents();
        }
        if (customerId) {
          const selected = customersList.find((c) => c.id === customerId);
          if (selected) {
            setDeliveryDetails((prev) => ({
              ...prev,
              phone: prev.phone || selected.phone_1 || "",
              address: prev.address || selected.address || "",
            }));
          }
        }
      }
    },
    [barcodeIndex.productById, customerId, customersList, deliveryAgents.length, fetchDeliveryAgents],
  );

  // Switch unit directly inside cart row
  const switchCartItemUnit = useCallback(
    (cartKey: string, nextUnitKey: string) => {
      setCart((prev) => {
        const current = prev.find((i) => i.cart_key === cartKey);
        if (!current || current.product_id === null) return prev;
        const prod = barcodeIndex.productById.get(current.product_id);
        const candidates = prod?.units?.length ? prod.units : current.available_units ?? [];
        const nextUnit = candidates.find((u) => getUnitKey(u) === nextUnitKey);
        if (!nextUnit) return prev;

        const targetKey = `${current.product_id}::${getUnitKey(nextUnit)}`;
        if (targetKey === cartKey) return prev;

        const nextPrice = prod
          ? getUnitPrice(prod, nextUnit, resolveCartLinePriceMode(current, invoiceType))
          : Number(nextUnit.selling_price ?? current.unit_price);
        const nextImage = prod
          ? resolveUnitImage(prod, nextUnit)
          : resolveMediaPreviewUrl(nextUnit.thumbnail_url || nextUnit.image_url) || current.image_url;

        const existingTarget = prev.find((i) => i.cart_key === targetKey);
        if (existingTarget) {
          const mergedQty = existingTarget.quantity + current.quantity;
          return prev
            .filter((i) => i.cart_key !== cartKey)
            .map((i) =>
              i.cart_key === targetKey
                ? {
                    ...i,
                    quantity: mergedQty,
                    subtotal: Math.max(0, Number((mergedQty * i.unit_price - i.discount_amount).toFixed(2))),
                  }
                : i,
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
                price_overridden: false,
                image_url: nextImage,
                subtotal: Math.max(0, Number((i.quantity * nextPrice - i.discount_amount).toFixed(2))),
              }
            : i,
        );
      });
    },
    [barcodeIndex.productById, invoiceType],
  );

  const updateQuantity = useCallback(
    (cartKey: string, delta: number) => {
      setCart((prev) => {
        const target = prev.find((i) => i.cart_key === cartKey);
        if (!target) return prev;
        const newQty = Number((target.quantity + delta).toFixed(3));
        if (newQty <= 0) return prev.filter((i) => i.cart_key !== cartKey);
        if (delta > 0 && target.product_id !== null && target.item_type !== "digital_service") {
          const prod = barcodeIndex.productById.get(target.product_id);
          if (prod) {
            const maxBaseStock = Number(prod.stock ?? prod.stock_quantity ?? Infinity);
            const otherBaseQty = prev
              .filter((i) => i.product_id === target.product_id && i.cart_key !== cartKey)
              .reduce((s, i) => s + i.quantity * (i.conversion_factor || 1), 0);
            const nextBaseQty = otherBaseQty + newQty * (target.conversion_factor || 1);
            if (Number.isFinite(maxBaseStock) && nextBaseQty > maxBaseStock + 0.001) {
              pushToast({
                variant: "warning",
                title: `وصلت للحد الأقصى المتاح من (${target.name})`,
              });
              return prev;
            }
          }
        }
        return prev.map((item) =>
          item.cart_key === cartKey
            ? {
                ...item,
                quantity: newQty,
                subtotal: Math.max(0, Number((newQty * item.unit_price - item.discount_amount).toFixed(2))),
              }
            : item,
        );
      });
    },
    [barcodeIndex.productById, pushToast],
  );

  const setQuantityDirect = useCallback(
    (cartKey: string, nextQty: number) => {
      if (!Number.isFinite(nextQty) || nextQty <= 0) return;
      setCart((prev) => {
        const target = prev.find((i) => i.cart_key === cartKey);
        if (!target) return prev;
        let clampedQty = nextQty;
        if (target.product_id !== null && target.item_type !== "digital_service") {
          const prod = barcodeIndex.productById.get(target.product_id);
          if (prod) {
            const maxBaseStock = Number(prod.stock ?? prod.stock_quantity ?? Infinity);
            const otherBaseQty = prev
              .filter((i) => i.product_id === target.product_id && i.cart_key !== cartKey)
              .reduce((s, i) => s + i.quantity * (i.conversion_factor || 1), 0);
            const factor = Math.max(0.0001, target.conversion_factor || 1);
            const maxAllowedForLine = Math.max(0, Number(((maxBaseStock - otherBaseQty) / factor).toFixed(3)));
            if (Number.isFinite(maxBaseStock) && nextQty > maxAllowedForLine + 0.001) {
              clampedQty = maxAllowedForLine > 0 ? maxAllowedForLine : target.quantity;
              pushToast({
                variant: "warning",
                title: `تم ضبط الكمية للحد المتاح من (${target.name})`,
                description: `أقصى كمية متوفرة: ${clampedQty} ${target.unit}`,
              });
            }
          }
        }
        return prev.map((item) =>
          item.cart_key === cartKey
            ? {
                ...item,
                quantity: clampedQty,
                subtotal: Math.max(0, Number((clampedQty * item.unit_price - item.discount_amount).toFixed(2))),
              }
            : item,
        );
      });
    },
    [barcodeIndex.productById, pushToast],
  );

  const removeFromCart = useCallback((cartKey: string) => {
    setCart((prev) => prev.filter((item) => item.cart_key !== cartKey));
  }, []);

  const changeCartItemPrice = useCallback((cartKey: string, price: number) => {
    setCart((prev) =>
      prev.map((item) => (item.cart_key === cartKey ? applyCartItemUnitPrice(item, price) : item)),
    );
  }, []);

  const toggleCartItemWholesale = useCallback(
    (cartKey: string) => {
      setCart((prev) => {
        const next = prev.map((item) => {
          if (item.cart_key !== cartKey) return item;
          const nextMode: PosInvoiceType =
            resolveCartLinePriceMode(item, invoiceType) === "wholesale" ? "retail" : "wholesale";
          return {
            ...item,
            line_price_mode: nextMode,
            price_overridden: false,
          };
        });
        return repriceCartItems(next, invoiceType, barcodeIndex.productById);
      });
    },
    [barcodeIndex.productById, invoiceType],
  );

  // Backend Barcode Fallback Lookup
  const lookupBarcodeFromApi = useCallback(async (rawCode: string) => {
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

      const resolvedProduct = normalizeApiProduct({
        ...item,
        barcode: item.matched_barcode || item.barcode || "",
      });

      const matchedUnitFromApi: PosProductUnit | undefined = item.matched_unit
        ? {
            id: item.matched_unit.id ?? null,
            product_id: item.id,
            name: String(item.matched_unit.name || item.unit || "قطعة"),
            unit_type: item.matched_unit.unit_type || "base",
            factor: Math.max(0.0001, Number(item.matched_unit.factor ?? item.conversion_factor ?? 1)),
            barcode: item.matched_barcode || item.matched_unit.barcode || item.barcode || null,
            is_default_sale: false,
            selling_price: Number(item.matched_unit.selling_price ?? resolvedProduct.sale_price),
            price: Number(item.matched_unit.selling_price ?? resolvedProduct.sale_price),
            wholesale_price:
              item.matched_unit.wholesale_price !== undefined &&
              item.matched_unit.wholesale_price !== null
                ? Number(item.matched_unit.wholesale_price)
                : resolvedProduct.wholesale_price ?? null,
            image_url: item.matched_unit.image_url || item.image_url || null,
            thumbnail_url: item.matched_unit.image_url || item.image_url || null,
            available_stock: Number(
              (
                (resolvedProduct.stock ?? 0) /
                Math.max(0.0001, Number(item.matched_unit.factor ?? item.conversion_factor ?? 1))
              ).toFixed(2),
            ),
          }
        : undefined;

      const units = resolvedProduct.units ?? [];
      const matchedUnit =
        (item.product_unit_id ? units.find((u) => u.id === Number(item.product_unit_id)) : undefined) ??
        matchedUnitFromApi ??
        getDefaultUnit(resolvedProduct);

      const isScale =
        Boolean(item.is_scale_item) &&
        trimmed.length === 13 &&
        (trimmed.startsWith("20") || trimmed.startsWith("21") || trimmed.startsWith("99"));
      const scaleQty = isScale ? parseInt(trimmed.substring(6, 11), 10) / 1000 || 1 : 1;

      return {
        product: resolvedProduct,
        unit: matchedUnit,
        qty: scaleQty,
        isScale,
      };
    } catch {
      return null;
    }
  }, []);

  const failBarcodeScan = useCallback(
    (title: string, description: string) => {
      playPosScanError();
      pushToast({
        variant: "error",
        title,
        description,
      });
      setSearchQuery("");
      focusBarcodeInput();
    },
    [focusBarcodeInput, pushToast],
  );

  const tryAddScannedProduct = useCallback(
    (product: PosProduct, qty: number, isScale: boolean, unit: PosProductUnit) => {
      if (getUnitAvailableStock(product, unit) <= 0) {
        failBarcodeScan(
          `الصنف (${product.name}) غير متوفر في المخزن`,
          "تم تفريغ خانة الباركود لمسح الصنف التالي.",
        );
        return false;
      }
      const added = addToCart(product, qty, isScale, unit);
      if (!added) {
        failBarcodeScan(
          `الصنف (${product.name}) غير متوفر في المخزن`,
          "تم تفريغ خانة الباركود لمسح الصنف التالي.",
        );
        return false;
      }
      setSearchQuery("");
      focusBarcodeInput();
      return true;
    },
    [addToCart, failBarcodeScan, focusBarcodeInput],
  );

  // Barcode Submit
  const handleBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      pushToast({
        variant: "info",
        title: "أدخل اسم صنف أو باركود",
        description: "امسح الباركود أو اكتب اسم الصنف ثم اضغط Enter.",
      });
      focusBarcodeInput();
      return;
    }

    const exactLocal = lookupBarcodeInIndex(trimmed, barcodeIndex, effectiveProducts, {
      allowPartialFallback: false,
    });
    if (exactLocal) {
      tryAddScannedProduct(exactLocal.product, exactLocal.qty, exactLocal.isScale, exactLocal.unit);
      return;
    }

    setIsBarcodeLookupLoading(true);
    try {
      const apiMatch = await lookupBarcodeFromApi(trimmed);
      if (apiMatch) {
        tryAddScannedProduct(apiMatch.product, apiMatch.qty, apiMatch.isScale, apiMatch.unit);
        return;
      }
    } finally {
      setIsBarcodeLookupLoading(false);
    }

    if (!looksLikeBarcodeQuery(trimmed)) {
      const partialLocal = lookupBarcodeInIndex(trimmed, barcodeIndex, effectiveProducts, {
        allowPartialFallback: true,
      });
      if (partialLocal) {
        tryAddScannedProduct(partialLocal.product, partialLocal.qty, partialLocal.isScale, partialLocal.unit);
        return;
      }
    }

    failBarcodeScan(
      `لم يتم العثور على الصنف (${trimmed})`,
      "تم تفريغ خانة الباركود لمسح الصنف التالي.",
    );
  };

  // Mobile Camera Barcode Scan Handler
  const handleCameraBarcodeScan = useCallback(
    async (rawCode: string): Promise<CameraScanFeedback | null> => {
      const trimmed = rawCode.trim();
      if (!trimmed) return null;

      let match = lookupBarcodeInIndex(trimmed, barcodeIndex, effectiveProducts, {
        allowPartialFallback: false,
      });

      if (!match) {
        match = await lookupBarcodeFromApi(trimmed);
      }

      if (!match) {
        return {
          type: "error",
          code: trimmed,
          message: `لم يتم العثور على صنف بالباركود (${trimmed})`,
          timestamp: Date.now(),
        };
      }

      const { product, qty, isScale, unit } = match;
      const unitKey = getUnitKey(unit);
      const cartKey = `${product.id}::${unitKey}`;
      const existed = cart.some((item) => item.cart_key === cartKey);

      const added = addToCart(product, qty, isScale, unit);
      if (!added) {
        return {
          type: "error",
          code: trimmed,
          message: `المخزون غير كافٍ للصنف (${product.name})`,
          timestamp: Date.now(),
        };
      }

      const unitLabel = unit.name || product.unit || "قطعة";
      return {
        type: existed ? "updated" : "added",
        code: trimmed,
        message: existed
          ? `تمت زيادة كمية ${product.name} (+${qty} ${unitLabel})`
          : `تمت إضافة ${product.name} (${qty} ${unitLabel})`,
        timestamp: Date.now(),
      };
    },
    [addToCart, barcodeIndex, cart, effectiveProducts, lookupBarcodeFromApi],
  );

  // Hold Invoice (F9)
  const handleHoldInvoice = useCallback(async () => {
    if (holdInFlightRef.current) return;
    if (cart.length === 0) {
      pushToast({
        variant: "warning",
        title: "السلة فارغة",
        description: "لا يمكن تعليق فاتورة بدون أصناف.",
      });
      return;
    }

    holdInFlightRef.current = true;
    try {
      const normalizedItems = cart.map((i) => ({
        item_type: i.item_type ?? "product",
        product_id: i.product_id,
        product_unit_id: i.product_unit_id ?? null,
        digital_service_id: i.digital_service_id ?? null,
        digital_wallet_id: i.digital_wallet_id ?? null,
        customer_identifier: i.customer_identifier ?? null,
        customer_name: i.customer_name ?? null,
        service_amount: i.service_amount ?? null,
        service_fee: i.service_fee ?? null,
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
      const res = await fetch(`${API_BASE}/sales/suspended`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          customer_id: customerId,
          customer_name: customerName,
          client_name: customerName,
          total_amount: totalAmount,
          hold_reason: holdNote,
          reference_note: holdNote,
          items: normalizedItems,
          items_data: normalizedItems,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || (data?.status && data.status !== "success")) {
        pushToast({
          variant: "error",
          title: "تعذر حفظ الفاتورة المعلقة",
          description: data?.message,
        });
        return;
      }

      setCart([]);
      setManualDiscount(0);
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponError("");
      setAppliedPromotions([]);
      setPromoDiscount(0);
      setRedeemedPoints(0);
      setLoyaltyDiscount(0);
      clearPersistedPosState(cartStorageKey);
      await fetchHeldInvoices();
      pushToast({
        variant: "success",
        title: "تم تعليق الفاتورة بنجاح",
        description: "يمكنك استرجاعها من زر المعلقة (F9).",
      });
      focusBarcodeInput();
    } catch {
      pushToast({
        variant: "error",
        title: "تعذر حفظ الفاتورة المعلقة",
      });
    } finally {
      holdInFlightRef.current = false;
    }
  }, [
    cart,
    customerId,
    customerName,
    totalAmount,
    cartStorageKey,
    fetchHeldInvoices,
    pushToast,
    focusBarcodeInput,
  ]);

  // Open Payment Modal Helper
  const openPaymentWithMethod = useCallback(
    (method: PosPaymentMethod) => {
      if (cart.length === 0 || isRestoringSuspended) return;
      setPaymentMethod(method);
      if (method === "split") {
        setSplitCashAmount("");
        setSplitCardAmount(totalAmount.toFixed(2));
      } else if (method === "credit") {
        setPaidAmount("0");
      } else {
        setPaidAmount(totalAmount.toFixed(2));
      }
      setPaymentModalOpen(true);
    },
    [cart.length, isRestoringSuspended, totalAmount],
  );

  // Restore Held Invoice
  const restoreHeld = async (held: PosHeldInvoice) => {
    if (restoreInFlightRef.current) return;
    restoreInFlightRef.current = true;
    try {
      if (!applyRestoredPayload(held)) {
        pushToast({
          variant: "warning",
          title: "الفاتورة المعلقة لا تحتوي على أصناف صالحة",
        });
        return;
      }
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponError("");
      setHeldInvoicesModalOpen(false);
      window.localStorage.removeItem("restored_suspended_invoice");
      if (held?.id) {
        await fetch(`${API_BASE}/sales/suspended/${held.id}`, {
          method: "DELETE",
          headers: getAuthHeaders(),
        }).catch(() => {});
        await fetchHeldInvoices();
      }
      pushToast({
        variant: "success",
        title: "تم استرجاع الفاتورة المعلقة",
      });
      focusBarcodeInput();
    } finally {
      restoreInFlightRef.current = false;
    }
  };

  // Coupons & Loyalty
  const handleApplyCoupon = async () => {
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
        body: JSON.stringify({ code: couponCodeInput.trim(), subtotal }),
      });
      const data = await res.json();
      if (data.success && data.valid) {
        setAppliedCoupon(data);
        setCouponDiscount(Number(data.discount) || 0);
        setCouponCodeInput("");
        pushToast({
          variant: "success",
          title: `تم تطبيق الكوبون ${data.code}`,
        });
      } else {
        setCouponError(data.message || "الكوبون غير صالح للاستخدام");
      }
    } catch {
      setCouponError("تعذر التحقق من صلاحية الكوبون");
    } finally {
      setCouponValidating(false);
    }
  };

  const handleRedeemPoints = (pointsToRedeem: number) => {
    if (!customerLoyalty || pointsToRedeem <= 0) return;
    if (pointsToRedeem > customerLoyalty.points) {
      pushToast({
        variant: "warning",
        title: "عدد النقاط المطلوبة يتجاوز رصيد العميل",
      });
      return;
    }
    const discountVal = Math.round(pointsToRedeem * 0.1 * 100) / 100;
    setRedeemedPoints(pointsToRedeem);
    setLoyaltyDiscount(Math.min(subtotal, discountVal));
  };

  // Complete Sale Submission
  const handleCompleteSale = async ({
    paymentMethod: method,
    paidAmount: effectivePaid,
    cashAmount,
    cardAmount,
  }: PaymentSubmitPayload) => {
    if (cart.length === 0 || submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    setIsSubmitting(true);

    const changeAmount = Math.max(0, Number((effectivePaid - totalAmount).toFixed(2)));
    const remainingAmount = Math.max(0, Number((totalAmount - effectivePaid).toFixed(2)));
    const isDeliveryInvoice = invoiceType === "delivery";
    const selectedAgent =
      isDeliveryInvoice && deliveryDetails.agentId
        ? deliveryAgents.find((a) => a.id === deliveryDetails.agentId) ?? null
        : null;
    const selectedCustomer = customerId
      ? customersList.find((c) => c.id === customerId) ?? null
      : null;
    const resolvedDeliveryPhone =
      deliveryDetails.phone.trim() || selectedCustomer?.phone_1 || "";
    const resolvedDeliveryAddress =
      deliveryDetails.address.trim() || selectedCustomer?.address || "";

    const deliveryNotesParts: string[] = [];
    if (isDeliveryInvoice) {
      if (selectedAgent) deliveryNotesParts.push(`مندوب: ${selectedAgent.name}`);
      if (resolvedDeliveryAddress) deliveryNotesParts.push(`العنوان: ${resolvedDeliveryAddress}`);
      if (deliveryDetails.notes.trim()) deliveryNotesParts.push(deliveryDetails.notes.trim());
    }

    try {
      const payload: Record<string, unknown> = {
        invoice_type: invoiceType,
        customer_id: customerId,
        customer_name: customerName,
        client_phone: resolvedDeliveryPhone || undefined,
        payment_method: method,
        subtotal,
        discount_amount: totalDiscount,
        delivery_fee: effectiveDeliveryFee,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        paid_amount: effectivePaid,
        change_amount: changeAmount,
        notes: deliveryNotesParts.length > 0 ? deliveryNotesParts.join(" | ") : undefined,
        items: cart.map((i) => ({
          item_type: i.item_type ?? "product",
          product_id: i.product_id,
          product_unit_id: i.product_unit_id ?? null,
          digital_service_id: i.digital_service_id ?? null,
          digital_wallet_id: i.digital_wallet_id ?? null,
          customer_identifier: i.customer_identifier ?? null,
          customer_name: i.customer_name ?? null,
          service_amount: i.service_amount ?? null,
          customer_paid: i.item_type === "digital_service" ? i.unit_price : null,
          service_fee: i.service_fee ?? null,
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

      if (method === "split") {
        payload.cash_amount = cashAmount ?? 0;
        payload.card_amount = cardAmount ?? 0;
      }

      const res = await fetch(`${API_BASE}/sales/invoices`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || data.status !== "success") {
        pushToast({
          variant: "error",
          title: "تعذر إتمام عملية البيع",
          description: data?.message || "يرجى مراجعة بيانات الدفع والمحاولة مرة أخرى.",
        });
        return;
      }

      const createdInvoice = data.data;
      const invoiceNumber =
        createdInvoice?.invoice_number ??
        createdInvoice?.invoice_no ??
        `INV-${Date.now().toString().slice(-6)}`;

      const finalTotalAmount = Number(
        createdInvoice?.total_amount ?? createdInvoice?.total_net ?? totalAmount,
      );
      const finalChangeAmount = Number(createdInvoice?.change_amount ?? changeAmount);
      const finalRemainingAmount = Number(createdInvoice?.remaining_amount ?? remainingAmount);

      const snapshot: CompletedReceiptSnapshot = {
        invoice_id: Number(createdInvoice?.id ?? 0) || null,
        invoice_number: invoiceNumber,
        invoice_type: invoiceType,
        payment_method: method,
        customer_name: customerName,
        cashier_name:
          currentShift?.cashier?.name || currentShift?.cashier_name || undefined,
        created_at: createdInvoice?.created_at ?? new Date().toISOString(),
        subtotal,
        discount_amount: totalDiscount,
        delivery_fee: effectiveDeliveryFee,
        delivery_agent_name: selectedAgent?.name,
        delivery_phone: isDeliveryInvoice ? resolvedDeliveryPhone || undefined : undefined,
        delivery_address: isDeliveryInvoice ? resolvedDeliveryAddress || undefined : undefined,
        tax_amount: taxAmount,
        vat_rate: vatRate,
        vat_mode: vatMode,
        total_amount: finalTotalAmount,
        paid_amount: Number(createdInvoice?.paid_amount ?? effectivePaid),
        change_amount: finalChangeAmount,
        remaining_amount: finalRemainingAmount,
        cash_amount: cashAmount,
        card_amount: cardAmount,
        items: cart.map((i) => ({
          name: i.name,
          unit: i.unit,
          quantity: i.quantity,
          unit_price: i.unit_price,
          subtotal: i.subtotal,
          customer_identifier: i.customer_identifier,
        })),
      };

      // Dispatch Delivery Order automatically when invoice type is delivery
      if (isDeliveryInvoice && createdInvoice?.id) {
        const orderAmountWithoutShipping = Math.max(
          0,
          Number((finalTotalAmount - effectiveDeliveryFee).toFixed(2)),
        );
        const totalToCollect =
          finalRemainingAmount <= 0.009 ? 0 : finalRemainingAmount;

        fetch(`${API_BASE}/delivery/orders`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            invoice_id: createdInvoice.id,
            delivery_agent_id: deliveryDetails.agentId ?? undefined,
            customer_name: customerName,
            customer_phone: resolvedDeliveryPhone || undefined,
            customer_address: resolvedDeliveryAddress || undefined,
            delivery_fee: effectiveDeliveryFee,
            order_amount: orderAmountWithoutShipping,
            total_to_collect: totalToCollect,
            notes: deliveryDetails.notes.trim() || undefined,
          }),
        })
          .then(async (delRes) => {
            if (!delRes.ok) {
              const delJson = await delRes.json().catch(() => null);
              pushToast({
                variant: "warning",
                title: "تم حفظ الفاتورة وتعذر تسجيل أمر التوصيل تلقائياً",
                description:
                  delJson?.message || "يمكنك إسنادها من شاشة إدارة التوصيل.",
              });
            } else {
              void fetchDeliveryAgents();
            }
          })
          .catch(() => {
            pushToast({
              variant: "warning",
              title: "تم حفظ الفاتورة وتعذر تسجيل أمر التوصيل تلقائياً",
              description: "يمكنك إسنادها من شاشة إدارة التوصيل.",
            });
          });
      }

      // Post-sale coupon & loyalty hooks
      if (appliedCoupon?.code) {
        fetch(`${API_BASE}/coupons/redeem`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({ code: appliedCoupon.code, subtotal }),
        }).catch(() => {});
      }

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
      } else if (
        customerId &&
        totalAmount > 0 &&
        !(method === "credit" && finalRemainingAmount >= finalTotalAmount - 0.009)
      ) {
        fetch(`${API_BASE}/loyalty/earn`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            customer_id: customerId,
            amount_spent: Math.max(0, Number((finalTotalAmount - finalRemainingAmount).toFixed(2))),
            sales_invoice_id: createdInvoice?.id,
            notes: "نقاط مشتريات فاتورة كاشير",
          }),
        }).catch(() => {});
      }

      // Align local catalog stock after sale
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
        const applyStockDecrement = (product: PosProduct): PosProduct => {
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
        };
        setProducts((prev) => prev.map(applyStockDecrement));
        setServerSearchProducts((prev) => prev.map(applyStockDecrement));
        setQuickPickProducts((prev) =>
          prev
            .map(applyStockDecrement)
            .filter((product) => Number(product.stock ?? 0) > 0),
        );
        setFamilies((prev) =>
          prev.map((family) => {
            let touched = false;
            const nextMembers = (family.members ?? []).map((member) => {
              const soldBaseQty = soldBaseQuantities.get(member.id);
              if (!soldBaseQty) return member;
              touched = true;
              const nextStock = Math.max(
                0,
                Number(((member.stock_quantity ?? 0) - soldBaseQty).toFixed(3)),
              );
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
            const totalStock = nextMembers.reduce(
              (sum, m) => sum + Number(m.stock_quantity ?? 0),
              0,
            );
            return {
              ...family,
              total_stock_quantity: Number(totalStock.toFixed(3)),
              members: nextMembers,
            };
          }),
        );
      }

      const hadDigitalServices = cart.some((item) => item.item_type === "digital_service");

      // Record receipt in session history, clear cart, reset customer to daily walk-in, and reset delivery state
      setCompletedReceipt(snapshot);
      setSessionReceipts((prev) => [snapshot, ...prev.slice(0, 29)]);
      setPaymentModalOpen(false);
      setCart([]);
      setPaidAmount("");
      setSplitCashAmount("");
      setSplitCardAmount("");
      setManualDiscount(0);
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponError("");
      setAppliedPromotions([]);
      setPromoDiscount(0);
      setRedeemedPoints(0);
      setLoyaltyDiscount(0);
      setCustomerId(null);
      setCustomerName("عميل نقدي");
      setCustomerLoyalty(null);
      setInvoiceType("retail");
      setDeliveryDetails(createEmptyDeliveryDetails());
      clearPersistedPosState(cartStorageKey);

      const toastSummaryParts = [
        `الإجمالي: ${finalTotalAmount.toFixed(2)} ${currencySymbol}`,
      ];
      if (finalChangeAmount > 0) {
        toastSummaryParts.push(`الباقي للعميل: ${finalChangeAmount.toFixed(2)} ${currencySymbol}`);
      }
      if (isDeliveryInvoice) {
        toastSummaryParts.push(
          selectedAgent ? `توصيل (${selectedAgent.name})` : "أمر توصيل جاهز",
        );
      }
      if (autoPrintEnabled) {
        toastSummaryParts.push("جاري الطباعة تلقائياً...");
      }

      pushToast(
        {
          variant: "success",
          title: `تم حفظ الفاتورة ${invoiceNumber}`,
          description: toastSummaryParts.join(" • "),
          actionLabel: autoPrintEnabled ? undefined : "طباعة PDF",
          onAction: autoPrintEnabled ? undefined : () => triggerPrintReceipt(snapshot),
        },
        6000,
      );

      if (autoPrintEnabled) {
        triggerPrintReceipt(snapshot);
      }

      focusBarcodeInput();
      void fetchShift();
      void fetchDrawerStatus();
      if (hadDigitalServices) {
        void fetchDigitalServices();
      }
    } catch {
      pushToast({
        variant: "error",
        title: "تعذر الاتصال بالخادم لإتمام عملية البيع",
      });
    } finally {
      submitInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Drawer Modals Submit Handlers
  const {
    submitDrawerOpen,
    submitSafeDrop,
    totalChangeRequested,
    submitChangeRequest,
  } = usePosDrawerActions({
    drawerStatus,
    currentShift,
    currencyDenoms,
    drawerOpenReason,
    drawerOpenNotes,
    drawerOpenPin,
    safeDropAmount,
    safeDropNotes,
    denominations,
    setDrawerOpenSubmitting,
    setDrawerOpenModalOpen,
    setDrawerOpenNotes,
    setDrawerOpenPin,
    setSafeDropSubmitting,
    setSafeDropModalOpen,
    setSafeDropAmount,
    setSafeDropNotes,
    setChangeRequestSubmitting,
    setChangeRequestModalOpen,
    setDenominations,
    fetchDrawerStatus,
    pushToast,
    focusBarcodeInput,
  });

  const handleSelectFamilyVariant = useCallback(
    (member: PosProductFamilyMember, selectedUnit: PosProductUnit) => {
      const mappedProduct = mapFamilyMemberToProduct(member, selectedUnit);
      addToCart(mappedProduct, 1, false, selectedUnit);
    },
    [addToCart],
  );

  const hasModalOpen =
    paymentModalOpen ||
    previousInvoicesModalOpen ||
    quickCustomerModalOpen ||
    shortcutsModalOpen ||
    heldInvoicesModalOpen ||
    drawerOpenModalOpen ||
    safeDropModalOpen ||
    changeRequestModalOpen ||
    clearCartConfirmOpen ||
    supervisorOverrideModalOpen ||
    cameraScannerOpen ||
    previewProduct !== null ||
    activeFamily !== null ||
    activeDigitalService !== null ||
    activeEWalletTransfer !== null;

  usePosShortcuts({
    cartLength: cart.length,
    hasModalOpen,
    openPaymentWithMethod,
    focusBarcodeInput,
    requestClearCart: () => {
      if (cart.length > 0) setClearCartConfirmOpen(true);
    },
    handleHoldInvoice: () => {
      void handleHoldInvoice();
    },
    openHeldInvoices: () => setHeldInvoicesModalOpen(true),
    openDrawer: () => setDrawerOpenModalOpen(true),
    toggleShortcuts: () => setShortcutsModalOpen((prev) => !prev),
    closeAllModals: () => {
      setPaymentModalOpen(false);
      setPreviousInvoicesModalOpen(false);
      setQuickCustomerModalOpen(false);
      setShortcutsModalOpen(false);
      setHeldInvoicesModalOpen(false);
      setDrawerOpenModalOpen(false);
      setSafeDropModalOpen(false);
      setChangeRequestModalOpen(false);
      setClearCartConfirmOpen(false);
      setSupervisorOverrideModalOpen(false);
      setCameraScannerOpen(false);
      setPreviewProduct(null);
      setActiveFamily(null);
      setActiveDigitalService(null);
      setActiveEWalletTransfer(null);
      focusBarcodeInput();
    },
  });

  return (
    <>
      <div
        className={`lg:h-[calc(100dvh-5.25rem)] min-h-[540px] flex flex-col gap-2.5 print:hidden ${
          mobileActiveTab === "catalog" && cart.length > 0
            ? "pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0"
            : ""
        }`}
      >
        <PosToastBanner toasts={toasts} onDismiss={dismissToast} />

        <PosTopBar
          drawerStatus={drawerStatus}
          currencySymbol={currencySymbol}
          heldInvoicesCount={heldInvoices.length}
          autoPrintEnabled={autoPrintEnabled}
          onToggleAutoPrint={handleToggleAutoPrint}
          onOpenPreviousInvoices={() => setPreviousInvoicesModalOpen(true)}
          onOpenChangeRequest={() => setChangeRequestModalOpen(true)}
          onOpenSafeDrop={() => {
            setSafeDropAmount(
              (drawerStatus?.excess_amount ?? 0) > 0 && drawerStatus
                ? String(drawerStatus.excess_amount)
                : "",
            );
            setSafeDropModalOpen(true);
          }}
          onOpenHeldInvoices={() => setHeldInvoicesModalOpen(true)}
          onOpenCashDrawer={() => setDrawerOpenModalOpen(true)}
          onOpenShortcuts={() => setShortcutsModalOpen(true)}
        />

        {/* Mobile / Tablet Segmented Switcher (Catalog vs Cart) */}
        <div className="lg:hidden grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-slate-800/90 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setMobileActiveTab("catalog")}
            className={`min-h-11 px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-2 ${
              mobileActiveTab === "catalog"
                ? "bg-[#0F4C3A] text-white shadow-xs"
                : "text-slate-700 dark:text-slate-200"
            }`}
          >
            <span>المنتجات والباركود</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileActiveTab("cart")}
            className={`min-h-11 px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-2 ${
              mobileActiveTab === "cart"
                ? "bg-[#0F4C3A] text-white shadow-xs"
                : "text-slate-700 dark:text-slate-200"
            }`}
          >
            <span>السلة والفاتورة</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black font-mono ${
                mobileActiveTab === "cart"
                  ? "bg-white/20 text-white"
                  : "bg-[#0F4C3A] text-white"
              }`}
            >
              {totalItemsCount}
            </span>
          </button>
        </div>

        {/* Main Split Grid */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2.5 min-h-0">
          <PosCatalogPanel
            className={mobileActiveTab === "catalog" ? "flex" : "hidden lg:flex"}
            barcodeInputRef={barcodeInputRef}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onBarcodeSubmit={handleBarcodeSubmit}
            isBarcodeLookupLoading={isBarcodeLookupLoading}
            onOpenCameraScanner={() => setCameraScannerOpen(true)}
            isSearchingServer={hasServerSearch && isSearchingServer}
            categories={categories}
            activeCategory={activeCategory}
            onSelectCategory={(category) => {
              setActiveCategory(category);
              setSearchQuery("");
              focusBarcodeInput();
            }}
            brandFilterOptions={brandFilterOptions}
            selectedBrand={selectedBrand}
            onSelectBrand={setSelectedBrand}
            isLoadingProducts={
              !catalogSearch.trim() && activeCategory === POS_QUICK_PICK_CATEGORY
                ? isLoadingQuickPick
                : isLoadingProducts
            }
            gridEntries={gridEntries}
            selectedUnitKeyByProduct={selectedUnitKeyByProduct}
            digitalWallets={digitalWallets}
            reservedWalletAmounts={reservedWalletAmounts}
            invoiceType={invoiceType}
            currencySymbol={currencySymbol}
            onAddToCart={handleCardAdd}
            onSelectUnit={handleSelectUnit}
            onPreviewProduct={handlePreviewProduct}
            onSelectFamily={setActiveFamily}
            onSelectDigitalService={setActiveDigitalService}
            onSelectDigitalWallet={(wallet, direction) =>
              setActiveEWalletTransfer({ wallet, direction })
            }
            hasMoreCatalogPages={catalogPage < catalogLastPage}
            isLoadingMoreCatalog={isLoadingMoreCatalog}
            onLoadMoreCatalog={() => void fetchProductsPage(catalogPage + 1, true)}
          />

          <PosCartPanel
            className={mobileActiveTab === "cart" ? "flex" : "hidden lg:flex"}
            cart={cart}
            productById={barcodeIndex.productById}
            isRestoringSuspended={isRestoringSuspended}
            totalItemsCount={totalItemsCount}
            invoiceType={invoiceType}
            onChangeInvoiceType={handleChangeInvoiceType}
            onHoldInvoice={() => void handleHoldInvoice()}
            onRequestClearCart={() => setClearCartConfirmOpen(true)}
            customerId={customerId}
            customerName={customerName}
            customersList={customersList}
            onSelectCustomer={handleSelectCustomer}
            onQuickAddCustomer={handleOpenQuickCustomer}
            deliveryAgents={deliveryAgents}
            deliveryDetails={deliveryDetails}
            onChangeDeliveryDetails={(patch) =>
              setDeliveryDetails((prev) => ({ ...prev, ...patch }))
            }
            deliveryFee={effectiveDeliveryFee}
            onChangeItemPrice={changeCartItemPrice}
            onToggleLineWholesale={toggleCartItemWholesale}
            customerLoyalty={customerLoyalty}
            redeemedPoints={redeemedPoints}
            loyaltyDiscount={loyaltyDiscount}
            onRedeemPoints={handleRedeemPoints}
            onCancelRedeemPoints={() => {
              setRedeemedPoints(0);
              setLoyaltyDiscount(0);
            }}
            appliedPromotions={appliedPromotions}
            promoDiscount={promoDiscount}
            onUpdateQuantity={updateQuantity}
            onSetQuantity={setQuantityDirect}
            onSwitchUnit={switchCartItemUnit}
            onRemoveItem={removeFromCart}
            manualDiscount={manualDiscount}
            onChangeManualDiscount={setManualDiscount}
            subtotal={subtotal}
            appliedCoupon={appliedCoupon}
            couponDiscount={couponDiscount}
            couponCodeInput={couponCodeInput}
            onChangeCouponCodeInput={setCouponCodeInput}
            couponValidating={couponValidating}
            couponError={couponError}
            onApplyCoupon={() => void handleApplyCoupon()}
            onRemoveCoupon={() => {
              setAppliedCoupon(null);
              setCouponDiscount(0);
              setCouponError("");
            }}
            vatMode={vatMode}
            vatRate={vatRate}
            taxBreakdownNet={Number((taxBreakdown.net + digitalNet).toFixed(2))}
            taxAmount={taxAmount}
            totalDiscount={totalDiscount}
            totalAmount={totalAmount}
            currencySymbol={currencySymbol}
            onOpenPayment={openPaymentWithMethod}
          />
        </div>

        {/* Sticky Mobile Cart Summary Bar when browsing Catalog */}
        {mobileActiveTab === "catalog" && cart.length > 0 && (
          <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileActiveTab("cart")}
              className="flex items-center gap-2.5 min-w-0 text-right"
            >
              <span className="size-10 rounded-xl bg-[#ECFDF5] dark:bg-[#0F4C3A]/40 text-[#0F4C3A] dark:text-[#4ADE80] font-black font-mono text-sm flex items-center justify-center shrink-0">
                {totalItemsCount}
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">عرض السلة</p>
                <p className="text-sm font-black font-mono text-[#0F4C3A] dark:text-[#4ADE80] truncate">
                  {totalAmount.toFixed(2)} {currencySymbol}
                </p>
              </div>
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMobileActiveTab("cart")}
                className="min-h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                الفاتورة
              </button>
              <button
                type="button"
                onClick={() => openPaymentWithMethod("cash")}
                className="min-h-11 px-4 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-bold shadow-xs"
              >
                تحصيل الآن
              </button>
            </div>
          </div>
        )}

        {/* Modals */}
        <PosPaymentModal
          open={paymentModalOpen}
          totalAmount={totalAmount}
          currencySymbol={currencySymbol}
          currencyDenoms={currencyDenoms}
          paymentMethod={paymentMethod}
          onChangePaymentMethod={(method) => {
            setPaymentMethod(method);
            if (method === "split") {
              setSplitCashAmount("");
              setSplitCardAmount(totalAmount.toFixed(2));
            } else if (method === "credit") {
              setPaidAmount("0");
            } else {
              setPaidAmount(totalAmount.toFixed(2));
            }
          }}
          paidAmount={paidAmount}
          onChangePaidAmount={setPaidAmount}
          splitCashAmount={splitCashAmount}
          onChangeSplitCashAmount={setSplitCashAmount}
          splitCardAmount={splitCardAmount}
          onChangeSplitCardAmount={setSplitCardAmount}
          customerId={customerId}
          customerName={customerName}
          customersList={customersList}
          onSelectCustomer={handleSelectCustomer}
          onQuickAddCustomer={handleOpenQuickCustomer}
          autoPrintEnabled={autoPrintEnabled}
          isSubmitting={isSubmitting}
          onClose={() => {
            setPaymentModalOpen(false);
            focusBarcodeInput();
          }}
          onSubmit={handleCompleteSale}
        />

        <PosQuickCustomerModal
          open={quickCustomerModalOpen}
          initialQuery={quickCustomerSeedQuery}
          onCreated={handleQuickCustomerCreated}
          onClose={() => {
            setQuickCustomerModalOpen(false);
            setQuickCustomerSeedQuery("");
            focusBarcodeInput();
          }}
        />

        <PosPreviousInvoicesModal
          open={previousInvoicesModalOpen}
          shiftId={currentShift?.id || drawerStatus?.shift?.id || null}
          sessionReceipts={sessionReceipts}
          currencySymbol={currencySymbol}
          vatRate={vatRate}
          vatMode={vatMode}
          onPrintReceipt={(receipt) => triggerPrintReceipt(receipt)}
          onClose={() => {
            setPreviousInvoicesModalOpen(false);
            focusBarcodeInput();
          }}
        />

        <PosHeldInvoicesModal
          open={heldInvoicesModalOpen}
          heldInvoices={heldInvoices}
          currencyCode={currencyCode}
          onRestore={(h) => void restoreHeld(h)}
          onClose={() => {
            setHeldInvoicesModalOpen(false);
            focusBarcodeInput();
          }}
        />

        <PosShortcutsModal
          open={shortcutsModalOpen}
          onClose={() => {
            setShortcutsModalOpen(false);
            focusBarcodeInput();
          }}
        />

        <PosDrawerOpenModal
          open={drawerOpenModalOpen}
          reason={drawerOpenReason}
          onChangeReason={setDrawerOpenReason}
          notes={drawerOpenNotes}
          onChangeNotes={setDrawerOpenNotes}
          pin={drawerOpenPin}
          onChangePin={setDrawerOpenPin}
          submitting={drawerOpenSubmitting}
          onRequestOverride={() => {
            setOverrideActionInfo({
              code: "open_cash_drawer_manual",
              name: "فتح درج النقدية يدوياً",
              description: "طلب إذن المشرف لفتح درج النقدية يدوياً بدون عملية بيع",
            });
            setSupervisorOverrideModalOpen(true);
          }}
          onSubmit={(e) => void submitDrawerOpen(e)}
          onClose={() => {
            setDrawerOpenModalOpen(false);
            focusBarcodeInput();
          }}
        />

        <PosSafeDropModal
          open={safeDropModalOpen}
          drawerStatus={drawerStatus}
          currencySymbol={currencySymbol}
          amount={safeDropAmount}
          onChangeAmount={setSafeDropAmount}
          notes={safeDropNotes}
          onChangeNotes={setSafeDropNotes}
          submitting={safeDropSubmitting}
          onSubmit={(e) => void submitSafeDrop(e)}
          onClose={() => {
            setSafeDropModalOpen(false);
            focusBarcodeInput();
          }}
        />

        <PosChangeRequestModal
          open={changeRequestModalOpen}
          drawerStatus={drawerStatus}
          currencySymbol={currencySymbol}
          currencyDenoms={currencyDenoms}
          denominations={denominations}
          onChangeDenomination={(valKey, delta) =>
            setDenominations((prev) => ({
              ...prev,
              [valKey]: Math.max(0, (prev[valKey] || 0) + delta),
            }))
          }
          totalChangeRequested={totalChangeRequested}
          submitting={changeRequestSubmitting}
          onSubmit={(e) => void submitChangeRequest(e)}
          onClose={() => {
            setChangeRequestModalOpen(false);
            focusBarcodeInput();
          }}
        />

        <PosConfirmModal
          open={clearCartConfirmOpen}
          title="مسح السلة بالكامل"
          description="هل أنت متأكد من إفراغ جميع الأصناف والخصومات من الفاتورة الحالية؟"
          confirmLabel="مسح السلة"
          cancelLabel="تراجع"
          danger
          onConfirm={() => {
            setCart([]);
            setManualDiscount(0);
            setAppliedCoupon(null);
            setCouponDiscount(0);
            setCouponError("");
            setAppliedPromotions([]);
            setPromoDiscount(0);
            setRedeemedPoints(0);
            setLoyaltyDiscount(0);
            clearPersistedPosState(cartStorageKey);
            setClearCartConfirmOpen(false);
            pushToast({
              variant: "info",
              title: "تم تفريغ السلة",
            });
            focusBarcodeInput();
          }}
          onCancel={() => {
            setClearCartConfirmOpen(false);
            focusBarcodeInput();
          }}
        />

        <SupervisorOverrideModal
          isOpen={supervisorOverrideModalOpen}
          onClose={() => setSupervisorOverrideModalOpen(false)}
          actionCode={overrideActionInfo.code}
          actionName={overrideActionInfo.name}
          actionDescription={overrideActionInfo.description}
          cashierName={currentShift?.cashier?.name || currentShift?.cashier_name || "كاشير نقطة البيع"}
          onSuccess={(data) => {
            if (overrideActionInfo.code === "open_cash_drawer_manual" && drawerStatus?.safe?.id) {
              void fetch(`${API_BASE}/treasury/drawer/open-log`, {
                method: "POST",
                headers: getAuthHeaders(),
                body: JSON.stringify({
                  safe_id: drawerStatus.safe.id,
                  reason: drawerOpenReason,
                  reason_notes: drawerOpenNotes || "فتح بتفويض مشرف",
                  override_token: data.override_token,
                  shift_id: currentShift?.id || drawerStatus?.shift?.id || null,
                }),
              })
                .then(async (res) => {
                  const json = await res.json().catch(() => null);
                  if (res.ok && json?.success) {
                    setDrawerOpenModalOpen(false);
                    setDrawerOpenNotes("");
                    setDrawerOpenPin("");
                    pushToast({
                      variant: "success",
                      title: `تم فتح الدرج وتوثيق تفويض (${data.override.supervisor_name})`,
                    });
                  } else {
                    pushToast({
                      variant: "error",
                      title: json?.message || "تم التفويض ولكن تعذر توثيق فتح الدرج",
                    });
                  }
                })
                .catch(() => {
                  pushToast({
                    variant: "error",
                    title: "تعذر الاتصال بالخادم لتوثيق فتح الدرج",
                  });
                });
            } else {
              pushToast({
                variant: "success",
                title: `تم اعتماد تفويض المشرف (${data.override.supervisor_name})`,
                description: `كود الترخيص: ${data.override_token?.slice(0, 8) || "OK"}`,
              });
            }
            focusBarcodeInput();
          }}
        />

        <CameraBarcodeScannerModal
          open={cameraScannerOpen}
          onClose={() => {
            setCameraScannerOpen(false);
            focusBarcodeInput();
          }}
          onScan={handleCameraBarcodeScan}
          summary={{
            itemCount: totalItemsCount,
            totalLabel: `${totalAmount.toFixed(2)} ${currencySymbol}`,
          }}
          showAddProductLink={false}
          initialContinuous
          doneLabel="تم — عرض الفاتورة"
          title="مسح الباركود بالكاميرا"
          subtitle="وجّه كاميرا الهاتف نحو الباركود لإضافة الصنف مباشرة إلى الفاتورة"
        />

        <PosProductPreviewModal
          product={previewProduct}
          previewUnitKey={previewUnitKey}
          onChangePreviewUnitKey={setPreviewUnitKey}
          invoiceType={invoiceType}
          currencySymbol={currencySymbol}
          onAddUnit={(product, unit) => {
            const uKey = getUnitKey(unit);
            setSelectedUnitKeyByProduct((prev) => ({
              ...prev,
              [product.id]: uKey,
            }));
            addToCart(product, 1, false, unit);
            setPreviewProduct(null);
            focusBarcodeInput();
          }}
          onClose={() => {
            setPreviewProduct(null);
            focusBarcodeInput();
          }}
        />

        <FamilyVariantPickerDrawer
          open={activeFamily !== null}
          family={activeFamily}
          invoiceType={invoiceType}
          currencySymbol={currencySymbol}
          onClose={() => {
            setActiveFamily(null);
            focusBarcodeInput();
          }}
          onSelect={handleSelectFamilyVariant}
        />

        <PosDigitalServiceModal
          open={activeDigitalService !== null}
          service={activeDigitalService}
          wallets={digitalWallets}
          currencySymbol={currencySymbol}
          reservedWalletAmounts={reservedWalletAmounts}
          onClose={() => {
            setActiveDigitalService(null);
            focusBarcodeInput();
          }}
          onConfirm={addDigitalServiceToCart}
        />

        <PosEWalletTransferModal
          open={activeEWalletTransfer !== null}
          wallet={activeEWalletTransfer?.wallet ?? null}
          initialDirection={activeEWalletTransfer?.direction ?? "in"}
          shiftId={currentShift?.id || drawerStatus?.shift?.id || null}
          currencySymbol={currencySymbol}
          onClose={() => {
            setActiveEWalletTransfer(null);
            focusBarcodeInput();
          }}
          onSuccess={handleEWalletTransferSuccess}
        />
      </div>

      {/* Dedicated 80mm Thermal Print Receipt (hidden on screen, printed cleanly) */}
      {activePrintTarget === "ewallet" ? (
        <PosEWalletThermalReceipt
          receipt={completedEWalletReceipt}
          storeName={storeName}
          storeTaxNumber={taxNumber}
          currencySymbol={currencySymbol}
        />
      ) : (
        <PosThermalReceipt
          receipt={completedReceipt}
          storeName={storeName}
          storeTaxNumber={taxNumber}
          currencySymbol={currencySymbol}
        />
      )}
    </>
  );
}

export default function PosPage() {
  return (
    <Suspense
      fallback={
        <div className="h-[calc(100dvh-5.25rem)] flex items-center justify-center text-xs font-bold text-slate-500 dark:text-slate-400">
          جاري تحميل شاشة الكاشير...
        </div>
      }
    >
      <PosPageContent />
    </Suspense>
  );
}
