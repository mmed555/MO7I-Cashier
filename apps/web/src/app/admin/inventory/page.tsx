"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Boxes,
  ArrowRightLeft,
  FileCheck2,
  AlertTriangle,
  Warehouse,
  SlidersHorizontal,
  ArrowUpRight,
  TrendingDown,
  CheckCircle2,
  Clock,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  Search,
  Barcode,
  X,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";
import { BarcodeLabelModal, type BarcodeLabelItem } from "@/components/inventory/BarcodeLabelModal";

type WarehouseRow = {
  id: number;
  name: string;
  code?: string;
  status?: string;
  total_stock?: number | string;
};

type ProductOption = {
  id: number;
  name: string;
  barcode?: string | null;
  sku?: string | null;
  unit?: string;
  available_stock?: number;
};

type ShortageRow = {
  id?: number;
  product?: { id?: number; name?: string; barcode?: string; unit?: string };
  warehouse?: { id?: number; name?: string; code?: string };
  current_stock?: number;
  reserved_stock?: number;
  available_stock?: number;
  min_stock_level?: number;
  reorder_point?: number | null;
  shortage_quantity?: number;
  reorder_urgency?: "critical" | "high" | "medium" | "reorder";
};

type ShortageSummary = {
  total_alerts: number;
  total_alerts_untruncated: number;
  truncated: boolean;
  critical_count: number;
  high_count: number;
  reorder_count: number;
};

type WasteStats = {
  total_records: number;
  total_vouchers: number;
  total_financial_loss: number;
  total_units_lost: number;
};

type LiveCounts = {
  pendingTransfers: number | null;
  approvedTransfers: number | null;
  inProgressAudits: number | null;
  displayGaps: number | null;
};

const URGENCY_META: Record<string, { label: string; cls: string }> = {
  critical: {
    label: "نفد (0)",
    cls: "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70",
  },
  high: {
    label: "حرج جداً",
    cls: "bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/70",
  },
  medium: {
    label: "تحت الحد",
    cls: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
  },
  reorder: {
    label: "إعادة طلب",
    cls: "bg-sky-100 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70",
  },
};

export default function InventoryDashboardPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [labelItems, setLabelItems] = useState<BarcodeLabelItem[] | null>(null);
  const [adjustType, setAdjustType] = useState<"in" | "out" | "adjust">("in");
  const [adjustWarehouse, setAdjustWarehouse] = useState("");
  const [adjustProduct, setAdjustProduct] = useState("");
  const [adjustProductLabel, setAdjustProductLabel] = useState("");
  const [adjustProductUnit, setAdjustProductUnit] = useState("وحدة");
  const [adjustProductStock, setAdjustProductStock] = useState<number | null>(null);
  const [productQuery, setProductQuery] = useState("");
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState("");
  const [adjustQuantity, setAdjustQuantity] = useState("10");
  const [adjustNotes, setAdjustNotes] = useState("");
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);
  const [adjustError, setAdjustError] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");

  const [warehouses, setWarehouses] = useState<WarehouseRow[]>([]);
  const [shortages, setShortages] = useState<ShortageRow[]>([]);
  const [shortageSummary, setShortageSummary] = useState<ShortageSummary | null>(null);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [wasteStats, setWasteStats] = useState<WasteStats>({
    total_records: 0,
    total_vouchers: 0,
    total_financial_loss: 0,
    total_units_lost: 0,
  });
  const [liveCounts, setLiveCounts] = useState<LiveCounts>({
    pendingTransfers: null,
    approvedTransfers: null,
    inProgressAudits: null,
    displayGaps: null,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const adjustWarehouseRef = useRef(adjustWarehouse);
  const adjustProductRef = useRef(adjustProduct);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    adjustWarehouseRef.current = adjustWarehouse;
  }, [adjustWarehouse]);

  useEffect(() => {
    adjustProductRef.current = adjustProduct;
  }, [adjustProduct]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isAdjustModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !adjustSubmitting) setIsAdjustModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isAdjustModalOpen, adjustSubmitting]);

  const showFeedback = useCallback((msg: string) => {
    setFeedbackMsg(msg);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setFeedbackMsg(""), 5000);
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const errors: string[] = [];

    try {
      const [whRes, alertRes, wasteRes, trRes, audRes, sumRes] = await Promise.allSettled([
        fetch(`${API_BASE}/inventory/warehouses`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/inventory/alerts/low-stock`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/inventory/waste/stats`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/inventory/transfers`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/inventory/audits`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/inventory/warehouses/summary`, { headers: getAuthHeaders() }),
      ]);

      // Warehouses (primary)
      if (whRes.status === "fulfilled") {
        const whJson = await whRes.value.json().catch(() => null);
        if (whRes.value.ok && whJson?.status === "success" && Array.isArray(whJson.data)) {
          const rows = whJson.data as WarehouseRow[];
          setWarehouses(rows);
          if (!adjustWarehouseRef.current && rows.length > 0) {
            const firstActive = rows.find((w) => !w.status || w.status === "active");
            if (firstActive) setAdjustWarehouse(String(firstActive.id));
          }
        } else {
          setWarehouses([]);
          errors.push(whJson?.message || "تعذر تحميل المستودعات");
        }
      } else {
        setWarehouses([]);
        errors.push("تعذر الاتصال لجلب المستودعات");
      }

      // Low-stock alerts (primary)
      if (alertRes.status === "fulfilled") {
        const alertJson = await alertRes.value.json().catch(() => null);
        if (alertRes.value.ok && alertJson?.status !== "error") {
          const alertRows = alertJson?.data?.data || alertJson?.data || [];
          setShortages(Array.isArray(alertRows) ? alertRows : []);
          if (alertJson?.summary) {
            setShortageSummary({
              total_alerts: Number(alertJson.summary.total_alerts ?? alertRows.length ?? 0),
              total_alerts_untruncated: Number(
                alertJson.summary.total_alerts_untruncated ?? alertRows.length ?? 0,
              ),
              truncated: Boolean(alertJson.summary.truncated),
              critical_count: Number(alertJson.summary.critical_count ?? 0),
              high_count: Number(alertJson.summary.high_count ?? 0),
              reorder_count: Number(alertJson.summary.reorder_count ?? 0),
            });
          } else {
            setShortageSummary(null);
          }
        } else {
          setShortages([]);
          setShortageSummary(null);
          errors.push(alertJson?.message || "تعذر تحميل تنبيهات النواقص");
        }
      } else {
        setShortages([]);
        setShortageSummary(null);
        errors.push("تعذر الاتصال لجلب تنبيهات النواقص");
      }

      // Waste stats
      if (wasteRes.status === "fulfilled") {
        const wasteJson = await wasteRes.value.json().catch(() => null);
        if (wasteRes.value.ok && wasteJson?.status === "success" && wasteJson.data) {
          setWasteStats({
            total_records: Number(wasteJson.data.total_records ?? 0),
            total_vouchers: Number(wasteJson.data.total_vouchers ?? 0),
            total_financial_loss: Number(wasteJson.data.total_financial_loss ?? 0),
            total_units_lost: Number(wasteJson.data.total_units_lost ?? 0),
          });
        }
      }

      // Live badge counts (non-blocking)
      let pendingTransfers: number | null = null;
      let approvedTransfers: number | null = null;
      if (trRes.status === "fulfilled" && trRes.value.ok) {
        const trJson = await trRes.value.json().catch(() => null);
        if (trJson?.summary) {
          pendingTransfers = Number(trJson.summary.pending_count ?? 0);
          approvedTransfers = Number(trJson.summary.approved_count ?? 0);
        } else if (Array.isArray(trJson?.data)) {
          pendingTransfers = trJson.data.filter((t: { status?: string }) => t.status === "pending").length;
          approvedTransfers = trJson.data.filter((t: { status?: string }) => t.status === "approved").length;
        }
      }

      let inProgressAudits: number | null = null;
      if (audRes.status === "fulfilled" && audRes.value.ok) {
        const audJson = await audRes.value.json().catch(() => null);
        if (audJson?.summary) {
          inProgressAudits = Number(audJson.summary.in_progress_count ?? 0);
        } else if (Array.isArray(audJson?.data)) {
          inProgressAudits = audJson.data.filter((a: { status?: string }) => a.status === "in_progress").length;
        }
      }

      let displayGaps: number | null = null;
      if (sumRes.status === "fulfilled" && sumRes.value.ok) {
        const sumJson = await sumRes.value.json().catch(() => null);
        const rawGaps = sumJson?.data?.display_gap_count ?? sumJson?.display_gap_count;
        if (rawGaps !== undefined && rawGaps !== null) {
          displayGaps = Number(rawGaps);
        }
      }

      setLiveCounts({
        pendingTransfers,
        approvedTransfers,
        inProgressAudits,
        displayGaps,
      });

      if (errors.length > 0) {
        setLoadError(errors.join(" · "));
      }
    } catch {
      setLoadError("حدث خطأ غير متوقع أثناء تحميل لوحة المخزون");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  // Debounced server-side product lookup scoped to selected warehouse
  useEffect(() => {
    if (!isAdjustModalOpen) return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setProductsLoading(true);
      setProductsError("");
      try {
        const params = new URLSearchParams({ limit: "25" });
        if (adjustWarehouse) params.set("warehouse_id", adjustWarehouse);
        if (productQuery.trim()) params.set("q", productQuery.trim());
        const res = await fetch(`${API_BASE}/inventory/waste/products?${params.toString()}`, {
          headers: getAuthHeaders(),
          signal: controller.signal,
        });
        const json = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || json?.status === "error") {
          throw new Error(json?.message || "تعذر تحميل قائمة الأصناف");
        }
        const rows: ProductOption[] = Array.isArray(json?.data) ? json.data : [];
        setProducts(rows);
        if (adjustProductRef.current) {
          const matched = rows.find((r) => String(r.id) === adjustProductRef.current);
          if (matched && typeof matched.available_stock === "number") {
            setAdjustProductStock(matched.available_stock);
          }
        }
      } catch (err: unknown) {
        if (cancelled || (err instanceof Error && err.name === "AbortError")) return;
        setProducts([]);
        setProductsError(err instanceof Error ? err.message : "تعذر البحث عن الأصناف");
      } finally {
        if (!cancelled) setProductsLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [isAdjustModalOpen, adjustWarehouse, productQuery]);

  const activeWarehouseList = warehouses.filter(
    (wh) => !wh.status || wh.status === "active",
  );
  const totalUnits = warehouses.reduce(
    (sum, wh) => sum + Number(wh.total_stock ?? 0),
    0,
  );
  const activeWarehouses = activeWarehouseList.length;

  const openAdjustModal = (preset?: {
    warehouseId?: string;
    productId?: string;
    productName?: string;
    productUnit?: string;
    currentStock?: number;
    type?: "in" | "out" | "adjust";
    suggestedQty?: string;
  }) => {
    setAdjustError("");
    setProductsError("");
    setProductQuery("");
    if (preset) {
      if (preset.type) setAdjustType(preset.type);
      if (preset.warehouseId) setAdjustWarehouse(preset.warehouseId);
      setAdjustProduct(preset.productId || "");
      setAdjustProductLabel(preset.productName || "");
      setAdjustProductUnit(preset.productUnit || "وحدة");
      setAdjustProductStock(
        typeof preset.currentStock === "number" ? preset.currentStock : null,
      );
      setAdjustQuantity(preset.suggestedQty || "1");
    } else if (!adjustWarehouse && activeWarehouseList[0]) {
      setAdjustWarehouse(String(activeWarehouseList[0].id));
    }
    setIsAdjustModalOpen(true);
  };

  const parsedQty = Number(adjustQuantity);
  const hasValidQty =
    adjustQuantity.trim() !== "" &&
    Number.isFinite(parsedQty) &&
    (adjustType === "adjust" ? parsedQty >= 0 : parsedQty > 0);
  const previewBalanceAfter =
    adjustProductStock !== null && hasValidQty
      ? adjustType === "in"
        ? adjustProductStock + parsedQty
        : adjustType === "out"
        ? adjustProductStock - parsedQty
        : parsedQty
      : null;
  const isInsufficientOut =
    adjustType === "out" &&
    adjustProductStock !== null &&
    hasValidQty &&
    parsedQty > adjustProductStock + 0.0001;

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdjustError("");
    if (!adjustWarehouse || !adjustProduct) {
      setAdjustError("يرجى اختيار المستودع النشط والمنتج أولاً");
      return;
    }
    if (!hasValidQty) {
      setAdjustError(
        adjustType === "adjust"
          ? "يرجى إدخال رصيد صحيح (صفر أو أكبر)"
          : "يرجى إدخال كمية صحيحة أكبر من الصفر",
      );
      return;
    }
    if (isInsufficientOut) {
      setAdjustError(
        `الرصيد المتاح (${formatArNumber(adjustProductStock ?? 0)} ${adjustProductUnit}) غير كافٍ لصرف ${formatArNumber(parsedQty)} ${adjustProductUnit}.`,
      );
      return;
    }

    setAdjustSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/adjust`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          warehouse_id: Number(adjustWarehouse),
          product_id: Number(adjustProduct),
          type: adjustType,
          quantity: parsedQty,
          notes: adjustNotes.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر حفظ الإذن المخزني");
      }

      setIsAdjustModalOpen(false);
      setAdjustNotes("");
      setAdjustProduct("");
      setAdjustProductLabel("");
      setAdjustProductStock(null);
      setProductQuery("");
      showFeedback(
        json?.message ||
          `تم تسجيل إذن (${adjustType === "in" ? "إضافة" : adjustType === "out" ? "صرف" : "تسوية"}) كمية ${formatArNumber(parsedQty)} ${adjustProductUnit} بنجاح.`,
      );
      await loadDashboard();
    } catch (err: unknown) {
      setAdjustError(err instanceof Error ? err.message : "حدث خطأ أثناء تنفيذ التسوية المخزنية");
    } finally {
      setAdjustSubmitting(false);
    }
  };

  const openTransfersTotal =
    liveCounts.pendingTransfers !== null || liveCounts.approvedTransfers !== null
      ? (liveCounts.pendingTransfers ?? 0) + (liveCounts.approvedTransfers ?? 0)
      : null;

  const displayedTotalShortages = shortageSummary?.total_alerts_untruncated ?? shortages.length;

  return (
    <div className="space-y-5">
      <InventorySubNav />

      {feedbackMsg && (
        <div
          role="status"
          className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[#0F4C3A] dark:text-emerald-300 text-xs font-bold flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg("")}
            aria-label="إغلاق التنبيه"
            className="text-[#0A3A2C] dark:text-emerald-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-card dark:bg-card p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            <Boxes className="w-5 h-5 text-primary" />
            <span>لوحة التحكم في المخازن وإدارة المخزون المتقدمة</span>
          </h2>
          <p className="text-xs text-text-muted mt-1">
            متابعة دقيقة للأرصدة في كافة المستودعات، التحويلات بين الفروع، الجرد الفعلي، وتنبيهات نواقص الأصناف
          </p>
        </div>

        <div data-tour="inventory-actions" className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="flex items-center gap-1.5 bg-muted hover:bg-muted/80 text-foreground px-3.5 py-2.5 rounded-xl text-xs font-bold border border-border transition-all"
          >
            <RefreshCw className={`w-4 h-4 text-text-muted ${loading ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const items: BarcodeLabelItem[] = shortages
                .filter((s) => s.product?.id && s.product?.name)
                .map((s) => ({
                  id: Number(s.product!.id),
                  name: String(s.product!.name),
                  barcode: s.product?.barcode ?? null,
                  unit: s.product?.unit ?? "وحدة",
                }));
              const unique = Array.from(new Map(items.map((it) => [it.id, it])).values());
              setLabelItems(unique);
            }}
            disabled={shortages.length === 0}
            className="flex items-center gap-1.5 bg-muted hover:bg-muted/80 text-foreground px-3.5 py-2.5 rounded-xl text-xs font-bold border border-border transition-all disabled:opacity-50"
            title="طباعة ملصقات باركود للأصناف الظاهرة في التنبيهات"
          >
            <Barcode className="w-4 h-4 text-text-muted" />
            <span>ملصقات باركود</span>
          </button>
          <button
            type="button"
            onClick={() => openAdjustModal()}
            className="flex items-center gap-1.5 bg-muted hover:bg-muted/80 text-foreground px-3.5 py-2.5 rounded-xl text-xs font-bold border border-border transition-all"
          >
            <SlidersHorizontal className="w-4 h-4 text-text-muted" />
            <span>إذن إضافة / صرف يدوي</span>
          </button>
          <Link
            href="/admin/inventory/audits"
            className="flex items-center gap-1.5 bg-[#0F4C3A] hover:bg-[#0A3A2C] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-[#0F4C3A]/15 transition-all"
          >
            <FileCheck2 className="w-4 h-4" />
            <span>بدء جرد مخزني</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            title: "دليل المستودعات",
            desc: loading
              ? "جاري التحميل..."
              : liveCounts.displayGaps !== null && liveCounts.displayGaps > 0
              ? `${formatArNumber(liveCounts.displayGaps)} نقص بالعرض`
              : `${formatArNumber(warehouses.length)} مستودع`,
            href: "/admin/inventory/warehouses",
            icon: Warehouse,
            badge: loading ? null : `${formatArNumber(activeWarehouses)} نشط`,
            badgeTone:
              liveCounts.displayGaps !== null && liveCounts.displayGaps > 0
                ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                : "bg-muted text-foreground",
            color: "text-blue-600 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50",
          },
          {
            title: "التحويلات المخزنية",
            desc:
              openTransfersTotal !== null
                ? openTransfersTotal > 0
                  ? `${formatArNumber(liveCounts.pendingTransfers ?? 0)} انتظار · ${formatArNumber(liveCounts.approvedTransfers ?? 0)} للشحن`
                  : "لا توجد تحويلات مفتوحة"
                : "أذونات النقل والشحن",
            href: "/admin/inventory/transfers",
            icon: ArrowRightLeft,
            badge: loading
              ? null
              : openTransfersTotal !== null
              ? `${formatArNumber(openTransfersTotal)} مفتوح`
              : "إدارة",
            badgeTone:
              openTransfersTotal !== null && openTransfersTotal > 0
                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                : "bg-muted text-foreground",
            color: "text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50",
          },
          {
            title: "الجرد الفعلي والمطابقة",
            desc:
              liveCounts.inProgressAudits !== null
                ? liveCounts.inProgressAudits > 0
                  ? `${formatArNumber(liveCounts.inProgressAudits)} جلسة قيد التنفيذ`
                  : "لا توجد جلسات مفتوحة"
                : "جرد موجه وأعمى",
            href: "/admin/inventory/audits",
            icon: FileCheck2,
            badge: loading
              ? null
              : liveCounts.inProgressAudits !== null && liveCounts.inProgressAudits > 0
              ? `${formatArNumber(liveCounts.inProgressAudits)} نشط`
              : "تسوية",
            badgeTone:
              liveCounts.inProgressAudits !== null && liveCounts.inProgressAudits > 0
                ? "bg-emerald-100 text-[#0F4C3A] dark:bg-emerald-950/60 dark:text-emerald-300"
                : "bg-muted text-foreground",
            color: "text-[#0F4C3A] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50",
          },
          {
            title: "التالف والهوالك",
            desc: loading
              ? "جاري التحميل..."
              : wasteStats.total_vouchers > 0
              ? `${formatArNumber(wasteStats.total_vouchers)} فاتورة · ${formatArNumber(wasteStats.total_units_lost)} وحدة`
              : "تسجيل الخسائر والإعدام",
            href: "/admin/inventory/waste",
            icon: AlertTriangle,
            badge: loading
              ? null
              : wasteStats.total_records > 0
              ? `${formatArNumber(wasteStats.total_records)} صنف`
              : currencySymbol,
            badgeTone: "bg-muted text-foreground",
            color: "text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="bg-card dark:bg-card p-4 rounded-2xl border border-border shadow-sm hover:border-primary/50 hover:shadow-md transition-all group flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-3">
                <div className={`p-2.5 rounded-xl ${item.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                {item.badge === null ? (
                  <Skeleton className="h-5 w-12 rounded-full" />
                ) : (
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full tabular-nums ${item.badgeTone}`}>
                    {item.badge}
                  </span>
                )}
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors flex items-center justify-between">
                  <span>{item.title}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-text-muted group-hover:text-primary" />
                </h3>
                <p className="text-[11px] text-text-muted mt-0.5 tabular-nums">{item.desc}</p>
              </div>
            </Link>
          );
        })}
      </div>

      <div data-tour="inventory-kpis" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card dark:bg-card p-5 rounded-2xl border border-border shadow-sm">
          <p className="text-xs text-text-muted font-medium">إجمالي الرصيد المخزني الفعلي</p>
          <div className="mt-1">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              <p className="text-2xl font-black text-foreground tabular-nums">
                {formatArNumber(totalUnits)} وحدة
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-primary dark:text-emerald-400 font-semibold mt-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>في {formatArNumber(activeWarehouses)} مستودع نشط</span>
          </div>
        </div>

        <div className="bg-card dark:bg-card p-5 rounded-2xl border border-border shadow-sm">
          <p className="text-xs text-text-muted font-medium">تنبيهات نواقص المخزون</p>
          <div className="mt-1">
            {loading ? (
              <Skeleton className="h-8 w-24" />
            ) : (
              <p
                className={`text-2xl font-black tabular-nums ${
                  loadError && shortages.length === 0
                    ? "text-text-muted"
                    : displayedTotalShortages > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-foreground"
                }`}
              >
                {loadError && shortages.length === 0 ? "—" : `${formatArNumber(displayedTotalShortages)} تنبيه`}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-text-muted font-semibold mt-1">
            {loadError && shortages.length === 0 ? (
              <>
                <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                <span className="text-rose-600 dark:text-rose-400">تعذر التحقق من النواقص</span>
              </>
            ) : displayedTotalShortages > 0 ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                <span className="text-rose-600 dark:text-rose-400 tabular-nums">
                  {shortageSummary
                    ? `${formatArNumber(shortageSummary.critical_count)} نفد · ${formatArNumber(shortageSummary.reorder_count)} إعادة طلب`
                    : "أقل من حد إعادة الطلب الأدنى"}
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-primary dark:text-emerald-400" />
                <span>لا توجد نواقص حالياً</span>
              </>
            )}
          </div>
        </div>

        <div className="bg-card dark:bg-card p-5 rounded-2xl border border-border shadow-sm">
          <p className="text-xs text-text-muted font-medium">المستودعات المسجّلة</p>
          <div className="mt-1">
            {loading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400 tabular-nums">
                {formatArNumber(warehouses.length)}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-1">
            <Clock className="w-3.5 h-3.5" />
            <span>من بيانات المتجر الحالي</span>
          </div>
        </div>

        <div className="bg-card dark:bg-card p-5 rounded-2xl border border-border shadow-sm">
          <p className="text-xs text-text-muted font-medium">تكلفة التالف والهالك</p>
          <div className="mt-1">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              <p className="text-2xl font-black text-foreground tabular-nums">
                {formatArNumber(wasteStats.total_financial_loss)} {currencySymbol}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-text-muted font-semibold mt-1">
            <TrendingDown className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400 shrink-0" />
            <span className="tabular-nums">
              {wasteStats.total_records > 0
                ? `${formatArNumber(wasteStats.total_vouchers)} فاتورة · ${formatArNumber(wasteStats.total_records)} صنف (${formatArNumber(wasteStats.total_units_lost)} وحدة)`
                : "لا سجلات هالك مسجلة"}
            </span>
          </div>
        </div>
      </div>

      <div data-tour="inventory-table" className="bg-card dark:bg-card rounded-2xl border border-border shadow-sm p-5 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-xl">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-foreground">
                تنبيهات نواقص المخزون وحد إعادة الطلب
              </h3>
              <p className="text-[11px] text-text-muted">
                أصناف هبط رصيدها المتاح عن حد التنبيه أو نقطة إعادة الطلب داخل كل مستودع
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/admin/inventory/warehouses"
              className="text-xs font-bold text-[#0F4C3A] dark:text-emerald-400 hover:underline flex items-center gap-1"
            >
              <span>نواقص محل العرض</span>
              <ArrowRight className="w-3.5 h-3.5 rotate-180" />
            </Link>
            <Link
              href="/admin/products"
              className="text-xs font-bold text-text-muted hover:text-primary hover:underline flex items-center gap-1"
            >
              <span>كتالوج المنتجات</span>
            </Link>
          </div>
        </div>

        {shortageSummary?.truncated && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="tabular-nums">
              يتم عرض أول {formatArNumber(shortageSummary.total_alerts)} تنبيه من أصل{" "}
              {formatArNumber(shortageSummary.total_alerts_untruncated)} تنبيه مرتبة حسب الأولوية.
            </span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs min-w-[780px]">
            <thead>
              <tr className="bg-muted/70 text-text-muted border-b border-border">
                <th className="py-2.5 px-3 font-bold">الصنف</th>
                <th className="py-2.5 px-3 font-bold">المستودع</th>
                <th className="py-2.5 px-3 font-bold text-center">الأولوية</th>
                <th className="py-2.5 px-3 font-bold text-center">المتاح / المحجوز</th>
                <th className="py-2.5 px-3 font-bold text-center">الحد الأدنى / إعادة الطلب</th>
                <th className="py-2.5 px-3 font-bold text-center">العجز</th>
                <th className="py-2.5 px-3 font-bold text-center">إجراء سريع</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && (
                <tr>
                  <td colSpan={7} className="py-6 px-3">
                    <div className="space-y-2">
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-8 w-full" />
                    </div>
                  </td>
                </tr>
              )}
              {!loading && loadError && shortages.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-rose-600 dark:text-rose-400 font-bold">
                    تعذر تحميل قائمة النواقص. يرجى الضغط على «إعادة المحاولة».
                  </td>
                </tr>
              )}
              {!loading && !loadError && shortages.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-text-muted">
                    لا توجد أصناف منخفضة في مخزون هذا المتجر.
                  </td>
                </tr>
              )}
              {!loading &&
                shortages.map((row, idx) => {
                  const current = Number(row.current_stock ?? 0);
                  const reserved = Number(row.reserved_stock ?? 0);
                  const available = Number(row.available_stock ?? Math.max(0, current - reserved));
                  const min = Number(row.min_stock_level ?? 0);
                  const reorder = row.reorder_point ? Number(row.reorder_point) : 0;
                  const shortage = Number(
                    row.shortage_quantity ?? Math.max(0, (min > 0 ? min : reorder) - available),
                  );
                  const name = row.product?.name || "صنف";
                  const barcode = row.product?.barcode || "";
                  const unit = row.product?.unit || "وحدة";
                  const warehouseName = row.warehouse?.name || "—";
                  const urgency = URGENCY_META[row.reorder_urgency || "medium"] || URGENCY_META.medium;
                  return (
                    <tr key={row.id ?? idx} className="hover:bg-muted/40">
                      <td className="py-2.5 px-3 font-bold text-foreground">
                        {name}
                        {barcode ? (
                          <span className="block text-[10px] text-text-muted font-mono" dir="ltr">
                            {barcode}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3 text-text-muted">
                        <span className="font-semibold text-foreground">{warehouseName}</span>
                        {row.warehouse?.code && (
                          <span className="block text-[10px] font-mono text-text-muted">{row.warehouse.code}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-black whitespace-nowrap ${urgency.cls}`}>
                          {urgency.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums">
                        <span className="font-black text-rose-600 dark:text-rose-400">
                          {formatArNumber(available)} {unit}
                        </span>
                        {reserved > 0 && (
                          <span className="block text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                            محجوز: {formatArNumber(reserved)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-foreground tabular-nums">
                        <span>{min > 0 ? `${formatArNumber(min)} ${unit}` : "—"}</span>
                        {reorder > 0 && (
                          <span className="block text-[10px] text-sky-600 dark:text-sky-400 font-semibold">
                            طلب: {formatArNumber(reorder)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center font-black text-rose-600 dark:text-rose-400 tabular-nums whitespace-nowrap">
                        -{formatArNumber(shortage)} {unit}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {row.warehouse?.id && row.product?.id ? (
                          <button
                            type="button"
                            onClick={() =>
                              openAdjustModal({
                                warehouseId: String(row.warehouse!.id),
                                productId: String(row.product!.id),
                                productName: name,
                                productUnit: unit,
                                currentStock: available,
                                type: "in",
                                suggestedQty: String(Math.max(1, Math.ceil(shortage || 1))),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-[#0F4C3A] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 text-[11px] font-bold transition-colors"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>تسوية</span>
                          </button>
                        ) : (
                          <span className="text-text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      {isAdjustModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !adjustSubmitting) setIsAdjustModalOpen(false);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-adjust-title"
            onSubmit={handleAdjustSubmit}
            className="bg-card dark:bg-card rounded-2xl border border-border shadow-xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <h3 id="manual-adjust-title" className="text-sm font-black text-foreground">
                إذن مخزني يدوي
              </h3>
              <button
                type="button"
                disabled={adjustSubmitting}
                onClick={() => setIsAdjustModalOpen(false)}
                aria-label="إغلاق نافذة الإذن"
                className="text-text-muted hover:text-foreground p-1 rounded-lg hover:bg-muted disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {adjustError && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{adjustError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-foreground mb-1">نوع الإذن *</label>
              <select
                value={adjustType}
                onChange={(e) => setAdjustType(e.target.value as "in" | "out" | "adjust")}
                className="w-full bg-background border border-border rounded-xl p-2.5 text-xs font-semibold text-foreground"
              >
                <option value="in">إضافة للرصيد</option>
                <option value="out">صرف من الرصيد</option>
                <option value="adjust">تسوية (تعيين الرصيد النهائي)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground mb-1">المستودع النشط *</label>
              <select
                required
                value={adjustWarehouse}
                onChange={(e) => {
                  setAdjustWarehouse(e.target.value);
                  setAdjustProduct("");
                  setAdjustProductLabel("");
                  setAdjustProductStock(null);
                  setAdjustProductUnit("وحدة");
                }}
                className="w-full bg-background border border-border rounded-xl p-2.5 text-xs font-semibold text-foreground"
              >
                <option value="">اختر المستودع</option>
                {activeWarehouseList.map((wh) => (
                  <option key={wh.id} value={String(wh.id)}>
                    {wh.code ? `${wh.code} | ` : ""}
                    {wh.name}
                  </option>
                ))}
              </select>
              {activeWarehouseList.length === 0 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 font-semibold">
                  لا توجد مستودعات نشطة حالياً.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-foreground">
                بحث واختيار المنتج *
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                  placeholder="ابحث بالاسم أو الباركود أو SKU..."
                  className="w-full bg-background border border-border rounded-xl pr-9 pl-3 py-2 text-xs font-semibold text-foreground focus:outline-none focus:border-primary"
                />
              </div>

              {adjustProduct && (
                <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-foreground truncate">{adjustProductLabel}</p>
                    {adjustProductStock !== null && (
                      <p className="text-[11px] text-[#0F4C3A] dark:text-emerald-300 font-bold tabular-nums">
                        الرصيد المتاح بالمستودع: {formatArNumber(adjustProductStock)} {adjustProductUnit}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustProduct("");
                      setAdjustProductLabel("");
                      setAdjustProductStock(null);
                      setAdjustProductUnit("وحدة");
                    }}
                    className="text-text-muted hover:text-foreground shrink-0"
                    aria-label="إلغاء اختيار الصنف"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {productsError && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 font-bold">{productsError}</p>
              )}

              <div className="max-h-44 overflow-y-auto border border-border rounded-xl divide-y divide-border bg-background">
                {productsLoading ? (
                  <p className="p-3 text-center text-[11px] text-text-muted">جاري البحث عن الأصناف...</p>
                ) : products.length === 0 ? (
                  <p className="p-3 text-center text-[11px] text-text-muted">لا توجد أصناف مطابقة.</p>
                ) : (
                  products.map((prod) => {
                    const isSelected = String(prod.id) === adjustProduct;
                    const stock = Number(prod.available_stock ?? 0);
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => {
                          setAdjustProduct(String(prod.id));
                          setAdjustProductLabel(prod.name);
                          setAdjustProductUnit(prod.unit || "وحدة");
                          setAdjustProductStock(stock);
                        }}
                        className={`w-full text-right px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                          isSelected
                            ? "bg-emerald-50 dark:bg-emerald-950/50 text-[#0F4C3A] dark:text-emerald-300 font-bold"
                            : "hover:bg-muted/60 text-foreground"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{prod.name}</p>
                          {(prod.barcode || prod.sku) && (
                            <p className="text-[10px] text-text-muted font-mono" dir="ltr">
                              {prod.barcode || prod.sku}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-lg bg-muted text-foreground">
                          متاح: {formatArNumber(stock)} {prod.unit || ""}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground mb-1">
                {adjustType === "adjust" ? "الرصيد النهائي الجديد *" : "الكمية *"} ({adjustProductUnit})
              </label>
              <input
                value={adjustQuantity}
                onChange={(e) => setAdjustQuantity(e.target.value)}
                type="number"
                min={adjustType === "adjust" ? 0 : 0.01}
                step="any"
                required
                className="w-full bg-background border border-border rounded-xl p-2.5 text-xs font-semibold text-foreground tabular-nums"
              />
              {previewBalanceAfter !== null && (
                <p
                  className={`mt-1.5 text-[11px] font-bold tabular-nums ${
                    isInsufficientOut
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-[#0F4C3A] dark:text-emerald-300"
                  }`}
                >
                  {isInsufficientOut
                    ? `تحذير: الرصيد المتاح غير كافٍ (المتاح: ${formatArNumber(adjustProductStock ?? 0)} ${adjustProductUnit})`
                    : `الرصيد المتوقع بعد العملية: ${formatArNumber(previewBalanceAfter)} ${adjustProductUnit}`}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground mb-1">ملاحظات</label>
              <textarea
                value={adjustNotes}
                onChange={(e) => setAdjustNotes(e.target.value)}
                placeholder="سبب الإضافة / الصرف / التسوية..."
                className="w-full bg-background border border-border rounded-xl p-2.5 text-xs font-semibold text-foreground min-h-20"
              />
            </div>

            <div className="flex gap-2 pt-2 border-t border-border">
              <button
                type="button"
                disabled={adjustSubmitting}
                onClick={() => setIsAdjustModalOpen(false)}
                className="flex-1 bg-muted hover:bg-muted/80 text-foreground py-2.5 rounded-xl text-xs font-bold disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={adjustSubmitting || isInsufficientOut || activeWarehouseList.length === 0}
                className="flex-1 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white py-2.5 rounded-xl text-xs font-bold disabled:opacity-60"
              >
                {adjustSubmitting ? "جاري الحفظ..." : "حفظ الإذن"}
              </button>
            </div>
          </form>
        </div>
      )}

      <BarcodeLabelModal
        open={labelItems !== null}
        items={labelItems ?? []}
        onClose={() => setLabelItems(null)}
      />
    </div>
  );
}
