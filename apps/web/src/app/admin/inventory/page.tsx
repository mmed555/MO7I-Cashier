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
  X,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";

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
  product?: { name?: string; barcode?: string };
  warehouse?: { name?: string };
  current_stock?: number;
  min_stock_level?: number;
  shortage_quantity?: number;
};

type WasteStats = {
  total_records: number;
  total_vouchers: number;
  total_financial_loss: number;
  total_units_lost: number;
};

export default function InventoryDashboardPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustType, setAdjustType] = useState<"in" | "out" | "adjust">("in");
  const [adjustWarehouse, setAdjustWarehouse] = useState("");
  const [adjustProduct, setAdjustProduct] = useState("");
  const [adjustProductLabel, setAdjustProductLabel] = useState("");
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
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [shortages, setShortages] = useState<ShortageRow[]>([]);
  const [wasteStats, setWasteStats] = useState<WasteStats>({
    total_records: 0,
    total_vouchers: 0,
    total_financial_loss: 0,
    total_units_lost: 0,
  });
  const [loading, setLoading] = useState(true);
  const adjustWarehouseRef = useRef(adjustWarehouse);
  const adjustProductRef = useRef(adjustProduct);

  useEffect(() => {
    adjustWarehouseRef.current = adjustWarehouse;
  }, [adjustWarehouse]);

  useEffect(() => {
    adjustProductRef.current = adjustProduct;
  }, [adjustProduct]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [whRes, alertRes, wasteRes] = await Promise.all([
        fetch(`${API_BASE}/inventory/warehouses`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/inventory/alerts/low-stock`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/inventory/waste/stats`, { headers: getAuthHeaders() }),
      ]);
      const whJson = await whRes.json().catch(() => null);
      const alertJson = await alertRes.json().catch(() => null);
      const wasteJson = await wasteRes.json().catch(() => null);

      if (whJson?.status === "success" && Array.isArray(whJson.data)) {
        setWarehouses(whJson.data);
        if (!adjustWarehouseRef.current && whJson.data.length > 0) {
          setAdjustWarehouse(String(whJson.data[0].id));
        }
      } else {
        setWarehouses([]);
      }

      const alertRows = alertJson?.data?.data || alertJson?.data || [];
      setShortages(Array.isArray(alertRows) ? alertRows : []);

      if (wasteJson?.status === "success" && wasteJson.data) {
        setWasteStats({
          total_records: Number(wasteJson.data.total_records ?? 0),
          total_vouchers: Number(wasteJson.data.total_vouchers ?? 0),
          total_financial_loss: Number(wasteJson.data.total_financial_loss ?? 0),
          total_units_lost: Number(wasteJson.data.total_units_lost ?? 0),
        });
      }
    } catch {
      setWarehouses([]);
      setShortages([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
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

  const totalUnits = warehouses.reduce(
    (sum, wh) => sum + Number(wh.total_stock ?? 0),
    0,
  );
  const activeWarehouses = warehouses.filter(
    (wh) => wh.status !== "inactive" && wh.status !== "archived",
  ).length;

  const openAdjustModal = () => {
    setAdjustError("");
    setProductsError("");
    setProductQuery("");
    setIsAdjustModalOpen(true);
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdjustError("");
    if (!adjustWarehouse || !adjustProduct) {
      setAdjustError("يرجى اختيار المستودع والمنتج أولاً");
      return;
    }
    const qty = Number(adjustQuantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setAdjustError("يرجى إدخال كمية صحيحة أكبر من الصفر");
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
          quantity: qty,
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
      setFeedbackMsg(
        json?.message ||
          `تم تسجيل إذن (${adjustType === "in" ? "إضافة" : adjustType === "out" ? "صرف" : "تسوية"}) كمية ${formatArNumber(qty)} وحدة بنجاح.`,
      );
      await loadDashboard();
      setTimeout(() => setFeedbackMsg(""), 5000);
    } catch (err: unknown) {
      setAdjustError(err instanceof Error ? err.message : "حدث خطأ أثناء تنفيذ التسوية المخزنية");
    } finally {
      setAdjustSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedbackMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[#0F4C3A] dark:text-emerald-300 text-xs font-bold flex items-center justify-between">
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
            onClick={() => loadDashboard()}
            className="flex items-center gap-1.5 bg-muted hover:bg-muted/80 text-foreground px-3.5 py-2.5 rounded-xl text-xs font-bold border border-border transition-all"
          >
            <RefreshCw className={`w-4 h-4 text-text-muted ${loading ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>
          <button
            type="button"
            onClick={openAdjustModal}
            className="flex items-center gap-1.5 bg-muted hover:bg-muted/80 text-foreground px-3.5 py-2.5 rounded-xl text-xs font-bold border border-border transition-all"
          >
            <SlidersHorizontal className="w-4 h-4 text-text-muted" />
            <span>إذن إضافة / صرف يدوي</span>
          </button>
          <Link
            href="/admin/inventory/audits"
            className="flex items-center gap-1.5 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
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
            desc: loading ? "جاري التحميل..." : `${formatArNumber(warehouses.length)} مستودع`,
            href: "/admin/inventory/warehouses",
            icon: Warehouse,
            badge: loading ? null : `${formatArNumber(activeWarehouses)} نشط`,
            color: "text-blue-600 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50",
          },
          {
            title: "التحويلات المخزنية",
            desc: "أذونات النقل والشحن",
            href: "/admin/inventory/transfers",
            icon: ArrowRightLeft,
            badge: "إدارة",
            color: "text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50",
          },
          {
            title: "الجرد الفعلي والمطابقة",
            desc: "جرد موجه وأعمى",
            href: "/admin/inventory/audits",
            icon: FileCheck2,
            badge: "تسوية",
            color: "text-[#0F4C3A] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50",
          },
          {
            title: "التالف والهوالك",
            desc: "تسجيل الخسائر والإعدام",
            href: "/admin/inventory/waste",
            icon: AlertTriangle,
            badge: currencySymbol,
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
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-muted text-foreground">
                    {item.badge}
                  </span>
                )}
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors flex items-center justify-between">
                  <span>{item.title}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-text-muted group-hover:text-primary" />
                </h3>
                <p className="text-[11px] text-text-muted mt-0.5">{item.desc}</p>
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
                  shortages.length ? "text-rose-600 dark:text-rose-400" : "text-foreground"
                }`}
              >
                {formatArNumber(shortages.length)} صنف
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-text-muted font-semibold mt-1">
            {shortages.length ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                <span className="text-rose-600 dark:text-rose-400">أقل من حد إعادة الطلب الأدنى</span>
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
                أصناف هبط رصيدها عن الحد الأدنى المحدد حسب بيانات المستأجر الحالي
              </p>
            </div>
          </div>
          <Link
            href="/admin/products"
            className="text-xs font-bold text-primary dark:text-emerald-400 hover:underline flex items-center gap-1"
          >
            <span>فتح كتالوج المنتجات</span>
            <ArrowRight className="w-3.5 h-3.5 rotate-180" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="bg-muted/70 text-text-muted border-b border-border">
                <th className="py-2.5 px-3 font-bold">الصنف</th>
                <th className="py-2.5 px-3 font-bold">المستودع</th>
                <th className="py-2.5 px-3 font-bold text-center">الرصيد الحالي</th>
                <th className="py-2.5 px-3 font-bold text-center">الحد الأدنى</th>
                <th className="py-2.5 px-3 font-bold text-center">العجز</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && (
                <tr>
                  <td colSpan={5} className="py-6 px-3">
                    <div className="space-y-2">
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-8 w-full" />
                    </div>
                  </td>
                </tr>
              )}
              {!loading && shortages.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-text-muted">
                    لا توجد أصناف منخفضة في مخزون هذا المتجر.
                  </td>
                </tr>
              )}
              {!loading &&
                shortages.map((row, idx) => {
                  const current = Number(row.current_stock ?? 0);
                  const min = Number(row.min_stock_level ?? 0);
                  const shortage = Number(
                    row.shortage_quantity ?? Math.max(0, min - current),
                  );
                  const name = row.product?.name || "صنف";
                  const barcode = row.product?.barcode || "";
                  const warehouse = row.warehouse?.name || "—";
                  return (
                    <tr key={idx} className="hover:bg-muted/40">
                      <td className="py-2.5 px-3 font-bold text-foreground">
                        {name}
                        {barcode ? (
                          <span className="block text-[10px] text-text-muted font-mono">
                            {barcode}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3 text-text-muted">{warehouse}</td>
                      <td className="py-2.5 px-3 text-center font-black text-rose-600 dark:text-rose-400 tabular-nums">
                        {formatArNumber(current)} وحدة
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-foreground tabular-nums">
                        {formatArNumber(min)} وحدة
                      </td>
                      <td className="py-2.5 px-3 text-center font-black text-rose-600 dark:text-rose-400 tabular-nums">
                        -{formatArNumber(shortage)} وحدة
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
          onClick={(e) => {
            if (e.target === e.currentTarget && !adjustSubmitting) setIsAdjustModalOpen(false);
          }}
        >
          <form
            onSubmit={handleAdjustSubmit}
            className="bg-card dark:bg-card rounded-2xl border border-border shadow-xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <h3 className="text-sm font-black text-foreground">إذن مخزني يدوي</h3>
              <button
                type="button"
                onClick={() => setIsAdjustModalOpen(false)}
                aria-label="إغلاق نافذة الإذن"
                className="text-text-muted hover:text-foreground p-1 rounded-lg hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {adjustError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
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
              <label className="block text-xs font-bold text-foreground mb-1">المستودع *</label>
              <select
                required
                value={adjustWarehouse}
                onChange={(e) => {
                  setAdjustWarehouse(e.target.value);
                  setAdjustProductStock(null);
                }}
                className="w-full bg-background border border-border rounded-xl p-2.5 text-xs font-semibold text-foreground"
              >
                <option value="">اختر المستودع</option>
                {warehouses.map((wh) => (
                  <option key={wh.id} value={String(wh.id)}>
                    {wh.code ? `${wh.code} | ` : ""}
                    {wh.name}
                  </option>
                ))}
              </select>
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
                        الرصيد المتاح بالمستودع: {formatArNumber(adjustProductStock)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustProduct("");
                      setAdjustProductLabel("");
                      setAdjustProductStock(null);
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
              <label className="block text-xs font-bold text-foreground mb-1">الكمية *</label>
              <input
                value={adjustQuantity}
                onChange={(e) => setAdjustQuantity(e.target.value)}
                type="number"
                min={0.01}
                step="0.01"
                required
                className="w-full bg-background border border-border rounded-xl p-2.5 text-xs font-semibold text-foreground tabular-nums"
              />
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
                onClick={() => setIsAdjustModalOpen(false)}
                className="flex-1 bg-muted hover:bg-muted/80 text-foreground py-2.5 rounded-xl text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={adjustSubmitting}
                className="flex-1 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white py-2.5 rounded-xl text-xs font-bold disabled:opacity-60"
              >
                {adjustSubmitting ? "جاري الحفظ..." : "حفظ الإذن"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
